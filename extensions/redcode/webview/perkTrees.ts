// The Perk Trees page (docs/design/perk-trees.md): the game's six perk screens as the game draws them (PT1), and the
// modder's changes to them: perks dragged to other places, linked, and changed in the panel (PT2). The host
// (src/perkTreesView.ts) sends what it read from the game and keeps the changes in the project.

import { bareNeeds, changedTree, cleanChanges, mayNeed, movePerk, takeOutPerk, tidyChanges, type PerkChanges } from "../src/perkEdit";
import { previewPlayer, treeLook, type PerkPreview, type WireLink } from "../src/perkState";
import { fontFamily, type FromPerkPage, type PerkData, type PerkPlace, type PerkTree, type PerkTreePerk, type ToPerkPage } from "../src/perkTypes";
import { button, enterLeaves } from "./bbKit";
import { PerkPainter, placeAt, type PerkScene, type PerkView } from "./perkDraw";
import { iconPicture, perkPanel, pickFrom, press, type IconSheet, type PanelHost, type PickItem } from "./perkPanel";
import { el, sideSplitter, type SideDrawer } from "./viewerKit";

interface PageState {
  tree?: string;
  preview?: PerkPreview;
  /** A perk's record. */
  selected?: string;
  side?: number;
}

declare function acquireVsCodeApi(): { postMessage(m: FromPerkPage): void; getState(): PageState | undefined; setState(s: PageState): void };
const vscode = acquireVsCodeApi();
const state: PageState = vscode.getState() ?? {};
const keep = () => vscode.setState(state);

const Previews: { id: PerkPreview; label: string; title: string }[] = [
  { id: "locked", label: "Locked", title: "As a new V sees it: no level in the attribute, nothing bought" },
  { id: "ready", label: "Ready", title: "Every perk as it looks when it can be bought. The game never shows them all so at once." },
  { id: "bought", label: "Bought", title: "Every perk bought, at level 20" },
];

const root = document.getElementById("perks")!;
const bar = document.getElementById("bar")!;
const note = el("div", "perknote");
root.append(note);
note.textContent = "Reading the game's perk screens…";

interface Step {
  changes: PerkChanges;
  tree: PerkTree;
  selected?: string;
}
type Setup = Extract<ToPerkPage, { type: "setup" }>;
/** What the pointer does on the picture. */
type Hold =
  | { kind: "pan"; x: number; y: number; view: PerkView; moved: boolean; click: boolean }
  /** A perk on its way to another place. `good`: places where the game has a line for all its links. */
  | { kind: "perk"; x: number; y: number; perk: PerkTreePerk; moved: boolean; good: Set<string>; over?: string }
  | { kind: "link"; perk: PerkTreePerk; to: { x: number; y: number }; over?: string };

const Svg = "http://www.w3.org/2000/svg";
const shape = (name: string, cls: string, at: Record<string, number | string>): SVGElement => {
  const s = document.createElementNS(Svg, name);
  s.setAttribute("class", cls);
  for (const [k, v] of Object.entries(at)) s.setAttribute(k, String(v));
  return s;
};

/** The page, once the data is there. */
class Page {
  /** The tree as the game has it, and with the changes. */
  private tree: PerkTree;
  private now!: PerkTree;
  private links!: Map<string, WireLink[]>;
  private scene!: PerkScene;
  private view: PerkView = { x: 0, y: 0, k: 0.3 };
  private fitted = true;
  private asked = 0;
  private readonly canvas = el("canvas");
  private readonly painter: PerkPainter;
  private readonly stage = el("div", "meshstage perkstage");
  /** The editor's own marks over the game's picture. */
  private readonly marks = document.createElementNS(Svg, "svg");
  private readonly ghost = el("canvas", "perkghost");
  private readonly side = el("div", "meshside perkside");
  private readonly drawer: SideDrawer;
  private readonly tabs = new Map<string, HTMLButtonElement>();
  private readonly previews = new Map<PerkPreview, HTMLButtonElement>();
  private readonly status = el("span", "dim");
  private readonly undoButton = button("↶", "Undo (Ctrl+Z)", () => this.step(this.undo, this.redo));
  private readonly redoButton = button("↷", "Redo (Ctrl+Y)", () => this.step(this.redo, this.undo));
  private readonly applyButton = button("Apply", "Write the changed trees into the project. Pack and install as always", () => this.host({ type: "apply" }), "main");
  private readonly backButton = button("Back to the Game's", "Take the changed trees out of the project. Your changes stay here", () => this.host({ type: "back" }));

