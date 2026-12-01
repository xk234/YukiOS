/**
 * Helpers to talk to the offline-first service worker
 * Path: webos-desktop/src/pwa/offlineClient.js
 */

function swMessage(type, payload = {}) {
  return new Promise((resolve) => {
    if (!navigator.serviceWorker || !navigator.serviceWorker.controller) {
      resolve({ ok: false, reason: "no-controller" });
      return;
    }
    const channel = new MessageChannel();
    const t = setTimeout(() => resolve({ ok: false, reason: "timeout" }), 15000);
    channel.port1.onmessage = (ev) => {
      clearTimeout(t);
      resolve(ev.data || { ok: true });
    };
    navigator.serviceWorker.controller.postMessage({ type, ...payload }, [
      channel.port2,
    ]);
  });
}

/** Precache a list of absolute or relative URLs into the SW runtime cache */
export function precacheUrls(urls) {
  return swMessage("PRECACHE_URLS", { urls });
}

/** Drop runtime + CDN caches (keeps shell + overrides) */
export function clearRuntimeCache() {
  return swMessage("CLEAR_RUNTIME_CACHE");
}

export default { precacheUrls, clearRuntimeCache };
