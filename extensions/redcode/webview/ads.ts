// The Ad Editor's page (docs/design/ad-editor.md). AD1: the list of the game's ads, each with a picture, and the picked
// one playing in any of its shapes. AD2: above them the project's own, edited by webview/adEdit.ts. The host is src/adView.ts.

import { copyAd } from "../src/adCopy";
import { AdShapes, type AdShapeId } from "../src/ads";
import { fontKey, type AdFile, type FromAdPage, type GameAd, type MyAd, type ToAdPage } from "../src/adTypes";
import { AdPainter, AdScene } from "./adDraw";
import { AdEditor } from "./adEdit";
import { fonts, loadFont, OwnThings } from "./adOwn";
import { button } from "./bbKit";
import { el } from "./viewerKit";

interface PageState {
  /** One of the project's own, while it is open. */
  mine?: string;
  mineShape?: AdShapeId;
  side?: number;
  timeline?: number;
  ad?: string;
  shape?: number;
  filter?: string;
  still?: boolean;
}
declare function acquireVsCodeApi(): { postMessage(m: FromAdPage): void; getState(): PageState | undefined; setState(s: PageState): void };
const vscode = acquireVsCodeApi();
const state: PageState = vscode.getState() ?? {};
const remember = (s: PageState) => vscode.setState(Object.assign(state, s));

const root = document.getElementById("ads")!;
const bar = document.getElementById("bar")!;

const reason = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** A file of ads with its pictures, ready for a painter. */
interface Loaded {
  data: AdFile;
  images: (ImageBitmap | undefined)[];
}
type Answer = Extract<ToAdPage, { type: "file" }>;
/** Who waits for a file: a file let go of while it was still read can be asked for again before its answer comes. */
const asked = new Map<string, { done: (m: Answer) => void; failed: (e: Error) => void }[]>();
const files = new Map<string, Promise<Loaded>>();

function file(path: string): Promise<Loaded> {
  let f = files.get(path);
  if (!f) {
    f = load(path);
    f.catch(() => files.delete(path));
  }
  // The last three stay: the one shown, and the list's.
  files.delete(path);
  files.set(path, f);
  for (const old of [...files.keys()].slice(0, -3)) {
    void files.get(old)!.then((l) => l.images.forEach((i) => i?.close()), () => undefined);
    files.delete(old);
  }
  return f;
}
async function load(path: string): Promise<Loaded> {
  const m = await new Promise<Answer>((done, failed) => {
    const waiting = asked.get(path);
    if (waiting) return void waiting.push({ done, failed });
    asked.set(path, [{ done, failed }]);
    vscode.postMessage({ type: "read", file: path });
  });
  const lost = (what: string) => (e: unknown): undefined => void vscode.postMessage({ type: "log", text: `${path}: ${what}: ${reason(e)}` });
  const images = m.textures.map((url, i) =>
    fetch(url)
      .then((r) => r.blob())
      // The page works out the colours itself, so the picture's bytes must come as they are.
      .then((b) => createImageBitmap(b, { premultiplyAlpha: "none", colorSpaceConversion: "none" }))
      .catch(lost(m.data.textures[i]!)),
  );
  for (const { key, url } of m.fonts) void loadFont(key, url, lost(`font ${key}`));
  await Promise.all(m.fonts.map((f) => fonts.get(f.key)));
  return { data: m.data, images: await Promise.all(images) };
}

/** Gives a painter a file's pictures, once. */
class Canvas {
  readonly canvas = el("canvas");
  readonly painter = new AdPainter(this.canvas);
  private has: Loaded | undefined;
  use(l: Loaded): void {
    if (this.has === l) return;
    this.painter.clear();
    l.images.forEach((image, i) => image && this.painter.take(l.data, i, image));
    this.has = l;
  }
}

const Small = { w: 176, h: 100 };

