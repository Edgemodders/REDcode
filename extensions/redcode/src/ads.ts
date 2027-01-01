// An ad (docs/design/ad-editor.md): layers with clips on a timeline, drawn in one screen shape and laid out from it
// for the others. This is the model and its timing: what a layer looks like at a moment, for the editor's page, and
// the plain steps the game plays, for the game's files. No VS Code imports and no Node ones.

import { inkEase, wipeTurned } from "./inkPlay";
import type { InkCurve, InkEffect, InkItem, InkMode, InkNode, InkSequence, InkStep, Rgb, Vec2 } from "./inkWrite";

/** The screen shapes of billboards: the game's name for each, and the size it draws an ad at. */
export const AdShapes = [
  { id: "16x9", label: "16:9", size: [1024, 576] },
  { id: "9x16", label: "9:16", size: [576, 1024] },
  { id: "1x1", label: "1:1", size: [1024, 1024] },
  { id: "4x3", label: "4:3", size: [1024, 768] },
  { id: "3x4", label: "3:4", size: [768, 1024] },
  { id: "21x9", label: "21:9", size: [1024, 439] },
  { id: "9x21", label: "9:21", size: [439, 1024] },
  { id: "3_3x1", label: "3.3:1", size: [1024, 310] },
  { id: "1x3_3", label: "1:3.3", size: [310, 1024] },
] as const;
export type AdShapeId = (typeof AdShapes)[number]["id"];
export const shapeSize = (id: AdShapeId): Vec2 => AdShapes.find((s) => s.id === id)!.size;

/** One screen of the city (src/adScreens.ts). */
export interface AdScreen {
  /** The game's sector and the entry in it. */
  sector: string;
  entry: number;
  kind: string;
  shape: AdShapeId;
  /** What stands there: its file's name. */
  name: string;
  /** Where, in metres. Also how it is found again when a game update gives it another number. */
  at: [number, number, number];
}

/** The ones with a 4 start or end much slower than the plain ones: the game's own ads are full of them. */
export type AdEase = "smooth" | "linear" | "in" | "out" | "smooth4" | "in4" | "out4" | "overshoot" | "hold";
/** The game's name for each easing. Hold has none: it is a step at the end. */
const Eases: Record<Exclude<AdEase, "hold">, { mode: InkMode; curve: InkCurve }> = {
  smooth: { mode: "EasyInOut", curve: "Sinusoidal" },
  linear: { mode: "EasyIn", curve: "Linear" },
  in: { mode: "EasyIn", curve: "Quadratic" },
  out: { mode: "EasyOut", curve: "Quadratic" },
  smooth4: { mode: "EasyInOut", curve: "Quartic" },
  in4: { mode: "EasyIn", curve: "Quartic" },
  out4: { mode: "EasyOut", curve: "Quartic" },
  overshoot: { mode: "EasyOut", curve: "Back" },
};

/** Where a layer is in one shape: its middle and size in the shape's pixels, its turn in degrees. */
export interface AdPlace {
  x: number;
  y: number;
  w: number;
  h: number;
  turn: number;
}

/** What a clip moves. A slide's values are parts of the screen's width and height, so they carry over to every shape. */
export type AdMove =
  | { kind: "slide"; to: Vec2 }
  | { kind: "fade"; to: number }
  | { kind: "grow"; to: Vec2 }
  | { kind: "turn"; to: number }
  | { kind: "slant"; to: Vec2 }
  | { kind: "color"; to: Rgb }
  | { kind: "wipe"; to: number; angle: number }
  | { kind: "glitch"; to: number }
  | { kind: "light"; to: number; angle: number }
  | { kind: "blur"; to: number };
export type AdMoveKind = AdMove["kind"];
/**
 * A clip starts from how its layer looks at that moment. One that brings the layer in (a slide from outside the screen,
 * a wipe) starts from `from` instead, and the layer waits there until then.
 */
export type AdClip = AdMove & { id: string; start: number; end: number; ease: AdEase; from?: AdMove["to"] };

