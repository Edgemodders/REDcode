// The Theme Editor's tab (docs/design/theme-editor.md): the colors (TH2) and fonts (TH3b) of the game's menus and HUD and the
// background of its pause screens (TH1), kept in the open project. src/themeProject.ts reads and writes the project's files; this is the tab and its questions.

import * as path from "node:path";
import * as vscode from "vscode";
import { cleanBackdrop } from "./backdrop";
import { EditorTab, type EditorTabHost } from "./editorTab";
import { gameStamp, stampFolder } from "./exportCache";
import { pictureFile } from "./inkArt";
import { standsNow } from "./madeFiles";
import type { ProjectInfo } from "./project";
import { installedFonts } from "./installedFonts";
import { cleanColors } from "./themeColors";
import { cleanFonts, Families, FontTypes, type FontId } from "./themeFonts";
import { paintAside } from "./themePaint";
import { addFont, addPicture, applyTheme, colorsOf, foreignTheme, gamePng, MenuPictures, asPng, picturePng, PictureTypes, readTheme, smallPng, takeOutTheme, themeFile, themeFont, themeKey, withTheme, writeTheme, type ThemeTools } from "./themeProject";
import { readThemeArt } from "./themeRead";
import type { FontBytes, FromPage, ToPage } from "./themeTypes";

export class ThemeView extends EditorTab<FromPage, ToPage> {
  constructor(host: EditorTabHost) {
    super(host, { viewType: "redcode.theme", name: "Theme Editor", folder: "theme", what: "the theme's files", of: "the game's colors, fonts and menu background", stays: "The theme, your picture and your fonts stay, so Apply puts it back." });
  }

