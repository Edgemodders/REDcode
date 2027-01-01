// The panel of a perk screen of the modder's own (docs/design/perk-trees.md, PT3): the screen's own settings, or what is
// picked on it: a perk, a link and its circuit, a loose circuit, a text. webview/perkScreen.ts keeps the design.

import type { CellKind } from "../src/circuits";
import type { WireLook } from "../src/perkState";
import { CellNames, mayLink, MostScreenLevels, nextCircuit, perksButton, renamePerk, setWire, takeAway, wireId, withLoose, withPerk, withText, type LooseCircuit, type PerkScreenDesign, type PointsFrom, type ScreenPerk, type ScreenText, type Wire } from "../src/perkScreens";
import type { PerkData } from "../src/perkTypes";
import { button } from "./bbKit";
import { cross, levelBoxes, note, press, type PickItem } from "./perkPanel";
import { el } from "./viewerKit";

export interface ScreenHost {
  /** What the mod's code calls the screen. */
  readonly id: string;
  readonly data: PerkData;
  /** As they stand at this moment: a box may be older than the last change. */
  readonly design: PerkScreenDesign;
  readonly wires: readonly Wire[];
  readonly picked: readonly string[];
  readonly closed: HTMLElement | undefined;
  /** One change, and what is picked after it. A `kind` that says "type:..." twice in a row is one step of Undo. */
  change(kind: string, next: PerkScreenDesign, picked?: readonly string[]): void;
  select(ids: readonly string[], look?: boolean): void;
  link(from: string, to: string): void;
  add(what: CellKind | "text"): void;
  addLoose(part: string): void;
  pick(title: string, items: PickItem[], take: (key: string) => void, now?: string): void;
  glyph(part: string, size: number): HTMLElement;
  cell(id: string, out: HTMLCanvasElement): void;
  say(text: string): void;
  /** Deletes the screen, after a question. */
  drop(): void;
}
type Live = (() => void)[];

/** Draws the panel. Returns what puts its few live parts right while a box is typed in. */
export function screenPanel(side: HTMLElement, host: ScreenHost): () => void {
  const box = el("div", "perktext"), live: Live = [], { design, picked } = host, id = picked[0];
  side.replaceChildren(box);
  const perk = design.perks.find((p) => p.id === id), loose = design.loose.find((c) => c.id === id), text = design.texts.find((t) => t.id === id), wire = host.wires.find((w) => wireId(w.from, w.to) === id);
  if (host.closed) box.append(host.closed);
  else if (picked.length > 1) many(box, host);
  else if (perk) onePerk(box, host, perk, live);
  else if (wire) oneWire(box, host, wire);
  else if (loose) oneLoose(box, host, loose);
  else if (text) oneText(box, host, text);
  else whole(box, host);
  const tell = () => live.forEach((f) => f());
  tell();
  return tell;
}

