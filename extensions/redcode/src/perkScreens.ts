// A perk screen of the modder's own (docs/design/perk-trees.md, PT3): perks anywhere on it, joined by the game's own
// circuits. What the design holds, how it is changed, and how the screen looks. No imports of Node: the page uses it too.

import { fit, fits, inTheWay, layLoose, Reach, sameCircuit, type CellAt, type CellKind, type CircuitPick, type LaidCircuit } from "./circuits";
import type { Circuit } from "./circuitRead";
import type { InkDrawable, Matrix } from "./inkLayout";
import { cleanLevel, levelText, mayNeed, type LevelChange } from "./perkEdit";
import { previewPlayer, shownWires, treeLook, type PerkNode, type PerkPreview, type TreeLook, type WireLink, type WireLook } from "./perkState";
import { type PerkArt, type PerkData, type PerkScreen, type PerkStyle, type PerkTree, type PerkTreePerk, type Rgba } from "./perkTypes";

export const ScreenSize = { w: 3840, h: 2160 };

/** The circuit the game has between two perks, in a screen that began as one of its trees. */
export interface GameCircuit {
  /** How the two stood then (`standing`): while they do, it fits. */
  at: string;
  part: string;
  flip?: true;
  /** Its middle, from the first perk's, and its size. */
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface ScreenNeed {
  id: string;
  /** The circuit the modder picked. None: the game's own here, or else the editor picks. */
  wire?: CircuitPick;
  as?: GameCircuit;
}
export interface ScreenPerk {
  /** What the mod's code calls it. */
  id: string;
  /** Its middle. */
  x: number;
  y: number;
  cell: CellKind;
  name: string;
  /** A UIIcon record. */
  icon?: string;
  /** Points for each level. */
  cost: number;
  /** A level with neither `of` nor `stats` does nothing by itself: the mod's own code asks for it. */
  levels: LevelChange[];
  needs: ScreenNeed[];
}
export interface LooseCircuit {
  id: string;
  x: number;
  y: number;
  part: string;
  flip?: true;
  turn?: 1 | 2 | 3;
  /** Its size before the turn, when it is not its picture's. */
  w?: number;
  h?: number;
  lit: WireLook;
}
export interface ScreenText {
  id: string;
  /** The middle of the text. */
  x: number;
  y: number;
  text: string;
  size: number;
  color: string;
}
export type PointsFrom = "own" | "perk" | "relic";
export interface PerkScreenDesign {
  version: 1;
  title: string;
  points: { from: PointsFrom; /** Own points: how many V has at first, and how many each of V's levels brings. */ start: number; each: number };
  /** As "#rrggbb"; none: the game's. */
  colors: { bought?: string; ready?: string; locked?: string };
  background: string;
  /** No button of its own on the game's Character screen: the mod's code opens it. */
  button?: false;
  perks: ScreenPerk[];
  loose: LooseCircuit[];
  texts: ScreenText[];
}

export const MostScreenLevels = 10;
export const CellNames: Record<CellKind, string> = { small: "Small", medium: "Medium", large: "Large", relicSmall: "Relic", relicLarge: "Large Relic" };
export const TextColor = "#5ef6ff";
const Ground = "#05040a";

export const perksButton = (d: PerkScreenDesign): boolean => d.button !== false;
export const emptyScreen = (title: string): PerkScreenDesign => ({ version: 1, title, points: { from: "own", start: 1, each: 1 }, colors: {}, background: Ground, perks: [], loose: [], texts: [] });

const Word = /^[A-Za-z_]\w{0,63}$/, Part = /^[\w\\. -]+\|[\w .-]+$/, Color = /^#[0-9a-f]{6}$/i, Icon = /^\w+(\.\w+)+$/;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(obj) : []);
const num = (v: unknown, least: number, most: number, or: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(most, Math.max(least, v)) : or);
const color = (v: unknown): string | undefined => (typeof v === "string" && Color.test(v) ? v.toLowerCase() : undefined);
const turnOf = (v: unknown): { turn?: 1 | 2 | 3 } => (v === 1 || v === 2 || v === 3 ? { turn: v } : {});

function cleanPick(v: unknown): CircuitPick | undefined {
  const { part, flip, turn, back } = obj(v);
  if (typeof part !== "string" || !Part.test(part)) return undefined;
  return { part, ...(flip === true ? { flip } : {}), ...turnOf(turn), ...(back === true ? { back } : {}) };
}

const standing = (from: CellAt, to: CellAt): string => `${from.cell} ${to.cell} ${to.x - from.x} ${to.y - from.y}`;
const tenth = (v: number): number => Math.round(v * 10) / 10;
function cleanGame(v: unknown): GameCircuit | undefined {
  const { at, part, flip, x, y, w, h } = obj(v);
  if (typeof at !== "string" || !/^\w+ \w+ -?\d+ -?\d+$/.test(at) || typeof part !== "string" || !Part.test(part)) return undefined;
  const far = (n: unknown) => tenth(num(n, -ScreenSize.w, ScreenSize.w, 0)), size = (n: unknown) => num(n, 1, 4000, 1);
  return { at, part, ...(flip === true ? { flip } : {}), x: far(x), y: far(y), w: size(w), h: size(h) };
}

/** A design from a file or the page, as it can be trusted. */
export function cleanScreen(v: unknown): PerkScreenDesign {
  const d = obj(v), points = obj(d.points), colors = obj(d.colors), out = emptyScreen(typeof d.title === "string" ? d.title.slice(0, 120) : "");
  const seen = new Set<string>();
  const fresh = (id: unknown): id is string => typeof id === "string" && Word.test(id) && !seen.has(id) && !!seen.add(id);
  const at = (o: Record<string, unknown>) => ({ x: Math.round(num(o.x, 0, ScreenSize.w, ScreenSize.w / 2)), y: Math.round(num(o.y, 0, ScreenSize.h, ScreenSize.h / 2)) });
  out.points = { from: points.from === "perk" || points.from === "relic" ? points.from : "own", start: Math.round(num(points.start, 0, 1000, 1)), each: Math.round(num(points.each, 0, 100, 1)) };
  for (const k of ["bought", "ready", "locked"] as const) {
    const c = color(colors[k]);
    if (c) out.colors[k] = c;
  }
  out.background = color(d.background) ?? Ground;
  if (d.button === false) out.button = false;
  const needs = new Map<string, unknown>();
  for (const p of list(d.perks)) {
    if (!fresh(p.id)) continue;
    const levels = list(p.levels).slice(0, MostScreenLevels).map((l) => cleanLevel(l, true));
    out.perks.push({
      id: p.id,
      ...at(p),
      cell: typeof p.cell === "string" && Object.hasOwn(Reach, p.cell) ? (p.cell as CellKind) : "small",
      name: typeof p.name === "string" ? p.name.slice(0, 200) : "",
      ...(typeof p.icon === "string" && Icon.test(p.icon) ? { icon: p.icon } : {}),
      cost: Math.round(num(p.cost, 0, 100, 1)),
      levels: levels.length ? levels : [{}],
      needs: [],
    });
    needs.set(p.id, p.needs);
  }
  for (const p of out.perks) {
    for (const n of list(needs.get(p.id))) {
      // A file made by hand can hold a circle: neither perk could then be bought.
      if (typeof n.id !== "string" || !out.perks.some((x) => x.id === n.id) || mayLink(out, n.id, p.id) !== "yes") continue;
      const wire = cleanPick(n.wire), as = cleanGame(n.as);
      p.needs.push({ id: n.id, ...(wire ? { wire } : {}), ...(as ? { as } : {}) });
    }
  }
  for (const c of list(d.loose)) {
    const pick = cleanPick(c);
    if (!pick || !fresh(c.id)) continue;
    delete pick.back;
    const size = (v: unknown) => (typeof v === "number" ? Math.round(num(v, 8, 4000, 100)) : undefined), w = size(c.w), h = size(c.h);
    out.loose.push({ id: c.id, ...at(c), ...pick, ...(w ? { w } : {}), ...(h ? { h } : {}), lit: c.lit === "Available" || c.lit === "Bought" ? c.lit : "Default" });
  }
  for (const t of list(d.texts)) {
    if (!fresh(t.id)) continue;
    out.texts.push({ id: t.id, ...at(t), text: typeof t.text === "string" ? t.text.slice(0, 300) : "", size: Math.round(num(t.size, 16, 300, 50)), color: color(t.color) ?? TextColor });
  }
  return out;
}

const nodes = (d: PerkScreenDesign): PerkNode[] =>
  d.perks.map((p) => ({
    id: p.id,
    slot: p.id,
    requires: p.needs.map((n) => n.id),
    levels: p.levels.length,
    points: 0,
    // The Relic's cells know no step between bought and full, as the small ones.
    category: p.cell === "medium" ? "Milestone" : p.cell === "large" ? "Master" : "Simple",
  }));
/** Whether `to` may need `from`. */
export const mayLink = (d: PerkScreenDesign, from: string, to: string): "yes" | "already" | "circle" => mayNeed(nodes(d), from, to);

// --- changes --------------------------------------------------------------------------------------------------------

export const wireId = (from: string, to: string): string => `${from}>${to}`;
const ids = (d: PerkScreenDesign): Set<string> => new Set([...d.perks, ...d.loose, ...d.texts].map((x) => x.id));
/** A name no other thing of the screen has: "perk_3". */
export function newId(d: PerkScreenDesign, word: string): string {
  const have = ids(d);
  for (let i = 1; ; i++) if (!have.has(`${word}_${i}`)) return `${word}_${i}`;
}
export const withPerk = (d: PerkScreenDesign, id: string, part: Partial<ScreenPerk>): PerkScreenDesign => ({ ...d, perks: d.perks.map((p) => (p.id === id ? { ...p, ...part } : p)) });
export const withLoose = (d: PerkScreenDesign, id: string, part: Partial<LooseCircuit>): PerkScreenDesign => ({ ...d, loose: d.loose.map((p) => (p.id === id ? { ...p, ...part } : p)) });
export const withText = (d: PerkScreenDesign, id: string, part: Partial<ScreenText>): PerkScreenDesign => ({ ...d, texts: d.texts.map((p) => (p.id === id ? { ...p, ...part } : p)) });

export function addPerk(d: PerkScreenDesign, cell: CellKind, x: number, y: number, from?: string): { design: PerkScreenDesign; id: string } {
  const id = newId(d, "perk");
  const perk: ScreenPerk = { id, x, y, cell, name: "New Perk", cost: 1, levels: [{ stats: [] }], needs: from ? [{ id: from }] : [] };
  return { design: { ...d, perks: [...d.perks, perk] }, id };
}
export const linkPerks = (d: PerkScreenDesign, from: string, to: string): PerkScreenDesign => withPerk(d, to, { needs: [...(d.perks.find((p) => p.id === to)?.needs ?? []), { id: from }] });
export const setWire = (d: PerkScreenDesign, from: string, to: string, wire: CircuitPick | undefined): PerkScreenDesign =>
  withPerk(d, to, { needs: (d.perks.find((p) => p.id === to)?.needs ?? []).map((n) => (n.id === from ? { id: n.id, ...(wire ? { wire } : {}), ...(n.as ? { as: n.as } : {}) } : n)) });

/** Takes perks, links ("from>to"), loose circuits and texts away. */
export function takeAway(d: PerkScreenDesign, gone: ReadonlySet<string>): PerkScreenDesign {
  return {
    ...d,
    perks: d.perks.filter((p) => !gone.has(p.id)).map((p) => (p.needs.some((n) => gone.has(n.id) || gone.has(wireId(n.id, p.id))) ? { ...p, needs: p.needs.filter((n) => !gone.has(n.id) && !gone.has(wireId(n.id, p.id))) } : p)),
    loose: d.loose.filter((c) => !gone.has(c.id)),
    texts: d.texts.filter((t) => !gone.has(t.id)),
  };
}
/** Another name in code for a perk; the same design when the name cannot be had. */
export function renamePerk(d: PerkScreenDesign, id: string, to: string): PerkScreenDesign {
  if (id === to || !Word.test(to) || ids(d).has(to)) return d;
  return { ...d, perks: d.perks.map((p) => ({ ...p, id: p.id === id ? to : p.id, needs: p.needs.map((n) => (n.id === id ? { ...n, id: to } : n)) })) };
}

const inside = (v: number, half: number, size: number): number => Math.round(Math.min(size - half, Math.max(half, v)));
/** Moves what is picked, all by the same way, and keeps it on the screen. */
export function moveBy(d: PerkScreenDesign, picked: ReadonlySet<string>, dx: number, dy: number): PerkScreenDesign {
  const half = (p: ScreenPerk) => Reach[p.cell].side;
  const all = [...d.perks.filter((p) => picked.has(p.id)).map((p) => ({ p, r: half(p) })), ...[...d.loose, ...d.texts].filter((p) => picked.has(p.id)).map((p) => ({ p, r: 0 }))];
  for (const { p, r } of all) {
    dx = inside(p.x + dx, r, ScreenSize.w) - p.x;
    dy = inside(p.y + dy, r, ScreenSize.h) - p.y;
  }
  const put = <T extends { id: string; x: number; y: number }>(p: T): T => (picked.has(p.id) ? { ...p, x: p.x + dx, y: p.y + dy } : p);
  return dx || dy ? { ...d, perks: d.perks.map(put), loose: d.loose.map(put), texts: d.texts.map(put) } : d;
}

/** The nearest place to a point where something this big (`half` its size) stands free of everything else. */
export function freeSpot(d: PerkScreenDesign, near: { x: number; y: number }, half: number): { x: number; y: number } {
  const ten = (v: number) => Math.round(v / 10) * 10, x = ten(Math.min(3600, Math.max(240, near.x))), y = ten(Math.min(1920, Math.max(240, near.y)));
  const all = [...d.perks.map((p) => ({ x: p.x, y: p.y, half: Reach[p.cell].up })), ...[...d.loose, ...d.texts].map((t) => ({ x: t.x, y: t.y, half: 90 }))];
  for (let ring = 0; ring < 24; ring++) {
    const n = Math.max(1, ring * 8);
    for (let i = 0; i < n; i++) {
      const turn = (i / n) * 2 * Math.PI, q = { x: ten(x + Math.cos(turn) * ring * 100), y: ten(y + Math.sin(turn) * ring * 100) };
      if (q.x < half + 40 || q.y < half + 160 || q.x > ScreenSize.w - half - 40 || q.y > ScreenSize.h - half - 170) continue;
      if (!all.some((t) => Math.abs(t.x - q.x) < t.half + half + 30 && Math.abs(t.y - q.y) < t.half + half + 30)) return q;
    }
  }
  return { x, y };
}

export interface Snapped {
  x: number;
  y: number;
  /** What it stands in line with: a perk's id. */
  over?: string;
  beside?: string;
}
/** Where a perk dragged to a point comes to stand: in line with a perk nearby, those it is linked to first, or else on a grid of ten. */
export function snap(d: PerkScreenDesign, perk: { id?: string; needs?: ScreenNeed[] }, x: number, y: number, near: number, picked: ReadonlySet<string> = new Set()): Snapped {
  const linked = new Set([...(perk.needs ?? []).map((n) => n.id), ...d.perks.filter((p) => p.needs.some((n) => n.id === perk.id)).map((p) => p.id)]);
  const best = (of: (p: ScreenPerk) => number, v: number, other: (p: ScreenPerk) => number, o: number) => {
    let found: ScreenPerk | undefined, least = Infinity;
    for (const p of d.perks) {
      if (p.id === perk.id || picked.has(p.id)) continue;
      const off = Math.abs(of(p) - v);
      if (off > near) continue;
      const cost = (linked.has(p.id) ? 0 : 10_000) + Math.abs(other(p) - o) + off;
      if (cost < least) [least, found] = [cost, p];
    }
    return found;
  };
  const over = best((p) => p.x, x, (p) => p.y, y), beside = best((p) => p.y, y, (p) => p.x, x);
  return { x: over ? over.x : Math.round(x / 10) * 10, y: beside ? beside.y : Math.round(y / 10) * 10, ...(over ? { over: over.id } : {}), ...(beside ? { beside: beside.id } : {}) };
}

/** One of the game's trees as a screen of one's own to start from: its perks with what they do, in their places. */
export function screenFrom(data: PerkData, tree: PerkTree, title: string): PerkScreenDesign {
  const d = emptyScreen(title), screen = tree.relic ? data.art.relic : data.art.attribute, name = new Map<string, string>(), taken = new Set<string>();
  for (const p of tree.perks) {
    const place = screen.places.find((x) => x.slot === p.slot);
    if (!place || taken.has(p.slot)) continue;
    taken.add(p.slot);
    const id = Word.test(p.type) ? p.type : newId(d, "perk");
    name.set(p.id, id);
    d.perks.push({
      id,
      x: Math.round(place.m[4] + place.w / 2),
      y: Math.round(place.m[5] + place.h / 2),
      cell: tree.relic ? (p.category === "Simple" ? "relicSmall" : "relicLarge") : p.category === "Simple" ? "small" : p.category === "Milestone" ? "medium" : "large",
      name: p.name,
      ...(p.icon ? { icon: p.icon } : {}),
      cost: 1,
      levels: p.levelIds.length ? p.levelIds.map((of) => ({ of })) : [{}],
      needs: [],
    });
  }
  for (const p of tree.perks) for (const r of p.requires) d.perks.find((x) => x.id === name.get(p.id))?.needs.push(...(name.has(r) ? [{ id: name.get(r)! }] : []));
  const shown = new Map<string, string[]>();
  for (const w of shownWires(tree.perks, new Map(Object.entries(screen.links)))) {
    const id = wireId(name.get(w.from.id) ?? "", name.get(w.to.id) ?? "");
    shown.set(id, [...(shown.get(id) ?? []), ...w.wires]);
  }
  return likeTheGame(data.art.circuits, screen, cleanScreen(d), shown);
}
/** Gives each link the circuit the game shows there (`shown`, by the link). One whose picture the editor cannot read stays the editor's. */
function likeTheGame(circuits: readonly Circuit[], screen: PerkScreen, d: PerkScreenDesign, shown: ReadonlyMap<string, readonly string[]>): PerkScreenDesign {
  const pieces = new Map(screen.pieces.flatMap((p) => ("piece" in p && p.piece.id ? [[p.piece.id, p.piece] as const] : [])));
  const near = (p: readonly [number, number], at: CellAt) => Math.hypot(p[0] - at.x, p[1] - at.y) < Reach[at.cell].up + 60;
  const need = (to: ScreenPerk, n: ScreenNeed): ScreenNeed => {
    const from = d.perks.find((p) => p.id === n.id)!;
    const all = (shown.get(wireId(from.id, to.id)) ?? []).flatMap((id) => {
      const g = pieces.get(id), of = g && circuits.find((c) => c.part === `${g.atlas}|${g.part}`);
      if (!of) return [];
      const as: GameCircuit = { at: standing(from, to), part: of.part, ...(g.mirror === "Horizontal" ? { flip: true as const } : {}), x: tenth(g.m[4] + g.w / 2 - from.x), y: tenth(g.m[5] + g.h / 2 - from.y), w: g.w, h: g.h };
      const { path } = layLoose(of, as, from.x + as.x, from.y + as.y, as.w, as.h), [one, two] = [path[0], path[path.length - 1]];
      return (near(one, from) && near(two, to)) || (near(one, to) && near(two, from)) ? [as] : [];
    });
    // The Relic's links have one for half the way and one for all of it.
    const as = all.sort((p, q) => q.w * q.h - p.w * p.h)[0];
    return as ? { ...n, as } : n;
  };
  return { ...d, perks: d.perks.map((to) => ({ ...to, needs: to.needs.map((n) => need(to, n)) })) };
}

// --- circuits -------------------------------------------------------------------------------------------------------

export interface Wire {
  from: string;
  to: string;
  /** Every circuit that fits here, in the editor's order. */
  options: LaidCircuit[];
  /** The one that shows. None: nothing fits. */
  laid?: LaidCircuit;
  /** It is the modder's pick. */
  picked: boolean;
}

/** Finds the circuits of a screen. It remembers what fits between two places, which is the slow part. */
export class Wiring {
  private readonly known = new Map<string, { laid: LaidCircuit; cost: number }[]>();

