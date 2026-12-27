// タイマー本体
let timeOffset = 0; // 正確な時刻 − 端末の時刻(ミリ秒)
const trueNow = () => Date.now() + timeOffset;

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(console.warn);
}

// --- タイマーアプリ本体のロジック ---
let timerId;
let startTime;
let targetSeconds;
let isRunning = false;
let isPaused = false;
let pausedTimeRemaining = 0;
let currentMode = 'countdown';
let wakeLock = null;
let lastRemaining = 0;
let seq = null; // 連続タイマーの進行状況
const mainDisplay = document.getElementById('mainDisplay');
const subDisplay = document.getElementById('subDisplay');
const subArea = document.getElementById('subArea');
const timerCard = document.getElementById('timerCard');
const labelText = document.getElementById('labelText');
const toast = document.getElementById('toast');
const alarmSoundType = document.getElementById('alarmSoundType');

const hourSelect = document.getElementById('hourIn');
const minSelect = document.getElementById('minSelectIn');

function initTimeSelectors() {
    const now = new Date();
    const futureDate = new Date(now.getTime() + 15 * 60000);
    const defaultHour = futureDate.getHours();
    const defaultMin = futureDate.getMinutes();

    hourSelect.innerHTML = '';
    for (let i = 0; i < 24; i++) {
        const opt = document.createElement('option');
        opt.value = i;
        opt.innerText = String(i).padStart(2, '0');
        if (i === defaultHour) opt.selected = true;
        hourSelect.appendChild(opt);
    }

    minSelect.innerHTML = '';
    for (let i = 0; i < 60; i++) {
        const opt = document.createElement('option');
        opt.value = i;
        opt.innerText = String(i).padStart(2, '0');
        if (i === defaultMin) opt.selected = true;
        minSelect.appendChild(opt);
    }
}

initTimeSelectors();

function showToast(message) {
    toast.innerText = message;
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

async function requestWakeLock() {
    if ('wakeLock' in navigator) {
        try {
            wakeLock = await navigator.wakeLock.request('screen');
        } catch (err) {
            console.warn(`Wake Lock Error: ${err.message}`);
        }
    }
}

function releaseWakeLock() {
    if (wakeLock !== null) {
        wakeLock.release();
        wakeLock = null;
    }
}

function syncInitialDisplay() {
    if (currentMode === 'countdown') {
        const mins = document.getElementById('minIn').value || 10;
        mainDisplay.innerText = String(mins).padStart(2, '0') + ":00";
    } else {
        mainDisplay.innerText = "00:00";
        subDisplay.innerText = "00:00";
    }
}

document.getElementById('minIn').addEventListener('input', () => {
    if (currentMode === 'countdown' && !isRunning && !isPaused) {
        syncInitialDisplay();
    }
});

document.querySelectorAll('input[name="mode"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
        currentMode = e.target.value;
        document.getElementById('countdown-input').classList.toggle('hidden', currentMode !== 'countdown');
        document.getElementById('schedule-input').classList.toggle('hidden', currentMode !== 'schedule');
        subArea.style.display = (currentMode === 'schedule') ? 'block' : 'none';

        labelText.innerText = "残り" + unitText(isPaused ? pausedTimeRemaining : targetSeconds);

        if (currentMode === 'schedule') {
            initTimeSelectors();
        }
        resetTimer();
    });
});

const unitText = sec => Math.abs(sec) >= 3600 ? '（時：分：秒）' : '（分：秒）';

function formatTime(totalSeconds) {
    const isNegative = totalSeconds < 0;
    const absSec = Math.abs(totalSeconds);
    const h = Math.floor(absSec / 3600);
    const m = Math.floor(absSec % 3600 / 60);
    const s = absSec % 60;
    const pad = v => String(v).padStart(2, '0');
    // 1時間以上は 時:分:秒
    return (isNegative ? "-" : "") + (h ? `${h}:${pad(m)}` : pad(m)) + ":" + pad(s);
}