// --- boxes ---
function line(box: HTMLElement, label: string, ...what: HTMLElement[]): void {
  const row = el("label", "perkfield");
  row.append(el("span", "", label), ...what);
  box.append(row);
}
function words(value: string, label: string, take: (v: string) => void, cls = "perkname"): HTMLInputElement {
  const i = el("input", cls);
  i.type = "text";
  i.maxLength = 200;
  i.value = value;
  i.setAttribute("aria-label", label);
  i.addEventListener("input", () => take(i.value));
  return i;
}
/** `whole`: only once the number is written in full, where a half written one would pull the picture about. */
function number(value: number, label: string, least: number, most: number, take: (v: number) => void, whole = false): HTMLInputElement {
  const i = el("input");
  i.type = "number";
  i.min = String(least);
  i.max = String(most);
  i.value = String(value);
  i.setAttribute("aria-label", label);
  const read = () => (i.value.trim() !== "" && Number.isFinite(i.valueAsNumber) ? Math.min(most, Math.max(least, Math.round(i.valueAsNumber))) : undefined);
  i.addEventListener(whole ? "change" : "input", () => {
    const v = read();
    if (v !== undefined) take(v);
    if (!whole) return;
    if (v !== undefined) value = v;
    i.value = String(value);
  });
  return i;
}
function color(value: string, label: string, take: (v: string) => void): HTMLInputElement {
  const i = el("input", "perkcolor");
  i.type = "color";
  i.value = value;
  i.title = label;
  i.setAttribute("aria-label", label);
  i.addEventListener("input", () => take(i.value));
  return i;
}
function tabs<T extends string>(list: readonly { id: T; label: string; title: string }[], now: T, take: (id: T) => void): HTMLElement {
  const row = el("div", "perktabs");
  for (const t of list) {
    const b = button(t.label, t.title, () => t.id !== now && take(t.id));
    press(b, t.id === now);
    row.append(b);
  }
  return row;
}
const tools = (...b: HTMLElement[]): HTMLElement => {
  const row = el("div", "perktools");
  row.append(...b);
  return row;
};
const remove = (host: ScreenHost, ids: readonly string[], title: string): HTMLElement => button("Delete", `${title} (Delete)`, () => host.change("delete", takeAway(host.design, new Set(ids)), []));
const nameOf = (d: PerkScreenDesign, id: string): string => d.perks.find((p) => p.id === id)?.name || id;

// --- the screen ---
const Froms: { id: PointsFrom; label: string; title: string }[] = [
  { id: "own", label: "Own", title: "The screen has points of its own" },
  { id: "perk", label: "Perk Points", title: "It spends the game's perk points" },
  { id: "relic", label: "Relic Points", title: "It spends the game's Relic points" },
];
const Looks: { id: keyof PerkScreenDesign["colors"]; label: string; game: string }[] = [
  { id: "bought", label: "Bought", game: "#ffd742" },
  { id: "ready", label: "Ready", game: "#73a2b8" },
  { id: "locked", label: "Locked", game: "#ff6159" },
];
function whole(box: HTMLElement, host: ScreenHost): void {
  const { design } = host;
  const title = words(design.title, "Title", (v) => host.change("type:title", { ...host.design, title: v }));
  title.placeholder = "Title";
  box.append(el("h3", "", "Title"), title);

  const add = el("div", "perktabs");
  for (const [cell, label] of Object.entries(CellNames) as [CellKind, string][]) add.append(button(label, `Put a new perk with the game's ${label.toLowerCase()} frame on the screen`, () => host.add(cell)));
  box.append(el("h3", "", "Add a perk"), add, el("h3", "", "Add"), tools(button("Circuit...", "Put a circuit anywhere, as decoration", () => pickCircuit(host, (part) => host.addLoose(part))), button("Text", "Put a text on the screen", () => host.add("text"))));
  box.append(el("p", "dim", "Drag a perk to move it. Drag its round handle to another perk to link them, or to an empty spot for a new perk. Shift and a drag picks several."));
  const bare = host.wires.filter((w) => !w.laid);
  if (bare.length) {
    const row = el("p", "warn", bare.length === 1 ? "No circuit fits one link:" : `No circuit fits ${bare.length} links:`);
    box.append(row);
    for (const w of bare.slice(0, 8)) box.append(button(`${nameOf(design, w.from)} to ${nameOf(design, w.to)}`, "Show it. Move one of the two perks a little", () => host.select([w.to], true), "link"));
  }

  box.append(el("h3", "", "Points"), tabs(Froms, design.points.from, (from) => host.change("points", { ...host.design, points: { ...host.design.points, from } })));
  if (design.points.from === "own") {
    line(box, "At first", number(design.points.start, "Points at first", 0, 1000, (start) => host.change("type:start", { ...host.design, points: { ...host.design.points, start } })));
    line(box, "For each level of V", number(design.points.each, "Points for each level of V", 0, 100, (each) => host.change("type:each", { ...host.design, points: { ...host.design.points, each } })));
  } else box.append(note("Points spent here stay spent when a player takes the mod out. Reset first gives them back."));

  const shows = el("input");
  shows.type = "checkbox";
  shows.checked = perksButton(design);
  shows.addEventListener("change", () => {
    const next = { ...host.design };
    delete next.button;
    host.change("button", shows.checked ? next : { ...next, button: false });
  });
  const check = el("label", "perkcheck");
  check.title = "A button on the game's Character screen opens this screen";
  check.append(shows, "Button on the Character screen");
  box.append(el("h3", "", "In the game"), check);
  const call = el("code", "perkcall", `Perks.Open(n"${host.id}")`);
  call.title = "For your mod's own script. The file Apply writes says what to import, and what else there is";
  box.append(el("p", "dim", "Your mod's script opens it with"), call);
  const does = design.perks.some((p) => p.levels.some((l) => l.of || l.stats?.length));
  box.append(el("p", "dim", `Players need redscript and Codeware${does ? ", and TweakXL for what the perks do" : ""}.`));

  box.append(el("h3", "", "Colors"));
  for (const l of Looks) {
    const own = design.colors[l.id], back = button("The Game's", "Use the game's color again", () => host.change("color", { ...host.design, colors: Object.fromEntries(Object.entries(host.design.colors).filter(([k]) => k !== l.id)) }));
    back.disabled = !own;
    const pick = color(own ?? l.game, `${l.label}: the color of perks and circuits`, (v) => {
      back.disabled = false;
      host.change(`type:color ${l.id}`, { ...host.design, colors: { ...host.design.colors, [l.id]: v } });
    });
    line(box, l.label, pick, back);
  }
  line(box, "Background", color(design.background, "Background", (v) => host.change("type:background", { ...host.design, background: v })));
  box.append(el("h3", "", "Screen"), el("p", "dim", `${design.perks.length} perks, ${host.wires.length} links`), tools(button("Delete Screen...", "Delete this screen from the project", () => host.drop())));
}
const pickCircuit = (host: ScreenHost, take: (part: string) => void, now?: string): void =>
  host.pick("Circuit", host.data.art.circuits.map((c) => ({ key: c.part, label: `${c.part.split("|")[1]}, ${c.w} by ${c.h}`, icon: c.part, size: 110 })), take, now);