  constructor(private readonly circuits: readonly Circuit[]) {}

  /** A circuit put anywhere, as it lies; undefined when the game has no such picture. */
  loose(c: LooseCircuit): LaidCircuit | undefined {
    const of = this.circuits.find((x) => x.part === c.part);
    return of && layLoose(of, c, c.x, c.y, c.w, c.h);
  }

  /** The game's own circuit between two perks, while they stand as in its tree. */
  private game(from: CellAt, to: CellAt, as: GameCircuit | undefined): LaidCircuit | undefined {
    const of = as?.at === standing(from, to) ? this.circuits.find((c) => c.part === as.part) : undefined;
    if (!as || !of) return undefined;
    const way = layLoose(of, { part: as.part, ...(as.flip ? { flip: true } : {}) }, from.x + as.x, from.y + as.y, as.w, as.h), [x, y] = way.path[0];
    return Math.hypot(x - from.x, y - from.y) <= Math.hypot(x - to.x, y - to.y) ? way : { ...way, back: true, path: [...way.path].reverse() };
  }

  options(from: CellAt, to: CellAt): { laid: LaidCircuit; cost: number }[] {
    const [dx, dy] = [to.x - from.x, to.y - from.y], key = `${from.cell} ${to.cell} ${dx} ${dy}`;
    let got = this.known.get(key);
    if (!got) {
      if (this.known.size > 4000) this.known.clear();
      this.known.set(key, (got = fits(this.circuits, { x: 0, y: 0, cell: from.cell }, { x: dx, y: dy, cell: to.cell })));
    }
    return got.map(({ laid, cost }) => ({ cost, laid: { ...laid, x: laid.x + from.x, y: laid.y + from.y, path: laid.path.map(([x, y]) => [x + from.x, y + from.y]) } }));
  }

