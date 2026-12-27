// 予約開始
let reservation = null; // { at: 正確な時刻(ミリ秒), seq: 連続タイマーか }
const $ = id => document.getElementById(id);
const hm = t => new Date(t).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
const dayWord = t => new Date(t).getDate() === new Date(trueNow()).getDate() ? '' : '明日 ';

function chosenTime() {
    if (!$('reserveTime').value) return null;
    const [h, m] = $('reserveTime').value.split(':').map(Number);
    const d = new Date(trueNow());
    d.setHours(h, m, 0, 0);
    if (d.getTime() <= trueNow()) d.setDate(d.getDate() + 1);
    return d.getTime();
}

function setReservation(value) {
    reservation = value;
    document.body.classList.toggle('reserved', !!value);
    try {
        if (value) localStorage.setItem('reservation', JSON.stringify(value));
        else localStorage.removeItem('reservation');
    } catch (e) { console.warn(e); }
}

function showWaiting() {
    const left = Math.max(0, Math.ceil((reservation.at - trueNow()) / 1000));
    const h = Math.floor(left / 3600), m = Math.floor(left % 3600 / 60), s = left % 60;
    labelText.innerText = `${dayWord(reservation.at)}${hm(reservation.at)} に${reservation.seq ? '連続タイマーを' : ''}開始`;
    mainDisplay.innerHTML = '<small>あと</small>' + (h ? `${h}<small>時間</small>${m}<small>分</small>`
        : (m ? `${m}<small>分</small>` : '') + `${s}<small>秒</small>`);
    mainDisplay.classList.add('preview');
    $('endTime').innerText = '画面を開いたままお待ちください';
}

async function beginReserved() {
    const { at, seq: useSeq } = reservation;
    setReservation(null);
    if (trueNow() - at > 5000) {
        showToast('予約の時刻を過ぎたため、開始しませんでした');
        refreshIdle();
        return;
    }
    mainDisplay.classList.remove('preview');
    resetTimer();
    if (useSeq) {
        const active = steps.filter(x => x.min > 0).map(x => ({ ...x }));
        seq = { steps: active, i: 0 };
        targetSeconds = pausedTimeRemaining = lastRemaining = active[0].min * 60;
        isPaused = true;
    }
    await startTimer();
    startTime = at - timeOffset; // 予約した0秒ちょうどを起点にする
    saveState();
    if ($('soundOn').checked) playSelectedSound('bell');
}

function updateReserveLabel() {
    const at = chosenTime();
    $('reserveBtn').innerText = at ? `${dayWord(at)}${hm(at)} に予約` : '予約する';
}

$('reserveTime').addEventListener('input', updateReserveLabel);
$('reserveBox').addEventListener('toggle', updateReserveLabel);
$('reserveBtn').addEventListener('click', () => {
    const at = chosenTime();
    const useSeq = $('reserveKind').value === 'seq';
    const hasTime = useSeq ? steps.some(x => x.min > 0) : Number($('minIn').value) >= 1;
    if (!at) { showToast('開始する時刻を入れてください'); return; }
    if (!hasTime) { showToast('分数を入力してください'); return; }
    try { getCtx(); } catch (e) { console.warn(e); }
    requestWakeLock();
    setReservation({ at, seq: useSeq });
    showWaiting();
});
$('cancelReserve').addEventListener('click', () => {
    setReservation(null);
    releaseWakeLock();
    refreshIdle();
    showToast('予約を取り消しました');
});

setInterval(() => {
    if (!reservation) return;
    if (trueNow() >= reservation.at) beginReserved();
    else showWaiting();
}, 100);
document.addEventListener('visibilitychange', () => {
    if (reservation && document.visibilityState === 'visible') requestWakeLock();
});

try {
    const saved = JSON.parse(localStorage.getItem('reservation'));
    if (saved && saved.at > trueNow() && !isRunning && !isPaused) {
        setReservation(saved);
        requestWakeLock();
        showToast('予約を続けています。音を出すため画面をタップしてください');
        document.addEventListener('click', () => { try { getCtx(); } catch (e) { console.warn(e); } }, { once: true });
    } else if (saved) {
        setReservation(null);
        showToast('予約の時刻を過ぎたため、開始しませんでした');
    }
} catch (e) { console.warn(e); }
