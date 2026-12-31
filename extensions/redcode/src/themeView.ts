// The Theme Editor's tab (docs/design/theme-editor.md, TH1): the background of the game's pause screens, kept in the open
// project. src/themeProject.ts reads and writes the project's files; this is the tab and its questions.

import * as path from "node:path";
import * as vscode from "vscode";
import { cleanBackdrop } from "./backdrop";
import { EditorTab, type EditorTabHost } from "./editorTab";
import { gameStamp, stampFolder } from "./exportCache";
import type { ProjectInfo } from "./project";
import { paintAside } from "./themePaint";
import { addPicture, applyTheme, foreignTheme, gamePng, MenuPictures, picturePng, PictureTypes, readTheme, smallPng, takeOutTheme, themeFile, themeKey, writeTheme, type ThemeTools } from "./themeProject";
import type { FromPage, ToPage } from "./themeTypes";

export class ThemeView extends EditorTab<FromPage, ToPage> {
  constructor(host: EditorTabHost) {
    super(host, { viewType: "redcode.theme", name: "Theme Editor", folder: "theme", what: "the theme's files", of: "the game's menu background", stays: "The theme and your picture stay, so Apply puts it back." });
  }

  protected take(m: FromPage): void {
    switch (m.type) {
      case "ready":
        this.send();
        void this.game();
        return;
      case "log":
        return this.log(m.text);
      case "newProject":
        return void vscode.commands.executeCommand("redcode.newProject");
      case "backdrop":
        return this.next(async (project) => writeTheme(project.dir, { ...readTheme(project.dir), backdrop: cleanBackdrop(m.backdrop) }));
      case "choosePicture":
        return this.next((project) => this.choose(project));
      case "wantPicture":
        return this.next((project) => this.picture(project, m.file));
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
      const setup = readTheme(project.dir);
      this.post({ type: "setup", project: project.name, backdrop: setup.backdrop, applied: setup.applied ? setup.applied === themeKey(setup.backdrop) : setup.backdrop.kind === "game" && !setup.made.length, made: setup.made.length > 0 });
    } catch (e) {
      this.post({ type: "error", text: e instanceof SyntaxError ? `${themeFile(project.dir)} cannot be read: ${e.message}` : e instanceof Error ? e.message : String(e) });
    }
  }

  private async tools(): Promise<ThemeTools> {
    const bridge = this.running(), { gameDir } = await bridge.info();
    if (!gameDir) throw new Error("REDcode does not know the game's folder. Run REDcode: Set Game Folder.");
    const script = path.join(this.host.extensionUri.fsPath, "dist", "themePaint.js");
    return { bridge, cache: path.join(this.host.cache, stampFolder(gameStamp(gameDir))), paint: (job) => paintAside(script, job) };
  }

  /** The game's own background for the page: its lines, and Before. Without it a gradient still works. */
  private async game(): Promise<void> {
    try {
      const t = await this.tools(), png = await smallPng(t, await gamePng(t, MenuPictures[1].path), 960, 540);
      this.post({ type: "game", url: `data:image/png;base64,${png.toString("base64")}` });
    } catch (e) {
      this.log(`the game's own background: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private async picture(project: ProjectInfo, file: string): Promise<void> {
    // The name comes from the page: only one a theme may hold.
    if (cleanBackdrop({ picture: { file } }).picture?.file !== file) return;
    const t = await this.tools(), png = await smallPng(t, await picturePng(t, project.dir, file), 1600, 1600);
    this.post({ type: "picture", file, url: `data:image/png;base64,${png.toString("base64")}` });
  }

  private async choose(project: ProjectInfo): Promise<void> {
    const picked = await vscode.window.showOpenDialog({ title: "A picture for the menus' background", openLabel: "Choose", filters: { Pictures: PictureTypes } });
    if (!picked?.[0]) return;
    const picture = await addPicture(project.dir, picked[0].fsPath);
    await this.progress("reading the picture", () => this.picture(project, picture.file));
    this.post({ type: "chosen", picture });
  }

  private async apply(project: ProjectInfo): Promise<void> {
    if (this.busy) return;
    const setup = readTheme(project.dir), tools = await this.tools();
    if (!(await this.mayWrite(foreignTheme(project.dir, setup)))) return;
    this.busy = true;
    this.post({ type: "busy", on: true });
    try {
      const done = await this.progress("painting the background into the project", () => applyTheme(tools, project.dir, setup));
      // A change made while it was painting stays the theme.
      writeTheme(project.dir, { ...done, backdrop: readTheme(project.dir).backdrop });
      this.log(done.made.length ? `wrote ${done.made.map((m) => m.path).join(", ")}` : "the background is the game's own");
    } finally {
      this.busy = false;
      this.post({ type: "busy", on: false });
      this.send();
    }
  }

  private async back(project: ProjectInfo): Promise<void> {
    const setup = readTheme(project.dir);
    if (!setup.made.length) return this.send();
    const changed = foreignTheme(project.dir, { ...setup, backdrop: { ...setup.backdrop, kind: "game" } });
    if (!(await this.mayTakeOut(setup.made, changed))) return;
    writeTheme(project.dir, takeOutTheme(project.dir, setup));
    this.toldStaying(changed);
    this.send();
  }
}
