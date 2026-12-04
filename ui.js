function openScreen(screenId) {
    document.querySelectorAll('.screen').forEach(function(s) {
        s.classList.remove('active');
    });
    document.getElementById(screenId).classList.add('active');

    if (screenId === 'screen-map') renderMap();
    if (screenId === 'screen-inventory') renderInventory();
    if (screenId === 'screen-expedition') setupExpedition();
    if (screenId === 'screen-craft') renderCraft();
    if (screenId === 'screen-rumors') renderRumors();
}

function getMaxVisitorsToday() {
    return (state.milaPresent && state.totalDays > 4) ? 6 : 5;
}

function getTravelFuelCost() {
    let cost = 22;
    if (state.upgrades.includes('fuel_pump')) cost -= 4;
    if (state.companions.includes('petrovich')) cost -= 3;
    if (state.wagons && state.wagons.loco < 60) cost += 5;
    return Math.max(10, cost);
}

function updateWagonsUI() {
    if (!state.wagons) {
        state.wagons = { loco: 100, staff: 100, pass: 100, cargo: false, cargoHp: 100 };
    }
    const w = state.wagons;
    const setCard = function(id, label, val, isDamaged) {
        const el = document.getElementById(id);
        if (!el) return;
        el.innerHTML = label + '<br><b>' + val + '</b>';
        el.className = 'wagon-card' + (isDamaged ? ' damaged' : '');
    };
    setCard('w-loco', 'ТЭП70', w.loco + '%', w.loco < 70);
    setCard('w-staff', 'Штабной', w.staff + '%', w.staff < 70);
    setCard('w-pass', 'Плацкарт', w.pass + '%', w.pass < 70);
    setCard('w-cargo', 'Грузовой', w.cargo ? (w.cargoHp + '%') : 'Нет', w.cargo && w.cargoHp < 70);
}

function updateUI() {
    document.getElementById('res-fuel').innerText = state.resources.fuel;
    document.getElementById('res-food').innerText = state.resources.food;
    document.getElementById('res-heat').innerText = state.resources.heat;
    document.getElementById('res-meds').innerText = state.resources.meds;
    document.getElementById('res-lux').innerText = state.resources.lux;
    document.getElementById('crew-count').innerText = state.crew;
    document.getElementById('respect-val').innerText = state.respect;
    document.getElementById('rumor-count').innerText = state.rumors.length + state.activeQuests.length;

    updateWagonsUI();

    const milaEl = document.getElementById('mila-status');
    if (!state.milaPresent) {
        milaEl.innerText = "Сбежала в ночь...";
        milaEl.style.color = "#f85149";
    } else if (state.totalDays <= 4) {
        milaEl.innerText = "Жар (нужны лекарства)";
        milaEl.style.color = "#d29922";
    } else {
        milaEl.innerText = "Помогает в лавке (+1 клиент)";
        milaEl.style.color = "#7ee787";
    }

    const station = STATIONS[state.stationIndex] || STATIONS[0];
    const locView = document.getElementById('location-view');
    locView.className = station.theme;

    const bgImg = document.getElementById('location-bg');
    if (station.bg) {
        bgImg.style.display = 'block';
        bgImg.src = station.bg;
    }

    document.getElementById('loc-name').innerText = station.name;
    document.getElementById('day-counter').innerText = 
        'День ' + state.dayOnStation + ' (мин. 2) | Клиенты: ' + state.visitorsToday + '/' + getMaxVisitorsToday();

    const pFood = Math.round(BASE_PRICES.food.price * (1 + station.modifiers.food));
    const pHeat = Math.round(BASE_PRICES.heat.price * (1 + station.modifiers.heat));
    const pMeds = Math.round(BASE_PRICES.meds.price * (1 + station.modifiers.meds));
    const pLux  = Math.round(BASE_PRICES.lux.price  * (1 + station.modifiers.lux));
    document.getElementById('price-ticker').innerText = 
        'База: Еда ' + pFood + 'л | Тепло ' + pHeat + 'л | Мед ' + pMeds + 'л | Роск ' + pLux + 'л';

    const btnTeam = document.getElementById('btn-team-talk');
    btnTeam.disabled = (state.crew <= 1 || state.teamTalkedToday);

    saveGame();

    if (state.respect <= 0) {
        clearSave();
        showEnding("ИЗГНАНИЕ", "Экипаж потерял к вам всякое уважение. Вас высадили на пустом полустанке в вечную ночь. Вы замерзли.");
    } else if (state.crew <= 0) {
        clearSave();
        showEnding("ПОЕЗД ОПУСТЕЛ", "Некому вести состав и топить котлы. Полярный экспресс навечно вмерз в рельсы.");
    }
}

