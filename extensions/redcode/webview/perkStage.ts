// What the two editors of the Perk Trees page share (docs/design/perk-trees.md): the picture with its zoom and its
// drags, the editor's marks over it, the panel at the side, and the steps of Undo and Redo. The game's trees are
// webview/perkTree.ts, a screen of the modder's own is webview/perkScreen.ts.

import type { PerkPreview } from "../src/perkState";
import type { PerkData } from "../src/perkTypes";
import { PerkPainter, type PerkScene, type PerkView } from "./perkDraw";
import { iconPicture, pickFrom, type IconSheet, type PickItem } from "./perkPanel";
import { el, sideSplitter, type SideDrawer } from "./viewerKit";

/** The point of the screen under the pointer, in the canvas's pixels (`px`) and in the page's (`cx`). */
export interface StagePoint {
  x: number;
  y: number;
  px: number;
  py: number;
  cx: number;
  cy: number;
}
/** What a press on the picture drags. */
export interface StageDrag {
  /** It begins at the press, not after the first few pixels. */
  now?: true;
  begin?(p: StagePoint): void;
  move(p: StagePoint, e: PointerEvent): void;
  /** Let go; the drag is over by then. */
  drop(p: StagePoint): void;
  /** Always, also when it is given up. */
  end?(): void;
}
/** An editor while it has the picture. */
export interface StageUser {
  readonly scene: PerkScene;
  /** What a press of the left button drags. None: the picture itself. */
  down(p: StagePoint, e: PointerEvent): StageDrag | undefined;
  click(p: StagePoint, e: MouseEvent): void;
  hover(p: StagePoint | undefined): void;
  marks(): SVGElement[];
  /** A key that no box takes. False: it is not this editor's. */
  key(e: KeyboardEvent, k: string, mod: boolean): boolean;
}

const Svg = "http://www.w3.org/2000/svg";
export const shape = (name: string, cls: string, at: Record<string, number | string>): SVGElement => {
  const s = document.createElementNS(Svg, name);
  s.setAttribute("class", cls);
  for (const [k, v] of Object.entries(at)) s.setAttribute(k, String(v));
  return s;
};

export class PerkStage {
  readonly body = el("div", "meshbody perkbody");
  readonly stage = el("div", "meshstage perkstage");
  readonly side = el("div", "meshside perkside");
  readonly painter: PerkPainter;
  readonly drawer: SideDrawer;
  private readonly canvas = el("canvas");
  private readonly over = document.createElementNS(Svg, "svg");
  private readonly ghost = el("canvas", "perkghost");
  private user: StageUser | undefined;
  view: PerkView = { x: 0, y: 0, k: 0.3 };
  private fitted = true;
  private asked = 0;
  private drag: { x: number; y: number; view: PerkView; moved: boolean; left: boolean; what?: StageDrag } | undefined;
  private picker: { close(): void } | undefined;

  constructor(
    readonly data: PerkData,
    pictures: (ImageBitmap | undefined)[],
    private readonly sheets: (IconSheet | undefined)[],
    width: number | undefined,
    onWidth: (w: number | undefined) => void,
  ) {
    this.painter = new PerkPainter(this.canvas);
    pictures.forEach((image, i) => {
      if (image) this.painter.take(data.art, i, image);
      image?.close();
    });
    this.stage.tabIndex = 0;
    this.over.setAttribute("class", "perkmarks");
    this.ghost.hidden = true;
    this.stage.append(this.canvas, this.over, this.ghost);
    this.body.append(this.stage, this.side);
    this.drawer = sideSplitter(this.body, this.side, { view: "perks", name: "Perk", width, onWidth });
    this.listen();
    new ResizeObserver(() => this.resize()).observe(this.stage);
  }

  /** Gives the picture to an editor. */
  use(user: StageUser): void {
    if (this.user === user) return;
    this.calm();
    this.user = user;
    this.fitted = true;
  }
  /** Ends what is under way: a drag, an open list. */
  calm(): void {
    this.picker?.close();
    this.letGo();
  }
  get dragging(): boolean {
    return !!this.drag?.moved || !!this.drag?.what?.now;
  }

  // --- the picture ------------------------------------------------------------------------------------------------

