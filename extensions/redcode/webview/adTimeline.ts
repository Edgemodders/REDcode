// The Ad Editor's timeline (docs/design/ad-editor.md, AD3), with the look and the ways of EDGEanim's (webview/animTimeline.ts):
// a track per layer, the top one in front, its bar for when the layer is there, and its clips on it, a row for each kind.
// The sums are in webview/adTime.ts; the editor (webview/adEdit.ts) keeps the ad and does what is asked here.

import type { Ad, AdClip, AdLayer, AdMoveKind } from "../src/ads";
import { clipIn, EaseWords, edgesOf, heldUntil, KindOrder, KindSigns, KindWords, moveBar, moveClip, rowsOf, setFade, setLength, sizeBar, sizeClip, snapBoth, snapTime, type NewMove, type Side, type Way } from "./adTime";
import { button } from "./bbKit";
import { el } from "./viewerKit";

export interface AdTimelineHost {
  /** None while no ad is open. */
  ad(): Ad | undefined;
  /** Whether a layer has a track now: the names beside them are the editor's. */
  shows(l: AdLayer): boolean;
  now(): number;
  /** What the clock says: with all shapes in sight it runs as long as the longest. */
  clock(): { at: number; of: number };
  seek(t: number): void;
  playing(): boolean;
  play(on: boolean): void;
  picked(): { layer?: string; clip?: string };
  pick(layer: string | undefined, clip?: string): void;
  /** One change of the ad; a drag's changes share their `kind` and are one step of Undo. */
  change(kind: string, make: (ad: Ad) => void): void;
  /** The drag is over: the settings beside the picture can be drawn again. */
  settled(): void;
  /** `at`: where the menu was opened, in seconds. */
  add(move: NewMove, at?: number): void;
  remove(): void;
  recording(): boolean;
  record(on: boolean): void;
  height?: number;
  onHeight(h: number): void;
}

const Ruler = 18;
const RowH = 18;
const Pad = 3;
const Edge = 6;
const Heights = { least: 60, most: 600, usual: 150 };

type Hit =
  | { on: "ruler" }
  | { on: "end" }
  | { on: "loop" }
  | { on: "fade"; layer: AdLayer; side: Side }
  | { on: "clip"; layer: AdLayer; clip: AdClip; part: "body" | Side }
  | { on: "bar"; layer: AdLayer; part: "body" | Side }
  | { on: "track"; layer: AdLayer };

const css = (name: string, or: string): string => getComputedStyle(document.body).getPropertyValue(name).trim() || or;
const colors = () => ({
  accent: css("--accent", "#fcee0a"),
  cyan: css("--cyan", "#19f3ff"),
  dim: css("--dim", "#8a93a8"),
  line: css("--line", "#262c3d"),
  fg: css("--vscode-foreground", "#cccccc"),
  shade: css("--vscode-editorWidget-background", "rgba(128,128,128,.08)"),
  bg: css("--vscode-editor-background", "#0d1017"),
  font: css("--vscode-editor-font-family", "monospace"),
});
const seconds = (t: number) => `${t.toFixed(2)} s`;
export const trackHeight = (l: AdLayer): number => 2 * Pad + RowH * Math.max(1, rowsOf(l).length);

export class AdTimeline {
  readonly box = el("div", "animtimeline");
  readonly canvas = el("canvas");
  private readonly lanes = el("div", "tllanes");
  private readonly time = el("span", "dim bbclock");
  private readonly playButton = button("Play", "Play or stop (Space)", () => this.host.play(!this.host.playing()));
  private readonly addButton = button("Add Move", "Something for the picked layer to do", () => this.addMenu(this.addButton));
  private readonly deleteButton = button("Delete Clip", "Take the picked clip off (Delete)", () => this.host.remove());
  private readonly recordButton = button("Record", "While it is on, moving, sizing or turning a layer in the picture makes a clip that ends at the time marker", () => this.host.record(!this.host.recording()), "bbrecord");
  private left = 0;
  private perPixel = 0.01;
  /** Zoomed or scrolled by hand: until Fit, the view is the modder's. */
  private byHand = false;
  private menu: HTMLElement | undefined;