  all(d: PerkScreenDesign): Wire[] {
    const byId = new Map(d.perks.map((p) => [p.id, p])), out: Wire[] = [], paths: [number, number][][] = [];
    const pairs = d.perks.flatMap((to) => to.needs.flatMap((n) => (byId.has(n.id) ? [{ from: byId.get(n.id)!, to, wire: n.wire, as: this.game(byId.get(n.id)!, to, n.as) }] : [])));
    const choices = ({ from, to, as }: (typeof pairs)[number]) => {
      const list = this.options(from, to).map((o) => o.laid);
      return as ? [as, ...list.filter((o) => !sameCircuit(o, as))] : list;
    };
    const add = ({ from, to }: (typeof pairs)[number], laid: LaidCircuit | undefined, options: LaidCircuit[], picked: boolean) => {
      out.push({ from: from.id, to: to.id, options, picked, ...(laid ? { laid } : {}) });
      if (laid) paths.push(laid.path);
    };
    // The modder's own first, and the game's: the others keep out of their way.
    const left = pairs.filter((p) => {
      if (!p.wire && p.as) add(p, p.as, choices(p), false);
      if (!p.wire) return !p.as;
      const options = choices(p), of = this.circuits.find((c) => c.part === p.wire!.part);
      // It may fit and not be among them: one that looks the same is.
      const mine = options.find((o) => sameCircuit(o, p.wire)) ?? (of && fit(of, p.wire, p.from, p.to)?.laid);
      if (mine) add(p, mine, options.includes(mine) ? options : [mine, ...options], true);
      else if (p.as) add(p, p.as, options, false);
      return !mine && !p.as;
    });
    for (const p of left) {
      const options = this.options(p.from, p.to), rest = d.perks.filter((c) => c !== p.from && c !== p.to);
      let best: LaidCircuit | undefined, least = Infinity;
      for (const o of options) {
        if (o.cost >= least) break;
        const cost = o.cost + inTheWay(o.laid.path, rest, paths);
        if (cost < least) [least, best] = [cost, o.laid];
      }
      add(p, best, options.map((o) => o.laid), false);
    }
    return out;
  }
}

/** The next circuit for a link: another one, or (`turn`) the same picture turned or mirrored. */
export function nextCircuit(w: Wire, by: 1 | -1, turn = false): CircuitPick | undefined {
  const list = turn ? w.options.filter((o) => o.part === w.laid?.part) : w.options, at = list.findIndex((o) => sameCircuit(o, w.laid));
  if (list.length < 2) return undefined;
  const { part, flip, turn: quarter, back } = list[(at + by + list.length) % list.length];
  return { part, ...(flip ? { flip } : {}), ...(quarter ? { turn: quarter } : {}), ...(back ? { back } : {}) };
}

// --- how it looks ---------------------------------------------------------------------------------------------------

const rgb = (hex: string): Rgba => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).concat(1) as Rgba;
/** The main colour of each of the game's three looks. */
const Mains: Record<keyof PerkScreenDesign["colors"], Rgba> = { bought: [1.119, 0.844, 0.257, 1], ready: [0.451, 0.635, 0.722, 1], locked: [1.176, 0.381, 0.348, 1] };
const Groups: Record<string, keyof PerkScreenDesign["colors"]> = { Default: "ready", Hover: "ready", Available: "ready", PartiallyInvested: "ready", Bought: "bought", FullyInvested: "bought", Locked: "locked", RequirementNotMet: "locked" };