function many(box: HTMLElement, host: ScreenHost): void {
  const { picked } = host;
  box.append(el("h2", "", `${picked.length} picked`), el("p", "dim", "Drag one of them, or use the arrow keys, to move them together."), tools(remove(host, picked, "Take them off the screen")));
}

// --- a perk ---
function onePerk(box: HTMLElement, host: ScreenHost, perk: ScreenPerk, live: Live): void {
  const { data, design } = host, { id } = perk;
  const mine = (): ScreenPerk => host.design.perks.find((p) => p.id === id) ?? perk;
  const set = (kind: string, part: Partial<ScreenPerk>) => host.change(kind, withPerk(host.design, id, part));
  const dpr = window.devicePixelRatio || 1, icon = el("canvas", "perkicon");
  icon.width = icon.height = Math.round(120 * dpr);
  live.push(() => host.cell(id, icon));
  const pick = tools(button("Icon...", "One of the game's perk icons", () => host.pick("Icon", Object.keys(data.icons).map((i) => ({ key: i, label: i.replace(/^.*\./, ""), icon: i })), (i) => set("icon", { icon: i }), perk.icon)));
  pick.classList.add("middle");
  const name = words(perk.name, "Name", (v) => set("type:name", { name: v }));
  name.placeholder = "Name";
  name.title = "Its name, as the player reads it";
  box.append(icon, pick, name);
  const code = el("input");
  code.type = "text";
  code.value = id;
  code.maxLength = 64;
  code.title = "What your mod's code calls it. Letters, numbers and _";
  code.setAttribute("aria-label", "Name in code");
  code.addEventListener("change", () => {
    const to = code.value.trim();
    if (to === id) return void (code.value = id);
    const next = renamePerk(host.design, id, to);
    if (next !== host.design) return host.change("rename", next, [to]);
    code.value = id;
    host.say(/^[A-Za-z_]\w*$/.test(to) ? `Something on this screen is called ${to} already.` : "A name in code has letters, numbers and _, and does not begin with a number.");
  });
  line(box, "In code", code);

  const cells = (Object.entries(CellNames) as [CellKind, string][]).map(([k, label]) => ({ id: k, label, title: `The game's ${label.toLowerCase()} frame` }));
  box.append(el("h3", "", "Size"), tabs(cells, perk.cell, (cell) => set("cell", { cell })));
  line(box, "Points a level", number(perk.cost, "Points a level", 0, 100, (cost) => set("type:cost", { cost })));

  const list = perk.levels;
  list.forEach((_, i) => {
    const head = el("div", "perkrow head");
    head.append(el("h3", "", list.length > 1 ? `Level ${i + 1}` : "What it does"));
    if (list.length > 1) head.append(cross(`Take level ${i + 1} away`, () => set("level", { levels: mine().levels.filter((_x, n) => n !== i) })));
    box.append(head, ...levelBoxes({ data, live, levels: () => mine().levels, pick: host.pick, set: (kind, at, l) => set(kind, { levels: mine().levels.map((x, n) => (n === at ? l : x)) }) }, i));
  });
  if (list.length < MostScreenLevels) box.append(tools(button("Add Level", "One more level to buy. It starts as the last one", () => set("level", { levels: [...mine().levels, structuredClone(mine().levels.at(-1)!)] }))));
  if (list.length > 1 && perk.cell !== "medium") box.append(note("The game's frames show how many levels are bought only on Medium."));

  const needs = (title: string, others: string[], pair: (other: string) => [string, string], add: string, tip: string) => {
    const more = design.perks.filter((p) => p.id !== id && mayLink(design, ...pair(p.id)) === "yes");
    if (!others.length && !more.length) return;
    box.append(el("h3", "", title));
    for (const o of others) {
      const [from, to] = pair(o), row = el("div", "perkrow"), w = host.wires.find((x) => x.from === from && x.to === to);
      row.append(button(nameOf(design, o), `Select ${nameOf(design, o)}`, () => host.select([o], true), "link"));
      if (w?.laid) row.append(button("Circuit", "Change the circuit between the two", () => host.select([wireId(from, to)])));
      else {
        const mark = el("span", "warn", "no circuit");
        mark.title = "No circuit fits between these two. Move one of them a little";
        row.append(mark);
      }
      row.append(cross(`${nameOf(design, to)} no longer needs ${nameOf(design, from)}`, () => host.change("link", takeAway(host.design, new Set([wireId(from, to)])))));
      box.append(row);
    }
    if (more.length) box.append(tools(button(add, tip, () => host.pick(title, more.map((p) => ({ key: p.id, label: p.name || p.id, detail: p.id })), (o) => host.link(...pair(o))))));
  };
  needs("Needs", perk.needs.map((n) => n.id), (o) => [o, id], "Add Need...", "A perk that must be bought in full before this one");
  needs("Opens", design.perks.filter((p) => p.needs.some((n) => n.id === id)).map((p) => p.id), (o) => [id, o], "Add...", "A perk that needs this one bought in full first");
  box.append(el("h3", "", "Perk"), tools(remove(host, [id], "Take it off the screen")));
}