  draw(): void {
    if (this.asked) return;
    this.asked = requestAnimationFrame(() => {
      this.asked = 0;
      if (!this.user) return;
      if (this.canvas.width > 1) this.painter.draw(this.user.scene, this.view);
      this.over.replaceChildren(...this.user.marks());
    });
  }
  /** Page pixels for each unit of the screen. */
  get scale(): number {
    return (this.view.k * this.canvas.clientWidth) / Math.max(1, this.canvas.width);
  }
  /** A point of the screen on the page. */
  on(x: number, y: number): { x: number; y: number } {
    return { x: (x - this.view.x) * this.scale, y: (y - this.view.y) * this.scale };
  }
  /** The middle of what shows. */
  get middle(): { x: number; y: number } {
    return { x: this.view.x + this.canvas.width / this.view.k / 2, y: this.view.y + this.canvas.height / this.view.k / 2 };
  }
  private resize(): void {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.round(this.stage.clientWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(this.stage.clientHeight * dpr));
    if (this.fitted) this.fit();
    else this.draw();
  }
  fit(): void {
    if (!this.user) return;
    const { width, height } = this.canvas, { w, h } = this.user.scene.screen;
    const k = Math.min(width / w, height / h);
    this.view = { k, x: (w - width / k) / 2, y: (h - height / k) / 2 };
    this.fitted = true;
    this.draw();
  }
  /** Brings a point into the view, when it is out of it. */
  show(x: number, y: number): void {
    const { width, height } = this.canvas, { k } = this.view;
    if (x >= this.view.x && y >= this.view.y && x <= this.view.x + width / k && y <= this.view.y + height / k) return;
    this.view = { k, x: x - width / k / 2, y: y - height / k / 2 };
    this.fitted = false;
  }

  at(e: MouseEvent): StagePoint {
    const box = this.canvas.getBoundingClientRect();
    const dpr = this.canvas.width / Math.max(1, box.width);
    const [cx, cy] = [e.clientX - box.left, e.clientY - box.top];
    const [px, py] = [cx * dpr, cy * dpr];
    return { cx, cy, px, py, x: this.view.x + px / this.view.k, y: this.view.y + py / this.view.k };
  }

