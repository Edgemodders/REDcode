// The panel of the Perk Trees page (docs/design/perk-trees.md, PT2): what the picked perk is, and the boxes that change
// it. The page (webview/perkTrees.ts) keeps the changes; the rules are in src/perkEdit.ts.

import { bareNeeds, gonePerks, isCoded, levelText, mayNeed, MostLevels, newPerksOf, ownLevels, resetPerk, statNote, statText, takeOutPerk, type LevelChange, type PerkChange, type PerkChanges, type StatKind, type StatLine } from "../src/perkEdit";
import { newPerkWord, type BornPerks } from "../src/perkNew";
import type { WireLink } from "../src/perkState";
import type { PerkData, PerkPart, PerkTree, PerkTreePerk } from "../src/perkTypes";
import { button } from "./bbKit";
import { isHeld } from "./held";
import { el } from "./viewerKit";

/** A picture of the art, for an icon on the page itself. */
export interface IconSheet {
  url: string;
  w: number;
  h: number;
}
export function iconPicture(p: PerkPart | undefined, sheets: (IconSheet | undefined)[], size: number): HTMLElement {
  const box = el("span", "perkglyph"), sheet = p && sheets[p.texture];
  box.style.width = box.style.height = `${size}px`;
  if (!p || !sheet) return box;
  const k = size / Math.max(p.w, p.h), inner = el("span");
  inner.style.cssText = `width:${p.w * k}px;height:${p.h * k}px;background:url("${sheet.url}") ${-p.x * k}px ${-p.y * k}px / ${sheet.w * k}px ${sheet.h * k}px no-repeat`;
  box.append(inner);
  return box;
}

export interface PickItem {
  key: string;
  label: string;
  detail?: string;
  tip?: string;
  /** A line over the first of its kind. */
  group?: string;
  /** A UIIcon record, or a circuit's part: the list is a grid of pictures. */
  icon?: string;
  /** The size of its picture. */
  size?: number;
}

export interface PanelHost {
  readonly data: PerkData;
  /** The tree as the game has it, and with the changes. */
  readonly tree: PerkTree;
  readonly now: PerkTree;
  readonly links: ReadonlyMap<string, readonly WireLink[]>;
  readonly changes: PerkChanges;
  /** Why nothing can be changed; none when it can. */
  readonly closed: HTMLElement | undefined;
  /** New perks that Apply has written before. */
  readonly born: BornPerks;
  /** The next click on an empty place puts a new perk there. None: every place is taken. */
  readonly add: (() => void) | undefined;
  forget(id: string): void;
  /** One change. A `kind` that says "type:..." twice in a row is one step of Undo, and leaves the panel as it is. */
  change(kind: string, next: PerkChanges): void;
  select(id: string | undefined, look?: boolean): void;
  pick(title: string, items: PickItem[], take: (key: string) => void, now?: string): void;
  /** The perk's cell as the preview shows it. */
  cell(id: string, out: HTMLCanvasElement): void;
  record(id: string): void;
}

const Kinds: { id: StatKind; label: string; title: string }[] = [
  { id: "Additive", label: "Add", title: "Adds the number to the stat" },
  { id: "AdditiveMultiplier", label: "Add %", title: "Raises the stat by this many percent of itself. Two such perks add up" },
  { id: "Multiplier", label: "Multiply by", title: "Multiplies the stat by the number" },
];
const shown = (s: StatLine): number => Math.round((s.kind === "AdditiveMultiplier" ? s.value * 100 : s.value) * 1e6) / 1e6;
const kept = (kind: StatKind, n: number): number => (kind === "AdditiveMultiplier" ? Math.round(n * 1e6) / 1e8 : n);

/** A new line for a stat: as the game's own perks change it, when one does. */
export function firstLine(stat: string, uses: readonly string[]): StatLine {
  const use = uses[0]?.match(/^([+-]|x)([\d.]+)(%?)$/);
  if (!use || !Number(use[2])) return { stat, kind: "Additive", value: 1 };
  const kind: StatKind = use[1] === "x" ? "Multiplier" : use[3] ? "AdditiveMultiplier" : "Additive";
  return { stat, kind, value: kept(kind, Number(use[2]) * (use[1] === "-" ? -1 : 1)) };
}