// --- the circuit of a link ---
function oneWire(box: HTMLElement, host: ScreenHost, wire: Wire): void {
  const { design } = host, { from, to, laid, options } = wire, id = wireId(from, to), at = options.findIndex((o) => o === laid) + 1;
  const wireNow = () => host.wires.find((w) => w.from === from && w.to === to) ?? wire;
  box.append(el("h2", "", "Circuit"));
  const ends = el("p");
  ends.append(button(nameOf(design, from), "Select it", () => host.select([from], true), "link"), " to ", button(nameOf(design, to), "Select it", () => host.select([to], true), "link"));
  box.append(ends);
  if (!laid) box.append(el("p", "warn", "No circuit fits between these two. Move one of them a little."));
  else {
    const glyph = host.glyph(laid.part, 200);
    glyph.classList.add("perkcircuit");
    box.append(glyph, el("p", "dim", `${at} of ${options.length} that fit here${wire.picked ? "" : ", picked by itself"}`));
    const go = (label: string, title: string, by: 1 | -1, turn = false) => {
      const b = button(label, title, () => {
        const next = nextCircuit(wireNow(), by, turn);
        if (next) host.change("circuit", setWire(host.design, from, to, next));
      });
      b.disabled = !nextCircuit(wire, by, turn);
      return b;
    };
    const auto = button("Automatic", "Let the editor pick again", () => host.change("circuit", setWire(host.design, from, to, undefined)));
    auto.disabled = !wire.picked;
    box.append(tools(go("Next Circuit", "Another of the game's circuits that fits here", 1), go("Previous", "The one before", -1)), tools(go("Turn", "The same circuit, turned or mirrored", 1, true), auto));
  }
  box.append(el("h3", "", "Link"), tools(button("Unlink", `${nameOf(design, to)} no longer needs ${nameOf(design, from)} (Delete)`, () => host.change("link", takeAway(host.design, new Set([id])), [to]))));
}

