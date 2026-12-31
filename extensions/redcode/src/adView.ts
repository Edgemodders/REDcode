// The Ad Editor's tab (docs/design/ad-editor.md). AD1: the game's own ads, playing. AD2: ads of one's own, kept in the open
// project. src/adRead.ts reads the game's, src/adProject.ts the project's; the page (webview/ads.ts) draws both.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { cleanAd, cleanWhere, everywhere, isPicture } from "./adClean";
import { cleanCuts } from "./adCuts";
import { addAd, adFile, adKey, applyAd, foreignAd, listAds, readAd, takeOutAd, writeAd, type AdSetup } from "./adProject";
import { fontsOf, gameAds, readAdFile } from "./adRead";
import { AdFonts, AdShapes, type AdShapeId } from "./ads";
import type { FromAdPage, MyAd, ToAdPage } from "./adTypes";
import { EditorTab, type EditorTabHost } from "./editorTab";
import { gameStamp, stampFolder } from "./exportCache";
import { pictureFile } from "./inkArt";
import type { ProjectInfo } from "./project";
import { paintAside } from "./themePaint";
import { addPicture, picturePng, pngSize, PictureTypes, smallPng, type ThemeTools } from "./themeProject";

/** Raise it when the page draws an ad differently, so the small pictures of the list are drawn again. */
const PictureVersion = 1;

export class AdView extends EditorTab<FromAdPage, ToAdPage> {
  /** The small pictures by the ad's id, and where they are kept. */
  private pictures: { file: string; of: Record<string, string>; timer?: NodeJS.Timeout } | undefined;

  constructor(
    host: EditorTabHost,
    private readonly openFile: (gamePath: string) => void,
  ) {
    super(host, { viewType: "redcode.ads", name: "Ad Editor", folder: "ads", what: "the ad's files", of: "the ad", stays: "The ad and its pictures stay, so Apply puts them back." });
  }

  /** The project's ads; the game's are the same for every project. */
  protected send(): void {
    const project = this.host.project();
    if (!project) return this.post({ type: "mine", ads: [], unread: [] });
    const all = listAds(project.dir), unread = all.flatMap((a) => (a.error ? [a.error] : []));
    for (const text of unread) this.log(text);
    this.post({ type: "mine", project: project.name, ads: all.flatMap((a) => (a.setup ? [this.mine(a.id, a.setup)] : [])), unread });
  }
  private mine(id: string, s: AdSetup): MyAd {
    return { id, ad: s.ad, where: s.where, applied: s.applied === adKey(s), made: s.made.length > 0 };
  }
  private state(id: string, s: AdSetup): void {
    const { applied, made } = this.mine(id, s);
    this.post({ type: "state", id, applied, made });
  }

