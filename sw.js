// Offline support: cache the app's own files. No network requests for data, ever.
const VERSION = 'v4';
const FILES = ['./', 'version.js', 'index.html', 'manifest.webmanifest', 'app.css', 'app.js', 'db.js', 'schema.js', 'dates.js', 'analysis.js', 'ui.js', 'forms.js', 'checkins.js', 'charts.js', 'dashboard.js', 'report.js', 'settings.js', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Network first, always checking the server for a newer file (so updates arrive right away),
// falling back to the saved copy when offline.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => { const copy = r.clone(); if (r.ok) caches.open(VERSION).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((m) => m || caches.match('index.html'))));
});