export type AdLook =
  | { kind: "picture"; file: string }
  /** `long`: its seconds. It plays from the start of its bar, over and over when the bar is longer. */
  | { kind: "video"; file: string; long: number }
  | { kind: "text"; text: string; font: string; style: string; size: number; align: "Left" | "Center" | "Right"; tracking?: number }
  | { kind: "box" }
  /** `angle`: where it runs to, 0 down, 90 to the right. */
  | { kind: "gradient"; to: Rgb; angle: number };

/** When a layer is there, in seconds, how long it takes to come and go, and what it does meanwhile. */
export interface AdTiming {
  start: number;
  end: number;
  fadeIn: number;
  fadeOut: number;
  clips: AdClip[];
}

export type AdLayer = AdLook & AdTiming & {
  id: string;
  name: string;
  /** Its color; a picture is tinted with it. A gradient starts from it. */
  color: Rgb;
  opacity: number;
  /** In the ad's own shape. */
  place: AdPlace;
  /** Placed by hand in other shapes. */
  places?: Partial<Record<AdShapeId, AdPlace>>;
  /** Left out of these shapes. */
  not?: AdShapeId[];
  hidden?: boolean;
  /** In the shapes that run by their own time (`Ad.times`). */
  own?: Partial<Record<AdShapeId, AdTiming>>;
};

export interface Ad {
  version: 1;
  name: string;
  /** Seconds. */
  length: number;
  /** Seconds at the end that lead back to the start; 0 for a cut. */
  loop: number;
  /** The shapes that do not follow the ad's own shape in time, as many of the game's ads have them. */
  times?: Partial<Record<AdShapeId, { length: number; loop: number }>>;
  /** The shape it is drawn in. */
  shape: AdShapeId;
  shapes: AdShapeId[];
  /** Behind everything. */
  background: Rgb;
  /** The color a billboard's lamps take from the ad. */
  light: Rgb;
  /** Front first. */
  layers: AdLayer[];
}

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** How far a move is at `t` of its time, by the same curves the game has. */
export function eased(ease: AdEase, t: number): number {
  if (ease === "hold") return t < 1 ? 0 : 1;
  return inkEase(Eases[ease].mode, Eases[ease].curve, t);
}

/** The game's value for a wipe that shows this much of its layer, 0 to 1 (see `wipeTurned`). */
export const wipeValue = (shown: number, angle: number): number => (wipeTurned(angle) ? shown : 1 - shown);

/** The ad's shapes in which a layer reaches past two opposite edges: a text's ends are cut off there. */
export function tooLargeIn(ad: Ad, layer: AdLayer): AdShapeId[] {
  return ad.shapes.filter((s) => {
    if (layer.not?.includes(s)) return false;
    const p = placeIn(ad, layer, s), [w, h] = shapeSize(s), turn = (p.turn * Math.PI) / 180, c = Math.abs(Math.cos(turn)), d = Math.abs(Math.sin(turn));
    return p.w * c + p.h * d > w + 1 || p.w * d + p.h * c > h + 1;
  });
}

/**
 * Where a layer sits in a shape. One placed there by hand stays; the others follow the ad's own shape: a layer that
 * covers the whole screen covers this one too, and the rest keep their size as far as it fits, and their place from
 * the nearest edge.
 */