  protected take(m: FromPage): void {
    switch (m.type) {
      case "ready":
        this.send();
        void this.art().then(() => this.game());
        return;
      case "log":
        return this.log(m.text);
      case "newProject":
        return void vscode.commands.executeCommand("redcode.newProject");
      case "theme":
        return this.next(async (project) => writeTheme(project.dir, withTheme(readTheme(project.dir), { backdrop: cleanBackdrop(m.backdrop), colors: cleanColors(m.colors), fonts: cleanFonts(m.fonts) })));
      case "colorsFromPicture":
        return this.next(() => this.palette());
      case "choosePicture":
        return this.next((project) => this.choose(project));
      case "wantPicture":
        return this.next((project) => this.picture(project, m.file));
      case "chooseFonts":
        return this.next((project) => this.chooseFonts(project, m.id, m.style, m.installed));
      case "wantFont":
        return this.next((project) => this.font(project, m.file));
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
      this.post({ type: "setup", project: project.name, backdrop: setup.backdrop, colors: colorsOf(setup), fonts: setup.fonts ?? {}, ...standsNow(project.dir, setup.applied ? setup.applied === themeKey(setup) : setup.backdrop.kind === "game" && !setup.colors && !setup.fonts && !setup.made.length, setup, this.build()), made: setup.made.length > 0 });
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

  /** The game's colors and the preview's screens. The first time for a build of the game they are read from it. */
  private async art(): Promise<void> {
    try {
      const bridge = this.running(), { cache } = await this.tools();
      const data = await readThemeArt((method, params) => bridge.request(method, params), cache);
      const url = (file: string) => this.panel?.webview.asWebviewUri(vscode.Uri.file(file)).toString() ?? "";
      this.post({ type: "art", data, textures: data.textures.map((t) => url(pictureFile(cache, t))), fonts: data.fonts.map((f) => ({ key: f.key, url: url(path.join(cache, "fonts", f.file)) })) });
    } catch (e) {
      this.log(`the game's colors: ${e instanceof Error ? e.message : String(e)}`);
      this.post({ type: "art", textures: [], fonts: [] });
    }
  }

  /** A picture to take colors from. It does not go into the project. */
  private async palette(): Promise<void> {
    const picked = await vscode.window.showOpenDialog({ title: "A picture to take the colors from", openLabel: "Take Colors", filters: { Pictures: PictureTypes } }), file = picked?.[0]?.fsPath;
    if (!file) return;
    const t = await this.tools();
    await this.progress("reading the picture", async () => {
      const png = await smallPng(t, await asPng(t, file), 400, 400);
      this.post({ type: "palette", url: `data:image/png;base64,${png.toString("base64")}`, name: path.basename(file) });
    });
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

  /** Fonts of the modder's for one of the game's: from files, or from the ones this PC has. */
  private async chooseFonts(project: ProjectInfo, id: FontId, style: string | undefined, installed: boolean): Promise<void> {
    const family = Families.find((f) => f.id === id);
    if (!family) return;
    const what = style ? `${family.label}, ${style}` : family.label;
    let files: string[] | undefined;
    if (installed) {
      const all = await installedFonts();
      if (!all.length) return void vscode.window.showInformationMessage("REDcode found no .ttf or .otf font on this PC. Choose a font from a file.");
      const items = all.map((f) => ({ label: f.name, file: f.file })), options = { title: style ? `A font for ${what}` : `Fonts for ${what}: one, or several weights of the same font`, matchOnDescription: true };
      files = style ? [(await vscode.window.showQuickPick(items, options))?.file ?? ""] : (await vscode.window.showQuickPick(items, { ...options, canPickMany: true }))?.map((f) => f.file);
    } else {
      files = (await vscode.window.showOpenDialog({ title: style ? `A font for ${what}` : `Fonts for ${what}: one, or several weights of the same font`, openLabel: "Choose", canSelectMany: !style, filters: { Fonts: FontTypes } }))?.map((u) => u.fsPath);
    }
    const fonts: FontBytes[] = [];
    for (const f of files ?? []) {
      if (!f) continue;
      const pick = await addFont(project.dir, f);
      fonts.push({ ...pick, bytes: (await themeFont(project.dir, pick.file)).toString("base64") });
    }
    if (fonts.length) this.post({ type: "chosenFonts", id, ...(style ? { style } : {}), fonts });
  }
  private async font(project: ProjectInfo, file: string): Promise<void> {
    // The name comes from the page: only one a theme may hold.
    if (cleanFonts({ main: { files: { Medium: { file } } } }).main?.files.Medium?.file !== file) return;
    try {
      this.post({ type: "font", file, bytes: (await themeFont(project.dir, file)).toString("base64") });
    } catch (e) {
      this.post({ type: "font", file, text: e instanceof Error ? e.message : String(e) });
    }
  }

  private async apply(project: ProjectInfo): Promise<void> {
    if (this.busy) return;
    const setup = readTheme(project.dir), tools = await this.tools();
    if (!(await this.mayWrite(foreignTheme(project.dir, setup)))) return;
    this.busy = true;
    this.post({ type: "busy", on: true });
    try {
      const done = await this.progress("writing the theme into the project", () => applyTheme(tools, project.dir, setup, this.build()));
      // A change made while it was painting stays the theme.
      const now = readTheme(project.dir);
      writeTheme(project.dir, withTheme(done, now));
      this.log(done.made.length ? `wrote ${done.made.map((m) => m.path).join(", ")}` : "the colors, the fonts and the background are the game's own");
    } finally {
      this.busy = false;
      this.post({ type: "busy", on: false });
      this.send();
    }
  }

  private async back(project: ProjectInfo): Promise<void> {
    const setup = readTheme(project.dir);
    if (!setup.made.length) return this.send();
    const changed = foreignTheme(project.dir, withTheme(setup, { backdrop: { ...setup.backdrop, kind: "game" } }));
    if (!(await this.mayTakeOut(setup.made, changed))) return;
    writeTheme(project.dir, takeOutTheme(project.dir, setup));
    this.toldStaying(changed);
    this.send();
  }
}
