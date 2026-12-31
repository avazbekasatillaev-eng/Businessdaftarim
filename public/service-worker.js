// Cleanup worker: removes the old manual service worker and clears stale caches
// so mobile browsers and installed PWAs automatically switch to the fresh /sw.js build.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map((name) => caches.delete(name)));
      } catch {
        // ignore cache errors
      }
      try {
        await self.registration.unregister();
      } catch {
        // ignore unregister errors
      }
      try {
        const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of clients) {
          client.navigate(client.url).catch(() => {});
        }
      } catch {
        // ignore navigation errors
      }
    })(),
  );
});
