// Hold Together (REDcode's docs/design/pair-mode.md, PM3): hands kept on places of the other person's body while both
// move, either way and both at once. No Node imports: the animation view runs the same code on the pose it shows, one
// moment at a time, and Make for Game runs it over both clips.
//
// A hold belongs to the pair, not to a clip: what it asks of an arm depends on both people's motion and on where they
// stand. All places are in the bones' own axes as anim-core has them (the view's, y up).

import { add, copyFrames, cross, dot, ease, len, lerp, norm, qbetween, qconj, qmul, qnorm, qrot, scale, skeletonOf, slerp, solveTwoBone, sub, worldAt, type Frames, type Skeleton, type V } from "./pose";
import type { PairPlace } from "./pairData";

export type HoldHand = "RightHand" | "LeftHand";

/** A marked place on a body: where the skin is, and which way it faces, in a bone's own axes. */
export interface HoldPoint {
  /** What the modder reads: "left shoulder, top". */
  name: string;
  bone: string;
  at: V;
  /** Out of the body, one long. */
  out: V;
}

export interface PairHold {
  id: string;
  /** Whose hand: 0 is the pair's leader. */
  by: 0 | 1;
  hand: HoldHand;
  /** On the other person. */
  point: HoldPoint;
  /** Seconds in which the palm is on the point; the blends are outside them. */
  from: number;
  to: number;
  /** Seconds to get there and to come away. */
  blend: number;
  /** The palm lies flat on the body; off, the hand keeps the turn its clip gives it. */
  flat: boolean;
  /** Degrees the hand is turned on the spot, about the way the body faces there. */
  twist?: number;
}

/** The palm in the hand bone's axes, measured on the base man's body (the woman's is within 5 mm). */
export const Palms: Record<HoldHand, { at: V; out: V; fingers: V }> = {
  RightHand: { at: [-0.067, 0.011, 0], out: [0, 1, 0], fingers: [-1, 0, 0] },
  LeftHand: { at: [0.067, -0.011, 0], out: [0, -1, 0], fingers: [1, 0, 0] },
};
/**
 * Where a body's palm is: further out and deeper on a bigger hand, told by how far the middle finger's knuckle is from the
 * wrist (6.2 cm on the average man and woman, 7.9 on the big man, whose palm's skin is 1.1 cm further out; measured on
 * their bodies, 2026-12-18).
 */
export function palmAt(hand: HoldHand, knuckle: V | undefined): V {
  const k = knuckle ? len(knuckle) / 0.062 : 1;
  const [x, y, z] = Palms[hand].at;
  return Math.abs(k - 1) < 0.03 ? Palms[hand].at : [x * k, y * Math.max(0.6, 1 + (k - 1) * 3.6), z];
}
const knuckleOf = (b: HoldBody, hand: HoldHand) => b.f.pos.get(`${hand}Middle1`)?.[0];
const ArmOf: Record<HoldHand, [string, string, string]> = {
  RightHand: ["RightArm", "RightForeArm", "RightHand"],
  LeftHand: ["LeftArm", "LeftForeArm", "LeftHand"],
};

/**
 * A hand lying flat where the body faces `out`: the palm on it, and the fingers running on from the arm that reaches
 * there (`reach`, from the shoulder), a little upwards. An arm that comes straight at the body has its fingers up.
 */
export function flatTurn(hand: HoldHand, out: V, reach: V): V {
  const palm = Palms[hand];
  const onSkin = (v: V) => sub(v, scale(out, dot(v, out)));
  const way = norm(add(onSkin(norm(reach)), scale(onSkin([0, 1, 0]), 0.3)));
  const laid = qbetween(palm.out, scale(out, -1));
  const now = qrot(laid, palm.fingers);
  const a = Math.atan2(dot(cross(now, way), out), dot(now, way)) / 2;
  return qmul([out[0] * Math.sin(a), out[1] * Math.sin(a), out[2] * Math.sin(a), Math.cos(a)], laid);
}

/** How strongly a hold has its hand at a moment: 0 outside it, 1 while it holds. */
export function holdWeight(h: PairHold, t: number): number {
  if (t >= h.from && t <= h.to) return 1;
  const b = Math.max(h.blend, 1e-6);
  const x = t < h.from ? 1 - (h.from - t) / b : 1 - (t - h.to) / b;
  return x <= 0 ? 0 : ease("smooth", x);
}

/** One person at one moment: frames with a single frame in them, changed in place. */
export interface HoldBody {
  f: Frames;
  sk: Skeleton;
}