class Page {
  private readonly rows = new Map<string, { row: HTMLButtonElement; picture: HTMLCanvasElement; ad: GameAd }>();
  private readonly list = el("div", "bblist");
  private readonly own = el("div", "bbown");
  private readonly newAd = button("New Ad", "Make an ad of your own in this project", () => vscode.postMessage({ type: "newAd" }));
  private readonly copyIt = button("Edit a Copy", "", () => this.copy(), "main");
  private copying = false;
  private readonly viewer = el("div", "bbmain");
  private readonly editor: AdEditor;
  private readonly things = new OwnThings((m) => vscode.postMessage(m), () => this.fresh());
  private mine: MyAd[] = [];
  private readonly mineRows = new Map<string, { row: HTMLButtonElement; picture: HTMLCanvasElement; name: HTMLElement }>();
  private smallFrame = 0;
  private project: string | undefined;
  private readonly shapes = el("div", "bbshapes");
  private readonly stage = el("div", "bbstage");
  private readonly note = el("p", "dim");
  private readonly count = el("span", "dim");
  private readonly facts = el("div", "bbfacts dim");
  private readonly time = el("span", "bbtime dim");
  private readonly slider = el("input");
  private readonly play = button("Pause", "Space", () => this.toggle());
  private readonly big = new Canvas();
  private readonly small = new Canvas();
  private readonly wanted = new Set<string>();
  private readonly seen: IntersectionObserver;
  private drawing = false;
  private ad: GameAd | undefined;
  private loaded: Loaded | undefined;
  private scene: AdScene | undefined;
  private video: string | undefined;
  private now = 0;
  private last = 0;
  private playing = true;

  private pictures: Record<string, string> = {};

