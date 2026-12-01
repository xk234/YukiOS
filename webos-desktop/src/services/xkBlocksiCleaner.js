/**
 * XK's Corner - Blocksi DOM Cleaner Service
 * Auto-starts with YukiOS. Fully controllable from the XK's Corner app.
 */

(function () {
  "use strict";

  const DEFAULTS = {
    enabled: true,
    forceSweepMs: 850,
    mutationDebounceMs: 40,
    maxZIndexKill: 9990,
    protectYukiElements: true,
    debug: false
  };

  let config = { ...DEFAULTS };
  let lastSweep = 0;
  const seen = new WeakSet();
  let observer = null;
  let intervalId = null;
  let running = false;

  const SELECTORS = [
    "#blocksi-notifications",
    ".blocksi-notifications",
    "#__blocksi_iframe_blocked__",
    '[id*="blocksi" i]',
    '[class*="blocksi" i]',
    "[data-blocksi]",
    ".blocksi-denied-overlay",
    ".blocksi-responsive-overlay",
    ".blocksi-copyable-caption",
    'img[src*="youtube-denied"]',
    'img[src*="blocked_content"]',
    'img[src*="googleGameBlock"]',
    'img[src*="yt-denied"]',
    'img[src*="yt-shorts-block"]'
  ];

  const TEXT_MARKERS = [
    "this content is unavailable",
    "is currently blocked by your administrator",
    "blocked by your administrator",
    "blocked by blocksi",
    "content filtered"
  ];

  function log(...args) {
    if (config.debug) {
      console.debug("%c[XK Cleaner]", "color:#00ff9d;font-weight:bold", ...args);
    }
  }

  function isProtected(el) {
    if (!config.protectYukiElements) return false;
    try {
      return !!el.closest?.(
        "#desktop, #taskbar, #start-menu, .window, .wm-window, [data-yuki], [data-app], .yuki-window"
      );
    } catch {
      return false;
    }
  }

  function isBlocksiOverlay(el) {
    if (!el || el.nodeType !== 1 || seen.has(el)) return false;

    const id = (el.id || "").toLowerCase();
    const cls = String(el.className || "").toLowerCase();

    if (id.includes("blocksi") || cls.includes("blocksi")) return true;

    try {
      const style = getComputedStyle(el);
      const z = parseInt(style.zIndex, 10) || 0;
      const fixed = style.position === "fixed" || style.position === "absolute";
      const covers =
        el.offsetWidth >= innerWidth * 0.85 && el.offsetHeight >= innerHeight * 0.7;

      if (fixed && covers && z >= config.maxZIndexKill) return true;
    } catch {}

    if (
      el.querySelector?.(
        'img[src*="youtube-denied"],img[src*="blocked_content"],img[src*="googleGameBlock"]'
      )
    ) {
      return true;
    }

    const text = (el.textContent || "").toLowerCase().replace(/\s+/g, " ");
    if (TEXT_MARKERS.some((t) => text.includes(t))) {
      try {
        const style = getComputedStyle(el);
        if (
          (style.position === "fixed" || style.position === "absolute") &&
          parseInt(style.zIndex, 10) > 5000
        ) {
          return true;
        }
      } catch {}
    }

    return false;
  }

  function safeRemove(el, reason) {
    if (!el || !el.parentNode || seen.has(el)) return false;

    if (isProtected(el)) {
      const id = (el.id || "").toLowerCase();
      const cls = String(el.className || "").toLowerCase();
      if (!id.includes("blocksi") && !cls.includes("blocksi")) {
        return false;
      }
    }

    try {
      seen.add(el);
      el.remove();
      log("removed →", reason || el.id || el.className);
      return true;
    } catch {
      return false;
    }
  }

  function scrubAttributes() {
    try {
      const html = document.documentElement;
      if (html?.hasAttribute("data-blocksi-proxy-probe")) {
        html.removeAttribute("data-blocksi-proxy-probe");
      }

      document
        .querySelectorAll(
          "[data-blocksi-processed],[data-blocksi-src],[data-blocksi-yt-allowed]," +
            "[data-blocksi-restorable],[data-blocksi-embed-blocked],[data-blocksi]"
        )
        .forEach((el) => {
          [
            "data-blocksi-processed",
            "data-blocksi-src",
            "data-blocksi-yt-allowed",
            "data-blocksi-restorable",
            "data-blocksi-embed-blocked",
            "data-blocksi"
          ].forEach((a) => el.removeAttribute(a));
        });
    } catch {}
  }

  function restoreInteraction() {
    try {
      const html = document.documentElement;
      const body = document.body;
      if (html) {
        html.style.overflow = "";
        html.style.pointerEvents = "";
      }
      if (body) {
        body.style.overflow = "";
        body.style.pointerEvents = "";
        body.style.position = "";
      }
    } catch {}
  }

  function clean(root = document) {
    if (!config.enabled) return 0;
    const now = Date.now();
    if (now - lastSweep < 20) return 0;
    lastSweep = now;

    let removed = 0;

    for (const sel of SELECTORS) {
      try {
        root.querySelectorAll(sel).forEach((el) => {
          if (safeRemove(el, sel)) removed++;
        });
      } catch {}
    }

    try {
      root
        .querySelectorAll("body > div, body > section, div[style*='position']")
        .forEach((el) => {
          if (isBlocksiOverlay(el) && safeRemove(el, "heuristic")) removed++;
        });
    } catch {}

    scrubAttributes();
    if (removed > 0) restoreInteraction();
    return removed;
  }

  function start() {
    if (running) return;
    running = true;

    const target = document.documentElement || document.body;
    if (!target) {
      running = false;
      return;
    }

    let debounce = null;
    observer = new MutationObserver(() => {
      clearTimeout(debounce);
      debounce = setTimeout(() => clean(), config.mutationDebounceMs);
    });

    observer.observe(target, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["style", "class", "id", "data-blocksi-proxy-probe"]
    });

    clean();
    intervalId = setInterval(() => clean(), config.forceSweepMs);
    log("Background cleaner started");
  }

  function stop() {
    running = false;
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
    log("Background cleaner stopped");
  }

  function updateConfig(newCfg) {
    config = { ...config, ...newCfg };
    if (config.enabled && !running) start();
    if (!config.enabled && running) stop();
  }

  // Public API
  window.__xkCleaner = {
    clean,
    start,
    stop,
    updateConfig,
    getConfig: () => ({ ...config }),
    isRunning: () => running,
    force: () => clean()
  };

  // Auto-start
  function boot() {
    if (config.enabled) start();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }

  // Late safety starts
  setTimeout(boot, 1500);
  setTimeout(boot, 4000);
})();
