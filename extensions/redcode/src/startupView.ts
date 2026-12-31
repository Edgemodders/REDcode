// The Startup Editor's tab (docs/design/startup-editor.md, SU1 and SU1b): what plays before the main menu, as a list, kept in the
// open project. src/startupProject.ts reads and writes the project's files; this is the tab and its questions.

import * as vscode from "vscode";
import type { EditorTabHost } from "./editorTab";
import { PictureTab } from "./pictureTab";
import type { ProjectInfo } from "./project";
import { addVideo, applyStartup, backToGame, cleanRows, foreign, listKey, readSetup, startupFile, writeSetup } from "./startupProject";
import type { FromPage, ToPage } from "./startupTypes";

export class StartupView extends PictureTab<FromPage, ToPage> {
  constructor(host: EditorTabHost) {
    super(host, { viewType: "redcode.startup", name: "Startup Editor", folder: "startup", what: "the changed start", of: "the game's start", stays: "The list, your videos and your pictures stay, so Apply puts it back.", styleOf: "ads" }, "startup");
  }

  protected take(m: FromPage): void {
    switch (m.type) {
      case "ready":
        return this.send();
      case "log":
        return this.log(m.text);
      case "newProject":
        return void vscode.commands.executeCommand("redcode.newProject");
      case "rows":
        return this.next(async (project) => writeSetup(project.dir, { ...readSetup(project.dir), rows: cleanRows(m.rows) }));
      case "choosePicture":
        return this.next((project) => this.choose(project, "Pictures for the card"));
      case "wantPicture":
        return this.next(async (project) => void (await this.picture(project, m.file)));
      case "wantFonts":
        return void this.fonts(m.family);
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

  private async addVideo(project: ProjectInfo): Promise<void> {
    const picked = await vscode.window.showOpenDialog({ title: "Add a video to the start", openLabel: "Add", filters: { "Bink video": ["bk2"] } });
    if (!picked?.[0]) return;
    this.post({ type: "added", row: await this.progress("copying the video into the project", () => addVideo(project.dir, readSetup(project.dir).rows, picked[0]!.fsPath)) });
  }

  private async apply(project: ProjectInfo): Promise<void> {
    if (this.busy) return;
    const setup = readSetup(project.dir), tools = await this.tools();
    if (!(await this.mayWrite(foreign(project.dir, setup)))) return;
    this.busy = true;
    this.post({ type: "busy", on: true });
    try {
      const done = await this.progress("writing the start into the project", () => applyStartup({ ...tools, bridge: this.running() }, project.dir, project.modName, setup));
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
