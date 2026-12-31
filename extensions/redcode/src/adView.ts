// The Ad Editor's tab (docs/design/ad-editor.md). AD1: the game's own ads, playing. src/adRead.ts reads them; the page
// (webview/ads.ts) draws them.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { gameAds, readAdFile } from "./adRead";
import type { FromAdPage, ToAdPage } from "./adTypes";
import { EditorTab, type EditorTabHost } from "./editorTab";
import { gameStamp, stampFolder } from "./exportCache";
import { pictureFile } from "./inkArt";

/** Raise it when the page draws an ad differently, so the small pictures of the list are drawn again. */
const PictureVersion = 1;

export class AdView extends EditorTab<FromAdPage, ToAdPage> {
  /** The small pictures by the ad's id, and where they are kept. */
  private pictures: { file: string; of: Record<string, string>; timer?: NodeJS.Timeout } | undefined;

  constructor(
    host: EditorTabHost,
    private readonly openFile: (gamePath: string) => void,
  ) {
    super(host, { viewType: "redcode.ads", name: "Ad Editor", folder: "ads", what: "the ad's files", of: "the ad", stays: "" });
  }

  protected send(): void {
    // The game's ads are the same for every project.
  }

  protected take(m: FromAdPage): void {
    switch (m.type) {
      case "ready":
        return void this.list();
      case "read":
        return void this.read(m.file);
      case "picture":
        return this.keep(m.id, m.url);
      case "open":
        return this.openFile(m.file);
      case "log":
        return this.log(m.text);
    }
  }

  private async at(): Promise<{ call: <T>(method: string, params?: Record<string, unknown>) => Promise<T>; dir: string }> {
    // After a reload the tab can come back before REDbridge has started: give it half a minute.
    for (let i = 0; i < 60 && !this.host.bridge()?.running; i++) await new Promise((r) => setTimeout(r, 500));
    const bridge = this.host.bridge();
    if (!bridge?.running) throw new Error("REDbridge is not running. Run REDcode: Restart REDbridge, then open the Ad Editor again.");
    const { gameDir } = await bridge.info();
    if (!gameDir) throw new Error("REDcode does not know the game's folder. Run REDcode: Set Game Folder, then open the Ad Editor again.");
    return { call: (method, params) => bridge.request(method, params), dir: path.join(this.host.cache, stampFolder(gameStamp(gameDir))) };
  }

  private async list(): Promise<void> {
    try {
      const { call, dir } = await this.at(), ads = await gameAds(call, dir);
      const file = path.join(dir, "ads", `pictures-${PictureVersion}.json`);
      if (this.pictures?.file !== file) {
        this.pictures = { file, of: {} };
        try {
          this.pictures.of = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, string>;
        } catch {
          // none drawn yet
        }
      }
      this.post({ type: "ads", ads, pictures: this.pictures.of });
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      this.log(text);
      this.post({ type: "say", text });
    }
  }

  private async read(file: string): Promise<void> {
    try {
      const { call, dir } = await this.at(), data = await readAdFile(call, dir, file);
      const url = (f: string) => this.panel?.webview.asWebviewUri(vscode.Uri.file(f)).toString() ?? "";
      this.post({ type: "file", file, data, textures: data.textures.map((t) => url(pictureFile(dir, t))), fonts: data.fonts.map((f) => ({ key: f.key, url: url(path.join(dir, "fonts", f.file)) })) });
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      this.log(`${file}: ${text}`);
      this.post({ type: "failed", file, text });
    }
  }

  private keep(id: string, url: string): void {
    const p = this.pictures;
    if (!p || !/^data:image\/(webp|png|jpeg);base64,/.test(url) || url.length > 200_000) return;
    p.of[id] = url;
    clearTimeout(p.timer);
    p.timer = setTimeout(() => {
      try {
        fs.writeFileSync(p.file, JSON.stringify(p.of));
      } catch (e) {
        this.log(`the list's pictures: ${e instanceof Error ? e.message : String(e)}`);
      }
    }, 2000);
  }
}