  private listen(): void {
    const { stage } = this;
    const list = (e: Event) => !!(e.target as HTMLElement).closest(".perkpick");
    stage.addEventListener("pointerdown", (e) => {
      if (this.drag || !this.user || list(e) || e.button > 1) return;
      const p = this.at(e), what = e.button === 0 ? this.user.down(p, e) : undefined;
      this.drag = { x: e.clientX, y: e.clientY, view: this.view, moved: false, left: e.button === 0, ...(what ? { what } : {}) };
      stage.focus({ preventScroll: true });
      stage.setPointerCapture(e.pointerId);
      // Or the middle button scrolls the page.
      if (e.button === 1) e.preventDefault();
      this.draw();
    });
    stage.addEventListener("pointermove", (e) => {
      const { drag } = this;
      if (!this.user || list(e)) return;
      const p = this.at(e);
      if (!drag) return this.user.hover(p);
      const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
      if (!drag.moved && !drag.what?.now && Math.hypot(dx, dy) < 4) return;
      if (!drag.moved) {
        drag.moved = true;
        if (!drag.what?.now) {
          stage.classList.add("moving");
          stage.title = "";
        }
        drag.what?.begin?.(p);
      }
      if (drag.what) drag.what.move(p, e);
      else {
        this.view = { ...drag.view, x: drag.view.x - dx / this.scale, y: drag.view.y - dy / this.scale };
        this.fitted = false;
      }
      this.draw();
    });
    const up = (e: PointerEvent) => {
      const { drag } = this;
      if (!drag || !this.user) return;
      this.letGo();
      if (e.type !== "pointerup") return;
      if (drag.moved || drag.what?.now) drag.what?.drop(this.at(e));
      else if (drag.left) this.user.click(this.at(e), e);
    };
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"] as const) stage.addEventListener(name, up);
    stage.addEventListener("pointerleave", () => !this.drag && this.user?.hover(undefined));
    stage.addEventListener(
      "wheel",
      (e) => {
        if (!this.user || list(e)) return;
        e.preventDefault();
        const p = this.at(e), { w, h } = this.user.scene.screen;
        const least = Math.min(this.canvas.width / w, this.canvas.height / h) / 2;
        const k = Math.max(least, Math.min(4, this.view.k * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015))));
        this.view = { k, x: p.x - p.px / k, y: p.y - p.py / k };
        this.fitted = false;
        this.draw();
      },
      { passive: false },
    );
  }
  private letGo(): void {
    const { drag } = this;
    this.drag = undefined;
    this.ghost.hidden = true;
    this.stage.classList.remove("moving", "linking");
    if (drag?.moved || drag?.what?.now) drag.what?.end?.();
    this.draw();
  }
  /** True: the key was the page's own. */
  key(e: KeyboardEvent): boolean {
    const typing = (e.target as HTMLElement).closest?.("input, textarea, select") as HTMLElement | null;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (e.altKey || !this.user) return false;
    if (typing) {
      // The box's own keys are the box's.
      if (e.key !== "Escape") return false;
      typing.blur();
      return true;
    }
    if (e.key === "Escape" && (this.picker || this.drag)) {
      if (this.picker) this.picker.close();
      else this.letGo();
      return true;
    }
    if (this.picker || this.drag) return false;
    if (!mod && k === "f") {
      this.fit();
      return true;
    }
    return this.user.key(e, k, mod);
  }

  /** A perk's cell under the pointer, while it is dragged to another place. */
  lift(slot: string, size: number): (p: StagePoint) => void {
    const { ghost } = this, dpr = window.devicePixelRatio || 1;
    size = Math.max(36, size);
    ghost.style.width = ghost.style.height = `${size}px`;
    ghost.width = ghost.height = Math.round(size * dpr);
    this.painter.drawCell(this.user!.scene, slot, ghost);
    ghost.hidden = false;
    return (p) => (ghost.style.transform = `translate(${p.cx - size / 2}px, ${p.cy - size / 2}px)`);
  }

  private saying = 0;
  /** A word over the picture, for a moment. */
  say(text: string): void {
    this.hush();
    const line = el("div", "perksaid", text);
    line.setAttribute("role", "status");
    this.stage.append(line);
    clearTimeout(this.saying);
    this.saying = window.setTimeout(() => line.remove(), 4000);
  }
  /** Takes the last thing it said away. */
  hush(): void {
    this.stage.querySelector(".perksaid")?.remove();
  }
  /** One of the game's pictures, for the page itself: an icon's record or a part. */
  glyph(key: string, size: number): HTMLElement {
    return iconPicture(this.data.art.parts[this.data.icons[key] ?? key], this.sheets, size);
  }
  /** A list over the picture. */
  pick(title: string, items: PickItem[], take: (key: string) => void, now?: string): void {
    this.picker?.close();
    this.picker = pickFrom(this.stage, title, items, (key, size) => this.glyph(key, size), now, take, () => {
      this.picker = undefined;
      this.stage.focus({ preventScroll: true });
    });
  }
}

/** The steps back and forth of one editor. `S`: everything a step brings back. */
export class Steps<S> {
  private back: S[] = [];
  private forth: S[] = [];
  private last = "";

  /** Keeps how it was. A `kind` that says "type:..." twice in a row is one step: a word is typed letter by letter. */
  keep(kind: string, was: S): void {
    if (!kind.startsWith("type:") || kind !== this.last) {
      this.back.push(was);
      if (this.back.length > 300) this.back.shift();
      this.forth = [];
    }
    this.last = kind;
  }
  /** The next typing is a step of its own. */
  part(): void {
    this.last = "";
  }
  undo(now: S): S | undefined {
    return this.step(this.back, this.forth, now);
  }
  redo(now: S): S | undefined {
    return this.step(this.forth, this.back, now);
  }
  private step(from: S[], to: S[], now: S): S | undefined {
    const s = from.pop();
    if (s !== undefined) to.push(now);
    this.last = "";
    return s;
  }
  clear(): void {
    this.back = [];
    this.forth = [];
    this.last = "";
  }
  get any(): { undo: boolean; redo: boolean } {
    return { undo: this.back.length > 0, redo: this.forth.length > 0 };
  }
}

/** What the page gives its two editors. */
export interface PerkDesk {
  readonly data: PerkData;
  readonly stage: PerkStage;
  readonly preview: PerkPreview;
  /** Why nothing can be changed; none when it can. */
  closed(): HTMLElement | undefined;
  readonly open: boolean;
  /** The bar: tabs, buttons and the line at the right. */
  bar(): void;
  /** Keeps how the page stands over a reload of the window. */
  keep(part: { selected?: string }): void;
  record(id: string): void;
}