/** Draws the panel. Returns what puts its few live parts right while a box is typed in. */
export function perkPanel(side: HTMLElement, host: PanelHost, id: string | undefined): () => void {
  const perk = id ? host.now.perks.find((p) => p.id === id) : undefined;
  const box = el("div", "perktext");
  side.replaceChildren(box);
  return perk ? onePerk(box, host, perk) : wholeTree(box, host);
}

function wholeTree(box: HTMLElement, host: PanelHost): () => void {
  const { tree, now, changes } = host;
  box.append(el("h2", "", tree.name), el("p", "dim", `${now.perks.length} perks`), el("p", "", "Click a perk to read what it does and what it needs."));
  if (host.closed) box.append(host.closed);
  else {
    const add = button("New Perk", host.add ? "Then click the empty place it goes to" : "Every place of this tree has a perk. Take one out first", () => host.add?.()), tools = el("div", "perktools");
    add.disabled = !host.add;
    if (!isHeld("newPerk")) tools.append(add);
    box.append(el("p", "", "Drag a perk to another place. Drag the round handle on a perk to the perk that should need it."), tools);
  }
  box.append(el("p", "dim", "The wheel zooms, a drag beside the perks moves the screen, F shows all of it."));
  const out = tree.perks.filter((p) => changes[p.id]?.out);
  const gone = host.closed ? [] : gonePerks(changes, host.born).filter((id) => host.born[id].tree === tree.id);
  if (out.length + gone.length) {
    box.append(el("h3", "", "Taken out"));
    for (const p of out) {
      const row = el("div", "perkrow");
      const back = resetPerk(host.data, tree, changes, p.id), put = button("Put Back", back === changes ? "Every place it could go to has a perk. Take one out first" : `Put ${p.name} back as the game has it`, () => (host.change("put back", back), host.select(p.id, true)));
      put.disabled = back === changes;
      row.append(el("span", "", p.name), put);
      box.append(row);
    }
    for (const id of gone) {
      const row = el("div", "perkrow"), name = host.born[id].name || newPerkWord(id);
      row.append(el("span", "", name), button("Forget", `Nobody's save has ${name}: leave it out of the mod altogether`, () => host.forget(id)));
      box.append(row);
    }
    if (gone.length) box.append(note("A new perk you took out after Apply. The mod gives its points back to V. Forget it when nobody has played with it."));
  }
  const mine = [...tree.perks.filter((p) => changes[p.id]).map((p) => p.id), ...newPerksOf(tree, changes)];
  if (mine.length && !host.closed) {
    const tools = el("div", "perktools");
    tools.append(button("Reset Tree", "Put every perk of this tree back as the game has it, and take the new ones out", () => host.change("reset tree", Object.fromEntries(Object.entries(changes).filter(([k]) => !mine.includes(k))))));
    box.append(el("h3", "", "Changed"), el("p", "", mine.length === 1 ? "1 perk" : `${mine.length} perks`), tools);
  }
  return () => undefined;
}