  /** `names`: the column of the layers' names, which the editor fills; its rows are as high as the tracks. */
  constructor(
    private readonly host: AdTimelineHost,
    private readonly names: HTMLElement,
  ) {
    const grip = el("div", "tlgrip"), bar = el("div", "toolbar tlbar"), column = el("div", "bbnames");
    grip.title = "Drag to give the timeline more or less height";
    this.canvas.tabIndex = 0;
    bar.append(this.playButton, this.time, this.addButton, this.deleteButton, this.recordButton, el("span", "spacer"), button("Fit", "All of it in sight", () => this.fit()));
    column.append(el("div", "bbcorner"), names);
    this.lanes.append(column, this.canvas);
    this.lanes.style.height = `${host.height ?? Heights.usual}px`;
    this.box.append(grip, bar, this.lanes);
    this.sizes(grip);
    this.canvas.addEventListener("pointerdown", (e) => this.press(e));
    this.canvas.addEventListener("pointermove", (e) => this.hover(e));
    this.canvas.addEventListener("contextmenu", (e) => this.rightClick(e));
    this.canvas.addEventListener("wheel", (e) => this.wheel(e), { passive: false });
    this.lanes.addEventListener("scroll", () => this.draw());
    new ResizeObserver(() => this.draw()).observe(this.canvas);
    document.addEventListener("pointerdown", (e) => {
      if (this.menu && !this.menu.contains(e.target as Node) && e.target !== this.addButton) this.closeMenu();
    });
    addEventListener("blur", () => this.closeMenu());
  }

  private sizes(grip: HTMLElement): void {
    grip.addEventListener("pointerdown", (e) => {
      const from = this.lanes.offsetHeight;
      grip.setPointerCapture(e.pointerId);
      const move = (m: PointerEvent) => (this.lanes.style.height = `${Math.max(Heights.least, Math.min(Heights.most, from - (m.clientY - e.clientY)))}px`);
      grip.addEventListener("pointermove", move);
      grip.addEventListener("lostpointercapture", () => {
        grip.removeEventListener("pointermove", move);
        this.host.onHeight(this.lanes.offsetHeight);
      }, { once: true });
    });
  }

  // ---- time to pixels ----

  private get width(): number {
    return this.canvas.clientWidth || 1;
  }
  private readonly x = (t: number): number => (t - this.left) / this.perPixel;
  private readonly at = (x: number): number => this.left + x * this.perPixel;
  fit(): void {
    this.byHand = false;
    this.draw();
  }
  private wheel(e: WheelEvent): void {
    // As in EDGEanim: the wheel scrolls tracks that do not all show, else time; Shift scrolls time, Ctrl zooms.
    const more = this.lanes.scrollHeight > this.lanes.clientHeight + 1;
    if (!e.ctrlKey && !e.shiftKey && more && Math.abs(e.deltaY) > Math.abs(e.deltaX)) return;
    e.preventDefault();
    const px = e.clientX - this.canvas.getBoundingClientRect().left, t = this.at(px);
    if (e.ctrlKey) {
      this.perPixel = Math.min(1, Math.max(0.0005, this.perPixel * (e.deltaY > 0 ? 1.2 : 1 / 1.2)));
      this.left = Math.max(0, t - px * this.perPixel);
    } else this.left = Math.max(0, this.left + (e.deltaX + e.deltaY) * this.perPixel);
    this.byHand = true;
    this.draw();
  }

  // ---- drawing ----

