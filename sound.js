// 音を鳴らす処理
let audioCtx = null;

// 音声はボタン操作の中で準備して使い回す
function getCtx() {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state !== 'running') audioCtx.resume();
    return audioCtx;
}

function playSelectedSound(type) {
    try {
        const ctx = getCtx();

        const now = ctx.currentTime;

        if (type === 'digital') {
            for (let i = 0; i < 3; i++) {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.type = 'sine';
                osc.frequency.value = 880;
                gain.gain.setValueAtTime(0.3, now + i * 0.15);
                gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.15 + 0.1);
                osc.start(now + i * 0.15);
                osc.stop(now + i * 0.15 + 0.1);
            }
        } else if (type === 'classic') {
            for (let i = 0; i < 4; i++) {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.type = 'square';
                osc.frequency.value = (i % 2 === 0) ? 950 : 750;
                gain.gain.setValueAtTime(0.2, now + i * 0.12);
                gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.1);
                osc.start(now + i * 0.12);
                osc.stop(now + i * 0.12 + 0.1);
            }
        } else if (type === 'bell') {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.type = 'sine';
            osc.frequency.setValueAtTime(523.25, now);
            gain.gain.setValueAtTime(0.4, now);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
            osc.start(now);
            osc.stop(now + 1.2);
        } else if (type === 'beep') {
            for (let i = 0; i < 5; i++) {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.type = 'sawtooth';
                osc.frequency.value = 1200;
                gain.gain.setValueAtTime(0.15, now + i * 0.08);
                gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.06);
                osc.start(now + i * 0.08);
                osc.stop(now + i * 0.08 + 0.06);
            }
        }
    } catch(e) {
        console.error("Audio Error", e);
    }
}

function playSound() {
    if (document.getElementById('soundOn').checked) {
        playSelectedSound(alarmSoundType.value);
    }

    if (document.getElementById('vibeOn').checked && 'vibrate' in navigator) {
        try {
            navigator.vibrate([200, 100, 200, 100, 400]);
        } catch(e) {
            console.error("Vibration Error", e);
        }
    }
}

document.getElementById('testSoundBtn').addEventListener('click', () => {
    playSelectedSound(alarmSoundType.value);
    if ('vibrate' in navigator && document.getElementById('vibeOn').checked) {
        navigator.vibrate(150);
    }
});
