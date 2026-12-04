let state = {
    stationIndex: 0,
    dayOnStation: 1,
    totalDays: 1,
    visitorsToday: 0,
    crewBusyToday: 0,
    teamTalkedToday: false,
    observerDoneOnStation: false,
    companionJoinedOnStation: false,
    easterEggDoneOnStation: false,
    candidateResolvedOnStation: false,
    noCandidateRollDone: false,
    cannibalDoneOnStation: false,
    slaverDoneOnStation: false,
    alienScientistDoneOnStation: false,
    alienHelpedCount: 0,
    lastWeaponOfferDay: -5,
    stationStoryIndex: 0,
    stationBuff: "none",
    nightThreatPending: false,

    wagons: { loco: 100, staff: 100, pass: 100, cargo: false, cargoHp: 100 },

    resources: { fuel: 35, food: 7, heat: 7, meds: 3, lux: 2 },
    crew: 3,
    weapons: 0,
    respect: 50,
    upgrades: [],
    unlockedRecipes: [],
    companions: [],
    companionTalkCounts: {},
    councilIndex: 0,
    seenCandidates: [],
    usedLines: [],
    usedExpScenarios: [],
    usedBreakdowns: [],
    unlockedSpots: ["v1", "k1", "m1", "s1", "vg1", "so1"],
    fakeSpots: [],
    selectedSpotId: "v1",

    milaPresent: true,
    milaUnhealedDays: 0,

    rumors: [],
    nextStationRumor: null,
    activeQuests: [],
    alienAttackHappened: false,
    badCrewCount: 0,
    traitorHintGiven: false,
    currentDialogue: null
};

function saveGame() {
    try { localStorage.setItem('polar_express_save_v1', JSON.stringify(state)); } catch (e) {}
}

function loadGame() {
    try {
        const raw = localStorage.getItem('polar_express_save_v1');
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed.stationIndex >= STATIONS.length - 1) {
                clearSave();
            } else {
                state = Object.assign(state, parsed);
                if (!state.wagons) state.wagons = { loco: 100, staff: 100, pass: 100, cargo: false, cargoHp: 100 };
                if (!state.usedExpScenarios) state.usedExpScenarios = [];
                if (!state.usedBreakdowns) state.usedBreakdowns = [];
            }
        }
    } catch (e) {}
}

function clearSave() {
    try { localStorage.removeItem('polar_express_save_v1'); } catch (e) {}
}

function playSound(id) {
    try {
        const el = document.getElementById(id);
        if (!el) return;
        if (id === 'snd-bgm') {
            stopSound('snd-night');
            stopSound('snd-move');
            el.volume = 0.45;
            if (el.paused) el.play().catch(function() {});
        } else {
            el.currentTime = 0;
            el.play().catch(function() {});
        }
    } catch (e) {}
}

function stopSound(id) {
    try {
        const el = document.getElementById(id);
        if (el) {
            el.pause();
            el.currentTime = 0;
        }
    } catch (e) {}
}

function pickUniqueLine(pool) {
    let unused = pool.filter(function(line) { return !state.usedLines.includes(line); });
    if (unused.length === 0) {
        pool.forEach(function(line) {
            const idx = state.usedLines.indexOf(line);
            if (idx !== -1) state.usedLines.splice(idx, 1);
        });
        unused = pool.slice();
    }
    const chosen = unused[Math.floor(Math.random() * unused.length)];
    state.usedLines.push(chosen);
    return chosen;
}

function talkToCrew() {
    if (state.crew <= 1 || state.teamTalkedToday) return;
    state.teamTalkedToday = true;

    let availableComp = null;
    for (let i = 0; i < state.companions.length; i++) {
        const cId = state.companions[i];
        const talks = COMPANION_TALKS[cId] || [];
        const spoken = state.companionTalkCounts[cId] || 0;
        if (spoken < talks.length) {
            availableComp = cId;
            break;
        }
    }

    if (availableComp && Math.random() < 0.65) {
        const comp = COMPANIONS_DATA[availableComp];
        const talks = COMPANION_TALKS[availableComp];
        const idx = state.companionTalkCounts[availableComp] || 0;
        state.companionTalkCounts[availableComp] = idx + 1;
        const talk = talks[idx];

        const choices = talk.choices.map(function(ch) {
            return {
                label: ch.label,
                reply: ch.reply,
                effect: 'companion_gift',
                gift: ch.gift,
                qty: ch.qty,
                unlockRecipe: talk.unlockRecipe
            };
        });
        showStoryDialogue(comp.name + " (Экипаж)", "Свой", comp.img, talk.text, choices, false);
        return;
    }

    const council = CREW_COUNCILS[state.councilIndex % CREW_COUNCILS.length];
    state.councilIndex++;
    const choices = council.choices.map(function(ch) {
        return {
            label: ch.label,
            reply: ch.reply,
            effect: 'station_buff',
            buff: ch.buff
        };
    });
    showStoryDialogue(council.title, "Совет", "img/npc_story.png", council.text, choices, false);
}