function onePerk(box: HTMLElement, host: PanelHost, perk: PerkTreePerk): () => void {
  const { data, tree, now } = host;
  /** As the game has it; none: a new perk. */
  const own = tree.perks.find((p) => p.id === perk.id);
  const open = !host.closed;
  /** The changes at this moment: a box may be older than the last change. */
  const mine = (): PerkChange => host.changes[perk.id] ?? {};
  const set = (kind: string, part: PerkChange) => host.change(kind, { ...host.changes, [perk.id]: { ...mine(), ...part } });
  const live: (() => void)[] = [];

  const dpr = window.devicePixelRatio || 1;
  const icon = el("canvas", "perkicon");
  icon.width = icon.height = Math.round(120 * dpr);
  live.push(() => host.cell(perk.id, icon));
  box.append(icon);
  if (open) {
    const tools = el("div", "perktools middle");
    tools.append(
      button("Icon...", "Give it another of the game's perk icons", () =>
        host.pick(
          "Icon",
          Object.keys(data.icons).map((i) => ({ key: i, label: i.replace(/^.*\./, ""), icon: i })),
          (i) => set("icon", { icon: i }),
          perk.icon,
        ),
      ),
    );
    box.append(tools);
    const name = el("input", "perkname");
    name.type = "text";
    name.maxLength = 200;
    name.value = perk.name;
    name.placeholder = own?.name ?? "New Perk";
    name.setAttribute("aria-label", "Name");
    name.title = own ? "Its name. Empty: the game's" : "Its name, as the player reads it";
    name.addEventListener("input", () => set("type:name", { name: name.value.trim() ? name.value : undefined }));
    box.append(name);
  } else box.append(el("h2", "", perk.name));

  if (tree.relic) box.append(el("p", "dim", "Relic"));
  else if (!open) box.append(el("p", "dim", [perk.tier, `${tree.name} ${perk.points}`].filter(Boolean).join(", ")));
  else {
    const tiers = el("div", "perktabs");
    for (const t of data.tiers) {
      const b = button(t.name, `It asks for ${tree.name} ${t.points}`, () => set("tier", { tier: t.id }));
      press(b, t.id === perk.tierId);
      tiers.append(b);
    }
    box.append(el("h3", "", "Tier"), tiers, el("p", "dim", `Asks for ${tree.name} ${perk.points}`));
    const row = data.tiers.find((t) => t.id === data.places[perk.slot]?.tier);
    if (row && row.id !== perk.tierId) box.append(note(`Its row on the screen still says ${row.points}.`));
  }

  // --- what it does ---
  const levels = (): LevelChange[] => mine().levels ?? (own ? ownLevels(own) : []);
  const setLevel = (kind: string, i: number, l: LevelChange) => set(kind, { levels: levels().map((x, n) => (n === i ? l : x)) });
  const asks: LevelHost = { data, levels, set: setLevel, own: own?.levelIds, pick: host.pick, live };
  if (!open) {
    const texts = perk.levelTexts.filter(Boolean);
    if (texts.length === 1 && perk.levels === 1) box.append(el("p", "says", texts[0]));
    else perk.levelTexts.forEach((t, i) => t && box.append(el("h3", "", `Level ${i + 1}`), el("p", "says", t)));
    if (!texts.length && perk.levels > 1) box.append(el("p", "dim", `${perk.levels} levels`));
  } else {
    const list = levels();
    list.forEach((l, i) => {
      const head = el("div", "perkrow head");
      head.append(el("h3", "", list.length > 1 ? `Level ${i + 1}` : "What it does"));
      if (list.length > 1) head.append(cross(`Take level ${i + 1} away`, () => set("level", { levels: list.filter((_, n) => n !== i) })));
      box.append(head, ...levelBoxes(asks, i));
    });
    if (list.length < MostLevels) {
      const tools = el("div", "perktools");
      tools.append(button("Add Level", "One more level to buy. It starts as the last one", () => set("level", { levels: [...levels(), own?.levelIds[list.length] ? { of: own.levelIds[list.length] } : structuredClone(levels().at(-1) ?? { stats: [] })] })));
      box.append(tools);
    }
    if (list.length > 1 && perk.category !== "Milestone") box.append(note("The game shows how many levels are bought only on the larger perks."));
    if (own && isCoded(own.type) && list.some((l) => !l.of || !own.levelIds.includes(l.of))) box.append(note("The game's scripts know this perk by name, so part of what it did stays."));
  }
  // --- what it needs, and what needs it ---
  const byId = new Map(now.perks.map((p) => [p.id, p]));
  const bare = new Set(bareNeeds(now.perks, host.links).map((n) => `${n.from} ${n.to}`));
  const unlink = (from: string, to: PerkTreePerk) => host.change("link", { ...host.changes, [to.id]: { ...host.changes[to.id], requires: to.requires.filter((r) => r !== from) } });
  const link = (from: string, to: PerkTreePerk) => host.change("link", { ...host.changes, [to.id]: { ...host.changes[to.id], requires: [...to.requires, from] } });
  const needs = (title: string, perks: PerkTreePerk[], pair: (p: PerkTreePerk) => [string, PerkTreePerk], add: string, tip: string) => {
    const more = open ? now.perks.filter((p) => p.id !== perk.id && mayNeed(now.perks, pair(p)[0], pair(p)[1].id) === "yes") : [];
    if (!perks.length && !more.length) return;
    box.append(el("h3", "", title));
    let hidden = false;
    for (const p of perks) {
      const [from, to] = pair(p), row = el("div", "perkrow"), b = button(p.name, `Select ${p.name}`, () => host.select(p.id, true), "link");
      row.append(b);
      if (bare.has(`${from} ${to.id}`)) {
        hidden = true;
        const mark = el("span", "warn", "no line");
        mark.title = "The game has no line between these two places. It works, and the player does not see it";
        row.append(mark);
      }
      if (open) row.append(cross(`${to.name} no longer needs ${byId.get(from)!.name}`, () => unlink(from, to)));
      box.append(row);
    }
    if (hidden) box.append(note("The game has no line between some of these places. It works, and the player does not see it."));
    if (more.length) {
      const tools = el("div", "perktools");
      tools.append(button(add, tip, () => host.pick(title, more.map((p) => ({ key: p.id, label: p.name, detail: [p.tier, p.levelTexts[0]].filter(Boolean).join(". ") })), (id) => link(...pair(byId.get(id)!)))));
      box.append(tools);
    }
  };
  needs("Needs", perk.requires.flatMap((r) => byId.get(r) ?? []), (p) => [p.id, perk], "Add Need...", "A perk that must be bought in full before this one");
  needs("Opens", now.perks.filter((p) => p.requires.includes(perk.id)), (p) => [perk.id, p], "Add...", "A perk that needs this one bought in full first");

  if (!own) {
    const call = el("code", "perkcall", `TreePerks.Level(n"${newPerkWord(perk.id)}")`);
    call.title = "For your mod's own script. The file Apply writes says what to import";
    box.append(el("h3", "", "In code"), el("p", "dim", "Your mod's script asks how often V has bought it with"), call, el("p", "dim", "Players need TweakXL, redscript and Codeware."));
  }
  // --- the rest ---
  box.append(el("h3", "", "Place"), el("p", "dim mono", perk.slot));
  const tools = el("div", "perktools");
  if (open) {
    const reset = button("Reset", "Put it back as the game has it", () => host.change("reset", resetPerk(data, tree, host.changes, perk.id)));
    live.push(() => (reset.disabled = !host.changes[perk.id]));
    tools.append(button("Take Out", "Take it out of the tree (Delete)", () => host.change("out", takeOutPerk(host.changes, perk.id))));
    if (own) tools.append(reset);
  }
  if (own) tools.append(button("TweakDB Record", `Open ${perk.id}`, () => host.record(perk.id)));
  box.append(tools);
  if (host.closed) box.append(host.closed);
  const tell = () => live.forEach((f) => f());
  tell();
  return tell;
}