  private setup: Setup = { type: "setup", changes: {}, applied: false, made: false };
  private changes: PerkChanges = {};
  private undo: Step[] = [];
  private redo: Step[] = [];
  private lastKind = "";
  private busy = false;
  /** The changes wait a moment before they go to the host: a word changes them at every letter. */
  private waiting = 0;
  private hold: Hold | undefined;
  private tell: () => void = () => undefined;
  private picker: { close(): void } | undefined;

  constructor(
    private readonly data: PerkData,
    pictures: (ImageBitmap | undefined)[],
    private readonly sheets: (IconSheet | undefined)[],
  ) {
    this.painter = new PerkPainter(this.canvas);
    pictures.forEach((image, i) => {
      if (image) this.painter.take(data.art, i, image);
      image?.close();
    });
    this.tree = data.trees.find((t) => t.id === state.tree) ?? data.trees[0];
    this.stage.tabIndex = 0;
    this.marks.setAttribute("class", "perkmarks");
    this.ghost.hidden = true;
    this.stage.append(this.canvas, this.marks, this.ghost);
    const body = el("div", "meshbody perkbody");
    body.append(this.stage, this.side);
    root.replaceChildren(body);
    this.drawer = sideSplitter(body, this.side, {
      view: "perks",
      name: "Perk",
      width: state.side,
      onWidth: (w) => {
        state.side = w;
        keep();
      },
    });

    const trees = el("div", "perktabs");
    for (const t of data.trees) {
      const b = button(t.name, `${t.name}: ${t.perks.length} perks`, () => this.show(t));
      this.tabs.set(t.id, b);
      trees.append(b);
    }
    const looks = el("div", "perktabs");
    looks.append(el("span", "dim", "Preview"));
    for (const p of Previews) {
      const b = button(p.label, p.title, () => {
        state.preview = p.id;
        keep();
        this.dress();
      });
      this.previews.set(p.id, b);
      looks.append(b);
    }
    bar.replaceChildren(trees, el("span", "spacer"), looks, button("Fit", "Show the whole screen (F)", () => this.fit()), this.undoButton, this.redoButton, this.status, this.backButton, this.applyButton);

    this.listen();
    new ResizeObserver(() => this.resize()).observe(this.stage);
    this.dress();
  }

  // --- the changes ------------------------------------------------------------------------------------------------

  private get open(): boolean {
    return !!this.setup.dir && !this.setup.error;
  }
  /** How things stand in the project. For the same project the page's own changes stay: they are the newer ones. */
  told(setup: Setup): void {
    const other = setup.dir !== this.setup.dir || !!setup.error !== !!this.setup.error;
    this.setup = setup;
    if (!other) return this.drawBar();
    clearTimeout(this.waiting);
    this.waiting = 0;
    this.picker?.close();
    this.letGo();
    this.changes = tidyChanges(this.data, setup.changes);
    this.undo = [];
    this.redo = [];
    this.lastKind = "";
    this.dress();
  }
  setBusy(on: boolean): void {
    this.busy = on;
    this.drawBar();
  }
  private host(m: FromPerkPage): void {
    this.send();
    vscode.postMessage(m);
  }
  private send(): void {
    if (!this.waiting) return;
    clearTimeout(this.waiting);
    this.waiting = 0;
    vscode.postMessage({ type: "changes", changes: this.changes });
  }

