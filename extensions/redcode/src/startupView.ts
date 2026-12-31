// The Startup Editor's tab (docs/design/startup-editor.md, SU1): what plays before the main menu, as a list, kept in the
// open project. src/startupProject.ts reads and writes the project's files; this is the tab and its questions.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { EditorTab, type EditorTabHost } from "./editorTab";
import { gameStamp, stampFolder } from "./exportCache";
import { GameFont, readFonts } from "./inkArt";
import { fontFile } from "./inkTypes";
import type { ProjectInfo } from "./project";
import { addVideo, applyStartup, backToGame, cleanRows, foreign, listKey, readSetup, startupFile, writeSetup } from "./startupProject";
import type { FromPage, ToPage } from "./startupTypes";

export class StartupView extends EditorTab<FromPage, ToPage> {
  constructor(host: EditorTabHost) {
    super(host, { viewType: "redcode.startup", name: "Startup Editor", folder: "startup", what: "the changed start", of: "the game's start", stays: "The list and your videos stay, so Apply puts it back." });
  }

  protected take(m: FromPage): void {
    switch (m.type) {
      case "ready":
        this.send();
        void this.font();
        return;
      case "log":
        return this.log(m.text);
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

  protected send(): void {
    if (!this.panel) return;
    const project = this.host.project();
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
      const bridge = this.host.bridge();
      if (!bridge?.running) return;
      const { gameDir } = await bridge.info();
      if (!gameDir) return;
      const dir = path.join(this.host.cache, stampFolder(gameStamp(gameDir))), file = path.join(dir, "fonts", fontFile("Medium"));
      if (!fs.existsSync(file)) await readFonts((method, params) => bridge.request(method, params), GameFont, dir);
      if (fs.existsSync(file) && this.panel) this.post({ type: "font", url: this.panel.webview.asWebviewUri(vscode.Uri.file(file)).toString() });
    } catch (e) {
      this.log(`the game's font: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private async addVideo(project: ProjectInfo): Promise<void> {
    const picked = await vscode.window.showOpenDialog({ title: "Add a video to the start", openLabel: "Add", filters: { "Bink video": ["bk2"] } });
    if (!picked?.[0]) return;
    this.post({ type: "added", row: await this.progress("copying the video into the project", () => addVideo(project.dir, readSetup(project.dir).rows, picked[0]!.fsPath)) });
  }

  private async apply(project: ProjectInfo): Promise<void> {
    if (this.busy) return;
    const setup = readSetup(project.dir), bridge = this.running();
    if (!(await this.mayWrite(foreign(project.dir, setup)))) return;
    this.busy = true;
    this.post({ type: "busy", on: true });
    try {
      const done = await this.progress("writing the start into the project", () => applyStartup(bridge, project.dir, project.modName, setup));
      writeSetup(project.dir, done);
      this.log(done.made.length ? `wrote ${done.made.map((m) => m.path).join(", ")}` : "the start is the game's own");
    } finally {
      this.busy = false;
      this.post({ type: "busy", on: false });
      this.send();
    }
  }

  private async back(project: ProjectInfo): Promise<void> {
    const setup = readSetup(project.dir);
    if (!setup.made.length) return this.send();
    const changed = foreign(project.dir, setup);
    if (!(await this.mayTakeOut(setup.made, changed))) return;
    writeSetup(project.dir, await backToGame(project.dir, setup));
    this.toldStaying(changed);
    this.send();
  }
}
