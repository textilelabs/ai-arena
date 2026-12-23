// Keeps the last edition on the phone so the app opens without a signal.
const CACHE = "arena-v3";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  ),
);

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // Built files have a unique name per version, so a saved copy is always right.
  e.respondWith(url.pathname.includes("/assets/") ? saved(e.request) : fresh(e.request));
});

async function saved(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    await cache.put(req, res.clone());
    trim(cache);
  }
  return res;
}

// Latest first; fall back to the saved copy if the network is slow or gone.
async function fresh(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  const net = fetch(req).then((res) => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  });
  if (!hit) return net;
  net.catch(() => {});
  return Promise.race([net, new Promise((_, no) => setTimeout(no, 6000))]).catch(() => hit);
}

async function trim(cache) {
  const old = (await cache.keys()).filter((r) => r.url.includes("/assets/"));
  for (const r of old.slice(0, Math.max(0, old.length - 24))) await cache.delete(r);
}