  /** The bar and the tracks. While it plays, only this is drawn beside the picture. */
  draw(): void {
    const { host } = this, ad = host.ad();
    if (!ad) return;
    const w = this.width, picked = host.picked(), layer = ad.layers.find((l) => l.id === picked.layer), k = colors();
    this.playButton.textContent = host.playing() ? "Pause" : "Play";
    const { at, of } = host.clock();
    this.time.textContent = `${at.toFixed(2)} / ${seconds(of)}`;
    this.addButton.disabled = !layer;
    this.deleteButton.disabled = !clipIn(layer, picked.clip);
    this.recordButton.classList.toggle("on", host.recording());
    if (w < 20) return;
    if (!this.byHand) [this.left, this.perPixel] = [0, (ad.length * 1.04) / w];
    const tracks = ad.layers.filter((l) => host.shows(l)), h = Ruler + tracks.reduce((n, l) => n + trackHeight(l), 0) + 1, dots = devicePixelRatio || 1, { canvas, x } = this;
    canvas.style.height = `${h}px`;
    canvas.width = Math.round(w * dots);
    canvas.height = Math.round(h * dots);
    const g = canvas.getContext("2d")!;
    g.setTransform(dots, 0, 0, dots, 0, 0);
    g.font = `10px ${k.font}`;
    let top = Ruler;
    for (const l of tracks) {
      const high = trackHeight(l);
      if (l.id === picked.layer) {
        g.fillStyle = k.shade;
        g.fillRect(0, top, w, high);
      }
      g.fillStyle = k.line;
      g.fillRect(0, top + high - 1, w, 1);
      g.globalAlpha = l.hidden ? 0.35 : 1;
      this.drawTrack(g, k, ad, l, top, l.id === picked.layer, picked.clip);
      g.globalAlpha = 1;
      top += high;
    }
    // The way back to the start, hatched like a blend, and what lies past the end.
    const back = ad.length - ad.loop;
    if (ad.loop > 0) {
      g.fillStyle = "rgba(0,0,0,.35)";
      g.fillRect(x(back), Ruler, x(ad.length) - x(back), h);
      this.hatch(g, k.dim, x(back), Ruler, x(ad.length) - x(back), h - Ruler, 9);
    }
    g.fillStyle = "rgba(0,0,0,.45)";
    g.fillRect(x(ad.length), Ruler, w, h);
    g.fillStyle = k.dim;
    g.fillRect(Math.round(x(ad.length)), Ruler, 1, h);
    g.fillStyle = k.accent;
    g.fillRect(Math.round(x(host.now())), 0, 1, h);
    this.drawRuler(g, k, ad, w);
  }
  private drawRuler(g: CanvasRenderingContext2D, k: ReturnType<typeof colors>, ad: Ad, w: number): void {
    const { x, left, perPixel } = this, now = Math.round(x(this.host.now()));
    g.save();
    // It stays at the top of what shows: the tracks scroll under it.
    g.translate(0, this.lanes.scrollTop);
    g.fillStyle = k.bg;
    g.fillRect(0, 0, w, Ruler);
    const step = [0.1, 0.25, 0.5, 1, 2, 5, 10, 30].find((s) => s / perPixel >= 60) ?? 60;
    g.fillStyle = k.dim;
    for (let t = Math.floor(left / step) * step; x(t) < w; t += step) {
      const px = Math.round(x(t));
      if (px < 0) continue;
      g.fillRect(px, Ruler - 6, 1, 6);
      g.fillText(step < 1 ? `${t.toFixed(2)}s` : `${Math.round(t)}s`, px + 3, 10);
      for (let m = 1; m < 5; m++) g.fillRect(Math.round(x(t + (step * m) / 5)), Ruler - 3, 1, 3);
    }
    g.fillStyle = k.line;
    g.fillRect(0, Ruler - 1, w, 1);
    const end = x(ad.length);
    if (ad.loop > 0) {
      g.fillStyle = k.cyan;
      g.globalAlpha = 0.5;
      g.fillRect(x(ad.length - ad.loop), Ruler - 4, end - x(ad.length - ad.loop), 4);
      g.globalAlpha = 1;
      g.fillText("↻", end + 4, Ruler - 5);
    }
    g.fillStyle = k.fg;
    g.beginPath();
    g.moveTo(end - 5, 0);
    g.lineTo(end + 5, 0);
    g.lineTo(end, 8);
    g.fill();
    g.fillStyle = k.accent;
    g.fillRect(now, 0, 1, Ruler);
    g.fillRect(now - 3, Ruler - 5, 7, 5);
    g.restore();
  }
  private hatch(g: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number, gap = 5): void {
    if (w <= 0) return;
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.strokeStyle = color;
    g.beginPath();
    for (let px = x - h; px < x + w; px += gap) {
      g.moveTo(px, y + h);
      g.lineTo(px + h, y);
    }
    g.stroke();
    g.restore();
  }
  private drawTrack(g: CanvasRenderingContext2D, k: ReturnType<typeof colors>, ad: Ad, l: AdLayer, top: number, on: boolean, clip: string | undefined): void {
    const { x } = this, y = top + Pad, high = trackHeight(l) - 2 * Pad, x0 = x(l.start), x1 = Math.max(x0 + 3, x(l.end)), alpha = g.globalAlpha;
    // The bar: when the layer is there.
    g.fillStyle = k.cyan;
    g.globalAlpha = alpha * 0.1;
    g.fillRect(x0, y, x1 - x0, high);
    g.globalAlpha = alpha;
    if (l.fadeIn > 0) this.hatch(g, k.dim, x0, y, x(l.start + l.fadeIn) - x0, high);
    if (l.fadeOut > 0) this.hatch(g, k.dim, x(l.end - l.fadeOut), y, x1 - x(l.end - l.fadeOut), high);
    const alone = on && !l.clips.some((c) => c.id === clip);
    g.strokeStyle = alone ? k.accent : k.line;
    g.lineWidth = alone ? 2 : 1;
    g.strokeRect(x0 + 0.5, y + 0.5, x1 - x0 - 1, high - 2);
    g.lineWidth = 1;
    if (!l.clips.length && x1 - x0 > 90) {
      g.fillStyle = alone ? k.accent : k.dim;
      g.fillText(`${seconds(l.start)}–${seconds(l.end)}`, Math.max(4, x(l.start + l.fadeIn) + 6), y + RowH - 7);
    }
    rowsOf(l).forEach((kind, row) => {
      for (const c of l.clips.filter((o) => o.kind === kind)) this.drawClip(g, k, ad, l, c, y + row * RowH, c.id === clip && on);
    });
    if (!on) return;
    // What to drag for a fade at either end, at the bar's top.
    g.fillStyle = k.accent;
    for (const px of [x(l.start + l.fadeIn), x(l.end - l.fadeOut)]) {
      g.beginPath();
      g.moveTo(px - 4, y - 1);
      g.lineTo(px + 4, y - 1);
      g.lineTo(px, y + 5);
      g.fill();
    }
  }
  private drawClip(g: CanvasRenderingContext2D, k: ReturnType<typeof colors>, ad: Ad, l: AdLayer, c: AdClip, y: number, on: boolean): void {
    const { x } = this, x0 = x(c.start), x1 = Math.max(x0 + 3, x(c.end)), high = RowH - 2, alpha = g.globalAlpha;
    g.save();
    g.beginPath();
    g.rect(x0, y, x1 - x0, high);
    g.clip();
    g.fillStyle = k.bg;
    g.fillRect(x0, y, x1 - x0, high);
    g.fillStyle = k.cyan;
    g.globalAlpha = alpha * 0.26;
    g.fillRect(x0, y, x1 - x0, high);
    g.globalAlpha = alpha;
    // Where the next one of its kind takes over, or the way back begins.
    const until = heldUntil(ad, l, c);
    if (until < c.end) this.hatch(g, k.dim, x(until), y, x1 - x(until), high, 4);
    const way = describe(c), name = KindWords[c.kind], room = x1 - Math.max(x0, 0);
    g.fillStyle = on ? k.accent : k.fg;
    const text = [`${name}${way} · ${EaseWords.find((e) => e.value === c.ease)!.label}`, `${name}${way}`, name, KindSigns[c.kind]].find((t) => g.measureText(t).width <= room - (t.length > 1 ? 8 : 2)) ?? "";
    g.fillText(text, Math.max(x0, 0) + Math.min(4, (room - g.measureText(text).width) / 2), y + high - 5);
    g.restore();
    g.strokeStyle = on ? k.accent : k.line;
    g.lineWidth = on ? 2 : 1;
    g.strokeRect(x0 + 0.5, y + 0.5, x1 - x0 - 1, high - 1);
    g.lineWidth = 1;
  }

