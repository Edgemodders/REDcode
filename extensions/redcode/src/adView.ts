// The Ad Editor's tab (docs/design/ad-editor.md). AD1: the game's own ads, playing. AD2: ads of one's own, kept in the open
// project. src/adRead.ts reads the game's, src/adProject.ts the project's; the page (webview/ads.ts) draws both.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { cleanAd, cleanWhere, everywhere, isPicture, isVideo, newAd } from "./adClean";
import { cleanCuts } from "./adCuts";
import { addAd, adFile, adKey, adVideos, applyAd, foreignAd, listAds, readAd, takeOutAd, writeAd, type AdSetup } from "./adProject";
import { adName, gameAds, readAdFile } from "./adRead";
import { adSays, readScreens, sameScreen, ScreensBridge, type AdOn } from "./adScreens";
import { AdGroups, AdShapes, type AdScreen, type AdShapeId } from "./ads";
import type { FromAdPage, MyAd, ToAdPage } from "./adTypes";
import type { EditorTabHost } from "./editorTab";
import { pictureFile } from "./inkArt";
import { standsNow } from "./madeFiles";
import { screensNear } from "./nearScreens";
import { PictureTab } from "./pictureTab";
import type { ProjectInfo } from "./project";
import { compareVersions, requestPlace } from "./rednodeService";
import { addPicture, pictureFile as sourceFile } from "./themeProject";
import { addAdVideo, VideoTypes } from "./videos";

/** Raise it when the page draws an ad differently, so the small pictures of the list are drawn again. */
const PictureVersion = 3;

export class AdView extends PictureTab<FromAdPage, ToAdPage> {
  /** The small pictures by the ad's id, and where they are kept. */
  private pictures: { file: string; of: Record<string, string>; timer?: NodeJS.Timeout } | undefined;

  constructor(
    host: EditorTabHost,
    private readonly openFile: (gamePath: string) => void,
    /** A sector in 3D, at one of its entries. */
    private readonly openSector: (sector: string, entry: number) => Promise<unknown>,
  ) {
    super(host, { viewType: "redcode.ads", name: "Ad Editor", folder: "ads", what: "the ad's files", of: "the ad", stays: "The ad, its pictures and its videos stay, so Apply puts them back." }, "ads");
  }

  /** The page that said it is there, and screens it has to be told of once it is. */
  private there: vscode.WebviewPanel | undefined;
  private waiting: Extract<ToAdPage, { type: "screens" }> | undefined;

  /** The project's ads; the game's are the same for every project. */
  protected send(): void {
    const project = this.host.project();
    if (!project) return this.post({ type: "mine", ads: [], unread: [], rad: true });
    const all = listAds(project.dir), unread = all.flatMap((a) => (a.error ? [a.error] : []));
    for (const text of unread) this.log(text);
    this.post({ type: "mine", project: project.name, ads: all.flatMap((a) => (a.setup ? [this.mine(project.dir, a.id, a.setup)] : [])), unread, rad: this.rad() !== undefined });
  }
  /** An ad with a screen of its own holds a copy of the game's screen, which an update may have changed. */
  private mine(dir: string, id: string, s: AdSetup): MyAd {
    return { id, ad: s.ad, where: s.where, ...standsNow(dir, s.applied === adKey(s), s, s.where.screens?.length ? this.build() : undefined), made: s.made.length > 0 };
  }
  private state(dir: string, id: string, s: AdSetup): void {
    const { applied, made, updated } = this.mine(dir, id, s);
    this.post({ type: "state", id, applied, made, ...(updated ? { updated } : {}) });
  }

  protected take(m: FromAdPage): void {
    switch (m.type) {
      case "ready":
        this.there = this.panel;
        this.send();
        if (this.waiting) this.post(this.waiting);
        this.waiting = undefined;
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
          this.state(project.dir, m.id, s);
        });
      case "choosePicture":
        return this.next((project) => this.choose(project, "Pictures for the ad"));
      case "wantPicture":
        return this.next(async (project) => void (await this.picture(project, m.file)));
      case "chooseVideo":
        return this.next((project) => this.chooseVideo(project));
      case "wantVideo":
        return this.next(async (project) => {
          const file = isVideo(m.file) ? sourceFile(project.dir, m.file, "ads") : undefined;
          this.post({ type: "ownVideo", file: m.file, ...(file && fs.existsSync(file) ? { url: this.url(file) } : {}) });
        });
      case "dropped":
        return this.next((project) => this.dropped(m.name, m.bytes, (file) => (VideoTypes.includes(path.extname(file).slice(1).toLowerCase()) ? this.addVideo(project, file) : this.addOne(project, file))));
      case "getRad":
        return this.getRad();
      case "wantFonts":
        return void this.fonts(m.family);
      case "pickInstead":
        return this.next((project) => this.instead(project, m.id));
      case "pickScreen":
        return this.next((project) => this.pickScreen(project, m.id));
      case "openScreen":
        return void this.openSector(m.sector, m.entry).catch((e: unknown) => vscode.window.showErrorMessage(`Ad Editor: ${e instanceof Error ? e.message : String(e)}`));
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