/** The second person's root in the leader's space, in the view's axes. */
const rootOf = (p: PairPlace): { r: V; p: V } => {
  const a = (p.turn * Math.PI) / 360;
  return { r: [0, Math.sin(a), 0, Math.cos(a)], p: [p.right, p.up, -p.forward] };
};
/** A place and a turn of one person's space in the other's. */
const across = (place: PairPlace, from: 0 | 1, v: V, r: V): { p: V; r: V } => {
  const root = rootOf(place);
  return from === 1
    ? { p: add(root.p, qrot(root.r, v)), r: qmul(root.r, r) }
    : { p: qrot(qconj(root.r), sub(v, root.p)), r: qmul(qconj(root.r), r) };
};

/**
 * Puts every held hand on its point at one moment. The arms are worked out together in rounds: bending an arm does not
 * move the shoulder it hangs from, so holds on a body settle at once, and two arms that hold each other settle in about
 * sixteen. It ends when no palm moves a fifth of a millimetre any more.
 * Answers, for each hold, how far the palm stays from its point (metres; 0 for one that is not holding).
 */
export function solveHolds(bodies: [HoldBody, HoldBody], place: PairPlace, holds: PairHold[], t: number, rounds = 48): number[] {
  const now = holds.map((h) => ({ h, w: holdWeight(h, t) })).filter((x) => x.w > 0 && bodies[x.h.by].f.rot.has(x.h.hand) && bodies[1 - x.h.by].f.rot.has(x.h.point.bone));
  const miss = new Map<string, number>();
  if (!now.length) return holds.map(() => 0);
  // Each arm as its clip has it, which every round starts from.
  const own = now.map(({ h }) => {
    const { f, sk } = bodies[h.by];
    const w = worldAt(f, sk, 0);
    return { bones: ArmOf[h.hand].map((b) => [b, f.rot.get(b)![0]] as const), p: w.p.get(h.hand)!, r: w.r.get(h.hand)!, shoulder: w.p.get(ArmOf[h.hand][0])! };
  });
  const touching = now.some(({ h }) => now.some((o) => o.h.by !== h.by && ArmOf[o.h.hand].some((b) => h.point.bone === b || h.point.bone.startsWith(o.h.hand))));
  /** How far each palm is from its point as the arms stand now. */
  const gaps = () => {
    const w = bodies.map((b) => worldAt(b.f, b.sk, 0));
    return now.map(({ h }) => {
      const br = w[1 - h.by].r.get(h.point.bone)!;
      const skin = across(place, (1 - h.by) as 0 | 1, add(w[1 - h.by].p.get(h.point.bone)!, qrot(br, h.point.at)), br).p;
      return len(sub(add(w[h.by].p.get(h.hand)!, qrot(w[h.by].r.get(h.hand)!, palmAt(h.hand, knuckleOf(bodies[h.by], h.hand)))), skin));
    });
  };
  let before: V[] = [];
  for (let round = 0; round < (touching ? rounds : 1); round++) {
    if (round) {
      const hands = now.map(({ h }) => worldAt(bodies[h.by].f, bodies[h.by].sk, 0).p.get(h.hand)!);
      if (before.length && hands.every((p, k) => len(sub(p, before[k])) < 0.0002)) break;
      before = hands;
    }
    now.forEach(({ h, w }, k) => {
      const me = bodies[h.by];
      const other = bodies[1 - h.by];
      const there = worldAt(other.f, other.sk, 0);
      const br = there.r.get(h.point.bone)!;
      const skin = across(place, (1 - h.by) as 0 | 1, add(there.p.get(h.point.bone)!, qrot(br, h.point.at)), br);
      const out = qrot(skin.r, h.point.out);
      const palm = palmAt(h.hand, knuckleOf(me, h.hand));
      const last = own[k].bones.map(([b]) => me.f.rot.get(b)![0]);
      for (const [b, q] of own[k].bones) me.f.rot.get(b)![0] = [...q];
      // The hand as its clip turns it, or laid flat; then turned on the spot.
      let turn = own[k].r;
      if (h.flat) turn = flatTurn(h.hand, out, sub(skin.p, own[k].shoulder));
      if (h.twist) {
        const a = (h.twist * Math.PI) / 360;
        turn = qmul([out[0] * Math.sin(a), out[1] * Math.sin(a), out[2] * Math.sin(a), Math.cos(a)], turn);
      }
      turn = qnorm(slerp(own[k].r, turn, w));
      const wrist = sub(skin.p, qrot(turn, palm));
      solveTwoBone(me.f, me.sk, ArmOf[h.hand], 0, lerp(own[k].p, wrist, w), turn);
      // Two arms that hold each other can chase one another: when they have not settled after a while, each goes half the way.
      if (round > 16) own[k].bones.forEach(([b], j) => (me.f.rot.get(b)![0] = qnorm(slerp(last[j], me.f.rot.get(b)![0], 0.5))));
    });
  }
  gaps().forEach((g, k) => now[k].w >= 1 && miss.set(now[k].h.id, g));
  return holds.map((h) => miss.get(h.id) ?? 0);
}

