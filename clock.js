// 現在時刻の表示と補正
const TIME_URL = 'https://one.one.one.one/cdn-cgi/trace';
const clockEl = document.getElementById('clock');
const clockDetail = document.getElementById('clockDetail');
let lastSync = 0;
let syncing = false;

function showSync(short, detail, ok) {
    document.getElementById('clockShort').textContent = short;
    clockDetail.textContent = detail;
    clockEl.classList.toggle('ok', ok);
}

// 補正値が変わったら、時刻指定の計測も終了時刻に合わせ直す
function setOffset(value) {
    const delta = value - timeOffset;
    timeOffset = value;
    if (currentMode === 'schedule' && isRunning) {
        startTime -= delta;
        document.getElementById('endTime').innerText = new Date(startTime + timeOffset + targetSeconds * 1000 + 500)
            .toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }) + ' まで';
        saveState();
    }
}

async function sample() {
    const t0 = Date.now();
    const res = await fetch(TIME_URL, { cache: 'no-store', signal: AbortSignal.timeout(3000) });
    const text = await res.text();
    const t1 = Date.now();
    const ts = Number((text.match(/^ts=([\d.]+)/m) || [])[1]);
    if (!ts) throw new Error('時刻がありません');
    return { rtt: t1 - t0, offset: Math.round(ts * 1000 - (t0 + t1) / 2) };
}

async function syncTime() {
    if (syncing) return;
    syncing = true;
    const results = [];
    for (let i = 0; i < 5; i++) {
        try { results.push(await sample()); } catch (e) { console.warn(e); }
    }
    syncing = false;
    // 往復が一番速かった結果が、いちばん誤差が小さい
    const best = results.sort((a, b) => a.rtt - b.rtt)[0];
    if (!best || best.rtt > 2000) {
        showSync(timeOffset ? '前回の補正' : '未確認',
            '時刻を確認できませんでした。タップで再確認します', false);
        return;
    }
    lastSync = Date.now();
    setOffset(best.offset);
    try { localStorage.setItem('offset', JSON.stringify({ value: timeOffset, at: lastSync })); }
    catch (e) { console.warn(e); }
    const sec = Math.abs(timeOffset / 1000).toFixed(1);
    const detail = sec === '0.0' ? 'この端末の時刻は正確です（差は0.1秒未満）'
        : `この端末は約${sec}秒${timeOffset > 0 ? '遅れて' : '進んで'}います（アプリ内で補正済み）`;
    showSync(sec === '0.0' ? '正確' : '補正済み', detail, true);
}

try {
    const saved = JSON.parse(localStorage.getItem('offset'));
    if (saved && Date.now() - saved.at < 12 * 3600000) timeOffset = saved.value;
} catch (e) { console.warn(e); }

setInterval(() => {
    document.getElementById('clockTime').textContent =
        new Date(trueNow()).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    if (lastSync && Date.now() - lastSync > 30 * 60000) { lastSync = Date.now(); syncTime(); }
}, 100);

// タップで詳しい表示を開閉し、時刻を取り直す
clockEl.addEventListener('click', () => {
    clockDetail.hidden = !clockDetail.hidden;
    if (!clockDetail.hidden) syncTime();
});
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncTime();
});
window.addEventListener('online', syncTime);
syncTime();
