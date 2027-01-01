// One of the game's ads as an ad of one's own (docs/design/ad-editor.md, AD3b): its drawing taken apart into layers, front
// first, its movements measured and written as clips, and its other shapes laid beside the first one. The game's ads nest
// widgets that move inside others that move; here every layer stands by itself, so a layer's way over the screen is read
// off the drawing at many moments and the clips are fitted to it. No imports of Node: the page does it, and
// src/adCuts.ts makes the pictures.

import { cleanAd, freeId } from "./adClean";
import { AdFonts, AdShapes, eased, shapeSize, timingOf, type Ad, type AdClip, type AdEase, type AdLayer, type AdLook, type AdMove, type AdMoveKind, type AdPlace, type AdShapeId, type AdTiming } from "./ads";
import type { AdCut, AdFile } from "./adTypes";
import { FontLine, InkHandles, inkDrawables, times, type InkColor, type InkDrawable, type InkEffectOn, type Matrix } from "./inkLayout";
import { childrenOf, inkDown, InkPlay, wipeTurned } from "./inkPlay";
import { partKey } from "./inkTypes";
import type { Rgb } from "./inkWrite";

type Json = Record<string, unknown>;
type TextSize = (text: { value: string; family: string; weight: string; size: number }) => { w: number; h: number };
export interface AdCopy {
  ad: Ad;
  /** The pictures it needs, by the names its layers have for them. */
  cuts: AdCut[];
  /** What of the game's ad is not in the copy, in words. */
  left: string[];
}

/** An ad's widgets have no handles once they are read: their place in the tree tells them apart. */
class Named extends InkHandles {
  readonly path = new Map<Json, number[]>();
  constructor(root: Json) {
    super(undefined);
    const walk = (w: Json, at: number[]) => {
      this.path.set(w, at);
      childrenOf(w).forEach((c, i) => walk(c, [...at, i]));
    };
    walk(root, []);
  }
  override id(w: Json): string {
    return this.path.get(w)?.join(".") ?? "";
  }
}

/** How a piece looks at one moment. */
interface Look {
  x: number;
  y: number;
  w: number;
  h: number;
  turn: number;
  slant: number;
  seen: number;
  color: Rgb;
  wipe: number;
  glitch: number;
  light: number;
  blur: number;
}
interface Piece {
  /** Its place in the tree, which also says who moves it. */
  id: string;
  name: string;
  drawn: InkDrawable;
  /** The moments it was looked at, and how it was. */
  times: number[];
  looks: Look[];
  /** The one it holds longest. */
  rest: Look;
  wipeAngle?: number;
  lightAngle?: number;
  /** What it is cut by: a mask, or a side of a line. */
  masks: { drawn?: InkDrawable; to: Matrix }[];
}

const Fine = 1 / 30;
const Blink = 0.025;
/** Just before a moment: a step can begin with a jump. */
const Before = 5e-4;
/** How far apart two values may be and still count as the same. */
const Same: Record<AdMoveKind, number> = { slide: 0.0015, grow: 0.004, turn: 0.2, slant: 0.005, fade: 0.012, color: 0.012, wipe: 0.006, glitch: 0.02, light: 0.01, blur: 0.004 };
const Eases: readonly AdEase[] = ["linear", "smooth", "in", "out", "in4", "out4", "smooth4", "overshoot"];

const inverse = (m: Matrix): Matrix => {
  const d = m[0] * m[3] - m[1] * m[2] || 1e-9;
  return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d];
};
/** From 0 to 1 over a piece's box to the screen. */
const boxed = (d: Pick<InkDrawable, "m" | "w" | "h">): Matrix => times(d.m, [d.w, 0, 0, d.h, 0, 0]);
const round = (n: number, by = 1000) => Math.round(n * by) / by;

/** Its middle, size, turn and slant, from its matrix. `last` settles what a flat or a flipped one leaves open. */
function poseOf(d: InkDrawable, last: Look | undefined): Pick<Look, "x" | "y" | "w" | "h" | "turn" | "slant"> {
  const [a, b, c, e] = d.m, x = a * (d.w / 2) + c * (d.h / 2) + d.m[4], y = b * (d.w / 2) + e * (d.h / 2) + d.m[5];
  const across = Math.hypot(a, b), down = Math.hypot(c, e), det = a * e - b * c;
  if (across < 1e-4 || Math.abs(det) < 1e-7) {
    // Shrunk to a line or a point: its turn is what it was.
    const turn = across >= 1e-4 ? (Math.atan2(b, a) * 180) / Math.PI : down >= 1e-4 ? (Math.atan2(-c, e) * 180) / Math.PI : (last?.turn ?? NaN);
    return { x, y, w: across * d.w, h: down * d.h, turn: near(turn, last?.turn), slant: last?.slant ?? 0 };
  }
  let turn = (Math.atan2(b, a) * 180) / Math.PI, sx = across, sy = det / across;
  const slant = (a * c + b * e) / across / sy;
  // Upside down is also turned half around and mirrored: whichever it was before.
  if (last && Math.abs(near(turn, last.turn) - last.turn) > 90) [turn, sx, sy] = [turn + 180, -sx, -sy];
  return { x, y, w: sx * d.w, h: sy * d.h, turn: near(turn, last?.turn), slant };
}
/** The same turn, as few times around as can be from the one before. */
const near = (turn: number, last: number | undefined): number => (last === undefined || Number.isNaN(last) ? turn : turn + Math.round((last - turn) / 360) * 360);

