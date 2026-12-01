/**
 * XK's Corner
 * Unblockers • Tab Cloakers • Anti-Extension Tools
 *
 * Path: webos-desktop/src/apps/xkcorner.js
 */

import "../styles/xkcorner.css";
import { BaseApp, os } from "../framework.js";

function fav(domain) {
  // gstatic Favicon V2 – more reliable than s2
  const url = domain.startsWith("http") ? domain : `https://${domain}`;
  return `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(url)}&size=128`;
}

// ---------- Preset library ----------
const PRESET_CATEGORIES = [
  {
    name: "Google Workspace",
    items: [
      { name: "Google Classroom", url: "https://classroom.google.com/", title: "Classes", domain: "classroom.google.com" },
      { name: "Google Drive", url: "https://drive.google.com/", title: "Google Drive", domain: "drive.google.com" },
      { name: "Google Docs", url: "https://docs.google.com/document/", title: "Google Docs", domain: "docs.google.com" },
      { name: "Google Sheets", url: "https://docs.google.com/spreadsheets/", title: "Google Sheets", domain: "docs.google.com" },
      { name: "Google Slides", url: "https://docs.google.com/presentation/", title: "Google Slides", domain: "docs.google.com" },
      { name: "Google Forms", url: "https://docs.google.com/forms/", title: "Google Forms", domain: "docs.google.com" },
      { name: "Google Meet", url: "https://meet.google.com/", title: "Meet", domain: "meet.google.com" },
      { name: "Gmail", url: "https://mail.google.com/", title: "Gmail", domain: "mail.google.com" },
      { name: "Google Calendar", url: "https://calendar.google.com/", title: "Google Calendar", domain: "calendar.google.com" },
      { name: "YouTube", url: "https://www.youtube.com/", title: "YouTube", domain: "youtube.com" },
      { name: "Google Translate", url: "https://translate.google.com/", title: "Google Translate", domain: "translate.google.com" },
      { name: "Google Earth", url: "https://earth.google.com/web/", title: "Google Earth", domain: "earth.google.com" },
    ],
  },
  {
    name: "Learning Platforms",
    items: [
      { name: "Canvas", url: "https://canvas.instructure.com/", title: "Canvas", domain: "instructure.com" },
      { name: "Schoology", url: "https://www.schoology.com/", title: "Schoology", domain: "schoology.com" },
      { name: "Khan Academy", url: "https://www.khanacademy.org/", title: "Khan Academy", domain: "khanacademy.org" },
      { name: "IXL", url: "https://www.ixl.com/", title: "IXL", domain: "ixl.com" },
      { name: "Quizlet", url: "https://quizlet.com/", title: "Quizlet", domain: "quizlet.com" },
      { name: "Kahoot", url: "https://kahoot.com/", title: "Kahoot!", domain: "kahoot.com" },
      { name: "Blooket", url: "https://www.blooket.com/", title: "Blooket", domain: "blooket.com" },
      { name: "Gimkit", url: "https://www.gimkit.com/", title: "Gimkit", domain: "gimkit.com" },
      { name: "Quizizz", url: "https://quizizz.com/", title: "Quizizz", domain: "quizizz.com" },
      { name: "Duolingo", url: "https://www.duolingo.com/", title: "Duolingo", domain: "duolingo.com" },
      { name: "Edpuzzle", url: "https://edpuzzle.com/", title: "Edpuzzle", domain: "edpuzzle.com" },
      { name: "Nearpod", url: "https://nearpod.com/", title: "Nearpod", domain: "nearpod.com" },
    ],
  },
  {
    name: "Coding & CS",
    items: [
      { name: "Code.org", url: "https://code.org/", title: "Code.org", domain: "code.org" },
      { name: "Scratch", url: "https://scratch.mit.edu/", title: "Scratch", domain: "scratch.mit.edu" },
      { name: "Replit", url: "https://replit.com/", title: "Replit", domain: "replit.com" },
      { name: "GitHub", url: "https://github.com/", title: "GitHub", domain: "github.com" },
      { name: "CodePen", url: "https://codepen.io/", title: "CodePen", domain: "codepen.io" },
      { name: "freeCodeCamp", url: "https://www.freecodecamp.org/", title: "freeCodeCamp", domain: "freecodecamp.org" },
      { name: "LeetCode", url: "https://leetcode.com/", title: "LeetCode", domain: "leetcode.com" },
      { name: "HackerRank", url: "https://www.hackerrank.com/", title: "HackerRank", domain: "hackerrank.com" },
    ],
  },
  {
    name: "Creative",
    items: [
      { name: "Canva", url: "https://www.canva.com/", title: "Home - Canva", domain: "canva.com" },
      { name: "Figma", url: "https://www.figma.com/", title: "Figma", domain: "figma.com" },
      { name: "Photopea", url: "https://www.photopea.com/", title: "Photopea", domain: "photopea.com" },
      { name: "Tinkercad", url: "https://www.tinkercad.com/", title: "Tinkercad", domain: "tinkercad.com" },
      { name: "Remove.bg", url: "https://www.remove.bg/", title: "Remove Background", domain: "remove.bg" },
    ],
  },
  {
    name: "Research",
    items: [
      { name: "Wikipedia", url: "https://www.wikipedia.org/", title: "Wikipedia", domain: "wikipedia.org" },
      { name: "Google Scholar", url: "https://scholar.google.com/", title: "Google Scholar", domain: "scholar.google.com" },
      { name: "Desmos", url: "https://www.desmos.com/calculator", title: "Desmos", domain: "desmos.com" },
      { name: "Wolfram Alpha", url: "https://www.wolframalpha.com/", title: "Wolfram Alpha", domain: "wolframalpha.com" },
      { name: "Internet Archive", url: "https://archive.org/", title: "Internet Archive", domain: "archive.org" },
    ],
  },
  {
    name: "AI Tools",
    items: [
      { name: "ChatGPT", url: "https://chatgpt.com/", title: "ChatGPT", domain: "chatgpt.com" },
      { name: "Claude", url: "https://claude.ai/", title: "Claude", domain: "claude.ai" },
      { name: "Gemini", url: "https://gemini.google.com/", title: "Gemini", domain: "gemini.google.com" },
      { name: "Perplexity", url: "https://www.perplexity.ai/", title: "Perplexity", domain: "perplexity.ai" },
      { name: "Microsoft Copilot", url: "https://copilot.microsoft.com/", title: "Copilot", domain: "copilot.microsoft.com" },
    ],
  },
  {
    name: "Utilities",
    items: [
      { name: "Notion", url: "https://www.notion.so/", title: "Notion", domain: "notion.so" },
      { name: "Discord", url: "https://discord.com/app", title: "Discord", domain: "discord.com" },
      { name: "Zoom", url: "https://zoom.us/", title: "Zoom", domain: "zoom.us" },
      { name: "DeepL", url: "https://www.deepl.com/translator", title: "DeepL", domain: "deepl.com" },
      { name: "SmallPDF", url: "https://smallpdf.com/", title: "Smallpdf", domain: "smallpdf.com" },
    ],
  },
];