  protected take(m: FromAdPage): void {
    switch (m.type) {
      case "ready":
        this.send();
        return void this.list();
      case "newProject":
        return void vscode.commands.executeCommand("redcode.newProject");
      case "newAd":
        return this.next((project) => this.add(project));
      case "copy":
        return this.next(async (project) => {
          try {
            await this.copy(project, m);
          } finally {
            this.post({ type: "copied" });
          }
        });
      case "keep":
        return this.next(async (project) => {
          const s = { ...readAd(project.dir, m.id), ad: cleanAd(m.ad), where: cleanWhere(m.where) };
          writeAd(project.dir, m.id, s);
          this.state(m.id, s);
        });
      case "choosePicture":
        return this.next((project) => this.choose(project));
      case "wantPicture":
        return this.next(async (project) => void (await this.picture(project, m.file)));
      case "wantFonts":
        return void this.fonts(m.family);
      case "pickInstead":
        return this.next((project) => this.instead(project, m.id));
      case "apply":
        return this.next((project) => this.apply(project, m.id));
      case "takeOut":
        return this.next((project) => this.takeOut(project, m.id));
      case "delete":
        return this.next((project) => this.remove(project, m.id));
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

  // ---- the project's own ads ----

  private async add(project: ProjectInfo): Promise<void> {
    const name = await vscode.window.showInputBox({ title: "New Ad", prompt: "What the ad is called", value: "My Ad", validateInput: (v) => (v.trim() ? undefined : "Give it a name") });
    if (!name?.trim()) return;
    const id = addAd(project.dir, name.trim().slice(0, 80));
    this.send();
    this.post({ type: "made", id });
  }

  /** One of the game's ads, taken apart by the page: its pictures go into the project, and it takes the game's ad's place. */
  private async copy(project: ProjectInfo, m: Extract<FromAdPage, { type: "copy" }>): Promise<void> {
    const { call, dir } = await this.at(), game = (await gameAds(call, dir)).find((a) => a.id === m.of);
    if (!game) throw new Error(`The game has no ad ${m.of}.`);
    const name = await vscode.window.showInputBox({ title: "Edit a Copy", prompt: `What your copy is called. Its own shape is ${AdShapes.find((s) => s.id === m.ad.shape)?.label ?? m.ad.shape}, the one you looked at last`, value: game.name, validateInput: (v) => (v.trim() ? undefined : "Give it a name") });
    if (!name?.trim()) return;
    const ad = cleanAd({ ...m.ad, name: name.trim().slice(0, 80) }), data = await readAdFile(call, dir, game.file);
    const cuts = cleanCuts(m.cuts, isPicture, (part) => Object.hasOwn(data.parts, part));
    const tools = await this.tools();
    await this.progress(`copying "${game.name}"`, async () => {
      await fs.promises.mkdir(tools.cache, { recursive: true });
      const made = await fs.promises.mkdtemp(path.join(tools.cache, "copy-"));
      try {
        const parts = Object.fromEntries(Object.entries(data.parts).map(([key, p]) => [key, { ...p, from: pictureFile(dir, data.textures[p.texture]!) }]));
        const need = (c: (typeof cuts)[number]) => [...(c.draw.what === "part" ? [c.draw.part] : []), ...(c.masks ?? []).flatMap((x) => x.part ?? [])];
        await tools.paint({ do: "cuts", cuts: cuts.map((c) => ({ cut: c, parts: Object.fromEntries(need(c).map((k) => [k, parts[k]!])), to: path.join(made, c.file) })) });
        const names = new Map<string, string>();
        for (const c of cuts) names.set(c.file, (await addPicture(project.dir, path.join(made, c.file), "ads")).file);
        ad.layers = ad.layers.filter((l) => l.kind !== "picture" || names.has(l.file));
        for (const l of ad.layers) if (l.kind === "picture") l.file = names.get(l.file)!;
      } finally {
        // Our own folder, made above.
        await fs.promises.rm(made, { recursive: true, force: true });
      }
    });
    if (!ad.layers.length) throw new Error(`There is nothing in "${game.name}" that can be copied.`);
    // It is for the game's ad's screens, unless another ad of the project has them already.
    const taken = listAds(project.dir).some((a) => a.setup?.where.instead.some((r) => r.id === game.id)), known = game.shapes.every((s) => AdShapes.some((x) => x.id === s.id));
    const where = known && !taken ? cleanWhere({ groups: [], instead: [{ id: game.id, shapes: [...new Set(game.shapes.map((s) => s.id))] }] }) : everywhere();
    const id = addAd(project.dir, ad.name, ad, where);
    this.send();
    this.post({ type: "made", id });
    const left = m.left.filter((x) => typeof x === "string").slice(0, 12);
    if (left.length) void vscode.window.showInformationMessage(`"${ad.name}" is a copy to change as you like. Not as in the game: ${left.join("; ")}.`);
  }

  private async tools(): Promise<ThemeTools> {
    const { dir } = await this.at();
    return { bridge: this.running(), cache: path.join(dir, "making"), paint: (job) => paintAside(path.join(this.host.extensionUri.fsPath, "dist", "themePaint.js"), job) };
  }

  /** Sends a picture small. Its name comes from the page: only one an ad may hold. */
  private async picture(project: ProjectInfo, file: string): Promise<{ w: number; h: number } | undefined> {
    if (!isPicture(file)) return undefined;
    try {
      const t = await this.tools(), png = await picturePng(t, project.dir, file, "ads"), { width: w, height: h } = pngSize(png);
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

  private async choose(project: ProjectInfo): Promise<void> {
    const picked = await vscode.window.showOpenDialog({ title: "Pictures for the ad", openLabel: "Add", canSelectMany: true, filters: { Pictures: PictureTypes } });
    for (const p of picked ?? []) {
      const { file, name } = await addPicture(project.dir, p.fsPath, "ads");
      const size = await this.progress("reading the picture", () => this.picture(project, file));
      if (!size) throw new Error(`${name} cannot be read as a picture.`);
      this.post({ type: "chosen", file, name, ...size });
    }
  }

  private async fonts(family: string): Promise<void> {
    if (!AdFonts.some((f) => f.path === family)) return;
    try {
      const { call, dir } = await this.at();
      this.post({ type: "fonts", family, fonts: (await fontsOf(call, family, dir)).map((f) => ({ key: f.key, url: this.url(path.join(dir, "fonts", f.file)) })) });
    } catch (e) {
      this.log(`${family}: ${e instanceof Error ? e.message : String(e)}`);
      this.post({ type: "fonts", family, fonts: [] });
    }
  }

  /** The game's ads this one takes the place of. Vending machines have shapes of their own, which the editor does not draw yet. */
  private async instead(project: ProjectInfo, id: string): Promise<void> {
    const { call, dir } = await this.at(), now = readAd(project.dir, id).where.instead;
    const others = new Map(listAds(project.dir).flatMap((a) => (a.setup && a.id !== id ? a.setup.where.instead.map((r) => [r.id, a.setup!.ad.name] as const) : [])));
    const items = (await gameAds(call, dir))
      .filter((a) => a.shapes.every((s) => AdShapes.some((x) => x.id === s.id)))
      .map((a) => {
        const taken = others.get(a.id), lists = a.lists ? `in ${a.lists === 1 ? "one list" : `${a.lists} lists`}` : "only on screens that ask for it";
        return { label: a.name, description: taken ? `${lists}, taken by "${taken}"` : lists, picked: now.some((r) => r.id === a.id), id: a.id, shapes: [...new Set(a.shapes.map((s) => s.id as AdShapeId))] };
      });
    const picked = await vscode.window.showQuickPick(items, { title: "Instead of", placeHolder: "This ad takes the place of these everywhere", canPickMany: true, matchOnDescription: true });
    if (picked) this.post({ type: "instead", id, list: picked.map((p) => ({ id: p.id, shapes: p.shapes })) });
  }

  private async apply(project: ProjectInfo, id: string): Promise<void> {
    if (this.busy) return;
    const s = readAd(project.dir, id), tools = await this.tools();
    if (!(await this.mayWrite(foreignAd(project.dir, project.modName, id, s)))) return;
    this.busy = true;
    this.post({ type: "busy", on: true });
    try {
      const done = await this.progress(`making "${s.ad.name}" for the game`, () => applyAd({ ...tools, bridge: this.running() }, project.dir, project.modName, id, s));
      writeAd(project.dir, id, done);
      this.log(`wrote ${done.made.map((m) => m.path).join(", ")}`);
      this.state(id, done);
    } finally {
      this.busy = false;
      this.post({ type: "busy", on: false });
    }
  }

  private async takeOut(project: ProjectInfo, id: string): Promise<void> {
    const s = readAd(project.dir, id);
    if (!s.made.length) return;
    // Only files Apply wrote can be in question here.
    const changed = foreignAd(project.dir, project.modName, id, s).filter((p) => s.made.some((m) => m.path === p));
    if (!(await this.mayTakeOut(s.made, changed))) return;
    const done = takeOutAd(project.dir, s);
    writeAd(project.dir, id, done);
    this.toldStaying(changed);
    this.state(id, done);
  }

  private async remove(project: ProjectInfo, id: string): Promise<void> {
    const s = readAd(project.dir, id);
    const pick = await vscode.window.showWarningMessage(`Delete the ad "${s.ad.name}"?`, { modal: true, detail: `It goes to the recycle bin${s.made.length ? ", and its files for the game leave the project" : ""}. Its pictures stay in source/raw/ads.` }, "Delete");
    if (pick !== "Delete") return;
    const changed = foreignAd(project.dir, project.modName, id, s).filter((p) => s.made.some((m) => m.path === p));
    await vscode.workspace.fs.delete(vscode.Uri.file(adFile(project.dir, id)), { useTrash: true });
    takeOutAd(project.dir, s);
    this.toldStaying(changed);
    this.send();
  }

  private readonly url = (file: string): string => this.panel?.webview.asWebviewUri(vscode.Uri.file(file)).toString() ?? "";

  private async read(file: string): Promise<void> {
    try {
      const { call, dir } = await this.at(), data = await readAdFile(call, dir, file);
      this.post({ type: "file", file, data, textures: data.textures.map((t) => this.url(pictureFile(dir, t))), fonts: data.fonts.map((f) => ({ key: f.key, url: this.url(path.join(dir, "fonts", f.file)) })) });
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
