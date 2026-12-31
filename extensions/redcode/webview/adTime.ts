// The Ad Editor's timeline without its page (docs/design/ad-editor.md, AD3): moving and sizing bars and clips, making new
// ones, and where a layer is at a moment. Plain sums over an ad, checked by scripts/unit.mjs.

import { AdShapes, layerAt, placeIn, shapeSize, type Ad, type AdClip, type AdEase, type AdLayer, type AdMove, type AdMoveKind, type AdPlace, type LayerState } from "../src/ads";
import type { Rgb, Vec2 } from "../src/inkWrite";
import { around } from "./adPlace";

/** The least a bar or a clip lasts, and the grid times snap to. */
export const Least = 0.1;
export const Grid = 0.05;
export const KindOrder: readonly AdMoveKind[] = ["slide", "grow", "turn", "slant", "fade", "color", "wipe", "glitch", "light", "blur"];
/** For a clip too narrow for its word. */
export const KindSigns: Record<AdMoveKind, string> = { slide: "\u2192", grow: "\u2922", turn: "\u21bb", slant: "\u25b1", fade: "\u25d0", color: "\u25cf", wipe: "\u25e7", glitch: "\u224b", light: "\u2600", blur: "\u25cc" };
export const KindWords: Record<AdMoveKind, string> = { slide: "Slide", grow: "Grow", turn: "Turn", slant: "Slant", fade: "Fade", color: "Color", wipe: "Wipe", glitch: "Glitch", light: "Light", blur: "Blur" };
export const EaseWords: readonly { value: AdEase; label: string }[] = [
  { value: "smooth", label: "Smooth" },
  { value: "linear", label: "Even" },
  { value: "in", label: "Slow Start" },
  { value: "out", label: "Slow End" },
  { value: "smooth4", label: "Smoother" },
  { value: "in4", label: "Slower Start" },
  { value: "out4", label: "Slower End" },
  { value: "overshoot", label: "Overshoot" },
  { value: "hold", label: "Jump at End" },
];

export type Side = "left" | "right";
const near = (n: number, a: number, z: number) => Math.max(a, Math.min(z, n));
export const tidyTime = (t: number): number => Math.round(t * 1000) / 1000;

/** The kinds a layer has clips of: each has a row of its own on the track, since two of one kind never run at once. */
export const rowsOf = (l: AdLayer): AdMoveKind[] => KindOrder.filter((k) => l.clips.some((c) => c.kind === k));
export const clipIn = (l: AdLayer | undefined, id: string | undefined): AdClip | undefined => (id ? l?.clips.find((c) => c.id === id) : undefined);
/** Where a clip stops counting: the next of its kind takes over from there, and so does the way back to the start. */
export function heldUntil(ad: Ad, l: AdLayer, c: AdClip): number {
  const next = l.clips.filter((o) => o.kind === c.kind && o !== c && (o.start > c.start || (o.start === c.start && o.end > c.end))).sort((a, b) => a.start - b.start)[0];
  return Math.max(c.start, Math.min(c.end, next?.start ?? Infinity, ad.length - ad.loop));
}

/** Everything times snap to: the ends of the ad, the time marker, and the ends of the other bars and clips. */
export function edgesOf(ad: Ad, now: number, skip: { layer?: string; clip?: string } = {}): number[] {
  const out = [0, now, ad.length, ad.length - ad.loop];
  for (const l of ad.layers) {
    if (l.id !== skip.layer || skip.clip) out.push(l.start, l.end);
    for (const c of l.clips) if (!(l.id === skip.layer && (!skip.clip || skip.clip === c.id))) out.push(c.start, c.end);
  }
  return out;
}
export function snapTime(t: number, edges: readonly number[], reach: number): number {
  let best = Math.round(t / Grid) * Grid, d = reach;
  for (const e of edges) if (Math.abs(e - t) < d) [best, d] = [e, Math.abs(e - t)];
  return tidyTime(best);
}
/** How far to go so that one of the two ends lands on something; both keep their distance. */
export function snapBoth(start: number, end: number, edges: readonly number[], reach: number): number {
  const a = snapTime(start, edges, reach), b = snapTime(end, edges, reach), on = (t: number) => edges.some((e) => Math.abs(e - t) < 1e-6);
  if (on(a) && on(b)) return Math.abs(a - start) <= Math.abs(b - end) ? a - start : b - end;
  return on(b) ? b - end : a - start;
}

