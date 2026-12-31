// A tab whose page draws with the modder's own pictures and the game's fonts (the Ad Editor, the Startup Editor's cards):
// it answers what webview/adOwn.ts asks for, and lets pictures be chosen.

import * as path from "node:path";
import * as vscode from "vscode";
import { isPicture } from "./adClean";
import { fontsOf } from "./adRead";
import { AdFonts } from "./ads";
import type { ToAdPage } from "./adTypes";
import { EditorTab, type EditorTabHost, type EditorTabKind } from "./editorTab";
import { gameStamp, stampFolder } from "./exportCache";
import type { ProjectInfo } from "./project";
import { paintAside } from "./themePaint";
import { addPicture, picturePng, pngSize, PictureTypes, smallPng, type PictureFolder, type ThemeTools } from "./themeProject";

type PictureAnswer = Extract<ToAdPage, { type: "ownPicture" | "noPicture" | "chosen" | "fonts" }>;

export abstract class PictureTab<From, To> extends EditorTab<From, To | PictureAnswer> {
  constructor(
    host: EditorTabHost,
    kind: EditorTabKind,
    /** Where its pictures lie in the project's source/raw. */
    private readonly folder: PictureFolder,
  ) {
    super(host, kind);
  }

  protected async at(): Promise<{ call: <T>(method: string, params?: Record<string, unknown>) => Promise<T>; dir: string }> {
    // After a reload the tab can come back before REDbridge has started: give it half a minute.
    for (let i = 0; i < 60 && !this.host.bridge()?.running; i++) await new Promise((r) => setTimeout(r, 500));
    const bridge = this.host.bridge(), again = `then open the ${this.name} again.`;
    if (!bridge?.running) throw new Error(`REDbridge is not running. Run REDcode: Restart REDbridge, ${again}`);
    const { gameDir } = await bridge.info();
    if (!gameDir) throw new Error(`REDcode does not know the game's folder. Run REDcode: Set Game Folder, ${again}`);
    return { call: (method, params) => bridge.request(method, params), dir: path.join(this.host.cache, stampFolder(gameStamp(gameDir))) };
  }
  protected async tools(): Promise<ThemeTools> {
    const { dir } = await this.at();
    return { bridge: this.running(), cache: path.join(dir, "making"), paint: (job) => paintAside(path.join(this.host.extensionUri.fsPath, "dist", "themePaint.js"), job) };
  }

  /** Sends a picture small. Its name comes from the page: only one an ad may hold. */
  protected async picture(project: ProjectInfo, file: string): Promise<{ w: number; h: number } | undefined> {
    if (!isPicture(file)) return undefined;
    try {
      const t = await this.tools(), png = await picturePng(t, project.dir, file, this.folder), { width: w, height: h } = pngSize(png);
      const small = await smallPng(t, png, 1024, 1024);
      this.post({ type: "ownPicture", file, url: `data:image/png;base64,${small.toString("base64")}`, w, h });
      return { w, h };
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      this.log(`${file}: ${text}`);
      this.post({ type: "noPicture", file, text });
      return undefined;
    }
  }

  protected async choose(project: ProjectInfo, title: string): Promise<void> {
    const picked = await vscode.window.showOpenDialog({ title, openLabel: "Add", canSelectMany: true, filters: { Pictures: PictureTypes } });
    for (const p of picked ?? []) {
      const { file, name } = await addPicture(project.dir, p.fsPath, this.folder);
      const size = await this.progress("reading the picture", () => this.picture(project, file));
      if (!size) throw new Error(`${name} cannot be read as a picture.`);
      this.post({ type: "chosen", file, name, ...size });
    }
  }

  protected async fonts(family: string): Promise<void> {
    if (!AdFonts.some((f) => f.path === family)) return;
    try {
      const { call, dir } = await this.at();
      this.post({ type: "fonts", family, fonts: (await fontsOf(call, family, dir)).map((f) => ({ key: f.key, url: this.url(path.join(dir, "fonts", f.file)) })) });
    } catch (e) {
      this.log(`${family}: ${e instanceof Error ? e.message : String(e)}`);
      this.post({ type: "fonts", family, fonts: [] });
    }
  }

  protected readonly url = (file: string): string => this.panel?.webview.asWebviewUri(vscode.Uri.file(file)).toString() ?? "";
}