const plain = (v: unknown): string => String((v as { $value?: string } | undefined)?.$value ?? v ?? "");
const numberOf = (e: InkEffectOn, k: string): number => Number(e[k]) || 0;
const starts = (path: readonly number[], of: readonly number[]): boolean => path.every((n, i) => of[i] === n);

/** Reads one shape of the ad: every piece in it, back first, and how each looks from beginning to end. */
function readShape(file: AdFile, item: string, [w, h]: readonly [number, number], textSize: TextSize, left: Set<string>): { pieces: Piece[]; cuts: ReadonlySet<number>; length: number } {
  const own = file.items[item];
  if (!own) throw new Error(`The file has no ${item}.`);
  const root = structuredClone(own.root), sequence = file.sequences.find((s) => s.name === own.plays), play = new InkPlay(root, sequence);
  const handles = new Named(root), keep = new Set([...handles.path.values()].map((p) => p.join("."))), length = play.length;
  // Some are drawn at another size than their screen's: the game stretches them to it.
  const size = root.size as { X: number; Y: number }, onto: Matrix = [w / size.X, 0, 0, h / size.Y, 0, 0];
  const at = (t: number) => {
    play.at(t);
    return inkDrawables(handles, root, { full: true, keep, partSize: (atlas, part) => file.parts[partKey(atlas, part)], textSize }, onto);
  };
  const marks = new Set<number>([0]);
  for (const x of sequence?.targets ?? []) for (const s of [...x.steps.flatMap((n) => [n.start, n.start + n.duration]), ...(x.toggles ?? [])]) if (s >= 0 && s <= length) marks.add(round(s, 1e5));
  // Steps that begin within a blink of each other count as one moment: what lies between is a jump.
  const cuts = new Set<number>(), moments = new Set<number>(), blinks: [number, number][] = [], end = Math.max(0, length - Before);
  for (const m of [...marks].sort((a, b) => a - b)) {
    const last = blinks.at(-1);
    if (last && m - last[0] < Blink) last[1] = m;
    else blinks.push([m, m]);
  }
  for (const [a, b] of blinks) {
    if (a > Before) moments.add(a - Before);
    if (b >= end) continue;
    moments.add(b);
    if (b > 0) cuts.add(b);
  }
  moments.add(end);
  const step = Math.max(Fine, length / 900);
  for (let t = 0, i = 0; t < length; t += step) {
    while (i < blinks.length && blinks[i]![1] < t) i++;
    if (!blinks[i] || t < blinks[i]![0] - Before) moments.add(t);
  }
  const pieces = new Map<string, Piece>();
  const moving = (id: string): boolean => {
    const path = id ? id.split(".").map(Number) : [];
    // A mask or an effect beside or around it changes it too.
    return (sequence?.targets ?? []).some((x) => (x.steps.some((s) => s.what !== "Video") || x.toggles?.length) && (starts(x.path, path) || starts(x.path.slice(0, -1), path)));
  };
  const still = new Set<string>();
  const list = [...moments].sort((a, b) => a - b);
  for (const t of list) {
    const around: InkDrawable[] = [];
    for (const d of at(t)) {
      if (d.kind === "group") around.push(d);
      else if (d.kind === "end") around.pop();
      else if (!still.has(d.id)) take(d, around, t);
    }
  }
  function take(d: InkDrawable, around: readonly InkDrawable[], t: number): void {
    let p = pieces.get(d.id);
    const last = p?.looks.at(-1), pose = poseOf(d, last), color: Rgb = [d.tint[0], d.tint[1], d.tint[2]];
    const l: Look = { ...pose, seen: d.hidden ? 0 : Math.max(0, Math.min(1, d.opacity * d.around)) * (d.kind === "gradient" ? 1 : d.tint[3]), color, wipe: 1, glitch: 0, light: 0, blur: 0 };
    if (!p) {
      p = { id: d.id, name: d.name, drawn: d, times: [], looks: [], rest: l, masks: [] };
      pieces.set(d.id, p);
      if (!moving(d.id)) still.add(d.id);
      if (d.kind === "video") left.add("the film");
    }
    const alone = (g: InkDrawable) => g.id === d.id;
    for (const g of around) for (const e of g.effects ?? []) effect(p, l, d, g, alone(g), e);
    // The masks as they lie at this moment; the ones at the piece's rest are the ones that count.
    masksAt.set(l, around.flatMap((g) => (g.mask ? [{ drawn: g.mask, to: round6(times(inverse(boxed(g.mask)), boxed(d))) }] : [])));
    p.times.push(t);
    p.looks.push(l);
  }
  function effect(p: Piece, l: Look, d: InkDrawable, g: InkDrawable, alone: boolean, e: InkEffectOn): void {
    switch (e.$type) {
      case "inkLinearWipeEffect": {
        const angle = numberOf(e, "angle"), line = numberOf(e, "transition"), on = alone ? undefined : times(inverse(boxed(g)), boxed(d));
        const w: Wipe = { of: `${g.id} ${angle}`, angle, mask: sideOf(angle, line, g, on) };
        // The line goes over the group's box: where that is in the piece's own.
        const across = Math.abs(Math.sin((angle * Math.PI) / 180)) > 0.99, down = Math.abs(Math.cos((angle * Math.PI) / 180)) > 0.99;
        if (!on || ((across || down) && Math.abs(on[1]) <= 0.01 && Math.abs(on[2]) <= 0.01 && on[0] > 0 && on[3] > 0)) {
          const v = Math.max(0, Math.min(1, !on ? line : across ? (line - on[4]) / on[0] : (line - on[5]) / on[3]));
          w.shown = wipeTurned(angle) ? v : 1 - v;
        }
        wipesAt.set(l, [...(wipesAt.get(l) ?? []), w]);
        return;
      }
      case "inkGlitchEffect":
        l.glitch = Math.max(l.glitch, numberOf(e, "intensity"));
        return;
      case "inkBoxBlurEffect":
        l.blur = Math.max(l.blur, plain(e.blurDimension) === "Vertical" ? 0 : numberOf(e, "intensity"));
        return;
      case "inkLightSweepEffect":
        if (!alone) return void left.add("a light that passes over several parts at once");
        if (p.lightAngle === undefined) p.lightAngle = numberOf(e, "angle");
        l.light = numberOf(e, "intensity") > 0.01 ? numberOf(e, "positionX") : 0;
        return;
      default:
        left.add(e.$type === "inkInnerGlowEffect" ? "a glow" : "a change of colors over a part");
    }
  }
  for (const p of pieces.values()) settle(p, length, left);
  return { pieces: [...pieces.values()], cuts, length };
}
const masksAt = new WeakMap<Look, { drawn: InkDrawable; to: Matrix }[]>();

