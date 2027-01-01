// A perk screen of the modder's own in the editor (docs/design/perk-trees.md, PT3): perks put anywhere, joined by the
// game's circuits, with loose circuits and texts around them. The rules are in src/perkScreens.ts and src/circuits.ts.

import { awayFrom, Reach, type CellKind, type LaidCircuit } from "../src/circuits";
import { addPerk, circuitMatrix, cleanScreen, drawnScreen, freeSpot, linkPerks, mayLink, moveBy, newId, snap, takeAway, TextColor, wireId, Wiring, type DrawnScreen, type PerkScreenDesign, type Snapped, type Wire } from "../src/perkScreens";
import type { PerkPlace } from "../src/perkTypes";
import { placeAt, type PerkScene } from "./perkDraw";
import { screenPanel, type ScreenHost } from "./perkScreenPanel";
import { shape, Steps, type PerkDesk, type StageDrag, type StagePoint, type StageUser } from "./perkStage";

interface Step {
  design: PerkScreenDesign;
  picked: string[];
}
type Point = { x: number; y: number };

/** Whether a point is in the frame of a circuit, as it lies. */
function inBox(c: LaidCircuit, p: Point): boolean {
  const [w, h] = c.turn === 1 || c.turn === 3 ? [c.h, c.w] : [c.w, c.h];
  return Math.abs(p.x - c.x) <= w / 2 && Math.abs(p.y - c.y) <= h / 2;
}

export class ScreenEditor implements StageUser {
  scene!: PerkScene;
  readonly steps = new Steps<Step>();
  /** Perks, loose circuits, texts and links ("from>to"). */
  private picked = new Set<string>();
  /** The design while something is dragged. */
  private live: PerkScreenDesign | undefined;
  private wires: Wire[] = [];
  private drawn!: DrawnScreen;
  private tell: () => void = () => undefined;
  private linking: { from: string; to: Point; over?: string } | undefined;
  private box: { a: StagePoint; b: StagePoint } | undefined;
  private line: { at: Point; by: Snapped } | undefined;

  constructor(
    private readonly desk: PerkDesk,
    private readonly wiring: Wiring,
    readonly id: string,
    public design: PerkScreenDesign,
    private readonly host: { changed(): void; drop(): void },
  ) {}

  private change(kind: string, next: PerkScreenDesign, picked?: readonly string[]): void {
    if (!this.desk.open) return;
    next = cleanScreen(next);
    if (JSON.stringify(next) === JSON.stringify(this.design)) return;
    this.steps.keep(kind, { design: this.design, picked: [...this.picked] });
    this.design = next;
    if (picked) this.picked = new Set(picked);
    this.host.changed();
    this.dress(kind.startsWith("type:"));
  }
  step(way: "undo" | "redo"): void {
    const s = this.steps[way]({ design: this.design, picked: [...this.picked] });
    if (!s) return;
    this.desk.stage.calm();
    this.design = s.design;
    this.picked = new Set(s.picked);
    this.host.changed();
    this.dress();
  }

  dress(typed = false): void {
    this.arrange();
    this.desk.stage.use(this);
    this.desk.bar();
    this.desk.stage.draw();
    if (typed) this.tell();
    else this.panel();
  }
  /** Works out the circuits and the picture of the design as it stands. */
  private arrange(): void {
    const { data, preview } = this.desk, d = this.live ?? this.design;
    this.wires = this.wiring.all(d);
    const there = new Set([...d.perks, ...d.loose, ...d.texts].map((x) => x.id).concat(this.wires.map((w) => wireId(w.from, w.to))));
    for (const id of this.picked) if (!there.has(id)) this.picked.delete(id);
    this.drawn = drawnScreen(data, d, this.wires, preview);
    const { screen, tree, look, style } = this.drawn;
    this.scene = { art: { ...data.art, style }, icons: data.icons, texts: data.texts, screen, tree, look, level: 20, ...(this.scene?.hover ? { hover: this.scene.hover } : {}) };
  }

  // --- what is where ----------------------------------------------------------------------------------------------