/** What the boxes of a perk's level work on. */
export interface LevelHost {
  readonly data: PerkData;
  /** The levels at this moment: a box may be older than the last change. */
  levels(): LevelChange[];
  set(kind: string, i: number, l: LevelChange): void;
  /** The game's own levels of the perk. None: a perk of the modder's own, which can also leave it all to the mod's code. */
  readonly own?: readonly string[];
  pick: PanelHost["pick"];
  /** What is put right while a box is typed in. */
  readonly live: (() => void)[];
}
/** A level's text and what it does. */
export function levelBoxes(h: LevelHost, i: number): HTMLElement[] {
  const { data, levels, live, own } = h;
  const l = levels()[i], mineOwn = !!l.of && !!own?.includes(l.of);
  const words = el("textarea", "perkwords");
  const auto = () => levelText(data, { ...levels()[i], text: undefined });
  words.value = levelText(data, l);
  words.placeholder = auto() || "What the player reads";
  words.rows = Math.min(9, Math.max(2, Math.ceil(words.value.length / 34) + words.value.split("\n").length - 1));
  words.maxLength = 4000;
  words.setAttribute("aria-label", `Text of level ${i + 1}`);
  words.title = "What the player reads. Empty: the text that goes with what it does";
  words.addEventListener("input", () => h.set(`type:text${i}`, i, { ...levels()[i], text: words.value.trim() && words.value !== auto() ? words.value : undefined }));
  live.push(() => {
    words.placeholder = auto() || "What the player reads";
    if (document.activeElement !== words) words.value = levelText(data, levels()[i]);
  });
  const kinds = el("div", "perktabs");
  const from = l.of ? whose(data, l.of) : undefined;
  if (own) {
    const mine = button("The Game's", "What the game gives this level", () => h.set("effect", i, { of: own[i] ?? own.at(-1) }));
    mine.disabled = !own.length;
    press(mine, mineOwn);
    kinds.append(mine);
  }
  const other = button("From a Perk...", "Take what another of the game's perks does", () =>
    h.pick("What a perk does", effects(data), (of) => h.set("effect", i, { of }), l.of),
  );
  press(other, !!l.of && !mineOwn);
  const stats = button("Stats", "Change V's stats by numbers of your own", () => !l.stats && h.set("effect", i, { ...(l.of ? {} : { text: l.text }), stats: (!l.of || data.levels[l.of]?.more ? [] : (data.levels[l.of]?.stats ?? [])) as StatLine[] }));
  press(stats, !!l.stats);
  kinds.append(other, stats);
  if (!own) {
    const code = button("Own Code", "Nothing by itself: your mod's code asks whether V has it", () => h.set("effect", i, { ...(l.text === undefined ? {} : { text: l.text }) }));
    press(code, !l.of && !l.stats);
    kinds.append(code);
  }
  const out: HTMLElement[] = [words, kinds];
  if (from && !mineOwn) {
    out.push(el("p", "dim", `Does what ${from.name} does`));
    if (from.coded) out.push(note(`The game's scripts know ${from.name} by name, so part of what it does stays with it.`));
  }
  if (l.stats) out.push(...statLines(h, i));
  else if (!l.of) out.push(note("It does nothing by itself. Your mod's code asks for it by the perk's name in code."));
  return out;
}
function statLines(h: LevelHost, i: number): HTMLElement[] {
  const { data, levels } = h;
  const out: HTMLElement[] = [], lines = levels()[i].stats ?? [];
  const setLine = (kind: string, n: number, s: StatLine | undefined) => {
    const l = levels()[i];
    h.set(kind, i, { ...l, stats: (l.stats ?? []).flatMap((x, at) => (at !== n ? [x] : s ? [s] : [])) });
  };
  const items = (): PickItem[] => data.stats.filter((s) => s.uses.length || !/_inline\d+$/.test(s.id)).map((s) => ({ key: s.id, label: s.name, detail: [statNote(data, s.id), s.uses.length ? `The game's perks: ${s.uses.join(", ")}` : ""].filter(Boolean).join("\n"), tip: s.id, group: s.uses.length ? "The game's perks change these" : "More" }));
  lines.forEach((s, n) => {
    const row = el("div", "perkstat");
    const stat = data.stats.find((x) => x.id === s.stat);
    const name = button(stat?.name ?? s.stat.replace(/^.*\./, ""), "Another stat", () => h.pick("Stat", items(), (id) => setLine("stat", n, firstLine(id, data.stats.find((x) => x.id === id)?.uses ?? [])), s.stat), "perkstatname"), word = statNote(data, s.stat);
    if (word) name.append(el("span", "dim", ` ${word}`));
    const how = el("select");
    for (const k of Kinds) {
      const o = el("option", "", k.label);
      o.value = k.id;
      o.title = k.title;
      how.append(o);
    }
    how.value = s.kind;
    how.title = Kinds.find((k) => k.id === s.kind)!.title;
    how.setAttribute("aria-label", "How it changes");
    how.addEventListener("change", () => {
      const now = levels()[i].stats![n], kind = how.value as StatKind;
      // The number in the box stays: 20 is 20 percent then.
      setLine("stat", n, { ...now, kind, value: kept(kind, shown(now)) });
    });
    const value = el("input");
    value.type = "number";
    value.step = "any";
    value.value = String(shown(s));
    value.setAttribute("aria-label", "How much");
    value.addEventListener("input", () => {
      if (value.value.trim() === "" || !Number.isFinite(value.valueAsNumber)) return;
      const now = levels()[i].stats![n];
      setLine(`type:value${i}.${n}`, n, { ...now, value: kept(now.kind, value.valueAsNumber) });
    });
    value.addEventListener("blur", () => (value.value = String(shown(levels()[i]?.stats?.[n] ?? s))));
    row.append(name, cross(`Take ${statText(data, s)} away`, () => setLine("stat", n, undefined)), how, value);
    out.push(row);
  });
  const tools = el("div", "perktools");
  tools.append(
    button("Add Stat...", "Change one more of V's stats", () =>
      h.pick("Stat", items(), (id) => {
        const l = levels()[i];
        h.set("stat", i, { ...l, stats: [...(l.stats ?? []), firstLine(id, data.stats.find((x) => x.id === id)?.uses ?? [])] });
      }),
    ),
  );
  return [...out, tools];
}