/** A wipe over a piece at one moment. */
interface Wipe {
  /** Which one it is. */
  of: string;
  angle: number;
  /** How much of the piece it shows; nothing when its line does not go along the piece's own box. */
  shown?: number;
  /** The side it shows, as a mask's box over the piece. */
  mask: Matrix;
}
const wipesAt = new WeakMap<Look, Wipe[]>();
/** The side of a wipe's line that shows, as a box twice as deep as `g`, from a piece's box that lies `on` it. */
function sideOf(angle: number, line: number, g: Pick<InkDrawable, "w" | "h">, on?: Matrix): Matrix {
  const turned = wipeTurned(angle), to = inkDown(angle), [x, y] = [to[0] * g.w, to[1] * g.h], k = (1 / (Math.abs(x) + Math.abs(y) || 1)) / 2;
  // Along the line's way, 0 to 1 over the box, as the wipe itself goes; a turned one shows what lies behind it.
  const m: Matrix = [x * k, 0, y * k, 0, 0.25 - (x + y) * (k / 2) - line / 2, 0.5];
  if (turned) m[4] += line - 0.5;
  return on ? times(m, on) : m;
}
const hides = (m: Matrix): boolean => m[4] + Math.min(0, m[0]) + Math.min(0, m[2]) < -0.002;
/** A wipe that stands still is cut into the picture when there are others; one that moves becomes the piece's own. */
function wipes(p: Piece, left: Set<string>): void {
  const all = new Map<string, { first: Wipe; still: boolean; cuts: boolean; along: boolean }>();
  for (const l of p.looks)
    for (const w of (l.seen > 0.01 && wipesAt.get(l)) || []) {
      const a = all.get(w.of);
      if (!a) all.set(w.of, { first: w, still: true, cuts: hides(w.mask), along: w.shown !== undefined });
      else {
        a.still &&= w.mask.every((n, i) => Math.abs(n - a.first.mask[i]!) < 0.004);
        a.cuts ||= hides(w.mask);
        a.along &&= w.shown !== undefined;
      }
    }
  const on = [...all.values()].filter((w) => w.cuts), baked = on.length > 1 || on.some((w) => !w.along) ? on.filter((w) => w.still && p.drawn.kind !== "text") : [];
  p.masks.push(...baked.map((w) => ({ to: w.first.mask.map((n) => round(n)) as Matrix })));
  const own = new Set<string>();
  for (const w of on) {
    if (baked.includes(w)) continue;
    if (!w.along) left.add("a wipe over several slanted parts");
    else if (p.wipeAngle !== undefined && p.wipeAngle !== w.first.angle) left.add("a second wipe that moves over the same part");
    else {
      p.wipeAngle = w.first.angle;
      own.add(w.first.of);
    }
  }
  for (const l of p.looks) for (const w of wipesAt.get(l) ?? []) if (own.has(w.of) && w.shown !== undefined) l.wipe = Math.min(l.wipe, w.shown);
}
const round6 = (m: Matrix): Matrix => m.map((n) => round(n, 100)) as Matrix;

const poseKey = (l: Look): string => [l.x, l.y, l.w, l.h].map((n) => Math.round(n)).join() + "," + Math.round(l.turn * 2) + "," + round(l.slant, 50);
/** Finds how a piece looks for the longest time while it can be seen: that is its place, and its clips lead there and away. */
function settle(p: Piece, length: number, left: Set<string>): void {
  let turn = p.looks.find((l) => !Number.isNaN(l.turn))?.turn ?? 0;
  for (const l of p.looks) {
    if (Number.isNaN(l.turn)) l.turn = turn;
    turn = l.turn;
  }
  const held = new Map<string, { look: Look; for: number }>();
  p.looks.forEach((l, i) => {
    const key = poseKey(l), long = ((p.times[i + 1] ?? length) - p.times[i]!) * l.seen * (Math.abs(l.w * l.h) > 1 ? 1 : 0.001), h = held.get(key);
    if (h) h.for += long;
    else held.set(key, { look: l, for: long });
  });
  p.rest = [...held.values()].reduce((a, b) => (b.for > a.for + 1e-9 ? b : a)).look;
  const masks = masksAt.get(p.rest) ?? [];
  p.masks = masks.filter((m, i) => {
    // One that never cuts it need not come along.
    const whole = !m.drawn.part && !m.drawn.invert;
    const cuts = p.looks.some((l) => {
      const now = masksAt.get(l)?.[i];
      return l.seen > 0.01 && now && (!whole || !inside(now.to));
    });
    if (cuts && p.looks.some((l) => l.seen > 0.01 && masksAt.get(l)?.[i]?.to.some((n, k) => Math.abs(n - m.to[k]!) > 0.03))) left.add("a mask that moves over a part: the copy is cut as it is at rest");
    return cuts;
  });
  wipes(p, left);
}
const inside = (m: Matrix): boolean => [[0, 0], [1, 0], [0, 1], [1, 1]].every(([u, v]) => [m[0] * u! + m[2] * v! + m[4], m[1] * u! + m[3] * v! + m[5]].every((n) => n > -0.02 && n < 1.02));

