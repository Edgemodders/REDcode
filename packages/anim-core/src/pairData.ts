// A pair (REDcode's docs/design/pair-mode.md, PM1): two people's made clips played together, the second placed from the
// first. The record and its placing, with no Node imports, so the animation view uses them too.
//
// The place is in the game's axes from the leader's root at the clips' start: right (X), forward (Y) and up (Z) in
// metres, and the turn about up in degrees, counterclockwise seen from above: 180 faces the leader. A workspot's sync
// offset is the same thing. The view's axes are glTF's (y up, the front along -z), so the game's (x, y, z) is the
// view's (x, z, -y) and the turn keeps its sign.

import { holdProblem, type PairHold } from "./pairHold";
import type { ActionCamera } from "./timeline";

export interface PairPlace {
  right: number;
  forward: number;
  up: number;
  /** Degrees about up, 180 facing the leader. */
  turn: number;
}

/** One person: a made clip of the project. The id finds it after a rename; the name and set are for a reader's eye. */
export interface PairPerson {
  clip: string;
  clipId: string;
  set: string;
  rig: string;
}

/** A moment of a pair with a name (a hit, a grab), which the mod's script is told when the move reaches it. */
export interface PairMark {
  id: string;
  /** Lowercase letters, digits and _: what the script gets. */
  name: string;
  /** Seconds from the start. */
  at: number;
}

export interface PairRecord {
  kind: "pair";
  version: 1;
  /** Made once, kept for good. */
  id: string;
  name: string;
  /** The leader first (V's hands lead in a finisher), then the person placed from them. */
  people: [PairPerson, PairPerson];
  place: PairPlace;
  /** Hands kept on the other person (pairHold.ts), worked into the clips by Make for Game. */
  holds?: PairHold[];
  /** End as It Began: both clips brought back to their first pose over their last seconds (0.4 when on). */
  endAsBegan?: number;
  marks?: PairMark[];
  /** The same move with the other person on another body (PM4): the id of the pair it was made from, whose name a script plays. */
  of?: string;
  madeBy?: string;
  made?: string;
  /** Made for the game (pairGame.ts): when, and with which place, so a change since shows. No time: changed, as carried over. */
  game?: { made: string; /** PairScript of the REDcode that made it. */ script?: number; place: PairPlace; holds?: PairHold[]; endAsBegan?: number; marks?: PairMark[]; /** V's Action Camera as it was then. */ camera?: ActionCamera };
}

/** An arm's length in front, face to face. */
export const PairPlaceStart: PairPlace = { right: 0, forward: 1, up: 0, turn: 180 };

const D2R = Math.PI / 180;
const round = (n: number, by: number) => Math.round(n * by) / by || 0;
/** A turn as -180 (left out) to 180. */
export const turnOf = (deg: number): number => {
  const t = ((deg % 360) + 360) % 360;
  return round(t > 180 ? t - 360 : t, 100);
};
export const tidyPlace = (p: PairPlace): PairPlace => ({ right: round(p.right, 1000), forward: round(p.forward, 1000), up: round(p.up, 1000), turn: turnOf(p.turn) });

/** The place as a column-major 4x4 in the view's axes (three.js's Matrix4.fromArray): the second person in the leader's space. */
export function placeMatrix(p: PairPlace): number[] {
  const c = Math.cos(p.turn * D2R);
  const s = Math.sin(p.turn * D2R);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, p.right, p.up, -p.forward, 1];
}

/** The place a matrix of the view holds: its position and its turn about up (a tilt, which a place cannot hold, is left out). */
export function placeOf(m: ArrayLike<number>): PairPlace {
  return tidyPlace({ right: m[12], forward: -m[14], up: m[13], turn: Math.atan2(-m[2], m[0]) / D2R });
}

/** The leader's place from the second person: what the view needs when that person's clip is the one open. */
export function inversePlace(p: PairPlace): PairPlace {
  const a = -p.turn * D2R;
  // The offset turned back and reversed, in the game's axes (a turn about Z).
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { right: -(c * p.right - s * p.forward), forward: -(s * p.right + c * p.forward), up: -p.up, turn: -p.turn };
}

/** The same pair with the other person leading: the two change places and the place is turned round. */
export function swapLead(pair: PairRecord): PairRecord {
  return { ...pair, people: [pair.people[1], pair.people[0]], place: tidyPlace(inversePlace(pair.place)), ...(pair.holds ? { holds: pair.holds.map((h) => ({ ...h, by: (1 - h.by) as 0 | 1 })) } : {}) };
}

/** Whether this is a pair record this version reads; a text says why not. */
export function pairProblem(x: unknown): string | undefined {
  const p = x as Partial<PairRecord> | null;
  if (!p || p.kind !== "pair") return "not a pair record";
  if (p.version !== 1) return `made by a newer version (${String(p.version)})`;
  if (!p.id || !p.name || !Array.isArray(p.people) || p.people.length !== 2 || p.people.some((q) => !q?.clipId || !q.clip)) return "its two people are not both named";
  const n = p.place;
  if (!n || [n.right, n.forward, n.up, n.turn].some((v) => typeof v !== "number" || !Number.isFinite(v))) return "its place is not four numbers";
  if (p.marks !== undefined && (!Array.isArray(p.marks) || p.marks.some((m) => !m?.id || !/^[a-z0-9_]+$/.test(m.name ?? "") || !(m.at >= 0)))) return "a mark in it cannot be read";
  if (p.holds !== undefined) {
    if (!Array.isArray(p.holds)) return "its holds are not a list";
    for (const h of p.holds) {
      const why = holdProblem(h);
      if (why) return `a hold in it cannot be read: ${why}`;
    }
  }
  return undefined;
}
