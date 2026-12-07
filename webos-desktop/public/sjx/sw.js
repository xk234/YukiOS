const swPath = self.location.pathname;
const basePath = swPath.substring(0, swPath.lastIndexOf("/") + 1);
self.basePath = self.basePath || basePath;

self.$scramjet = {
  files: {
    wasm: basePath + "scramjet.wasm.wasm",
    sync: basePath + "scramjet.sync.js",
  },
};

importScripts(basePath + "scramjet.all.js");
importScripts(
  "https://cdn.jsdelivr.net/npm/@mercuryworkshop/bare-mux@2.1.9/dist/index.js",
);

const { ScramjetServiceWorker } = $scramjetLoadWorker();

// Scramjet's service-worker constructor opens "$scramjet" immediately and
// reads its "cookies" store. Its loadConfig() path also reads "config".
// Create the complete schema BEFORE constructing it; otherwise the worker
// can win the first-open race and create an empty version-1 database.
const SCRAMJET_DB_NAME = "$scramjet";
const SCRAMJET_DB_VERSION = 1;
const SCRAMJET_DB_STORES = [
  "config",
  "cookies",
  "redirectTrackers",
  "referrerPolicies",
  "publicSuffixList",
  "penguinConfig",
];

function idbRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB request failed."));
  });
}

function openScramjetDatabase() {
  // Omitting the version lets us inspect older/higher-version databases too.
  // Scramjet itself opens exactly version 1, so anything else must be migrated.
  const request = indexedDB.open(SCRAMJET_DB_NAME);
  request.onupgradeneeded = () => {
    const db = request.result;
    for (const name of SCRAMJET_DB_STORES) {
      if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
    }
  };
  return idbRequest(request);
}

async function readStoreRecords(db, name) {
  const transaction = db.transaction(name, "readonly");
  const store = transaction.objectStore(name);
  const [keys, values] = await Promise.all([
    idbRequest(store.getAllKeys()),
    idbRequest(store.getAll()),
  ]);
  return keys.map((key, index) => ({ key, value: values[index] }));
}

async function ensureScramjetDatabaseSchema() {
  let db = await openScramjetDatabase();
  const missing = SCRAMJET_DB_STORES.filter((name) => !db.objectStoreNames.contains(name));
  if (db.version === SCRAMJET_DB_VERSION && !missing.length) {
    db.close();
    return;
  }

  // A previous worker may have created version 1 without onupgradeneeded
  // stores. Version 1 cannot be upgraded in place, so preserve any existing
  // Scramjet records, recreate only Scramjet's own database, then restore them.
  const backup = {};
  for (const name of Array.from(db.objectStoreNames)) {
    try {
      backup[name] = await readStoreRecords(db, name);
    } catch (error) {
      console.warn("[Scramjet SW] Could not preserve store during schema repair:", name, error);
    }
  }
  db.close();

  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(SCRAMJET_DB_NAME);
    let blockedTimer;
    request.onsuccess = () => {
      if (blockedTimer) clearTimeout(blockedTimer);
      resolve();
    };
    request.onerror = () => {
      if (blockedTimer) clearTimeout(blockedTimer);
      reject(request.error || new Error("Could not repair the Scramjet database."));
    };
    request.onblocked = () => {
      console.warn("[Scramjet SW] Waiting for an older Scramjet database connection to close.");
      blockedTimer = setTimeout(
        () => reject(new Error("The Scramjet database is still open in another tab. Close other PenguinProxy tabs and reload.")),
        8000,
      );
    };
  });

  db = await openScramjetDatabase();
  for (const [name, records] of Object.entries(backup)) {
    if (!db.objectStoreNames.contains(name) || !records.length) continue;
    const transaction = db.transaction(name, "readwrite");
    const store = transaction.objectStore(name);
    for (const record of records) {
      try { store.put(record.value, record.key); } catch (error) {
        console.warn("[Scramjet SW] Could not restore a Scramjet record:", name, error);
      }
    }
    await new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error("Scramjet database restore aborted."));
    });
  }
  db.close();
  console.info("[Scramjet SW] Repaired the Scramjet IndexedDB schema.");
}

let scramjet;
const scramjetReady = ensureScramjetDatabaseSchema().then(() => {
  scramjet = new ScramjetServiceWorker({ prefix: basePath });
  // The Scramjet bundle creates a default BareMux client before the page has
  // selected a transport. Let the configured connection below supply it.
  scramjet.client = null;
  attachScramjetRequestHandler(scramjet);
  return scramjet;
});