  private change(kind: string, next: PerkChanges): void {
    if (!this.open) return;
    const typed = kind.startsWith("type:");
    next = tidyChanges(this.data, cleanChanges(next));
    if (JSON.stringify(next) === JSON.stringify(this.changes)) return;
    if (!typed || kind !== this.lastKind) {
      this.undo.push({ changes: this.changes, tree: this.tree, selected: state.selected });
      if (this.undo.length > 300) this.undo.shift();
      this.redo = [];
    }
    this.lastKind = kind;
    this.changes = next;
    this.changed();
    this.dress(typed);
  }
  private changed(): void {
    this.setup = { ...this.setup, applied: false };
    clearTimeout(this.waiting);
    this.waiting = window.setTimeout(() => this.send(), 250);
  }
  /** Undo and Redo show the perk they change. */
  private step(from: Step[], to: Step[]): void {
    const s = from.pop();
    if (!s) return;
    to.push({ changes: this.changes, tree: s.tree, selected: s.selected });
    this.picker?.close();
    this.changes = s.changes;
    this.lastKind = "";
    this.tree = s.tree;
    state.tree = s.tree.id;
    state.selected = s.selected;
    keep();
    this.changed();
    this.dress();
  }

  private drawBar(): void {
    const any = Object.keys(this.changes).length > 0, { made } = this.setup;
    // A change on its way is newer than the host's answer.
    const applied = this.setup.applied && !this.waiting;
    for (const [id, b] of this.tabs) {
      const t = this.data.trees.find((x) => x.id === id)!;
      const n = t.perks.filter((p) => this.changes[p.id]).length;
      b.classList.toggle("changed", n > 0);
      b.title = `${t.name}: ${t.perks.length} perks${n ? `, ${n} changed` : ""}`;
    }
    this.undoButton.disabled = !this.undo.length;
    this.redoButton.disabled = !this.redo.length;
    this.applyButton.disabled = !this.open || this.busy || applied || (!any && !made);
    this.backButton.disabled = !this.open || this.busy || !made;
    this.status.textContent = !this.open ? "" : applied ? "In the project" : any || made ? "Not applied yet" : "The game's own";
  }

  // --- the picture ------------------------------------------------------------------------------------------------

  private show(tree: PerkTree): void {
    if (tree === this.tree) return;
    this.tree = tree;
    state.tree = tree.id;
    state.selected = undefined;
    this.lastKind = "";
    this.picker?.close();
    keep();
    this.dress();
  }

  /** The tree in the preview's look. `typed`: a box of the panel is being typed in, so the panel stays. */
  private dress(typed = false): void {
    const { art, icons, texts } = this.data;
    const { tree } = this;
    const screen = tree.relic ? art.relic : art.attribute;
    const now = (this.now = changedTree(this.data, tree, this.changes));
    this.links = new Map(Object.entries(screen.links));
    const player = previewPlayer(state.preview ?? "bought", now.perks);
    const look = treeLook(now.perks, this.links, player, tree.relic);
    if (state.selected && !now.perks.some((p) => p.id === state.selected)) state.selected = undefined;
    this.scene = { art, icons, texts, screen, tree: now, look, level: player.level, selected: this.slotOf(state.selected) };
    for (const [id, b] of this.tabs) press(b, id === tree.id);
    for (const [id, b] of this.previews) press(b, id === (state.preview ?? "bought"));
    this.drawBar();
    this.draw();
    if (typed) this.tell();
    else this.panel();
  }
  private slotOf(id: string | undefined): string | undefined {
    return id ? this.now.perks.find((p) => p.id === id)?.slot : undefined;
  }
  private perkIn(slot: string | undefined): PerkTreePerk | undefined {
    return slot ? (this.scene.look.cells.get(slot)?.perk as PerkTreePerk | undefined) : undefined;
  }

  private draw(): void {
    if (this.asked) return;
    this.asked = requestAnimationFrame(() => {
      this.asked = 0;
      if (this.canvas.width > 1) this.painter.draw(this.scene, this.view);
      this.drawMarks();
    });
  }