async function startTimer() {
    try { getCtx(); } catch (e) { console.warn(e); }
    if (isPaused) {
        startTime = Date.now() - (targetSeconds - pausedTimeRemaining) * 1000;
        isPaused = false;
    } else {
        if (currentMode === 'countdown') {
            const minVal = parseInt(document.getElementById('minIn').value, 10);
            if (isNaN(minVal) || minVal <= 0) {
                showToast("有効な分を入力してください");
                return;
            }
            targetSeconds = minVal * 60;
        } else {
            const h = parseInt(hourSelect.value, 10);
            const m = parseInt(minSelect.value, 10);

            const targetDate = new Date(trueNow());
            targetDate.setHours(h, m, 0, 0);

            if (targetDate <= trueNow()) {
                targetDate.setDate(targetDate.getDate() + 1);
                showToast("設定時刻が現在時刻を過ぎているため、明日の時刻に設定されました");
            }

            const diff = targetDate - trueNow();
            targetSeconds = Math.ceil(diff / 1000);
            startTime = Date.now() - (targetSeconds * 1000 - diff); // 指定時刻ちょうどに0になる
        }
        if (currentMode === 'countdown') startTime = Date.now();
        lastRemaining = targetSeconds;
    }

    await requestWakeLock();
    isRunning = true;
    updateUI();

    if (timerId) clearInterval(timerId);

    document.getElementById('endTime').innerText = new Date(startTime + timeOffset + targetSeconds * 1000 + (currentMode === 'schedule' ? 999 : 0))
        .toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }) + ' まで';
    timerId = setInterval(tick, 200);
    tick();
}

function tick() {
    // 段階が終わったら次へ進む
    let moved = false;
    while (seq && seq.i < seq.steps.length - 1 && Date.now() - startTime >= targetSeconds * 1000) {
        startTime += targetSeconds * 1000;
        targetSeconds = seq.steps[++seq.i].min * 60;
        lastRemaining = targetSeconds;
        moved = true;
    }
    if (moved) {
        if (document.getElementById('soundOn').checked) playSelectedSound('bell');
        if (document.getElementById('vibeOn').checked && navigator.vibrate) navigator.vibrate(400);
        showToast(`次は「${seq.steps[seq.i].name}」です`);
        document.getElementById('endTime').innerText = new Date(startTime + timeOffset + targetSeconds * 1000 + (currentMode === 'schedule' ? 999 : 0))
            .toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }) + ' まで';
        saveState();
    }
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    const remaining = targetSeconds - elapsed;
    const crossed = t => lastRemaining > t && remaining <= t;

    mainDisplay.innerText = formatTime(remaining);
    if (currentMode === 'schedule') subDisplay.innerText = formatTime(elapsed);

    timerCard.classList.toggle('warning', remaining <= 60);
    timerCard.classList.toggle('caution', remaining <= 300 && remaining > 60);
    labelText.innerText = (remaining < 0 ? "超過" : "残り") + unitText(remaining);
    if (seq) labelText.innerText = `${seq.steps[seq.i].name}（${seq.i + 1}/${seq.steps.length}）` + (remaining < 0 ? " 超過" : "");

    if (crossed(0)) {
        playSound();
        showToast("時間になりました！");
    } else if (document.getElementById('preOn').checked && (crossed(300) || crossed(60))) {
        if (document.getElementById('soundOn').checked) playSelectedSound('bell');
        showToast(remaining > 60 ? "残り5分です" : "残り1分です");
    }
    lastRemaining = remaining;
}

function pauseTimer() {
    if (!isRunning) return;
    clearInterval(timerId);
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    pausedTimeRemaining = targetSeconds - elapsed;

    releaseWakeLock();
    isRunning = false;
    isPaused = true;
    updateUI();
    showToast("一時停止しました");
}

function stopTimer() {
    seq = null;
    clearInterval(timerId);
    releaseWakeLock();
    isRunning = false;
    isPaused = false;
    updateUI();
}

function resetTimer() {
    stopTimer();
    syncInitialDisplay();
    timerCard.classList.remove('warning', 'caution');
    labelText.innerText = "残り（分：秒）";
}

function updateUI() {
    saveState();
    document.body.classList.toggle('running', isRunning || isPaused);
    if (!isRunning) document.getElementById('endTime').innerText = '';
    document.getElementById('startBtn').classList.toggle('hidden', isRunning);
    if (isPaused) {
        document.getElementById('startBtn').innerText = "再開";
    } else {
        document.getElementById('startBtn').innerText = "開始";
    }

    document.getElementById('pauseBtn').classList.toggle('hidden', !isRunning || currentMode === 'schedule');
    document.getElementById('stopBtn').classList.toggle('hidden', !isRunning && !isPaused);
}

document.addEventListener('visibilitychange', async () => {
    if (isRunning && document.visibilityState === 'visible') {
        await requestWakeLock();
    }
});

document.getElementById('startBtn').addEventListener('click', startTimer);
document.getElementById('pauseBtn').addEventListener('click', pauseTimer);
document.getElementById('stopBtn').addEventListener('click', stopTimer);
