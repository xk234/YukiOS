import { BaseApp, os } from "../framework.js";
import { createPopupWindow } from "../core/ScramjetPopupManager.js";

const VFS_BETA_ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 128 128'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop stop-color='%2300c6ff'/%3E%3Cstop offset='1' stop-color='%237b4dff'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='128' height='128' rx='28' fill='url(%23g)'/%3E%3Cpath d='M64 20 103 42v44L64 108 25 86V42z' fill='none' stroke='white' stroke-width='8' stroke-linejoin='round'/%3E%3Cpath d='M25 42 64 65l39-23M64 65v43' fill='none' stroke='white' stroke-width='8' stroke-linejoin='round'/%3E%3C/svg%3E";

const VFS_APPS = {
  beta: {
    id: "n3xnVfsBetaApp",
    title: "n3xn VFS Beta",
    url: "https://beta.xkvf.pages.dev/",
    windowId: "n3xn-vfs-beta",
    description: "Beta workspace with its own built-in Dexx proxy and PWA installation support.",
  },
  stable: {
    id: "n3xnVfsApp",
    title: "n3xn VFS v3",
    url: "https://xkvf.pages.dev/",
    windowId: "n3xn-vfs",
    description: "Complete stable n3xn VFS workspace.",
  },
};

class N3xnVfsBaseApp extends BaseApp {
  constructor(services, config) {
    super(services);
    this.config = config;
    this.singletonWindowIds = [config.windowId];
  }

  open() {
    const { id, title, url, windowId, description } = this.config;
    const win = os.window.create(windowId, title, "1180px", "760px", {
      icon: id === "n3xnVfsBetaApp" ? VFS_BETA_ICON : "papirus:apps/internet-web-browser",
      appId: id,
      position: "center",
    });
    const safeUrl = url.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
    win.innerHTML = `
      <div style="width:100%;height:100%;min-height:0;display:flex;flex-direction:column;background:#080b13;color:#e8edf8">
        <div style="height:42px;flex:0 0 auto;display:flex;align-items:center;gap:10px;padding:0 12px;border-bottom:1px solid rgba(255,255,255,.12);font:12px system-ui,sans-serif">
          <strong style="flex:1">${title}</strong>
          <span style="opacity:.65">${description}</span>
          <button type="button" data-open-standalone style="color:inherit;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.2);border-radius:7px;padding:6px 10px;cursor:pointer">Open in popup window</button>
        </div>
        <iframe title="${title}" src="${safeUrl}" style="display:block;width:100%;height:100%;min-height:0;flex:1;border:0;background:#080b13"
          allow="autoplay; clipboard-read; clipboard-write; fullscreen; gamepad"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals allow-pointer-lock allow-top-navigation-by-user-activation"
          referrerpolicy="strict-origin-when-cross-origin"></iframe>
      </div>`;
    win.querySelector("[data-open-standalone]")?.addEventListener("click", () => {
      const popupId = createPopupWindow({
        parentAppId: id,
        parentName: title,
        parentIcon: id === "n3xnVfsBetaApp" ? VFS_BETA_ICON : "fas fa-globe",
        url,
        pageTitle: title,
        features: "width=1180,height=760",
      });
      if (!popupId) {
        os.notify?.send?.("Could not open popup window", "Please wait a moment and try again.");
      }
    });
    this.win = win;
    return win;
  }
}

export class N3xnVfsBetaApp extends N3xnVfsBaseApp {
  constructor(services) {
    super(services, VFS_APPS.beta);
  }
}

export class N3xnVfsApp extends N3xnVfsBaseApp {
  constructor(services) {
    super(services, VFS_APPS.stable);
  }
}