// --- Bars -------------------------------------------------------------------------------------------------------------

/** A layer in time, with its clips, as it was at the start of the drag. */
export function moveBar(l: AdLayer, from: AdLayer, by: number, length: number): void {
  const d = near(by, -from.start, length - from.end);
  l.start = tidyTime(from.start + d);
  l.end = tidyTime(from.end + d);
  l.clips.forEach((c, i) => Object.assign(c, { start: tidyTime(from.clips[i]!.start + d), end: tidyTime(from.clips[i]!.end + d) }));
  easeEdges(l, from, length);
}
export function sizeBar(l: AdLayer, from: AdLayer, side: Side, t: number, length: number): void {
  if (side === "left") l.start = tidyTime(near(t, 0, from.end - Least));
  else l.end = tidyTime(near(t, from.start + Least, length));
  easeEdges(l, from, length);
}
/** A layer that comes or goes while the ad runs fades, unless it was set not to: its fade was taken off before. */
function easeEdges(l: AdLayer, from: AdLayer, length: number): void {
  const room = (l.end - l.start) / 2;
  if (from.start <= 0.001 && l.start > 0.001 && !from.fadeIn) l.fadeIn = tidyTime(Math.min(0.5, room));
  else l.fadeIn = from.start > 0.001 || l.start > 0.001 ? Math.min(from.fadeIn, tidyTime(l.end - l.start)) : from.fadeIn;
  if (from.end >= length - 0.001 && l.end < length - 0.001 && !from.fadeOut) l.fadeOut = tidyTime(Math.min(0.5, room));
  else l.fadeOut = Math.min(from.fadeOut, tidyTime(l.end - l.start));
}
export function setFade(l: AdLayer, side: Side, seconds: number): void {
  const n = tidyTime(near(seconds, 0, (l.end - l.start) / 2));
  if (side === "left") l.fadeIn = n;
  else l.fadeOut = n;
}

/** Longer or shorter. What was there to the end stays there to the end; what no longer fits is cut. */
export function setLength(ad: Ad, length: number): void {
  const was = ad.length, now = tidyTime(near(length, 0.5, 120));
  ad.length = now;
  ad.loop = Math.min(ad.loop, now / 2);
  for (const l of ad.layers) {
    if (l.end >= was - 0.001) l.end = now;
    l.end = Math.min(l.end, now);
    l.start = Math.max(0, Math.min(l.start, l.end - Least));
    l.clips = l.clips.filter((c) => c.start < now - Least / 2);
    for (const c of l.clips) c.end = Math.min(c.end, now);
  }
}

// --- Clips ------------------------------------------------------------------------------------------------------------

export function moveClip(l: AdLayer, id: string, from: AdClip, by: number, length: number): void {
  const c = clipIn(l, id), d = near(by, -from.start, length - from.end);
  if (c) Object.assign(c, { start: tidyTime(from.start + d), end: tidyTime(from.end + d) });
}
export function sizeClip(l: AdLayer, id: string, from: AdClip, side: Side, t: number, length: number): void {
  const c = clipIn(l, id);
  if (!c) return;
  if (side === "left") c.start = tidyTime(near(t, 0, from.end - Least));
  else c.end = tidyTime(near(t, from.start + Least, length));
}
export function freeClip(l: AdLayer): string {
  for (let i = l.clips.length + 1; ; i++) if (!l.clips.some((c) => c.id === `c${i}`)) return `c${i}`;
}

export type Way = "left" | "right" | "top" | "bottom";
/**
 * How far a layer must go to be out of sight on one side, as a part of the screen: at least a whole screen, and enough for
 * every shape the ad has.
 */
export function outside(ad: Ad, l: AdLayer, way: Way): Vec2 {
  let far = 1;
  for (const s of AdShapes) {
    if (!ad.shapes.includes(s.id)) continue;
    const [w, h] = shapeSize(s.id), b = around(placeIn(ad, l, s.id));
    far = Math.max(far, way === "left" ? b.right / w : way === "right" ? 1 - b.left / w : way === "top" ? b.bottom / h : 1 - b.top / h);
  }
  far = Math.ceil(far * 100) / 100;
  return way === "left" ? [-far, 0] : way === "right" ? [far, 0] : way === "top" ? [0, -far] : [0, far];
}

