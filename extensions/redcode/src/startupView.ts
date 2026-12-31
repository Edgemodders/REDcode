// The Startup Editor's tab (docs/design/startup-editor.md, SU1): what plays before the main menu, as a list, kept in the
// open project. src/startupProject.ts reads and writes the project's files; this is the tab and its questions.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import type { BridgeClient } from "./bridgeClient";
import { buttonLinks } from "./buttons";
import { gameStamp, stampFolder } from "./exportCache";
import { readFonts } from "./perkTrees";
import { fontFile } from "./perkTypes";
import type { ProjectInfo } from "./project";
import { addVideo, applyStartup, backToGame, cleanRows, foreign, listKey, readSetup, startupFile, writeSetup, type StartupSetup } from "./startupProject";
import type { FromPage, ToPage } from "./startupTypes";

const ViewType = "redcode.startup";

export class StartupView {
  private panel: vscode.WebviewPanel | undefined;
  private busy = false;
  /** One thing at a time: each reads the project's list and writes it. */
  private work: Promise<void> = Promise.resolve();

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly bridge: () => BridgeClient | undefined,
    private readonly project: () => ProjectInfo | undefined,
    private readonly projectChanged: vscode.Event<ProjectInfo | undefined>,
    /** REDcode's own cache folder. */
    private readonly cache: string,
    private readonly log: vscode.OutputChannel,
  ) {}

  register(): vscode.Disposable {
    return vscode.Disposable.from(
      this.projectChanged(() => this.send()),
      vscode.window.registerWebviewPanelSerializer(ViewType, { deserializeWebviewPanel: async (panel) => this.dress(panel) }),
    );
  }

  show(): void {
    if (this.panel) return this.panel.reveal();
    this.dress(vscode.window.createWebviewPanel(ViewType, "Startup Editor", vscode.ViewColumn.Active, { retainContextWhenHidden: true }));
  }

  private dress(panel: vscode.WebviewPanel): void {
    this.panel?.dispose();
    this.panel = panel;
    const { webview } = panel;
    const media = vscode.Uri.joinPath(this.extensionUri, "media");
    webview.options = { enableScripts: true, localResourceRoots: [media, vscode.Uri.file(this.cache)] };
    panel.onDidDispose(() => {
      if (this.panel === panel) this.panel = undefined;
    });
    webview.onDidReceiveMessage((m: FromPage) => this.take(m));
    const nonce = Array.from({ length: 24 }, () => "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"[Math.floor(Math.random() * 62)]).join("");
    const asset = (...p: string[]) => webview.asWebviewUri(vscode.Uri.joinPath(media, ...p));
    webview.html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; font-src ${webview.cspSource};">
<link rel="stylesheet" href="${asset("cr2w", "editor.css")}">
<link rel="stylesheet" href="${asset("startup", "startup.css")}">
${buttonLinks(webview, nonce)}
<title>Startup Editor</title>
</head>
<body>
<header id="bar"></header>
<div id="startup"></div>
<script nonce="${nonce}" src="${asset("startup", "startup.js")}"></script>
</body>
</html>`;
  }

  private post(m: ToPage): void {
    void this.panel?.webview.postMessage(m);
  }

  private take(m: FromPage): void {
    switch (m.type) {
      case "ready":
        this.send();
        void this.font();
        return;
      case "log":
        return this.log.appendLine(`Startup Editor: ${m.text}`);
      case "newProject":
        return void vscode.commands.executeCommand("redcode.newProject");
      case "rows":
        return this.next(async (project) => writeSetup(project.dir, { ...readSetup(project.dir), rows: cleanRows(m.rows) }));
      case "addVideo":
        return this.next((project) => this.addVideo(project));
      case "apply":
        return this.next((project) => this.apply(project));
      case "back":
        return this.next((project) => this.back(project));
    }
  }

  private next(job: (project: ProjectInfo) => Promise<void>): void {
    this.work = this.work.then(async () => {
      const project = this.project();
      if (!project) return this.send();
      try {
        await job(project);
      } catch (e) {
        const text = e instanceof Error ? e.message : String(e);
        this.log.appendLine(`Startup Editor: ${text}`);
        void vscode.window.showErrorMessage(`Startup Editor: ${text}`);
      }
    });
  }

  private send(): void {
    if (!this.panel) return;
    const project = this.project();
    if (!project) return this.post({ type: "none" });
    try {
      const setup = readSetup(project.dir);
      this.post({ type: "setup", project: project.name, rows: setup.rows, applied: setup.applied === listKey(setup.rows), made: setup.made.length > 0 });
    } catch (e) {
      this.post({ type: "error", text: e instanceof SyntaxError ? `${startupFile(project.dir)} cannot be read: ${e.message}` : e instanceof Error ? e.message : String(e) });
    }
  }

  /** The game's main font for the picture of a notice. Without it the page uses one of its own. */
  private async font(): Promise<void> {
    try {
      const bridge = this.bridge();
      if (!bridge?.running) return;
      const { gameDir } = await bridge.info();
      if (!gameDir) return;
      const dir = path.join(this.cache, stampFolder(gameStamp(gameDir))), file = path.join(dir, "fonts", fontFile("Medium"));
      if (!fs.existsSync(file)) await readFonts((method, params) => bridge.request(method, params), dir);
      if (fs.existsSync(file) && this.panel) this.post({ type: "font", url: this.panel.webview.asWebviewUri(vscode.Uri.file(file)).toString() });
    } catch (e) {
      this.log.appendLine(`Startup Editor: the game's font: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private async addVideo(project: ProjectInfo): Promise<void> {
    const picked = await vscode.window.showOpenDialog({ title: "Add a video to the start", openLabel: "Add", filters: { "Bink video": ["bk2"] } });
    if (!picked?.[0]) return;
    const row = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Startup Editor: copying the video into the project" }, () => addVideo(project.dir, readSetup(project.dir).rows, picked[0]!.fsPath));
    this.post({ type: "added", row });
  }

  private running(): BridgeClient {
    const bridge = this.bridge();
    if (!bridge?.running) throw new Error("REDbridge is not running. Run REDcode: Restart REDbridge, then press Apply again.");
    return bridge;
  }

  private async apply(project: ProjectInfo): Promise<void> {
    if (this.busy) return;
    const setup = readSetup(project.dir), bridge = this.running();
    if (!(await this.mayWrite(project, setup))) return;
    this.busy = true;
    this.post({ type: "busy", on: true });
    try {
      const done = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Startup Editor: writing the start into the project" }, () => applyStartup(bridge, project.dir, project.modName, setup));
      writeSetup(project.dir, done);
      this.log.appendLine(`Startup Editor: ${done.made.length ? `wrote ${done.made.map((m) => m.path).join(", ")}` : "the start is the game's own"}`);
    } finally {
      this.busy = false;
      this.post({ type: "busy", on: false });
      this.send();
    }
  }

  private async mayWrite(project: ProjectInfo, setup: StartupSetup): Promise<boolean> {
    const files = foreign(project.dir, setup);
    if (!files.length) return true;
    const pick = await vscode.window.showWarningMessage(`The project already has its own version of ${files.length === 1 ? "a file" : `${files.length} files`} of the game's start. Replace ${files.length === 1 ? "it" : "them"}?`, { modal: true, detail: files.join("\n") }, "Replace");
    return pick === "Replace";
  }

  private async back(project: ProjectInfo): Promise<void> {
    const setup = readSetup(project.dir);
    if (!setup.made.length) return this.send();
    const changed = foreign(project.dir, setup), out = setup.made.map((m) => m.path).filter((p) => !changed.includes(p));
    const stays = changed.length ? `\n\nChanged since Apply, so ${changed.length === 1 ? "it stays" : "they stay"}:\n${changed.join("\n")}` : "";
    const pick = await vscode.window.showWarningMessage("Take the changed start out of the project?", { modal: true, detail: `The list and your videos stay, so Apply puts it back.${out.length ? `\n\nTaken out:\n${out.join("\n")}` : ""}${stays}` }, "Take Out");
    if (pick !== "Take Out") return;
    writeSetup(project.dir, await backToGame(project.dir, setup));
    if (changed.length) void vscode.window.showInformationMessage(`Startup Editor: ${changed.length === 1 ? "one file was changed since Apply and stays" : `${changed.length} files were changed since Apply and stay`} in the project: ${changed.join(", ")}`);
    this.send();
  }
}