/** The game's colour of a part, in a colour of the modder's: as bright against the main colour as before, and greys stay grey. */
function repaint(v: Rgba, main: Rgba, to: Rgba): Rgba {
  const top = Math.max(v[0], v[1], v[2]), peak = Math.max(main[0], main[1], main[2]);
  if (top <= 0) return v;
  const deep = (c: Rgba) => 1 - Math.min(c[0], c[1], c[2]) / Math.max(c[0], c[1], c[2], 1e-6), k = Math.min(1, deep(v) / Math.max(0.01, deep(main))), light = top / peak, bright = Math.max(to[0], to[1], to[2]);
  return [0, 1, 2].map((i) => light * (to[i] * k + bright * (1 - k))).concat(v[3]) as Rgba;
}
/** The styles of the perk screens in the design's colours. */
export function screenStyle(style: PerkStyle, colors: PerkScreenDesign["colors"]): PerkStyle {
  if (!Object.keys(colors).length) return style;
  const out: PerkStyle = {};
  for (const [name, states] of Object.entries(style)) {
    const wire = /^PerkWire/.test(name);
    if (!wire && !/^PerkCell/.test(name)) {
      out[name] = states;
      continue;
    }
    out[name] = Object.fromEntries(
      Object.entries(states).map(([state, v]) => {
        const group = wire && state === "Default" ? "locked" : Groups[state.replace(/(?<=.)Hover$/, "")], to = group && colors[group];
        return [state, to && Array.isArray(v) ? repaint(v, Mains[group], rgb(to)) : v];
      }),
    );
  }
  return out;
}

