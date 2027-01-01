// One of the game's own perk trees in the editor (docs/design/perk-trees.md, PT1 and PT2): perks dragged to other places,
// linked, and changed in the panel (webview/perkPanel.ts). The rules are in src/perkEdit.ts.

import { addPerk, bareNeeds, changedTree, cleanChanges, emptyPlaces, mayNeed, movePerk, takeOutPerk, tidyChanges, type PerkChanges } from "../src/perkEdit";
import type { BornPerks } from "../src/perkNew";
import { previewPlayer, treeLook, type WireLink } from "../src/perkState";
import type { PerkPlace, PerkTree, PerkTreePerk } from "../src/perkTypes";
import { placeAt, type PerkScene } from "./perkDraw";
import { perkPanel, type PanelHost } from "./perkPanel";
import { shape, Steps, type PerkDesk, type StageDrag, type StagePoint, type StageUser } from "./perkStage";

interface Step {
  changes: PerkChanges;
  tree: PerkTree;
  selected?: string;
}
/** A perk on its way to another place (`good`: where the game has a line for all its links), or a link being drawn. */
type Hold = { kind: "perk"; perk: PerkTreePerk; good: Set<string>; over?: string } | { kind: "link"; perk: PerkTreePerk; to: { x: number; y: number }; over?: string };

export class TreeEditor implements StageUser {
  /** The tree as the game has it, and with the changes. */
  tree: PerkTree;
  private now!: PerkTree;
  private links!: Map<string, WireLink[]>;
  scene!: PerkScene;
  changes: PerkChanges = {};
  readonly steps = new Steps<Step>();
  private hold: Hold | undefined;
  /** The next click puts a new perk in an empty place. */
  private placing = false;
  private tell: () => void = () => undefined;

  constructor(
    private readonly desk: PerkDesk,
    private readonly host: { /** The changes are other ones now. */ changed(): void; /** Undo went to another tree. */ turned(tree: PerkTree): void; /** New perks that Apply has written before. */ born(): BornPerks; /** No save has this one. */ forget(id: string): void },
    tree: PerkTree,
    public selected: string | undefined,
  ) {
    this.tree = tree;
  }

  show(tree: PerkTree): void {
    if (tree === this.tree) return;
    this.tree = tree;
    this.placing = false;
    this.selected = undefined;
    this.steps.part();
  }
  take(changes: PerkChanges): void {
    this.changes = tidyChanges(this.desk.data, changes);
    this.placing = false;
    this.steps.clear();
  }

  private change(kind: string, next: PerkChanges): void {
    if (!this.desk.open) return;
    next = tidyChanges(this.desk.data, cleanChanges(next));
    if (JSON.stringify(next) === JSON.stringify(this.changes)) return;
    this.steps.keep(kind, { changes: this.changes, tree: this.tree, selected: this.selected });
    this.changes = next;
    this.host.changed();
    this.dress(kind.startsWith("type:"));
  }
  /** Undo and Redo show the perk they change. */
  step(way: "undo" | "redo"): void {
    const s = this.steps[way]({ changes: this.changes, tree: this.tree, selected: this.selected });
    if (!s) return;
    this.desk.stage.calm();
    this.placing = false;
    this.changes = s.changes;
    this.selected = s.selected;
    this.host.changed();
    if (this.tree !== s.tree) this.host.turned((this.tree = s.tree));
    this.dress();
  }

  /** The tree in the preview's look. `typed`: a box of the panel is being typed in, so the panel stays. */
  dress(typed = false): void {
    const { data, preview, stage } = this.desk, { art, icons, texts } = data, { tree } = this;
    const screen = tree.relic ? art.relic : art.attribute;
    const now = (this.now = changedTree(data, tree, this.changes));
    this.links = new Map(Object.entries(screen.links));
    const player = previewPlayer(preview, now.perks);
    if (this.selected && !now.perks.some((p) => p.id === this.selected)) this.selected = undefined;
    this.desk.keep({ selected: this.selected });
    this.scene = { art, icons, texts, screen, tree: now, look: treeLook(now.perks, this.links, player, tree.relic), level: player.level, selected: this.slotOf(this.selected), hover: undefined };
    stage.use(this);
    stage.stage.classList.toggle("placing", this.placing);
    this.desk.bar();
    stage.draw();
    if (typed) this.tell();
    else this.panel();
  }
  /** Apply has written the new perks there are, or one is forgotten: the panel's list of those taken out. */
  bornNow(): void {
    if (!this.selected && !this.desk.stage.dragging) this.panel();
  }
  /** Another page has the picture now. */
  rest(): void {
    if (this.placing) this.place(false);
  }
  private place(on: boolean): void {
    this.placing = on;
    this.desk.stage.stage.classList.toggle("placing", on);
    if (on) this.desk.stage.say("Click an empty place.");
    else this.desk.stage.hush();
    this.desk.stage.draw();
  }
  private put(p: StagePoint): void {
    const slot = placeAt({ ...this.scene, screen: { ...this.scene.screen, places: this.places() } }, p.x, p.y, true), made = slot && addPerk(this.desk.data, this.tree, this.changes, this.host.born(), slot);
    if (!made) return this.desk.stage.say("Click an empty place, or press Esc.");
    this.place(false);
    this.change("new", made.changes);
    this.select(made.id);
  }
  private slotOf(id: string | undefined): string | undefined {
    return id ? this.now.perks.find((p) => p.id === id)?.slot : undefined;
  }
  private perkIn(slot: string | undefined): PerkTreePerk | undefined {
    return slot ? (this.scene.look.cells.get(slot)?.perk as PerkTreePerk | undefined) : undefined;
  }

