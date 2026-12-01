/**
 * XK Blocksi Cleaner – SAFE version for YukiOS
 * Path: webos-desktop/src/services/xkBlocksiCleaner.js
 *
 * Only removes clearly Blocksi-related nodes.
 * Never touches YukiOS windows, taskbar, start menu, launchpad, dialogs, etc.
 */

(function () {
  "use strict";

  const DEFAULTS = {
    enabled: true,
    forceSweepMs: 1200,
    mutationDebounceMs: 80,
    debug: false
  };

  let config = { ...DEFAULTS };
  let lastSweep = 0;
  const seen = new WeakSet();
  let observer = null;
  let intervalId = null;
  let running = false;

  // Only exact / high-confidence Blocksi targets
  const SELECTORS = [
    "#blocksi-notifications",
    ".blocksi-notifications",
    "#__blocksi_iframe_blocked__",
    "[data-blocksi]",
    "[data-blocksi-processed]",
    "[data-blocksi-src]",
    "[data-blocksi-yt-allowed]",
    "[data-blocksi-restorable]",
    "[data-blocksi-embed-blocked]",
    ".blocksi-denied-overlay",
    ".blocksi-responsive-overlay",
    ".blocksi-copyable-caption",
    'img[src*="youtube-denied"]',
    'img[src*="blocked_content"]',
    'img[src*="googleGameBlock"]',
    'img[src*="yt-denied"]',
    'img[src*="yt-shorts-block"]'
  ];

  function log() {
    if (config.debug) {
      try {
        console.debug.apply(console, ["%c[XK Cleaner]", "color:#00ff9d;font-weight:bold"].concat([].slice.call(arguments)));
      } catch (e) {}
    }
  }

  /**
   * HARD protection: never remove anything that belongs to YukiOS UI.
   */
  function isProtected(el) {
    if (!el || el.nodeType !== 1) return true;

    try {
      if (
        el.closest(
          "#desktop, #taskbar, #start-menu, #start-button, " +
            ".taskbar, .start-menu, .start-button, " +
            ".window, .wm-window, .yuki-window, [data-yuki], [data-app], " +
            ".window-content, .window-header, .window-title, " +
            "#system-apps-win, #launchpad, .launchpad, " +
            ".system-apps-window, .games-app-grid, " +
            ".notification, .notification-center, #notification-center, " +
            ".context-menu, .ctx-menu, .dialog, .modal, .os-dialog, " +
            ".tray, .tray-item, .media-tray, " +
            ".desktop-icon, .desktop-item, " +
            "[class*='wm-'], [id*='wm-'], " +
            "[class*='yuki'], [id*='yuki']"
        )
      ) {
        return true;
      }
      return false;
    } catch (e) {
      return true;
    }
  }

  function isClearlyBlocksi(el) {
    if (!el || el.nodeType !== 1 || seen.has(el)) return false;

    var id = (el.id || "").toLowerCase();
    var cls = String(el.className || "").toLowerCase();

    if (id.indexOf("blocksi") !== -1 || cls.indexOf("blocksi") !== -1) return true;
    if (el.hasAttribute && (el.hasAttribute("data-blocksi") || el.hasAttribute("data-blocksi-processed"))) {
      return true;
    }

    if (el.tagName === "IMG") {
      var src = (el.getAttribute("src") || "").toLowerCase();
      if (
        src.indexOf("youtube-denied") !== -1 ||
        src.indexOf("blocked_content") !== -1 ||
        src.indexOf("googlegameblock") !== -1 ||
        src.indexOf("yt-denied") !== -1 ||
        src.indexOf("yt-shorts-block") !== -1
      ) {
        return true;
      }
    }

    if (
      el.querySelector &&
      el.querySelector(
        'img[src*="youtube-denied"],img[src*="blocked_content"],img[src*="googleGameBlock"],img[src*="yt-denied"]'
      )
    ) {
      if (isProtected(el)) return false;
      try {
        var style = getComputedStyle(el);
        var z = parseInt(style.zIndex, 10) || 0;
        if ((style.position === "fixed" || style.position === "absolute") && z > 10000) {
          return true;
        }
      } catch (e) {}
    }

    return false;
  }

  function safeRemove(el, reason) {
    if (!el || !el.parentNode || seen.has(el)) return false;

    // Must be clearly Blocksi
    if (!isClearlyBlocksi(el)) return false;

    // If it's inside Yuki UI AND not clearly named blocksi, skip
    if (isProtected(el)) {
      var id = (el.id || "").toLowerCase();
      var cls = String(el.className || "").toLowerCase();
      if (id.indexOf("blocksi") === -1 && cls.indexOf("blocksi") === -1 && !el.hasAttribute("data-blocksi")) {
        return false;
      }
    }

    try {
      seen.add(el);
      el.remove();
      log("removed →", reason || el.id || el.className);
      return true;
    } catch (e) {
      return false;
    }
  }

  function scrubAttributes() {
    try {
      var html = document.documentElement;
      if (html && html.hasAttribute("data-blocksi-proxy-probe")) {
        html.removeAttribute("data-blocksi-proxy-probe");
      }

      document
        .querySelectorAll(
          "[data-blocksi-processed],[data-blocksi-src],[data-blocksi-yt-allowed]," +
            "[data-blocksi-restorable],[data-blocksi-embed-blocked],[data-blocksi]"
        )
        .forEach(function (el) {
          if (isProtected(el) && !isClearlyBlocksi(el)) return;
          [
            "data-blocksi-processed",
            "data-blocksi-src",
            "data-blocksi-yt-allowed",
            "data-blocksi-restorable",
            "data-blocksi-embed-blocked",
            "data-blocksi"
          ].forEach(function (a) {
            el.removeAttribute(a);
          });
        });
    } catch (e) {}
  }

  function restoreInteraction() {
    try {
      var blocked = document.getElementById("__blocksi_iframe_blocked__");
      if (blocked) {
        document.documentElement.style.pointerEvents = "";
        if (document.body) document.body.style.pointerEvents = "";
      }
    } catch (e) {}
  }

  function clean(root) {
    if (!config.enabled) return 0;
    root = root || document;
    var now = Date.now();
    if (now - lastSweep < 40) return 0;
    lastSweep = now;

    var removed = 0;
    var i;

    for (i = 0; i < SELECTORS.length; i++) {
      try {
        root.querySelectorAll(SELECTORS[i]).forEach(function (el) {
          if (safeRemove(el, SELECTORS[i])) removed++;
        });
      } catch (e) {}
    }

    try {
      root.querySelectorAll('[id*="blocksi" i], [class*="blocksi" i]').forEach(function (el) {
        if (safeRemove(el, "blocksi-name")) removed++;
      });
    } catch (e) {}

    scrubAttributes();
    if (removed > 0) restoreInteraction();
    return removed;
  }

  function start() {
    if (running) return;
    running = true;

    var target = document.documentElement || document.body;
    if (!target) {
      running = false;
      return;
    }

    var debounce = null;
    observer = new MutationObserver(function () {
      clearTimeout(debounce);
      debounce = setTimeout(function () {
        clean();
      }, config.mutationDebounceMs);
    });

    observer.observe(target, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        "style",
        "class",
        "id",
        "data-blocksi-proxy-probe",
        "data-blocksi",
        "data-blocksi-processed"
      ]
    });

    clean();
    intervalId = setInterval(function () {
      clean();
    }, config.forceSweepMs);
    log("Safe cleaner started");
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
    log("Cleaner stopped");
  }

  function updateConfig(newCfg) {
    for (var k in newCfg) {
      if (Object.prototype.hasOwnProperty.call(newCfg, k)) config[k] = newCfg[k];
    }
    if (config.enabled && !running) start();
    if (!config.enabled && running) stop();
  }

  window.__xkCleaner = {
    clean: clean,
    start: start,
    stop: stop,
    updateConfig: updateConfig,
    getConfig: function () {
      var o = {};
      for (var k in config) o[k] = config[k];
      return o;
    },
    isRunning: function () {
      return running;
    },
    force: function () {
      return clean();
    }
  };

  function boot() {
    if (config.enabled) start();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }

  setTimeout(boot, 2000);
  setTimeout(boot, 5000);
})();
