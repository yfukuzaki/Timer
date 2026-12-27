// 設定・保存・追加機能
// 以前から使っている端末か(保存処理が動く前に調べる)
let returningUser = false;
try { returningUser = !!localStorage.getItem('timerState'); } catch (e) { console.warn(e); }

// --- よく使う時刻 ---
const MAX_FAVORITES = 12;
const TIMETABLE = ['09:40', '10:40', '11:40', '12:40', '14:15', '15:15'];
const timetable = times => times.map((time, i) => ({ name: `${i + 1}限`, time }));

function loadFavorites() {
    try {
        const saved = JSON.parse(localStorage.getItem('favorites'));
        if (Array.isArray(saved)) return saved.slice(0, MAX_FAVORITES);
        // 以前の版を使っていた端末は、時限ボタンを引き継ぐ
        const old = JSON.parse(localStorage.getItem('periods'));
        if (Array.isArray(old)) return timetable(old);
        if (localStorage.getItem('timerState')) return timetable(TIMETABLE);
    } catch (e) { console.warn(e); }
    return [];
}
let favorites = loadFavorites();

function saveFavorites() {
    try { localStorage.setItem('favorites', JSON.stringify(favorites)); }
    catch (e) { showToast('時刻を保存できませんでした'); }
}

function startFavorite(item) {
    if (isRunning) return;
    const [h, m] = item.time.split(':').map(Number);
    if (new Date(trueNow()).setHours(h, m, 0, 0) <= trueNow()) {
        showToast(`${item.name || item.time}の時刻は過ぎています`);
        return;
    }
    resetTimer();
    hourSelect.value = h;
    minSelect.value = m;
    startTimer();
}

// 開始画面のボタン(時刻の早い順)
function renderButtons() {
    const box = document.getElementById('periods');
    box.textContent = '';
    favorites.filter(x => x.time).sort((a, b) => a.time.localeCompare(b.time)).forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.time = item.time;
        btn.textContent = `${item.name} ${item.time}`.trim();
        btn.addEventListener('click', () => startFavorite(item));
        box.appendChild(btn);
    });
}

// 設定の中の編集欄
function renderEditor() {
    const box = document.getElementById('periodInputs');
    box.textContent = '';
    const button = (text, action, parent = box) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'fav-action';
        b.textContent = text;
        b.addEventListener('click', e => {
            e.stopPropagation();
            action();
            saveFavorites();
            renderEditor();
            renderButtons();
        });
        parent.appendChild(b);
    };
    favorites.forEach((item, i) => {
        const row = document.createElement('div');
        row.className = 'fav-row';
        const name = document.createElement('input');
        name.placeholder = '名前(任意)';
        name.maxLength = 8;
        name.value = item.name;
        name.setAttribute('aria-label', '名前');
        const time = document.createElement('input');
        time.type = 'time';
        time.value = item.time;
        time.setAttribute('aria-label', '時刻');
        row.addEventListener('change', () => {
            item.name = name.value.trim();
            item.time = time.value;
            saveFavorites();
            renderButtons();
        });
        row.append(name, time);
        button('削除', () => favorites.splice(i, 1), row);
        box.appendChild(row);
    });
    if (favorites.length < MAX_FAVORITES) button('＋追加', () => favorites.push({ name: '', time: '' }));
    if (!favorites.length) button('例:時間割を入れる', () => favorites = timetable(TIMETABLE));
}

saveFavorites();
renderEditor();
renderButtons();

syncInitialDisplay();

// --- 状態の保存と復元 ---
function saveState() {
    const el = id => document.getElementById(id);
    try {
        localStorage.setItem('timerState', JSON.stringify({
            mode: currentMode, minutes: el('minIn').value,
            sound: el('soundOn').checked, vibe: el('vibeOn').checked, pre: el('preOn').checked,
            alarm: el('alarmSoundType').value,
            isRunning, isPaused, startTime, targetSeconds, pausedTimeRemaining,
            seq, savedAt: Date.now()
        }));
    } catch (e) { console.warn(e); }
}

function restoreState() {
    const el = id => document.getElementById(id);
    let d = null;
    try { d = JSON.parse(localStorage.getItem('timerState')); } catch (e) { console.warn(e); }
    ['minIn', 'soundOn', 'vibeOn', 'preOn', 'alarmSoundType'].forEach(id => el(id).addEventListener('change', saveState));
    if (!d) return;

    el('minIn').value = d.minutes;
    el('soundOn').checked = d.sound;
    el('vibeOn').checked = d.vibe;
    el('preOn').checked = d.pre;
    el('alarmSoundType').value = d.alarm;
    const radio = document.querySelector(`input[name="mode"][value="${d.mode === 'schedule' ? 'schedule' : 'countdown'}"]`);
    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
    syncInitialDisplay();

    const left = d.isPaused ? d.pausedTimeRemaining : d.targetSeconds - (Date.now() - d.startTime) / 1000;
    // 半日以上前の記録や、1時間以上超過した計測は復元しない
    if (!(d.isRunning || d.isPaused) || Date.now() - d.savedAt > 12 * 3600000 || left < -3600) {
        saveState();
        return;
    }
    seq = d.seq || null;
    targetSeconds = d.targetSeconds;
    pausedTimeRemaining = left;
    lastRemaining = Math.ceil(left);
    isPaused = true;
    if (d.isRunning) {
        startTimer();
        showToast("画面をタップすると音が有効になります");
        document.addEventListener('click', () => { try { getCtx(); } catch (e) { console.warn(e); } }, { once: true });
    } else {
        mainDisplay.innerText = formatTime(Math.ceil(left));
            labelText.innerText = "残り" + unitText(left);
        updateUI();
    }
}
restoreState();