// --- decoration ---
const Lits: { id: WireLook; label: string; title: string }[] = [
  { id: "Default", label: "Locked", title: "In the color of a circuit that is not reached" },
  { id: "Available", label: "Ready", title: "In the color of a circuit to a perk that can be bought" },
  { id: "Bought", label: "Bought", title: "In the color of a circuit to a bought perk" },
];
function oneLoose(box: HTMLElement, host: ScreenHost, c: LooseCircuit): void {
  const { id } = c, of = host.data.art.circuits.find((x) => x.part === c.part);
  const mine = () => host.design.loose.find((x) => x.id === id) ?? c;
  const set = (kind: string, part: Partial<LooseCircuit>) => host.change(kind, withLoose(host.design, id, part));
  const glyph = host.glyph(c.part, 200);
  glyph.classList.add("perkcircuit");
  box.append(el("h2", "", "Circuit"), el("p", "dim", "Decoration: it belongs to no perk."), glyph);
  const turn = button("Turn", "A quarter turn clockwise", () => set("turn", { turn: (((mine().turn ?? 0) + 1) % 4 || undefined) as LooseCircuit["turn"] }));
  const flip = button("Mirror", "Left to right", () => set("flip", { flip: mine().flip ? undefined : true }));
  if (of?.print) for (const b of [turn, flip]) Object.assign(b, { disabled: true, title: "This one has small print on it, which would read wrong" });
  box.append(tools(button("Another...", "Another of the game's circuits", () => pickCircuit(host, (part) => set("part", { part, w: undefined, h: undefined, ...(host.data.art.circuits.find((x) => x.part === part)?.print ? { turn: undefined, flip: undefined } : {}) }), c.part)), turn, flip));
  if (of?.across) line(box, "Length", number(c.w ?? of.w, "Length", of.w - (of.across[1] - of.across[0]) + 2, 3000, (w) => set("type:w", { w }), true));
  if (of?.down) line(box, "Height", number(c.h ?? of.h, "Height", of.h - (of.down[1] - of.down[0]) + 2, 3000, (h) => set("type:h", { h }), true));
  box.append(el("h3", "", "Look"), tabs(Lits, c.lit, (lit) => set("lit", { lit })), tools(remove(host, [id], "Take it off the screen")));
}
function oneText(box: HTMLElement, host: ScreenHost, t: ScreenText): void {
  const { id } = t, set = (kind: string, part: Partial<ScreenText>) => host.change(kind, withText(host.design, id, part));
  box.append(el("h2", "", "Text"), words(t.text, "Text", (text) => set("type:text", { text })));
  line(box, "Size", number(t.size, "Size", 16, 300, (size) => set("type:size", { size })));
  line(box, "Color", color(t.color, "Color", (v) => set("type:textcolor", { color: v })));
  box.append(tools(remove(host, [id], "Take it off the screen")));
}