export function placeIn(ad: Ad, layer: AdLayer, shape: AdShapeId): AdPlace {
  const own = layer.places?.[shape];
  if (own) return own;
  if (shape === ad.shape) return layer.place;
  const p = layer.place, [w1, h1] = shapeSize(ad.shape), [w2, h2] = shapeSize(shape);
  if (covers(p, [w1, h1])) {
    const mx = w2 / w1, my = h2 / h1;
    // A box or a gradient is stretched to the screen; a picture or a video keeps its form and loses its edges.
    if (layer.kind !== "picture" && layer.kind !== "video") return { ...p, x: p.x * mx, y: p.y * my, w: p.w * mx, h: p.h * my };
    const s = Math.max(w2 / p.w, h2 / p.h);
    return { ...p, x: w2 / 2, y: h2 / 2, w: p.w * s, h: p.h * s };
  }
  // As large as it was against the smaller side, but never wider or taller than the screen allows.
  const room = 0.94;
  const s = Math.min(Math.sqrt((w2 * h2) / (w1 * h1)), (w2 * room) / p.w, (h2 * room) / p.h);
  // A band of one color from edge to edge reaches the edges here too.
  const band = p.turn === 0 && (layer.kind === "box" || layer.kind === "gradient"), wide = band && spans(p.x, p.w, w1), tall = band && spans(p.y, p.h, h1);
  const w = wide ? (p.w * w2) / w1 : p.w * s, h = tall ? (p.h * h2) / h1 : p.h * s;
  return { x: wide ? (p.x * w2) / w1 : along(p.x, p.w, w1, w, w2, s), y: tall ? (p.y * h2) / h1 : along(p.y, p.h, h1, h, h2, s), w, h, turn: p.turn };
}
/** From one edge of the screen to the other. */
const spans = (at: number, size: number, screen: number) => at - size / 2 <= 1 && at + size / 2 >= screen - 1;
const covers = (p: AdPlace, [w, h]: Vec2) => p.turn === 0 && spans(p.x, p.w, w) && spans(p.y, p.h, h);
/** One axis: the gap to the nearer edge is kept, or the middle when it sits in the middle third. */
function along(c: number, size: number, from: number, newSize: number, to: number, s: number): number {
  const near = c - size / 2, far = from - (c + size / 2);
  let at: number;
  if (Math.abs(c - from / 2) < from / 12) at = to / 2 + (c - from / 2) * s;
  else if (near < far) at = near * s + newSize / 2;
  else at = to - far * s - newSize / 2;
  // One that hangs over an edge in the ad's own shape may do so here too.
  return near < 0 || far < 0 ? at : clamp(at, newSize / 2, Math.max(newSize / 2, to - newSize / 2));
}

// --- Shapes with a time of their own -------------------------------------------------------------------------------

export const timingOf = (l: AdTiming): AdTiming => ({ start: l.start, end: l.end, fadeIn: l.fadeIn, fadeOut: l.fadeOut, clips: l.clips });
export const lengthIn = (ad: Ad, shape: AdShapeId): number => ad.times?.[shape]?.length ?? ad.length;

/** The ad as it runs in one shape: every layer has that shape's times and clips, and nothing is left of the others'. */
export function adIn(ad: Ad, shape: AdShapeId): Ad {
  if (!ad.times) return ad;
  const { times, ...rest } = ad, t = times[shape];
  const layers = ad.layers.map(({ own, ...l }): AdLayer => {
    const mine = t && own?.[shape];
    // One made later follows the ad's own shape until it is changed here; what is there to the end is so here too.
    return mine ? { ...l, ...mine } : t && l.end >= ad.length - 0.001 ? { ...l, end: t.length } : l;
  });
  return { ...rest, ...t, layers };
}

/** Changes the ad as it runs in one shape. In a shape with its own time, times and clips change there only. */
export function changeIn(ad: Ad, shape: AdShapeId, make: (view: Ad) => void): void {
  if (!ad.times) return make(ad);
  const was = adIn(ad, shape), view = structuredClone(was), t = ad.times[shape];
  make(view);
  const { layers, length, loop, ...rest } = view, before = new Map(was.layers.map((l) => [l.id, JSON.stringify(timingOf(l))])), whole = new Map(ad.layers.map((l) => [l.id, l]));
  Object.assign(ad, rest);
  if (t) ad.times[shape] = { length, loop };
  else Object.assign(ad, { length, loop });
  ad.layers = layers.map((l) => {
    const own = whole.get(l.id) as (AdLayer & Record<string, unknown>) | undefined;
    if (!own) return l;
    const { start, end, fadeIn, fadeOut, clips, ...look } = l, timing: AdTiming = { start, end, fadeIn, fadeOut, clips };
    for (const k of Object.keys(own)) if (k !== "own" && !(k in l)) delete own[k];
    Object.assign(own, look);
    if (!t) Object.assign(own, timing);
    else if (JSON.stringify(timing) !== before.get(l.id)) own.own = { ...own.own, [shape]: timing };
    return own;
  });
}

