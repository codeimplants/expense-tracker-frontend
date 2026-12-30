/**
 * Keeps a copy of the app in the browser, so it opens at once and works offline. webpack.config.js fills in the lists.
 * Answers from the API are never kept here: the app stores what it needs itself.
 */
const BUILD = '__BUILD_ID__';
const FIRST = __FIRST__; // what opening the app needs
const LATER = __LATER__; // every other page of the app
const CACHE = `app-${BUILD}`;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Files with the same name have the same content, so an update only downloads what changed.
    await Promise.all(FIRST.map(async (url) => {
      const old = url === '/' ? undefined : await caches.match(url);
      if (old) return cache.put(url, old);
      const res = await fetch(url, { cache: url === '/' ? 'no-cache' : 'default' });
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      await cache.put(url, res);
    }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // The build before this one stays, for tabs that are still open on it.
    const names = (await caches.keys()).filter((n) => n.startsWith('app-') && n !== CACHE);
    await Promise.all(names.slice(0, -1).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});
self.addEventListener('message', (event) => { if (event.data === 'keep-rest') event.waitUntil(keepRest()); });
async function keepRest() {
  const cache = await caches.open(CACHE);
  for (const url of LATER) {
    if (await cache.match(url)) continue;
    const old = await caches.match(url);
    if (old) await cache.put(url, old);
    else await cache.add(url).catch(() => {});
  }
}
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function page(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match('/');
  if (!saved) return fetch(request);
  // A slow connection opens the saved copy instead of a blank page.
  const fresh = fetch(request).then((res) => (res.ok ? res : saved));
  fresh.catch(() => {});
  return Promise.race([fresh.catch(() => saved), pause(2500).then(() => saved)]);
}
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || /^\/(v1|p|health|admin)(\/|$)/.test(url.pathname)) return;
  if (request.mode === 'navigate') return event.respondWith(page(request));
  if (/^\/(static|fonts)\//.test(url.pathname) || FIRST.includes(url.pathname) || LATER.includes(url.pathname)) event.respondWith(caches.match(request).then((saved) => saved ?? fetch(request)));
});
