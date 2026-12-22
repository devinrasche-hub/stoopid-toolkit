/* Number Garden — offline cache. Bump CACHE when the app files change.
   v3: voice clips live in voice/b/*.bin bundles, cached on first use (not precached).
   v4: tablet landscape playable (tilt/lock keyed off screen short edge, not viewport height).
   v5: Coloring book + blank canvas (coloring.js).
   v6: Fruit Drop merging game (fruitdrop.html).
   v7: Parent on-demand "check for updates" bridge (Android app). */
const CACHE = 'number-garden-v7';
const ASSETS = ["./", "./index.html", "./privacy.html", "./manifest.webmanifest", "./coloring.js", "./fruitdrop.html", "./fonts/baloo2-variable.woff2", "./fonts/nunito-variable.woff2", "./fonts/OFL-Baloo2.txt", "./fonts/OFL-Nunito.txt", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-1024.png", "./icons/apple-touch-icon.png", "./icons/favicon-32.png", "./icons/favicon-16.png", "./voice/ngvoice.js", "./voice/manifest.json"];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS);
    // Voice bundles are not precached; each one is cached the first time a line needs it.
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(res => {
        const url = new URL(event.request.url);
        if (res && res.ok && url.pathname.includes('/voice/')) {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(event.request, copy)).catch(() => {});
        }
        return res;
      }).catch(() => {
        const url = new URL(event.request.url);
        if (url.pathname.endsWith('privacy.html')) return caches.match('./privacy.html');
        return caches.match('./index.html');
      });
    })
  );
});
