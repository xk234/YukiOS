import { BaseApp, os } from "../framework.js";

const GUST_HTML_URL = "https://cdn.jsdelivr.net/gh/nautilus-os/GUST@main/index.html";

export class GustApp extends BaseApp {
  singletonWindowIds = ["gust-browser"];
  constructor(services) { super(services); }
  open() {
    const win = os.window.create("gust-browser","GUST Browser","1180px","760px",{
      icon:"papirus:apps/internet-web-browser",appId:"gustApp",position:"center"
    });
    win.innerHTML = `<div style="width:100%;height:100%;min-height:0;display:flex;flex-direction:column;background:#10131b;color:#fff">
      <div style="height:42px;flex:0 0 auto;display:flex;align-items:center;gap:10px;padding:0 12px;border-bottom:1px solid rgba(255,255,255,.12);font:12px system-ui,sans-serif">
        <strong style="flex:1">GUST Browser</strong>
        <button id="gust-open-browser-tab" type="button" style="color:inherit;background:transparent;border:1px solid rgba(255,255,255,.2);border-radius:7px;padding:6px 10px;cursor:pointer">Open in YukiOS Browser</button>
        <button id="gust-download-html" type="button" style="color:inherit;background:transparent;border:1px solid rgba(255,255,255,.2);border-radius:7px;padding:6px 10px;cursor:pointer">Download GUST HTML</button>
        <a href="https://github.com/nautilus-os/GUST" target="_blank" rel="noopener noreferrer" style="color:#9db8ff;text-decoration:none">Source &amp; license</a>
      </div>
      <iframe title="GUST standalone browser" src="${GUST_HTML_URL}" style="display:block;width:100%;height:100%;min-height:0;flex:1;border:0;background:#10131b"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals allow-top-navigation-by-user-activation"
      referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
    win.querySelector("#gust-open-browser-tab")?.addEventListener("click", () => {
      os.app.launch("browserApp", {
        openUrl: GUST_HTML_URL,
        backend: "gust",
      });
    });
    const download = win.querySelector("#gust-download-html");
    download?.addEventListener("click", async () => {
      try {
        const response = await fetch(GUST_HTML_URL, { cache: "no-store" });
        if (!response.ok) throw new Error("GUST download failed: HTTP " + response.status);
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = objectUrl;
        anchor.download = "GUST.html";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      } catch (error) {
        os.notify.send("GUST Browser", "Could not download the file from jsDelivr. Open the GUST source page to download it manually.", { type: "warning", duration: 5000 });
        window.open("https://github.com/nautilus-os/GUST/blob/main/index.html", "_blank", "noopener");
      }
    });
    this.win=win; return win;
  }
}
