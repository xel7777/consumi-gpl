// Cache per l'uso offline. Aumentare VERSION a ogni aggiornamento dei file.
const VERSION = 'consumi-gpl-v7';
const FILES = ['./', 'index.html', 'logic.js', 'manifest.webmanifest', 'icon-v2-192.png', 'icon-v2-512.png'];
self.addEventListener('install', e => {
  // cache:'reload' = scarica sempre dal server, mai copie vecchie del browser
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))));
  self.clients.claim();
});
// Prima la rete (verificando sempre che il file sia aggiornato), poi la cache se offline.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  // nuova richiesta dall'URL: le richieste di navigazione non accettano opzioni aggiuntive
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
