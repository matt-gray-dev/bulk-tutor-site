"use strict";
// This page's own worker: it keeps the big recognition files, so the app's worker (which covers the whole site) doesn't
// store them with the app's files or ask for them again on every open. Everything else goes to the network.
const KEPT = "bt-scan-test-1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(new URL("files/", self.registration.scope).pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(KEPT).catch(() => null), hit = cache && await cache.match(url.href);
    if (hit) return hit;
    const res = await fetch(e.request);
    if (cache && res.ok) e.waitUntil(cache.put(url.href, res.clone()).catch(() => {}));
    return res;
  })());
});