  // ---- the mouse ----

  private hit(e: MouseEvent): Hit | undefined {
    const r = this.canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, ad = this.host.ad()!, { x } = this, ry = py - this.lanes.scrollTop;
    if (ry < Ruler) {
      if (Math.abs(px - x(ad.length)) < Edge && ry < 11) return { on: "end" };
      if (ad.loop > 0 && Math.abs(px - x(ad.length - ad.loop)) < Edge && ry >= Ruler - 6) return { on: "loop" };
      return { on: "ruler" };
    }
    let top = Ruler;
    for (const l of ad.layers.filter((o) => this.host.shows(o))) {
      const high = trackHeight(l);
      if (py >= top + high) {
        top += high;
        continue;
      }
      const part = (a: number, z: number): "body" | Side | undefined => {
        const x0 = x(a), x1 = Math.max(x0 + 3, x(z));
        if (px < x0 - 3 || px > x1 + 3) return undefined;
        const wide = x1 - x0 > 3 * Edge;
        return wide && px - x0 < Edge ? "left" : wide && x1 - px < Edge ? "right" : "body";
      };
      if (l.id === this.host.picked().layer && py < top + Pad + 7) {
        const d = [Math.abs(px - x(l.start + l.fadeIn)), Math.abs(px - x(l.end - l.fadeOut))];
        if (Math.min(...d) < Edge) return { on: "fade", layer: l, side: d[0]! <= d[1]! ? "left" : "right" };
      }
      const kind = rowsOf(l)[Math.floor((py - top - Pad) / RowH)];
      // The picked one first, then the one drawn last, which lies on top.
      const clips = l.clips.filter((c) => c.kind === kind).sort((a, b) => Number(b.id === this.host.picked().clip) - Number(a.id === this.host.picked().clip) || l.clips.indexOf(b) - l.clips.indexOf(a));
      for (const c of clips) {
        const p = part(c.start, c.end);
        if (p) return { on: "clip", layer: l, clip: c, part: p };
      }
      const p = part(l.start, l.end);
      return p ? { on: "bar", layer: l, part: p } : { on: "track", layer: l };
    }
    return undefined;
  }

