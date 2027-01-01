// Making an ad of one's own (docs/design/ad-editor.md, AD2 and AD3): the picture with its layers to move, size and turn, the
// shapes, the timeline under it (webview/adTimeline.ts), and the settings beside it. The host (src/adView.ts) keeps the ad in the project; the picture is
// drawn by the same code as the game's own ads, from the same description the game's files are written from.

import { freeId, showsNowhere, type AdWhere } from "../src/adClean";
import { adIn, AdFonts, AdGroups, AdShapes, changeIn, layerAt, lengthIn, placeIn, repeats, setOwnTime, shapeSize, tooLargeIn, type Ad, type AdClip, type AdEase, type AdLayer, type AdLook, type AdMove, type AdPlace, type AdScreen, type AdShapeId, type LayerState } from "../src/ads";
import { fontKey, type FromAdPage, type MyAd } from "../src/adTypes";
import type { Rgb } from "../src/inkWrite";
import { OwnCanvas, type OwnThings } from "./adOwn";
import { covers, inside, linesFor, moved, regrown, sized, tidy, turnedTo, type Hold, type Lines, type Spot } from "./adPlace";
import { addMove, angleOf, clipIn, clipUpTo, EaseWords, freeClip, Grid, heldUntil, KindWords, Least, moves, placeFor, seenAt, setAngle, setFade, setLength, sizeBar, tidyTime, valueFor, valueNow, type NewMove } from "./adTime";
import { AdTimeline, trackHeight } from "./adTimeline";
import { button } from "./bbKit";
import { el, sideSplitter } from "./viewerKit";

export interface EditorHost {
  post(m: FromAdPage): void;
  things: OwnThings;
  /** The game's name for one of its ads. */
  gameAd(id: string): string;
  /** The ad changed: its row in the list may look or be called different. */
  changed(my: MyAd): void;
  side?: number;
  onSide(width: number | undefined): void;
  timeline?: number;
  onTimeline(height: number): void;
  /**
   * It edits a card of the start (webview/startup.ts): one shape, played once, and no screen in the city. The list the card
   * is in keeps the steps of Undo, with everything else in it.
   */
  card?: {
    /** A step begins: how things are now can be gone back to. */
    step(): void;
    undo(back: boolean): void;
    /** What the settings of the whole card end with. */
    more(): HTMLElement[];
  };
}
type TextLayer = Extract<AdLayer, { kind: "text" }>;
interface Whole {
  ad: Ad;
  where: AdWhere;
}

const hex = (c: Rgb): string => `#${[c[0], c[1], c[2]].map((n) => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, "0")).join("")}`;
const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as unknown as Rgb;
const near = (n: number, a: number, z: number) => Math.max(a, Math.min(z, n));
const Holds: Hold[] = [{ x: -1, y: -1 }, { x: 0, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: -1, y: 1 }, { x: -1, y: 0 }];
const KindNames: Record<AdLook["kind"], string> = { picture: "Picture", video: "Video", text: "Text", box: "Box", gradient: "Gradient" };
/** How near a line pulls, in the window's pixels. */
const Pull = 6;
const LineHeight = 1.276;
/** What a drag in the picture changes: the layer's own place, or how far one of its clips takes it. */
interface Grip {
  from: AdPlace;
  /** The clip's kind, when it goes into one. */
  clip?: "slide" | "grow" | "turn";
  put(seen: AdPlace): void;
}

export class AdEditor {
  readonly body = el("div", "meshbody bbedit");
  readonly bar: HTMLElement[];
  private readonly name = el("span", "name");
  private readonly status = el("span", "dim");
  private readonly applyButton = button("Apply", "Make the ad's files for the game in the project. Pack and install as always", () => this.host.post({ type: "apply", id: this.flush() }), "main");
  private readonly outButton = button("Take Out", "Take the ad's files for the game out of the project. The ad stays", () => this.host.post({ type: "takeOut", id: this.flush() }));
  private readonly shapes = el("div", "bbshapes");
  private readonly stage = el("div", "bbroom");
  private readonly screen = el("div", "bbscreen");
  private readonly marks = el("div", "bbmarks");
  private readonly grid = el("div", "bbgrid");
  private readonly rows = el("div", "bblayers");
  private readonly others = button("", "", () => {
    this.withOthers = !this.withOthers;
    this.drawRows();
    this.timeline.draw();
  }, "bbothers");
  /** The tracks of layers that are not in this shape show too. */
  private withOthers = false;
  private readonly nothing = el("p", "dim", "");
  private readonly timeline: AdTimeline;
  private readonly side = el("div", "meshside bbside");
  private readonly main: OwnCanvas;
  private readonly other: OwnCanvas;
  private my: MyAd | undefined;
  private shape: AdShapeId = "16x9";
  private all = false;
  private picked: string | undefined;
  private clip: string | undefined;
  /** The moment the picture shows, in seconds. */
  private time = 0;
  /** While it plays: when the last frame was drawn. */
  private played: number | undefined;
  private recording = false;
  private undo: string[] = [];
  private redo: string[] = [];
  private lastKind = "";
  private waiting = 0;
  private busy = false;
  private frame = 0;
  private k = 1;
  private lines: Lines = { x: [], y: [] };
  private copied: { layer: AdLayer } | { clip: AdClip } | undefined;
  /** The numbers of the picked layer's place, filled again while it is dragged. */
  private placeFields: (() => void) | undefined;
  /** RAD Video Tools are on this PC. */
  private rad = true;
  /** Where a chosen picture or video goes: into this layer, else it becomes a new one. */
  private swap: string | undefined;

  constructor(private readonly host: EditorHost) {
    this.main = new OwnCanvas(host.things);
    this.other = new OwnCanvas(host.things);
    host.things.onFrame = () => this.my && this.paint();
    this.nothing.textContent = `Nothing in it yet. Add a picture, ${host.card ? "" : "a video, "}a text, a box or a gradient.`;
    this.bar = [this.name, el("span", "spacer"), this.status, button("Delete", "Delete this ad", () => this.host.post({ type: "delete", id: this.flush() })), this.outButton, this.applyButton];
    const main = el("div", "bbmain"), add = el("div", "bbadd");
    add.append(
      el("span", "dim", "Add"),
      button("Picture", "One or more pictures from the PC", () => this.choose()),
      ...(host.card ? [] : [button("Video", "An MP4 from the PC, or a Bink video (.bk2). It has no sound on a billboard", () => this.chooseVideo())]),
      button("Text", "Words in one of the game's fonts", () => this.add({ kind: "text", text: "TEXT", font: AdFonts[0].path, style: "Bold", size: 100, align: "Center" })),
      button("Box", "A rectangle in one color", () => this.add({ kind: "box" })),
      button("Gradient", "One color running into another", () => this.add({ kind: "gradient", to: [0.1, 0.05, 0.3], angle: 0 })),
    );
    this.screen.append(this.main.canvas, this.marks);
    this.stage.append(this.screen, this.grid);
    this.stage.tabIndex = 0;
    this.timeline = new AdTimeline(
      {
        ad: () => (this.my ? this.ad : undefined),
        shows: (l) => this.hasRow(l),
        now: () => (this.time > this.ad.length ? this.time % this.ad.length : this.time),
        clock: () => ({ at: this.time, of: this.length }),
        seek: (t) => this.seek(t),
        playing: () => this.played !== undefined,
        play: (on) => this.play(on),
        picked: () => ({ layer: this.picked, clip: this.clip }),
        pick: (layer, clip) => this.pick(layer, clip),
        change: (kind, make) => this.change(kind, (x) => make(x.ad)),
        settled: () => {
          this.lastKind = "";
          this.drawSide();
        },
        add: (move, at) => this.addMove(move, at),
        remove: () => this.removeClip(),
        recording: () => this.recording,
        record: (on) => {
          this.recording = on;
          this.play(false);
          this.stage.classList.toggle("rec", on);
          this.timeline.draw();
        },
        height: host.timeline,
        onHeight: (h) => host.onTimeline(h),
      },
      this.rows,
    );
    main.append(...(host.card ? [] : [this.shapes]), this.stage, add, this.nothing, this.timeline.box);
    this.body.append(main, this.side);
    sideSplitter(this.body, this.side, { view: "ads", name: "Settings", width: host.side, onWidth: (w) => host.onSide(w) });
    this.stage.addEventListener("pointerdown", (e) => this.press(e));
    this.stage.addEventListener("dblclick", () => this.side.querySelector<HTMLElement>("textarea")?.focus());
    this.rows.addEventListener("pointerdown", (e) => this.dragRow(e));
    new ResizeObserver(() => this.fit()).observe(this.stage);
    document.addEventListener("keydown", (e) => this.key(e));
  }

  // ---- what it shows ----

