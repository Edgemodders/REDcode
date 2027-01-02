// The Perk Trees page (docs/design/perk-trees.md): the game's six perk screens with the modder's changes to them
// (webview/perkTree.ts), and screens of the modder's own (webview/perkScreen.ts). The host (src/perkTreesView.ts) sends
// what it read from the game and keeps the changes and the screens in the project.

import { gonePerks, newPerksOf } from "../src/perkEdit";
import { Wiring } from "../src/perkScreens";
import type { PerkPreview } from "../src/perkState";
import { fontFamily, type FromPerkPage, type PerkData, type PerkTree, type ToPerkPage } from "../src/perkTypes";
import { button, enterLeaves } from "./bbKit";
import { isHeld } from "./held";
import { press, type IconSheet } from "./perkPanel";
import { ScreenEditor } from "./perkScreen";
import { PerkStage, type PerkDesk } from "./perkStage";
import { TreeEditor } from "./perkTree";
import { el } from "./viewerKit";

interface PageState {
  tree?: string;
  /** A screen of the modder's own, by its file's name. */
  screen?: string;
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

type Setup = Extract<ToPerkPage, { type: "setup" }>;

/** Waits for a quiet moment: a word changes the design at every letter. */
class Later {
  private timer = 0;
  private job: (() => void) | undefined;
  set(job: () => void): void {
    clearTimeout(this.timer);
    this.job = job;
    this.timer = window.setTimeout(() => this.now(), 250);
  }
  now(): void {
    const { job } = this;
    this.forget();
    job?.();
  }
  forget(): void {
    clearTimeout(this.timer);
    this.job = undefined;
  }
  get waits(): boolean {
    return !!this.job;
  }
}

/** The page, once the data is there: the bar, and the editor that has the picture. */
class Page implements PerkDesk {
  readonly stage: PerkStage;
  private readonly trees: TreeEditor;
  private readonly screens = new Map<string, ScreenEditor>();
  private readonly wiring: Wiring;
  /** The screen that shows; none: one of the game's trees. */
  private screen: string | undefined;
  private readonly tabs = new Map<string, HTMLButtonElement>();
  private readonly screenTabs = el("div", "perktabs");
  private readonly previews = new Map<PerkPreview, HTMLButtonElement>();
  private readonly status = el("span", "dim");
  private readonly undoButton = button("↶", "Undo (Ctrl+Z)", () => this.editor.step("undo"));
  private readonly redoButton = button("↷", "Redo (Ctrl+Y)", () => this.editor.step("redo"));
  private readonly applyButton = button("Apply", "Write the changed trees and your screens into the project. Pack and install as always", () => this.host({ type: "apply" }), "main");
  private readonly backButton = button("Back to the Game's", "Take the changed trees and your screens out of the mod. They stay here", () => this.host({ type: "back" }));

  private setup: Setup = { type: "setup", changes: {}, born: {}, applied: false, made: false, screens: [] };
  private busy = false;
  private readonly later = new Map<string, Later>();