  private hover(e: PointerEvent): void {
    if (e.buttons) return;
    const h = this.hit(e);
    const sides = h && ("part" in h ? h.part !== "body" : h.on === "end" || h.on === "loop" || h.on === "fade");
    this.canvas.style.cursor = sides ? "ew-resize" : h && "part" in h ? "grab" : "default";
    this.canvas.title = !h
      ? ""
      : h.on === "clip"
        ? `${KindWords[h.clip.kind]}${describe(h.clip)}, ${seconds(h.clip.start)} to ${seconds(h.clip.end)}`
        : h.on === "bar"
          ? `There from ${seconds(h.layer.start)} to ${seconds(h.layer.end)}. Drag its ends; drag it to move it with its clips`
          : { ruler: "", end: "The end: drag it", loop: "From here the ad goes back to how it starts: drag it", fade: "How long it takes to come or go: drag it", track: "" }[h.on];
  }

  private press(e: PointerEvent): void {
    this.closeMenu();
    if (e.button !== 0) return;
    const h = this.hit(e), { host, canvas } = this, before = structuredClone(host.ad()!), inSight = { ...before, layers: before.layers.filter((l) => host.shows(l)) };
    canvas.focus({ preventScroll: true });
    if (!h) return host.pick(undefined);
    const px = e.clientX - canvas.getBoundingClientRect().left, t0 = this.at(px), reach = Edge * this.perPixel;
    const own = "layer" in h ? before.layers.find((l) => l.id === h.layer.id) : undefined;
    if ("layer" in h) host.pick(h.layer.id, h.on === "clip" ? h.clip.id : undefined);
    if (h.on === "track") return host.seek(snapTime(Math.max(0, Math.min(before.length, t0)), [], 0));
    let drag: ((t: number, by: number, free: boolean) => void) | undefined;
    const snap = (t: number, free: boolean, edges: number[]) => (free ? t : snapTime(t, edges, reach));
    const change = (what: string, make: (ad: Ad, l: AdLayer) => void) => host.change(`drag:${what}`, (ad) => make(ad, ad.layers.find((l) => l.id === own?.id)!));
    if (h.on === "ruler") {
      const edges = inSight.layers.flatMap((l) => [l.start, l.end, ...l.clips.flatMap((c) => [c.start, c.end])]);
      host.play(false);
      drag = (t, _by, free) => host.seek(Math.max(0, Math.min(before.length, snap(t, free, [0, before.length, ...edges]))));
      drag(t0, 0, e.altKey);
    } else if (h.on === "end") drag = (t, _by, free) => change("end", (ad) => (Object.assign(ad, structuredClone(before)), setLength(ad, snap(t, free, [host.now(), ...inSight.layers.flatMap((l) => l.clips.map((c) => c.end))]))));
    else if (h.on === "loop") drag = (t, _by, free) => change("loop", (ad) => (ad.loop = Math.max(0, Math.min(ad.length / 2, ad.length - snap(t, free, edgesOf({ ...inSight, loop: 0 }, host.now()))))));
    else if (h.on === "fade") drag = (t, _by, free) => change(`fade${h.side}`, (_ad, l) => setFade(l, h.side, h.side === "left" ? snap(t, free, [host.now()]) - l.start : l.end - snap(t, free, [host.now()])));
    else if (h.on === "bar") {
      const edges = edgesOf(inSight, host.now(), { layer: own!.id });
      drag = h.part === "body" ? (_t, by, free) => change("bar", (ad, l) => moveBar(l, own!, free ? by : by + snapBoth(own!.start + by, own!.end + by, edges, reach), ad.length)) : (_t, by, free) => change("bar", (ad, l) => sizeBar(l, own!, h.part as Side, snap((h.part === "left" ? own!.start : own!.end) + by, free, edges), ad.length));
    } else {
      const from = clipIn(own, h.clip.id)!, edges = edgesOf(inSight, host.now(), { layer: own!.id, clip: from.id });
      drag = h.part === "body" ? (_t, by, free) => change("clip", (ad, l) => moveClip(l, from.id, from, free ? by : by + snapBoth(from.start + by, from.end + by, edges, reach), ad.length)) : (_t, by, free) => change("clip", (ad, l) => sizeClip(l, from.id, from, h.part as Side, snap((h.part === "left" ? from.start : from.end) + by, free, edges), ad.length));
    }
    canvas.setPointerCapture(e.pointerId);
    let went = h.on === "ruler";
    // The scale stays as it is for the drag, or the end would run away from the mouse.
    const held = this.byHand;
    this.byHand = true;
    const move = (m: PointerEvent) => {
      if (!went && Math.abs(m.clientX - e.clientX) < 3) return;
      went = true;
      const by = (m.clientX - e.clientX) * this.perPixel;
      drag!(t0 + by, by, m.altKey);
    };
    const up = () => {
      canvas.removeEventListener("pointermove", move);
      this.byHand = held;
      this.draw();
      if (went && h.on !== "ruler") host.settled();
      // A click on the ruler is a click on the ruler, also where the end or the loop can be dragged.
      else if (!went && (h.on === "loop" || h.on === "end")) (host.play(false), host.seek(Math.max(0, Math.min(before.length, snapTime(t0, [], 0)))));
    };
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("lostpointercapture", up, { once: true });
  }