  get id(): string | undefined {
    return this.my?.id;
  }
  show(my: MyAd | undefined, shape?: AdShapeId): void {
    if (this.my?.id === my?.id && my) return;
    this.save(true);
    this.my = my;
    this.undo = [];
    this.redo = [];
    this.picked = undefined;
    this.clip = undefined;
    this.all = false;
    this.lastKind = "";
    this.play(false);
    if (!my) return;
    this.shape = shape && my.ad.shapes.includes(shape) ? shape : my.ad.shape;
    // One that moves is all there somewhere in its middle, rarely at its start.
    this.time = moves(this.ad) ? tidyTime(this.ad.length / 2) : 0;
    this.timeline.fit();
    this.drawAll();
    // An ad from elsewhere, or one closed before its font came.
    this.refit();
  }
  /** The same ad as it was before, or after, a step of Undo that the list keeps. */
  renew(ad: Ad): void {
    if (!this.my) return;
    this.lastKind = "";
    this.my.ad = ad;
    this.time = Math.min(this.time, this.length);
    this.drawAll();
  }
  /** Picks a layer to be worked on: a text's words have the keyboard. */
  work(layer: string): void {
    this.pick(layer);
    const words = this.side.querySelector("textarea");
    words?.focus();
    words?.select();
  }
  /** Something else was changed: typing on in the same box is a new step of Undo. */
  fence(): void {
    this.lastKind = "";
  }
  /** The card has another place in its list, which its settings may speak of. */
  moved(): void {
    const had = this.side.contains(document.activeElement) ? document.activeElement!.textContent : undefined;
    this.drawSide();
    if (had) [...this.side.querySelectorAll("button")].find((b) => b.textContent === had)?.focus({ preventScroll: true });
  }
  told(applied: boolean, made: boolean, updated?: true): void {
    if (!this.my) return;
    this.my.updated = updated;
    this.my.applied = applied && !this.waiting;
    this.my.made = made;
    this.drawBar();
  }
  setBusy(on: boolean): void {
    this.busy = on;
    this.drawBar();
  }
  /** A picture or a font came. */
  fresh(): void {
    if (!this.my) return;
    // Texts typed while their font was still on the way were measured in another.
    this.refit();
    this.paint();
    if (!this.side.contains(document.activeElement)) this.drawSide();
    else this.placeFields?.();
  }
  chosen(file: string, name: string, w: number, h: number): void {
    const swap = this.swap, title = name.replace(/\.\w+$/, "");
    this.swap = undefined;
    if (swap && this.my?.ad.layers.some((l) => l.id === swap && l.kind === "picture"))
      return this.change("swap", ({ ad }) => {
        const l = ad.layers.find((x) => x.id === swap)!;
        if (l.kind !== "picture") return;
        // As wide as before; the height follows the new picture's form.
        const form = (p: AdPlace): AdPlace => ({ ...p, h: (p.w * h) / w });
        Object.assign(l, { file, name: title, place: form(l.place), ...(l.places ? { places: Object.fromEntries(Object.entries(l.places).map(([s, p]) => [s, form(p)])) } : {}) });
      }, true);
    const [sw, sh] = shapeSize(this.shape), k = Math.min(1, (sw * 0.8) / w, (sh * 0.8) / h);
    this.add({ kind: "picture", file }, { w: w * k, h: h * k }, title);
  }
  chosenVideo(v: { file: string; name: string; w: number; h: number; long: number }): void {
    const swap = this.swap, name = v.name.replace(/\.\w+$/, ""), { file, long } = v;
    this.swap = undefined;
    if (swap && this.my?.ad.layers.some((l) => l.id === swap && l.kind === "video"))
      return this.edit("swap", (l) => {
        if (l.kind !== "video") return;
        const form = (p: AdPlace): AdPlace => ({ ...p, h: (p.w * v.h) / v.w });
        Object.assign(l, { file, long, name, place: form(l.place), ...(l.places ? { places: Object.fromEntries(Object.entries(l.places).map(([s, p]) => [s, form(p)])) } : {}) });
      }, true, swap);
    if (!this.my) return;
    const [sw, sh] = shapeSize(this.my.ad.shape), k = Math.min(sw / v.w, sh / v.h), first = !this.my.ad.layers.length;
    this.add({ kind: "video", file, long }, { w: v.w * k, h: v.h * k }, name, first ? long : undefined);
  }
  /** Something let go over the page is a new layer, whatever was asked for before. */
  dropping(): void {
    this.swap = undefined;
  }
  /** A word in the bar, until the next change. */
  say(text: string): void {
    this.status.textContent = text;
  }
  setRad(on: boolean): void {
    if (this.rad === on) return;
    this.rad = on;
    if (this.my && this.layer?.kind === "video") this.drawSide();
  }
  instead(id: string, list: AdWhere["instead"]): void {
    if (id === this.my?.id) this.change("instead", (x) => (x.where.instead = list), true);
  }
  /** Screens of the city for this ad alone. */
  addScreens(id: string, add: readonly AdScreen[]): void {
    const now = this.my?.where.screens ?? [], fresh = add.filter((s) => !now.some((o) => o.sector === s.sector && o.entry === s.entry));
    if (id === this.my?.id && fresh.length) this.change("screens", (x) => (x.where.screens = [...now, ...fresh]), true);
  }

  // ---- changes ----

  private get now(): Whole {
    return { ad: this.my!.ad, where: this.my!.where };
  }
  private viewed: { of?: Ad; shape?: AdShapeId; view?: Ad } = {};
  /** The ad as it runs in the shape in sight. What is changed goes through `change`. */
  private get ad(): Ad {
    const of = this.my!.ad;
    if (this.viewed.of !== of || this.viewed.shape !== this.shape) this.viewed = { of, shape: this.shape, view: adIn(of, this.shape) };
    return this.viewed.view!;
  }
  /** How long it plays: with all shapes in sight, as long as the longest. */
  private get length(): number {
    const { ad } = this.my!;
    return this.all ? Math.max(...ad.shapes.map((s) => lengthIn(ad, s))) : this.ad.length;
  }
  private get layer(): AdLayer | undefined {
    return this.my && this.ad.layers.find((l) => l.id === this.picked);
  }
  /** The picked layer with its times in every shape, to be copied. */
  private get whole(): AdLayer | undefined {
    return this.my?.ad.layers.find((l) => l.id === this.picked);
  }
  /** One change. A drag, or one field typed in, is one step of Undo. `all`: also the panel beside it. */
  private change(kind: string, make: (x: Whole) => void, all = false): void {
    if (!this.my) return;
    const old = JSON.stringify(this.now), x = JSON.parse(old) as Whole;
    changeIn(x.ad, this.shape, (ad) => {
      const y = { ad, where: x.where };
      make(y);
      x.where = y.where;
    });
    if (JSON.stringify(x) === old) return;
    const goesOn = kind.startsWith("field:") || kind.startsWith("drag:");
    if (!goesOn || kind !== this.lastKind) this.host.card ? this.host.card.step() : this.undo.push(old);
    // A copy of a large ad of the game's is a few MB.
    for (let size = this.undo.reduce((n, u) => n + u.length, 0); this.undo.length > 300 || (size > 60e6 && this.undo.length > 1); ) size -= this.undo.shift()!.length;
    this.lastKind = kind;
    this.redo = [];
    this.take(x, all);
  }
  private take(x: Whole, all: boolean): void {
    Object.assign(this.my!, x, { applied: false });
    this.save();
    if (!this.my!.ad.shapes.includes(this.shape)) this.shape = this.my!.ad.shape;
    if (all) this.drawAll();
    else {
      this.drawBar();
      this.paint();
      this.placeFields?.();
    }
    this.time = Math.min(this.time, this.length);
    this.timeline.draw();
    this.host.changed(this.my!);
  }
  private step(from: string[], to: string[]): void {
    if (this.host.card) return this.host.card.undo(from === this.undo);
    const x = from.pop();
    if (!x || !this.my) return;
    to.push(JSON.stringify(this.now));
    this.lastKind = "";
    this.take(JSON.parse(x) as Whole, true);
  }
  private save(now = false): void {
    // A card's list keeps it at once.
    if (this.host.card || !this.my || (now && !this.waiting)) return;
    clearTimeout(this.waiting);
    const { id } = this.my;
    const send = () => {
      this.waiting = 0;
      if (this.my?.id === id) this.host.post({ type: "keep", id, ad: this.my.ad, where: this.my.where });
    };
    if (now) send();
    else this.waiting = window.setTimeout(send, 250);
  }
  /** What was changed a moment ago goes first. */
  private flush(): string {
    this.save(true);
    return this.my!.id;
  }
  /** Changes the picked layer. */
  private edit(kind: string, make: (l: AdLayer, ad: Ad) => void, all = false, id = this.picked): void {
    this.change(kind, ({ ad }) => {
      const l = ad.layers.find((x) => x.id === id);
      if (l) make(l, ad);
    }, all);
  }

