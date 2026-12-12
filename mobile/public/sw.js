// Selah service worker. Makes the installed app open and scroll the feed offline, and shows
// the notifications the server pushes (an evening reminder, a verse from a friend).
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

// ---- Notifications ----

// The server sends { title, body, url }; `url` is a screen of the app, like "/inbox".
self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    // Not ours to read: show the plain notification below rather than nothing.
  }
  const url = typeof message.url === 'string' && message.url.startsWith('/') ? message.url : '/';
  event.waitUntil(
    self.registration.showNotification(message.title || 'Selah', {
      body: message.body || '',
      icon: '/app/icons/icon-192.png',
      badge: '/app/icons/badge-96.png',
      // One reminder replaces the last; verses from friends pile up.
      tag: url === '/inbox' ? undefined : 'reminder',
      data: { url },
    }),
  );
});

// A tap brings the app forward on the screen the notification is about, or opens it there.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).pathname.startsWith(SHELL));
      if (open) {
        open.postMessage({ type: 'selah.open', url });
        return open.focus();
      }
      return self.clients.openWindow(SHELL + (url === '/' ? '' : url));
    }),
  );
});
