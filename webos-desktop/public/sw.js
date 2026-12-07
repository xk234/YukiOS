/**
 * YukiOS Service Worker – Offline-first
 * Path: webos-desktop/public/sw.js
 *
 * Goals:
 * - Prefer local cache even when online (lower Vercel / CF / wifi usage)
 * - Only revalidate when assets may have changed
 * - Cache same-origin shell + hashed assets aggressively
 * - Cache trusted CDNs (jsdelivr, gstatic, etc.) within reason
 * - Support OPFS/IDB-backed offline packs via message API
 * - Keep SYSTEM_OVERRIDES_PUSH compatibility
 */

const CACHE_VERSION = "yukios-pwa-cache-v3";
const RUNTIME_CACHE = "yukios-runtime-v3";
const CDN_CACHE = "yukios-cdn-v3";
const OVERRIDES_CACHE = "yukios-system-overrides-v1";

const overrideMap = new Map();

/** Hosts we are allowed to cache cross-origin (static assets only). */
const TRUSTED_CDN_HOSTS = [
  "gcore.jsdelivr.net",
  "cdn.jsdelivr.net",
  "fastly.jsdelivr.net",
  "cdnjs.cloudflare.com",
  "t0.gstatic.com",
  "t1.gstatic.com",
  "t2.gstatic.com",
  "t3.gstatic.com",
  "www.gstatic.com",
  "fonts.gstatic.com",
  "fonts.googleapis.com"
];

function asUrl(path) {
  return new URL(path, self.registration.scope).toString();
}

function isTrustedCdn(url) {
  return TRUSTED_CDN_HOSTS.some(
    (h) => url.hostname === h || url.hostname.endsWith("." + h)
  );
}

function isHashedAsset(url) {
  // Vite hashed files live under /assets/ and usually contain a content hash
  return (
    url.pathname.startsWith("/assets/") ||
    /\/assets\/[^/]+\.[A-Za-z0-9_-]{6,}\.(js|css|woff2?|ttf|png|jpe?g|webp|svg|wasm)$/i.test(
      url.pathname
    )
  );
}

function isStaticSameOrigin(url, request) {
  if (url.origin !== self.location.origin) return false;
  const dest = request.destination;
  if (["script", "style", "image", "font", "worker"].includes(dest)) return true;
  if (/\.(js|mjs|css|woff2?|ttf|png|jpe?g|gif|webp|svg|ico|wasm|json|map)$/i.test(url.pathname)) {
    return true;
  }
  return false;
}

async function loadOverridesFromCache() {
  try {
    const cache = await caches.open(OVERRIDES_CACHE);
    for (const request of await cache.keys()) {
      const response = await cache.match(request);
      if (!response) continue;
      overrideMap.set(new URL(request.url).pathname, await response.text());
    }
  } catch (e) {}
}

async function storeOverride(pathname, content) {
  overrideMap.set(pathname, content);
  const cache = await caches.open(OVERRIDES_CACHE);
  await cache.put(
    new Request(self.location.origin + pathname),
    new Response(content)
  );
}

async function clearOverride(pathname) {
  overrideMap.delete(pathname);
  const cache = await caches.open(OVERRIDES_CACHE);
  await cache.delete(self.location.origin + pathname);
}

function mimeForOverride(path) {
  if (path.endsWith(".js") || path.endsWith(".mjs")) return "text/javascript";
  if (path.endsWith(".css")) return "text/css";
  if (path.endsWith(".json")) return "application/json";
  if (path.endsWith(".html")) return "text/html";
  return "application/octet-stream";
}

loadOverridesFromCache();

const PRECACHE_URLS = [
  asUrl("./"),
  asUrl("./index.html"),
  asUrl("./favicon.ico"),
  asUrl("./manifest.webmanifest"),
  asUrl("./icons/icon-128.png"),
  asUrl("./icons/icon-256.png")
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      // addAll fails entirely if one URL 404s – add one-by-one
      for (const u of PRECACHE_URLS) {
        try {
          await cache.add(u);
        } catch (e) {}
      }
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const keep = new Set([
        CACHE_VERSION,
        RUNTIME_CACHE,
        CDN_CACHE,
        OVERRIDES_CACHE
      ]);
      await Promise.all(
        keys
          .filter((k) => k.startsWith("yukios-") && !keep.has(k))
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
      loadOverridesFromCache();
    })()
  );
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }

  if (data.type === "SYSTEM_OVERRIDES_PUSH") {
    const incoming = data.overrides || {};
    event.waitUntil(
      (async () => {
        for (const pathname of [...overrideMap.keys()]) {
          if (!Object.prototype.hasOwnProperty.call(incoming, pathname)) {
            await clearOverride(pathname);
          }
        }
        for (const pathname of Object.keys(incoming)) {
          await storeOverride(pathname, incoming[pathname]);
        }
        const port = event.ports && event.ports[0];
        if (port) port.postMessage({ ok: true });
      })()
    );
    return;
  }

  // App can ask SW to precache a list of URLs (games packs, wasm, etc.)
  if (data.type === "PRECACHE_URLS") {
    const urls = Array.isArray(data.urls) ? data.urls : [];
    event.waitUntil(
      (async () => {
        const cache = await caches.open(RUNTIME_CACHE);
        let ok = 0;
        for (const raw of urls) {
          try {
            const req = new Request(raw, { mode: "cors" });
            const res = await fetch(req);
            if (res && res.ok) {
              await cache.put(req, res.clone());
              ok++;
            }
          } catch (e) {}
        }
        const port = event.ports && event.ports[0];
        if (port) port.postMessage({ ok: true, cached: ok, total: urls.length });
      })()
    );
    return;
  }

  if (data.type === "CLEAR_RUNTIME_CACHE") {
    event.waitUntil(
      (async () => {
        await caches.delete(RUNTIME_CACHE);
        await caches.delete(CDN_CACHE);
        const port = event.ports && event.ports[0];
        if (port) port.postMessage({ ok: true });
      })()
    );
  }
});