  private placeOf(id: string): PerkPlace | undefined {
    return this.scene.screen.places.find((p) => p.slot === id);
  }
  private textBox(id: string): { x: number; y: number; w: number; h: number } | undefined {
    const t = (this.live ?? this.design).texts.find((x) => x.id === id);
    if (!t) return undefined;
    const { w, h } = this.desk.stage.painter.textSize(t.text || " ", t.size);
    return { x: t.x - w / 2, y: t.y - h / 2, w, h };
  }
  /** What a point is on: perks before texts, and those before the circuits. */
  private thingAt(p: Point): string | undefined {
    const perk = placeAt(this.scene, p.x, p.y);
    if (perk) return perk;
    const text = [...this.design.texts].reverse().find((t) => {
      const b = this.textBox(t.id)!;
      return p.x >= b.x && p.y >= b.y && p.x <= b.x + b.w && p.y <= b.y + b.h;
    });
    if (text) return text.id;
    let found: string | undefined, least = Math.max(16, 7 / this.desk.stage.scale);
    const near = (id: string, c: LaidCircuit | undefined) => {
      const off = c ? awayFrom(c.path, [p.x, p.y]) : Infinity;
      if (off < least) [least, found] = [off, id];
    };
    for (const w of this.wires) near(wireId(w.from, w.to), w.laid);
    for (const [id, c] of this.drawn.loose) near(id, c);
    // A picked circuit is taken anywhere in its frame: its lines are thin.
    return found ?? [...this.drawn.loose].find(([id, c]) => this.picked.has(id) && inBox(c, p))?.[0];
  }

  private handle(): { id: string; x: number; y: number } | undefined {
    if (!this.desk.open || this.live || this.box) return undefined;
    const id = this.linking?.from ?? this.scene.hover ?? (this.picked.size === 1 ? [...this.picked][0] : undefined), place = id && this.placeOf(id);
    if (!id || !place) return undefined;
    return { id, ...this.desk.stage.on(place.m[4] + place.w / 2, place.m[5]) };
  }
  private overHandle(p: StagePoint): boolean {
    const h = this.handle();
    return !!h && Math.hypot(p.cx - h.x, p.cy - h.y) <= 11;
  }

