// Moving, sizing and turning a layer in the Ad Editor's picture, and what it snaps to. Plain sums, no page: scripts/unit.mjs
// checks them.

import type { AdPlace } from "../src/ads";

export type Spot = [number, number];
/** Which side or corner is held: -1, 0 or 1 each way. */
export interface Hold {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}
/** Lines things snap to, in the shape's pixels. */
export interface Lines {
  x: number[];
  y: number[];
}
export interface Snapped {
  place: AdPlace;
  /** The lines it snapped to, to be shown. */
  on: Lines;
}

const Least = 4;
const angled = (turn: number, [x, y]: Spot): Spot => {
  const a = (turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
};
/** A spot of the shape as the layer sees it: from its middle, along its own sides. */
export const toLocal = (p: AdPlace, [x, y]: Spot): Spot => angled(-p.turn, [x - p.x, y - p.y]);
export const inside = (p: AdPlace, at: Spot, more = 0): boolean => {
  const [x, y] = toLocal(p, at);
  return Math.abs(x) <= p.w / 2 + more && Math.abs(y) <= p.h / 2 + more;
};
export const covers = (p: AdPlace, w: number, h: number): boolean => p.turn % 180 === 0 && p.x - p.w / 2 <= 1 && p.x + p.w / 2 >= w - 1 && p.y - p.h / 2 <= 1 && p.y + p.h / 2 >= h - 1;

/** The upright box around a layer, turned or not. */
export function around(p: AdPlace): { left: number; right: number; top: number; bottom: number } {
  const [ax, ay] = angled(p.turn, [p.w / 2, p.h / 2]), [bx, by] = angled(p.turn, [p.w / 2, -p.h / 2]);
  const x = Math.max(Math.abs(ax), Math.abs(bx)), y = Math.max(Math.abs(ay), Math.abs(by));
  return { left: p.x - x, right: p.x + x, top: p.y - y, bottom: p.y + y };
}

/** The screen's edges and middle, and those of the other layers. */
export function linesFor(w: number, h: number, others: readonly AdPlace[]): Lines {
  const x = [0, w / 2, w], y = [0, h / 2, h];
  for (const o of others) {
    if (covers(o, w, h)) continue;
    const b = around(o);
    x.push(b.left, o.x, b.right);
    y.push(b.top, o.y, b.bottom);
  }
  return { x, y };
}

/** The smallest step that puts one of these on a line, when one is near enough. */
function nearest(at: readonly number[], lines: readonly number[], near: number): { by: number; line: number } | undefined {
  let best: { by: number; line: number } | undefined;
  for (const a of at) for (const line of lines) if (Math.abs(line - a) <= near && (!best || Math.abs(line - a) < Math.abs(best.by))) best = { by: line - a, line };
  return best;
}

export function moved(from: AdPlace, dx: number, dy: number, lines: Lines | undefined, near: number): Snapped {
  const place = { ...from, x: from.x + dx, y: from.y + dy }, on: Lines = { x: [], y: [] };
  if (lines) {
    const b = around(place), x = nearest([b.left, place.x, b.right], lines.x, near), y = nearest([b.top, place.y, b.bottom], lines.y, near);
    if (x) {
      place.x += x.by;
      on.x.push(x.line);
    }
    if (y) {
      place.y += y.by;
      on.y.push(y.line);
    }
  }
  return { place, on };
}

/**
 * Sized by a side or a corner that was held at `start` and is now at `now`; the side across from it stays where it is.
 * `keep` keeps its form.
 */
export function sized(from: AdPlace, hold: Hold, start: Spot, now: Spot, keep: boolean, lines: Lines | undefined, near: number): Snapped {
  const a = toLocal(from, start), b = toLocal(from, now), on: Lines = { x: [], y: [] };
  let w = hold.x ? Math.max(Least, from.w + (b[0] - a[0]) * hold.x) : from.w, h = hold.y ? Math.max(Least, from.h + (b[1] - a[1]) * hold.y) : from.h;
  const straight = lines && from.turn % 360 === 0;
  /** Where the held side would be, and where the one across is. */
  const side = (c: number, was: number, to: number, dir: number): number => c - (was / 2) * dir + to * dir;
  if (keep) {
    let k = hold.x && hold.y ? Math.max(w / from.w, h / from.h) : hold.x ? w / from.w : h / from.h;
    if (straight) {
      const x = hold.x ? nearest([side(from.x, from.w, from.w * k, hold.x)], lines.x, near) : undefined, y = hold.y ? nearest([side(from.y, from.h, from.h * k, hold.y)], lines.y, near) : undefined;
      if (x && (!y || Math.abs(x.by) <= Math.abs(y.by))) {
        k += (x.by * hold.x) / from.w;
        on.x.push(x.line);
      } else if (y) {
        k += (y.by * hold.y) / from.h;
        on.y.push(y.line);
      }
    }
    k = Math.max(k, Least / Math.min(from.w, from.h));
    w = from.w * k;
    h = from.h * k;
  } else if (straight) {
    const x = hold.x ? nearest([side(from.x, from.w, w, hold.x)], lines.x, near) : undefined, y = hold.y ? nearest([side(from.y, from.h, h, hold.y)], lines.y, near) : undefined;
    if (x && w + x.by * hold.x >= Least) {
      w += x.by * hold.x;
      on.x.push(x.line);
    }
    if (y && h + y.by * hold.y >= Least) {
      h += y.by * hold.y;
      on.y.push(y.line);
    }
  }
  const [dx, dy] = angled(from.turn, [((w - from.w) / 2) * hold.x, ((h - from.h) / 2) * hold.y]);
  return { place: { ...from, x: from.x + dx, y: from.y + dy, w, h }, on };
}

/** Turned with the handle above it: near a quarter or half of one it goes there, with `steps` in steps of 15 degrees. */
export function turnedTo(from: AdPlace, start: Spot, now: Spot, steps: boolean): AdPlace {
  const at = ([x, y]: Spot) => (Math.atan2(y - from.y, x - from.x) * 180) / Math.PI;
  let turn = from.turn + at(now) - at(start);
  if (steps) turn = Math.round(turn / 15) * 15;
  else if (Math.abs(turn - Math.round(turn / 45) * 45) < 2) turn = Math.round(turn / 45) * 45;
  turn = ((turn % 360) + 360) % 360;
  return { ...from, turn: Math.round((turn > 180 ? turn - 360 : turn) * 10) / 10 };
}

/** The same layer with a new size, held at its top and at one side or its middle, for a text that got other letters. */
export function regrown(from: AdPlace, w: number, h: number, align: "Left" | "Center" | "Right"): AdPlace {
  const [dx, dy] = angled(from.turn, [align === "Left" ? (w - from.w) / 2 : align === "Right" ? (from.w - w) / 2 : 0, (h - from.h) / 2]);
  return { ...from, x: from.x + dx, y: from.y + dy, w, h };
}
/** Whole pixels where nobody can see the difference, so the numbers beside the picture stay readable. */
export const tidy = (p: AdPlace): AdPlace => ({ x: round(p.x), y: round(p.y), w: Math.max(1, round(p.w)), h: Math.max(1, round(p.h)), turn: p.turn });
const round = (n: number) => Math.round(n * 10) / 10;