function nextVisitor() {
    playSound('snd-bgm');
    const station = STATIONS[state.stationIndex];

    if (state.dayOnStation === 1 && !state.observerDoneOnStation && OBSERVER_BY_STATION[station.id]) {
        state.observerDoneOnStation = true;
        const obs = OBSERVER_BY_STATION[station.id];
        showStoryDialogue("Укутанный незнакомец", "Тень", "img/npc_observer.png", obs.text, obs.choices, true);
        return;
    }

    if (!state.companionJoinedOnStation && station.companionId && !state.companions.includes(station.companionId)) {
        state.companionJoinedOnStation = true;
        const comp = COMPANIONS_DATA[station.companionId];
        const choices = comp.joinChoices.map(function(ch) {
            return { label: ch.label, reply: ch.reply, effect: 'join_companion', val: comp.id };
        });
        showStoryDialogue(comp.name, comp.avatar, comp.img, comp.joinText, choices, true);
        return;
    }

    if (station.id === "samara" && !state.cannibalDoneOnStation && state.dayOnStation >= 2 && state.crew > 2) {
        state.cannibalDoneOnStation = true;
        const choices = [
            {
                label: "Согласиться: отдать 1 человека (+45л топлива, +8 Еды, +4 Роскоши, Уважение -30)",
                effect: "cannibal_deal", val: 1,
                reply: "Охрана забрала одного из ваших попутчиков в темноту. В вагон занесли канистры и ящики. Команда смотрит на вас с ужасом..."
            },
            {
                label: "Отказать и навести стволы: «Убирайтесь от поезда, твари!»",
                effect: "cannibal_refuse", val: 0,
                reply: "Главарь оскалился: «Сами придем ночью и заберем всех!» (Уважение +10, ночью будет штурм)."
            }
        ];
        showStoryDialogue("Главарь банды с берега", "Банда", "img/npc_bandit.png", "«Здорово, начальник! Вижу, народу у тебя в вагонах битком, а жрать нечего. Продай нам одного лишнего работника — отсыплю 45 литров солярки, 8 ящиков тушенки и спирта в придачу!»", choices, true);
        return;
    }

    if (!state.easterEggDoneOnStation && EASTER_EGGS[station.id] && Math.random() < 0.55) {
        state.easterEggDoneOnStation = true;
        const egg = EASTER_EGGS[station.id];
        const choices = egg.choices.map(function(ch) {
            return { label: ch.label, reply: ch.reply, effect: 'easter_egg', val: ch.val, bonus: ch.bonus };
        });
        showStoryDialogue(egg.name, egg.avatar, egg.img, egg.text, choices, true);
        return;
    }

    const stStories = STATION_STORIES[station.id] || [];
    if (state.stationStoryIndex < stStories.length && Math.random() < 0.50) {
        const story = stStories[state.stationStoryIndex];
        state.stationStoryIndex++;
        showStoryDialogue(story.name, "Житель", story.img, story.text, story.choices, true);
        return;
    }

    const readyQuestIdx = state.activeQuests.findIndex(function(q) {
        return (q.daysWait && state.totalDays >= q.dueDay) || (q.nextStation && state.stationIndex >= q.dueStation);
    });
    if (readyQuestIdx !== -1) {
        const q = state.activeQuests[readyQuestIdx];
        const hasEnough = state.resources[q.need] >= q.qty;
        const item = BASE_PRICES[q.need];
        const choices = [];
        if (hasEnough) {
            choices.push({
                label: 'Отдать заказ (' + q.qty + ' ' + item.unit + ' ' + item.name + ')',
                effect: 'complete_quest', val: readyQuestIdx,
                reply: "Выручил, командир! Выбирай награду, как договаривались."
            });
        }
        choices.push({
            label: "Извини, не успел собрать припасы",
            effect: 'fail_quest', val: readyQuestIdx,
            reply: "Заказчик уходит ни с чем. Уважение -8."
        });
        showStoryDialogue(q.npc + " (Заказ)", "Заказ", "img/npc_story.png", "Я пришел забрать " + q.qty + " " + item.unit + " (" + item.name + "). Готово?", choices, true);
        return;
    }

    if (!state.noCandidateRollDone) {
        state.noCandidateRollDone = true;
        if (Math.random() < 0.10) state.candidateResolvedOnStation = true;
    }
    const availCands = CANDIDATES.filter(function(c) { return !state.seenCandidates.includes(c.id); });
    if (!state.candidateResolvedOnStation && availCands.length > 0 && Math.random() < 0.35) {
        state.candidateResolvedOnStation = true;
        const cand = availCands[Math.floor(Math.random() * availCands.length)];
        state.seenCandidates.push(cand.id);
        startCandidateCheck(cand, 0);
        return;
    }

    const evRoll = Math.random();
    if (!state.slaverDoneOnStation && state.stationIndex >= 1 && evRoll < 0.15) {
        state.slaverDoneOnStation = true;
        const choices = [
            { label: "Выкупить человека за 60л топлива (+1 Экипаж)", effect: "buy_person", costType: "fuel", costVal: 60, reply: "Охрана сняла наручники с пленника. Теперь он свободен и работает в вашей команде (+1 человек)." },
            { label: "Выкупить за 10 шт. Роскоши (+1 Экипаж)", effect: "buy_person", costType: "lux", costVal: 10, reply: "Конвой забрал ящики со спиртом и табаком и передал вам рабочего (+1 человек)." },
            { label: "Не торгуем людьми. Уходите.", effect: "none", val: 0, reply: "Работорговец ухмыльнулся и увел конвой вдоль путей." }
        ];
        if (state.resources.fuel < 60) choices[0].disabled = true;
        if (state.resources.lux < 10) choices[1].disabled = true;
showStoryDialogue("Работорговец с охраной", "Конвой", "img/npc_bandit.png", "К вагону подходит делец в окружении трех автоматчиков, ведут связанного мужчину: «Нужны крепкие руки в топку или на вылазки? Отдам работягу за 60 литров солярки или 10 ящиков роскоши.»", choices, true);
return;
}
const lockedSpots = station.spots.filter(function(s) { return !state.unlockedSpots.includes(s.id); });
if (lockedSpots.length > 0 && evRoll < 0.30) {
const spot = lockedSpots[0];
const choices = [
{ label: "Заплатить 6л топлива за координаты", effect: "buy_spot", costType: "fuel", costVal: 6, spotId: spot.id, reply: "Новая точка вылазки открыта на карте!" },
{ label: "Отдать 1 шт. Еды за наводку", effect: "buy_spot", costType: "food", costVal: 1, spotId: spot.id, reply: "Путник показал на карте, где искать припасы." },
{ label: "Не интересует", effect: "none", val: 0, reply: "Информатор пожал плечами и ушел." }
];
if (state.resources.fuel < 6) choices[0].disabled = true;
if (state.resources.food < 1) choices[1].disabled = true;
showStoryDialogue("Местный наводчик", "Карта", "img/npc_trader.png", "Знаю местечко неподалеку — " + spot.title + " (" + spot.focus + "). Поделюсь координатами за плату.", choices, true);
return;
}
if (state.weapons < state.crew && (state.totalDays - state.lastWeaponOfferDay >= 2) && evRoll < 0.42) {
state.lastWeaponOfferDay = state.totalDays;
const choices = [
{ label: "Купить ствол за 25л топлива", effect: "buy_weapon", costType: "fuel", costVal: 25, reply: "Прапорщик передал рабочий карабин (+1 Оружие)." },
{ label: "Обменять на 3 шт. Роскоши", effect: "buy_weapon", costType: "lux", costVal: 3, reply: "Карабин ваш (+1 Оружие)." },
{ label: "Дорого, обойдемся", effect: "none", val: 0, reply: "Торговец спрятал мешок и скрылся." }
];
if (state.resources.fuel < 25) choices[0].disabled = true;
if (state.resources.lux < 3) choices[1].disabled = true;
showStoryDialogue("Подпольный прапорщик", "Оружие", "img/npc_bandit.png", "Тихо, командир... Есть рабочий карабин СКС с патронами. Возьмешь для охраны?", choices, true);
return;
}
if (state.activeQuests.length < 2 && evRoll < 0.56) {
const qt = QUEST_TEMPLATES[Math.floor(Math.random() * QUEST_TEMPLATES.length)];
const choices = [
{ label: "Договорились, подготовлю к сроку", effect: "take_quest", val: qt, reply: "Жду! Награда не разочарует." },
{ label: "У самих в обрез, не возьмусь", effect: "none", val: 0, reply: "Путник молча уходит вдоль путей." }
];
showStoryDialogue(qt.npc, "Заказ", "img/npc_story.png", qt.text, choices, true);
return;
}
startTradeDialogue();
}
function startCandidateCheck(cand, step) {
let text = cand.intro;
const choices = [];
if (step === 0) {
choices.push({ label: cand.q1, customFn: function() { startCandidateCheck(cand, 1); } });
} else if (step === 1) {
text = cand.a1;
choices.push({ label: cand.q2, customFn: function() { startCandidateCheck(cand, 2); } });
} else {
text = cand.a2;
}
choices.push({ label: "Взять в команду (+1 человек)", effect: "accept_cand", val: cand, reply: "Вы пустили путника в вагон. Теперь он часть экипажа." });
choices.push({ label: "Отказать и закрыть дверь", effect: "none", val: 0, reply: "Вы отказали путнику. Он ушел в метель." });
showStoryDialogue(cand.name + " (Просится в поезд)", cand.avatar, cand.img, text, choices, true);
}
function showStoryDialogue(name, avatar, imgSrc, text, choices, countsAsVisitor) {
    const imgEl = document.getElementById('npc-img');
    if (imgSrc) { imgEl.style.display = 'block'; imgEl.src = imgSrc; }
    else { imgEl.style.display = 'none'; }

    document.getElementById('npc-avatar').innerText = avatar;
    document.getElementById('npc-name').innerText = name;
    document.getElementById('npc-text').innerText = text;

    document.getElementById('trade-box').style.display = 'none';
    document.getElementById('trade-buttons').style.display = 'none';
    const box = document.getElementById('story-choices');
    box.style.display = 'flex';
    box.innerHTML = '';

    choices.forEach(function(ch) {
        const btn = document.createElement('button');
        btn.className = 'btn';
        btn.innerText = ch.label;
        if (ch.disabled) btn.disabled = true;
        btn.onclick = function() {
            if (ch.customFn) { ch.customFn(); return; }
            applyStoryChoice(ch, countsAsVisitor);
        };
        box.appendChild(btn);
    });

    openScreen('screen-dialogue');
}

