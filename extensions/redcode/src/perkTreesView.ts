// Perk Trees (docs/design/perk-trees.md, PT1): one editor tab with the game's six perk screens, drawn from the modder's
// own copy of the game. What it reads is kept in REDcode's cache for the game build, so only the first time takes long.

import * as path from "node:path";
import * as vscode from "vscode";
import type { BridgeClient } from "./bridgeClient";
import { buttonLinks } from "./buttons";
import { gameStamp, stampFolder } from "./exportCache";
import { locLanguage } from "./locView";
import { perkData, pictureFile, type PerkCall } from "./perkTrees";
import { fontFile, type PerkData } from "./perkTypes";

const ViewType = "redcode.perkTrees";

export class PerkTreesView {
  private panel: vscode.WebviewPanel | undefined;
  private reading: Promise<{ data: PerkData; dir: string }> | undefined;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly bridge: () => BridgeClient | undefined,
    /** REDcode's own cache folder. */
    private readonly cache: string,
    private readonly log: vscode.OutputChannel,
  ) {}

  register(): vscode.Disposable {
    return vscode.window.registerWebviewPanelSerializer(ViewType, {
      deserializeWebviewPanel: async (panel) => {
        // After a reload the tab can come back before REDbridge has started: give it half a minute.
        for (let i = 0; i < 60 && !this.bridge()?.running; i++) await new Promise((r) => setTimeout(r, 500));
        this.dress(panel);
      },
    });
  }

  show(): void {
    if (this.panel) return this.panel.reveal();
    this.dress(vscode.window.createWebviewPanel(ViewType, "Perk Trees", vscode.ViewColumn.Active, { retainContextWhenHidden: true }));
  }

  private dress(panel: vscode.WebviewPanel): void {
    this.panel?.dispose();
    this.panel = panel;
    const { webview } = panel;
    const media = vscode.Uri.joinPath(this.extensionUri, "media");
    // The extension's storage has a scheme of its own, which a webview's folders do not take: a file one does.
    webview.options = { enableScripts: true, localResourceRoots: [media, vscode.Uri.file(this.cache)] };
    panel.onDidDispose(() => {
      if (this.panel === panel) this.panel = undefined;
    });
    webview.onDidReceiveMessage((m: { type?: string; path?: string; text?: string }) => {
      if (m.type === "ready") void this.send(panel);
      else if (m.type === "record" && m.path) void vscode.commands.executeCommand("redcode.openTweakRecord", m.path);
      else if (m.type === "log" && m.text) this.log.appendLine(`Perk Trees: ${m.text}`);
    });
    const nonce = Array.from({ length: 24 }, () => "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"[Math.floor(Math.random() * 62)]).join("");
    const asset = (...p: string[]) => webview.asWebviewUri(vscode.Uri.joinPath(media, ...p));
    webview.html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; connect-src ${webview.cspSource}; font-src ${webview.cspSource}; img-src ${webview.cspSource} blob:;">
<link rel="stylesheet" href="${asset("cr2w", "editor.css")}">
<link rel="stylesheet" href="${asset("perks", "perks.css")}">
${buttonLinks(webview, nonce)}
<title>Perk Trees</title>
</head>
<body>
<header id="bar"></header>
<div id="perks"></div>
<script nonce="${nonce}" src="${asset("perks", "perks.js")}"></script>
</body>
</html>`;
  }

  private async send(panel: vscode.WebviewPanel): Promise<void> {
    const post = (m: unknown) => {
      if (this.panel === panel) void panel.webview.postMessage(m);
    };
    try {
      const { data, dir } = await (this.reading ??= this.read((text) => post({ type: "progress", text })).finally(() => (this.reading = undefined)));
      const uri = (file: string) => panel.webview.asWebviewUri(vscode.Uri.file(file)).toString();
      post({
        type: "data",
        data,
        textures: data.art.textures.map((t) => uri(pictureFile(dir, t))),
        fonts: Object.fromEntries(data.art.fonts.map((w) => [w, uri(path.join(dir, "fonts", fontFile(w)))])),
      });
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      this.log.appendLine(`Perk Trees: ${text}`);
      post({ type: "error", text });
    }
  }

  private async read(say: (text: string) => void): Promise<{ data: PerkData; dir: string }> {
    const bridge = this.bridge();
    if (!bridge?.running) throw new Error("REDbridge is not running. Run REDcode: Restart REDbridge, then open Perk Trees again.");
    const { gameDir } = await bridge.info();
    if (!gameDir) throw new Error("REDcode has no game folder. Run REDcode: Set Game Folder, then open Perk Trees again.");
    const dir = path.join(this.cache, stampFolder(gameStamp(gameDir)));
    const call: PerkCall = (method, params) => bridge.request(method, params);
    const data = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Perk Trees" }, (progress) => {
      let slow = false;
      // From the cache it is there at once, and nothing needs saying.
      return perkData(call, dir, locLanguage(), (text) => {
        if (!slow) say("Reading the game's perk screens. The first time takes about half a minute.");
        slow = true;
        progress.report({ message: `Reading ${text}` });
      });
    });
    return { data, dir };
  }
}