/** Where a laid circuit's picture goes: from its own box to the screen. */
export function circuitMatrix(c: LaidCircuit): Matrix {
  let [a, b, p, q] = [c.flip ? -1 : 1, 0, 0, 1];
  for (let i = 0; i < (c.turn ?? 0); i++) [a, b, p, q] = [-b, a, -q, p];
  return [a, b, p, q, c.x - (a * c.w) / 2 - (p * c.h) / 2, c.y - (b * c.w) / 2 - (q * c.h) / 2];
}

/** A cell of the game for each size, by what of the screens it stands in. */
export function cellsOf(art: PerkArt): Record<CellKind, { at: number; w: number; h: number }> {
  const kinds = {} as Record<CellKind, { at: number; w: number; h: number }>, first = art.attribute.cells.length;
  const take = (screen: PerkScreen, names: CellKind[], from: number) => {
    const sizes = [...new Map(screen.places.map((p) => [p.cell, p])).values()].sort((a, b) => a.w - b.w);
    names.forEach((n, i) => (kinds[n] = { at: from + sizes[Math.min(i, sizes.length - 1)].cell, w: sizes[Math.min(i, sizes.length - 1)].w, h: sizes[Math.min(i, sizes.length - 1)].h }));
  };
  take(art.attribute, ["small", "medium", "large"], 0);
  take(art.relic, ["relicSmall", "relicLarge"], first);
  return kinds;
}

