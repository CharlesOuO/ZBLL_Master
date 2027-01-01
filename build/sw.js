// Filled in by the build: every file of this version, and a name that changes with their contents.
const VERSION = '__VERSION__';
const FILES = __FILES__;
const PAGE = './';
/** Wait this long for the page from the network before using the stored one. */
const PATIENCE_MS = 3000;

// The version is stored as a whole or not at all. It takes over once no window uses the old one.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll([PAGE, ...FILES].map((url) => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('zbll-lab-') && n !== VERSION).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

async function page(request) {
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(PATIENCE_MS) });
    if (response.ok) return response;
  } catch {
    // Offline, too slow, or the server is not running.
  }
  const cache = await caches.open(VERSION);
  return (await cache.match(PAGE)) ?? fetch(request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') return event.respondWith(page(request));
  event.respondWith(caches.open(VERSION).then(async (cache) => (await cache.match(request, { ignoreVary: true })) ?? fetch(request)));
});