// --- Clips ----------------------------------------------------------------------------------------------------------

interface Stretch {
  a: number;
  b: number;
  from: number[];
  to: number[];
  /** Nothing moves without one. */
  ease?: AdEase;
}
const far = (a: readonly number[], b: readonly number[]): number => Math.max(...a.map((n, i) => Math.abs(n - b[i]!)));
const between = (a: readonly number[], b: readonly number[], u: number): number[] => a.map((n, i) => n + (b[i]! - n) * u);

/** The fewest stretches that go through what was measured. */
function fit(ts: readonly number[], vs: readonly number[][], marks: ReadonlySet<number>, length: number, same: number): Stretch[] {
  // Where a value can turn: a jump, or the end of a straight or curved run.
  const cuts = [0];
  for (let i = 1; i < ts.length; i++) if (marks.has(ts[i]!)) cuts.push(i);
  /** Whether a value only goes on over the moment before `i`, and does not jump. */
  const goesOn = (i: number): boolean => {
    const gap = ts[i]! - ts[i - 1]!, d = far(vs[i]!, vs[i - 1]!), rate = (a: number, b: number) => (vs[a] && vs[b] && ts[b]! > ts[a]! ? far(vs[a]!, vs[b]!) / (ts[b]! - ts[a]!) : 0);
    return d <= same * 1.5 || d <= 2 * gap * Math.max(rate(i - 2, i - 1), rate(i, i + 1));
  };
  const end = ts.length - 1;
  if (cuts.at(-1) !== end) cuts.push(end + 1);
  const out: Stretch[] = [];
  const time = (i: number) => (i > end ? length : ts[i]!);
  /** From the sample at `i` up to the last one before `j`. */
  const run = (i: number, j: number): Stretch & { off: number } => {
    const z = Math.max(i, j - 1), from = vs[i]!, to = vs[z]!, a = time(i), b = time(j), span = far(from, to);
    const step = Math.max(1, Math.floor((z - i) / 24));
    let flat = 0;
    for (let k = i; k <= z; k += step) flat = Math.max(flat, far(vs[k]!, from));
    if (flat <= same) return { a, b, from, to: from, off: 0 };
    let best: Stretch & { off: number } = { a, b, from, to, ease: "linear", off: Infinity };
    for (const ease of Eases) {
      let off = 0;
      for (let k = i + step; k < z && off < best.off; k += step) off = Math.max(off, far(vs[k]!, between(from, to, eased(ease, (ts[k]! - a) / Math.max(1e-6, ts[z]! - a)))));
      if (off < best.off - 1e-6) best = { a, b, from, to, ease, off };
    }
    best.off = Math.max(0, best.off - same) / Math.max(span, same);
    return best;
  };
  const split = (i: number, j: number, depth: number): void => {
    const s = run(i, j);
    if (s.off <= Close || depth >= 4 || j - i < 4) return void out.push(s);
    // Where it is farthest from a straight line: most often the top of a swing.
    let at = (i + j) >> 1, most = 0;
    for (let k = i + 1; k < j - 1; k++) {
      const d = far(vs[k]!, between(s.from, s.to, (ts[k]! - s.a) / Math.max(1e-6, s.b - s.a)));
      if (d > most) [at, most] = [k, d];
    }
    split(i, at, depth + 1);
    // Both share the moment between them.
    split(at, j, depth + 1);
  };
  for (let c = 0; c + 1 < cuts.length; ) {
    let to = c + 1;
    // As far as one curve goes on.
    let most = c + 1;
    while (most < cuts.length - 1 && most < c + 16 && goesOn(cuts[most]!)) most++;
    for (let n = most; n > c + 1; n--) {
      if (run(cuts[c]!, cuts[n]!).off > 0.02) continue;
      to = n;
      break;
    }
    split(cuts[c]!, cuts[to]!, 0);
    // What goes on without a jump ends where the next begins.
    if (to < cuts.length - 1 && goesOn(cuts[to]!) && out.at(-1)!.ease) out.at(-1)!.to = vs[cuts[to]!]!;
    c = to;
  }
  // Stretches in which nothing moves, joined.
  return out.reduce<Stretch[]>((all, s) => {
    const last = all.at(-1);
    if (last && !last.ease && !s.ease && far(last.from, s.from) <= same) last.b = s.b;
    else all.push(s);
    return all;
  }, []);
}