function logEvent(text) {
    document.getElementById('event-log').innerText = text;
}
function renderMap() {
    const list = document.getElementById('route-list');
    list.innerHTML = "";
    STATIONS.forEach(function(st, idx) {
        const div = document.createElement('div');
        div.className = 'route-item' + (idx === state.stationIndex ? ' current' : '');
        let status = idx === state.stationIndex ? "Вы здесь" : (idx < state.stationIndex ? "Пройдено" : "Впереди");
        if (idx === state.stationIndex + 1 && state.nextStationRumor) {
            status += " | [!] Есть слух о ценах";
        }
        const title = document.createElement('strong');
        title.innerText = st.name + ' — ';
        const sub = document.createElement('small');
        sub.innerText = status;
        div.appendChild(title);
        div.appendChild(sub);
        list.appendChild(div);
    });

    const fuelNeed = getTravelFuelCost();
    document.getElementById('travel-cost-hint').innerText = 
        'Переезд: -' + fuelNeed + 'л топлива, -3 шт. тепла. Минимум 2 дня на станции.';

    const canTravel = state.dayOnStation >= 2 && state.resources.fuel >= fuelNeed && state.resources.heat >= 3;
    const btn = document.getElementById('btn-travel');
    btn.disabled = !canTravel;
    btn.innerText = state.dayOnStation < 2 
        ? 'Стоять еще ' + (2 - state.dayOnStation) + ' дн.' 
        : (state.resources.fuel < fuelNeed || state.resources.heat < 3 
            ? 'Нужно ' + fuelNeed + 'л топлива и 3 шт. тепла' 
            : 'Отправиться дальше (-' + fuelNeed + 'л топлива, -3 тепла)');
}

function addActionRow(list, titleText, descText, btnText, isPrimary, isDisabled, borderColor, clickFn) {
    const row = document.createElement('div');
    row.className = 'inv-row';
    row.style.alignItems = 'center';
    if (borderColor) row.style.borderColor = borderColor;

    const info = document.createElement('div');
    const strong = document.createElement('strong');
    strong.innerText = titleText;
    const small = document.createElement('small');
    small.style.display = 'block';
    small.innerText = descText;
    info.appendChild(strong);
    info.appendChild(small);
    row.appendChild(info);

    if (btnText) {
        const btn = document.createElement('button');
        btn.className = isPrimary ? 'btn primary' : 'btn';
        btn.style.padding = '8px 10px';
        btn.innerText = btnText;
        btn.disabled = isDisabled;
        btn.onclick = clickFn;
        row.appendChild(btn);
    }
    list.appendChild(row);
}

function renderInventory() {
    const list = document.getElementById('inventory-list');
    list.innerHTML = "";
    for (let key in state.resources) {
        const item = BASE_PRICES[key];
        const row = document.createElement('div');
        row.className = 'inv-row';
        const left = document.createElement('span');
        left.innerText = item.icon + ' ' + item.name;
        const right = document.createElement('strong');
        right.innerText = state.resources[key] + ' ' + item.unit;
        row.appendChild(left);
        row.appendChild(right);
        list.appendChild(row);
    }

    const w = state.wagons || { loco: 100, staff: 100, pass: 100, cargo: false };
    const repairCost = state.companions.includes('petrovich') ? 5 : 8;
    if (w.loco < 100 || w.staff < 100 || w.pass < 100) {
        addActionRow(list, 'Ремонт состава (+30% прочности)', 'Потратить ' + repairCost + ' л топлива', 'Починить', true, state.resources.fuel < repairCost, '#f85149', repairWagons);
    }

    if (!w.cargo && state.stationIndex >= 1) {
        addActionRow(list, 'Прицепить Грузовой вагон', '15л топлива + 2 Тепла (+25% добычи в вылазках)', 'Прицепить', true, (state.resources.fuel < 15 || state.resources.heat < 2), '#58a6ff', attachCargoWagon);
    }

    addActionRow(list, 'Подбодрить команду', 'Раздать 1 шт. Роскоши (+10% Уважения)', 'Раздать', true, state.resources.lux < 1, null, cheerCrew);
    addActionRow(list, 'Оружие: ' + state.weapons + ' / ' + state.crew + ' шт.', 'Продать ствол за 20 л топлива', 'Продать', false, state.weapons < 1, null, sellWeapon);

    state.companions.forEach(function(cId) {
        const comp = COMPANIONS_DATA[cId];
        if (comp) addActionRow(list, comp.name, comp.bonusText, null, false, false, '#58a6ff', null);
    });

    state.upgrades.forEach(function(upId) {
        const up = UPGRADES.find(function(u) { return u.id === upId; });
        if (up) addActionRow(list, '[Улучшение] ' + up.name, up.desc, null, false, false, '#2ea043', null);
    });
}
function renderCraft() {
    const list = document.getElementById('craft-list');
    list.innerHTML = "";
    RECIPES.forEach(function(rec) {
        const isUnlocked = rec.unlocked || state.unlockedRecipes.includes(rec.id);
        if (!isUnlocked) {
            const row = document.createElement('div');
            row.className = 'inv-row';
            row.style.opacity = '0.5';
            row.innerText = '[Закрыто] ' + rec.name + ' — общайтесь со спутниками или выполняйте заказы';
            list.appendChild(row);
            return;
        }

        let canCraft = true;
        for (let res in rec.cost) {
            if ((state.resources[res] || 0) < rec.cost[res]) canCraft = false;
        }
        addActionRow(list, rec.name, rec.desc, 'Сварить', true, !canCraft, null, function() {
            craftItem(rec.id);
        });
    });
}