  constructor(
    readonly data: PerkData,
    pictures: (ImageBitmap | undefined)[],
    sheets: (IconSheet | undefined)[],
  ) {
    this.wiring = new Wiring(data.art.circuits);
    this.stage = new PerkStage(data, pictures, sheets, state.side, (w) => {
      state.side = w;
      keep();
    });
    root.replaceChildren(this.stage.body);
    this.trees = new TreeEditor(this, { changed: () => this.changed(), turned: (t) => this.turn(t), born: () => this.setup.born, forget: (id) => this.host({ type: "forget", id }) }, data.trees.find((t) => t.id === state.tree) ?? data.trees[0], state.selected);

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
        this.editor.dress();
      });
      this.previews.set(p.id, b);
      looks.append(b);
    }
    bar.replaceChildren(trees, this.screenTabs, el("span", "spacer"), looks, button("Fit", "Show the whole screen (F)", () => this.stage.fit()), this.undoButton, this.redoButton, this.status, this.backButton, this.applyButton);
    document.addEventListener("keydown", (e) => {
      if (!this.stage.key(e)) return;
      e.preventDefault();
      // Not VS Code's too: it would undo the last typing in a box as well.
      e.stopPropagation();
    });
    enterLeaves();
    this.editor.dress();
  }

  private get editor(): TreeEditor | ScreenEditor {
    return (this.screen !== undefined && this.screens.get(this.screen)) || this.trees;
  }
  get preview(): PerkPreview {
    return state.preview ?? "bought";
  }
  get open(): boolean {
    return !!this.setup.dir && !this.setup.error;
  }
  keep(part: { selected?: string }): void {
    state.selected = part.selected;
    keep();
  }
  record(id: string): void {
    vscode.postMessage({ type: "record", path: id });
  }
  closed(): HTMLElement | undefined {
    if (this.open) return undefined;
    const box = el("div", "perkclosed");
    if (this.setup.error) box.append(el("p", "warn", this.setup.error));
    else box.append(el("p", "", "Open a project to change the perks."), button("New Project...", "Make a WolvenKit project in a folder", () => vscode.postMessage({ type: "newProject" }), "main"));
    return box;
  }

  // --- what shows -------------------------------------------------------------------------------------------------

  private show(tree: PerkTree): void {
    if (this.screen === undefined && tree === this.trees.tree) return;
    this.trees.show(tree);
    this.turn(tree);
    if (this.screen !== undefined) this.trees.rest();
    this.stage.calm();
    this.editor.dress();
  }
  private turn(tree: PerkTree): void {
    this.screen = undefined;
    state.tree = tree.id;
    state.screen = undefined;
    keep();
  }
  private showScreen(id: string): void {
    if (id === this.screen) return;
    this.screen = id;
    state.screen = id;
    keep();
    if (this.screen !== undefined) this.trees.rest();
    this.stage.calm();
    this.editor.dress();
  }

  // --- the project ------------------------------------------------------------------------------------------------

  /** How things stand in the project. For the same project the page's own changes stay: they are the newer ones. */
  told(setup: Setup): void {
    const other = setup.dir !== this.setup.dir || !!setup.error !== !!this.setup.error;
    this.setup = setup;
    if (other) {
      for (const l of this.later.values()) l.forget();
      this.stage.calm();
      this.screens.clear();
      this.trees.take(setup.changes);
    }
    const there = new Map(setup.screens.flatMap((s) => (s.design ? [[s.id, s.design] as const] : [])));
    for (const id of this.screens.keys()) {
      if (there.has(id)) continue;
      this.screens.delete(id);
      this.later.get(id)?.forget();
    }
    for (const [id, design] of there) {
      if (!this.screens.has(id)) this.screens.set(id, new ScreenEditor(this, this.wiring, id, design, { changed: () => this.screenChanged(id), drop: () => this.host({ type: "dropScreen", id }) }));
    }
    const was = this.screen, ask = setup.open ?? (other ? state.screen : was);
    this.screen = ask !== undefined && this.screens.has(ask) ? ask : undefined;
    // After a reload the project can come later than the page.
    if (setup.dir) state.screen = this.screen;
    keep();
    if (!other && was === this.screen) {
      if (this.screen === undefined) this.trees.bornNow();
      return this.bar();
    }
    if (this.screen !== undefined) this.trees.rest();
    this.stage.calm();
    this.editor.dress();
  }
  setBusy(on: boolean): void {
    this.busy = on;
    this.bar();
  }
  private host(m: FromPerkPage): void {
    for (const l of this.later.values()) l.now();
    vscode.postMessage(m);
  }
  private wait(of: string): Later {
    if (!this.later.has(of)) this.later.set(of, new Later());
    return this.later.get(of)!;
  }
  private changed(): void {
    this.setup = { ...this.setup, applied: false };
    this.wait("").set(() => vscode.postMessage({ type: "changes", changes: this.trees.changes }));
  }
  private screenChanged(id: string): void {
    this.setup = { ...this.setup, applied: false };
    this.wait(id).set(() => {
      const s = this.screens.get(id);
      if (s) vscode.postMessage({ type: "screen", id, design: s.design });
    });
  }
  private newScreen(): void {
    this.stage.pick("New Screen", [{ key: "", label: "Empty", detail: "Nothing on it yet" }, ...this.data.trees.map((t) => ({ key: t.id, label: t.name, detail: `Starts with the ${t.perks.length} perks of the game's tree, as your own`, group: "From one of the game's trees" }))], (key) => this.host({ type: "newScreen", ...(key ? { from: key } : {}) }));
  }

  bar(): void {
    const { changes } = this.trees, any = Object.keys(changes).length + this.setup.screens.length + gonePerks(changes, this.setup.born).length > 0, { made } = this.setup, screen = this.screen !== undefined;
    // A change on its way is newer than the host's answer.
    const applied = this.setup.applied && ![...this.later.values()].some((l) => l.waits);
    for (const [id, b] of this.tabs) {
      const t = this.data.trees.find((x) => x.id === id)!;
      const n = t.perks.filter((p) => changes[p.id]).length + newPerksOf(t, changes).length;
      b.classList.toggle("changed", n > 0);
      b.title = `${t.name}: ${t.perks.length} perks${n ? `, ${n} changed` : ""}`;
      press(b, !screen && t === this.trees.tree);
    }
    const screens = this.setup.screens.map(({ id, error }) => {
      const s = this.screens.get(id), b = button(s?.design.title.trim() || id, error ?? "A perk screen of your own", () => this.showScreen(id));
      b.disabled = !s;
      press(b, id === this.screen);
      return b;
    });
    const add = button("New Screen...", this.open ? "A perk screen of your own, empty or from one of the game's trees" : "Open a project first", () => this.newScreen());
    add.disabled = !this.open;
    this.screenTabs.replaceChildren(el("span", "perkbar"), ...screens, ...(isHeld("newScreen") ? [] : [add]));
    for (const [id, b] of this.previews) press(b, id === this.preview);
    const { undo, redo } = this.editor.steps.any;
    this.undoButton.disabled = !undo;
    this.redoButton.disabled = !redo;
    this.applyButton.disabled = !this.open || this.busy || applied || (!any && !made);
    this.backButton.disabled = !this.open || this.busy || !made;
    this.status.textContent = !this.open ? "" : applied ? "In the project" : any || made ? "Not applied yet" : "The game's own";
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
  const withIcons = new Set([...Object.values(icons), ...art.circuits.map((c) => c.part)].map((i) => art.parts[i]?.texture));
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