/**
 * Cache-first: never hit network if we have a match.
 * Used for immutable hashed assets.
 */
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, { ignoreSearch: false });
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response && (response.ok || response.type === "opaque")) {
      try {
        await cache.put(request, response.clone());
      } catch (e) {}
    }
    return response;
  } catch (e) {
    // last resort: ignore query
    return (await cache.match(request, { ignoreSearch: true })) || Response.error();
  }
}

/**
 * Stale-while-revalidate: return cache immediately, refresh in background.
 * Only updates cache if the new response is OK.
 * Uses conditional headers when the cached response has ETag / Last-Modified.
 */
async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  const revalidate = (async () => {
    try {
      const headers = new Headers();
      if (cached) {
        const etag = cached.headers.get("ETag");
        const lm = cached.headers.get("Last-Modified");
        if (etag) headers.set("If-None-Match", etag);
        if (lm) headers.set("If-Modified-Since", lm);
      }
      const response = await fetch(request, { headers, cache: "no-cache" });
      // 304 = unchanged – keep cached body
      if (response.status === 304 && cached) return cached;
      if (response && (response.ok || response.type === "opaque")) {
        try {
          await cache.put(request, response.clone());
        } catch (e) {}
        return response;
      }
    } catch (e) {}
    return null;
  })();

  if (cached) {
    // fire-and-forget revalidate
    revalidate.catch(() => {});
    return cached;
  }
  return (await revalidate) || Response.error();
}

/**
 * Network-first with long cache fallback (for HTML navigations).
 * Prefer cached index when offline or network fails.
 * When online, still try network but keep serving cache if network is slow? 
 * Policy: try network with short timeout feel – if fail, cache.
 * For "don't fetch unless changed": use SWR on index when we already have it.
 */
async function navigateHandler(request) {
  const cache = await caches.open(CACHE_VERSION);
  const cachedIndex =
    (await cache.match(request)) ||
    (await cache.match(asUrl("./index.html"))) ||
    (await cache.match(asUrl("./")));

  // Offline-first for navigations when we already have a shell
  if (cachedIndex) {
    // Background revalidate HTML so updates still land
    (async () => {
      try {
        const headers = new Headers();
        const etag = cachedIndex.headers.get("ETag");
        const lm = cachedIndex.headers.get("Last-Modified");
        if (etag) headers.set("If-None-Match", etag);
        if (lm) headers.set("If-Modified-Since", lm);
        const response = await fetch(request, { headers, cache: "no-cache" });
        if (response.status === 304) return;
        if (response && response.ok) {
          await cache.put(asUrl("./index.html"), response.clone());
          try {
            await cache.put(request, response.clone());
          } catch (e) {}
        }
      } catch (e) {}
    })();
    return cachedIndex;
  }

  // First visit – must network
  try {
    const response = await fetch(request, { cache: "no-store" });
    if (response && response.ok) {
      await cache.put(asUrl("./index.html"), response.clone());
      try {
        await cache.put(request, response.clone());
      } catch (e) {}
    }
    return response;
  } catch (e) {
    return new Response(
      "<!doctype html><title>YukiOS Offline</title><body style='font-family:system-ui;background:#0b0d12;color:#e8fff4;display:grid;place-items:center;height:100vh;margin:0'><div><h1>YukiOS</h1><p>You're offline and the shell isn't cached yet. Connect once to install.</p></div></body>",
      { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Let the dedicated Scramjet service worker own /sjx/ completely.
  // Do not serve its navigation requests from YukiOS's offline shell/cache.
  if (url.origin === self.location.origin && url.pathname.startsWith("/sjx/")) {
    return;
  }

  // System source overrides (existing feature)
  if (url.origin === self.location.origin && overrideMap.has(url.pathname)) {
    event.respondWith(
      new Response(overrideMap.get(url.pathname), {
        headers: { "Content-Type": mimeForOverride(url.pathname) }
      })
    );
    return;
  }

  // HTML navigations – offline-first shell
  if (request.mode === "navigate") {
    event.respondWith(navigateHandler(request));
    return;
  }

  // Same-origin hashed / static assets – cache first (zero network if present)
  if (url.origin === self.location.origin) {
    if (isHashedAsset(url)) {
      event.respondWith(cacheFirst(request, RUNTIME_CACHE));
      return;
    }
    if (isStaticSameOrigin(url, request)) {
      event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
      return;
    }
    // other same-origin GETs (json config etc.)
    if (url.pathname.endsWith(".json") || url.pathname.endsWith(".webmanifest")) {
      event.respondWith(staleWhileRevalidate(request, CACHE_VERSION));
      return;
    }
  }

  // Trusted CDNs – SWR so repeat visits don't re-download
  if (isTrustedCdn(url)) {
    // favicons & fonts & jsdelivr static
    event.respondWith(staleWhileRevalidate(request, CDN_CACHE));
    return;
  }

  // Everything else: network only (don't cache arbitrary third parties)
});