/** Gives a shape its own time, which starts as what it has now, or takes it away again. */
export function setOwnTime(ad: Ad, shape: AdShapeId, on: boolean): void {
  if (on === !!ad.times?.[shape] || shape === ad.shape) return;
  if (on) {
    ad.times = { ...ad.times, [shape]: { length: ad.length, loop: ad.loop } };
    for (const l of ad.layers) l.own = { ...l.own, [shape]: structuredClone(timingOf(l)) };
    return;
  }
  delete ad.times![shape];
  if (!Object.keys(ad.times!).length) delete ad.times;
  for (const l of ad.layers) {
    delete l.own?.[shape];
    if (l.own && !Object.keys(l.own).length) delete l.own;
  }
}

// --- Timing -------------------------------------------------------------------------------------------------------

/** One stretch of a value: from t0 to t1, along part of an easing (u0 to u1), between two values. */
interface Stretch {
  t0: number;
  t1: number;
  from: readonly number[];
  to: readonly number[];
  ease: AdEase;
  u0: number;
  u1: number;
}

const Rest: Record<AdMoveKind, readonly number[]> = { slide: [0, 0], fade: [1], grow: [1, 1], turn: [0], slant: [0, 0], color: [1, 1, 1], wipe: [1], glitch: [0], light: [0], blur: [0] };
export const restOf = (kind: AdMoveKind, layer: Pick<AdLayer, "color">): readonly number[] => (kind === "color" ? layer.color.slice(0, 3).map((n) => n ?? 1) : Rest[kind]);
const numbers = (v: AdMove["to"], kind: AdMoveKind): readonly number[] => (typeof v === "number" ? [v] : (v as readonly number[]).slice(0, kind === "color" ? 3 : 2));

/**
 * The stretches of one kind of move over the ad's whole length, joined end to end. A clip starts from what the value is
 * at that moment, also when the clip before it is still running; the last seconds lead back to the start.
 */
function stretches(ad: Ad, layer: AdLayer, kind: AdMoveKind): Stretch[] | undefined {
  const clips = layer.clips.filter((c) => c.kind === kind && c.start < ad.length && c.end > c.start).sort((a, b) => a.start - b.start || a.end - b.end);
  if (!clips.length) return undefined;
  const rest = clips[0]!.from !== undefined ? numbers(clips[0]!.from, kind) : restOf(kind, layer);
  const out: Stretch[] = [];
  let now = rest, at = 0;
  const still = (until: number) => {
    if (until > at + 1e-6) out.push({ t0: at, t1: until, from: now, to: now, ease: "linear", u0: 0, u1: 1 });
    at = Math.max(at, until);
  };
  const back = ad.loop > 0 ? Math.max(0, ad.length - ad.loop) : ad.length;
  clips.forEach((c, i) => {
    const start = Math.max(0, c.start);
    if (start >= back) return;
    still(start);
    const end = Math.min(c.end, clips[i + 1] && clips[i + 1]!.start < back ? Math.max(clips[i + 1]!.start, start) : Infinity, back);
    if (end <= start) return;
    const s: Stretch = { t0: start, t1: end, from: c.from !== undefined ? numbers(c.from, kind) : now, to: numbers(c.to, kind), ease: c.ease, u0: 0, u1: (end - start) / (c.end - start) };
    out.push(s);
    now = valueIn(s, end);
    at = end;
  });
  still(back);
  if (back < ad.length) {
    // A light that has passed over does not pass back.
    const same = now.every((n, i) => Math.abs(n - rest[i]!) < 1e-6);
    out.push({ t0: back, t1: ad.length, from: now, to: rest, ease: same ? "linear" : kind === "light" ? "hold" : "smooth", u0: 0, u1: 1 });
  }
  return out;
}
const valueIn = (s: Stretch, t: number): number[] => {
  const e = eased(s.ease, s.t1 > s.t0 ? mix(s.u0, s.u1, clamp((t - s.t0) / (s.t1 - s.t0), 0, 1)) : s.u1);
  return s.from.map((f, i) => mix(f, s.to[i]!, e));
};
const valueAt = (list: readonly Stretch[], t: number): number[] => valueIn(list.find((s) => t < s.t1) ?? list[list.length - 1]!, t);