  marks(): SVGElement[] {
    const { stage } = this.desk, out: SVGElement[] = [], k = stage.scale;
    const points = (list: [number, number][]) => list.map(([x, y]) => stage.on(x, y)).map((q) => `${q.x},${q.y}`).join(" ");
    const frame = (b: { x: number; y: number; w: number; h: number }, cls: string, gap = 4) => {
      const q = stage.on(b.x, b.y);
      out.push(shape("rect", cls, { x: q.x - gap, y: q.y - gap, width: b.w * k + 2 * gap, height: b.h * k + 2 * gap }));
    };
    const box = (p: PerkPlace) => ({ x: p.m[4], y: p.m[5], w: p.w, h: p.h });
    const middle = (id: string) => {
      const p = this.placeOf(id);
      return p && stage.on(p.m[4] + p.w / 2, p.m[5] + p.h / 2);
    };
    for (const w of this.wires) {
      const picked = this.picked.has(wireId(w.from, w.to)), a = middle(w.from), b = middle(w.to);
      if (w.laid) picked && out.push(shape("polyline", "mypath", { points: points(w.laid.path) }));
      else if (a && b) out.push(shape("line", "bare", { x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
    }
    for (const id of this.picked) {
      const place = this.placeOf(id), text = this.textBox(id), loose = this.drawn.loose.get(id);
      if (place) frame(box(place), "picked");
      else if (text) frame(text, "picked");
      else if (loose) {
        const [a, b, c, d, e, f] = circuitMatrix(loose);
        out.push(shape("polygon", "picked", { points: points([[0, 0], [loose.w, 0], [loose.w, loose.h], [0, loose.h]].map(([x, y]) => [a * x + c * y + e, b * x + d * y + f])) }));
      }
    }
    if (this.line) {
      const at = stage.on(this.line.at.x, this.line.at.y);
      for (const id of [this.line.by.over, this.line.by.beside]) {
        const to = id && middle(id);
        if (to) out.push(shape("line", "guide", { x1: at.x, y1: at.y, x2: to.x, y2: to.y }));
      }
    }
    if (this.linking) {
      const { from, to, over } = this.linking, a = middle(from)!, place = over ? this.placeOf(over) : undefined;
      if (place) frame(box(place), `place over${mayLink(this.design, from, over!) === "yes" ? " good" : " no"}`);
      out.push(shape("line", "pull", { x1: a.x, y1: a.y, x2: to.x, y2: to.y }));
    }
    if (this.box) {
      const { a, b } = this.box;
      out.push(shape("rect", "pickbox", { x: Math.min(a.cx, b.cx), y: Math.min(a.cy, b.cy), width: Math.abs(a.cx - b.cx), height: Math.abs(a.cy - b.cy) }));
    }
    const h = this.handle();
    if (h) out.push(shape("circle", "handle", { cx: h.x, cy: h.y, r: 7 }));
    return out;
  }

  // --- the pointer and the keys -----------------------------------------------------------------------------------

  private select(ids: readonly string[], look = false): void {
    const { stage } = this.desk;
    this.steps.part();
    this.picked = new Set(ids);
    if (ids.length) stage.drawer.open();
    const place = look && ids.length === 1 ? this.placeOf(ids[0]) : undefined;
    if (place) stage.show(place.m[4] + place.w / 2, place.m[5] + place.h / 2);
    stage.draw();
    this.panel();
  }

  down(p: StagePoint, e: PointerEvent): StageDrag | undefined {
    if (!this.desk.open) return undefined;
    if (this.overHandle(p)) return this.pull(this.handle()!.id, p);
    const on = this.thingAt(p);
    if (!on) return e.shiftKey ? this.catching(p) : undefined;
    // A link goes where its perks go.
    return on.includes(">") ? undefined : this.moving(on, p);
  }
  private moving(on: string, p: StagePoint): StageDrag {
    const from = this.design, all = this.picked.has(on) ? new Set([...this.picked].filter((x) => !x.includes(">"))) : new Set([on]);
    const perk = from.perks.find((x) => x.id === on), thing = perk ?? from.loose.find((x) => x.id === on) ?? from.texts.find((x) => x.id === on)!;
    let next = from;
    return {
      move: (q, e) => {
        const x = thing.x + q.x - p.x, y = thing.y + q.y - p.y;
        const to: Snapped = e.altKey ? { x: Math.round(x), y: Math.round(y) } : perk ? snap(from, perk, x, y, 9 / this.desk.stage.scale, all) : { x: Math.round(x / 10) * 10, y: Math.round(y / 10) * 10 };
        next = moveBy(from, all, to.x - thing.x, to.y - thing.y);
        this.live = next;
        this.line = perk ? { at: next.perks.find((c) => c.id === on)!, by: to } : undefined;
        this.arrange();
      },
      end: () => {
        this.live = undefined;
        this.line = undefined;
        this.arrange();
      },
      drop: () => this.change("move", next, this.picked.has(on) ? undefined : [on]),
    };
  }
  private pull(from: string, p: StagePoint): StageDrag {
    const hold: NonNullable<ScreenEditor["linking"]> = (this.linking = { from, to: { x: p.cx, y: p.cy } });
    return {
      now: true,
      move: (q) => {
        hold.to = { x: q.cx, y: q.cy };
        const over = placeAt(this.scene, q.x, q.y);
        hold.over = over === from ? undefined : over;
      },
      end: () => (this.linking = undefined),
      drop: (q) => {
        if (hold.over) return this.link(from, hold.over);
        // A click on the handle, or a drag given up on the perk itself.
        if (placeAt(this.scene, q.x, q.y) === from || Math.hypot(q.cx - p.cx, q.cy - p.cy) < 20) return this.select([from]);
        const at = snap(this.design, { needs: [{ id: from }] }, q.x, q.y, 9 / this.desk.stage.scale);
        const cell = this.design.perks.find((x) => x.id === from)!.cell, made = addPerk(this.design, /^relic/.test(cell) ? "relicSmall" : "small", at.x, at.y, from);
        this.change("add", made.design, [made.id]);
      },
    };
  }
  private catching(p: StagePoint): StageDrag {
    return {
      move: (q) => void (this.box = { a: p, b: q }),
      end: () => (this.box = undefined),
      drop: (q) => {
        const inside = (x: number, y: number) => x >= Math.min(p.x, q.x) && x <= Math.max(p.x, q.x) && y >= Math.min(p.y, q.y) && y <= Math.max(p.y, q.y);
        this.select([...this.design.perks, ...this.design.loose, ...this.design.texts].filter((t) => inside(t.x, t.y)).map((t) => t.id));
      },
    };
  }
  click(p: StagePoint, e: MouseEvent): void {
    const on = this.thingAt(p), more = e.ctrlKey || e.shiftKey || e.metaKey;
    if (!more) return this.select(on ? [on] : []);
    if (!on) return;
    const next = new Set(this.picked);
    if (!next.delete(on)) next.add(on);
    this.select([...next]);
  }
  hover(p: StagePoint | undefined): void {
    const { stage } = this.desk.stage, on = !!p && this.overHandle(p);
    stage.classList.toggle("linking", on);
    if (on) return void (stage.title = "Drag to the perk that should need this one, or to an empty spot for a new one");
    const thing = p && this.thingAt(p), perk = thing && this.placeOf(thing) ? thing : undefined;
    stage.title = this.design.perks.find((x) => x.id === perk)?.name ?? "";
    stage.classList.toggle("over", !!thing);
    if (this.scene.hover === perk) return;
    this.scene.hover = perk;
    this.desk.stage.draw();
  }
  key(e: KeyboardEvent, k: string, mod: boolean): boolean {
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (mod) {
      if (k === "z" && !e.shiftKey) this.step("undo");
      else if (k === "y" || k === "z") this.step("redo");
      else if (k === "a") this.select([...this.design.perks, ...this.design.loose, ...this.design.texts].map((t) => t.id));
      else return false;
      return true;
    }
    if (e.key === "Escape" && this.picked.size) this.select([]);
    else if (e.key === "Delete" && this.picked.size) this.change("delete", takeAway(this.design, this.picked), []);
    else if (arrows[e.key] && this.picked.size) {
      const [x, y] = arrows[e.key], by = e.shiftKey ? 50 : 10;
      // A row of presses is one step.
      this.change(`type:nudge ${[...this.picked].join()}`, moveBy(this.design, this.picked, x * by, y * by));
    } else return false;
    return true;
  }

  private link(from: string, to: string): void {
    const may = mayLink(this.design, from, to), name = (id: string) => this.design.perks.find((p) => p.id === id)?.name || id;
    if (may === "already") return this.desk.stage.say(`${name(to)} already needs ${name(from)}.`);
    if (may === "circle") return this.desk.stage.say(`${name(from)} needs ${name(to)} itself, so neither could be bought.`);
    this.change("link", linkPerks(this.design, from, to), [to]);
  }

  // --- adding -----------------------------------------------------------------------------------------------------

  /** An empty spot near the middle of what shows. */
  private spot(half: number): Point {
    return freeSpot(this.design, this.desk.stage.middle, half);
  }
  private add(what: CellKind | "text"): void {
    const { x, y } = this.spot(what === "text" ? 90 : Reach[what].up);
    if (what === "text") {
      const id = newId(this.design, "text");
      return this.change("add", { ...this.design, texts: [...this.design.texts, { id, x, y, text: "Text", size: 50, color: TextColor }] }, [id]);
    }
    const made = addPerk(this.design, what, x, y);
    this.change("add", made.design, [made.id]);
  }
  private addLoose(part: string): void {
    const id = newId(this.design, "circuit");
    this.change("add", { ...this.design, loose: [...this.design.loose, { id, ...this.spot(90), part, lit: "Available" }] }, [id]);
  }

  private panel(): void {
    const { data, stage } = this.desk, { side } = stage, page = this, shows = `${this.id} ${[...this.picked].join()}`;
    const top = side.dataset.shows === shows ? side.scrollTop : 0;
    const host: ScreenHost = {
      id: this.id,
      data,
      get design() {
        return page.design;
      },
      get wires() {
        return page.wires;
      },
      picked: [...this.picked],
      closed: this.desk.closed(),
      change: (kind, next, picked) => this.change(kind, next, picked),
      select: (ids, look) => this.select(ids, look),
      link: (from, to) => this.link(from, to),
      add: (what) => this.add(what),
      addLoose: (part) => this.addLoose(part),
      pick: (title, items, take, now) => stage.pick(title, items, take, now),
      glyph: (part, size) => stage.glyph(part, size),
      cell: (id, out) => stage.painter.drawCell(this.scene, id, out),
      say: (text) => stage.say(text),
      drop: () => this.host.drop(),
    };
    this.tell = screenPanel(side, host);
    side.dataset.shows = shows;
    side.scrollTop = top;
  }
}