// ---------- Cloaker engine (simplified powerful version) ----------
function launchCloaked({ url, title = "Google", favicon, antiOverlay = true, onLog }) {
  const log = onLog || (() => {});
  const fav = favicon || `https://www.google.com/s2/favicons?domain=google.com&sz=64`;

  const win = window.open("about:blank", "_blank");
  if (!win) {
    log("Popup blocked – allow popups", "error");
    return null;
  }

  try {
    win.opener = null;
  } catch {}

  log(`Cloaked → ${url.slice(0, 70)}...`);

  const antiScript = antiOverlay
    ? `(function(){if(window.__xkGuard)return;window.__xkGuard=1;
      function kill(){try{
        var n=document.getElementById("__blocksi_iframe_blocked__");if(n)n.remove();
        document.querySelectorAll("[id*=blocksi i]").forEach(function(el){
          var id=(el.id||"").toLowerCase();
          if(id.indexOf("blocked")!==-1||id.indexOf("overlay")!==-1)el.remove();
        });
      }catch(e){}}
      kill();setInterval(kill,300);
      try{new MutationObserver(kill).observe(document.documentElement,{childList:true,subtree:true});}catch(e){}
    })();`
    : "";

  function paint() {
    try {
      const doc = win.document;
      doc.title = title;
      const head = doc.head || doc.getElementsByTagName("head")[0];
      if (head) {
        head.querySelectorAll("link[rel*=icon i]").forEach((l) => l.remove());
        ["shortcut icon", "icon"].forEach((rel) => {
          const link = doc.createElement("link");
          link.rel = rel;
          link.href = fav;
          head.appendChild(link);
        });
      }

      const body = doc.body;
      if (!body) return false;
      body.style.cssText = "margin:0;background:#000;overflow:hidden";

      body.innerHTML = `
        <iframe id="shell" src="xd://"
          style="position:fixed;inset:0;width:100%;height:100%;border:0;margin:0;background:#000"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation allow-top-navigation-by-user-activation"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          referrerpolicy="no-referrer" allowfullscreen></iframe>`;
      return true;
    } catch (e) {
      log("paint error: " + e.message, "error");
      return false;
    }
  }

  function fillShell() {
    let shell;
    try {
      shell = win.document.getElementById("shell");
    } catch {}
    if (!shell) {
      log("Shell missing", "error");
      return;
    }

    const write = (doc) => {
      const esc = (s) =>
        String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
      const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
        <link rel="icon" href="${esc(fav)}"><link rel="shortcut icon" href="${esc(fav)}"></head>
        <body style="margin:0;background:#000;overflow:hidden">
        <iframe id="main" src="${esc(url)}"
          style="position:fixed;inset:0;width:100%;height:100%;border:0;margin:0"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation allow-top-navigation-by-user-activation"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          referrerpolicy="no-referrer" allowfullscreen></iframe>
        ${antiOverlay ? `<script>${antiScript}<\/script>` : ""}
        </body></html>`;
      try {
        doc.open();
        doc.write(html);
        doc.close();
        log("Inner content written");
        try {
          win.document.title = title;
        } catch {}
      } catch (e) {
        log("Write failed: " + e.message, "error");
      }
    };

    let shellDoc = null;
    try {
      shellDoc = shell.contentDocument || shell.contentWindow?.document;
    } catch {}

    if (shellDoc && shellDoc.documentElement) {
      write(shellDoc);
    } else {
      shell.onload = () => {
        try {
          const d = shell.contentDocument;
          if (d) write(d);
        } catch {}
      };
      try {
        shell.src = "about:blank";
      } catch {}
      setTimeout(() => {
        try {
          const d = shell.contentDocument;
          if (d) write(d);
        } catch {}
      }, 250);
    }
  }

  let tries = 0;
  (function wait() {
    tries++;
    if (paint()) {
      setTimeout(fillShell, 60);
      return;
    }
    if (tries < 40) setTimeout(wait, 30);
    else log("Gave up waiting for about:blank", "error");
  })();

  return win;
}

// ---------- Main App ----------
export class XkCornerApp extends BaseApp {
  singletonWindowIds = ["xkcorner-window"];

  constructor(services) {
    super(services);
    this.config = {
      cleanerEnabled: true,
      antiOverlay: true,
      reAssertTitle: true,
    };
  }

  open() {
    const winId = "xkcorner-window";
    if (this.hasOpenWindow?.(winId)) {
      os.window.focus(winId);
      return;
    }

    const win = os.window.create(winId, "XK's Corner", "720px", "640px", {
      icon: "fas fa-shield-halved",
      appId: "xkcornerApp",
    });

    this.win = win;
    this.trackWindow?.(winId, win);

    win.innerHTML = this.buildUI();
    this.bindEvents(win);

    win.addEventListener("remove", () => {
      this.win = null;
    });
  }

  buildUI() {
    let presetsHtml = "";
    for (const cat of PRESET_CATEGORIES) {
      presetsHtml += `<div class="xk-cat">${cat.name}</div><div class="xk-grid">`;
      for (const item of cat.items) {
        const icon = fav(item.domain);
        presetsHtml += `
          <button class="xk-card" data-url="${item.url}" data-title="${item.title}" data-fav="${icon}" title="${item.url}">
            <img src="${icon}" width="16" height="16" loading="lazy" onerror="this.style.visibility='hidden'" />
            <span>${item.name}</span>
          </button>`;
      }
      presetsHtml += `</div>`;
    }

    return `
      <div class="xk-root">
        <div class="xk-header">
          <div class="xk-title"><span class="xk-ascii">[XK]</span> XK's Corner</div>
          <div class="xk-sub">Unblockers • Tab Cloakers • Anti-Extension Tools</div>
        </div>

        <div class="xk-status" id="xk-status">● Cleaner status loading...</div>

        <section class="xk-section">
          <h2>▸ Blocksi Cleaner</h2>
          <label class="xk-check">
            <input type="checkbox" id="xk-cleaner-toggle" checked />
            Enable background cleaner (all frames)
          </label>
          <button class="xk-btn" id="xk-force-clean">Force Clean Now</button>
        </section>

        <section class="xk-section">
          <h2>▸ Tab Cloaker</h2>
          <label>Target URL</label>
          <input type="url" id="xk-url" class="xk-input" placeholder="https://example.com" />
          <label>Fake Title</label>
          <input type="text" id="xk-title" class="xk-input" value="Google" />
          <label>Fake Favicon (Google s2 API)</label>
          <input type="text" id="xk-fav" class="xk-input" value="https://www.google.com/s2/favicons?domain=google.com&sz=64" />

          <div class="xk-opts">
            <label class="xk-check"><input type="checkbox" id="xk-anti" checked /> Anti-overlay guard</label>
            <label class="xk-check"><input type="checkbox" id="xk-reassert" checked /> Re-assert title</label>
          </div>

          <button class="xk-btn xk-btn-primary" id="xk-launch">Launch Cloaked Tab</button>
        </section>

        <section class="xk-section">
          <h2>▸ Presets</h2>
          <input type="search" id="xk-search" class="xk-input" placeholder="Filter presets..." />
          <div class="xk-presets" id="xk-presets">${presetsHtml}</div>
        </section>

        <section class="xk-section">
          <h2>▸ Live Log</h2>
          <div class="xk-log" id="xk-log"></div>
        </section>
      </div>
    `;
  }

  log(msg, type = "info") {
    const box = this.win?.querySelector("#xk-log");
    if (!box) return;
    const line = document.createElement("div");
    line.className = type === "error" ? "xk-log-error" : "";
    line.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
    box.appendChild(line);
    box.scrollTop = box.scrollHeight;
    while (box.children.length > 80) box.removeChild(box.firstChild);
  }

  bindEvents(win) {
    const $ = (sel) => win.querySelector(sel);

    // Status
    const statusEl = $("#xk-status");
    const updateStatus = () => {
      const c = window.__xkCleaner;
      if (!c) {
        statusEl.textContent = "○ Cleaner not loaded (optional)";
        statusEl.className = "xk-status xk-off";
        return;
      }
      const on = c.isRunning?.() || c.getConfig?.()?.enabled;
      statusEl.textContent = on ? "● Cleaner ACTIVE" : "○ Cleaner OFF";
      statusEl.className = "xk-status " + (on ? "xk-on" : "xk-off");
    };
    updateStatus();
    setInterval(updateStatus, 2000);

    // Cleaner toggle
    $("#xk-cleaner-toggle")?.addEventListener("change", (e) => {
      const enabled = e.target.checked;
      window.__xkCleaner?.updateConfig?.({ enabled });
      if (enabled) window.__xkCleaner?.start?.();
      else window.__xkCleaner?.stop?.();
      this.log(`Cleaner ${enabled ? "ENABLED" : "DISABLED"}`);
      updateStatus();
    });

    $("#xk-force-clean")?.addEventListener("click", () => {
      window.__xkCleaner?.force?.();
      this.log("Force clean executed");
    });

    // Launch
    $("#xk-launch")?.addEventListener("click", () => {
      const url = $("#xk-url")?.value?.trim();
      if (!url) {
        this.log("Enter a URL first", "error");
        return;
      }
      launchCloaked({
        url,
        title: $("#xk-title")?.value?.trim() || "Google",
        favicon: $("#xk-fav")?.value?.trim(),
        antiOverlay: $("#xk-anti")?.checked,
        onLog: (m, t) => this.log(m, t),
      });
    });

    // Preset cards
    win.querySelectorAll(".xk-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("#xk-url").value = btn.dataset.url;
        $("#xk-title").value = btn.dataset.title;
        $("#xk-fav").value = btn.dataset.fav;
        this.log(`Preset loaded: ${btn.querySelector("span")?.textContent}`);
      });
    });

    // Search
    $("#xk-search")?.addEventListener("input", (e) => {
      const q = e.target.value.toLowerCase().trim();
      win.querySelectorAll(".xk-card").forEach((card) => {
        const name = card.querySelector("span")?.textContent?.toLowerCase() || "";
        const url = (card.dataset.url || "").toLowerCase();
        card.style.display = !q || name.includes(q) || url.includes(q) ? "" : "none";
      });
      win.querySelectorAll(".xk-cat").forEach((cat) => {
        const grid = cat.nextElementSibling;
        const visible = grid && [...grid.querySelectorAll(".xk-card")].some((c) => c.style.display !== "none");
        cat.style.display = visible ? "" : "none";
        if (grid) grid.style.display = visible ? "" : "none";
      });
    });

    this.log("XK's Corner ready");
    this.log(`Loaded ${PRESET_CATEGORIES.reduce((n, c) => n + c.items.length, 0)} presets`);
  }

  onClose(winId) {
    this.untrackWindow?.(winId);
    this.win = null;
  }
}