/** One frame of a clip on its own, to be changed and put back. */
const frameOf = (f: Frames, i: number): Frames => {
  const at = Math.min(i, f.count - 1);
  return { ...f, count: 1, rot: new Map([...f.rot].map(([k, v]) => [k, [[...v[at]]]])), pos: new Map([...f.pos].map(([k, v]) => [k, [v[at]]])) };
};

export interface HoldReport {
  /** For each hold: the furthest the palm stayed from its point, and when. Under a millimetre is on it. */
  holds: { id: string; miss: number; at: number }[];
}

/** Both clips with the pair's holds worked into the arms, as new frames. The place is the second person's from the leader. */
export function bakeHolds(clips: [Frames, Frames], place: PairPlace, holds: PairHold[]): { clips: [Frames, Frames]; report: HoldReport } {
  const out: [Frames, Frames] = [copyFrames(clips[0]), copyFrames(clips[1])];
  const sk: [Skeleton, Skeleton] = [skeletonOf(clips[0].json.nodes), skeletonOf(clips[1].json.nodes)];
  const report: HoldReport = { holds: holds.map((h) => ({ id: h.id, miss: 0, at: h.from })) };
  const fps = clips[0].fps;
  const count = Math.max(clips[0].count, clips[1].count);
  const arms = [...ArmOf.RightHand, ...ArmOf.LeftHand];
  for (let i = 0; i < count; i++) {
    const t = i / fps;
    if (!holds.some((h) => holdWeight(h, t) > 0)) continue;
    const bodies: [HoldBody, HoldBody] = [
      { f: frameOf(clips[0], i), sk: sk[0] },
      { f: frameOf(clips[1], i), sk: sk[1] },
    ];
    solveHolds(bodies, place, holds, t).forEach((m, k) => {
      if (m > report.holds[k].miss) Object.assign(report.holds[k], { miss: m, at: t });
    });
    for (const who of [0, 1] as const) {
      if (i >= clips[who].count) continue;
      for (const b of arms) if (out[who].rot.has(b)) out[who].rot.get(b)![i] = bodies[who].f.rot.get(b)![0];
    }
  }
  for (const who of [0, 1] as const) {
    const held = new Set(holds.filter((h) => h.by === who).flatMap((h) => ArmOf[h.hand].map((b) => `${b}/rotation`)));
    out[who].keyed = [...new Set([...out[who].keyed, ...held])];
  }
  return { clips: out, report };
}

/**
 * End as It Began: the last `seconds` of a clip brought back to its first pose, every bone and V's camera with them. A
 * paired animation has no blend at its end, so a clip that stops elsewhere makes V's view jump (the flash, 2026-12-18).
 */
export function endAsBegan(clip: Frames, seconds: number): Frames {
  const f = copyFrames(clip);
  const n = Math.min(Math.max(1, Math.round(seconds * f.fps)), f.count - 1);
  for (let i = f.count - 1 - n; i < f.count; i++) {
    const w = ease("smooth", (i - (f.count - 1 - n)) / n);
    for (const v of f.rot.values()) v[i] = w >= 1 ? [...v[0]] : slerp(v[i], v[0], w);
    for (const v of f.pos.values()) v[i] = lerp(v[i], v[0], w);
  }
  return f;
}

/** Whether a hold can be kept as it is; a text says why not. */
export function holdProblem(x: unknown): string | undefined {
  const h = x as Partial<PairHold> | null;
  if (!h || !h.id || (h.by !== 0 && h.by !== 1) || !h.hand || !ArmOf[h.hand]) return "it names no hand";
  const p = h.point;
  const three = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === "number" && Number.isFinite(n));
  if (!p?.bone || !three(p.at) || !three(p.out) || Math.abs(len(p.out) - 1) > 0.01) return "its place on the body is not complete";
  if (typeof h.from !== "number" || typeof h.to !== "number" || !(h.to >= h.from) || h.from < 0) return "its times are not in order";
  return undefined;
}