// --- 画面の明るさ ---
const themeSel = document.getElementById('themeSel');
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
try { themeSel.value = localStorage.getItem('theme') || 'auto'; } catch (e) { console.warn(e); }
if (!themeSel.value) themeSel.value = 'auto';
function applyTheme() {
    const theme = themeSel.value === 'auto' ? (darkQuery.matches ? 'dark' : 'light') : themeSel.value;
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = theme === 'light' ? '#f7f7f9' : '#0f0f12';
}
themeSel.addEventListener('change', () => {
    applyTheme();
    try { localStorage.setItem('theme', themeSel.value); } catch (e) { console.warn(e); }
});
darkQuery.addEventListener('change', applyTheme);
applyTheme();

// --- 残り時間のバー ---
const bar = document.createElement('div');
bar.id = 'bar';
bar.appendChild(document.createElement('div'));
mainDisplay.after(bar);
setInterval(() => {
    if (!isRunning && !isPaused) return;
    const left = isPaused ? pausedTimeRemaining : targetSeconds - (Date.now() - startTime) / 1000;
    bar.firstChild.style.width = Math.max(0, Math.min(100, left / targetSeconds * 100)) + '%';
}, 200);

// --- 終了は長押し ---
const stopButton = document.getElementById('stopBtn');
let holdId = null;
const release = () => { clearTimeout(holdId); stopButton.classList.remove('holding'); };
document.addEventListener('click', e => {
    if (e.target.closest('#stopBtn') && e.detail > 0) {
        e.stopImmediatePropagation();
        e.preventDefault();
    }
}, true);
stopButton.addEventListener('pointerdown', () => {
    release();
    stopButton.classList.add('holding');
    holdId = setTimeout(() => { release(); stopButton.click(); }, 800);
});
['pointerup', 'pointercancel', 'pointerleave'].forEach(t => stopButton.addEventListener(t, release));
stopButton.addEventListener('contextmenu', e => e.preventDefault());

// 100分以上は文字を少し小さくする
new MutationObserver(() => {
    mainDisplay.classList.toggle('long', mainDisplay.textContent.length > 5);
    mainDisplay.classList.toggle('longer', mainDisplay.textContent.length > 7);
})
    .observe(mainDisplay, { childList: true, characterData: true, subtree: true });
// 復元した表示にも、すぐに文字の大きさを合わせる
mainDisplay.classList.toggle('long', mainDisplay.textContent.length > 5);
mainDisplay.classList.toggle('longer', mainDisplay.textContent.length > 7);

// --- 連続タイマー ---
const MAX_STEPS = 20;
function loadSteps() {
    try {
        const saved = JSON.parse(localStorage.getItem('steps'));
        if (Array.isArray(saved)) return saved.slice(0, MAX_STEPS);
    } catch (e) { console.warn(e); }
    return returningUser
        ? [{ name: '個人で考える', min: 3 }, { name: 'ペアで話す', min: 5 }, { name: '全体で共有', min: 2 }]
        : [];
}
let steps = loadSteps();

function saveSteps() {
    try { localStorage.setItem('steps', JSON.stringify(steps)); }
    catch (e) { showToast('内容を保存できませんでした'); }
}

// 開始に使う段階(分数が0のものは飛ばす)
function activeSteps() {
    return steps.filter(x => x.min > 0).map((x, i) => ({ name: x.name || `段階${i + 1}`, min: x.min }));
}

function renderSteps() {
    const box = document.getElementById('seqRows');
    box.textContent = '';
    const button = (text, action, parent) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'fav-action';
        b.textContent = text;
        b.addEventListener('click', e => {
            e.stopPropagation();
            action();
            saveSteps();
            renderSteps();
        });
        parent.appendChild(b);
    };
    steps.forEach((step, i) => {
        const row = document.createElement('div');
        row.className = 'fav-row';
        const name = document.createElement('input');
        name.placeholder = `段階${i + 1}の名前`;
        name.maxLength = 16;
        name.value = step.name;
        name.setAttribute('aria-label', '名前');
        const min = document.createElement('input');
        min.type = 'number'; min.min = 0; min.max = 999; min.value = step.min;
        min.setAttribute('aria-label', '分数');
        row.addEventListener('change', () => {
            step.name = name.value.trim();
            step.min = Math.min(999, Math.max(0, Math.floor(Number(min.value) || 0)));
            saveSteps();
        });
        row.append(name, min, '分');
        button('削除', () => steps.splice(i, 1), row);
        box.appendChild(row);
    });
    if (steps.length < MAX_STEPS) button('＋追加', () => steps.push({ name: '', min: 5 }), box);
}
saveSteps();
renderSteps();

