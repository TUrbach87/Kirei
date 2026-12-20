// Service Worker: macht Kirei installierbar und offline nutzbar.
// Bei jedem Update: CACHE-Nummer erhöhen und in index.html die ?v=-Nummern anpassen.
const CACHE = 'kirei-v8', FONTS = 'kirei-schrift-v1';
const FILES = ['./', './index.html', './app.css', './premium.css', './app.js', './sync.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
// Nur eigene alte Speicher löschen: unter derselben Adresse laufen auch die anderen Apps
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('kirei-') && k !== CACHE && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (url.origin === location.origin) {        // eigene Dateien: erst Netz, sonst Speicher
    const key = url.origin + url.pathname;
    e.respondWith(fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {}); } return res; })
      .catch(() => caches.match(key, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
  } else if (/^https:\/\/fonts\.(googleapis|gstatic)\.com$/.test(url.origin)) {   // Schriften: erst Speicher
    e.respondWith(caches.open(FONTS).then(c => c.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }))));
  }
});