/** How far off a clip may be on its way, as a part of how far it goes. */
const Close = 0.14;
const Least = 0.1;
type Value = AdMove["to"];
/** Stretches as clips. A clip starts from what is there, so only what does not follow from the one before is written down. */
function clipsOf(list: readonly Stretch[], kind: AdMoveKind, rest: readonly number[], angle: number | undefined): Omit<AdClip, "id">[] {
  const out: (Omit<AdClip, "id"> & { from?: Value })[] = [], same = Same[kind] * 1.5;
  const value = (v: readonly number[]): Value => (v.length === 1 ? round(v[0]!) : (v.map((n) => round(n)) as unknown as Value));
  const add = (start: number, end: number, to: readonly number[], ease: AdEase, from?: readonly number[]) =>
    out.push({ kind, start: round(start), end: round(end), ease, to: value(to), ...(from ? { from: value(from) } : {}), ...(angle !== undefined ? { angle } : {}) } as Omit<AdClip, "id">);
  let now = list[0]?.from ?? rest, free = 0;
  // Before its first clip a layer is as its place says, unless that clip says otherwise.
  const first = () => (!out.length && far(now, rest) > same ? now : undefined);
  for (const s of list) {
    const jump = far(s.from, now) > same;
    if (s.ease) {
      // A layer waits for its first clip as that one starts: one that begins with a jump needs one before it that waits.
      const waits = jump && !out.length && s.a > 0;
      if (waits) add(Math.max(0, s.a - 0.5), s.a, s.from, "hold", now);
      add(s.a, s.b, s.to, s.ease, jump && !waits ? s.from : first());
    }
    else if (jump) {
      if (s.a - free >= Least) add(Math.max(free, s.a - 0.5), s.a, s.from, "hold", first());
      else if (!out.length && s.a > 0) add(0, s.a, s.from, "hold", now);
      else add(s.a, Math.min(s.b, s.a + Least), s.from, "linear", s.from);
    } else continue;
    now = s.to;
    free = s.ease ? s.b : Math.max(s.a, out.at(-1)!.end);
  }
  if (!out.length && far(now, rest) > same) add(0, Math.max(Least, list.at(-1)?.b ?? Least), now, "linear", now);
  return out;
}

/** When a layer comes and goes, taken off its fades. */
function presenceOf(list: Stretch[], length: number): { start: number; end: number; fadeIn: number; fadeOut: number; rest: Stretch[] } | undefined {
  const none = (s: Stretch | undefined) => !!s && !s.ease && s.from[0]! < 0.01;
  let rest = [...list];
  while (none(rest[0])) rest.shift();
  while (none(rest.at(-1))) rest.pop();
  if (!rest.length) return undefined;
  let start = rest[0]!.a, end = rest.at(-1)!.b, fadeIn = 0, fadeOut = 0;
  const soft = (s: Stretch) => s.ease === "linear" || s.ease === "smooth" || s.ease === "in" || s.ease === "out";
  const a = rest[0]!, next = rest[1];
  if (soft(a) && a.from[0]! < 0.01 && a.to[0]! > 0.98 && (!next || next.from[0]! > 0.98) && a.b - a.a <= (end - start) / 2 + 1e-3) {
    fadeIn = a.b - a.a;
    rest[0] = { a: a.a, b: a.b, from: a.to, to: a.to };
  }
  const z = rest.at(-1)!, before = rest.at(-2);
  if (soft(z) && z.to[0]! < 0.01 && z.from[0]! > 0.98 && (!before || before.to[0]! > 0.98) && z.b - z.a <= (end - start) / 2 + 1e-3) {
    fadeOut = z.b - z.a;
    rest[rest.length - 1] = { a: z.a, b: z.b, from: z.from, to: z.from };
  }
  if (end > length - 0.02) end = length;
  if (start < 0.02) start = 0;
  return { start, end, fadeIn, fadeOut, rest };
}

/** A piece's movements, times and strength. `long` is the copy's length, `scale` how much slower it runs there. */
function motion(p: Piece, [w, h]: readonly [number, number], cuts: ReadonlySet<number>, length: number, scale: number): Pick<AdLayer, "opacity" | "start" | "end" | "fadeIn" | "fadeOut" | "clips"> | undefined {
  const r = p.rest, ls = p.looks, most = Math.max(...ls.map((l) => l.seen)), total = Math.max(length, 0);
  if (most < 0.01) return undefined;
  const all = { opacity: round(Math.min(1, most)), start: 0, end: Math.max(0.5, total * scale || 0), fadeIn: 0, fadeOut: 0, clips: [] as AdClip[] };
  const clips: Omit<AdClip, "id">[] = [];
  const add = (kind: AdMoveKind, rest: readonly number[], of: (l: Look) => number[], angle?: number) => {
    const vs = ls.map(of), same = Same[kind];
    if (vs.every((v) => far(v, rest) <= same)) return;
    if (ls.length === 1) return void clips.push(...clipsOf([{ a: 0, b: all.end / scale, from: vs[0]!, to: vs[0]! }], kind, rest, angle));
    clips.push(...clipsOf(fit(p.times, vs, cuts, total, same), kind, rest, angle));
  };
  if (ls.length > 1) {
    const there = presenceOf(fit(p.times, ls.map((l) => [l.seen / most]), cuts, total, Same.fade), total);
    if (!there) return undefined;
    Object.assign(all, { start: round(there.start * scale), end: round(there.end * scale), fadeIn: round(there.fadeIn * scale), fadeOut: round(there.fadeOut * scale) });
    clips.push(...clipsOf(there.rest, "fade", [1], undefined));
  }
  add("slide", [0, 0], (l) => [(l.x - r.x) / w, (l.y - r.y) / h]);
  add("grow", [1, 1], (l) => [l.w / (r.w || 1), l.h / (r.h || 1)]);
  add("turn", [0], (l) => [l.turn - r.turn]);
  add("slant", [0, 0], (l) => [l.slant, 0]);
  if (p.drawn.kind !== "gradient") add("color", [r.color[0], r.color[1], r.color[2]], (l) => [l.color[0], l.color[1], l.color[2]]);
  if (p.wipeAngle !== undefined) add("wipe", [1], (l) => [l.wipe], p.wipeAngle);
  if (p.lightAngle !== undefined) add("light", [0], (l) => [l.light], p.lightAngle);
  add("glitch", [0], (l) => [l.glitch]);
  add("blur", [0], (l) => [l.blur]);
  // What moves while the layer is not there does not matter.
  const kept = clips.filter((c) => ls.length === 1 || (c.end * scale > all.start - 0.3 && c.start * scale < all.end) || (c as { from?: unknown }).from !== undefined);
  all.clips = kept.map((c, i) => ({ ...c, id: `c${i + 1}`, start: round(c.start * scale), end: round(c.end * scale) }) as AdClip);
  return all;
}