function applyStoryChoice(ch, countsAsVisitor) {
    if (ch.effect === 'respect') state.respect = Math.min(100, Math.max(0, state.respect + ch.val));
    else if (ch.effect === 'fuel') state.resources.fuel += ch.val;
    else if (ch.effect === 'heat') state.resources.heat += ch.val;
    else if (ch.effect === 'food') state.resources.food += ch.val;
    else if (ch.effect === 'meds') state.resources.meds += ch.val;
    else if (ch.effect === 'clue') state.rumors.push(ch.val);
    else if (ch.effect === 'trade_clue') {
        if (state.resources.food >= 1) state.resources.food -= 1;
        state.rumors.push(ch.val);
    } else if (ch.effect === 'join_companion') {
        state.companions.push(ch.val);
        state.crew++;
    } else if (ch.effect === 'companion_gift') {
        if (ch.gift === 'respect') state.respect = Math.min(100, state.respect + ch.qty);
        else if (ch.gift === 'clue') state.rumors.push("Аркадий: Чёрный Диск — инопланетный сканер и термостат.");
        else if (ch.gift === 'recipe' && ch.unlockRecipe && !state.unlockedRecipes.includes(ch.unlockRecipe)) {
            state.unlockedRecipes.push(ch.unlockRecipe);
        } else if (state.resources[ch.gift] !== undefined) {
            state.resources[ch.gift] += ch.qty;
        }
    } else if (ch.effect === 'station_buff') {
        state.stationBuff = ch.buff;
        if (ch.buff === 'draft_debuff') state.resources.heat += 3;
    } else if (ch.effect === 'cannibal_deal') {
        state.crew = Math.max(1, state.crew - 1);
        state.weapons = Math.min(state.weapons, state.crew);
        state.resources.fuel += 45;
        state.resources.food += 8;
        state.resources.lux += 4;
        state.respect = Math.max(0, state.respect - 30);
    } else if (ch.effect === 'cannibal_refuse') {
        state.respect = Math.min(100, state.respect + 10);
        state.nightThreatPending = true;
    } else if (ch.effect === 'buy_person') {
        state.resources[ch.costType] -= ch.costVal;
        state.crew++;
    } else if (ch.effect === 'easter_egg') {
        state.respect = Math.min(100, state.respect + (ch.val || 0));
        if (ch.bonus) {
            for (let k in ch.bonus) state.resources[k] += ch.bonus[k];
        }
    } else if (ch.effect === 'buy_spot') {
        state.resources[ch.costType] -= ch.costVal;
        state.unlockedSpots.push(ch.spotId);
        if (Math.random() < 0.15) state.fakeSpots.push(ch.spotId);
    } else if (ch.effect === 'buy_weapon') {
        state.resources[ch.costType] -= ch.costVal;
        state.weapons = Math.min(state.crew, state.weapons + 1);
    } else if (ch.effect === 'accept_cand') {
        const c = ch.val;
        state.crew++;
        if (c.hasWeapon) state.weapons = Math.min(state.crew, state.weapons + 1);
        if (c.isBad) { state.badCrewCount++; state.traitorHintGiven = false; }
    } else if (ch.effect === 'take_quest') {
        const q = Object.assign({}, ch.val);
        if (q.daysWait) q.dueDay = state.totalDays + q.daysWait;
        if (q.nextStation) q.dueStation = state.stationIndex + 1;
        state.activeQuests.push(q);
    } else if (ch.effect === 'fail_quest') {
        state.activeQuests.splice(ch.val, 1);
        state.respect -= 8;
    } else if (ch.effect === 'complete_quest') {
        const q = state.activeQuests[ch.val];
        state.resources[q.need] -= q.qty;
        state.activeQuests.splice(ch.val, 1);
        if (countsAsVisitor) state.visitorsToday++;
        openRewardScreen();
        return;
    }

    logEvent(ch.reply);
    if (countsAsVisitor) {
        finishVisitorTurn();
    } else {
        openScreen('screen-train');
        updateUI();
    }
}

