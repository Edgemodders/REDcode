// The Startup Editor's tab (docs/design/startup-editor.md, SU1 to SU4): what plays before the main menu, as a list, and the
// menu's own video, panel, logo and music, kept in the open project. src/startupProject.ts reads and writes the project's files; this is the tab and its questions.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { readAdFile } from "./adRead";
import type { EditorTabHost } from "./editorTab";
import { pictureFile } from "./inkArt";
import { standsNow } from "./madeFiles";
import { PictureTab } from "./pictureTab";
import type { ProjectInfo } from "./project";
import { menuParts, menuVideoSize, MenuWidget } from "./startupMenu";
import { addMenuVideo, addSong, addVideo, allVideos, applyStartup, backToGame, cleanParts, cleanRows, foreign, listKey, mp4File, readSetup, songFile, startupFile, toConvert, videoFile, writeSetup, type StartupSetup } from "./startupProject";
import type { FromPage, MenuPartName, ToPage } from "./startupTypes";
import { PictureTypes } from "./themeProject";
import { toWav } from "./toWav";

export class StartupView extends PictureTab<FromPage, ToPage> {
  constructor(host: EditorTabHost) {
    super(host, { viewType: "redcode.startup", name: "Startup Editor", folder: "startup", what: "the changed start and main menu", of: "the game's start", stays: "The list, your videos, music and pictures stay, so Apply puts it back.", styleOf: "ads" }, "startup");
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
          const { made, applied, game } = readSetup(project.dir), rows = cleanRows(m.rows);
          writeSetup(project.dir, { version: 1, rows, ...cleanParts(m.mine, rows), made, ...(applied ? { applied } : {}), ...(game ? { game } : {}) });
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
      case "chooseSong":
        return this.next((project) => this.chooseSong(project));
      case "choosePart":
        return this.next((project) => this.choosePart(project, m.part));
      case "songOfVideo":
        return this.next(async (project) => {
          const { menu } = readSetup(project.dir), file = menu?.mp4 && mp4File(project.dir, menu.id);
          if (file) await this.takeSong(project, file, menu.name);
        });
      case "wantSong":
        return this.next(async (project) => {
          const file = songFile(project.dir, m.id), mine = readSetup(project.dir).song?.id === m.id && fs.existsSync(file);
          this.post({ type: "songFile", id: m.id, ...(mine ? { url: this.url(file) } : {}) });
        });
      case "wantMenu":
        return void this.menu();
      case "dropped":
        return this.next((project) => this.dropped(m.name, m.bytes, (file) => (m.to === "card" ? this.addOne(project, file) : m.to === "song" ? this.takeSong(project, file) : m.to === "panel" || m.to === "logo" ? this.takePart(project, m.to, file) : this.add(project, file, m.to === "menu" || undefined))));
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
      this.post({ type: "setup", project: project.name, rows: setup.rows, mine: menuParts(setup), ...standsNow(project.dir, setup.applied === listKey(setup), setup, this.build()), made: setup.made.length > 0, rad: this.rad() !== undefined });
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
  private async choosePart(project: ProjectInfo, part: MenuPartName): Promise<void> {
    const picked = await vscode.window.showOpenDialog({ title: `A picture for the main menu's ${part}`, openLabel: "Choose", filters: { Pictures: PictureTypes } });
    if (picked?.[0]) await this.takePart(project, part, picked[0].fsPath);
  }
  private async takePart(project: ProjectInfo, part: MenuPartName, file: string): Promise<void> {
    this.post({ type: "partPicture", part, ...(await this.bring(project, file)) });
  }
  private async chooseSong(project: ProjectInfo): Promise<void> {
    const picked = await vscode.window.showOpenDialog({ title: "Music for the main menu", openLabel: "Choose", filters: { "Music and videos": ["mp3", "wav", "m4a", "aac", "flac", "wma", "mp4", "m4v"] } });
    if (picked?.[0]) await this.takeSong(project, picked[0].fsPath);
  }
  private async takeSong(project: ProjectInfo, file: string, name?: string): Promise<void> {
    const script = path.join(this.host.extensionUri.fsPath, "media", "startup", "towav.ps1");
    const song = await this.progress("reading the music", () => addSong(project.dir, readSetup(project.dir), file, (from, to) => toWav(script, from, to)));
    this.post({ type: "menuSong", song: name ? { ...song, name } : song });
  }
  /** A sound of one's own is a REDmod's: without the setting, Pack leaves it out. */
  private async asRedmod(): Promise<void> {
    const config = vscode.workspace.getConfiguration("redcode");
    if (config.get<boolean>("pack.redmod", false)) return;
    const pick = await vscode.window.showInformationMessage(`${this.name}: your menu music plays only when this mod is packed as a REDmod. Pack it as one from now on? Players then need the game's REDmod, which is free, and start the game with its mods on.`, "Pack as REDmod");
    if (pick) await config.update("pack.redmod", true, vscode.workspace.workspaceFolders?.length ? vscode.ConfigurationTarget.Workspace : vscode.ConfigurationTarget.Global);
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
      const game = this.build();
      writeSetup(project.dir, { ...done, ...(game ? { game } : {}) });
      this.log(done.made.length ? `wrote ${done.made.map((m) => m.path).join(", ")}` : "the start is the game's own");
      // Not waited for, so that the next press is heard.
      if (done.song) void this.asRedmod();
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
    writeSetup(project.dir, await backToGame(project.dir, project.modName, setup));
    this.toldStaying(changed);
    this.send();
  }
}
