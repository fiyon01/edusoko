const CACHE_NAME = "edusoko-public-v1";
const APP_SHELL = ["/", "/manifest.webmanifest", "/edusoko-mark.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const page = await fetch("/", { cache: "reload" });
    if (page.ok) {
      await cache.put("/", page.clone());

      // Pre-cache the critical Next.js assets referenced by the homepage so
      // the first offline reload has its CSS and JavaScript available.
      const html = await page.text();
      const assets = [...html.matchAll(/(?:src|href)=["']([^"']*\/_next\/static\/[^"']+)["']/g)]
        .map((match) => new URL(match[1], self.location.origin).href);
      await Promise.allSettled([...new Set(assets)].map((asset) => cache.add(asset)));
    }

    await Promise.allSettled(
      APP_SHELL.slice(1).map((asset) => cache.add(asset))
    );
  })());
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith("edusoko-") && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Next.js build assets are immutable and safe to cache aggressively.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;

      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })());
    return;
  }

  // Only the public homepage is eligible for offline HTML caching.
  // Future account, messaging and transaction pages must remain network-only.
  if (request.mode === "navigate" && url.pathname === "/") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put("/", response.clone());
        }
        return response;
      } catch {
        const cached = await caches.match("/");
        return cached || new Response(
          "EduSoko is offline. Reconnect to continue browsing.",
          { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }
        );
      }
    })());
  }
});
