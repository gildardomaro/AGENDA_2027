/* Agenda de asesorías 2027 · Service Worker
   Cachea el shell de la app para uso sin conexión.
   Las peticiones a Firestore (otro origen) nunca se cachean aquí. */
const VERSION = 'agenda-2027-v5';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './js/config.js',
  './js/utils.js',
  './js/data.js',
  './js/render.js',
  './js/app.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './img/logo-imss-blanco.png',
  './img/logo-cc-blanco.png'
];
const DEV = location.hostname === 'localhost' || location.hostname === '127.0.0.1';

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(VERSION)
      .then(cache => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // Firestore y otros orígenes: directo a la red

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(VERSION).then(cache => cache.put('./index.html', copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
    );
    return;
  }

  if (DEV) {
    // En desarrollo/local siempre red primero para ver cambios de inmediato.
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)).catch(() => {}); }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(cached => {
      const network = fetch(req)
        .then(res => {
          if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)).catch(() => {}); }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