  private choose(swap?: string): void {
    this.swap = swap;
    this.host.post({ type: "choosePicture" });
  }
  private chooseVideo(swap?: string): void {
    this.swap = swap;
    this.host.post({ type: "chooseVideo" });
  }
  /** `long`: the ad becomes as long as this. */
  private add(look: AdLook, size?: { w: number; h: number }, name = "", long?: number): void {
    if (!this.my) return;
    this.all = false;
    const { ad } = this.my, id = freeId(ad.layers, "l"), [w, h] = shapeSize(ad.shape);
    let full = look.kind === "gradient";
    const s = size ?? (full ? { w, h } : { w: w * 0.4, h: h * 0.3 });
    // A new thing is made in the ad's own shape, whichever is in sight: the others follow it.
    const k = Math.min(1, w / s.w, h / s.h);
    const l = { ...look, id, name, color: look.kind === "box" ? [1, 0.85, 0.1] : look.kind === "gradient" ? [0.02, 0.03, 0.1] : [1, 1, 1], opacity: 1, start: 0, end: ad.length, fadeIn: 0, fadeOut: 0, clips: [], place: { x: w / 2, y: h / 2, w: s.w * k, h: s.h * k, turn: 0 } } as AdLayer;
    if (l.kind === "text") this.measure(l, true);
    if (l.kind === "video") full = covers(l.place, w, h);
    this.picked = id;
    this.clip = undefined;
    this.change("add", (x) => {
      // What fills the screen goes behind the rest.
      if (full) {
        // Not behind one that hides it whole, or a video that was just added would not be seen.
        const over = l.kind === "video" ? x.ad.layers.findIndex((o) => !o.hidden && o.kind !== "text" && covers(o.place, w, h)) : -1;
        x.ad.layers.splice(over < 0 ? x.ad.layers.length : over, 0, l);
      }
      else x.ad.layers.unshift(l);
      if (long) setLength(x.ad, long);
    }, true);
  }
  private remove(): void {
    const id = this.picked;
    if (!id) return;
    this.picked = undefined;
    this.clip = undefined;
    this.change("remove", (x) => (x.ad.layers = x.ad.layers.filter((l) => l.id !== id)), true);
  }
  private paste(from: AdLayer | undefined): void {
    if (!from || !this.my) return;
    const l = structuredClone(from), at = this.my.ad.layers.findIndex((x) => x.id === from.id);
    l.id = freeId(this.my.ad.layers, "l");
    if (at >= 0) for (const p of [l.place, ...Object.values(l.places ?? {})]) if (!covers(p, ...shapeSize(this.my.ad.shape))) Object.assign(p, { x: p.x + 20, y: p.y + 20 });
    this.picked = l.id;
    this.clip = undefined;
    this.change("paste", (x) => void x.ad.layers.splice(Math.max(0, at), 0, l), true);
  }

  // ---- time ----

  private seek(t: number): void {
    this.time = near(t, 0, this.length);
    this.paint();
    this.timeline.draw();
  }
  private play(on: boolean): void {
    if (on === (this.played !== undefined)) return;
    if (!on) {
      this.played = undefined;
      this.time = tidyTime(this.time);
    } else {
      if (this.time >= this.length - 0.01) this.time = 0;
      this.played = performance.now();
      const next = (at: number) => {
        // Out of sight or closed: it would play for nobody.
        if (this.played === undefined) return;
        if (!this.my || !this.body.offsetWidth) return this.play(false);
        const t = this.time + Math.max(0, Math.min(0.25, (at - this.played) / 1000));
        // An ad goes round, as in the city; a card stands at its end.
        if (this.host.card && t >= this.length) {
          this.time = this.length;
          return this.play(false);
        }
        this.time = t % this.length;
        this.played = at;
        this.drawNow();
        this.timeline.draw();
        requestAnimationFrame(next);
      };
      requestAnimationFrame(next);
    }
    if (!this.my) return;
    this.paint();
    this.timeline.draw();
  }
  private addMove(m: NewMove, at = this.time): void {
    let made = "";
    this.play(false);
    this.edit("move", (l, ad) => {
      // The first move brings a way back to the start: without one the picture would jump there.
      if (!this.host.card && !ad.loop && ad.layers.every((o) => !o.clips.length)) ad.loop = Math.min(1, ad.length / 2);
      made = this.clip = addMove(ad, l, m, at);
    }, true);
    if (made) this.timeline.canvas.focus({ preventScroll: true });
  }
  private removeClip(): void {
    const id = this.clip;
    if (!id) return;
    this.clip = undefined;
    this.edit("remove clip", (l) => (l.clips = l.clips.filter((c) => c.id !== id)), true);
  }
  private pasteClip(from: AdClip): void {
    if (!this.layer || (this.layer.kind === "gradient" && from.kind === "color")) return;
    this.edit("paste clip", (l, ad) => {
      const long = Math.min(from.end - from.start, ad.length), start = tidyTime(near(this.time, 0, ad.length - long));
      l.clips.push({ ...structuredClone(from), id: (this.clip = freeClip(l)), start, end: tidyTime(start + long) });
      setAngle(l, from.kind, angleOf(l, from.kind));
    }, true);
  }

  /** A text's box is as large as its letters. Without its font it waits: `fresh` measures again. */
  private measure(l: TextLayer, middle = false): void {
    this.host.things.font(l.font, l.style);
    const size = this.main.painter.textSize(l.text || " ", fontKey(l.font, l.style), l.size), w = Math.max(4, size.w), h = Math.max(4, l.text.split("\n").length * l.size * LineHeight);
    const p = l.place;
    if (Math.abs(p.w - w) < 0.05 && Math.abs(p.h - h) < 0.05) return;
    if (middle) return void (l.place = tidy({ ...p, w, h }));
    for (const [s, o] of Object.entries(l.places ?? {})) l.places![s as AdShapeId] = tidy(regrown(o, (w * o.h) / p.h, (h * o.h) / p.h, l.align));
    l.place = { ...tidy(regrown(p, w, h, l.align)), h };
  }
  private refit(): void {
    // A copy: what is drawn is kept for as long as the ad is the same one.
    const ad = structuredClone(this.my!.ad);
    const changed = ad.layers.filter((l): l is TextLayer => l.kind === "text" && this.host.things.font(l.font, l.style)).filter((l) => {
      const was = JSON.stringify([l.place, l.places]);
      this.measure(l);
      return JSON.stringify([l.place, l.places]) !== was;
    });
    if (!changed.length) return;
    this.my!.ad = ad;
    this.save();
    if (this.host.card) this.host.changed(this.my!);
  }

  // ---- places ----

  private placeOf(l: AdLayer): AdPlace {
    return placeIn(this.my!.ad, l, this.shape);
  }
  private put(l: AdLayer, ad: Ad, place: AdPlace): void {
    const p = tidy(place);
    if (this.shape !== ad.shape) return void (l.places = { ...l.places, [this.shape]: p });
    // A text's letters grow with its box.
    if (l.kind === "text") l.size = Math.round(((l.size * place.h) / l.place.h) * 100) / 100;
    l.place = l.kind === "text" ? { ...p, h: place.h } : p;
  }
  private isIn = (l: AdLayer): boolean => !l.hidden && !l.not?.includes(this.shape);
  private state(l: AdLayer): LayerState {
    return layerAt(this.ad, l, this.shape, this.time);
  }
  /** Where a layer is seen at the time marker. */
  private seen(l: AdLayer): AdPlace {
    return seenAt(this.placeOf(l), this.state(l));
  }
  private isThere(l: AdLayer): boolean {
    return this.time >= l.start - 0.001 && this.time <= l.end + 0.001 && (this.state(l).opacity > 0.02 || l.opacity <= 0.02);
  }
  /** What can be picked in the picture now. */
  private get shown(): AdLayer[] {
    return this.ad.layers.filter((l) => this.isIn(l) && this.isThere(l));
  }

  /**
   * What a drag of this layer goes into: with Record on, a clip that ends at the time marker; else the picked clip, when it is
   * of that kind, at its end; else the layer's own place, which every moment follows.
   */
  private grip(l: AdLayer, kind: "slide" | "grow" | "turn", words: string): Grip {
    const id = l.id, own = clipIn(l, this.clip), size = shapeSize(this.shape);
    this.play(false);
    const record = this.recording && this.time > Grid / 2, into = !record && own?.kind === kind ? own.id : undefined;
    if (into) this.seek(Math.min(own!.end, heldUntil(this.ad, l, own!) || own!.end));
    const place = this.placeOf(l), state = this.state(l), from = seenAt(place, state), t = this.time;
    if (!record && !into) return { from, put: (seen) => this.edit(words, (x, ad) => this.put(x, ad, placeFor(seen, state))) };
    return {
      from,
      clip: kind,
      put: (seen) =>
        this.edit(`${words}:${kind}:${into ?? t}`, (x, ad) => {
          const c = clipIn(x, into ?? clipUpTo(ad, x, kind, t))!;
          c.to = valueFor(kind, place, seen, size);
          if (!this.host.card && !ad.loop && record) ad.loop = Math.min(1, ad.length / 2);
          this.clip = c.id;
        }),
    };
  }