  constructor() {
    const body = el("div", "bbbody"), left = el("div", "bbleft"), main = this.viewer, play = el("div", "bbplay");
    const filter = el("input");
    filter.type = "search";
    filter.placeholder = "Filter";
    filter.title = "Every word must be in the ad's name";
    filter.value = state.filter ?? "";
    filter.addEventListener("input", () => {
      remember({ filter: filter.value });
      this.filter();
    });
    this.slider.type = "range";
    this.slider.min = "0";
    this.slider.step = "0.01";
    this.slider.title = "Time marker";
    this.slider.addEventListener("input", () => {
      this.playing = false;
      this.now = Number(this.slider.value);
      this.show();
    });
    play.append(this.play, this.slider, this.time);
    this.stage.append(this.big.canvas, this.note);
    main.append(this.shapes, this.stage, play, this.facts);
    this.editor = new AdEditor({
      post: (m) => vscode.postMessage(m),
      things: this.things,
      gameAd: (id) => this.rows.get(id)?.ad.name ?? id,
      changed: (my) => this.changed(my),
      side: state.side,
      onSide: (side) => remember({ side }),
      timeline: state.timeline,
      onTimeline: (timeline) => remember({ timeline }),
    });
    const yours = el("div", "bbtop"), theirs = el("div", "bbtop");
    yours.append(el("h2", "", "Yours"), this.newAd);
    theirs.append(el("h2", "", "The game's ads"), this.count);
    this.count.textContent = "";
    left.append(filter, yours, this.own, theirs, this.list);
    this.list.append(el("p", "dim", "Reading them. The first time takes about half a minute."));
    body.append(left, main, this.editor.body);
    root.replaceChildren(body);
    this.front();

    this.seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = (e.target as HTMLElement).dataset.ad!;
          if (e.isIntersecting) this.wanted.add(id);
          else this.wanted.delete(id);
        }
        void this.drawSmall();
      },
      { root: this.list, rootMargin: "120px" },
    );
    this.list.addEventListener("keydown", (e) => {
      const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const shown = [...this.rows.values()].filter((r) => !r.row.hidden), at = shown.findIndex((r) => r.ad === this.ad);
      const next = shown[Math.max(0, Math.min(shown.length - 1, at + step))];
      if (next) {
        next.row.focus();
        this.look(next.ad);
      }
    });
    addEventListener("keydown", (e) => {
      if (e.key !== " " || state.mine || (e.target as Element).closest("input[type=search], button")) return;
      e.preventDefault();
      this.toggle();
    });
    new ResizeObserver(() => this.fit()).observe(this.stage);
    const tick = (t: number) => {
      const passed = Math.min(0.25, (t - this.last) / 1000);
      this.last = t;
      if (this.playing && this.scene?.length && !document.hidden && !state.mine) {
        this.now = (this.now + passed) % this.scene.length;
        this.show();
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ---- the project's own ----

  /** Either the game's ad that is picked is in sight, or the project's own. */
  private front(): void {
    const own = this.mine.some((m) => m.id === state.mine);
    this.viewer.hidden = own;
    this.editor.body.hidden = !own;
    bar.replaceChildren(...(own ? this.editor.bar : [el("span", "name", this.ad?.name ?? "Ad Editor"), el("span", "meta", this.ad ? "One of the game's ads, to look at" : ""), ...(this.ad ? [this.copyIt] : [])]));
    this.mayCopy();
    for (const [id, { row }] of this.mineRows) row.classList.toggle("on", own && id === state.mine);
    if (this.ad) this.rows.get(this.ad.id)?.row.classList.toggle("on", !own);
  }
  /** The shapes of the picked ad the editor knows. Some ads have two drawings of a shape: the one shown, or the same one of the others. */
  private toCopy(): { id: AdShapeId; item: string }[] {
    const ad = this.ad, data = this.loaded?.data, at = state.shape ?? 0;
    if (!ad || !data) return [];
    const nth = ad.shapes.slice(0, at).filter((s) => s.id === ad.shapes[at]?.id).length;
    return AdShapes.flatMap(({ id }) => {
      const own = ad.shapes.filter((s) => s.id === id && data.items[s.item]), one = own[nth] ?? own[0];
      return one ? [{ id, item: one.item }] : [];
    });
  }
  private mayCopy(): void {
    const shapes = this.toCopy(), shown = this.ad?.shapes[state.shape ?? 0];
    const why = !this.project ? "Open a project first: the copy goes into it" : !this.scene ? "Not read yet" : !shapes.some((s) => s.id === shown?.id) ? "Its screen has a shape of its own, which the editor cannot make yet" : "";
    this.copyIt.disabled = !!why || this.copying;
    this.copyIt.title = why || `Make an ad of your own from this one, in your project. It moves as this shape does (${shown!.label}).`;
  }
  private copy(): void {
    const ad = this.ad, l = this.loaded, shown = ad?.shapes[state.shape ?? 0];
    if (!ad || !l || !shown || this.copying) return;
    this.copying = true;
    this.mayCopy();
    this.say("Taking it apart");
    // Large ads take a second or two: the words first.
    setTimeout(() => {
      try {
        const short = ad.name.replace(/ Animated\b.*/i, "").slice(0, 14), { painter } = this.big;
        const { ad: own, cuts, left } = copyAd(l.data, ad.name, this.toCopy(), shown.id as AdShapeId, (x) => painter.textSize(x.value, fontKey(x.family, x.weight), x.size), `${short}_`);
        vscode.postMessage({ type: "copy", of: ad.id, ad: own, cuts, left });
      } catch (e) {
        this.copied();
        this.say(`This ad cannot be copied: ${reason(e)}`);
      }
    }, 30);
  }
  private copied(): void {
    this.copying = false;
    this.say("");
    this.mayCopy();
  }
  /** One of the game's, picked by hand. */
  private look(ad: GameAd): void {
    this.leave();
    this.pick(ad);
    this.front();
    this.fit();
  }
  private leave(): void {
    if (!state.mine) return;
    this.editor.show(undefined);
    remember({ mine: undefined });
  }
  private open(id: string, shape?: AdShapeId): void {
    const my = this.mine.find((m) => m.id === id);
    if (!my) return;
    remember({ mine: id });
    this.front();
    this.editor.show(my, shape);
    this.filter();
  }
  takeMine(m: Extract<ToAdPage, { type: "mine" }>): void {
    if (this.project !== m.project) {
      this.things.forget();
      this.editor.show(undefined);
    }
    this.project = m.project;
    this.editor.setRad(m.rad);
    // What is open here is newer than what the project had a moment ago.
    const open = this.editor.id, now = this.mine.find((x) => x.id === open);
    this.mine = m.ads.map((a) => (a.id === open && now ? now : a));
    if (open && !this.mine.some((x) => x.id === open)) this.editor.show(undefined);
    this.newAd.disabled = !m.project;
    this.drawMine(m.unread);
    if (state.mine && this.mine.some((x) => x.id === state.mine)) this.open(state.mine, state.mineShape);
    else if (m.project && state.mine) {
      remember({ mine: undefined });
      this.front();
      this.fit();
    } else this.front();
  }
  private drawMine(unread: string[]): void {
    this.mineRows.clear();
    this.own.replaceChildren(
      ...this.mine.map((m) => {
        const row = button("", `source/ads/${m.id}.redcode-ad.json`, () => this.open(m.id), "bbrow"), picture = el("canvas"), name = el("span", "", m.ad.name);
        [picture.width, picture.height] = [Small.w, Small.h];
        row.append(picture, name);
        this.mineRows.set(m.id, { row, picture, name });
        return row;
      }),
      ...unread.map((text) => el("p", "warn", text)),
    );
    if (!this.project) this.own.append(el("p", "dim", "Open a project to make ads of your own."), button("New Project", "A new WolvenKit project", () => vscode.postMessage({ type: "newProject" })));
    else if (!this.mine.length && !unread.length) this.own.append(el("p", "dim", "None yet."));
    this.filter();
    this.smallSoon();
  }
  private changed(my: MyAd): void {
    const at = this.mine.findIndex((m) => m.id === my.id), row = this.mineRows.get(my.id);
    if (at >= 0) this.mine[at] = my;
    if (row) row.name.textContent = my.ad.name;
    this.smallSoon();
  }
  private fresh(): void {
    this.editor.fresh();
    this.smallSoon();
  }
  /** The small pictures of one's own, a moment after the last change. */
  private smallSoon(): void {
    clearTimeout(this.smallFrame);
    this.smallFrame = window.setTimeout(() => {
      for (const m of this.mine) {
        const row = this.mineRows.get(m.id);
        if (row) this.editor.small(m.ad, row.picture);
      }
    }, 300);
  }
  take(m: ToAdPage): void {
    switch (m.type) {
      case "mine":
        return this.takeMine(m);
      case "made":
        return this.open(m.id);
      case "state": {
        const my = this.mine.find((x) => x.id === m.id);
        if (this.editor.id === m.id) this.editor.told(m.applied, m.made);
        else if (my) Object.assign(my, { applied: m.applied, made: m.made });
        return;
      }
      case "copied":
        return this.copied();
      case "busy":
        return this.editor.setBusy(m.on);
      case "chosen":
        return this.editor.chosen(m.file, m.name, m.w, m.h);
      case "chosenVideo":
        return this.editor.chosenVideo(m);
      case "instead":
        return this.editor.instead(m.id, m.list);
      case "screens":
        if (this.editor.id !== m.id) this.open(m.id);
        return this.editor.addScreens(m.id, m.add);
      case "ownPicture":
      case "noPicture":
      case "ownVideo":
      case "fonts":
        return void this.things.take(m).catch((e: unknown) => vscode.postMessage({ type: "log", text: reason(e) }));
    }
  }

  /** Pictures and videos let go over the page, for the ad in sight. It learns their names and bytes, not where they lie. */
  async drop(files: readonly File[]): Promise<void> {
    if (!this.editor.id) return;
    for (const f of files) {
      if (!/\.(mp4|m4v|bk2|png|jpe?g|bmp|tga|dds|tiff?)$/i.test(f.name)) this.editor.say(`${f.name} is not a picture or a video that can be added`);
      else if (f.size > 1024 ** 3) this.editor.say(`${f.name} is large. Add it with Video instead`);
      else {
        this.editor.dropping();
        vscode.postMessage({ type: "dropped", name: f.name, bytes: await f.arrayBuffer() });
      }
    }
  }

  // ---- the game's ----

  /** The game's ads came: their rows, and the one that was picked before. */
  fill(ads: GameAd[], pictures: Record<string, string>): void {
    this.pictures = pictures;
    this.rows.clear();
    this.list.replaceChildren();
    for (const ad of ads) {
      const row = button("", ad.file, () => this.look(ad), "bbrow"), picture = el("canvas");
      picture.width = Small.w;
      picture.height = Small.h;
      row.dataset.ad = ad.id;
      row.append(picture, el("span", "", ad.name));
      this.rows.set(ad.id, { row, picture, ad });
      this.list.append(row);
      const known = pictures[ad.id];
      if (known) this.paste(picture, known);
      else this.seen.observe(row);
    }
    this.filter();
    const first = this.rows.get(state.ad ?? "")?.ad ?? ads.find((a) => /animated/i.test(a.id)) ?? ads[0];
    if (first) {
      this.pick(first, state.shape);
      this.rows.get(first.id)!.row.scrollIntoView({ block: "center" });
    }
    this.front();
    // The names of the ads it takes the place of.
    this.editor.fresh();
  }
  /** Why the game's ads cannot be read. One's own can still be made. */
  noGame(text: string): void {
    this.list.replaceChildren(el("p", "warn", text));
  }

  private filter(): void {
    const words = (state.filter ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const { row, ad } of this.rows.values()) {
      const name = `${ad.name} ${ad.id}`.toLowerCase();
      row.hidden = !words.every((w) => name.includes(w));
      if (!row.hidden) shown++;
    }
    for (const m of this.mine) {
      const row = this.mineRows.get(m.id)?.row;
      // The open one stays in sight: a new ad's name has none of the words.
      if (row) row.hidden = m.id !== this.editor.id && !words.every((w) => `${m.ad.name} ${m.id}`.toLowerCase().includes(w));
    }
    if (this.rows.size) this.count.textContent = words.length ? `${shown} of ${this.rows.size}, filtered` : `${this.rows.size}`;
  }

  private paste(canvas: HTMLCanvasElement, url: string): void {
    const img = new Image();
    img.onload = () => canvas.getContext("2d")!.drawImage(img, 0, 0);
    img.src = url;
  }

  /** The list's pictures, one at a time, for the rows in sight. */
  private async drawSmall(): Promise<void> {
    if (this.drawing) return;
    this.drawing = true;
    try {
      for (;;) {
        const id = [...this.wanted].find((w) => !this.rows.get(w)!.row.hidden);
        if (!id) return;
        this.wanted.delete(id);
        const { row, picture, ad } = this.rows.get(id)!;
        this.seen.unobserve(row);
        try {
          const l = await file(ad.file), scene = new AdScene(l.data, (ad.shapes.find((s) => s.id === "16x9") ?? ad.shapes[0]!).item);
          const k = Math.min(Small.w / scene.w, Small.h / scene.h), { canvas, painter } = this.small;
          canvas.width = Math.max(1, Math.round(scene.w * k));
          canvas.height = Math.max(1, Math.round(scene.h * k));
          this.small.use(l);
          painter.draw(scene, scene.still);
          const g = picture.getContext("2d")!;
          g.fillStyle = "#000";
          g.fillRect(0, 0, Small.w, Small.h);
          g.drawImage(canvas, (Small.w - canvas.width) / 2, (Small.h - canvas.height) / 2);
          this.pictures[id] = picture.toDataURL("image/webp", 0.85);
          vscode.postMessage({ type: "picture", id, url: this.pictures[id]! });
        } catch (e) {
          row.title = `${ad.file}\n${reason(e)}`;
        }
      }
    } finally {
      this.drawing = false;
    }
  }

  private pick(ad: GameAd, shape?: number): void {
    if (this.ad === ad) return;
    if (this.ad) this.rows.get(this.ad.id)!.row.classList.remove("on");
    this.rows.get(ad.id)!.row.classList.add("on");
    // The same shape as before, where this ad has it.
    const before = this.ad?.shapes[state.shape ?? 0]?.id;
    this.ad = ad;
    const same = ad.shapes.findIndex((s) => s.id === before);
    const at = shape !== undefined && ad.shapes[shape] ? shape : same >= 0 ? same : Math.max(0, ad.shapes.findIndex((s) => s.id === "16x9"));
    remember({ ad: ad.id, shape: at });
    this.say("Reading");
    this.shapes.replaceChildren(
      ...ad.shapes.map((s, i) => {
        const n = ad.shapes.slice(0, i).filter((x) => x.id === s.id).length;
        return button(n ? `${s.label} (${n + 1})` : s.label, s.item, () => this.shape(i));
      }),
    );
    const lists = ad.lists ? `In ${ad.lists === 1 ? "one of the game's lists" : `${ad.lists} of the game's lists`}` : "Only on screens that ask for it";
    this.facts.replaceChildren(el("span", "", lists), el("span", "", ad.file), button("Open File", "Open the ad's file in REDcode", () => vscode.postMessage({ type: "open", file: ad.file })));
    file(ad.file).then(
      (l) => {
        if (this.ad !== ad) return;
        this.loaded = l;
        this.big.use(l);
        this.shape(at);
      },
      (e: unknown) => this.ad === ad && this.fail(`This ad cannot be read: ${reason(e)}`),
    );
  }

  private shape(i: number): void {
    const s = this.ad?.shapes[i];
    if (!s || !this.loaded) return;
    remember({ shape: i });
    [...this.shapes.children].forEach((b, n) => b.classList.toggle("on", n === i));
    try {
      this.scene = new AdScene(this.loaded.data, s.item);
    } catch (e) {
      return this.fail(reason(e));
    }
    this.video = this.scene.video;
    const moves = this.scene.length > 0;
    this.now = this.playing ? 0 : Math.min(this.now, this.scene.length);
    this.slider.max = String(this.scene.length);
    this.play.hidden = this.slider.hidden = !moves;
    this.mayCopy();
    this.say("");
    this.fit();
  }

  private say(text: string): void {
    this.note.textContent = text;
    this.note.hidden = !text;
  }
  private fail(text: string): void {
    this.scene = undefined;
    this.big.canvas.hidden = true;
    this.play.hidden = this.slider.hidden = true;
    this.time.textContent = "";
    this.say(text);
  }

  private toggle(): void {
    if (!this.scene?.length) return;
    this.playing = !this.playing;
    this.show();
  }

  private fit(): void {
    if (!this.scene) return;
    const { canvas } = this.big, { clientWidth: w, clientHeight: h } = this.stage;
    if (!w || !h) return;
    const k = Math.min((w - 2) / this.scene.w, (h - 2) / this.scene.h), dots = Math.min(devicePixelRatio, 2);
    canvas.hidden = false;
    canvas.style.width = `${Math.floor(this.scene.w * k)}px`;
    canvas.style.height = `${Math.floor(this.scene.h * k)}px`;
    canvas.width = Math.max(1, Math.round(this.scene.w * k * dots));
    canvas.height = Math.max(1, Math.round(this.scene.h * k * dots));
    this.show();
  }

  private show(): void {
    if (!this.scene) return;
    this.big.painter.draw(this.scene, this.now);
    this.play.textContent = this.playing ? "Pause" : "Play";
    this.slider.value = String(this.now);
    this.time.textContent = this.scene.length ? `${this.now.toFixed(1)} / ${this.scene.length.toFixed(1)} s` : this.video ? `A video, not played here: ${this.video.split("\\").pop()}` : "Does not move";
  }

  /** For the checks outside VS Code. */
  still(id: string, shape: number, t: number): void {
    this.playing = false;
    this.now = t;
    this.pick(this.rows.get(id)!.ad, shape);
  }
}

let page: Page | undefined;
try {
  page = (window as unknown as { ads: Page }).ads = new Page();
} catch (x) {
  root.replaceChildren(el("div", "bbsay", reason(x)));
}
addEventListener("message", (e: MessageEvent<ToAdPage>) => {
  const m = e.data;
  switch (m.type) {
    case "ads":
      return page?.fill(m.ads, m.pictures);
    case "file":
      asked.get(m.file)?.forEach((w) => w.done(m));
      return void asked.delete(m.file);
    case "failed":
      asked.get(m.file)?.forEach((w) => w.failed(new Error(m.text)));
      return void asked.delete(m.file);
    case "say":
      return page?.noGame(m.text);
    default:
      return page?.take(m);
  }
});
document.addEventListener("dragover", (e) => {
  if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
});
document.addEventListener("drop", (e) => {
  const files = [...(e.dataTransfer?.files ?? [])];
  if (!files.length) return;
  e.preventDefault();
  void page?.drop(files);
});
vscode.postMessage({ type: "ready" });