/** What a kind's value is at a moment, in the ad's own shape. */
export function valueNow(ad: Ad, l: AdLayer, kind: AdMoveKind, t: number): AdMove["to"] {
  const s = layerAt(ad, l, ad.shape, t), [w, h] = shapeSize(ad.shape);
  switch (kind) {
    case "slide":
      return [s.dx / w, s.dy / h];
    case "grow":
      return s.scale;
    case "turn":
      return s.turn;
    case "slant":
      return s.slant;
    case "color":
      return [s.color[0], s.color[1], s.color[2]];
    case "fade":
      return shownAt(ad, l, t);
    case "wipe":
      return s.wipe?.amount ?? 1;
    case "light":
      return s.light?.amount ?? 0;
    default:
      return s[kind];
  }
}
/** A layer's own fade value, without its opacity and the bar's ends. */
function shownAt(ad: Ad, l: AdLayer, t: number): number {
  return layerAt(ad, { ...l, opacity: 1, start: 0, end: ad.length, fadeIn: 0, fadeOut: 0 }, ad.shape, t).opacity;
}

/** How a light leans, and that a wipe comes from the left, when one is new. */
const LightLean = -20, WipeWay = -90;
/** Where a light waits before it passes over, and where it goes: out of sight at both ends. */
const LightFrom = -0.5, LightTo = 1.5;
/** A layer has one wipe and one light, so all clips of the kind share its angle. */
export const angleOf = (l: AdLayer, kind: AdMoveKind): number => (l.clips.find((c) => c.kind === kind && "angle" in c) as { angle: number } | undefined)?.angle ?? (kind === "light" ? LightLean : WipeWay);
export function setAngle(l: AdLayer, kind: AdMoveKind, angle: number): void {
  for (const c of l.clips) if (c.kind === kind && "angle" in c) c.angle = angle;
}

/** `way`: a slide in from that side. With `out` it goes there. A wipe comes in without one. */
export type NewMove = { kind: AdMoveKind; way?: Way; out?: boolean };
/** Puts in what a pick from Add Move makes, and says which clip to pick. A glitch is a burst: it comes and goes. */
export function addMove(ad: Ad, l: AdLayer, m: NewMove, now: number): string {
  const c = newClip(ad, l, m, now);
  l.clips.push(c);
  if (c.kind !== "glitch" || c.to === 0) return c.id;
  const back = Math.max(Least, ad.length - ad.loop), start = tidyTime(near(now, 0, Math.max(0, back - 4 * Least)));
  Object.assign(c, { start, end: tidyTime(start + Least), ease: "linear" });
  l.clips.push({ ...c, id: freeClip(l), start: tidyTime(start + 3 * Least), end: tidyTime(start + 4 * Least), to: 0 });
  return c.id;
}
/**
 * A clip at the time marker, a second long. One that brings the layer in starts where the bar does, one that takes it away
 * ends there.
 */
export function newClip(ad: Ad, l: AdLayer, m: NewMove, now: number): AdClip {
  const back = Math.max(Least, ad.length - ad.loop), long = Math.min(1, back);
  const passes = m.way || m.kind === "wipe", comes = passes && !m.out, goes = passes && m.out;
  let start = comes ? l.start : goes ? Math.min(l.end, back) - long : now;
  start = tidyTime(near(start, 0, back - long));
  const to = (() => {
    const v = valueNow(ad, l, m.kind, start);
    if (m.way) return m.out ? outside(ad, l, m.way) : ([0, 0] as Vec2);
    const [a, b] = Array.isArray(v) ? (v as readonly number[]) : [v as number, 0];
    switch (m.kind) {
      case "slide":
        return [round(a! + (a! > 0.3 ? -0.2 : 0.2)), round(b!)] as Vec2;
      case "grow":
        return (Math.abs(a! - 1) < 0.01 ? [1.3, 1.3] : [1, 1]) as Vec2;
      case "turn":
        return Math.abs(a!) < 0.1 ? 15 : 0;
      case "slant":
        return (Math.abs(a!) < 0.01 ? [0.3, 0] : [0, 0]) as Vec2;
      case "fade":
        return a! > 0.5 ? 0.2 : 1;
      case "color":
        return otherColor(l.color, v as Rgb);
      case "wipe":
        return m.out ? 0 : 1;
      case "light":
        return LightTo;
      case "glitch":
        return a! > 0.05 ? 0 : 0.3;
      case "blur":
        return a! > 0.005 ? 0 : 0.04;
    }
  })();
  return { kind: m.kind, id: freeClip(l), start, end: tidyTime(start + long), ease: comes ? "out" : goes ? "in" : m.kind === "light" ? "linear" : "smooth", to, ...(m.kind === "light" ? { from: LightFrom } : comes ? { from: m.way ? outside(ad, l, m.way) : 0 } : {}), ...(m.kind === "wipe" || m.kind === "light" ? { angle: angleOf(l, m.kind) } : {}) } as AdClip;
}
const round = (n: number) => Math.round(n * 1000) / 1000;
/** A color that is easy to tell from the one the layer has now: its own again, or one across the wheel. */
function otherColor(own: Rgb, now: Rgb): Rgb {
  const far = (c: Rgb, d: Rgb) => Math.abs(c[0] - d[0]) + Math.abs(c[1] - d[1]) + Math.abs(c[2] - d[2]);
  if (far(own, now) > 0.3) return [own[0], own[1], own[2]];
  const across: [number, number, number] = [1 - now[0], 1 - now[1], 1 - now[2]];
  return far(across, now) > 0.3 && Math.max(...across) > 0.2 ? (across.map(round) as [number, number, number]) : [1, 0.2, 0.3];
}