  private at(e: { clientX: number; clientY: number }): Spot {
    const r = this.screen.getBoundingClientRect();
    return [(e.clientX - r.left) / this.k, (e.clientY - r.top) / this.k];
  }

  private press(e: PointerEvent): void {
    if (e.button !== 0 || this.all || !this.my) return;
    const start = this.at(e), handle = (e.target as HTMLElement).closest<HTMLElement>("[data-hold]")?.dataset.hold;
    e.preventDefault();
    this.stage.focus({ preventScroll: true });
    const top = this.shown.find((l) => inside(this.seen(l), start)), before = this.layer;
    const held = before && this.isIn(before) && (handle || inside(this.seen(before), start, 2 / this.k)) ? before : undefined;
    let l = held;
    if (!l) {
      this.pick(top?.id);
      // A background is not dragged away by the click that picks it.
      if (!top || covers(this.seen(top), ...shapeSize(this.shape))) return;
      l = top;
    }
    const id = l.id, [w, h] = shapeSize(this.shape), what = handle === "turn" ? "turn" : handle ? "grow" : "slide", layer = l;
    const hold = handle && handle !== "turn" ? Holds[Number(handle)] : undefined, kind = l.kind, formed = kind === "picture" || kind === "video";
    let grip: Grip | undefined, lines: Lines = { x: [], y: [] };
    this.lastKind = "";
    this.stage.setPointerCapture(e.pointerId);
    let went = false;
    const move = (m: PointerEvent) => {
      if (!went && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 3) return;
      went = true;
      if (!grip) {
        grip = this.grip(layer, what, `drag:${id}:${this.shape}`);
        lines = linesFor(w, h, this.shown.filter((o) => o.id !== id).map((o) => this.seen(o)));
      }
      const { from } = grip;
      const now = this.at(m), snap = m.ctrlKey || m.metaKey ? undefined : lines, pull = Pull / this.k;
      let place: AdPlace;
      this.lines = { x: [], y: [] };
      if (handle === "turn") {
        place = turnedTo(from, start, now, m.shiftKey);
        // A clip's turn goes on from where it was: 350 degrees are not 10 the other way.
        if (grip.clip) place.turn = from.turn + ((((place.turn - from.turn) % 360) + 540) % 360) - 180;
      } else if (hold && grip.clip) {
        // It grows from its middle, so the side across moves as far the other way.
        const s = sized(from, hold, start, [2 * now[0] - start[0], 2 * now[1] - start[1]], hold.x !== 0 && hold.y !== 0 && (kind === "text" || formed ? !m.shiftKey : m.shiftKey), undefined, 0);
        place = { ...s.place, x: from.x, y: from.y };
      } else {
        // A picture, a video and a text keep their form at the corners; a box does with Shift.
        const keep = kind === "text" || (formed ? !m.shiftKey : m.shiftKey);
        const s = hold ? sized(from, hold, start, now, keep && (kind === "text" || (hold.x !== 0 && hold.y !== 0)), snap, pull) : moved(from, m.shiftKey && Math.abs(now[0] - start[0]) < Math.abs(now[1] - start[1]) ? 0 : now[0] - start[0], m.shiftKey && Math.abs(now[0] - start[0]) >= Math.abs(now[1] - start[1]) ? 0 : now[1] - start[1], snap, pull);
        place = s.place;
        this.lines = s.on;
      }
      grip.put(place);
    };
    const up = () => {
      for (const n of ["pointerup", "pointercancel"] as const) this.stage.removeEventListener(n, up);
      this.stage.removeEventListener("pointermove", move);
      this.lines = { x: [], y: [] };
      this.lastKind = "";
      if (went) {
        // Record may have made a clip: the track grows by a row.
        this.drawRows();
        this.drawSide();
        this.timeline.draw();
      }
      // A click on what lies over the picked one picks that.
      else if (held && !handle && top && top !== held) this.pick(top.id);
      this.drawMarks();
    };
    this.stage.addEventListener("pointermove", move);
    for (const n of ["pointerup", "pointercancel"] as const) this.stage.addEventListener(n, up);
  }

  private pick(id: string | undefined, clip?: string): void {
    this.lastKind = "";
    if (this.picked === id && this.clip === clip) return;
    this.picked = id;
    this.clip = clip;
    if (id && this.all) {
      // One layer is worked on in one shape.
      this.all = false;
      this.drawShapes();
      this.fit();
    }
    this.drawRows();
    this.timeline.draw();
    this.drawMarks();
    this.drawSide();
  }

  private key(e: KeyboardEvent): void {
    if (!this.my || !this.body.isConnected || !this.body.offsetWidth || e.defaultPrevented) return;
    const t = e.target as HTMLElement, mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (t.closest("textarea, select, input:not([type=range], [type=color], [type=checkbox])")) return;
    const line = t === this.timeline.canvas;
    const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
    if (k === " " && !mod && !(t.closest("button, input") && !t.closest(".bbname"))) this.play(this.played === undefined);
    else if (line && !mod && !e.altKey && (k === "arrowleft" || k === "arrowright")) (this.play(false), this.seek(tidyTime((Math.round(this.time / Grid) + (k === "arrowleft" ? -1 : 1) * (e.shiftKey ? 10 : 1)) * Grid)));
    else if ((k === "home" || k === "end") && !mod && !t.matches("input")) this.seek(k === "home" ? 0 : this.length);
    else if (mod && k === "z" && !e.shiftKey) this.step(this.undo, this.redo);
    else if (mod && (k === "y" || (k === "z" && e.shiftKey))) this.step(this.redo, this.undo);
    else if (mod && k === "d" && this.layer) this.paste(this.whole);
    else if (mod && k === "c" && this.layer && !String(getSelection())) this.copied = structuredClone(clipIn(this.layer, this.clip) ? { clip: clipIn(this.layer, this.clip)! } : { layer: this.whole! });
    else if (mod && k === "v" && this.copied) "clip" in this.copied ? this.pasteClip(this.copied.clip) : this.paste(this.copied.layer);
    else if (e.altKey && this.layer && (k === "arrowup" || k === "arrowdown")) this.order(this.picked!, this.rowsShown.findIndex((l) => l.id === this.picked) + (k === "arrowup" ? -1 : 1));
    else if (arrow && !mod && !e.altKey && !line && this.layer && !this.all && !t.matches("input")) {
      const far = e.shiftKey ? 10 : 1, g = this.grip(this.layer, "slide", `drag:keys:${this.picked}:${this.shape}`);
      g.put({ ...g.from, x: g.from.x + arrow[0]! * far, y: g.from.y + arrow[1]! * far });
    } else if ((k === "delete" || k === "backspace") && this.layer && !t.matches("input")) clipIn(this.layer, this.clip) ? this.removeClip() : this.remove();
    else if (k === "escape" && this.clip) this.pick(this.picked);
    else if (k === "escape" && (this.picked || this.all)) this.all ? this.see(this.shape) : this.pick(undefined);
    else return;
    // Not VS Code's too: it would undo the last typing in another box as well, and put the cursor there.
    e.stopPropagation();
    e.preventDefault();
  }

  // ---- drawing ----

  private drawAll(): void {
    if (this.picked && !this.layer) this.picked = undefined;
    if (!clipIn(this.layer, this.clip)) this.clip = undefined;
    this.drawBar();
    this.drawShapes();
    this.drawRows();
    this.timeline.draw();
    this.drawSide();
    this.fit();
  }
  private drawBar(): void {
    const { my } = this;
    if (!my) return;
    const nowhere = showsNowhere(my.where), empty = !my.ad.layers.some((l) => !l.hidden);
    this.name.textContent = my.ad.name;
    this.status.textContent = this.busy ? "Making" : empty ? "Empty" : nowhere ? "Shows nowhere yet" : my.applied ? "In the project" : my.updated ? "Game updated" : my.made ? "Changed since Apply" : "Not applied yet";
    this.applyButton.disabled = this.busy || my.applied || nowhere || empty;
    this.outButton.disabled = this.busy || !my.made;
  }
  private drawShapes(): void {
    const { ad } = this.my!, all = button("All Shapes", "All of them at once", () => this.see(undefined), this.all ? "on" : "");
    this.shapes.replaceChildren(
      ...AdShapes.filter((s) => ad.shapes.includes(s.id)).map((s) => button(s.label, s.id === ad.shape ? "The ad's own shape: the others follow it" : ad.times?.[s.id] ? "Has its own time: times and clips changed here change only here" : "Follows the ad's own shape until you move something here", () => this.see(s.id), !this.all && s.id === this.shape ? "on" : "")),
      all,
    );
  }
  see(shape: AdShapeId | undefined): void {
    this.all = shape === undefined;
    if (shape) this.shape = shape;
    // The whole ad is in sight, and its settings beside it.
    else this.pick(undefined);
    this.lastKind = "";
    if (!clipIn(this.layer, this.clip)) this.clip = undefined;
    this.time = Math.min(this.time, this.length);
    this.drawShapes();
    this.drawRows();
    this.timeline.draw();
    this.drawSide();
    this.fit();
  }