  // ---- menus ----

  private rightClick(e: MouseEvent): void {
    e.preventDefault();
    const h = this.hit(e);
    if (!h || !("layer" in h)) return;
    this.host.pick(h.layer.id, h.on === "clip" ? h.clip.id : undefined);
    const at = snapTime(Math.max(0, this.at(e.clientX - this.canvas.getBoundingClientRect().left)), [], 0);
    if (h.on === "clip") this.open(e.clientX, e.clientY, [["Delete Clip", () => this.host.remove()]]);
    else this.open(e.clientX, e.clientY, this.moves(h.layer, at));
  }
  private moves(l: AdLayer | undefined, at?: number): MenuItem[] {
    const ways: [Way, string][] = [["left", "Left"], ["right", "Right"], ["top", "Top"], ["bottom", "Bottom"]], kinds = KindOrder.filter((k) => !["wipe", "glitch", "light", "blur"].includes(k) && !(k === "color" && l?.kind === "gradient"));
    return [
      ...ways.map(([way, w]): MenuItem => [`Slide In from ${w}`, () => this.host.add({ kind: "slide", way }, at)]),
      null,
      ...kinds.map((kind): MenuItem => [KindWords[kind], () => this.host.add({ kind }, at)]),
      null,
      ["Wipe In", () => this.host.add({ kind: "wipe" }, at)],
      ["Wipe Out", () => this.host.add({ kind: "wipe", out: true }, at)],
      ...(["glitch", "light", "blur"] as const).map((kind): MenuItem => [KindWords[kind], () => this.host.add({ kind }, at)]),
      null,
      ...ways.map(([way, w]): MenuItem => [`Slide Out to ${w}`, () => this.host.add({ kind: "slide", way, out: true }, at)]),
    ];
  }
  private addMenu(by: HTMLElement): void {
    if (this.menu) return this.closeMenu();
    const r = by.getBoundingClientRect();
    this.open(r.left, r.bottom + 2, this.moves(this.host.ad()?.layers.find((l) => l.id === this.host.picked().layer)), r.top);
  }
  private open(x: number, y: number, items: MenuItem[], above = y): void {
    this.closeMenu();
    const menu = (this.menu = el("div", "tlmenu"));
    for (const i of items) {
      if (!i) menu.append(el("div", "tlmenusep"));
      else
        menu.append(
          button(i[0], "", () => {
            this.closeMenu();
            i[1]();
          }),
        );
    }
    menu.addEventListener("keydown", (e) => {
      const all = [...menu.querySelectorAll("button")], at = all.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "Escape") this.closeMenu();
      else if (e.key === "ArrowDown") all[(at + 1) % all.length]!.focus();
      else if (e.key === "ArrowUp") all[(at - 1 + all.length) % all.length]!.focus();
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    document.body.append(menu);
    const { offsetWidth: w, offsetHeight: h } = menu;
    menu.style.left = `${Math.max(2, Math.min(x, innerWidth - w - 2))}px`;
    menu.style.top = `${y + h <= innerHeight ? y : Math.max(2, above - h - 2)}px`;
    menu.querySelector("button")?.focus();
  }
  private closeMenu(): void {
    this.menu?.remove();
    this.menu = undefined;
  }
}
type MenuItem = [string, () => void] | null;

/** What a clip does, in a word or two behind its name. */
function describe(c: AdClip): string {
  const pc = (n: number) => `${Math.round(n * 100)}%`;
  switch (c.kind) {
    case "slide": {
      const [x, y] = c.from !== undefined && Math.hypot(...c.to) < 0.001 ? (c.from as [number, number]) : c.to;
      if (Math.hypot(...c.to) < 0.001 && c.from === undefined) return " back";
      const comes = c.from !== undefined && Math.hypot(...c.to) < 0.001, side = Math.abs(x) >= Math.abs(y) ? (x < 0 ? "left" : "right") : y < 0 ? (comes ? "top" : "up") : comes ? "bottom" : "down";
      return comes ? ` in from ${side}` : ` ${side}`;
    }
    case "wipe":
      return c.to > 0.99 ? " in" : c.to < 0.01 ? " out" : ` to ${pc(c.to)}`;
    case "fade":
    case "glitch":
    case "blur":
      return ` to ${pc(c.to)}`;
    case "grow":
      return ` to ${pc(c.to[0])}`;
    case "turn":
      return ` to ${Math.round(c.to)}°`;
    default:
      return "";
  }
}
