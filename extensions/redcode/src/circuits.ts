// Circuits between the perks of a new perk screen (docs/design/perk-trees.md, PT3): which of the game's circuit pictures
// fit between two cells, turned, mirrored, and made longer or shorter where their lines run straight. No imports of Node:
// the page, the host and the unit checks use it.

import type { Circuit } from "./circuitRead";

/** The game's five cells: three of the attributes' screen, two of the Relic's. */
export type CellKind = "small" | "medium" | "large" | "relicSmall" | "relicLarge";

/** How far from a cell's middle the tip of a circuit stands, measured on the game's own screens: above and below, at the
 *  sides, slantwise; and how far an end may be off the middle. */
export const Reach: Record<CellKind, { up: number; side: number; slant: number; slide: number }> = {
  small: { up: 70, side: 66, slant: 74, slide: 26 },
  medium: { up: 113, side: 91, slant: 117, slide: 32 },
  large: { up: 142, side: 142, slant: 142, slide: 50 },
  relicSmall: { up: 126, side: 126, slant: 126, slide: 30 },
  relicLarge: { up: 164, side: 164, slant: 164, slide: 50 },
};

export interface CellAt {
  x: number;
  y: number;
  cell: CellKind;
}
/** Which picture, mirrored left to right first and then turned by so many quarters clockwise, and which of its ends is at the first cell. */
export interface CircuitPick {
  part: string;
  flip?: true;
  turn?: 1 | 2 | 3;
  back?: true;
}
/** A circuit in its place. */
export interface LaidCircuit extends CircuitPick {
  /** Its middle on the screen, and the picture's size before the turn. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** The borders that keep their size, when it is longer or shorter than its picture. */
  grid?: { left: number; top: number; right: number; bottom: number };
  /** Its way on the screen, from the first cell to the second. */
  path: [number, number][];
}
type Point = [number, number];

const turned = ([x, y]: Point, flip: boolean | undefined, turn: number): Point => {
  if (flip) x = -x;
  for (let i = 0; i < turn; i++) [x, y] = [-y, x];
  return [x, y];
};
const back = ([x, y]: Point, flip: boolean | undefined, turn: number): Point => {
  for (let i = 0; i < turn; i++) [x, y] = [y, -x];
  return [flip ? -x : x, y];
};

const level = (v: number): boolean => Math.abs(v) < 0.1;
const reach = (cell: CellKind, dx: number, dy: number): number => (level(dx) ? Reach[cell].up : level(dy) ? Reach[cell].side : Reach[cell].slant);

/** A picture with other lengths, in its place: `x` and `y` are the middle. */
export function layLoose(c: Circuit, pick: CircuitPick, x: number, y: number, w = c.w, h = c.h): LaidCircuit {
  const at = (v: number, band: [number, number] | undefined, more: number): number => (!band || v <= band[0] ? v : v >= band[1] ? v + more : band[0] + ((v - band[0]) * (band[1] - band[0] + more)) / (band[1] - band[0]));
  const [sx, sy] = [c.across ? Math.max(w - c.w, 2 - (c.across[1] - c.across[0])) : 0, c.down ? Math.max(h - c.h, 2 - (c.down[1] - c.down[0])) : 0];
  const [W, H] = [c.w + sx, c.h + sy], turn = pick.turn ?? 0;
  const put = (p: readonly [number, number]): Point => {
    const [px, py] = turned([at(p[0], c.across, sx) - W / 2, at(p[1], c.down, sy) - H / 2], pick.flip, turn);
    return [px + x, py + y];
  };
  const path = c.path.map(put);
  return {
    part: c.part,
    ...(pick.flip ? { flip: true as const } : {}),
    ...(pick.turn ? { turn: pick.turn } : {}),
    ...(pick.back ? { back: true as const } : {}),
    x,
    y,
    w: W,
    h: H,
    ...(sx || sy ? { grid: gridOf(c) } : {}),
    path: pick.back ? path.reverse() : path,
  };
}
/** The borders around the lines that can change their length; where there are none, the middle stays as it is. */
function gridOf(c: Circuit): { left: number; top: number; right: number; bottom: number } {
  const [a, b] = c.across ?? [Math.floor(c.w / 2), Math.floor(c.w / 2) + 1], [d, e] = c.down ?? [Math.floor(c.h / 2), Math.floor(c.h / 2) + 1];
  return { left: a, top: d, right: c.w - b, bottom: c.h - e };
}

