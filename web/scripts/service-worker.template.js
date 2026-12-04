const { version, files } = PRECACHE_RELEASE;
const scope = self.registration.scope;
const prefix = 'tesl-pwa:' + scope + '|';
const cacheName = prefix + version;
const entries = files.map(([path, integrity]) => ({ url: new URL(path, scope).href, integrity }));
const assets = new Set(entries.map(entry => entry.url));
const shell = new URL('index.html', scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      // SRI also checks the mutable shell when only part of a deployment has arrived.
      await cache.addAll(entries.map(({ url, integrity }) => new Request(url, { cache: 'reload', integrity })));
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
  })());
  // An installed update waits until the final client of the old version closes.
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const previous = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName);
    await Promise.all(previous.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  let key = url.href;
  if (event.request.mode === 'navigate') {
    url.search = '';
    if (url.href !== scope && url.href !== shell) return;
    key = shell;
  }
  if (!assets.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(key) || fetch(event.request);
  })());
});