// Wait for the page controller to persist config in IndexedDB. This check
// survives service-worker restarts; a one-time postMessage alone does not.
async function waitForScramjetConfigRecord(timeoutMs = 20000) {
  const db = await openScramjetDatabase();
  const deadline = Date.now() + timeoutMs;
  try {
    while (Date.now() < deadline) {
      const transaction = db.transaction("config", "readonly");
      const config = await idbRequest(transaction.objectStore("config").get("config"));
      if (config) return config;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  } finally {
    db.close();
  }
  throw new Error("The browser page did not persist Scramjet config. Reload PenguinProxy and check that its scripts are not blocked.");
}

// The controller's loadConfig message forces a reload from the persisted
// record so the service worker's module-level URL codec is refreshed.
self.addEventListener("message", async ({ data }) => {
  if (data?.scramjet$type === "loadConfig") {
    try {
      const worker = await scramjetReady;
      worker.config = null;
    } catch (error) {
      console.error("[Scramjet SW] Initialization failed:", error);
    }
  }
});

try {
  const origAddAll = Cache.prototype.addAll;
  Cache.prototype.addAll = function (requests) {
    return origAddAll.call(this, requests).catch(() =>
      Promise.all(Array.from(requests, (r) => this.add(r).catch(() => null))).then(
        () => undefined,
      ),
    );
  };
} catch {}

self.addEventListener("install", (event) => {
  // Preserve YukiOS and other apps' origin-wide Cache Storage.
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    await self.clients.claim();
    try {
      await scramjetReady;
    } catch (error) {
      console.error("[Scramjet SW] Database initialization failed:", error);
    }
  })());
});

const STATIC_BACKEND_FILES = new Set(["","index.html","script.js","style.css","themes.css","bareworker.js","sw.js","scramjet.all.js","scramjet.sync.js","scramjet.wasm.wasm","logo.webp","shittify.webp","NT.html","games.html"]);
function isStaticBackendAsset(requestUrl) {
  if (requestUrl.origin !== self.location.origin || !requestUrl.pathname.startsWith(basePath)) return false;
  const relative = requestUrl.pathname.slice(basePath.length);
  // Encoded HTTP(S) targets belong to Scramjet even when their destination
  // path ends in a static-looking extension. URL-shuffled targets use the
  // base64url alphabet and therefore do not match the extension test.
  if (/^https?%3a/i.test(relative)) return false;
  return (
    STATIC_BACKEND_FILES.has(relative) ||
    relative.startsWith("wallpapers/") ||
    /\.(?:html?|js|mjs|css|wasm|json|ico|png|jpe?g|gif|webp|svg|woff2?|ttf|eot|webmanifest)$/i.test(relative)
  );
}

self.addEventListener("fetch", (event) => {
  if (isStaticBackendAsset(new URL(event.request.url))) {
    event.respondWith(fetch(event.request));
    return;
  }

  event.respondWith((async () => {
    try {
      const worker = await scramjetReady;
      await waitForScramjetConfigRecord();
      await worker.loadConfig();

      if (worker.route(event)) {
        return await worker.fetch(event);
      }
      return await fetch(event.request);
    } catch (error) {
      console.error("[Scramjet SW] Request initialization/fetch failed:", error);
      return new Response("PenguinProxy could not initialize this request: " + (error?.message || error), {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
  })());
});

let wispConfig = {};
let resolveConfigReady;
const configReadyPromise = new Promise(
  (resolve) => (resolveConfigReady = resolve),
);

const DEFAULT_WISPS = [
  "wss://hurt-agata-liventcord-api-7072e9a6.koyeb.app/",
  "wss://wisp.mercurywork.shop/",
  "wss://anura.pro/",
  "wss://dash.goip.de/wisp/",
  "wss://wisp.rhw.one/wisp/",
  "wss://definitelyscience.com/wisp/",
  "wss://mages.io/wisp/",
  "wss://lichology.com/wisp/",
  "wss://motor-cycle-part.org/wisp/",
  "wss://area.forwardersoft.com/wisp/",
  "wss://truf.the-nest.at/wisp/",
  "wss://thoughts.forwardersoft.com/wisp/",
  "wss://wisp.terbiumon.top/wisp/",
  "wss://nebulaproxy.io/wisp/",
  "wss://invisiproxy.com/wisp/",
  "wss://english.algebra.teacher.vocabulary.homework.forwardersoft.com/wisp/",
  "wss://wisp.freewisp.org/",
  "wss://freewisp.org/",
];

let wispPool = [];
let wispIndex = 0;

function dedupeWispUrls(urls) {
  const seen = new Set();
  return (urls || []).filter(
    (u) => u && typeof u === "string" && !seen.has(u) && seen.add(u),
  );
}

function currentWisp() {
  if (!wispPool.length) return null;
  return wispPool[wispIndex % wispPool.length];
}

let connectedWisp = null;
let transportSetupQueue = Promise.resolve();

async function requestPageTransport(wisp) {
  const windows = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  const page = windows.find((client) => {
    try {
      return new URL(client.url).pathname.startsWith(basePath);
    } catch {
      return false;
    }
  });
  if (!page) {
    throw new Error("No active Penguin page is available to configure BareMux. Open /sjx/ and retry.");
  }

  const channel = new MessageChannel();
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      channel.port1.close();
      reject(new Error("The Penguin page did not acknowledge the Wisp transport request."));
    }, 18000);
    channel.port1.onmessage = ({ data }) => {
      clearTimeout(timeout);
      channel.port1.close();
      if (data?.ok) resolve();
      else reject(new Error(data?.error || "The Penguin page rejected the Wisp transport."));
    };
    try {
      page.postMessage({ type: "penguin:set-wisp-transport", wisp }, [channel.port2]);
    } catch (error) {
      clearTimeout(timeout);
      channel.port1.close();
      reject(error);
    }
  });
}

