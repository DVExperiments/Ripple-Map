/* Offline cache only: no network data collection. Network first, so updates arrive straight away. */
const CACHE = 'ripple-map-static-v2.0.0';
const ASSETS = ['./', './index.html', './classroom.html', './assets/styles.css', './assets/content.js', './assets/aotearoa-lens.js', './assets/engine.js', './assets/app.js', './assets/cover.svg', './assets/icon.svg', './manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('ripple-map-static-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; }).catch(() => caches.match(req).then(s => s || caches.match('./index.html'))));
});