function startTradeDialogue() {
    document.getElementById('story-choices').style.display = 'none';
    document.getElementById('trade-box').style.display = 'flex';
    document.getElementById('trade-buttons').style.display = 'grid';

    const keys = ['food', 'heat', 'meds', 'lux'];
    const want = keys[Math.floor(Math.random() * keys.length)];
    const payOptions = ['fuel', 'food', 'heat', 'meds', 'lux'].filter(function(k) { return k !== want; });
    const pay = payOptions[Math.floor(Math.random() * payOptions.length)];

    const roll = Math.random();
    let mode = 'normal';
    let name = "Местный житель";
    let avatar = "Торг";
    let img = "img/npc_trader.png";
    let text = pickUniqueLine(NORMAL_BUYER_LINES);

    if (roll < 0.24) {
        mode = 'pity';
        name = "Просящий (Жалость)";
        avatar = "Просьба";
        img = "img/npc_woman.png";
        text = pickUniqueLine(PITY_BUYER_LINES);
    } else if (roll < 0.45) {
        mode = 'threat';
        name = "Вымогатель (Угроза)";
        avatar = "Угроза";
        img = "img/npc_bandit.png";
        text = pickUniqueLine(THREAT_BUYER_LINES);
    }

    if (Math.random() < 0.28 && state.stationIndex < STATIONS.length - 1 && !state.nextStationRumor) {
        const nextSt = STATIONS[state.stationIndex + 1];
        const rItem = keys[Math.floor(Math.random() * keys.length)];
        const rDir = Math.random() < 0.5 ? 0.2 : -0.2;
        const rumorStr = 'Слух (' + nextSt.name + '): ' + BASE_PRICES[rItem].name + (rDir > 0 ? ' +20%' : ' -20%');
        state.rumors.push(rumorStr);
        state.nextStationRumor = { item: rItem, mod: rDir };
        text += ' [Шепотом: ' + rumorStr + ']';
    }

    state.currentDialogue = { want: want, pay: pay, mode: mode };
    const imgEl = document.getElementById('npc-img');
    imgEl.style.display = 'block';
    imgEl.src = img;
    document.getElementById('npc-avatar').innerText = avatar;
    document.getElementById('npc-name').innerText = name;
    document.getElementById('npc-text').innerText = text;
    document.getElementById('trade-want-name').innerText = BASE_PRICES[want].name;
    document.getElementById('trade-pay-name').innerText = BASE_PRICES[pay].name;

    const slider = document.getElementById('trade-qty');
    slider.min = 1;
    slider.max = Math.max(1, state.resources[want]);
    slider.value = 1;
    updateTradeCalc();
    openScreen('screen-dialogue');
}

function getMarginByMode(mode) {
    const buffBonus = (state.stationBuff === 'price_up') ? 0.15 : 0;
    if (mode === 'pity') return -0.20 + buffBonus;
    if (mode === 'threat') return 0.0 + buffBonus;
    return 0.20 + buffBonus;
}

function updateTradeCalc() {
    const qty = parseInt(document.getElementById('trade-qty').value);
    document.getElementById('trade-qty-val').innerText = qty;
    const station = STATIONS[state.stationIndex];
    const dlg = state.currentDialogue;

    const margin = getMarginByMode(dlg.mode);
    const sellUnit = BASE_PRICES[dlg.want].price * (1 + station.modifiers[dlg.want] + margin);
    const buyUnit = BASE_PRICES[dlg.pay].price * (1 + station.modifiers[dlg.pay]);
    const rec = Math.floor((qty * sellUnit) / buyUnit);

    const modeTag = dlg.mode === 'pity' ? 'скидка -20%' : (dlg.mode === 'threat' ? 'без наценки' : '+20%');
    document.getElementById('trade-rate').innerText = 
        '1 ' + BASE_PRICES[dlg.want].unit + ' = ' + (sellUnit / buyUnit).toFixed(1) + ' ' + BASE_PRICES[dlg.pay].unit + ' (' + modeTag + ')';
    document.getElementById('trade-receive').innerText = rec + ' ' + BASE_PRICES[dlg.pay].unit + ' (' + BASE_PRICES[dlg.pay].name + ')';
    document.getElementById('btn-accept-trade').disabled = (rec <= 0 || state.resources[dlg.want] < qty);
}

function confirmTrade() {
    const qty = parseInt(document.getElementById('trade-qty').value);
    const station = STATIONS[state.stationIndex];
    const dlg = state.currentDialogue;
    const margin = getMarginByMode(dlg.mode);

    const sellUnit = BASE_PRICES[dlg.want].price * (1 + station.modifiers[dlg.want] + margin);
    const buyUnit = BASE_PRICES[dlg.pay].price * (1 + station.modifiers[dlg.pay]);
    const rec = Math.floor((qty * sellUnit) / buyUnit);

    state.resources[dlg.want] -= qty;
    state.resources[dlg.pay] += rec;

    let msg = 'Сделка: отдали ' + qty + ' ' + BASE_PRICES[dlg.want].unit + ' (' + BASE_PRICES[dlg.want].name + '), получили ' + rec + ' ' + BASE_PRICES[dlg.pay].unit + ' (' + BASE_PRICES[dlg.pay].name + '). ';
    if (dlg.mode === 'pity') {
        state.respect = Math.min(100, state.respect + 6);
        msg += 'Помогли нуждающимся (Уважение +6).';
    }
    logEvent(msg);
    finishVisitorTurn();
}