function whose(data: PerkData, level: string): { name: string; coded: boolean } | undefined {
  for (const t of data.trees) {
    const p = t.perks.find((x) => x.levelIds.includes(level));
    if (p) return { name: p.levelIds.length > 1 ? `${p.name}, level ${p.levelIds.indexOf(level) + 1}` : p.name, coded: isCoded(p.type) };
  }
  return undefined;
}
const effects = (data: PerkData): PickItem[] =>
  data.trees.flatMap((t) =>
    t.perks.flatMap((p) =>
      p.levelIds.flatMap((l, i): PickItem[] =>
        data.levels[l]?.effect ? [{ key: l, label: p.levelIds.length > 1 ? `${p.name}, level ${i + 1}` : p.name, detail: `${data.levels[l].text}${isCoded(p.type) ? "\nPart of it stays with that perk." : ""}`, group: t.name }] : [],
      ),
    ),
  );

export const note = (text: string): HTMLElement => el("p", "dim perkhint", text);
export const cross = (title: string, click: () => void): HTMLButtonElement => {
  const b = button("×", title, click, "perkcross");
  b.setAttribute("aria-label", title);
  return b;
};
export const press = (b: HTMLButtonElement, on: boolean): void => {
  b.classList.toggle("on", on);
  b.setAttribute("aria-pressed", String(on));
};