async function connectWisp(wisp) {
  const setup = transportSetupQueue.then(async () => {
    if (connectedWisp === wisp && scramjet.client) return;

    // SharedWorker is not exposed in ServiceWorkerGlobalScope. Ask the
    // controlled /sjx/ document to install the transport through its
    // page-side BareMuxConnection, then create the worker-side BareClient.
    await requestPageTransport(wisp);
    connectedWisp = wisp;
    scramjet.client = new BareMux.BareClient();
  });
  transportSetupQueue = setup.catch(() => {});
  return setup;
}

async function savePersistedWispConfig(wispurl, urls) {
  const db = await openScramjetDatabase();
  try {
    const transaction = db.transaction("penguinConfig", "readwrite");
    transaction.objectStore("penguinConfig").put({ wispurl, wispurls: urls }, "wisp");
    await new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error("Wisp config save aborted."));
    });
  } finally {
    db.close();
  }
}

async function loadPersistedWispConfig() {
  const db = await openScramjetDatabase();
  let saved;
  try {
    const transaction = db.transaction("penguinConfig", "readonly");
    saved = await idbRequest(transaction.objectStore("penguinConfig").get("wisp"));
  } finally {
    db.close();
  }

  // A live config message may have arrived while this IndexedDB read was
  // in flight. Never let an older persisted value overwrite that newer choice.
  if (wispPool.length) return;
  const urls = Array.isArray(saved?.wispurls) ? saved.wispurls : [];
  const preferred = saved?.wispurl || urls[0] || DEFAULT_WISPS[0];
  wispPool = dedupeWispUrls([preferred, ...urls, ...DEFAULT_WISPS]);
  wispIndex = 0;
  wispConfig.wispurl = preferred;
  if (resolveConfigReady) {
    resolveConfigReady();
    resolveConfigReady = null;
  }
}

self.addEventListener("message", async ({ data }) => {
  if (data?.type !== "config" || !data.wispurl) return;
  try {
    await scramjetReady;
    const urls =
      Array.isArray(data.wispurls) && data.wispurls.length
        ? data.wispurls
        : [data.wispurl];
    await savePersistedWispConfig(data.wispurl, urls);
    wispPool = dedupeWispUrls([data.wispurl, ...urls, ...DEFAULT_WISPS]);
    wispIndex = 0;
    wispConfig.wispurl = data.wispurl;
    connectedWisp = null;
    scramjet.client = null;
    if (resolveConfigReady) {
      resolveConfigReady();
      resolveConfigReady = null;
    }
    try { data.port?.postMessage({ ok: true, wispurl: data.wispurl }); } catch {}
  } catch (error) {
    console.error("[Scramjet SW] Could not save Wisp config:", error);
    try { data.port?.postMessage({ ok: false, error: error?.message || String(error) }); } catch {}
  }
});

