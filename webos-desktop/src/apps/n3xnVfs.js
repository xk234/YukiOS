import { BaseApp, os } from "../framework.js";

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
      icon: "papirus:devices/folder",
      appId: id,
      position: "center",
    });
    const safeUrl = url.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
    win.innerHTML = `
      <div style="width:100%;height:100%;min-height:0;display:flex;flex-direction:column;background:#080b13;color:#e8edf8">
        <div style="height:42px;flex:0 0 auto;display:flex;align-items:center;gap:10px;padding:0 12px;border-bottom:1px solid rgba(255,255,255,.12);font:12px system-ui,sans-serif">
          <strong style="flex:1">${title}</strong>
          <span style="opacity:.65">${description}</span>
          <button type="button" data-open-standalone style="color:inherit;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.2);border-radius:7px;padding:6px 10px;cursor:pointer">Open standalone / Install PWA</button>
        </div>
        <iframe title="${title}" src="${safeUrl}" style="display:block;width:100%;height:100%;min-height:0;flex:1;border:0;background:#080b13"
          allow="autoplay; clipboard-read; clipboard-write; fullscreen; gamepad"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals allow-pointer-lock allow-top-navigation-by-user-activation"
          referrerpolicy="strict-origin-when-cross-origin"></iframe>
      </div>`;
    win.querySelector("[data-open-standalone]")?.addEventListener("click", () => {
      window.open(url, "_blank", "noopener,noreferrer");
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