  /** Page pixels for each unit of the screen. */
  private get scale(): number {
    return (this.view.k * this.canvas.clientWidth) / Math.max(1, this.canvas.width);
  }
  private boxOf(p: PerkPlace): { x: number; y: number; w: number; h: number } {
    const k = this.scale;
    return { x: (p.m[4] - this.view.x) * k, y: (p.m[5] - this.view.y) * k, w: p.w * p.m[0] * k, h: p.h * p.m[3] * k };
  }
  private placeOf(slot: string | undefined): PerkPlace | undefined {
    return slot ? this.scene.screen.places.find((p) => p.slot === slot) : undefined;
  }
  /** The perk whose round handle shows, and where it is. */
  private handle(): { perk: PerkTreePerk; x: number; y: number } | undefined {
    if (!this.open || (this.hold && this.hold.kind !== "link")) return undefined;
    const perk = this.hold?.kind === "link" ? this.hold.perk : (this.perkIn(this.scene.hover) ?? this.perkIn(this.scene.selected));
    const place = this.placeOf(perk?.slot);
    if (!perk || !place) return undefined;
    const b = this.boxOf(place);
    return { perk, x: b.x + b.w / 2, y: b.y };
  }

  private drawMarks(): void {
    const { hold } = this, out: SVGElement[] = [];
    const frame = (p: PerkPlace, cls: string, gap = 3) => {
      const b = this.boxOf(p);
      out.push(shape("rect", cls, { x: b.x - gap, y: b.y - gap, width: b.w + 2 * gap, height: b.h + 2 * gap }));
    };
    const middle = (slot: string | undefined) => {
      const p = this.placeOf(slot), b = p && this.boxOf(p);
      return b && { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    };
    // Needs that work and that the game has no line for.
    for (const n of bareNeeds(this.now.perks, this.links)) {
      const a = middle(this.slotOf(n.from)), b = middle(this.slotOf(n.to));
      if (a && b) out.push(shape("line", "bare", { x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
    }
    for (const p of this.now.perks) {
      const place = this.changes[p.id] && this.placeOf(p.slot);
      if (!place) continue;
      const b = this.boxOf(place);
      out.push(shape("circle", "mine", { cx: b.x + b.w - 2, cy: b.y + 2, r: 4 }));
    }
    if (hold?.kind === "perk" && hold.moved) {
      for (const p of this.places()) {
        const taken = this.scene.look.cells.has(p.slot), over = p.slot === hold.over;
        if (!taken || over || hold.good.has(p.slot)) frame(p, `place${hold.good.has(p.slot) ? " good" : ""}${over ? " over" : ""}`);
      }
    }
    if (hold?.kind === "link") {
      const from = middle(hold.perk.slot)!, lines = new Set((this.links.get(hold.perk.slot) ?? []).map((l) => l.target));
      for (const p of this.now.perks) {
        const may = p.id !== hold.perk.id && mayNeed(this.now.perks, hold.perk.id, p.id) === "yes", over = p.slot === hold.over;
        const place = (may || over) && this.placeOf(p.slot);
        if (place && (over || lines.has(p.slot))) frame(place, `place${may && lines.has(p.slot) ? " good" : ""}${over ? (may ? " over" : " over no") : ""}`);
      }
      out.push(shape("line", "pull", { x1: from.x, y1: from.y, x2: hold.to.x, y2: hold.to.y }));
    }
    const h = this.handle();
    if (h) out.push(shape("circle", "handle", { cx: h.x, cy: h.y, r: 7 }));
    this.marks.replaceChildren(...out);
  }
  /** The places of this screen that a perk can go to. */
  private places(): PerkPlace[] {
    return this.scene.screen.places.filter((p) => this.data.places[p.slot]?.relic === this.tree.relic);
  }

  private resize(): void {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.round(this.stage.clientWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(this.stage.clientHeight * dpr));
    if (this.fitted) this.fit();
    else this.draw();
  }

  private fit(): void {
    const { width, height } = this.canvas;
    const { w, h } = this.scene.screen;
    const k = Math.min(width / w, height / h);
    this.view = { k, x: (w - width / k) / 2, y: (h - height / k) / 2 };
    this.fitted = true;
    this.draw();
  }

  /** The point of the screen under the pointer, in the canvas's pixels and in the page's. */
  private at(e: MouseEvent): { x: number; y: number; px: number; py: number; cx: number; cy: number } {
    const box = this.canvas.getBoundingClientRect();
    const dpr = this.canvas.width / Math.max(1, box.width);
    const [cx, cy] = [e.clientX - box.left, e.clientY - box.top];
    const [px, py] = [cx * dpr, cy * dpr];
    return { cx, cy, px, py, x: this.view.x + px / this.view.k, y: this.view.y + py / this.view.k };
  }

  private select(id: string | undefined, look = false): void {
    if (id !== state.selected) this.lastKind = "";
    state.selected = id;
    this.scene.selected = this.slotOf(id);
    keep();
    if (id) this.drawer.open();
    const place = look ? this.placeOf(this.scene.selected) : undefined;
    if (place) {
      // A perk named in the panel may be out of the view.
      const { width, height } = this.canvas;
      const { k } = this.view;
      const [x, y] = [place.m[4] + place.w / 2, place.m[5] + place.h / 2];
      if (x < this.view.x || y < this.view.y || x > this.view.x + width / k || y > this.view.y + height / k) {
        this.view = { k, x: x - width / k / 2, y: y - height / k / 2 };
        this.fitted = false;
      }
    }
    this.draw();
    this.panel();
  }

  private overHandle(p: { cx: number; cy: number }): boolean {
    const h = this.handle();
    return !!h && Math.hypot(p.cx - h.x, p.cy - h.y) <= 11;
  }

  private listen(): void {
    const { stage } = this;
    const start = (e: PointerEvent): Hold | undefined => {
      const p = this.at(e), pan: Hold = { kind: "pan", x: e.clientX, y: e.clientY, view: this.view, moved: false, click: e.button === 0 };
      if (e.button === 1) return pan;
      if (e.button !== 0) return undefined;
      if (this.open && this.overHandle(p)) return { kind: "link", perk: this.handle()!.perk, to: { x: p.cx, y: p.cy } };
      const perk = this.open ? this.perkIn(placeAt(this.scene, p.x, p.y)) : undefined;
      return perk ? { kind: "perk", x: e.clientX, y: e.clientY, perk, moved: false, good: new Set() } : pan;
    };
    stage.addEventListener("pointerdown", (e) => {
      if (this.hold || (e.target as HTMLElement).closest(".perkpick")) return;
      this.hold = start(e);
      if (!this.hold) return;
      stage.focus({ preventScroll: true });
      stage.setPointerCapture(e.pointerId);
      // Or the middle button scrolls the page.
      if (e.button === 1) e.preventDefault();
      this.draw();
    });
    stage.addEventListener("pointermove", (e) => {
      const { hold } = this;
      if ((e.target as HTMLElement).closest(".perkpick")) return;
      const p = this.at(e);
      if (!hold) {
        const on = this.overHandle(p);
        stage.classList.toggle("linking", on);
        if (!on) this.hover(placeAt(this.scene, p.x, p.y));
        else stage.title = `Drag to the perk that should need ${this.handle()!.perk.name}`;
        return;
      }
      if (hold.kind === "link") {
        hold.to = { x: p.cx, y: p.cy };
        const slot = placeAt(this.scene, p.x, p.y);
        hold.over = slot === hold.perk.slot ? undefined : slot;
        return this.draw();
      }
      const [dx, dy] = [e.clientX - hold.x, e.clientY - hold.y];
      if (!hold.moved && Math.hypot(dx, dy) < 4) return;
      if (hold.kind === "pan") {
        hold.moved = true;
        stage.classList.add("moving");
        this.view = { ...hold.view, x: hold.view.x - dx / this.scale, y: hold.view.y - dy / this.scale };
        this.fitted = false;
        return this.draw();
      }
      if (!hold.moved) this.lift(hold);
      const size = this.ghost.clientWidth / 2;
      this.ghost.style.transform = `translate(${p.cx - size}px, ${p.cy - size}px)`;
      const over = placeAt({ ...this.scene, screen: { ...this.scene.screen, places: this.places() } }, p.x, p.y, true);
      hold.over = over === hold.perk.slot ? undefined : over;
      this.draw();
    });
    const up = (e: PointerEvent) => {
      const { hold } = this, dropped = e.type === "pointerup";
      if (!hold) return;
      this.letGo();
      if (!dropped) return;
      if (hold.kind === "link") return this.link(hold.perk, this.perkIn(hold.over));
      if (hold.kind === "perk" && hold.moved) {
        if (!hold.over) return;
        state.selected = hold.perk.id;
        return this.change("move", movePerk(this.data, this.tree, this.changes, hold.perk.id, hold.over));
      }
      if (hold.moved || (hold.kind === "pan" && !hold.click)) return;
      const p = this.at(e);
      this.select(this.perkIn(placeAt(this.scene, p.x, p.y))?.id);
    };
    stage.addEventListener("pointerup", up);
    stage.addEventListener("pointercancel", up);
    stage.addEventListener("lostpointercapture", up);
    stage.addEventListener("pointerleave", () => !this.hold && this.hover(undefined));
    stage.addEventListener(
      "wheel",
      (e) => {
        if ((e.target as HTMLElement).closest(".perkpick")) return;
        e.preventDefault();
        const p = this.at(e);
        const least = Math.min(this.canvas.width / this.scene.screen.w, this.canvas.height / this.scene.screen.h) / 2;
        const k = Math.max(least, Math.min(4, this.view.k * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015))));
        this.view = { k, x: p.x - p.px / k, y: p.y - p.py / k };
        this.fitted = false;
        this.draw();
      },
      { passive: false },
    );
    document.addEventListener("keydown", (e) => this.key(e));
    enterLeaves();
  }

  private key(e: KeyboardEvent): void {
    const typing = (e.target as HTMLElement).closest?.("input, textarea, select") as HTMLElement | null;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (e.altKey) return;
    if (typing) {
      // The box's own keys are the box's.
      if (e.key !== "Escape") return;
      typing.blur();
    } else if (mod && k === "z" && !e.shiftKey) this.step(this.undo, this.redo);
    else if (mod && (k === "y" || (k === "z" && e.shiftKey))) this.step(this.redo, this.undo);
    else if (mod) return;
    else if (e.key === "Escape") {
      if (this.picker) this.picker.close();
      else if (this.hold) this.letGo();
      else if (state.selected) this.select(undefined);
      else return;
    } else if (this.picker || this.hold) return;
    else if (k === "f") this.fit();
    else if (e.key === "Delete" && this.open && state.selected) this.change("out", takeOutPerk(this.changes, state.selected));
    else return;
    e.preventDefault();
    // Not VS Code's too: it would undo the last typing in a box as well.
    e.stopPropagation();
  }

  /** A perk leaves its place, under the pointer. */
  private lift(hold: Extract<Hold, { kind: "perk" }>): void {
    hold.moved = true;
    const { perk } = hold, place = this.placeOf(perk.slot), dpr = window.devicePixelRatio || 1;
    const size = Math.max(36, place ? Math.max(this.boxOf(place).w, this.boxOf(place).h) * 1.1 : 0);
    this.ghost.style.width = this.ghost.style.height = `${size}px`;
    this.ghost.width = this.ghost.height = Math.round(size * dpr);
    this.painter.drawCell(this.scene, perk.slot, this.ghost);
    this.ghost.hidden = false;
    this.stage.classList.add("moving");
    this.stage.title = "";
    for (const p of this.places()) {
      if (p.slot === perk.slot) continue;
      const after = changedTree(this.data, this.tree, movePerk(this.data, this.tree, this.changes, perk.id, p.slot)).perks;
      const other = this.perkIn(p.slot)?.id;
      if (!bareNeeds(after, this.links).some((n) => [n.from, n.to].some((id) => id === perk.id || id === other))) hold.good.add(p.slot);
    }
  }
  private letGo(): void {
    this.hold = undefined;
    this.ghost.hidden = true;
    this.stage.classList.remove("moving", "linking");
    this.draw();
  }

  /** `to` needs `from` from now on. */
  private link(from: PerkTreePerk, to: PerkTreePerk | undefined): void {
    if (!to) return;
    const may = mayNeed(this.now.perks, from.id, to.id);
    if (may === "already") return this.say(`${to.name} already needs ${from.name}.`);
    if (may === "circle") return this.say(`${from.name} needs ${to.name} itself, so neither could be bought.`);
    state.selected = to.id;
    this.change("link", { ...this.changes, [to.id]: { ...this.changes[to.id], requires: [...to.requires, from.id] } });
  }
  private saying = 0;
  /** A word over the picture, for a moment. */
  private say(text: string): void {
    this.stage.querySelector(".perksaid")?.remove();
    const line = el("div", "perksaid", text);
    line.setAttribute("role", "status");
    this.stage.append(line);
    clearTimeout(this.saying);
    this.saying = window.setTimeout(() => line.remove(), 4000);
  }

  private hover(slot: string | undefined): void {
    this.stage.title = this.perkIn(slot)?.name ?? "";
    if (this.scene.hover === slot) return;
    this.scene.hover = slot;
    this.stage.classList.toggle("over", !!slot);
    this.draw();
  }

  // --- the panel --------------------------------------------------------------------------------------------------

  private closed(): HTMLElement | undefined {
    if (this.open) return undefined;
    const box = el("div", "perkclosed");
    if (this.setup.error) box.append(el("p", "warn", this.setup.error));
    else box.append(el("p", "", "Open a project to change the perks."), button("New Project...", "Make a WolvenKit project in a folder", () => vscode.postMessage({ type: "newProject" }), "main"));
    return box;
  }
  private panel(): void {
    const top = this.side.scrollTop, same = this.side.dataset.perk === (state.selected ?? "");
    const page = this;
    const host: PanelHost = {
      data: this.data,
      tree: this.tree,
      now: this.now,
      links: this.links,
      get changes() {
        return page.changes;
      },
      closed: this.closed(),
      change: (kind, next) => this.change(kind, next),
      select: (id, look) => this.select(id, look),
      pick: (title, items, take, now) => this.pick(title, items, take, now),
      cell: (id, out) => this.painter.drawCell(this.scene, this.slotOf(id) ?? "", out),
      record: (id) => vscode.postMessage({ type: "record", path: id }),
    };
    this.tell = perkPanel(this.side, host, state.selected);
    this.side.dataset.perk = state.selected ?? "";
    if (same) this.side.scrollTop = top;
  }
  private pick(title: string, items: PickItem[], take: (key: string) => void, now?: string): void {
    this.picker?.close();
    this.picker = pickFrom(this.stage, title, items, (icon) => iconPicture(this.data.art, this.data.icons[icon], this.sheets, 40), now, take, () => {
      this.picker = undefined;
      this.stage.focus({ preventScroll: true });
    });
  }
}

let page: Page | undefined;
let waiting: Setup | undefined;
window.addEventListener("message", (e: MessageEvent<ToPerkPage>) => {
  const m = e.data;
  if (m.type === "progress") note.textContent = m.text;
  else if (m.type === "error") {
    note.textContent = m.text;
    root.replaceChildren(note);
  } else if (m.type === "data") void begin(m);
  else if (m.type === "busy") page?.setBusy(m.on);
  else if (m.type === "setup") page ? page.told(m) : (waiting = m);
});

/** Loads the pictures and the font, then shows the page: a screen drawn as they come would look broken. */
async function begin(m: Extract<ToPerkPage, { type: "data" }>): Promise<void> {
  note.textContent = "Loading the game's pictures…";
  const failed = (what: string) => (err: unknown) => {
    vscode.postMessage({ type: "log", text: `${what}: ${err}` });
    return undefined;
  };
  const { art, icons } = m.data;
  const withIcons = new Set(Object.values(icons).map((i) => art.parts[i]?.texture));
  const sheets: (IconSheet | undefined)[] = [];
  const pictures = m.textures.map((url, i) =>
    fetch(url)
      .then((r) => r.blob())
      .then(async (b) => {
        const image = await createImageBitmap(b, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
        if (withIcons.has(i)) sheets[i] = { url: URL.createObjectURL(b), w: image.width, h: image.height };
        return image;
      })
      .catch(failed(art.textures[i])),
  );
  const fonts = Object.entries(m.fonts).map(([weight, url]) =>
    new FontFace(fontFamily(weight), `url("${url}")`)
      .load()
      .then((f) => void document.fonts.add(f))
      .catch(failed(`font ${weight}`)),
  );
  try {
    await Promise.all(fonts);
    page = new Page(m.data, await Promise.all(pictures), sheets);
    if (waiting) page.told(waiting);
  } catch (err) {
    note.textContent = err instanceof Error ? err.message : String(err);
    root.replaceChildren(note);
  }
}
vscode.postMessage({ type: "ready" });
