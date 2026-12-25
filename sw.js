// Lets the installed web app open without internet. Fresh files win when there is a connection; the saved copy is used when there is none.
const BOX = 'bijli-5', FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'icons/192.png', 'icons/512.png', 'lib/three.js', 'lib/addons/controls/OrbitControls.js', 'lib/addons/environments/RoomEnvironment.js', 'lib/addons/geometries/RoundedBoxGeometry.js', ...['app', 'lang', 'update', 'core', 'house', 'scan', 'know', 'draw', 'photo', 'models', 'scene', 'store', 'shape', 'layout', 'water', 'advise', 'lamps', 'need', 'pin', 'pipe', 'board', 'bill', 'site', 'desk', 'make'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(BOX).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('bijli-') && k !== BOX).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || (u.origin !== location.origin && !/^fonts\./.test(u.hostname))) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') { const k = r.clone(); e.waitUntil(caches.open(BOX).then(c => c.put(e.request, k))); } return r; }).catch(async () => await caches.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await caches.match('./')) || Response.error()));
});