// --- Layers ---------------------------------------------------------------------------------------------------------

/** What a piece is, for the copy: its look, and the picture to make for it. */
interface Made {
  piece: Piece;
  /** The same for what is the same thing in another shape. */
  key: string;
  look: AdLook;
  cut?: Omit<AdCut, "file">;
  named: string;
  color: Rgb;
  place: AdPlace;
}

const white: Rgb = [1, 1, 1];
const sameColor = (a: Rgb, b: Rgb): boolean => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])) < 0.03;

function madeOf(p: Piece, file: AdFile, left: Set<string>): Made | undefined {
  const d = p.drawn, r = p.rest, place: AdPlace = { x: round(r.x, 100), y: round(r.y, 100), w: round(Math.max(1, Math.abs(r.w)), 100), h: round(Math.max(1, Math.abs(r.h)), 100), turn: round(r.turn, 100) };
  const flip: [boolean, boolean] = [r.w < 0 !== /Horizontal|Both/.test(d.mirror ?? ""), r.h < 0 !== /Vertical|Both/.test(d.mirror ?? "")];
  const masks = p.masks.map((m) => {
    const by = m.drawn, part = by?.part ? file.parts[partKey(by.atlas ?? "", by.part)] : undefined;
    // A piece that lies mirrored stands straight in the copy, with its picture mirrored: the mask is turned to fit.
    const to = times(m.to, [r.w < 0 ? -1 : 1, 0, 0, r.h < 0 ? -1 : 1, r.w < 0 ? 1 : 0, r.h < 0 ? 1 : 0]);
    return { to, ...(by?.invert ? { invert: true as const } : {}), ...(part ? { part: partKey(by!.atlas ?? "", by!.part!) } : {}) };
  });
  const color: Rgb = [r.color[0], r.color[1], r.color[2]];
  const cut = (draw: AdCut["draw"], size: [number, number], named: string, tint = color): Made => {
    // Not larger than it is drawn: a mask or a gradient has no pixels of its own.
    const [w, h] = size.map((n) => Math.max(2, Math.min(2048, Math.round(n)))) as [number, number];
    const c = { draw, w, h, ...(flip[0] || flip[1] ? { flip } : {}), ...(masks.length ? { masks } : {}) };
    // The size is left out: the same thing is of another size in another shape.
    return { piece: p, key: JSON.stringify([draw, c.flip, c.masks]), look: { kind: "picture", file: "" }, cut: c, named, color: tint, place };
  };
  const box: [number, number] = [place.w, place.h];
  switch (d.kind) {
    case "image": {
      const key = partKey(d.atlas ?? "", d.part ?? ""), part = file.parts[key];
      if (!part) return void left.add("a picture the game does not have");
      const cutBorders = d.nineSlice && part.slice;
      return cut({ what: "part", part: key, ...(cutBorders ? { box: [Math.round(d.w), Math.round(d.h)] as [number, number] } : {}) }, cutBorders ? [d.w, d.h] : [part.w, part.h], d.part || p.name);
    }
    case "rect":
      if (masks.length) return cut({ what: "full" }, box, p.name);
      return { piece: p, key: "box", look: { kind: "box" }, named: p.name, color, place };
    case "gradient": {
      const g = d.gradient!, by = (c: InkColor): InkColor => [c[0] * d.tint[0], c[1] * d.tint[1], c[2] * d.tint[2], c[3] * d.tint[3]], from = by(g.from), to = by(g.to);
      if (from[3] > 0.995 && to[3] > 0.995 && !g.round && !masks.length) {
        const c = (v: InkColor): Rgb => [round(v[0]), round(v[1]), round(v[2])];
        return { piece: p, key: JSON.stringify(["gradient", c(from), c(to), g.angle]), look: { kind: "gradient", to: c(to), angle: g.angle }, named: p.name, color: c(from), place };
      }
      // One color that fades away can take any color later.
      const one = sameColor([from[0], from[1], from[2]], [to[0], to[1], to[2]]) || from[3] < 0.005 || to[3] < 0.005, base = from[3] < 0.005 ? to : from;
      return cut({ what: "gradient", from: one ? [1, 1, 1, from[3]] : from, to: one ? [1, 1, 1, to[3]] : to, angle: g.angle, ...(g.round ? { round: true as const } : {}) }, box, p.name, one ? [base[0], base[1], base[2]] : white);
    }
    case "circle":
      return cut({ what: "circle" }, box, p.name);
    case "shape":
      return cut({ what: "shape", points: (d.points ?? []).map(([x, y]) => [round(x / d.w), round(y / d.h)] as [number, number]) }, box, p.name);
    case "border":
      return cut({ what: "border", thickness: d.thickness ?? 1, box: [Math.round(d.w), Math.round(d.h)] }, box, p.name);
    case "text": {
      const t = d.text!, font = AdFonts.find((f) => f.path.toLowerCase() === (t.family ?? "").toLowerCase()), lines = t.value.split("\n").length, scale = place.h / (d.h || 1), high = lines * t.size * FontLine.height;
      if (!t.value.trim()) return undefined;
      if (!font) left.add("the font of a text");
      if (masks.length) left.add("a mask over a text");
      // Its lines stand in the middle of a layer's height here, at the top or the bottom of the widget's there.
      const off = (t.down === "Center" ? 0 : t.down === "Bottom" ? d.h / 2 - high / 2 : high / 2 - d.h / 2) * scale, a = (place.turn * Math.PI) / 180;
      const at: AdPlace = { ...place, x: place.x - Math.sin(a) * off, y: place.y + Math.cos(a) * off, h: Math.max(1, high * scale) };
      const align = t.align === "Left" || t.align === "Right" ? t.align : t.align === "Center" ? "Center" : "Left";
      return { piece: p, key: JSON.stringify(["text", t.value, t.family, t.weight]), look: { kind: "text", text: t.value, font: (font ?? AdFonts[0]).path, style: t.weight || "Regular", size: round(t.size * scale), align }, named: t.value.split("\n")[0]!.slice(0, 30), color, place: at };
    }
    default:
      return undefined;
  }
}

