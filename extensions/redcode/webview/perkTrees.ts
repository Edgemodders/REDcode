// The Perk Trees page (docs/design/perk-trees.md, PT1): the game's six perk screens as the game draws them, each perk to
// be clicked and read. The host (src/perkTreesView.ts) sends what it read from the game.

import { previewPlayer, treeLook, type PerkPreview, type WireLink } from "../src/perkState";
import { fontFamily, type PerkData, type PerkTree, type PerkTreePerk } from "../src/perkTypes";
import { PerkPainter, placeAt, type PerkScene, type PerkView } from "./perkDraw";
import { el, sideSplitter, type SideDrawer } from "./viewerKit";

interface DataMessage {
  type: "data";
  data: PerkData;
  /** The pictures, in the art's order, and the font's weights. */
  textures: string[];
  fonts: Record<string, string>;
}
interface PageState {
  tree?: string;
  preview?: PerkPreview;
  selected?: string;
  side?: number;
}

declare function acquireVsCodeApi(): { postMessage(m: unknown): void; getState(): PageState | undefined; setState(s: PageState): void };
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

/** The page, once the data is there. */
class Page {
  private tree: PerkTree;
  private scene!: PerkScene;
  private view: PerkView = { x: 0, y: 0, k: 0.3 };
  private fitted = true;
  private asked = 0;
  private readonly canvas = el("canvas");
  private readonly painter: PerkPainter;
  private readonly stage = el("div", "meshstage perkstage");
  private readonly side = el("div", "meshside perkside");
  private readonly drawer: SideDrawer;
  private readonly tabs = new Map<string, HTMLButtonElement>();
  private readonly previews = new Map<PerkPreview, HTMLButtonElement>();

  constructor(
    private readonly data: PerkData,
    pictures: (ImageBitmap | undefined)[],
  ) {
    this.painter = new PerkPainter(this.canvas);
    pictures.forEach((image, i) => {
      if (image) this.painter.take(data.art, i, image);
      image?.close();
    });
    this.tree = data.trees.find((t) => t.id === state.tree) ?? data.trees[0];
    this.stage.tabIndex = 0;
    this.stage.append(this.canvas);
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

    const button = (label: string, title: string, click: () => void): HTMLButtonElement => {
      const b = el("button", "", label);
      b.title = title;
      b.addEventListener("click", click);
      return b;
    };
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
    bar.replaceChildren(
      trees,
      el("span", "spacer"),
      looks,
      button("Fit", "Show the whole screen (F)", () => this.fit()),
    );

    this.listen();
    new ResizeObserver(() => this.resize()).observe(this.stage);
    this.dress();
  }

  private show(tree: PerkTree): void {
    if (tree === this.tree) return;
    this.tree = tree;
    state.tree = tree.id;
    state.selected = undefined;
    keep();
    this.dress();
  }

  /** The tree in the preview's look. */
  private dress(): void {
    const { art, icons, texts } = this.data;
    const { tree } = this;
    const screen = tree.relic ? art.relic : art.attribute;
    const player = previewPlayer(state.preview ?? "bought", tree.perks);
    const look = treeLook(tree.perks, new Map<string, WireLink[]>(Object.entries(screen.links)), player, tree.relic);
    const selected = state.selected && look.cells.has(state.selected) ? state.selected : undefined;
    this.scene = { art, icons, texts, screen, tree, look, level: player.level, selected };
    for (const [id, b] of this.tabs) press(b, id === tree.id);
    for (const [id, b] of this.previews) press(b, id === (state.preview ?? "bought"));
    this.draw();
    this.panel();
  }