  /** Room around the picture, for what hangs over its edge and for the handles. */
  private fit(): void {
    if (!this.my) return;
    const { clientWidth: w, clientHeight: h } = this.stage;
    this.screen.hidden = this.all;
    this.grid.hidden = !this.all;
    if (w < 40 || h < 40) return;
    const [sw, sh] = shapeSize(this.shape), room = Math.min(44, w / 8, h / 8);
    this.k = Math.min((w - 2 * room) / sw, (h - 2 * room) / sh);
    this.screen.style.width = `${sw * this.k}px`;
    this.screen.style.height = `${sh * this.k}px`;
    this.paint();
  }
  private paint(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (this.my && this.played === undefined) this.drawNow();
    });
  }
  /** The picture at the time marker. */
  private drawNow(): void {
    if (this.all) return this.drawGrid();
    this.main.draw(this.my!.ad, this.shape, shapeSize(this.shape)[0] * this.k * Math.min(devicePixelRatio, 2), this.time, this.films);
    this.drawMarks();
  }
  private get films(): "play" | "still" {
    return this.played === undefined ? "still" : "play";
  }
  private drawGrid(): void {
    const { ad } = this.my!;
    if (this.grid.childElementCount !== ad.shapes.length) this.grid.replaceChildren(...ad.shapes.map(() => el("button", "bbone")));
    ad.shapes.forEach((s, i) => {
      const b = this.grid.children[i] as HTMLButtonElement, [w, h] = shapeSize(s), k = 200 / Math.max(w, h);
      if (b.dataset.shape !== s) {
        b.dataset.shape = s;
        b.title = "Work in this shape";
        b.onclick = () => this.see(s);
        b.replaceChildren(el("canvas"), el("span", "dim", AdShapes.find((x) => x.id === s)!.label));
      }
      const c = b.firstElementChild as HTMLCanvasElement, dots = Math.min(devicePixelRatio, 2);
      const long = lengthIn(ad, s);
      this.other.draw(ad, s, w * k * dots, this.time > long ? this.time % long : this.time, this.films);
      [c.width, c.height] = [this.other.canvas.width, this.other.canvas.height];
      Object.assign(c.style, { width: `${w * k}px`, height: `${h * k}px` });
      c.getContext("2d")!.drawImage(this.other.canvas, 0, 0);
    });
  }
  /** The ad small, for the list. */
  small(ad: Ad, into: HTMLCanvasElement): void {
    const shape = ad.shape, [w, h] = shapeSize(shape), k = Math.min(into.width / w, into.height / h), g = into.getContext("2d")!;
    this.other.draw(ad, shape, w * k);
    g.fillStyle = "#000";
    g.fillRect(0, 0, into.width, into.height);
    g.drawImage(this.other.canvas, (into.width - this.other.canvas.width) / 2, (into.height - this.other.canvas.height) / 2);
  }

  /** The frame around the picked layer with its handles, and the lines it snaps to. */
  private drawMarks(): void {
    const l = this.layer, { k } = this;
    // While it plays nothing lies over the picture.
    if (!l || !this.isIn(l) || this.played !== undefined) return this.marks.replaceChildren();
    const p = this.seen(l), frame = el("div", `bbframe${this.isThere(l) ? "" : " away"}`);
    Object.assign(frame.style, { left: `${(p.x - p.w / 2) * k}px`, top: `${(p.y - p.h / 2) * k}px`, width: `${p.w * k}px`, height: `${p.h * k}px`, transform: `rotate(${p.turn}deg)` });
    Holds.forEach((o, i) => {
      // A text is sized by its corners only. A side too short for its handle has none.
      if ((!o.x || !o.y) && (l.kind === "text" || (o.x ? p.h : p.w) * k < 34)) return;
      const b = el("div", "bbhold");
      b.dataset.hold = String(i);
      Object.assign(b.style, { left: `${50 + o.x * 50}%`, top: `${50 + o.y * 50}%`, cursor: ["nwse-resize", "ns-resize", "nesw-resize", "ew-resize"][(((Math.round(p.turn / 45) + i) % 4) + 4) % 4] });
      frame.append(b);
    });
    const turn = el("div", "bbturn");
    turn.dataset.hold = "turn";
    turn.title = "Turn it. Shift: in steps of 15 degrees";
    frame.append(turn);
    const [w, h] = shapeSize(this.shape);
    const lines = [...this.lines.x.map((x) => ({ left: `${x * k}px`, top: "0", width: "1px", height: `${h * k}px` })), ...this.lines.y.map((y) => ({ left: "0", top: `${y * k}px`, width: `${w * k}px`, height: "1px" }))].map((s) => {
      const d = el("div", "bbline");
      Object.assign(d.style, s);
      return d;
    });
    this.marks.replaceChildren(...lines, frame);
  }

  // ---- the layers ----

  private title(l: AdLayer): string {
    return (l.kind === "text" ? l.text.split("\n")[0]!.trim() : "") || l.name || KindNames[l.kind];
  }
  /** A layer that is not in this shape has no track, or the game's ads would show a wall of empty ones. */
  private hasRow(l: AdLayer): boolean {
    return this.withOthers || !l.not?.includes(this.shape) || l.id === this.picked;
  }
  private get rowsShown(): AdLayer[] {
    return this.ad.layers.filter((l) => this.hasRow(l));
  }
  private drawRows(): void {
    const layers = this.rowsShown, out = this.ad.layers.filter((l) => l.not?.includes(this.shape)).length, { label } = AdShapes.find((s) => s.id === this.shape)!;
    this.nothing.hidden = this.ad.layers.length > 0;
    this.others.textContent = this.withOthers ? "Hide Others" : `${out} More`;
    this.others.title = this.withOthers ? `Only the layers that are in ${label}` : `Layers that are in other shapes and not in ${label}: show them here too`;
    this.rows.replaceChildren(
      ...layers.map((l) => {
        const row = el("div", `bblayer${l.id === this.picked ? " on" : ""}${l.hidden || l.not?.includes(this.shape) ? " off" : ""}`);
        row.dataset.id = l.id;
        // As high as its track (webview/adTimeline.ts).
        row.style.height = `${trackHeight(l)}px`;
        const eye = el("input");
        eye.type = "checkbox";
        eye.checked = !l.hidden;
        eye.title = l.hidden ? "Hidden: not in the game either" : "Untick to hide it, in the game too";
        eye.setAttribute("aria-label", `Show ${this.title(l)}`);
        eye.addEventListener("change", () => this.change("eye", ({ ad }) => {
          const x = ad.layers.find((o) => o.id === l.id)!;
          if (eye.checked) delete x.hidden;
          else x.hidden = true;
        }, true));
        const name = button(this.title(l), `${KindNames[l.kind]}. Click to pick it, drag it up to bring it to the front (Alt+Up, Alt+Down)`, () => this.pick(l.id), "bbname");
        row.append(eye, name);
        return row;
      }),
      ...(out ? [this.others] : []),
    );
  }
  /** `to`: its place among the tracks in sight. */
  private order(id: string, to: number): void {
    const rows = this.rowsShown.map((l) => l.id).filter((o) => o !== id), next = rows[Math.max(0, to)], last = rows.at(-1);
    this.change("order", ({ ad }) => {
      const at = (o: string | undefined) => ad.layers.findIndex((l) => l.id === o), [l] = ad.layers.splice(at(id), 1);
      ad.layers.splice(next ? at(next) : at(last) + 1, 0, l!);
    }, true);
    this.rows.querySelector<HTMLElement>(`[data-id="${id}"] .bbname`)?.focus();
  }
  private dragRow(e: PointerEvent): void {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".bblayer");
    if (e.button !== 0 || !row || !(e.target as HTMLElement).closest(".bbname")) return;
    const id = row.dataset.id!, rows = [...this.rows.querySelectorAll<HTMLElement>(".bblayer")], from = rows.indexOf(row);
    let to = from, went = false;
    const move = (m: PointerEvent) => {
      if (!went && Math.abs(m.clientY - e.clientY) < 5) return;
      went = true;
      const at = rows.findIndex((r) => m.clientY < r.getBoundingClientRect().top + r.offsetHeight / 2);
      to = at < 0 ? rows.length : at;
      rows.forEach((r, i) => {
        r.classList.toggle("before", i === to);
        r.classList.toggle("after", to === rows.length && i === to - 1);
      });
    };
    const up = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      for (const r of rows) r.classList.remove("before", "after");
      if (!went) return;
      if (this.picked !== id) this.clip = undefined;
      this.picked = id;
      // Its own place is taken out first.
      if (to !== from && to !== from + 1) this.order(id, to > from ? to - 1 : to);
      else this.drawAll();
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  }

  // ---- the settings ----

  private field(label: string, input: HTMLElement, title = ""): HTMLElement {
    const l = el("label", "", label);
    if (title) l.title = title;
    l.append(input);
    return l;
  }
  private number(label: string, get: () => number, set: (n: number) => void, o: { min?: number; max?: number; step?: number; title?: string; late?: boolean } = {}): { box: HTMLElement; fill(): void } {
    const i = el("input");
    i.type = "number";
    if (o.min !== undefined) i.min = String(o.min);
    if (o.max !== undefined) i.max = String(o.max);
    i.step = String(o.step ?? 1);
    const fill = () => {
      const fine = o.step && o.step < 0.1 ? 100 : 10;
      if (document.activeElement !== i) i.value = String(Math.round(get() * fine) / fine);
    };
    fill();
    // `late`: only once it is typed whole. A 15 begins as a 1, and an ad cut to one second loses its clips.
    i.addEventListener(o.late ? "change" : "input", () => {
      if (i.value !== "" && Number.isFinite(i.valueAsNumber)) set(near(i.valueAsNumber, o.min ?? -8192, o.max ?? 8192));
    });
    i.addEventListener("blur", () => {
      this.lastKind = "";
      fill();
    });
    return { box: this.field(label, i, o.title), fill };
  }
  private color(label: string, get: Rgb, set: (c: Rgb) => void, title = ""): HTMLElement {
    const i = el("input");
    i.type = "color";
    i.value = hex(get);
    i.addEventListener("input", () => set(rgb(i.value)));
    i.addEventListener("change", () => (this.lastKind = ""));
    return this.field(label, i, title);
  }
  private slide(label: string, get: number, set: (n: number) => void, title = ""): HTMLElement {
    const i = el("input"), box = el("span", "bbslide"), v = el("span", "dim");
    i.type = "range";
    i.min = "0";
    i.max = "1";
    i.step = "0.01";
    i.value = String(get);
    const say = () => (v.textContent = `${Math.round(Number(i.value) * 100)}%`);
    i.addEventListener("input", () => {
      say();
      set(Number(i.value));
    });
    i.addEventListener("change", () => (this.lastKind = ""));
    say();
    box.append(i, v);
    return this.field(label, box, title);
  }
  private text(label: string, get: string, set: (v: string) => void, title = ""): HTMLElement {
    const i = el("input");
    i.type = "text";
    i.maxLength = 80;
    i.value = get;
    i.addEventListener("input", () => set(i.value));
    i.addEventListener("blur", () => (this.lastKind = ""));
    return this.field(label, i, title);
  }
  private tick(label: string, on: boolean, set: (on: boolean) => void, title = "", disabled = false): HTMLElement {
    const l = el("label", "bbtick"), i = el("input");
    i.type = "checkbox";
    i.checked = on;
    i.disabled = disabled;
    i.addEventListener("change", () => set(i.checked));
    l.title = title;
    l.append(i, label);
    return l;
  }
  private select(label: string, list: readonly { value: string; label: string }[], value: string, set: (v: string) => void): HTMLElement {
    const s = el("select");
    for (const o of list) s.append(new Option(o.label, o.value, false, o.value === value));
    s.addEventListener("change", () => set(s.value));
    return this.field(label, s);
  }
  private row(...of: HTMLElement[]): HTMLElement {
    const r = el("div", "bbrowof");
    r.append(...of);
    return r;
  }

  private drawSide(): void {
    if (!this.my) return;
    const l = this.layer, form = el("div", "bbform"), top = this.side.scrollTop;
    this.placeFields = undefined;
    const c = clipIn(l, this.clip);
    if (l && c && !this.all) this.clipForm(form, l, c);
    else if (l && !this.all) this.layerForm(form, l);
    else this.adForm(form);
    this.side.replaceChildren(form);
    this.side.scrollTop = top;
  }

  private clipForm(form: HTMLElement, l: AdLayer, c: AdClip): void {
    const { ad } = this, id = c.id, now = () => clipIn(this.layer, id) ?? c, fills: (() => void)[] = [];
    const set = (what: string, make: (x: AdClip, l: AdLayer, ad: Ad) => void, all = false) => this.edit(`field:${what}:${l.id}:${id}`, (x, a) => {
      const o = clipIn(x, id);
      if (o) make(o, x, a);
    }, all);
    const field = (label: string, get: () => number, put: (n: number) => void, o: Parameters<AdEditor["number"]>[3]) => {
      const f = this.number(label, get, put, o);
      fills.push(f.fill);
      return f.box;
    };
    const late = { step: 0.05, min: 0, late: true };
    form.append(
      this.row(el("h2", "", KindWords[c.kind]), button("Layer", "The settings of the layer itself (Esc)", () => this.pick(l.id))),
      this.row(
        field("Start", () => now().start, (n) => set("start", (x, _l, a) => {
          const long = x.end - x.start;
          x.start = tidyTime(near(n, 0, a.length - long));
          x.end = tidyTime(x.start + long);
        }), { ...late, max: ad.length, title: "When it begins, in seconds" }),
        field("Length", () => now().end - now().start, (n) => set("long", (x, _l, a) => (x.end = tidyTime(near(x.start + n, x.start + Least, a.length)))), { ...late, max: ad.length, title: "How long it takes, in seconds" }),
      ),
      this.select("Easing", EaseWords, c.ease, (v) => set("ease", (x) => (x.ease = v as AdEase), true)),
      this.valueFields("To", c, () => now().to, (v) => set("to", (x) => (x.to = v)), fills),
      this.tick("Start Value", c.from !== undefined, (on) => set("own start", (x, y, a) => {
        if (on) x.from = valueNow(a, y, x.kind, x.start);
        else delete x.from;
      }, true), "It starts from this, not from how the layer is at that moment. The layer waits there until then"),
    );
    if (c.from !== undefined) form.append(this.valueFields("From", c, () => now().from ?? c.to, (v) => set("from", (x) => (x.from = v)), fills));
    if (heldUntil(ad, l, c) < c.end) form.append(el("p", "dim", "Its end is cut off: the next clip of its kind, or the way back to the start, begins before it."));
    if (c.kind === "wipe" || c.kind === "light") form.append(field(c.kind === "wipe" ? "Angle" : "Lean", () => angleOf(this.layer ?? l, c.kind), (n) => set("angle", (_x, y) => setAngle(y, c.kind, n)), { min: -360, max: 360, title: c.kind === "wipe" ? "The side it comes in from: -90 is the left, 90 the right, 0 the bottom, 180 the top. For all wipes of this layer" : "How the band of light leans: 0 is upright. For all lights of this layer" }));
    if (c.kind === "light" && l.kind !== "picture" && l.kind !== "video" && Math.min(l.color[0], l.color[1], l.color[2]) > 0.9) form.append(el("p", "dim", "A light cannot be seen on white: give the layer a color."));
    form.append(this.row(button("Delete Clip", "Delete", () => this.removeClip())), ...this.whose());
    this.placeFields = () => {
      for (const f of fills) f();
    };
  }
  /** The numbers of what a clip moves. */
  private valueFields(word: string, c: AdClip, get: () => AdMove["to"], put: (v: AdMove["to"]) => void, fills: (() => void)[]): HTMLElement {
    const two = (a: string, b: string, title: string): HTMLElement => {
      const v = () => get() as readonly [number, number];
      const f = [this.number(`${word} ${a}, %`, () => v()[0] * 100, (n) => put([n / 100, v()[1]]), { min: -1000, max: 1000, title }), this.number(`${b}, %`, () => v()[1] * 100, (n) => put([v()[0], n / 100]), { min: -1000, max: 1000, title })];
      fills.push(...f.map((x) => x.fill));
      return this.row(...f.map((x) => x.box));
    };
    switch (c.kind) {
      case "slide":
        return two("Across", "Down", "How far from its own place, as a part of the screen. 0 is its own place");
      case "grow":
        return two("Width", "Height", "100 is its own size");
      case "slant":
        return two("Across", "Down", "0 is straight");
      case "turn": {
        const f = this.number(`${word}, degrees`, () => get() as number, put, { min: -3600, max: 3600, title: "360 is once around" });
        fills.push(f.fill);
        return f.box;
      }
      case "color":
        return this.color(word, get() as Rgb, put);
      case "light":
      case "blur": {
        const light = c.kind === "light", f = this.number(light ? `${word}, %` : `${word}, % of its width`, () => (get() as number) * 100, (n) => put(n / 100), light ? { min: -1000, max: 1000, title: "Where the band of light is: 0 is the layer's left edge, 100 its right edge" } : { min: 0, max: 100, title: "How far it is smeared. 0 is sharp, 4 is a strong blur" });
        fills.push(f.fill);
        return f.box;
      }
      default:
        return this.slide(word, get() as number, put);
    }
  }

  private layerForm(form: HTMLElement, l: AdLayer): void {
    const { ad } = this, id = l.id, key = (what: string) => `field:${what}:${id}`;
    form.append(el("h2", "", KindNames[l.kind]));
    if (l.kind === "text") {
      const t = el("textarea"), font = AdFonts.find((f) => f.path === l.font)!;
      t.value = l.text;
      t.rows = Math.min(6, l.text.split("\n").length + 1);
      t.maxLength = 2000;
      t.spellcheck = false;
      t.addEventListener("input", () => {
        this.edit(key("text"), (x) => x.kind === "text" && ((x.text = t.value), this.measure(x)));
        this.drawRows();
      });
      t.addEventListener("blur", () => (this.lastKind = ""));
      const letters = (kind: string, make: (x: TextLayer) => void, all = false) => this.edit(kind, (x) => x.kind === "text" && (make(x), this.measure(x)), all);
      const size = this.number("Size", () => (l.kind === "text" ? ((this.layer as TextLayer | undefined)?.size ?? l.size) : 0), (n) => letters(key("size"), (x) => (x.size = n)), { min: 4, max: 1000, title: this.host.card ? "The letters' size: the screen is 1024 across" : "The letters' size in the ad's own shape" });
      const words = this.field("Words", t, "A letter the font does not have shows here in another font, and may be missing in the game");
      form.append(
        words,
        this.select("Font", AdFonts.map((f) => ({ value: f.path, label: f.label })), l.font, (v) => letters("font", (x) => {
          const f = AdFonts.find((o) => o.path === v)!;
          Object.assign(x, { font: v, style: (f.styles as readonly string[]).includes(x.style) ? x.style : (f.styles.find((s) => /Bold/.test(s)) ?? f.styles[0]) });
        }, true)),
        this.row(this.select("Style", font.styles.map((s) => ({ value: s, label: s })), l.style, (v) => letters("style", (x) => (x.style = v), true)), size.box),
        this.row(...(["Left", "Center", "Right"] as const).map((a) => button(a, `Several lines are held ${a === "Center" ? "in the middle" : `at the ${a.toLowerCase()}`}`, () => this.edit("align", (x) => x.kind === "text" && (x.align = a), true), l.align === a ? "on" : ""))),
        this.color("Color", l.color, (c) => this.edit(key("color"), (x) => (x.color = c))),
      );
      // Beside the words, since typing is what makes a text too long.
      const large = el("p", "warn");
      words.after(large);
      const say = () => {
        const x = this.layer, where = x?.kind === "text" ? tooLargeIn(this.my!.ad, x) : [];
        large.hidden = !where.length;
        large.textContent = this.host.card ? "Larger than the screen: its ends are cut off." : `Larger than the screen in ${where.map((s) => AdShapes.find((o) => o.id === s)!.label).join(", ")}: its ends are cut off there.`;
      };
      say();
      this.placeFields = () => (size.fill(), say());
    } else if (l.kind === "picture") {
      const p = this.host.things.picture(l.file), [w, h] = shapeSize(this.shape);
      if (p?.failed) form.append(el("p", "warn", p.failed));
      const fill = (k: number) => p && this.edit("fill", (x, a) => this.put(x, a, { x: w / 2, y: h / 2, w: p.w * k, h: p.h * k, turn: 0 }), true);
      form.append(
        this.row(button("Replace", "Another picture in its place", () => this.choose(id)), button("Fill Screen", "As large as the screen, its edges cut off where they do not fit", () => p && fill(Math.max(w / p.w, h / p.h))), this.host.card ? button("Own Size", "One pixel of the picture to one of a 4K screen", () => fill(w / 3840)) : button("Own Size", "One pixel of the picture to one of the ad", () => fill(1))),
        this.text("Name", l.name, (v) => (this.edit(key("name"), (x) => (x.name = v)), this.drawRows())),
        this.color("Tint", l.color, (c) => this.edit(key("color"), (x) => (x.color = c)), "White leaves the picture's own colors"),
      );
    } else if (l.kind === "video") {
      const why = this.host.things.video(l.file)?.why, size = shapeSize(this.shape);
      if (why) form.append(el("p", "dim", `${why}.`));
      form.append(
        this.row(button("Replace", "Another video in its place", () => this.chooseVideo(id)), button("Fill Screen", "As large as the screen, its edges cut off where they do not fit", () => this.edit("fill", (x, a) => {
          const p = this.placeOf(x), k = Math.max(size[0] / p.w, size[1] / p.h);
          this.put(x, a, { x: size[0] / 2, y: size[1] / 2, w: p.w * k, h: p.h * k, turn: 0 });
        }, true))),
        this.text("Name", l.name, (v) => (this.edit(key("name"), (x) => (x.name = v)), this.drawRows())),
        this.color("Tint", l.color, (c) => this.edit(key("color"), (x) => (x.color = c)), "White leaves the video's own colors"),
        el("p", "dim", `${tidyTime(l.long)} s long. It starts with its bar${repeats(l) ? " and plays over and over until the bar ends" : l.end - l.start < l.long - 0.1 ? ", which ends before the video does" : ""}. Billboards have no sound.`),
        ...this.radPart(l.file),
      );
    } else {
      form.append(this.text("Name", l.name, (v) => (this.edit(key("name"), (x) => (x.name = v)), this.drawRows())));
      if (l.kind === "box") form.append(this.color("Color", l.color, (c) => this.edit(key("color"), (x) => (x.color = c))));
      else
        form.append(
          this.row(this.color("From", l.color, (c) => this.edit(key("color"), (x) => (x.color = c))), this.color("To", l.to, (c) => this.edit(key("to"), (x) => x.kind === "gradient" && (x.to = c)))),
          this.number("Angle", () => l.angle, (n) => this.edit(key("angle"), (x) => x.kind === "gradient" && (x.angle = n)), { min: -360, max: 360, title: "Where it runs to: 0 is down, 90 to the right" }).box,
          button("Fill Screen", "As large as the screen", () => this.edit("fill", (x, a) => this.put(x, a, { x: shapeSize(this.shape)[0] / 2, y: shapeSize(this.shape)[1] / 2, w: shapeSize(this.shape)[0], h: shapeSize(this.shape)[1], turn: 0 }), true)),
        );
    }
    form.append(this.slide("Opacity", l.opacity, (n) => this.edit(key("opacity"), (x) => (x.opacity = n))));

    const own = this.shape !== ad.shape && !!l.places?.[this.shape], label = AdShapes.find((s) => s.id === this.shape)!.label;
    const place = () => (this.layer ? this.placeOf(this.layer) : l.place);
    const set = (what: "x" | "y" | "w" | "h" | "turn") => (n: number) =>
      this.edit(key(what), (x, a) => {
        const p = this.placeOf(x), to = { ...p, [what]: n };
        // A text, a picture and a video keep their form, as at their corners.
        const formed = x.kind === "text" || x.kind === "picture" || x.kind === "video";
        if (formed && what === "w") to.h = (p.h * n) / p.w;
        if (formed && what === "h") to.w = (p.w * n) / p.h;
        this.put(x, a, to);
      });
    const f = [this.number("Across", () => place().x, set("x"), { title: "Its middle, from the left edge" }), this.number("Down", () => place().y, set("y"), { title: "Its middle, from the top" }), this.number("Width", () => place().w, set("w"), { min: 1 }), this.number("Height", () => place().h, set("h"), { min: 1 }), this.number("Turn", () => place().turn, set("turn"), { min: -360, max: 360 })];
    const letters = this.placeFields;
    this.placeFields = () => {
      letters?.();
      for (const x of f) x.fill();
    };
    form.append(el("h2", "", this.host.card ? "Place" : `Place in ${label}`), this.row(f[0]!.box, f[1]!.box), this.row(f[2]!.box, f[3]!.box, f[4]!.box));
    if (this.shape !== ad.shape) {
      form.append(el("p", "dim", own ? "Placed by hand in this shape." : "Follows the ad's own shape until you move it here."));
      if (own) form.append(button("Follow", "Forget its own place in this shape", () => this.edit("follow", (x) => {
        delete x.places?.[this.shape];
        if (x.places && !Object.keys(x.places).length) delete x.places;
      }, true)));
    }
    const at = (what: string, make: (x: AdLayer, was: AdLayer, a: Ad) => void) => this.edit(`time:${what}`, (x, a) => make(x, structuredClone(x), a), true);
    const time = (name: string, n: number, make: (n: number) => (x: AdLayer, was: AdLayer, a: Ad) => void, title: string) => this.number(name, () => n, (v) => at(name, make(v)), { min: 0, max: ad.length, step: 0.05, late: true, title }).box;
    form.append(
      el("h2", "", this.my!.ad.times?.[this.shape] ? `Time in ${label}` : "Time"),
      ...this.whose(),
      this.row(
        time("From", l.start, (n) => (x, was, a) => sizeBar(x, was, "left", n, a.length), "When it comes, in seconds"),
        time("Until", l.end, (n) => (x, was, a) => sizeBar(x, was, "right", n, a.length), "When it is gone, in seconds"),
        time("Fade In", l.fadeIn, (n) => (x) => setFade(x, "left", n), "How long it takes to come, in seconds"),
        time("Fade Out", l.fadeOut, (n) => (x) => setFade(x, "right", n), "How long it takes to go, in seconds"),
      ),
      ...(this.host.card ? [] : [this.tick(`Show in ${label}`, !l.not?.includes(this.shape), (on) => this.edit("not", (x) => {
        const not = (x.not ?? []).filter((s) => s !== this.shape);
        if (!on) not.push(this.shape);
        if (not.length) x.not = not;
        else delete x.not;
      }, true))]),
      this.row(button("Duplicate", "Ctrl+D", () => this.paste(this.whole)), button("Delete Layer", "Delete", () => this.remove())),
    );
  }

  /** What an MP4 needs to get into the game. */
  private radPart(file: string): HTMLElement[] {
    if (file.endsWith(".bk2")) return [];
    if (this.rad) return [el("p", "dim", "Apply makes the game's Bink video from it, with your RAD Video Tools.")];
    return [
      el("p", "", "The game plays Bink videos. RAD Video Tools make one from your MP4, but they are not on this PC."),
      button("Get RAD Video Tools", "Open their download page. They are free for a mod. Once they are installed, Apply uses them by itself", () => this.host.post({ type: "getRad" })),
    ];
  }

  /** In whose time a change of times and clips counts, where that is not every shape's. */
  private whose(): HTMLElement[] {
    const { times, shapes } = this.my!.ad, name = (s: AdShapeId) => AdShapes.find((x) => x.id === s)!.label, own = shapes.filter((s) => times?.[s]);
    if (!own.length) return [];
    return [el("p", "dim", times?.[this.shape] ? `Times and clips changed here change only in ${name(this.shape)}.` : `${own.length > 1 && own.length === shapes.length - 1 ? "The other shapes" : own.map(name).join(", ")} ${own.length > 1 ? "have their" : "has its"} own time: times and clips changed here do not change there.`)];
  }

  private cardForm(form: HTMLElement, more: HTMLElement[]): void {
    const { ad } = this;
    form.append(
      el("h2", "", "Card"),
      this.text("Name", ad.name, (v) => this.change("field:name", (x) => (x.ad.name = v.trim() ? v : x.ad.name)), "Only for the list. The player does not see it"),
      this.row(
        this.number("Length", () => ad.length, (n) => this.change("length", (x) => setLength(x.ad, n), true), { min: 0.5, max: 120, step: 0.5, late: true, title: "How long it shows, in seconds" }).box,
        this.color("Background", ad.background, (c) => this.change("field:background", (x) => (x.ad.background = c))),
      ),
      ...more,
    );
  }

  private adForm(form: HTMLElement): void {
    if (this.host.card) return this.cardForm(form, this.host.card.more());
    const { where } = this.my!, { ad } = this, label = AdShapes.find((s) => s.id === this.shape)!.label;
    form.append(
      el("h2", "", "Ad"),
      this.text("Name", ad.name, (v) => this.change("field:name", (x) => (x.ad.name = v.trim() ? v : x.ad.name))),
      this.row(this.color("Background", ad.background, (c) => this.change("field:background", (x) => (x.ad.background = c))), this.color("Lamps", ad.light, (c) => this.change("field:light", (x) => (x.ad.light = c)), "The light the billboard throws on what is around it")),
      button("Lamps from Picture", "The ad's own color, as light as it goes", () => this.change("lamps", (x) => (x.ad.light = this.average()), true)),
    );

    form.append(
      el("h2", "", this.my!.ad.times?.[this.shape] ? `Time in ${label}` : "Time"),
      ...this.whose(),
      ...(this.shape === ad.shape ? [] : [this.tick(`Own Time in ${label}`, !!this.my!.ad.times?.[this.shape], (on) => this.ownTime(on), "Ticked, this shape has its own length, times and clips. Unticked, it runs as the ad's own shape does")]),
      this.row(
        this.number("Length", () => ad.length, (n) => this.change("length", (x) => setLength(x.ad, n), true), { min: 0.5, max: 120, step: 0.5, late: true, title: "How long one round takes, in seconds" }).box,
        this.number("Loop", () => ad.loop, (n) => this.change("loop", (x) => (x.ad.loop = tidyTime(near(n, 0, x.ad.length / 2))), true), { min: 0, max: ad.length / 2, step: 0.05, late: true, title: "The last seconds, in which every layer goes back to how it starts. 0: it jumps there" }).box,
      ),
    );

    const city = el("div", "bbticks"), on = (id: string) => where.groups.includes(id);
    for (const g of AdGroups) city.append(this.tick(g.label, on(g.id), (yes) => this.change("city", (x) => (x.where.groups = AdGroups.map((o) => o.id).filter((o) => (o === g.id ? yes : on(o)))), true)));
    form.append(
      el("h2", "", "In the City"),
      el("p", "dim", "It joins the game's own ads in these districts. Which one a screen shows is the game's choice."),
      this.row(button("All", "Every district", () => this.change("city", (x) => (x.where.groups = AdGroups.map((g) => g.id)), true)), button("None", "No district", () => this.change("city", (x) => (x.where.groups = []), true))),
      city,
    );

    form.append(el("h2", "", "Instead of"), el("p", "dim", where.instead.length ? "It takes the place of these everywhere:" : "It can take the place of the game's own ads everywhere."));
    for (const r of where.instead) {
      const line = el("div", "bbinstead");
      line.append(el("span", "", this.host.gameAd(r.id)), button("Remove", "The game's ad shows again", () => this.change("instead", (x) => (x.where.instead = x.where.instead.filter((o) => o.id !== r.id)), true)));
      form.append(line);
    }
    form.append(button("Choose Ads", "Pick them from the list of the game's ads", () => this.host.post({ type: "pickInstead", id: this.flush() })));

    const screens = where.screens ?? [];
    form.append(el("h2", "", "On This Screen"), el("p", "dim", screens.length ? "These screens show only this ad:" : "One screen can show only this ad: pick it here near V, or in a sector's 3D view with Show My Ad."));
    for (const s of screens) {
      const line = el("div", "bbinstead"), place = s.at.map((n) => Math.round(n)).join(", ");
      line.append(
        el("span", "", `${AdShapes.find((x) => x.id === s.shape)!.label} at ${place}`),
        button("Show", `${s.name}, in ${s.sector.split("\\").pop()}. Shows where it stands, in the sector's 3D view`, () => this.host.post({ type: "openScreen", sector: s.sector, entry: s.entry })),
        button("Remove", "The screen shows the game's ads again", () => this.change("screens", (x) => (x.where.screens = x.where.screens?.filter((o) => o.sector !== s.sector || o.entry !== s.entry)), true)),
      );
      form.append(line);
    }
    form.append(button("Pick a Screen", "Lists the screens near V in the running game", () => this.host.post({ type: "pickScreen", id: this.flush() })));

    const shapes = el("div", "bbticks");
    for (const s of AdShapes)
      shapes.append(this.tick(s.label, ad.shapes.includes(s.id), (yes) => this.change("shapes", (x) => (x.ad.shapes = AdShapes.map((o) => o.id).filter((o) => (o === s.id ? yes : ad.shapes.includes(o)))), true), s.id === ad.shape ? "The ad's own shape: the others follow it" : "", s.id === ad.shape));
    form.append(el("h2", "", "Shapes"), el("p", "dim", "A screen shows the ad only in a shape the ad has."), shapes, el("p", "dim", `Players need TweakXL${screens.length ? " and ArchiveXL" : ""} for the ad to show.`));
  }

  private ownTime(on: boolean): void {
    if (!this.my) return;
    const x = JSON.parse(JSON.stringify(this.now)) as Whole;
    setOwnTime(x.ad, this.shape, on);
    this.undo.push(JSON.stringify(this.now));
    this.redo = [];
    this.lastKind = "";
    this.take(x, true);
  }

  /** What the lamps would throw: the picture's average, made as bright as a color can be. */
  private average(): Rgb {
    const c = el("canvas"), g = c.getContext("2d", { willReadFrequently: true })!;
    [c.width, c.height] = [32, 32];
    this.other.draw(this.my!.ad, this.my!.ad.shape, 128);
    g.drawImage(this.other.canvas, 0, 0, 32, 32);
    const d = g.getImageData(0, 0, 32, 32).data, sum = [0, 0, 0];
    for (let i = 0; i < d.length; i++) if (i % 4 < 3) sum[i % 4]! += d[i]!;
    const most = Math.max(...sum);
    return most ? (sum.map((n) => Math.round((n / most) * 255) / 255) as unknown as Rgb) : [1, 1, 1];
  }
}
