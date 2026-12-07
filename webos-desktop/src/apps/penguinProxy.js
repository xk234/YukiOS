import { BaseApp, os } from "../framework.js";

export class PenguinProxyApp extends BaseApp {
  singletonWindowIds = ["penguin-proxy"];
  constructor(services) { super(services); }
  open() {
    const win = os.window.create("penguin-proxy","PenguinProxy Full App","1180px","760px",{
      icon:"papirus:apps/internet-web-browser",appId:"penguinProxyApp",position:"center"
    });
    win.innerHTML = `<div style="width:100%;height:100%;min-height:0;display:flex;background:#090d15">
      <iframe title="PenguinProxy Full App" src="https://penguin-yuki-xk.pages.dev/" style="display:block;width:100%;height:100%;min-height:0;flex:1;border:0;background:#090d15"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals allow-top-navigation-by-user-activation"
      referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
    this.win=win; return win;
  }
}