/** Whether any of it is ever on the screen. */
const onScreen = (p: Piece, w: number, h: number): boolean =>
  p.looks.some((l) => {
    const a = (l.turn * Math.PI) / 180, hw = (Math.abs(l.w * Math.cos(a)) + Math.abs(l.h * Math.sin(a)) + Math.abs(l.h * l.slant)) / 2, hh = (Math.abs(l.w * Math.sin(a)) + Math.abs(l.h * Math.cos(a))) / 2;
    return l.seen > 0.01 && l.x + hw > 0 && l.x - hw < w && l.y + hh > 0 && l.y - hh < h && Math.abs(l.w) > 0.3 && Math.abs(l.h) > 0.3;
  });

/** Which layers of two lists are the same, keeping the order of both: the pairs of places, by the best sum. */
function pair(a: readonly { key: string; named: string; color: Rgb; opacity: number; rel: AdPlace }[], b: typeof a): [number, number][] {
  const n = a.length, m = b.length, best = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  const like = (i: number, j: number): number => {
    const x = a[i]!, y = b[j]!;
    if (x.key !== y.key || !sameColor(x.color, y.color) || Math.abs(x.opacity - y.opacity) > 0.06) return 0;
    // Things that look the same are told apart by their name, then by where and how large they are.
    return 1 + (x.named === y.named ? 0.5 : 0) + 0.3 / (1 + 4 * (Math.abs(x.rel.x - y.rel.x) + Math.abs(x.rel.y - y.rel.y) + Math.abs(x.rel.w - y.rel.w)));
  };
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) {
      const l = like(i, j);
      best[i]![j] = Math.max(best[i + 1]![j]!, best[i]![j + 1]!, l ? l + best[i + 1]![j + 1]! : 0);
    }
  const out: [number, number][] = [];
  for (let i = 0, j = 0; i < n && j < m; ) {
    const l = like(i, j);
    if (l && Math.abs(best[i]![j]! - (l + best[i + 1]![j + 1]!)) < 1e-9) out.push([i++, j++]);
    else if (best[i]![j] === best[i + 1]![j]) i++;
    else j++;
  }
  return out;
}

/** A picture's name in the project: letters, digits and lines, as the file's own name says. */
function fileName(base: string, taken: Set<string>): string {
  const clean = base.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32) || "picture";
  for (let i = 1; ; i++) {
    const name = `${i === 1 ? clean : `${clean}_${i}`}.png`;
    if (!taken.has(name)) return taken.add(name), name;
  }
}

/**
 * The ad as a copy. `shapes` is what it has, `main` the one that becomes the ad's own. The others keep their own layout, and
 * their own time where they do not run as `main` does.
 */