/** How much of a layer is there: 0 outside its bar, and rising and falling over its fades. */
function presence(ad: Ad, layer: AdLayer): Stretch[] {
  const start = clamp(layer.start, 0, ad.length), end = clamp(layer.end, start, ad.length);
  const fin = Math.min(layer.fadeIn, (end - start) / 2), fout = Math.min(layer.fadeOut, (end - start) / 2);
  const out: Stretch[] = [];
  const add = (t0: number, t1: number, from: number, to: number, ease: AdEase = "linear") => {
    if (t1 > t0 + 1e-6) out.push({ t0, t1, from: [from], to: [to], ease, u0: 0, u1: 1 });
  };
  add(0, start, 0, 0);
  add(start, start + fin, 0, 1, "smooth");
  add(start + fin, end - fout, 1, 1);
  add(end - fout, end, 1, 0, "smooth");
  add(end, ad.length, 0, 0);
  return out;
}

export interface LayerState {
  /** Moved by, in the shape's pixels. */
  dx: number;
  dy: number;
  scale: Vec2;
  turn: number;
  slant: Vec2;
  opacity: number;
  color: Rgb;
  wipe?: { amount: number; angle: number };
  glitch: number;
  light?: { amount: number; angle: number };
  blur: number;
}

/** A gradient has two colors and the game moves only one tint, so its colors stay as they are. */
const colorAt = (layer: AdLayer, v: (kind: AdMoveKind) => readonly number[]) => (layer.kind === "gradient" ? restOf("color", layer) : v("color"));

/** What a layer looks like at a moment, for the editor's picture. The ad and the layer as `adIn` gives them. */
export function layerAt(ad: Ad, layer: AdLayer, shape: AdShapeId, t: number): LayerState {
  const [w, h] = shapeSize(shape);
  const v = (kind: AdMoveKind) => {
    const s = stretches(ad, layer, kind);
    return s ? valueAt(s, t) : restOf(kind, layer);
  };
  const slide = v("slide"), grow = v("grow"), slant = v("slant"), color = colorAt(layer, v);
  const angle = (kind: "wipe" | "light") => (layer.clips.find((c) => c.kind === kind) as { angle?: number } | undefined)?.angle ?? 0;
  const has = (kind: AdMoveKind) => layer.clips.some((c) => c.kind === kind);
  return {
    dx: slide[0]! * w,
    dy: slide[1]! * h,
    scale: [grow[0]!, grow[1]!],
    turn: v("turn")[0]!,
    slant: [slant[0]!, slant[1]!],
    opacity: layer.opacity * v("fade")[0]! * valueAt(presence(ad, layer), t)[0]!,
    color: [color[0]!, color[1]!, color[2]!],
    glitch: v("glitch")[0]!,
    blur: v("blur")[0]!,
    ...(has("wipe") ? { wipe: { amount: v("wipe")[0]!, angle: angle("wipe") } } : {}),
    ...(has("light") ? { light: { amount: v("light")[0]!, angle: angle("light") } } : {}),
  };
}

// --- The game's files ---------------------------------------------------------------------------------------------

/** Straight pieces a curve is cut into where the game has no easing for it: a clip cut short, or two fades at once. */
const Pieces = 16;

/** One value's steps, joined end to end from 0, so nothing is left over from the round before. */
function steps<T>(list: readonly Stretch[], make: (from: readonly number[], to: readonly number[], at: { start: number; duration: number; mode: InkMode; curve: InkCurve }) => T): T[] {
  const out: T[] = [];
  for (const s of list) {
    const whole = s.u0 === 0 && s.u1 > 0.999;
    if (s.ease === "hold") {
      // The game has no hold: the value stays, then turns over in a blink.
      const blink = Math.min(0.01, (s.t1 - s.t0) / 2), at = whole ? s.t1 - blink : s.t1;
      out.push(make(s.from, s.from, { start: s.t0, duration: at - s.t0, ...Eases.linear }));
      if (whole) out.push(make(s.from, s.to, { start: at, duration: blink, ...Eases.linear }));
    } else if (whole || s.ease === "linear") {
      out.push(make(whole ? s.from : valueIn(s, s.t0), whole ? s.to : valueIn(s, s.t1), { start: s.t0, duration: s.t1 - s.t0, ...Eases[s.ease] }));
    } else {
      for (let i = 0; i < Pieces; i++) {
        const a = mix(s.t0, s.t1, i / Pieces), b = mix(s.t0, s.t1, (i + 1) / Pieces);
        out.push(make(valueIn(s, a), valueIn(s, b), { start: a, duration: b - a, ...Eases.linear }));
      }
    }
  }
  return out;
}

