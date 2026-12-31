// The Startup Editor's tab (docs/design/startup-editor.md, SU1 and SU1b): what plays before the main menu, as a list, kept in the
// open project. src/startupProject.ts reads and writes the project's files; this is the tab and its questions.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import type { EditorTabHost } from "./editorTab";
import { PictureTab } from "./pictureTab";
import type { ProjectInfo } from "./project";
import { findRad, RadPage, toBink } from "./rad";
import { addVideo, applyStartup, backToGame, cleanRows, foreign, listKey, mp4File, readSetup, startupFile, toConvert, videoFile, writeSetup, type StartupSetup } from "./startupProject";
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
      case "dropped":
        return this.next((project) => this.dropped(project, m.name, m.bytes));
      case "wantVideo":
        return this.next(async (project) => {
          const mine = readSetup(project.dir).rows.some((r) => r.kind === "video" && r.mp4 && r.id === m.id), file = mp4File(project.dir, m.id);
          this.post({ type: "ownVideo", id: m.id, ...(mine && fs.existsSync(file) ? { url: this.url(file) } : {}) });
        });
      case "getRad":
        return this.getRad();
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
      this.post({ type: "setup", project: project.name, rows: setup.rows, applied: setup.applied === listKey(setup.rows), made: setup.made.length > 0, rad: this.rad() !== undefined });
    } catch (e) {
      this.post({ type: "error", text: e instanceof SyntaxError ? `${startupFile(project.dir)} cannot be read: ${e.message}` : e instanceof Error ? e.message : String(e) });
    }
  }

  /** The page plays an MP4 of the project from where it lies. */
  protected override folders(): string[] {
    const project = this.host.project();
    return project ? [path.join(project.dir, "source", "raw", "startup")] : [];
  }

  private async addVideo(project: ProjectInfo): Promise<void> {
    const picked = await vscode.window.showOpenDialog({ title: "Add a video to the start", openLabel: "Add", filters: { Videos: ["mp4", "m4v", "bk2"] } });
    if (picked?.[0]) await this.add(project, picked[0].fsPath);
  }
  private async add(project: ProjectInfo, file: string): Promise<void> {
    this.post({ type: "added", row: await this.progress("copying the video into the project", () => addVideo(project.dir, readSetup(project.dir).rows, file)) });
  }
  /** A file let go over the page comes as its bytes. */
  private async dropped(project: ProjectInfo, name: string, bytes: ArrayBuffer): Promise<void> {
    await fs.promises.mkdir(this.host.cache, { recursive: true });
    const dir = await fs.promises.mkdtemp(path.join(this.host.cache, "dropped-")), file = path.join(dir, path.basename(name).replace(/[<>:"/\\|?*]/g, "_") || "video");
    try {
      await fs.promises.writeFile(file, Buffer.from(bytes));
      await this.add(project, file);
    } finally {
      await fs.promises.rm(file, { force: true });
      await fs.promises.rmdir(dir);
    }
  }

  /** radvideo64.exe. One that is found is written into the setting, so the setting shows what is used. */
  private rad(): string | undefined {
    const config = vscode.workspace.getConfiguration("redcode"), set = config.get<string>("radVideoToolsPath", "") || undefined, found = findRad(set);
    if (found && !set) void config.update("radVideoToolsPath", found, vscode.ConfigurationTarget.Global);
    return found;
  }
  private getRad(): void {
    void vscode.env.openExternal(vscode.Uri.parse(RadPage));
    // They may be there when the modder comes back.
    const back = vscode.window.onDidChangeWindowState((s) => {
      if (!s.focused) return;
      if (this.rad() || !this.panel) back.dispose();
      this.send();
    });
  }

  /** Makes the Bink videos that Apply needs from the modder's MP4s. False: it cannot, or was cancelled. */
  private async convert(project: ProjectInfo, setup: StartupSetup): Promise<boolean> {
    const list = toConvert(project.dir, setup.rows);
    if (!list.length) return true;
    const exe = this.rad();
    if (!exe) {
      const pick = await vscode.window.showWarningMessage(`${this.name}: the game plays Bink videos, and RAD Video Tools, which make one from your MP4, are not on this PC. They are free for a mod.`, "Get RAD Video Tools", "Open Setting");
      if (pick === "Get RAD Video Tools") this.getRad();
      else if (pick) await vscode.commands.executeCommand("workbench.action.openSettings", "redcode.radVideoToolsPath");
      return false;
    }
    return this.progress(
      "making the game's video",
      async (say, stop) => {
        try {
          for (const [i, v] of list.entries()) {
            const what = `${v.name}${list.length > 1 ? ` (${i + 1} of ${list.length})` : ""}`;
            say(what);
            await toBink({ exe, from: mp4File(project.dir, v.id), to: videoFile(project.dir, v.id), watch: path.join(this.host.extensionUri.fsPath, "media", "startup", "radwatch.ps1"), progress: (n) => say(`${what}, ${n}%`), stop });
            this.log(`made ${videoFile(project.dir, v.id)}`);
          }
          return true;
        } catch (e) {
          if (stop.aborted) return false;
          throw e;
        }
      },
      true,
    );
  }

  private async apply(project: ProjectInfo): Promise<void> {
    if (this.busy) return;
    const setup = readSetup(project.dir), tools = await this.tools();
    if (!(await this.mayWrite(foreign(project.dir, setup)))) return;
    this.busy = true;
    this.post({ type: "busy", on: true });
    try {
      if (!(await this.convert(project, setup))) return;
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
