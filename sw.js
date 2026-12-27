const CACHE = 'timer-v14';
const FILES = ['./', './index.html', './style.css', './sound.js', './timer.js', './settings.js', './clock.js', './reserve.js', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
self.addEventListener('install', e => {
    e.waitUntil(caches.open(CACHE)
        .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
        .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(
    caches.keys()
        .then(keys => Promise.all(keys.filter(k => k.startsWith('timer-') && k !== CACHE).map(k => caches.delete(k))))
        .then(() => clients.claim())));
self.addEventListener('fetch', e => {
    // 時刻サーバーなど外部への通信は、保存も代用もしない
    if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
    // 毎回サーバーに更新を確認し、新旧のファイルが混ざらないようにする
    e.respondWith(
        fetch(e.request.url, { cache: 'no-cache' }).then(res => {
            if (res.ok) {
                const copy = res.clone();
                caches.open(CACHE).then(c => c.put(e.request, copy));
            }
            return res;
        }).catch(() => caches.match(e.request))
    );
});