document.getElementById('seqStart').addEventListener('click', () => {
    const active = activeSteps();
    if (!active.length) { showToast('「＋追加」で段階を作ってください'); return; }
    resetTimer();
    seq = { steps: active, i: 0 };
    targetSeconds = pausedTimeRemaining = lastRemaining = active[0].min * 60;
    isPaused = true;
    startTimer();
});
document.getElementById('startBtn').addEventListener('click', () => {
    if (!isRunning && !isPaused) seq = null;
}, true);

// --- 計測中の±1分 ---
function adjustTime(delta) {
    if (!isRunning && !isPaused) return;
    const remaining = isPaused ? Math.ceil(pausedTimeRemaining)
        : targetSeconds - Math.floor((Date.now() - startTime) / 1000);
    if (delta < 0 && remaining <= 60) {
        showToast("残り1分以下は減らせません");
        return;
    }
    // 超過中の＋1分は「今から1分」にする
    const change = delta > 0 && remaining < 0 ? 60 - remaining : delta;
    targetSeconds += change;
    lastRemaining = remaining + change;
    if (isPaused) {
        pausedTimeRemaining += change;
        mainDisplay.innerText = formatTime(Math.ceil(pausedTimeRemaining));
        timerCard.classList.toggle('warning', lastRemaining <= 60);
        timerCard.classList.toggle('caution', lastRemaining <= 300 && lastRemaining > 60);
        labelText.innerText = "残り" + unitText(pausedTimeRemaining);
    } else {
        document.getElementById('endTime').innerText = new Date(startTime + timeOffset + targetSeconds * 1000 + (currentMode === 'schedule' ? 999 : 0))
            .toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }) + ' まで';
        tick();
    }
    saveState();
}
document.getElementById('minusBtn').addEventListener('click', () => adjustTime(-60));
document.getElementById('plusBtn').addEventListener('click', () => adjustTime(60));

// --- 開始前の予告と時限ボタンの表示 ---
function refreshIdle() {
    const now = new Date(trueNow());
    let next = true;
    [...document.getElementById('periods').children].forEach(btn => {
            const past = new Date(now).setHours(...btn.dataset.time.split(':').map(Number), 0, 0) <= now;
            btn.classList.toggle('past', past);
            btn.classList.toggle('next', !past && next);
            if (!past) next = false;
        });
        mainDisplay.classList.toggle('preview', !isRunning && !isPaused);
    if (isRunning || isPaused || (typeof reservation !== 'undefined' && reservation)) return;
    let minutes = Math.max(0, Math.floor(Number(document.getElementById('minIn').value) || 0));
    let untilText = '';
    if (currentMode === 'schedule') {
        const end = new Date(now);
        end.setHours(hourSelect.value, minSelect.value, 0, 0);
        if (end <= now) end.setDate(end.getDate() + 1);
        minutes = Math.ceil((end - now) / 60000);
        untilText = (end.getDate() !== now.getDate() ? '明日 ' : '') +
            end.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }) + ' まで';
    }
    const h = Math.floor(minutes / 60), m = minutes % 60;
    labelText.innerText = currentMode === 'schedule' ? '終了まで' : 'タイマー';
    mainDisplay.innerHTML = (currentMode === 'schedule' ? '<small>あと</small>' : '') +
        (h ? `${h}<small>時間</small>` : '') + (m || !h ? `${m}<small>分</small>` : '');
    document.getElementById('endTime').innerText = untilText;
}
['click', 'change', 'input'].forEach(t => document.addEventListener(t, refreshIdle));
setInterval(refreshIdle, 1000);
refreshIdle();

// --- 終了時刻の入力(よく使う時刻と同じ時計で選ぶ) ---
const endInput = document.getElementById('endInput');
const pad2 = v => String(v).padStart(2, '0');
function showEndTime() {
    if (document.activeElement !== endInput) endInput.value = `${pad2(hourSelect.value)}:${pad2(minSelect.value)}`;
}
endInput.addEventListener('input', () => {
    if (!endInput.value) return;
    const [h, m] = endInput.value.split(':').map(Number);
    hourSelect.value = h;
    minSelect.value = m;
});
// 欄のどこを押しても時計を開く
endInput.addEventListener('click', () => {
    try { endInput.showPicker(); } catch (e) { console.warn(e); }
});
endInput.addEventListener('change', () => endInput.blur());
setInterval(showEndTime, 200);
showEndTime();

// --- 分数の欄は、タップしたら全選択(そのまま打てば上書き) ---
document.addEventListener('focusin', e => {
    const input = e.target;
    if (input.type !== 'number') return;
    // タップで選択が外れないように、少し後で選ぶ
    setTimeout(() => { if (document.activeElement === input) input.select(); }, 50);
});