/** The circuit between two cells with this very picture, or nothing when it does not fit there. */
export function fit(c: Circuit, pick: CircuitPick, from: CellAt, to: CellAt): { laid: LaidCircuit; cost: number } | undefined {
  const turn = pick.turn ?? 0, flip = pick.flip, [one, two] = pick.back ? [c.ends[1], c.ends[0]] : c.ends;
  const tip = (e: typeof one, at: CellAt): Point => {
    const [dx, dy] = turned([e.dx, e.dy], flip, turn), r = reach(at.cell, dx, dy);
    return [at.x - dx * r, at.y - dy * r];
  };
  const a = tip(one, from), b = tip(two, to);
  // In the picture's own axes: how much is missing between its two ends.
  const want = back([b[0] - a[0], b[1] - a[1]], flip, turn), miss: Point = [want[0] - (two.x - one.x), want[1] - (two.y - one.y)], grow: Point = [0, 0], slideA: Point = [0, 0];
  let cost = 0;
  for (const i of [0, 1] as const) {
    if (Math.abs(miss[i]) < 0.5) continue;
    const band = i ? c.down : c.across, [p, q] = i ? [one.y, two.y] : [one.x, two.x];
    const way = band && p <= band[0] + 1 && q >= band[1] - 1 ? 1 : band && q <= band[0] + 1 && p >= band[1] - 1 ? -1 : 0;
    if (band && way && band[1] - band[0] + miss[i] * way >= 2) {
      grow[i] = miss[i] * way;
      cost += Math.abs(miss[i]) * 0.02;
      continue;
    }
    // An end that comes in from above can be a little to the side, and one from the side a little up or down.
    const free = ([[one, from], [two, to]] as const).map(([e, at]) => (level(i ? e.dy : e.dx) ? Reach[at.cell].slide : 0));
    const off = Math.abs(miss[i]), room = free[0] + free[1];
    // A few pixels off are not seen.
    if (off > Math.max(room, 10)) return undefined;
    slideA[i] = room ? (miss[i] * free[0]) / room : miss[i] / 2;
    cost += off * 0.6;
  }
  // The middle that puts the first end where it belongs.
  const loose = layLoose(c, pick, 0, 0, c.w + grow[0], c.h + grow[1]), at = loose.path[0], s = turned(slideA, flip, turn);
  const x = a[0] + s[0] - at[0], y = a[1] + s[1] - at[1];
  return { laid: { ...loose, x, y, path: loose.path.map(([px, py]) => [px + x, py + y]) }, cost };
}

const between = (p: Point, a: Point, b: Point): number => {
  const [vx, vy] = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy);
};
/** How far a point is from a circuit's way. */
export function awayFrom(path: readonly Point[], p: Point): number {
  let least = Infinity;
  for (let i = 1; i < path.length; i++) least = Math.min(least, between(p, path[i - 1], path[i]));
  return least;
}
function points(path: readonly Point[], step: number): Point[] {
  const out: Point[] = [];
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  out.push(path[path.length - 1]);
  return out;
}
const length = (path: readonly Point[]): number => path.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);

export const sameCircuit = (a: CircuitPick | undefined, b: CircuitPick | undefined): boolean => a?.part === b?.part && !a?.flip === !b?.flip && (a?.turn ?? 0) === (b?.turn ?? 0) && !a?.back === !b?.back;

/** Every circuit that fits between two cells, the one the game would most likely take first. Two that look the same count once. */
export function fits(circuits: readonly Circuit[], from: CellAt, to: CellAt): { laid: LaidCircuit; cost: number }[] {
  const all: { laid: LaidCircuit; cost: number }[] = [], straight = Math.hypot(to.x - from.x, to.y - from.y);
  for (const c of circuits) {
    // Small print would stand on its head or read backwards.
    for (const flip of c.print ? [undefined] : [undefined, true as const]) {
      for (const turn of c.print ? [undefined] : [undefined, 1, 2, 3] as const) {
        for (const other of [undefined, true as const]) {
          const pick: CircuitPick = { part: c.part, ...(flip ? { flip } : {}), ...(turn ? { turn } : {}), ...(other ? { back: other } : {}) }, got = fit(c, pick, from, to);
          if (!got) continue;
          const ends = other ? [c.ends[1], c.ends[0]] : c.ends, small = (k: CellKind) => k === "small";
          let cost = got.cost + (length(got.laid.path) + reach(from.cell, 1, 0) + reach(to.cell, 1, 0) - straight) * 0.25 + (flip ? 3 : 0) + (turn ? 3 : 0) + (c.print ? 12 : 0);
          // The pictures of today's screens before those of the older one.
          if (!/\|wire_/.test(c.part)) cost += 15;
          for (const [e, at] of [[ends[0], from], [ends[1], to]] as const) if (!!e.wide === small(at.cell)) cost += 20;
          for (const p of points(got.laid.path, 24)) for (const at of [from, to]) if (Math.hypot(p[0] - at.x, p[1] - at.y) < Reach[at.cell].side * 0.8) cost += 200;
          // One that runs over its own cells is none.
          if (cost < 150) all.push({ laid: got.laid, cost });
        }
      }
    }
  }
  const seen = new Set<string>();
  return all
    .sort((a, b) => a.cost - b.cost)
    .filter(({ laid }) => {
      // The same way, read at a few places of it.
      const size = length(laid.path), key = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => alongPath(laid.path, size * t).map((v) => Math.round(v / 14)).join()).join(" ");
      return !seen.has(key) && !!seen.add(key);
    });
}
function alongPath(path: readonly Point[], at: number): Point {
  for (let i = 1; i < path.length; i++) {
    const d = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    if (at <= d) return [path[i - 1][0] + ((path[i][0] - path[i - 1][0]) * at) / (d || 1), path[i - 1][1] + ((path[i][1] - path[i - 1][1]) * at) / (d || 1)];
    at -= d;
  }
  return path[path.length - 1];
}

/** What a circuit costs more for going over other cells and along other circuits. */
export function inTheWay(path: readonly Point[], cells: readonly CellAt[], others: readonly (readonly Point[])[]): number {
  let cost = 0;
  for (const p of points(path, 24)) {
    for (const c of cells) if (Math.hypot(p[0] - c.x, p[1] - c.y) < Reach[c.cell].up + 10) cost += 60;
    for (const o of others) if (awayFrom(o, p) < 26) cost += 12;
  }
  return cost;
}
