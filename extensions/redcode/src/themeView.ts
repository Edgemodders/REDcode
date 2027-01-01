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
import { rednodeAppsDir, requestTheme } from "./rednodeService";
import { cleanColors, cleanVersions, GamesOwn, sameColors, tryTheme } from "./themeColors";
import { cleanFonts, Families, FontTypes, type FontId } from "./themeFonts";
import { paintAside } from "./themePaint";
import { addFont, addPicture, applyTheme, colorsOf, foreignTheme, gamePng, MenuPictures, asPng, picturePng, PictureTypes, readTheme, smallPng, takeOutTheme, themeFile, themeFont, themeKey, withTheme, writeTheme, type ThemeSetup, type ThemeTools } from "./themeProject";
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
        return this.next(async (project) => writeTheme(project.dir, withTheme(readTheme(project.dir), { backdrop: cleanBackdrop(m.backdrop), colors: cleanColors(m.colors), fonts: cleanFonts(m.fonts), versions: cleanVersions(m.versions) })));
      case "try":
        return this.next((project) => (m.on ? this.tryInGame(project) : this.stopTrying(project)));
      case "show":
        return void this.switchTo(m.id).catch((e) => this.log(String(e)));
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
        return this.next(async (project) => void (await this.apply(project)));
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
      this.post({ type: "setup", project: project.name, backdrop: setup.backdrop, colors: colorsOf(setup), fonts: setup.fonts ?? {}, ...standsNow(project.dir, setup.applied ? setup.applied === themeKey(setup) : setup.backdrop.kind === "game" && !setup.colors && !setup.fonts && !setup.made.length, setup, this.build()), made: setup.made.length > 0, versions: setup.versions ?? [], ...(setup.trying ? { trying: setup.trying } : {}) });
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

  /** `trying`: with the versions for Try in Game, or without; else as it was. Says whether it was written. */
  private async apply(project: ProjectInfo, trying?: boolean): Promise<boolean> {
    if (this.busy) return false;
    const { trying: was, ...rest } = readTheme(project.dir), tools = await this.tools();
    const setup = (trying ?? !!was) ? { ...rest, trying: was ?? { at: new Date(0).toISOString(), versions: [] } } : rest;
    if (!(await this.mayWrite(foreignTheme(project.dir, setup)))) return false;
    this.busy = true;
    this.post({ type: "busy", on: true });
    try {
      const done = await this.progress("writing the theme into the project", () => applyTheme(tools, project.dir, setup, this.build()));
      // A change made while it was painting stays the theme.
      const now = readTheme(project.dir);
      writeTheme(project.dir, withTheme(done, now));
      this.log(done.made.length ? `wrote ${done.made.map((m) => m.path).join(", ")}` : "the colors, the fonts and the background are the game's own");
      return true;
    } finally {
      this.busy = false;
      this.post({ type: "busy", on: false });
      this.send();
    }
  }

  // ---- Try in Game (TH4) ----

  private async tryInGame(project: ProjectInfo): Promise<void> {
    const { versions = [] } = readTheme(project.dir), game = vscode.workspace.getConfiguration("redcode").get<string>("gamePath", "");
    if (!versions.length || this.busy) return;
    if (!game || !rednodeAppsDir(game)) return void vscode.window.showWarningMessage("Theme Editor: Try in Game needs REDnode in the game, which switches its colors. Players of your theme do not need it.");
    const ok = await vscode.window.showInformationMessage(
      `Put the theme and its ${versions.length === 1 ? "version" : `${versions.length} versions`} into the game?`,
      { modal: true, detail: "Apply writes them into the project, and the project is packed and installed. After the game's next start, a click on a version here changes the game's colors at once.\n\nStop Trying takes the versions out again. Do that before you share the mod." },
      "Try in Game",
    );
    if (ok !== "Try in Game" || !(await this.apply(project, true))) return;
    if (!(await vscode.commands.executeCommand<boolean | undefined>("redcode.packAndInstall"))) return this.tell("The versions are in the project, but not in the game. Pack and Install puts them there.", true);
    this.tell("In the game after its next start. Then click a version.");
    void vscode.window.showInformationMessage("Theme Editor: the versions are in the game after its next start.", "Run Game").then((pick) => pick && vscode.commands.executeCommand("redcode.runGame"));
  }

  private async stopTrying(project: ProjectInfo): Promise<void> {
    if (!readTheme(project.dir).trying || !(await this.apply(project, false))) return;
    void requestTheme(undefined).catch((e) => this.log(`the game keeps the version it shows: ${String(e)}`));
    this.tell("");
    void vscode.window.showInformationMessage("Theme Editor: the versions are out of the project. The game has them until you pack and install again.", "Pack and Install").then((pick) => pick && vscode.commands.executeCommand("redcode.packAndInstall"));
  }

  private tell(text: string, warn = false): void {
    this.post({ type: "shown", text, ...(warn ? { warn: true } : {}) });
  }
  /** Of several clicks only the last one is told about. */
  private asked = 0;
  private async switchTo(id: string): Promise<void> {
    const project = this.host.project(), { trying, versions = [] } = project ? readTheme(project.dir) : ({} as Partial<ThemeSetup>), version = trying?.versions.find((v) => v.id === id);
    // One that was kept after the try: its row says that it needs another.
    if (!trying || (id !== GamesOwn && !version)) return;
    const mine = ++this.asked, now = versions.find((v) => v.id === id), older = version && now && !sameColors(version.colors, now.colors), name = version ? `${now?.name ?? version.name}${older ? " as it was when you put it there" : ""}` : "its own colors";
    try {
      const started = await requestTheme(tryTheme(id));
      if (mine !== this.asked) return;
      if (started === undefined) this.tell("The game does not answer. It must be running, with REDnode.", true);
      else if (started < Date.parse(trying.at)) this.tell("The game was started before the versions were put in. Start it again.", true);
      else this.tell(`The game shows ${name}.`);
    } catch (e) {
      if (mine === this.asked) this.tell(e instanceof Error ? e.message : String(e), true);
    }
  }

  private async back(project: ProjectInfo): Promise<void> {
    const setup = readTheme(project.dir);
    if (!setup.made.length) return this.send();
    const changed = foreignTheme(project.dir, withTheme(setup, { backdrop: { ...setup.backdrop, kind: "game" } }));
    if (!(await this.mayTakeOut(setup.made, changed))) return;
    writeTheme(project.dir, takeOutTheme(project.dir, setup));
    if (setup.trying) void requestTheme(undefined).catch((e) => this.log(`the game keeps the version it shows: ${String(e)}`));
    this.toldStaying(changed);
    this.send();
  }
}