function declineTrade() {
    const dlg = state.currentDialogue;
    if (dlg && dlg.mode === 'pity') {
        state.respect -= 8;
        logEvent('Вы отказали просящему. Экипаж осуждает (Уважение -8).');
    } else if (dlg && dlg.mode === 'threat') {
        if (Math.random() < 0.5) {
            state.nightThreatPending = true;
            logEvent('Вымогатель ушел, бросив: Жди гостей ночью!');
        } else {
            logEvent('Вымогатель попятился и сбежал — он блефовал.');
        }
} else {
logEvent('Вы отказали клиенту.');
}
finishVisitorTurn();
}
function finishVisitorTurn() {
state.visitorsToday++;
openScreen('screen-train');
if (state.visitorsToday >= getMaxVisitorsToday()) {
startEvening();
} else {
updateUI();
}
}
function repairWagons() {
const repairCost = state.companions.includes('petrovich') ? 5 : 8;
if (state.resources.fuel < repairCost) return;
state.resources.fuel -= repairCost;
state.wagons.loco = Math.min(100, state.wagons.loco + 30);
state.wagons.staff = Math.min(100, state.wagons.staff + 30);
state.wagons.pass = Math.min(100, state.wagons.pass + 30);
logEvent('Бригада отремонтировала ходовую и котлы вагонов (+30% прочности, -' + repairCost + ' л топлива).');
renderInventory();
updateUI();
}
function attachCargoWagon() {
if (state.wagons.cargo || state.resources.fuel < 15 || state.resources.heat < 2) return;
state.resources.fuel -= 15;
state.resources.heat -= 2;
state.wagons.cargo = true;
state.wagons.cargoHp = 100;
logEvent('К составу прицеплен Грузовой вагон! Добыча во всех вылазках увеличена на +25%.');
renderInventory();
updateUI();
}
function cheerCrew() {
if (state.resources.lux < 1) return;
state.resources.lux -= 1;
state.respect = Math.min(100, state.respect + 10);
logEvent('Вы раздали экипажу табак и спирт из запасов (-1 шт. Роскоши). Боевой дух вырос (+10% Уважения)!');
renderInventory();
updateUI();
}
function sellWeapon() {
if (state.weapons < 1) return;
state.weapons -= 1;
state.resources.fuel += 20;
logEvent('Вы продали один карабин местным охотникам за 20 л топлива.');
renderInventory();
updateUI();
}
function craftItem(recipeId) {
const rec = RECIPES.find(function(r) { return r.id === recipeId; });
if (!rec) return;
for (let res in rec.cost) state.resources[res] -= rec.cost[res];
for (let g in rec.gain) {
if (g === 'respect') state.respect = Math.min(100, state.respect + rec.gain[g]);
else state.resources[g] += rec.gain[g];
}
logEvent('Скрафтили: ' + rec.name);
renderCraft();
updateUI();
}
function startEvening() {
    playSound('snd-night');
    const st = STATIONS[state.stationIndex];
    const restImg = document.getElementById('rest-bg');
    if (restImg && st.restBg) {
        restImg.style.display = 'block';
        restImg.src = st.restBg;
    }

    if (!state.milaPresent) {
        finishDayNight('');
        return;
    }

    const ev = MILA_EVENINGS[(state.totalDays - 1) % MILA_EVENINGS.length];
    const isSick = state.totalDays <= 4;

    document.getElementById('mila-talk-text').innerText = ev.text;
    document.getElementById('mila-sick-warn').innerText = isSick
        ? 'У Милы жар! (Пропущено дней без лекарств: ' + state.milaUnhealedDays + '/2)'
        : 'Мила согрелась и готова завтра снова помогать у прилавка!';

    const box = document.getElementById('mila-choices');
    box.innerHTML = '';

    if (isSick) {
        const btnHeal = document.createElement('button');
        btnHeal.className = 'btn primary';
        btnHeal.innerText = 'Дать таблетки (-1 шт. Мед.) и успокоить';
        btnHeal.disabled = (state.resources.meds < 1);
        btnHeal.onclick = function() {
            state.resources.meds -= 1;
            state.milaUnhealedDays = 0;
            openScreen('screen-train');
            finishDayNight('Вы дали Миле лекарство (-1 шт. Мед.), жар спал. ');
        };
        box.appendChild(btnHeal);
    }

    if (ev.craving) {
        const btnTreat = document.createElement('button');
        btnTreat.className = 'btn primary';
        btnTreat.innerText = ev.cravingLabel;
        btnTreat.disabled = ((state.resources[ev.craving] || 0) < 1);
        btnTreat.onclick = function() {
            state.resources[ev.craving] -= 1;
            state.respect = Math.min(100, state.respect + 6);
            handleMilaUnhealed('Вы порадовали Милу угощением (+6% Уважения). ');
        };
        box.appendChild(btnTreat);
    }

    ev.choices.forEach(function(ch) {
        const btn = document.createElement('button');
        btn.className = 'btn';
        btn.innerText = ch.label;
        btn.onclick = function() {
            state.respect = Math.min(100, Math.max(0, state.respect + ch.val));
            handleMilaUnhealed(ch.reply + ' ');
        };
        box.appendChild(btn);
    });

    openScreen('screen-daughter');
}

function handleMilaUnhealed(prefix) {
    openScreen('screen-train');
    if (state.totalDays <= 4) {
        state.milaUnhealedDays++;
        if (state.milaUnhealedDays >= 2) {
            state.milaPresent = false;
            state.respect -= 20;
            finishDayNight(prefix + 'ТРАГЕДИЯ: Два дня без лекарств — ночью Мила в бреду сбежала искать маму Нину... Уважение -20. ');
            return;
        }
        prefix += 'Мила всю ночь металась в жару без лекарств... ';
    }
    finishDayNight(prefix);
}

function finishDayNight(prefixNote) {
    stopSound('snd-night');
    const foodNeed = Math.ceil((state.crew + (state.milaPresent ? 1 : 0)) / 2);
    let heatNeed = 3;
    if (state.upgrades.includes('warm_walls')) heatNeed -= 1;
    if (state.companions.includes('zina')) heatNeed -= 1;
    if (state.stationBuff === 'draft_debuff') heatNeed += 1;
    if (state.wagons && state.wagons.pass < 60) heatNeed += 1;
    heatNeed = Math.max(1, heatNeed);

    state.resources.food -= foodNeed;
    state.resources.heat -= heatNeed;

    let rep = (prefixNote || '') + 'Ночь прошла (-' + foodNeed + ' шт. еды, -' + heatNeed + ' шт. тепла). ';
    if (state.resources.food < 0) { state.resources.food = 0; state.respect -= 15; rep += 'Голод! Уважение -15. '; }
    if (state.resources.heat < 0) { state.resources.heat = 0; state.respect -= 15; rep += 'Вагоны промерзли! Уважение -15. '; }

    if (state.badCrewCount > 0 && !state.traitorHintGiven) {
        state.traitorHintGiven = true;
        rep += 'Утром команда жалуется на пропажу вещей в тамбуре... ';
    } else if (state.badCrewCount > 0 && state.traitorHintGiven) {
        state.badCrewCount--;
        state.crew = Math.max(1, state.crew - 1);
        state.traitorHintGiven = false;
        if (Math.random() < 0.10 && state.crew > 1) {
            state.crew--;
            rep += 'УЖАС НОЧЬЮ: Попутчик оказался убийцей! Он зарезал одного из наших, украл 8л топлива и сбежал! ';
        } else {
            rep += 'Разоблачен вор из новых попутчиков! Он украл 8л топлива и сбежал в метель. ';
        }
        state.resources.fuel = Math.max(0, state.resources.fuel - 8);
        state.weapons = Math.min(state.weapons, state.crew);
    }

    state.dayOnStation++;
    state.totalDays++;
    state.visitorsToday = 0;
    state.crewBusyToday = 0;
    state.teamTalkedToday = false;

    if (state.milaPresent && state.totalDays === 5) {
        rep += 'Мила поправилась и теперь помогает вам у прилавка (+1 клиент в день)! ';
    }

    let raidChance = state.dayOnStation === 2 ? 0.25 : 0.55;
    if (state.stationBuff === 'price_up') raidChance += 0.20;
    if (state.nightThreatPending) raidChance = 1.0;

    const wasThreat = state.nightThreatPending;
    state.nightThreatPending = false;

    logEvent(rep);
    updateUI();

    if (Math.random() < raidChance && state.respect > 0) {
        document.getElementById('raid-title').innerText = wasThreat ? 'НОЧНАЯ МЕСТЬ ВЫМОГАТЕЛЕЙ!' : 'НАПАДЕНИЕ МАРОДЕРОВ!';
        document.getElementById('raid-desc').innerText = 'Вооруженная банда окружила состав в темноте.';
        document.getElementById('raid-pay').innerText = 'Откупиться (12л топлива) — 100%';
        const armorBonus = (state.upgrades.includes('armor_plates') ? 10 : 0) + (state.companions.includes('gleb') ? 15 : 0);
        const chance = Math.min(95, (state.crew + state.weapons) * 16 + armorBonus);
        document.getElementById('raid-fight-chance').innerText = chance + '%';
        openScreen('screen-raid');
    }
}