  private boxOf(p: PerkPlace): { x: number; y: number; w: number; h: number } {
    const { stage } = this.desk, k = stage.scale;
    return { ...stage.on(p.m[4], p.m[5]), w: p.w * p.m[0] * k, h: p.h * p.m[3] * k };
  }
  private placeOf(slot: string | undefined): PerkPlace | undefined {
    return slot ? this.scene.screen.places.find((p) => p.slot === slot) : undefined;
  }
  /** The perk whose round handle shows, and where it is. */
  private handle(): { perk: PerkTreePerk; x: number; y: number } | undefined {
    if (!this.desk.open || this.placing || this.hold?.kind === "perk") return undefined;
    const perk = this.hold?.perk ?? this.perkIn(this.scene.hover) ?? this.perkIn(this.scene.selected);
    const place = this.placeOf(perk?.slot);
    if (!perk || !place) return undefined;
    const b = this.boxOf(place);
    return { perk, x: b.x + b.w / 2, y: b.y };
  }
  private overHandle(p: StagePoint): boolean {
    const h = this.handle();
    return !!h && Math.hypot(p.cx - h.x, p.cy - h.y) <= 11;
  }

  marks(): SVGElement[] {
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
    if (hold?.kind === "perk") {
      for (const p of this.places()) {
        const taken = this.scene.look.cells.has(p.slot), over = p.slot === hold.over;
        if (!taken || over || hold.good.has(p.slot)) frame(p, `place${hold.good.has(p.slot) ? " good" : ""}${over ? " over" : ""}`);
      }
    } else if (hold) {
      const from = middle(hold.perk.slot)!, lines = new Set((this.links.get(hold.perk.slot) ?? []).map((l) => l.target));
      for (const p of this.now.perks) {
        const may = p.id !== hold.perk.id && mayNeed(this.now.perks, hold.perk.id, p.id) === "yes", over = p.slot === hold.over;
        const place = (may || over) && this.placeOf(p.slot);
        if (place && (over || lines.has(p.slot))) frame(place, `place${may && lines.has(p.slot) ? " good" : ""}${over ? (may ? " over" : " over no") : ""}`);
      }
      out.push(shape("line", "pull", { x1: from.x, y1: from.y, x2: hold.to.x, y2: hold.to.y }));
    }
    if (this.placing) {
      const empty = new Set(emptyPlaces(this.desk.data, this.tree, this.changes));
      for (const p of this.places()) if (empty.has(p.slot)) frame(p, "place good");
    }
    const h = this.handle();
    if (h) out.push(shape("circle", "handle", { cx: h.x, cy: h.y, r: 7 }));
    return out;
  }
  /** The places of this screen that a perk can go to. */
  private places(): PerkPlace[] {
    return this.scene.screen.places.filter((p) => this.desk.data.places[p.slot]?.relic === this.tree.relic);
  }

  private select(id: string | undefined, look = false): void {
    const { stage } = this.desk;
    if (id !== this.selected) this.steps.part();
    this.selected = id;
    this.scene.selected = this.slotOf(id);
    this.desk.keep({ selected: id });
    if (id) stage.drawer.open();
    const place = look ? this.placeOf(this.scene.selected) : undefined;
    if (place) stage.show(place.m[4] + place.w / 2, place.m[5] + place.h / 2);
    stage.draw();
    this.panel();
  }