/** Two values that multiply, as one: the easing is kept where only one of them moves. */
function times(a: readonly Stretch[], b: readonly Stretch[]): Stretch[] {
  const cuts = [...new Set([...a, ...b].flatMap((s) => [s.t0, s.t1]).map((n) => Math.round(n * 1e5) / 1e5))].sort((x, y) => x - y);
  const out: Stretch[] = [];
  const moves = (s: Stretch) => Math.abs(s.from[0]! - s.to[0]!) > 1e-6;
  for (let i = 0; i + 1 < cuts.length; i++) {
    const t0 = cuts[i]!, t1 = cuts[i + 1]!, m = (t0 + t1) / 2;
    if (t1 - t0 < 1e-4) continue;
    const sa = a.find((s) => m >= s.t0 && m < s.t1), sb = b.find((s) => m >= s.t0 && m < s.t1);
    if (!sa || !sb) continue;
    if (moves(sa) && moves(sb)) {
      for (let k = 0; k < Pieces; k++) {
        const x = mix(t0, t1, k / Pieces), y = mix(t0, t1, (k + 1) / Pieces);
        out.push({ t0: x, t1: y, from: [valueIn(sa, x)[0]! * valueIn(sb, x)[0]!], to: [valueIn(sa, y)[0]! * valueIn(sb, y)[0]!], ease: "linear", u0: 0, u1: 1 });
      }
      continue;
    }
    const s = moves(sb) ? sb : sa, by = moves(sb) ? valueIn(sa, m)[0]! : valueIn(sb, m)[0]!;
    // Cut where the other one has an end: the same easing, from where this piece begins in it.
    const u = (t: number) => mix(s.u0, s.u1, (t - s.t0) / (s.t1 - s.t0));
    const whole = Math.abs(t0 - s.t0) < 1e-4 && Math.abs(t1 - s.t1) < 1e-4;
    out.push({ t0, t1, from: s.from.map((n) => n * by), to: s.to.map((n) => n * by), ease: s.ease, u0: whole ? s.u0 : u(t0), u1: whole ? s.u1 : u(t1) });
  }
  return out;
}

export interface AdPictures {
  atlas: string;
  /** The part of the sheet that holds a picture. */
  part(file: string): string;
  /** A video layer's file in the game. */
  video?(layer: AdLayer): string;
}
/** Whether a video starts again before its bar ends. One that ends a moment early stands on its last picture. */
export const repeats = (l: { long: number; start: number; end: number }): boolean => l.end - l.start > l.long + 0.1;

/** The names of an ad's things in the game's files. */
export const adItem = (id: string, shape: AdShapeId) => `${id}_${shape}`;
const effectName = (kind: string) => `${kind}_0`;