  private draw(): void {
    if (this.asked) return;
    this.asked = requestAnimationFrame(() => {
      this.asked = 0;
      if (this.canvas.width > 1) this.painter.draw(this.scene, this.view);
    });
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

  /** The point of the screen under the pointer. */
  private at(e: MouseEvent): { x: number; y: number; px: number; py: number } {
    const box = this.canvas.getBoundingClientRect();
    const dpr = this.canvas.width / Math.max(1, box.width);
    const [px, py] = [(e.clientX - box.left) * dpr, (e.clientY - box.top) * dpr];
    return { px, py, x: this.view.x + px / this.view.k, y: this.view.y + py / this.view.k };
  }

  private select(slot: string | undefined, look = false): void {
    state.selected = this.scene.selected = slot;
    keep();
    if (slot) this.drawer.open();
    const place = look && slot ? this.scene.screen.places.find((p) => p.slot === slot) : undefined;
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

  private listen(): void {
    const { stage } = this;
    let from: { x: number; y: number; view: PerkView; moved: boolean } | undefined;
    stage.addEventListener("pointerdown", (e) => {
      if (e.button > 1) return;
      from = { x: e.clientX, y: e.clientY, view: this.view, moved: false };
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener("pointermove", (e) => {
      if (from) {
        const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
        if (!from.moved && Math.hypot(dx, dy) < 4) return;
        from.moved = true;
        stage.classList.add("moving");
        const k = (this.view.k * this.canvas.clientWidth) / this.canvas.width;
        this.view = { ...from.view, x: from.view.x - dx / k, y: from.view.y - dy / k };
        this.fitted = false;
        this.draw();
        return;
      }
      const p = this.at(e);
      this.hover(placeAt(this.scene, p.x, p.y));
    });
    const up = (e: PointerEvent) => {
      const was = from;
      from = undefined;
      stage.classList.remove("moving");
      if (!was || was.moved || e.type === "pointercancel" || e.button !== 0) return;
      const p = this.at(e);
      this.select(placeAt(this.scene, p.x, p.y));
    };
    stage.addEventListener("pointerup", up);
    stage.addEventListener("pointercancel", up);
    stage.addEventListener("pointerleave", () => this.hover(undefined));
    stage.addEventListener(
      "wheel",
      (e) => {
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
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || (e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === "Escape" && this.scene.selected) this.select(undefined);
      else if (e.key.toLowerCase() === "f") this.fit();
    });
  }

  private hover(slot: string | undefined): void {
    if (this.scene.hover === slot) return;
    this.scene.hover = slot;
    this.stage.classList.toggle("over", !!slot);
    this.stage.title = slot ? (this.scene.look.cells.get(slot)?.perk as PerkTreePerk).name : "";
    this.draw();
  }

  /** What the selected perk is, or how to begin. */
  private panel(): void {
    const { tree, scene } = this;
    const at = scene.selected ? scene.look.cells.get(scene.selected) : undefined;
    if (!at) {
      const box = el("div", "perktext");
      box.append(el("h2", "", tree.name), el("p", "dim", `${tree.perks.length} perks`), el("p", "", "Click a perk to read what it does and what it needs."), el("p", "dim", "The wheel zooms, a drag moves the screen, F shows all of it."));
      this.side.replaceChildren(box);
      return;
    }
    const perk = at.perk as PerkTreePerk;
    const byId = new Map(tree.perks.map((p) => [p.id, p]));
    const box = el("div", "perktext");
    const dpr = window.devicePixelRatio || 1;
    const icon = el("canvas", "perkicon");
    icon.width = icon.height = Math.round(120 * dpr);
    this.painter.drawCell(scene, perk.slot, icon);
    const says = tree.relic ? "Relic" : [perk.tier, `${tree.name} ${perk.points}`].filter(Boolean).join(", ");
    box.append(icon, el("h2", "", perk.name), el("p", "dim", says));
    const levels = perk.levelTexts.filter(Boolean);
    // Some perks say as a whole what one of their levels says.
    if (perk.text && !levels.includes(perk.text)) box.append(el("p", "says", perk.text));
    if (levels.length === 1 && perk.levels === 1) box.append(el("p", "says", levels[0]));
    else if (levels.length) {
      perk.levelTexts.forEach((t, i) => {
        if (t) box.append(el("h3", "", `Level ${i + 1}`), el("p", "says", t));
      });
    } else if (perk.levels > 1) box.append(el("p", "dim", `${perk.levels} levels`));
    const list = (title: string, perks: PerkTreePerk[]) => {
      if (!perks.length) return;
      box.append(el("h3", "", title));
      for (const p of perks) {
        const b = el("button", "link", p.name);
        b.title = `Select ${p.name}`;
        b.addEventListener("click", () => this.select(p.slot, true));
        box.append(b);
      }
    };
    list(
      "Needs",
      perk.requires.flatMap((r) => byId.get(r) ?? []),
    );
    list(
      "Opens",
      tree.perks.filter((p) => p.requires.includes(perk.id)),
    );
    const record = el("button", "record", "TweakDB Record");
    record.title = `Open ${perk.id}`;
    record.addEventListener("click", () => vscode.postMessage({ type: "record", path: perk.id }));
    box.append(el("h3", "", "Place"), el("p", "dim mono", perk.slot), record);
    this.side.replaceChildren(box);
  }
}

const press = (b: HTMLButtonElement, on: boolean) => {
  b.classList.toggle("on", on);
  b.setAttribute("aria-pressed", String(on));
};

window.addEventListener("message", (e: MessageEvent<DataMessage | { type: "error"; text: string } | { type: "progress"; text: string }>) => {
  const m = e.data;
  if (m.type === "progress") note.textContent = m.text;
  else if (m.type === "error") {
    note.textContent = m.text;
    root.replaceChildren(note);
  } else if (m.type === "data") void begin(m);
});

/** Loads the pictures and the font, then shows the page: a screen drawn as they come would look broken. */
async function begin(m: DataMessage): Promise<void> {
  note.textContent = "Loading the game's pictures…";
  const failed = (what: string) => (err: unknown) => {
    vscode.postMessage({ type: "log", text: `${what}: ${err}` });
    return undefined;
  };
  const pictures = m.textures.map((url, i) =>
    fetch(url)
      .then((r) => r.blob())
      .then((b) => createImageBitmap(b, { premultiplyAlpha: "none", colorSpaceConversion: "none" }))
      .catch(failed(m.data.art.textures[i])),
  );
  const fonts = Object.entries(m.fonts).map(([weight, url]) =>
    new FontFace(fontFamily(weight), `url("${url}")`)
      .load()
      .then((f) => void document.fonts.add(f))
      .catch(failed(`font ${weight}`)),
  );
  try {
    await Promise.all(fonts);
    new Page(m.data, await Promise.all(pictures));
  } catch (err) {
    note.textContent = err instanceof Error ? err.message : String(err);
    root.replaceChildren(note);
  }
}
vscode.postMessage({ type: "ready" });
