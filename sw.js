/* FORJA OS — Service Worker
   Estrategia: network-first con fallback a caché.
   - Con internet: siempre trae la versión más nueva y la guarda.
   - Sin internet (o si Netlify falla): sirve la copia guardada en el celular.
   Tu progreso vive en localStorage y NUNCA lo toca este archivo.
*/

const CACHE = 'forja-os-v1';

const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-192-maskable.png',
  './icon-512-maskable.png',
  './apple-touch-icon.png'
];

// Instalación: guarda los archivos base.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS).catch(() => {
        // Si algún icono falta, no rompas la instalación:
        // al menos asegura el HTML.
        return cache.addAll(['./', './index.html']);
      }))
      .then(() => self.skipWaiting())
  );
});

// Activación: borra cachés viejos de versiones anteriores.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Solo manejamos GET. POST y demás pasan directo.
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Navegaciones (abrir la app): red primero, caché si falla.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // Fuentes de Google: caché primero (cambian poco, y así funciona offline).
  if (url.hostname.includes('fonts.googleapis.com') ||
      url.hostname.includes('fonts.gstatic.com')) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      }).catch(() => cached))
    );
    return;
  }

  // Mismo origen: red primero, con respaldo en caché.
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
  }
});

// Permite forzar actualización desde la app si algún día lo necesitas.
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