export interface DrawnScreen {
  screen: PerkScreen;
  tree: PerkTree;
  look: TreeLook;
  style: PerkStyle;
  loose: Map<string, LaidCircuit>;
}
/** The screen's pieces in drawing order, as the painter of the game's own screens takes them. */
export function drawnScreen(data: PerkData, d: PerkScreenDesign, wires: readonly Wire[], preview: PerkPreview): DrawnScreen {
  const { art } = data, kinds = cellsOf(art), byId = new Map(d.perks.map((p) => [p.id, p])), circuits = new Map(art.circuits.map((c) => [c.part, c]));
  const screen: PerkScreen = { w: ScreenSize.w, h: ScreenSize.h, pieces: [], places: [], cells: [...art.attribute.cells, ...art.relic.cells], links: {}, marks: [] };
  const piece = (p: Partial<InkDrawable> & Pick<InkDrawable, "kind">) => screen.pieces.push({ piece: { id: "", name: "", m: [1, 0, 0, 1, 0, 0], w: 0, h: 0, tint: [1, 1, 1, 1], opacity: 1, around: 1, ...p } });
  const style = screenStyle(art.style, d.colors);
  const wireStyle = (relic: boolean) => (relic ? "PerkWireEspionage.wireColor" : "PerkWire.wireColor");
  const circuit = (c: LaidCircuit, more: Partial<InkDrawable>) => {
    const [atlas, part] = c.part.split("|");
    piece({ kind: "image", m: circuitMatrix(c), w: c.w, h: c.h, atlas, part, ...(c.grid ? { grid: c.grid } : {}), ...more });
  };
  piece({ kind: "rect", w: screen.w, h: screen.h, tint: rgb(d.background) });
  const loose = new Map<string, LaidCircuit>();
  for (const c of d.loose) {
    const of = circuits.get(c.part);
    if (!of) continue;
    const laid = layLoose(of, c, c.x, c.y, c.w, c.h);
    loose.set(c.id, laid);
    circuit(laid, { tint: (style["PerkWire.wireColor"]?.[c.lit] ?? [1, 1, 1, 1]) as Rgba });
  }
  for (const w of wires) {
    const id = wireId(w.from, w.to);
    (screen.links[w.from] ??= []).push({ target: w.to, wires: w.laid ? [id] : [], asks: [], together: false });
    if (w.laid) circuit(w.laid, { id, tag: "wire", bind: { tintColor: wireStyle([w.from, w.to].every((p) => /^relic/.test(byId.get(p)?.cell ?? ""))) } });
  }
  for (const p of d.perks) {
    const k = kinds[p.cell];
    screen.pieces.push({ place: screen.places.push({ slot: p.id, m: [1, 0, 0, 1, p.x - k.w / 2, p.y - k.h / 2], w: k.w, h: k.h, cell: k.at }) - 1 });
  }
  const text = (value: string, x: number, y: number, size: number, tint: Rgba, ax: number, weight: string) => piece({ kind: "text", m: [1, 0, 0, 1, x, y], tint, text: { value, size, weight, ax, ay: 0.5 } });
  for (const t of d.texts) text(t.text, t.x, t.y, t.size, rgb(t.color), 0.5, "Medium");
  text(d.title, TitleAt.x, TitleAt.y, TitleAt.size, rgb(TextColor), 0, "Semi-Bold");
  text("Points", screen.w - TitleAt.x - 90, TitleAt.y, 40, rgb(TextColor), 1, "Medium");
  text(String(d.points.from === "own" ? d.points.start : 0), screen.w - TitleAt.x, TitleAt.y, TitleAt.size, rgb(TextColor), 1, "Semi-Bold");

  const box = (x: number, y: number, w: number, h: number, tint: Rgba) => piece({ kind: "rect", m: [1, 0, 0, 1, x, y], w, h, tint });
  box(ResetAt.x, ResetAt.y, ResetAt.w, ResetAt.h, [0.2, 0.5, 0.55, 1]);
  box(ResetAt.x + 3, ResetAt.y + 3, ResetAt.w - 6, ResetAt.h - 6, [0.02, 0.05, 0.07, 1]);
  text("Reset", ResetAt.x + ResetAt.w / 2, ResetAt.y + ResetAt.h / 2, 36, rgb(TextColor), 0.5, "Medium");
  text("Purchase    Refund    Close", screen.w - 120, ResetAt.y + ResetAt.h / 2, 36, rgb(TextColor), 1, "Medium");

  const list = nodes(d), look = treeLook(list, new Map<string, WireLink[]>(Object.entries(screen.links)), previewPlayer(preview, list));
  const tree: PerkTree = {
    id: "",
    name: d.title,
    short: "",
    relic: false,
    perks: d.perks.map((p, i): PerkTreePerk => ({ ...list[i], name: p.name, type: p.id, levelTexts: p.levels.map((l) => levelText(data, l)), levelIds: [], tier: "", tierId: "", ...(p.icon ? { icon: p.icon } : {}) })),
  };
  return { screen, tree, look, style, loose };
}
/** The screen's title, and its points at the other side. */
export const TitleAt = { x: 120, y: 110, size: 64 };
/** The Reset button: its box. The keys' hints stand at the other side. */
export const ResetAt = { x: 120, y: 2010, w: 300, h: 80 };