function renderRumors() {
    const list = document.getElementById('rumor-list');
    list.innerHTML = "";

    state.activeQuests.forEach(function(q) {
        const item = BASE_PRICES[q.need];
        const when = q.nextStation ? 'на следующей станции' : 'через ' + Math.max(0, q.dueDay - state.totalDays) + ' дн.';
        addActionRow(list, '[Заказ] ' + q.npc, 'Подготовить: ' + q.qty + ' ' + item.unit + ' (' + item.name + ') — придет ' + when, null, false, false, '#d29922', null);
    });

    state.rumors.forEach(function(r) {
        const row = document.createElement('div');
        row.className = 'inv-row';
        row.innerText = r;
        list.appendChild(row);
    });

    if (list.innerHTML === "") {
        list.innerHTML = '<div class="inv-row">Записей пока нет. Общайтесь с жителями городов, пришельцами и экипажем.</div>';
    }
}

function openRewardScreen() {
    const list = document.getElementById('reward-list');
    list.innerHTML = "";

    const lockedRec = RECIPES.find(function(r) { return !r.unlocked && !state.unlockedRecipes.includes(r.id); });
    if (lockedRec) {
        const btnRec = document.createElement('button');
        btnRec.className = 'btn primary';
        btnRec.innerText = '[Рецепт] ' + lockedRec.name + ' (' + lockedRec.desc + ')';
        btnRec.onclick = function() {
            state.unlockedRecipes.push(lockedRec.id);
            logEvent('Изучен новый рецепт крафта: ' + lockedRec.name);
            openScreen('screen-train');
            updateUI();
        };
        list.appendChild(btnRec);
    }

    if (state.weapons < state.crew) {
        const btnWep = document.createElement('button');
        btnWep.className = 'btn';
        btnWep.innerText = '[Оружие] Взять карабин (+1 Оружие для отряда)';
        btnWep.onclick = function() {
            state.weapons = Math.min(state.crew, state.weapons + 1);
            logEvent('Получен карабин (+1 Оружие в арсенал).');
            openScreen('screen-train');
            updateUI();
        };
        list.appendChild(btnWep);
    }

    const availUpgrades = UPGRADES.filter(function(u) { return !state.upgrades.includes(u.id); });
    availUpgrades.slice(0, 2).forEach(function(up) {
        const btnUp = document.createElement('button');
        btnUp.className = 'btn';
        btnUp.innerText = '[Поезд] ' + up.name + ' (' + up.desc + ')';
        btnUp.onclick = function() {
            state.upgrades.push(up.id);
            logEvent('Установлено улучшение: ' + up.name);
            openScreen('screen-train');
            updateUI();
        };
        list.appendChild(btnUp);
    });

    openScreen('screen-reward');
}

function showEnding(title, desc) {
    document.getElementById('end-title').innerText = title;
    document.getElementById('end-desc').innerText = desc;
    const endImg = document.getElementById('end-img');
    if (endImg) {
        endImg.style.display = 'block';
        endImg.src = title.includes('СОЧИ') ? 'img/bg_sochi.jpg' : 'img/intro_1.jpg';
    }
    openScreen('screen-gameover');
}