  down(p: StagePoint): StageDrag | undefined {
    if (!this.desk.open || this.placing) return undefined;
    if (this.overHandle(p)) return this.linking(this.handle()!.perk, p);
    const perk = this.perkIn(placeAt(this.scene, p.x, p.y));
    return perk && this.moving(perk);
  }
  private linking(perk: PerkTreePerk, p: StagePoint): StageDrag {
    const hold: Hold = (this.hold = { kind: "link", perk, to: { x: p.cx, y: p.cy } });
    return {
      now: true,
      move: (q) => {
        hold.to = { x: q.cx, y: q.cy };
        const slot = placeAt(this.scene, q.x, q.y);
        hold.over = slot === perk.slot ? undefined : slot;
      },
      drop: () => this.link(perk, this.perkIn(hold.over)),
      end: () => (this.hold = undefined),
    };
  }
  /** A perk leaves its place, under the pointer. */
  private moving(perk: PerkTreePerk): StageDrag {
    const { data, stage } = this.desk, hold: Hold & { kind: "perk" } = { kind: "perk", perk, good: new Set() };
    let carry: (p: StagePoint) => void = () => undefined;
    return {
      begin: () => {
        this.hold = hold;
        const place = this.placeOf(perk.slot), b = place && this.boxOf(place);
        carry = stage.lift(perk.slot, b ? Math.max(b.w, b.h) * 1.1 : 0);
        for (const p of this.places()) {
          if (p.slot === perk.slot) continue;
          const after = changedTree(data, this.tree, movePerk(data, this.tree, this.changes, perk.id, p.slot)).perks;
          const other = this.perkIn(p.slot)?.id;
          if (!bareNeeds(after, this.links).some((n) => [n.from, n.to].some((id) => id === perk.id || id === other))) hold.good.add(p.slot);
        }
      },
      move: (p) => {
        carry(p);
        const over = placeAt({ ...this.scene, screen: { ...this.scene.screen, places: this.places() } }, p.x, p.y, true);
        hold.over = over === perk.slot ? undefined : over;
      },
      drop: () => {
        if (!hold.over) return;
        const was = this.selected;
        this.selected = perk.id;
        const before = this.changes;
        this.change("move", movePerk(data, this.tree, this.changes, perk.id, hold.over));
        if (this.changes === before) this.selected = was;
      },
      end: () => (this.hold = undefined),
    };
  }
  click(p: StagePoint): void {
    if (this.placing) return this.put(p);
    this.select(this.perkIn(placeAt(this.scene, p.x, p.y))?.id);
  }

  key(e: KeyboardEvent, k: string, mod: boolean): boolean {
    if (mod) {
      if (k === "z" && !e.shiftKey) this.step("undo");
      else if (k === "y" || k === "z") this.step("redo");
      else return false;
    } else if (e.key === "Escape" && this.placing) {
      this.place(false);
      // The button would look pressed: a key brings its ring out.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    } else if (e.key === "Escape" && this.selected) this.select(undefined);
    else if (e.key === "Delete" && this.desk.open && this.selected) this.change("out", takeOutPerk(this.changes, this.selected));
    else return false;
    return true;
  }

  /** `to` needs `from` from now on. */
  private link(from: PerkTreePerk, to: PerkTreePerk | undefined): void {
    if (!to) return;
    const { stage } = this.desk, may = mayNeed(this.now.perks, from.id, to.id);
    if (may === "already") return stage.say(`${to.name} already needs ${from.name}.`);
    if (may === "circle") return stage.say(`${from.name} needs ${to.name} itself, so neither could be bought.`);
    this.selected = to.id;
    this.change("link", { ...this.changes, [to.id]: { ...this.changes[to.id], requires: [...to.requires, from.id] } });
  }

  hover(p: StagePoint | undefined): void {
    const { stage } = this.desk.stage, on = !!p && this.overHandle(p);
    stage.classList.toggle("linking", on);
    if (on) {
      stage.title = `Drag to the perk that should need ${this.handle()!.perk.name}`;
      return;
    }
    const slot = p && placeAt(this.scene, p.x, p.y);
    stage.title = this.perkIn(slot)?.name ?? "";
    if (this.scene.hover === slot) return;
    this.scene.hover = slot;
    stage.classList.toggle("over", !!slot);
    this.desk.stage.draw();
  }

  private panel(): void {
    const { data, stage } = this.desk, { side } = stage, shows = `${this.tree.id} ${this.selected ?? ""}`;
    const top = side.dataset.shows === shows ? side.scrollTop : 0;
    const page = this;
    const host: PanelHost = {
      data,
      tree: this.tree,
      now: this.now,
      links: this.links,
      get changes() {
        return page.changes;
      },
      closed: this.desk.closed(),
      born: this.host.born(),
      add: emptyPlaces(data, this.tree, this.changes).length ? () => this.place(!this.placing) : undefined,
      forget: (id) => this.host.forget(id),
      change: (kind, next) => this.change(kind, next),
      select: (id, look) => this.select(id, look),
      pick: (title, items, take, now) => stage.pick(title, items, take, now),
      cell: (id, out) => stage.painter.drawCell(this.scene, this.slotOf(id) ?? "", out),
      record: (id) => this.desk.record(id),
    };
    this.tell = perkPanel(side, host, this.selected);
    side.dataset.shows = shows;
    side.scrollTop = top;
  }
}
