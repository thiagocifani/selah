// Selah service worker. Makes the installed app open and scroll the feed offline.
// The build id below is filled in by scripts/build-pwa.mjs so each deploy gets a fresh cache.
const CACHE = 'selah-__BUILD__';
const SHELL = '/app';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([SHELL, '/app/manifest.json', '/app/icons/icon-192.png']))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Only the app's own files are cached; the API always goes to the network.
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith('/app')) return;

  if (request.mode === 'navigate') {
    // Network first, so a new deploy shows up; the cached shell is the offline fallback.
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(SHELL, copy));
          return response;
        })
        .catch(() => caches.match(SHELL)),
    );
    return;
  }

  // Bundles and images have hashed names, so cache first is safe.
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ??
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