/** One shape of an ad, as the game's library item and its animation. */
export function adShape(whole: Ad, id: string, shape: AdShapeId, pictures: AdPictures): { item: InkItem; sequence: InkSequence } {
  const size = shapeSize(shape), ad = adIn(whole, shape);
  const layers = ad.layers.filter((l) => !l.hidden && !l.not?.includes(shape));
  const targets: InkSequence["targets"] = [];
  const nodes = layers.map((l, index): InkNode => {
    const p = placeIn(ad, l, shape), first = layerAt(ad, l, shape, 0);
    const of = (kind: AdMoveKind) => stretches(ad, l, kind);
    const list: InkStep[] = [];
    const slide = of("slide"), grow = of("grow"), turn = of("turn"), slant = of("slant"), color = l.kind === "gradient" ? undefined : of("color"), fade = of("fade"), there = presence(ad, l);
    const v2 = (v: readonly number[]): Vec2 => [v[0]!, v[1]!];
    if (slide) list.push(...steps(slide, (from, to, at): InkStep => ({ what: "Translation", from: [from[0]! * size[0], from[1]! * size[1]], to: [to[0]! * size[0], to[1]! * size[1]], ...at })));
    if (grow) list.push(...steps(grow, (from, to, at): InkStep => ({ what: "Scale", from: v2(from), to: v2(to), ...at })));
    if (turn) list.push(...steps(turn, (from, to, at): InkStep => ({ what: "Rotation", from: p.turn + from[0]!, to: p.turn + to[0]!, ...at })));
    if (slant) list.push(...steps(slant, (from, to, at): InkStep => ({ what: "Shear", from: v2(from), to: v2(to), ...at })));
    if (color) list.push(...steps(color, (from, to, at): InkStep => ({ what: "Color", from: [from[0]!, from[1]!, from[2]!], to: [to[0]!, to[1]!, to[2]!], ...at })));
    const shown = fade ? times(there, fade) : there;
    if (fade || shown.length > 1) list.push(...steps(shown, (from, to, at): InkStep => ({ what: "Transparency", from: from[0]! * l.opacity, to: to[0]! * l.opacity, ...at })));
    // One effect of a kind on a layer, so all its clips run at one angle: the first one's.
    const effects: InkEffect[] = [];
    const effect = (kind: "wipe" | "glitch" | "light" | "blur", type: InkEffect["type"], param: string, made: InkEffect, game = (v: number) => v) => {
      const s = of(kind);
      if (!s) return;
      effects.push(made);
      list.push(...steps(s, (from, to, at): InkStep => ({ what: "Effect", effect: type, name: made.name, param, from: game(from[0]!), to: game(to[0]!), ...at })));
    };
    const wipe = first.wipe ?? { angle: 0, amount: 1 };
    effect("wipe", "LinearWipe", "transition", { type: "LinearWipe", name: effectName("LinearWipe"), angle: wipe.angle, transition: wipeValue(wipe.amount, wipe.angle) }, (v) => wipeValue(v, wipe.angle));
    effect("glitch", "Glitch", "intensity", { type: "Glitch", name: effectName("Glitch"), intensity: first.glitch, size: [p.w, p.h] });
    effect("light", "LightSweep", "positionX", { type: "LightSweep", name: effectName("LightSweep"), angle: first.light?.angle ?? 0, width: 0.3, intensity: 1, position: [first.light?.amount ?? 0, 0.5] });
    effect("blur", "BoxBlur", "intensity", { type: "BoxBlur", name: effectName("BoxBlur"), intensity: first.blur, dimension: "Horizontal" });
    if (l.kind === "video") list.push({ what: "Video", silent: true, start: l.start, duration: repeats(l) ? l.end - l.start : Math.min(l.long, l.end - l.start), ...Eases.linear });
    if (list.length) targets.push({ path: [index], steps: list });
    const base = { name: l.name || l.id, x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h, rotation: p.turn, opacity: first.opacity, tint: first.color, effects };
    switch (l.kind) {
      case "picture":
        return { ...base, kind: "image", atlas: pictures.atlas, part: pictures.part(l.file) };
      case "video":
        return { ...base, kind: "video", video: pictures.video?.(l) ?? "", loop: repeats(l) };
      case "text":
        // The letters grow with the layer's place, which follows the shape.
        return { ...base, kind: "text", text: l.text, font: l.font, style: l.style, size: (l.size * p.h) / l.place.h, align: l.align, ...(l.tracking ? { tracking: l.tracking } : {}) };
      case "box":
        return { ...base, kind: "rectangle" };
      case "gradient":
        return { ...base, kind: "gradient", from: first.color, to: l.to, angle: l.angle, tint: [1, 1, 1] };
    }
  });
  nodes.push({ kind: "rectangle", name: "background", x: 0, y: 0, w: size[0], h: size[1], tint: ad.background });
  const animation = `${adItem(id, shape)}_animation`;
  // Something must run for the whole length, or the round would end with the last move.
  targets.push({ path: [nodes.length - 1], steps: [{ what: "Transparency", from: 1, to: 1, start: 0, duration: ad.length, ...Eases.linear }] });
  return { item: { name: adItem(id, shape), size, children: nodes, advert: { animation, light: ad.light } }, sequence: { name: animation, targets } };
}

