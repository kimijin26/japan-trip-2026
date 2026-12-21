const CACHE_NAME = 'jp-trip-shell-v5';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache.addAll([
          './',
          './index.html',
          './manifest.webmanifest?v=2',
          './favicon-32.png?v=2',
          './apple-touch-icon.png?v=2',
          './icon-192.png?v=2',
          './icon-512.png?v=2',
        ])
      )
      .catch(() => undefined)
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Only cache same-origin static shell files; skip Supabase / Open-Meteo / dev seed APIs
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('__local-seed')) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() => caches.match(request).then((hit) => hit || caches.match('./index.html')))
  );
});