  private async chooseVideo(project: ProjectInfo): Promise<void> {
    const picked = await vscode.window.showOpenDialog({ title: "A video for the ad", openLabel: "Add", filters: { Videos: VideoTypes } });
    if (picked?.[0]) await this.addVideo(project, picked[0].fsPath);
  }
  private async addVideo(project: ProjectInfo, from: string): Promise<void> {
    this.post({ type: "chosenVideo", ...(await this.progress("copying the video into the project", () => addAdVideo(project.dir, from))) });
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

  // ---- one screen of the city ----

  /** Show My Ad, from a sector's 3D view: asks which ad, and opens it here with the screen on its list. */
  showOn(at: { sector: string; entry: number }): void {
    if (!this.host.project()) {
      void vscode.window.showInformationMessage("Show My Ad puts one of a project's ads on this screen. Open a project first, or make one.", "New Project").then((pick) => pick && vscode.commands.executeCommand("redcode.newProject"));
      return;
    }
    this.next(async (project) => {
      const { call } = await this.at(), found = (await readScreens(call, at.sector, [at.entry]))[0];
      if (!found) throw new Error("this screen has a shape of its own, which an ad made here cannot have.");
      this.mayTake(project, found.screen);
      const id = await this.whichAd(project, found.screen, found.now);
      if (!id) return;
      this.waiting = { type: "screens", id, add: [found.screen] };
      this.show();
      if (this.there !== this.panel) return;
      this.send();
      this.post(this.waiting);
      this.waiting = undefined;
    });
  }
  /** Stops where the project has its own copy of the sector, or another of its ads has the screen. */
  private mayTake(project: ProjectInfo, s: AdScreen, id?: string): void {
    if (fs.existsSync(path.join(project.dir, "source", "archive", ...s.sector.split("\\")))) throw new Error(`the project has its own copy of ${s.sector.split("\\").pop()}. Name the ad in that copy: open it, and set enableOverride and adOverrideTDBID on the screen.`);
    const other = this.takenBy(project, s, id);
    if (other) throw new Error(`"${other}" has this screen already. Remove it there first, under On This Screen.`);
  }
  private takenBy(project: ProjectInfo, s: AdScreen, id?: string): string | undefined {
    return listAds(project.dir).find((a) => a.id !== id && a.setup?.where.screens?.some((o) => sameScreen(o, s)))?.setup!.ad.name;
  }
  private async whichAd(project: ProjectInfo, s: AdScreen, now: AdOn): Promise<string | undefined> {
    const label = AdShapes.find((x) => x.id === s.shape)!.label, ads = listAds(project.dir).flatMap((a) => (a.setup ? [{ label: a.setup.ad.name, description: a.setup.ad.shapes.includes(s.shape) ? "" : `gets the shape ${label} for this screen`, id: a.id }] : []));
    const picked = ads.length ? await vscode.window.showQuickPick<{ label: string; description: string; id: string }>([...ads, { label: "$(add) New Ad", description: `made for ${label}, for this screen only`, id: "" }], { title: "Show My Ad", placeHolder: `The ad for this ${label} screen. ${adSays(now)}` }) : { id: "" };
    if (!picked || picked.id) return picked?.id;
    const name = await vscode.window.showInputBox({ title: "New Ad", prompt: `What the ad for this ${label} screen is called`, value: "My Ad", validateInput: (v) => (v.trim() ? undefined : "Give it a name") });
    if (!name?.trim()) return undefined;
    const ad = { ...newAd(name.trim().slice(0, 80)), shape: s.shape };
    return addAd(project.dir, ad.name, ad, { groups: [], instead: [], screens: [s] });
  }

  /** The screens near V in the running game, for the ad that is open. */
  private async pickScreen(project: ProjectInfo, id: string): Promise<void> {
    const { call } = await this.at(), { gameDir } = await this.running().info();
    const found = await this.progress("looking for screens near V", async (say) => {
      say("asking the game where V is");
      const place = await requestPlace();
      if (!place) return undefined;
      say("reading the screens around V");
      return screensNear(call, gameDir!, place.position);
    });
    if (!found) {
      // Not waited for: until somebody answered it, every later press would stand behind it.
      void vscode.window.showInformationMessage("The game did not say where V is. Pick a Screen needs the game running with REDnode and a save loaded. Without the game: open a sector in 3D, click a screen and press Show My Ad.", "Run Game", "Search Game Files").then((pick) => pick && vscode.commands.executeCommand(pick === "Run Game" ? "redcode.runGame" : "redcode.searchGameFiles"));
      return;
    }
    if (!found.screens.length) return void vscode.window.showInformationMessage(`There is no ad screen near V${found.whole ? "" : " in the sector V stands in. With the world index (REDcode: Build World Index) this looks at all sectors around V"}.`);
    const mine = readAd(project.dir, id).where.screens ?? [];
    const shows = (now: AdOn) => (now.always ? `always ${adName(now.always)}` : now.list ? `from ${AdGroups.find((g) => g.id === now.list)?.label ?? adName(now.list)}` : "");
    const items = found.screens
      .filter((s) => !mine.some((o) => sameScreen(o, s.screen)))
      .map((s) => {
        const taken = this.takenBy(project, s.screen, id);
        return { label: `${AdShapes.find((x) => x.id === s.screen.shape)!.label}, ${s.away < 10 ? s.away.toFixed(1) : Math.round(s.away)} m from V`, description: [shows(s.now), taken ? `taken by "${taken}"` : ""].filter(Boolean).join(" · "), detail: `${s.screen.name} at ${s.screen.at.map((n) => Math.round(n)).join(", ")}`, screen: s.screen };
      });
    const picked = await vscode.window.showQuickPick(items, { title: "Pick a Screen", placeHolder: found.whole ? "These will show only this ad" : "These will show only this ad. Only the sector V stands in was looked at: there is no world index yet", canPickMany: true, matchOnDescription: true, matchOnDetail: true });
    if (!picked?.length) return;
    for (const p of picked) this.mayTake(project, p.screen, id);
    this.post({ type: "screens", id, add: picked.map((p) => p.screen) });
  }

  private async apply(project: ProjectInfo, id: string): Promise<void> {
    if (this.busy) return;
    const s = readAd(project.dir, id), tools = await this.tools();
    if (s.where.screens?.length) {
      const { version } = await this.running().info();
      if (compareVersions(version, ScreensBridge) < 0) throw new Error(`On This Screen needs REDbridge ${ScreensBridge} or later, and this is ${version}. Run REDcode: Update REDbridge.`);
      for (const x of s.where.screens) this.mayTake(project, x, id);
    }
    if (!(await this.mayWrite(foreignAd(project.dir, project.modName, id, s)))) return;
    this.busy = true;
    this.post({ type: "busy", on: true });
    let videos: string | undefined;
    try {
      const need = (await adVideos(project.dir, project.modName, id, s)).filter((v) => !v.made && !v.bink), bink = new Map<string, string>();
      if (need.length) {
        await fs.promises.mkdir(tools.cache, { recursive: true });
        videos = await fs.promises.mkdtemp(path.join(tools.cache, "videos-"));
        for (const v of need) bink.set(v.file, path.join(videos, v.file.replace(/\.\w+$/, ".bk2")));
        // The game's own ads have no sound either: it would be heard from every screen at once.
        if (!(await this.makeVideos(need.map((v) => ({ name: v.file, from: v.from, to: bink.get(v.file)!, silent: true, ...(v.size ? { size: v.size } : {}) }))))) return;
      }
      const done = await this.progress(`making "${s.ad.name}" for the game`, () => applyAd({ ...tools, bridge: this.running() }, project.dir, project.modName, id, s, bink));
      const game = this.build(), kept = { ...done, ...(game ? { game } : {}) };
      writeAd(project.dir, id, kept);
      this.log(`wrote ${done.made.map((m) => m.path).join(", ")}`);
      this.state(project.dir, id, kept);
    } finally {
      // Our own folder, made above.
      if (videos) await fs.promises.rm(videos, { recursive: true, force: true });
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
    this.state(project.dir, id, done);
  }

  private async remove(project: ProjectInfo, id: string): Promise<void> {
    const s = readAd(project.dir, id);
    const pick = await vscode.window.showWarningMessage(`Delete the ad "${s.ad.name}"?`, { modal: true, detail: `It goes to the recycle bin${s.made.length ? ", and its files for the game leave the project" : ""}. Its pictures and videos stay in source/raw/ads.` }, "Delete");
    if (pick !== "Delete") return;
    const changed = foreignAd(project.dir, project.modName, id, s).filter((p) => s.made.some((m) => m.path === p));
    await vscode.workspace.fs.delete(vscode.Uri.file(adFile(project.dir, id)), { useTrash: true });
    takeOutAd(project.dir, s);
    this.toldStaying(changed);
    this.send();
  }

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