function getDangerPenalty(dangerText) {
    if (dangerText === 'Высокая') return -33;
    if (dangerText === 'Средняя') return -20;
    return 0;
}

function setupExpedition() {
    document.getElementById('exp-setup-box').style.display = 'block';
    document.getElementById('exp-event-box').style.display = 'none';

    const st = STATIONS[state.stationIndex];
    const openSpots = st.spots.filter(function(s) { return state.unlockedSpots.includes(s.id); });
    if (!openSpots.some(function(s) { return s.id === state.selectedSpotId; })) {
        state.selectedSpotId = openSpots[0].id;
    }

    const list = document.getElementById('exp-spots-list');
    list.innerHTML = '';
    openSpots.forEach(function(sp) {
        const div = document.createElement('div');
        div.className = 'spot-card' + (sp.id === state.selectedSpotId ? ' selected' : '');
        div.innerHTML = '<b>' + sp.title + '</b><br><small>' + sp.focus + ' | Опасность: ' + sp.danger + '</small>';
        div.onclick = function() {
            state.selectedSpotId = sp.id;
            setupExpedition();
        };
        list.appendChild(div);
    });

    const freeCrew = Math.max(0, state.crew - state.crewBusyToday);
    const slider = document.getElementById('exp-people');
    slider.min = freeCrew > 0 ? 1 : 0;
    slider.max = freeCrew;
    slider.value = freeCrew > 0 ? 1 : 0;
    document.getElementById('exp-people-max').innerText = freeCrew + ' (свободно)';
    document.getElementById('btn-start-exp').disabled = (freeCrew <= 0);
    updateExpCalc();
}

function updateExpCalc() {
    const cnt = parseInt(document.getElementById('exp-people').value);
    document.getElementById('exp-people-val').innerText = cnt;
    const st = STATIONS[state.stationIndex];
    const spot = st.spots.find(function(s) { return s.id === state.selectedSpotId; }) || st.spots[0];

    const wBonus = Math.min(cnt, state.weapons) * 10;
    const sledBonus = (state.upgrades.includes('sleds') ? 8 : 0) + (state.companions.includes('gleb') ? 15 : 0);
    const buffBonus = (state.stationBuff === 'exp_up') ? 15 : 0;
    const dangerPen = getDangerPenalty(spot.danger);
    const chance = cnt <= 0 ? 0 : Math.max(10, Math.min(95, 32 + cnt * 16 + wBonus + sledBonus + buffBonus + dangerPen));
    document.getElementById('exp-chance').innerText = chance + '%';
}

function grantExpeditionReward(spot, mult, extraBonus) {
    const cargoMult = (state.wagons && state.wagons.cargo) ? 1.25 : 1.0;
    for (let k in spot.reward) {
        if (k === 'weapon') {
            if (mult >= 1) state.weapons = Math.min(state.crew, state.weapons + spot.reward[k]);
        } else {
            const val = Math.max(1, Math.round(spot.reward[k] * mult * cargoMult));
            state.resources[k] += val;
        }
    }
    if (extraBonus) {
        for (let b in extraBonus) {
            if (b === 'weapon') state.weapons = Math.min(state.crew, state.weapons + extraBonus[b]);
            else if (b === 'respect') state.respect = Math.min(100, state.respect + extraBonus[b]);
            else if (state.resources[b] !== undefined) state.resources[b] += extraBonus[b];
        }
    }
}