/** A list over the picture to pick from, with a Filter. */
export function pickFrom(over: HTMLElement, title: string, items: PickItem[], glyph: (icon: string, size: number) => HTMLElement, now: string | undefined, take: (key: string) => void, closed: () => void): { close(): void } {
  const box = el("div", "perkpick"), head = el("div", "perkrow head"), list = el("div", items[0]?.icon ? "perkicons" : "perkitems");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", title);
  const filter = el("input", "animfilter");
  filter.type = "text";
  filter.placeholder = "Filter";
  filter.setAttribute("aria-label", "Filter");
  const close = () => {
    if (!box.isConnected) return;
    box.remove();
    closed();
  };
  head.append(el("h2", "", title), filter, cross("Close (Esc)", close));
  const none = el("p", "dim", "Nothing matches the filter.");
  none.hidden = true;
  const rows: { item: PickItem; line: HTMLElement; group?: HTMLElement; words: string }[] = [];
  let group: HTMLElement | undefined, said: string | undefined;
  for (const item of items) {
    if (item.group && item.group !== said) {
      said = item.group;
      list.append((group = el("h3", "", said)));
    }
    const line = button(item.icon ? "" : item.label, item.tip ?? (item.icon ? item.label : ""), () => (close(), take(item.key)), item.icon ? "perkiconpick" : "perkitem");
    if (item.icon) {
      const size = item.size ?? 40;
      line.style.width = line.style.height = `${size + 12}px`;
      line.append(glyph(item.icon, size));
      line.setAttribute("aria-label", item.label);
    } else if (item.detail) line.append(el("span", "dim", item.detail));
    if (item.key === now) line.classList.add("on");
    list.append(line);
    rows.push({ item, line, group, words: `${item.label} ${item.detail ?? ""} ${item.tip ?? ""}`.toLowerCase() });
  }
  filter.addEventListener("input", () => {
    const asks = filter.value.toLowerCase().split(/\s+/).filter(Boolean), groups = new Set<HTMLElement>();
    let any = false;
    for (const r of rows) {
      const on = asks.every((a) => r.words.includes(a));
      r.line.hidden = !on;
      any ||= on;
      if (on && r.group) groups.add(r.group);
    }
    for (const g of list.querySelectorAll("h3")) g.hidden = !groups.has(g);
    none.hidden = any;
  });
  // The keys are the list's while it is open.
  box.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
    else if (e.key === "Enter" && e.target === filter) rows.find((r) => !r.line.hidden)?.line.click();
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  box.append(head, none, list);
  over.append(box);
  list.querySelector(".on")?.scrollIntoView({ block: "center" });
  filter.focus();
  return { close };
}