const Fonts = "base\\gameplay\\gui\\fonts\\";
/** The game's fonts an ad can use, with the styles each file has (read from game 2.5). */
export const AdFonts = [
  { path: `${Fonts}raj\\raj.inkfontfamily`, label: "Rajdhani", styles: ["Regular", "Medium", "Semi-Bold", "Bold"] },
  { path: `${Fonts}orbitron\\orbitron.inkfontfamily`, label: "Orbitron", styles: ["Regular", "Medium", "Bold", "Black"] },
  { path: `${Fonts}industry\\industry.inkfontfamily`, label: "Industry", styles: ["Demi"] },
  { path: `${Fonts}blender\\blender.inkfontfamily`, label: "Blender", styles: ["Book", "Book Italic", "Bold", "Bold Italic"] },
  { path: `${Fonts}arame\\arame.inkfontfamily`, label: "Arame", styles: ["Regular", "Bold"] },
  { path: `${Fonts}digital_readout\\digitalreadout.inkfontfamily`, label: "Digital Readout", styles: ["Regular"] },
  { path: `${Fonts}arial\\arial.inkfontfamily`, label: "Arial", styles: ["Regular", "Bold"] },
  { path: `${Fonts}foreign\\russian\\raj_rus.inkfontfamily`, label: "Rajdhani Cyrillic", styles: ["Medium", "Semi-Bold"] },
  { path: `${Fonts}foreign\\japanese\\mgenplus\\mgenplus.inkfontfamily`, label: "Mgen+ (Japanese)", styles: ["Light", "Regular", "Medium", "Semi-Bold", "Bold", "Heavy"] },
] as const;

/** The districts whose screens draw from a list of ads, by the game's own names. */
export const AdGroups = [
  { id: "Adverts.Kabuki", label: "Kabuki" },
  { id: "Adverts.LittleChina", label: "Little China" },
  { id: "Adverts.NorthIndustrial", label: "Northside" },
  { id: "Adverts.ArasakaWF", label: "Arasaka Waterfront" },
  { id: "Adverts.CityCenter", label: "City Center" },
  { id: "Adverts.JapanTown", label: "Japantown" },
  { id: "Adverts.CharterHill", label: "Charter Hill" },
  { id: "Adverts.NorthOak", label: "North Oak" },
  { id: "Adverts.Glen", label: "The Glen" },
  { id: "Adverts.VistaDelRay", label: "Vista Del Rey" },
  { id: "Adverts.WellSpring", label: "Wellsprings" },
  { id: "Adverts.Rancho", label: "Rancho Coronado" },
  { id: "Adverts.SantoDomingo", label: "Santo Domingo" },
  { id: "Adverts.PacificaCV_WWE", label: "Pacifica" },
  { id: "Adverts.BadLand", label: "Badlands" },
  { id: "Adverts.Spaceport", label: "Spaceport" },
  { id: "Adverts.AllAdvertisements", label: "Screens with no district" },
] as const;

/**
 * The TweakXL file that brings an ad into the city: its records, the groups it joins, and the ads of the game it takes the
 * place of. Those keep their record, which then names our drawing, so a screen that asks for one by name shows it too.
 */
export function adTweak(o: { id: string; library: string; shapes: readonly AdShapeId[]; groups: readonly string[]; instead?: readonly { id: string; shapes: readonly AdShapeId[] }[] }): string {
  const drawing = (shapes: readonly AdShapeId[]) => [`  resource: ${o.library}`, "  definitions:", ...shapes.map((s) => `    - Adverts.${adItem(o.id, s)}`), ""];
  const lines = [`Adverts.${o.id}:`, "  $type: gamedataAdvertisement_Record", ...drawing(o.shapes)];
  for (const s of o.shapes) lines.push(`Adverts.${adItem(o.id, s)}:`, "  $type: gamedataAdvertisementFormatDef_Record", `  format: Format_${s}`, `  libraryName: ${adItem(o.id, s)}`, "");
  for (const g of o.groups) lines.push(`${g}.advertisements:`, `  - !append Adverts.${o.id}`, "");
  for (const r of o.instead ?? []) lines.push(`${r.id}:`, ...drawing(r.shapes));
  return lines.join("\n");
}