export function copyAd(file: AdFile, name: string, shapes: readonly { id: AdShapeId; item: string }[], main: AdShapeId, textSize: TextSize, prefix = ""): AdCopy {
  const left = new Set<string>(), read = new Map(shapes.map((s) => [s.id, readShape(file, s.item, shapeSize(s.id), textSize, left)]));
  const lead = read.get(main);
  if (!lead) throw new Error("The ad does not have that shape.");
  const length = lead.length >= 0.5 ? Math.min(120, round(lead.length)) : 10;
  type Row = Made & { opacity: number; rel: AdPlace; layer: AdLayer; at: Map<AdShapeId, AdPlace>; times: Map<AdShapeId, AdTiming> };
  const longIn = (id: AdShapeId): number => (read.get(id)!.length >= 0.5 ? Math.min(120, round(read.get(id)!.length)) : length);
  const rowsOf = (id: AdShapeId): Row[] => {
    const s = read.get(id)!, [w, h] = shapeSize(id), out: Row[] = [], long = longIn(id);
    for (const p of s.pieces) {
      if (!onScreen(p, w, h)) continue;
      const made = madeOf(p, file, left), moves = made && motion(p, [w, h], s.cuts, s.length, s.length > 0 ? long / s.length : 1);
      if (!made || !moves) continue;
      if (!s.length) Object.assign(moves, { end: long, clips: moves.clips.map((c) => ({ ...c, end: long })) });
      const place = made.place;
      const layer = { ...made.look, id: "", name: words(p.name, made.named), color: made.color.map((n) => round(n ?? 1)) as unknown as Rgb, place, ...moves } as AdLayer;
      out.push({ ...made, opacity: moves.opacity, rel: { ...place, x: place.x / w, y: place.y / h, w: place.w / w }, layer, at: new Map([[id, place]]), times: new Map([[id, timingOf(layer)]]) });
    }
    return out;
  };
  // Back first, as they are drawn. What is the same thing in several shapes becomes one layer.
  let all = rowsOf(main);
  const order = [main, ...AdShapes.map((s) => s.id).filter((id) => id !== main && read.has(id))];
  for (const id of order.slice(1)) {
    const own = rowsOf(id), pairs = pair(all, own), out: Row[] = [];
    let i = 0, j = 0;
    for (const [a, b] of [...pairs, [all.length, own.length] as [number, number]]) {
      out.push(...all.slice(i, a), ...own.slice(j, b));
      if (a < all.length) {
        all[a]!.at.set(id, own[b]!.place);
        all[a]!.times.set(id, timingOf(own[b]!.layer));
        // The larger picture serves both.
        const x = all[a]!.cut, y = own[b]!.cut;
        if (x && y && y.w * y.h > x.w * x.h) Object.assign(x, { w: y.w, h: y.h });
        out.push(all[a]!);
      }
      [i, j] = [a + 1, b + 1];
    }
    all = out;
  }
  // A plain color behind everything is the ad's own ground.
  let background: Rgb = [0, 0, 0];
  const ground = all[0];
  if (ground?.look.kind === "box" && ground.at.size === order.length && ground.opacity > 0.995 && [...ground.times].every(([id, t]) => !t.clips.length && t.start === 0 && !t.fadeIn && !t.fadeOut && t.end >= longIn(id) - 0.01) && order.every((id) => fills(ground.at.get(id)!, shapeSize(id)))) {
    background = ground.layer.color;
    all.shift();
  }
  // Many of the game's ads are staged anew for each shape: such a shape keeps its own time.
  const itself = order.filter((id) => id !== main && (Math.abs(longIn(id) - length) > 0.02 || all.some((r) => r.times.has(id) && r.times.has(main) && !alike(r.times.get(id)!, r.times.get(main)!))));
  const cuts = new Map<string, AdCut>(), taken = new Set<string>(), layers: AdLayer[] = [];
  for (const r of all.reverse()) {
    if (r.cut && r.layer.kind === "picture") {
      const same = cuts.get(r.key);
      if (same) Object.assign(same, r.cut.w * r.cut.h > same.w * same.h ? { w: r.cut.w, h: r.cut.h } : {});
      else cuts.set(r.key, { ...r.cut, file: fileName(`${prefix}${r.named}`, taken) });
      r.layer.file = cuts.get(r.key)!.file;
    }
    const own = r.at.get(main) ?? [...r.at.values()][0]!, places = Object.fromEntries([...r.at].filter(([id]) => id !== main)), not = order.filter((id) => !r.at.has(id));
    // What the shapes that follow the ad's own have; else what the first one has.
    const timing = r.times.get(main) ?? [...r.times].find(([id]) => !itself.includes(id))?.[1] ?? [...r.times.values()][0]!, mine = [...r.times].filter(([id]) => itself.includes(id));
    layers.push({ ...r.layer, ...timing, ...(mine.length ? { own: Object.fromEntries(mine) } : {}), id: freeId(layers, "l"), place: own, ...(Object.keys(places).length ? { places } : {}), ...(not.length ? { not } : {}) });
  }
  const ad = cleanAd({ version: 1, name, length, loop: 0, ...(itself.length ? { times: Object.fromEntries(itself.map((id) => [id, { length: longIn(id), loop: 0 }])) } : {}), shape: main, shapes: order, background, light: file.light ?? white, layers });
  if (ad.layers.length < layers.length) left.add(`${layers.length - ad.layers.length} of its ${layers.length} layers, which are more than an ad can have`);
  return { ad, cuts: [...cuts.values()].filter((c) => ad.layers.some((l) => l.kind === "picture" && l.file === c.file)), left: [...left] };
}
const fills = (p: AdPlace, [w, h]: readonly [number, number]): boolean => p.turn === 0 && p.x - p.w / 2 <= 1 && p.x + p.w / 2 >= w - 1 && p.y - p.h / 2 <= 1 && p.y + p.h / 2 >= h - 1;
const words = (name: string, or: string): string => {
  const plainName = /^(image|rectangle|canvas|text|gradient|none|)\d*$/i.test(name) ? or : name;
  return plainName.replace(/[_\s]+/g, " ").trim().slice(0, 80);
};
/** Whether a layer comes, moves and goes the same way in two shapes, as far as one could see. */
const alike = (a: AdTiming, b: AdTiming): boolean => {
  const same = (x: unknown, y: unknown, by: number): boolean => (x === undefined || y === undefined ? x === y : far([x].flat() as number[], [y].flat() as number[]) <= by);
  return a.clips.length === b.clips.length && same([a.start, a.end, a.fadeIn, a.fadeOut], [b.start, b.end, b.fadeIn, b.fadeOut], 0.02) && a.clips.every((c, i) => {
    const d = b.clips[i]!;
    return c.kind === d.kind && c.ease === d.ease && same([c.start, c.end], [d.start, d.end], 0.02) && same(c.to, d.to, Same[c.kind] * 2) && same(c.from, d.from, Same[c.kind] * 2);
  });
};
