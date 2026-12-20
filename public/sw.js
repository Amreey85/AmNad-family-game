/*
 * Little Explorers World service worker.
 * Precaches every file listed in asset-manifest.json (generated at build time
 * with SHA-256 hashes) so the whole game works offline after the first visit.
 * Cache-first for same-origin GETs; navigations fall back to the cached shell.
 */
const PREFIX = 'lew-';
const META = 'lew-meta';
let MANIFEST_CACHE = null;

/** The version whose cache is complete is recorded in a tiny meta cache. */
async function readCurrent() {
  const meta = await caches.open(META);
  const r = await meta.match('./current');
  return r ? r.text() : null;
}

async function broadcast(msg) {
  const all = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
  all.forEach((c) => c.postMessage(msg));
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const res = await fetch('./asset-manifest.json', { cache: 'no-store' });
    const manifest = await res.json();
    const name = PREFIX + manifest.version;
    const cache = await caches.open(name);
    const files = manifest.files.map((f) => f.url);
    let done = 0;
    const total = files.length;
    await broadcast({ type: 'sw-progress', done, total, version: manifest.version });
    // Small batches keep memory low on tablets and let us report progress.
    for (let i = 0; i < files.length; i += 8) {
      const batch = files.slice(i, i + 8);
      await Promise.all(batch.map(async (url) => {
        const existing = await cache.match(url);
        if (!existing) {
          const r = await fetch(url, { cache: 'reload' });
          if (!r.ok) throw new Error('Failed to cache ' + url);
          await cache.put(url, r);
        }
        done++;
      }));
      await broadcast({ type: 'sw-progress', done, total, version: manifest.version });
    }
    await cache.put('./asset-manifest.json', new Response(JSON.stringify(manifest), { headers: { 'Content-Type': 'application/json' } }));
    await (await caches.open(META)).put('./current', new Response(manifest.version));
    await broadcast({ type: 'sw-installed', version: manifest.version, total });
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const version = await readCurrent();
    const keep = version ? PREFIX + version : null;
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== keep && k !== META).map((k) => caches.delete(k)));
    MANIFEST_CACHE = keep;
    await self.clients.claim();
    await broadcast({ type: 'sw-activated', cache: keep });
  })());
});

async function currentCache() {
  if (!MANIFEST_CACHE) {
    const v = await readCurrent();
    if (v) MANIFEST_CACHE = PREFIX + v;
  }
  return MANIFEST_CACHE ? caches.open(MANIFEST_CACHE) : null;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/asset-manifest.json') && !url.searchParams.has('cached')) return;
  event.respondWith((async () => {
    const cache = await currentCache();
    if (cache) {
      // ignoreVary: hosts send 'Vary: Origin', and module scripts carry an Origin header.
      const hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const shell = await cache.match('./index.html', { ignoreVary: true }) || await cache.match('./', { ignoreVary: true });
        if (shell) {
          // Prefer the network copy when online so updates arrive, else the shell.
          try { return await fetch(req); } catch { return shell; }
        }
      }
    }
    return fetch(req);
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});