/**
 * The clip a change made in the picture at the time marker goes into: the one that ends there; else the one that runs there,
 * cut in two at the marker; else a new one that leads up to it, a second long or as long as there is room after the one before.
 */
export function clipUpTo(ad: Ad, l: AdLayer, kind: AdMoveKind, now: number): string {
  const same = l.clips.filter((c) => c.kind === kind), here = same.find((c) => Math.abs(c.end - now) < Grid / 2);
  if (here) return here.id;
  const runs = same.filter((c) => c.start < now - Grid / 2 && c.end > now + Grid / 2).sort((a, b) => b.start - a.start)[0];
  const id = freeClip(l), to = valueNow(ad, l, kind, now);
  if (runs) {
    // The rest keeps the clip's end and its value there.
    l.clips.push({ ...runs, id, start: tidyTime(now), ease: runs.ease === "hold" ? "hold" : "smooth" } as AdClip);
    delete (l.clips.at(-1) as { from?: unknown }).from;
    Object.assign(runs, { end: tidyTime(now), to });
    return runs.id;
  }
  const before = Math.max(0, ...same.filter((c) => c.end <= now).map((c) => c.end));
  const next = Math.min(...same.filter((c) => c.start >= now).map((c) => c.start), Infinity);
  const start = tidyTime(Math.max(before, now - 1)), end = tidyTime(Math.min(Math.max(now, start + Least), next));
  l.clips.push({ kind, id, start: Math.min(start, end - Grid), end, ease: "smooth", to } as AdClip);
  return id;
}

// --- The picture at a moment --------------------------------------------------------------------------------------------

/** Where a layer is seen while it moves. Slant is left out: its frame stays straight. */
export const seenAt = (p: AdPlace, s: LayerState): AdPlace => ({ x: p.x + s.dx, y: p.y + s.dy, w: p.w * size(s.scale[0]), h: p.h * size(s.scale[1]), turn: p.turn + s.turn });
/** The place a layer needs to be seen there at that moment. */
export const placeFor = (seen: AdPlace, s: LayerState): AdPlace => ({ x: seen.x - s.dx, y: seen.y - s.dy, w: seen.w / size(s.scale[0]), h: seen.h / size(s.scale[1]), turn: seen.turn - s.turn });
/** One that has shrunk to nothing has a frame all the same. */
const size = (n: number) => Math.max(0.02, Math.abs(n));
/** The value a clip needs for its layer to be seen there at its end. */
export function valueFor(kind: "slide" | "grow" | "turn", place: AdPlace, seen: AdPlace, [w, h]: Vec2): AdMove["to"] {
  if (kind === "slide") return [round((seen.x - place.x) / w), round((seen.y - place.y) / h)];
  if (kind === "grow") return [round(seen.w / place.w), round(seen.h / place.h)];
  return Math.round((seen.turn - place.turn) * 10) / 10;
}
export const moves = (ad: Ad): boolean => ad.layers.some((l) => !l.hidden && (l.clips.length > 0 || l.start > 0 || l.end < ad.length || l.fadeIn > 0 || l.fadeOut > 0));
