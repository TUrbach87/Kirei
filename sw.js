// Service Worker: macht Kirei installierbar und vollständig offline nutzbar.
// Bei jedem Update: VERSION erhöhen und in index.html die ?v=-Nummern anpassen.
const VERSION = 10, CACHE = 'kirei-v' + VERSION, FONTS = 'kirei-schrift-v2', BILD = 'kirei-bild-v1';
const FILES = ['./', './index.html', './app.css', './premium.css', './app.js', './sync.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];

// Eine Fassung wird immer als Ganzes geladen. Passt etwas nicht zusammen, bleibt die bisherige aktiv.
self.addEventListener('install', e => e.waitUntil((async () => {
  const all = await Promise.all(FILES.map(async f => { const r = await fetch(f + '?v=' + VERSION, { cache: 'reload' }); if (!r.ok || r.redirected) throw new Error(f); return [f, new Response(await r.blob(), { headers: r.headers })]; }));
  if (!(await all[1][1].clone().text()).includes('app.js?v=' + VERSION)) throw new Error('Fassung noch nicht vollständig online');
  const c = await caches.open(CACHE); await Promise.all(all.map(([f, r]) => c.put(f, r))); await self.skipWaiting();
})()));
// Nur eigene alte Speicher löschen: unter derselben Adresse laufen auch die anderen Apps
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('kirei-') && ![CACHE, FONTS, BILD].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim())));

// Erst Speicher, sonst Netz: startet sofort, auch ohne oder mit schlechtem Empfang
const aus = async (name, key, req, opt) => { const c = await caches.open(name), hit = await c.match(key, opt); if (hit) return hit; const res = await fetch(req); if (res.ok) c.put(key, res.clone()).catch(() => {}); return res; };
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url), base = new URL('./', self.location).href;
  if (req.method !== 'GET') return;
  const ort = url.origin + url.pathname;
  if (ort.startsWith(base)) {
    if (/\/img\/\w+\.(jpg|svg)$/.test(url.pathname)) e.respondWith(aus(BILD, ort, req));
    else if (req.mode === 'navigate') e.respondWith(caches.open(CACHE).then(c => c.match('./index.html')).then(r => r || fetch(req)));
    else if (FILES.some(f => new URL(f, base).href === ort)) e.respondWith(aus(CACHE, ort, req));
  } else if (/^https:\/\/fonts\.(googleapis|gstatic)\.com$/.test(url.origin)) e.respondWith(aus(FONTS, url.href, req));
});