function startExpedition() {
    const cnt = parseInt(document.getElementById('exp-people').value);
    if (cnt <= 0) return;

    const st = STATIONS[state.stationIndex];
    const spot = st.spots.find(function(s) { return s.id === state.selectedSpotId; }) || st.spots[0];

    const wBonus = Math.min(cnt, state.weapons) * 10;
    const sledBonus = (state.upgrades.includes('sleds') ? 8 : 0) + (state.companions.includes('gleb') ? 15 : 0);
    const buffBonus = (state.stationBuff === 'exp_up') ? 15 : 0;
    const dangerPen = getDangerPenalty(spot.danger);
    const chance = Math.max(10, Math.min(95, 32 + cnt * 16 + wBonus + sledBonus + buffBonus + dangerPen));

    state.crewBusyToday += cnt;

    if (state.fakeSpots.includes(spot.id)) {
        openScreen('screen-train');
        logEvent('Наводчик обманул! Точка ' + spot.title + ' оказалась пустой и разграбленной до нас.');
        updateUI();
        return;
    }

    // 1. Встреча с инопланетным ученым (1 уникальная глава на станцию при вылазке)
if (!state.alienScientistDoneOnStation && ALIEN_SCIENTIST_CHAPTERS[st.id] && Math.random() < 0.45) {
state.alienScientistDoneOnStation = true;
const chp = ALIEN_SCIENTIST_CHAPTERS[st.id];
showExpeditionChoice(chp.title, chp.text, [
{
label: chp.helpLabel,
fn: function() {
state.alienHelpedCount++;
grantExpeditionReward(spot, 0.5, chp.helpBonus);
state.rumors.push(chp.clue);
openScreen('screen-train');
logEvent(chp.helpReply);
updateUI();
}
},
{
label: chp.ignoreLabel,
fn: function() {
grantExpeditionReward(spot, 0.5, null);
openScreen('screen-train');
logEvent(chp.ignoreReply);
updateUI();
}
}
]);
return;
}
// 2. Двухшаговый сценарий вылазки (из 24 уникальных)
let availScens = EXPEDITION_SCENARIOS.filter(function(sc) { return !state.usedExpScenarios.includes(sc.id); });
if (availScens.length === 0) { state.usedExpScenarios = []; availScens = EXPEDITION_SCENARIOS.slice(); }
const scen = availScens[Math.floor(Math.random() * availScens.length)];
state.usedExpScenarios.push(scen.id);
const safeChance = Math.min(95, chance + 25);
    showExpeditionChoice(scen.title + ' (' + spot.title + ')', scen.text, [
        {
            label: scen.safeLabel + ' (Шанс ' + safeChance + '%)',
            fn: function() {
                openScreen('screen-train');
                if (Math.random() * 100 <= safeChance) {
                    grantExpeditionReward(spot, 0.5, null);
                    state.respect = Math.min(100, state.respect + 3);
                    logEvent('Отряд (' + cnt + ' чел.) забрал часть припасов у входа и без потерь вернулся в вагон.');
                } else {
                    state.respect -= 4;
                    logEvent('Отряд (' + cnt + ' чел.) не смог пробиться даже ко входу — слишком мало людей и оружия. Вернулись пустыми!');
                }
                updateUI();
            }
        },
        {
            label: scen.riskLabel + ' (Шанс ' + chance + '%)',
            fn: function() {
                openScreen('screen-train');
                if (Math.random() * 100 <= chance) {
                    grantExpeditionReward(spot, 1.0, scen.riskWinBonus);
                    state.respect = Math.min(100, state.respect + 7);
                    logEvent(scen.riskWinText);
                } else {
                    if (state.alienHelpedCount > 0 && !state.alienDebtRepaid && Math.random() < 0.15) {
                        state.alienDebtRepaid = true;
                        grantExpeditionReward(spot, 0.5, null);
                        openScreen('screen-train');
                        logEvent('ВНЕЗАПНО С НЕБА УДАРИЛ СИНИЙ ЛУЧ! Спустился знакомый пришелец в серебристом скафандре, импульсом парализовал монстра со щупальцами и произнес: «Теперь мы в расчете, человек. Уходите!» Отряд спасен и вынес часть добычи!');
                        updateUI();
                        return;
                    }

                    const docSave = state.companions.includes('elena') && Math.random() < 0.25;
                    if (chance < 60 && state.crew > 1 && !docSave) {
                        state.crew--;
                        state.crewBusyToday = Math.max(0, state.crewBusyToday - 1);
                        state.weapons = Math.min(state.weapons, state.crew);
                        state.respect -= 15;
                        logEvent(scen.riskLoseText + ' В схватке погиб член отряда! (Экипаж -1, добыча потеряна).');
                    } else {
                        state.respect -= 6;
                        logEvent(docSave ? scen.riskLoseText + ' Врач Елена спасла раненого бойца, но вся добыча потеряна!' : scen.riskLoseText);
                    }
                }
                updateUI();
}
}
]);
}
function showExpeditionChoice(title, text, choices) {
document.getElementById('exp-setup-box').style.display = 'none';
const box = document.getElementById('exp-event-box');
box.style.display = 'flex';
document.getElementById('exp-event-title').innerText = title;
document.getElementById('exp-event-text').innerText = text;
const chBox = document.getElementById('exp-event-choices');
chBox.innerHTML = '';
choices.forEach(function(c) {
const btn = document.createElement('button');
btn.className = 'btn';
btn.innerText = c.label;
btn.onclick = c.fn;
chBox.appendChild(btn);
});
}
function resolveRaid(choice) {
openScreen('screen-train');
const armorBonus = (state.upgrades.includes('armor_plates') ? 10 : 0) + (state.companions.includes('gleb') ? 15 : 0);
const chance = Math.min(95, (state.crew + state.weapons) * 16 + armorBonus);
const lossMult = state.upgrades.includes('stash') ? 0.5 : 1;
if (choice === 'pay') {
if (state.resources.fuel >= 12) { state.resources.fuel -= 12; logEvent('Откупились 12л топлива.'); }
else { state.resources.food = Math.max(0, state.resources.food - 4); logEvent('Забрали 4 шт. еды.'); }
} else if (choice === 'fight') {
if (Math.random() * 100 <= chance) {
state.resources.fuel += 10; state.resources.lux += 1; state.respect = Math.min(100, state.respect + 10);
logEvent('Победа! Трофеи: +10л топлива, +1 шт. роскоши. Уважение +10.');
} else {
const lostFuel = Math.round(14 * lossMult);
state.resources.fuel = Math.max(0, state.resources.fuel - lostFuel);
state.respect -= 12;
const docSave = state.companions.includes('elena') && Math.random() < 0.25;
if (state.crew > 1 && Math.random() < 0.4 && !docSave) {
state.crew--;
state.weapons = Math.min(state.weapons, state.crew);
logEvent('Тяжелое поражение! Погиб член экипажа, слито ' + lostFuel + 'л топлива. Уважение -12.');
} else {
logEvent('Поражение! Бандиты слили ' + lostFuel + 'л топлива. Уважение -12.');
}
}
} else {
state.respect -= 15;
logEvent('Спрятались в вагонах. Ресурсы целы, Уважение -15.');
}
updateUI();
}
function travelToNext() {
playSound('snd-move');
const nextIdx = state.stationIndex + 1;
const nextName = STATIONS[nextIdx] ? STATIONS[nextIdx].name : 'Сочи';
// С вероятностью 65% на перегоне происходит уникальная поломка
if (nextIdx < STATIONS.length - 1 && Math.random() < 0.65) {
let availBr = TRAVEL_BREAKDOWNS.filter(function(b) { return !state.usedBreakdowns.includes(b.id); });
if (availBr.length === 0) { state.usedBreakdowns = []; availBr = TRAVEL_BREAKDOWNS.slice(); }
const br = availBr[Math.floor(Math.random() * availBr.length)];
state.usedBreakdowns.push(br.id);
document.getElementById('travel-title').innerText = 'ЧП на перегоне: ' + br.title;
document.getElementById('travel-status-text').innerText = br.text;
const chBox = document.getElementById('travel-choices');
chBox.style.display = 'flex';
chBox.innerHTML = '';
br.choices.forEach(function(ch) {
const btn = document.createElement('button');
btn.className = 'btn';
btn.innerText = ch.label;
let canPay = true;
for (let k in ch.cost) {
if ((state.resources[k] || 0) < ch.cost[k]) canPay = false;
}
if (!canPay) btn.disabled = true;
btn.onclick = function() {
for (let k in ch.cost) state.resources[k] -= ch.cost[k];
if (ch.dmg && state.wagons) {
state.wagons[ch.dmg.wagon] = Math.max(20, state.wagons[ch.dmg.wagon] - ch.dmg.val);
}
chBox.style.display = 'none';
completeTravel(ch.reply + ' ');
};
chBox.appendChild(btn);
});
openScreen('screen-travel');
return;
}
document.getElementById('travel-title').innerText = 'Состав в пути...';
document.getElementById('travel-choices').style.display = 'none';
document.getElementById('travel-status-text').innerText =
'Полярный экспресс рассекает метель. Следующая остановка: ' + nextName + '...';
openScreen('screen-travel');
setTimeout(function() {
completeTravel('');
}, 2200);
}
function completeTravel(travelPrefix) {
const fuelNeed = getTravelFuelCost();
state.resources.fuel -= fuelNeed;
state.resources.heat -= 3;
state.stationIndex++;
state.dayOnStation = 1;
state.visitorsToday = 0;
state.crewBusyToday = 0;
state.teamTalkedToday = false;
state.observerDoneOnStation = false;
state.companionJoinedOnStation = false;
state.easterEggDoneOnStation = false;
state.candidateResolvedOnStation = false;
state.noCandidateRollDone = false;
state.cannibalDoneOnStation = false;
state.slaverDoneOnStation = false;
state.alienScientistDoneOnStation = false;
state.stationStoryIndex = 0;
state.stationBuff = "none";
if (state.upgrades.includes('samovar')) state.resources.lux += 1;
if (state.upgrades.includes('stove')) state.respect = Math.min(100, state.respect + 5);
if (state.companions.includes('zina')) state.respect = Math.min(100, state.respect + 3);
const nextSt = STATIONS[state.stationIndex];
if (state.nextStationRumor) {
if (Math.random() >= 0.25) nextSt.modifiers[state.nextStationRumor.item] = state.nextStationRumor.mod;
state.nextStationRumor = null;
}
if (state.stationIndex >= STATIONS.length - 1) {
clearSave();
if (state.crew >= 6 && state.milaPresent) {
showEnding("ПОБЕДА: БЕРЕГ СОЧИ", 'Черный диск над морем разошелся — сквозь тучи пробилось настоящее солнце! С вами ' + state.crew + ' чел. и дочка Мила. Вы сидите на теплом берегу и верите, что скоро найдете и маму Нину.');
} else if (state.crew >= 6 && !state.milaPresent) {
showEnding("ГОРЬКАЯ ПОБЕДА: СОЧИ", 'Вы довели состав до моря и солнца (' + state.crew + ' чел.), но место рядом у костра пустует — Мила потерялась в вечной ночи...');
} else {
showEnding("ПОХИЩЕНИЕ", 'Вы доехали до Сочи, но в поезде осталось меньше 6 человек (' + state.crew + '). Ночью с неба спустился луч и забрал выживших...');
}
return;
}
let eventMsg = (travelPrefix || '') + 'Прибыли на станцию: ' + nextSt.name + '. ';
if ((!state.alienAttackHappened && state.stationIndex === 3) || Math.random() < 0.10) {
state.alienAttackHappened = true;
const lightBonus = (state.upgrades.includes('spotlight') ? 12 : 0) + (state.companions.includes('arkadiy') ? 15 : 0);
const defChance = Math.min(90, (state.crew + state.weapons) * 16 + lightBonus);
if (Math.random() * 100 > defChance && state.crew > 1) {
state.crew--;
state.weapons = Math.min(state.weapons, state.crew);
eventMsg += 'В ПУТИ НАПАЛИ СУЩЕСТВА ИЗ ТЬМЫ! Одного человека утащили в небо...';
} else {
eventMsg += 'В пути состав атаковали твари из темноты, но прожектор и экипаж отбили атаку!';
}
}
openScreen('screen-train');
logEvent(eventMsg);
updateUI();
}
const INTRO_SLIDES = [
{
title: "Глава I: Когда погасло солнце",
img: "img/intro_1.jpg",
text: "Всё началось ровно месяц назад. В обычный полдень небо заволокло непроглядной тьмой — гигантский чёрный диск закрыл солнце. Мороз сковал города за трое суток. Мы жгли мебель в квартире, топили снег на свечах и пытались выжить в замерзающем городе...",
btn: "Далее"
},
{
title: "Глава II: Полярный экспресс",
img: "img/intro_2.jpg",
text: "Неделю назад жена Нина ушла в соседний квартал за лекарствами для нашей дочки Милы — и бесследно пропала в ледяной мгле. Взяв на руки горящую в жару Милу, я вышел на старый узел в Воркуте. Там мы встретили троих отчаявшихся путников и завели тепловоз на запасном пути. Наш единственный шанс выжить и найти Нину — прорваться на юг, в Сочи...",
btn: "Взойти на борт (Начать рейс)"
}
];
let introStep = 0;
function showIntroSlide(step) {
introStep = step;
const sl = INTRO_SLIDES[step];
document.getElementById('intro-title').innerText = sl.title;
const imgEl = document.getElementById('intro-img');
imgEl.style.display = 'block';
imgEl.src = sl.img;
document.getElementById('intro-text').innerText = sl.text;
document.getElementById('btn-intro-next').innerText = sl.btn;
openScreen('screen-intro');
}
function askExitOrReset() {
if (confirm('Выйти из игры или начать новый рейс? (Текущий прогресс автоматически сохранен)')) {
if (confirm('Нажмите ОК, чтобы сбросить сохранение и начать заново, или Отмена — чтобы просто закрыть игру.')) {
state.stationIndex = 0;
clearSave();
location.reload();
} else {
window.close();
}
}
}
window.addEventListener('beforeunload', function(e) {
saveGame();
e.preventDefault();
e.returnValue = '';
});
document.addEventListener('DOMContentLoaded', function() {
loadGame();
document.getElementById('btn-intro-next').addEventListener('click', function() {
playSound('snd-bgm');
if (introStep === 0) {
showIntroSlide(1);
} else {
openScreen('screen-train');
updateUI();
}
});
document.getElementById('btn-visitor').addEventListener('click', nextVisitor);
document.getElementById('btn-team-talk').addEventListener('click', talkToCrew);
document.getElementById('btn-exp').addEventListener('click', function() { openScreen('screen-expedition'); });
document.getElementById('btn-craft').addEventListener('click', function() { openScreen('screen-craft'); });
document.getElementById('btn-inv').addEventListener('click', function() { openScreen('screen-inventory'); });
document.getElementById('btn-rumors').addEventListener('click', function() { openScreen('screen-rumors'); });
document.getElementById('btn-map').addEventListener('click', function() { openScreen('screen-map'); });
document.getElementById('btn-exit').addEventListener('click', askExitOrReset);
document.querySelectorAll('.back-train').forEach(function(b) {
b.addEventListener('click', function() { openScreen('screen-train'); });
});
document.getElementById('trade-qty').addEventListener('input', updateTradeCalc);
document.getElementById('btn-accept-trade').addEventListener('click', confirmTrade);
document.getElementById('btn-decline-trade').addEventListener('click', declineTrade);
document.getElementById('exp-people').addEventListener('input', updateExpCalc);
document.getElementById('btn-start-exp').addEventListener('click', startExpedition);
document.getElementById('raid-pay').addEventListener('click', function() { resolveRaid('pay'); });
document.getElementById('raid-fight').addEventListener('click', function() { resolveRaid('fight'); });
document.getElementById('raid-hide').addEventListener('click', function() { resolveRaid('hide'); });
document.getElementById('btn-travel').addEventListener('click', travelToNext);
document.getElementById('btn-restart').addEventListener('click', function() {
state.stationIndex = 0;
clearSave();
location.reload();
});
if (!localStorage.getItem('polar_express_save_v1')) {
showIntroSlide(0);
} else {
updateUI();
}
});