function attachScramjetRequestHandler(scramjet) {
  scramjet.addEventListener("request", async (e) => {
    e.response = (async () => {
    const cacheable = isAppHtmlRequest(e.url, e.method);
    if (cacheable) {
      const cached = await appCacheMatch(e.url);
      if (cached) {
        appCacheRevalidate(e.url);
        return cached;
      }
    }

    if (!wispPool.length) await loadPersistedWispConfig();
    await configReadyPromise;
    const MAX_RETRIES = Math.max(wispPool.length, 1);
    let lastErr = new Error("No Wisp servers are configured.");

    for (let i = 0; i < MAX_RETRIES; i++) {
      try {
        const wisp = currentWisp();
        if (!wisp) throw new Error("WISP URL missing");
        if (!scramjet.client || connectedWisp !== wisp) await connectWisp(wisp);

        const response = await scramjet.client.fetch(e.url, {
          method: e.method,
          body: e.body,
          headers: e.requestHeaders,
          credentials: "include",
          mode: e.mode === "cors" ? e.mode : "same-origin",
          cache: e.cache,
          redirect: "manual",
          duplex: "half",
        });
        if (
          cacheable &&
          response.status === 200 &&
          /text\/html/i.test(response.headers.get("content-type") || "")
        ) {
          appCachePut(e.url, response.clone());
        }
        return response;
      } catch (err) {
        lastErr = err;
        const errMsg = String(err?.message || err || "").toLowerCase();
        const isRetryable =
          errMsg.includes("connect") ||
          errMsg.includes("eof") ||
          errMsg.includes("handshake") ||
          errMsg.includes("reset") ||
          errMsg.includes("network") ||
          errMsg.includes("failed to fetch") ||
          errMsg.includes("websocket") ||
          errMsg.includes("timeout") ||
          errMsg.includes("messageport") ||
          errMsg.includes("sharedworker") ||
          errMsg.includes("baremux") ||
          errMsg.includes("bare-mux");
        if (!isRetryable || i === MAX_RETRIES - 1 || e.method !== "GET") break;
        wispIndex = (wispIndex + 1) % Math.max(wispPool.length, 1);
        connectedWisp = null;
        await new Promise((r) => setTimeout(r, 400 * (i + 1)));
      }
    }

    if (cacheable) {
      const stale = await appCacheMatch(e.url);
      if (stale) return stale;
    }

    return new Response("Scramjet Fetch Error: " + (lastErr?.message || lastErr), {
      status: 502,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
    })();
  });
}

const APP_HTML_CACHE = "penguin-sjx-app-html";
const APP_HTML_TTL = 10 * 60 * 1000;
const APP_HTML_HOSTS = ["aether.bar", "hianime.ms"];
const APP_HTML_SKIP_RE =
  /\.(m3u8|m4s|mp4|ts|webm|ogg|oga|mp3|aac|flac|m3u|jpg|jpeg|png|webp|gif|avif|svg|css|js|woff2?|ttf|eot)(\?|$)/i;

const SANDBOX_CLOAK_SCRIPT = `(function(){
            function cloak() {
              try {
                if (!window.__scramjetCloaked) {
                  window.__scramjetCloaked = true;
                  var win = window;
                  function fix(prop, val) {
                    try {
                      Object.defineProperty(win, prop, { value: val, configurable: true, writable: true });
                    } catch (e) {}
                  }
                  fix('self', win);
                  fix('top', win);
                  fix('parent', win);
                  fix('frameElement', null);
                  fix('opener', null);
                  fix('name', '');
                  try {
                    Object.defineProperty(Navigator.prototype, 'webdriver', {
                      get: function() { return false; },
                      configurable: true,
                    });
                  } catch (e) {}
                  try {
                    Object.defineProperty(navigator, 'webdriver', {
                      get: function() { return false; },
                      configurable: true,
                    });
                  } catch (e) {}
                }
              } catch (e) {}
            }
            cloak();
            var observer = new MutationObserver(function() { cloak(); });
            observer.observe(document.documentElement, { childList: true, subtree: true });
          })();`;

async function appInjectCloak(response) {
  try {
    const html = await response.text();
    if (!html || !/<\/head>/i.test(html)) return response;
    const injected = html.replace(
      /<\/head>/i,
      `<script id="scramjet-sandbox-cloak">${SANDBOX_CLOAK_SCRIPT}</script></head>`,
    );
    return new Response(injected, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  } catch (e) {
    return response;
  }
}

function isAppHtmlRequest(url, method) {
  if (method !== "GET") return false;
  try {
    const u = new URL(url);
    if (!APP_HTML_HOSTS.includes(u.hostname)) return false;
    return !APP_HTML_SKIP_RE.test(u.pathname);
  } catch {
    return false;
  }
}

async function appCacheOpen() {
  return caches.open(APP_HTML_CACHE);
}

async function appCacheMatch(url) {
  try {
    const cache = await appCacheOpen();
    const res = await cache.match(url);
    if (!res) return null;
    const ts = Number(res.headers.get("x-scramjet-ts")) || 0;
    if (Date.now() - ts > APP_HTML_TTL) return null;
    return res;
  } catch {
    return null;
  }
}

async function appCachePut(url, response) {
  try {
    const cache = await appCacheOpen();
    const headers = new Headers(response.headers);
    headers.set("x-scramjet-ts", String(Date.now()));
    await cache.put(
      url,
      new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      }),
    );
  } catch {}
}

async function appCacheRevalidate(url) {
  try {
    if (!scramjet.client) return;
    const fresh = await scramjet.client.fetch(url, {
      method: "GET",
      credentials: "include",
      mode: "same-origin",
      redirect: "manual",
      duplex: "half",
    });
    if (
      fresh.status === 200 &&
      /text\/html/i.test(fresh.headers.get("content-type") || "")
    ) {
      const cloaked = await appInjectCloak(fresh);
      await appCachePut(url, cloaked);
    }
  } catch {}
}
