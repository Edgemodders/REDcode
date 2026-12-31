// The Startup Editor's tab (docs/design/startup-editor.md, SU1 to SU2): what plays before the main menu, as a list, and the
// menu's own video, kept in the open project. src/startupProject.ts reads and writes the project's files; this is the tab and its questions.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { readAdFile } from "./adRead";
import type { EditorTabHost } from "./editorTab";
import { pictureFile } from "./inkArt";
import { PictureTab } from "./pictureTab";
import type { ProjectInfo } from "./project";
import { menuVideoSize, MenuWidget } from "./startupMenu";
import { addMenuVideo, addVideo, allVideos, applyStartup, backToGame, cleanMenu, cleanRows, foreign, listKey, mp4File, readSetup, startupFile, toConvert, videoFile, writeSetup, type StartupSetup } from "./startupProject";
import type { FromPage, ToPage } from "./startupTypes";

export class StartupView extends PictureTab<FromPage, ToPage> {
  constructor(host: EditorTabHost) {
    super(host, { viewType: "redcode.startup", name: "Startup Editor", folder: "startup", what: "the changed start and menu video", of: "the game's start", stays: "The list, your videos and your pictures stay, so Apply puts it back.", styleOf: "ads" }, "startup");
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
        return this.next(async (project) => {
          const { menu: _, ...setup } = readSetup(project.dir), rows = cleanRows(m.rows), menu = cleanMenu(m.menu, rows);
          writeSetup(project.dir, { ...setup, rows, ...(menu ? { menu } : {}) });
        });
      case "choosePicture":
        return this.next((project) => this.choose(project, "Pictures for the card"));
      case "wantPicture":
        return this.next(async (project) => void (await this.picture(project, m.file)));
      case "wantFonts":
        return void this.fonts(m.family);
      case "addVideo":
        return this.next((project) => this.addVideo(project));
      case "chooseMenu":
        return this.next((project) => this.addVideo(project, true));
      case "wantMenu":
        return void this.menu();
      case "dropped":
        return this.next((project) => this.dropped(m.name, m.bytes, (file) => this.add(project, file, m.menu)));
      case "wantVideo":
        return this.next(async (project) => {
          const mine = allVideos(readSetup(project.dir)).some((r) => r.kind === "video" && r.mp4 && r.id === m.id), file = mp4File(project.dir, m.id);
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
      this.post({ type: "setup", project: project.name, rows: setup.rows, ...(setup.menu ? { menu: setup.menu } : {}), applied: setup.applied === listKey(setup.rows, setup.menu), made: setup.made.length > 0, rad: this.rad() !== undefined });
    } catch (e) {
      this.post({ type: "error", text: e instanceof SyntaxError ? `${startupFile(project.dir)} cannot be read: ${e.message}` : e instanceof Error ? e.message : String(e) });
    }
  }

  private async addVideo(project: ProjectInfo, menu?: true): Promise<void> {
    const picked = await vscode.window.showOpenDialog({ title: menu ? "A video for the main menu" : "Add a video to the start", openLabel: menu ? "Choose" : "Add", filters: { Videos: ["mp4", "m4v", "bk2"] } });
    if (picked?.[0]) await this.add(project, picked[0].fsPath, menu);
  }
  private async add(project: ProjectInfo, file: string, menu?: true): Promise<void> {
    const setup = readSetup(project.dir), copy = <T>(job: () => Promise<T>) => this.progress("copying the video into the project", job);
    if (menu) this.post({ type: "menuVideo", menu: await copy(() => addMenuVideo(project.dir, setup, file)) });
    else this.post({ type: "added", row: await copy(() => addVideo(project.dir, setup, file)) });
  }
  /** The game's main menu for the preview. The first time takes some ten seconds. */
  private async menu(): Promise<void> {
    try {
      const { call, dir } = await this.at(), data = await readAdFile(call, dir, MenuWidget);
      this.post({ type: "menu", data, textures: data.textures.map((t) => this.url(pictureFile(dir, t))), fonts: data.fonts.map((f) => ({ key: f.key, url: this.url(path.join(dir, "fonts", f.file)) })) });
    } catch (e) {
      this.log(`the game's main menu: ${e instanceof Error ? e.message : String(e)}`);
      this.post({ type: "menu", textures: [], fonts: [] });
    }
  }
  /** Makes the Bink videos that Apply needs from the modder's MP4s. False: it cannot, or was cancelled. */
  private convert(project: ProjectInfo, setup: StartupSetup): Promise<boolean> {
    return this.makeVideos(toConvert(project.dir, allVideos(setup)).map((v) => ({ name: v.name, from: mp4File(project.dir, v.id), to: videoFile(project.dir, v.id), ...(v.id === setup.menu?.id ? { silent: true, ...menuVideoSize(setup.menu) } : {}) })));
  }

  private async apply(project: ProjectInfo): Promise<void> {
    if (this.busy) return;
    const setup = readSetup(project.dir), tools = await this.tools();
    if (!(await this.mayWrite(foreign(project.dir, project.modName, setup)))) return;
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
    const changed = foreign(project.dir, project.modName, setup);
    if (!(await this.mayTakeOut(setup.made, changed))) return;
    writeSetup(project.dir, await backToGame(project.dir, setup));
    this.toldStaying(changed);
    this.send();
  }
}
