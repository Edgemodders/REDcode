// Plays the animations of the game's interface files (.inkanim) on their widgets: at any moment, what the game shows. Used
// for the game's own ads and for the ones made here (docs/design/ad-editor.md). No imports of Node.

import type { InkMargin, InkPoint } from "./inkLayout";
import type { InkCurve, InkMode, InkStep, Vec2 } from "./inkWrite";

type Json = Record<string, unknown>;
interface Timed {
  start: number;
  duration: number;
  mode: InkMode;
  curve: InkCurve;
}
/**
 * A wipe hides its layer on one side of a line. At 0 degrees the line goes down the layer's box, at 90 to the right, and
 * its value runs from 0, at the edge it starts from, to 1, at the opposite one, whatever the angle. What lies ahead of it
 * shows; from 180 degrees up it is named from the other end, and what lies behind it shows. Worked out from the game's own
 * ads (2026-12-31): every slanted wipe runs from 0 to 1, and the cut letters of the combat cab's ad only fit so.
 */
export const wipeTurned = (angle: number): boolean => ((angle % 360) + 360) % 360 >= 180;

/** Where a wipe's line goes, and where a gradient runs to, in a picture whose y goes down: 0 degrees down, 90 to the right. */
export const inkDown = (angle: number): [number, number] => [Math.sin((angle * Math.PI) / 180), Math.cos((angle * Math.PI) / 180)];

/** A step, with the few more kinds the game's own files have. */
export type PlayStep = InkStep | (Timed & ({ what: "Anchor" | "Pivot"; from: Vec2; to: Vec2 } | { what: "Margin"; from: readonly number[]; to: readonly number[] }));
export interface PlaySequence {
  name: string;
  /** `toggles`: when the widget is hidden, or shown again. */
  targets: { path: number[]; steps: PlayStep[]; toggles?: number[] }[];
  /** A moment the ad's makers marked, at which it is all there. */
  still?: number;
}

const Curves: Record<InkCurve, (t: number) => number> = {
  Linear: (t) => t,
  Quadratic: (t) => t * t,
  Qubic: (t) => t ** 3,
  Quartic: (t) => t ** 4,
  Quintic: (t) => t ** 5,
  Sinusoidal: (t) => 1 - Math.cos((t * Math.PI) / 2),
  Exponential: (t) => (t <= 0 ? 0 : 2 ** (10 * (t - 1))),
  Circular: (t) => 1 - Math.sqrt(Math.max(0, 1 - t * t)),
  Back: (t) => t * t * (2.70158 * t - 1.70158),
  Elastic: (t) => (t <= 0 || t >= 1 ? t : -(2 ** (10 * (t - 1))) * Math.sin(((t - 1.075) * 2 * Math.PI) / 0.3)),
};
/** How far a step is at `t` of its time. Each curve is written as it starts; the modes turn it around. */
export function inkEase(mode: InkMode, curve: InkCurve, t: number): number {
  const f = Curves[curve] ?? Curves.Linear;
  t = Math.max(0, Math.min(1, t));
  const out = (x: number) => 1 - f(1 - x);
  switch (mode) {
    case "EasyIn":
      return f(t);
    case "EasyOut":
      return out(t);
    case "EasyInOut":
      return t < 0.5 ? f(2 * t) / 2 : 0.5 + out(2 * t - 1) / 2;
    case "EasyOutIn":
      return t < 0.5 ? out(2 * t) / 2 : 0.5 + f(2 * t - 1) / 2;
  }
}

export const lengthOf = (s: PlaySequence): number => Math.max(0, ...s.targets.flatMap((t) => [...t.steps.map((x) => x.start + x.duration), ...(t.toggles ?? [])]));

export const childrenOf = (widget: Json): Json[] => {
  const list = (widget.children as Json | undefined) ?? {};
  return (((list.Data as Json | undefined) ?? list).children as Json[] | undefined)?.map((c) => (c.Data as Json | undefined) ?? c) ?? [];
};
/** A widget by its place in its parents' lists, from the root. */
export const widgetAt = (root: Json, path: readonly number[]): Json | undefined => path.reduce<Json | undefined>((w, i) => (w ? childrenOf(w)[i] : undefined), root);

/** One value of a widget and the steps that move it, by their start. */
interface Track {
  steps: { start: number; duration: number; mode: InkMode; curve: InkCurve; from: number[]; to: number[] }[];
  set(v: number[]): void;
}

/** A widget tree with its animation: `at` puts every moved value where it is at a moment. */
export class InkPlay {
  readonly length: number;
  private readonly tracks: Track[] = [];
  private readonly toggles: { widget: Json; times: number[]; first: boolean }[] = [];

  constructor(root: Json, sequence: PlaySequence | undefined) {
    this.length = sequence ? lengthOf(sequence) : 0;
    for (const t of sequence?.targets ?? []) {
      const widget = widgetAt(root, t.path);
      if (!widget) continue;
      if (t.toggles?.length) this.toggles.push({ widget, times: t.toggles, first: !!widget.visible });
      const by = new Map<string, Track>();
      for (const s of t.steps) {
        if (s.what === "Video") continue;
        const key = s.what === "Effect" ? `${s.name}.${s.param}` : s.what;
        let track = by.get(key);
        if (!track) {
          const set = setter(widget, s);
          if (!set) continue;
          by.set(key, (track = { steps: [], set }));
          this.tracks.push(track);
        }
        const flat = (v: number | readonly (number | undefined)[]): number[] => (typeof v === "number" ? [v] : v.map((n) => n ?? 1));
        track.steps.push({ start: s.start, duration: s.duration, mode: s.mode, curve: s.curve, from: flat(s.from), to: flat(s.to) });
      }
      for (const track of by.values()) track.steps.sort((a, b) => a.start - b.start);
    }
  }

  /**
   * Before a value's first step it is what that step starts from, not what the file says: only so do the game's own ads
   * begin and go round without a flash (measured on 1,604 fades, 2026-12-31). After a step it stays where the step ended.
   */
  at(t: number): void {
    for (const { steps, set } of this.tracks) {
      let s = steps[0]!;
      for (const n of steps) if (n.start <= t + 1e-6) s = n;
      const e = inkEase(s.mode, s.curve, s.duration > 0 ? (t - s.start) / s.duration : t >= s.start ? 1 : 0);
      set(s.from.map((a, i) => a + ((s.to[i] ?? a) - a) * e));
    }
    for (const g of this.toggles) g.widget.visible = g.times.filter((x) => x <= t).length % 2 ? !g.first : g.first;
  }
}

function setter(w: Json, s: PlayStep): ((v: number[]) => void) | undefined {
  const point = (p: InkPoint | undefined) => p && ((v: number[]) => Object.assign(p, { X: v[0], Y: v[1] }));
  const turn = w.renderTransform as { rotation: number; scale: InkPoint; shear: InkPoint; translation: InkPoint } | undefined;
  const layout = w.layout as { anchorPoint: InkPoint; margin: InkMargin } | undefined;
  switch (s.what) {
    case "Transparency":
      return (v) => (w.opacity = v[0]);
    case "Rotation":
      return turn && ((v) => (turn.rotation = v[0]!));
    case "Translation":
      return point(turn?.translation);
    case "Scale":
      return point(turn?.scale);
    case "Shear":
      return point(turn?.shear);
    case "Size":
      return point(w.size as InkPoint | undefined);
    case "Anchor":
      return point(layout?.anchorPoint);
    case "Pivot":
      return point(w.renderTransformPivot as InkPoint | undefined);
    case "Color":
      return (v) => (w.tintColor = { Red: v[0], Green: v[1], Blue: v[2], Alpha: v[3] ?? 1 });
    case "Margin":
      return layout && ((v) => (layout.margin = { left: v[0]!, top: v[1]!, right: v[2]!, bottom: v[3]! }));
    case "Effect": {
      const all = ((w.effects as Json[] | undefined) ?? []).filter(Boolean).map((e) => (e.Data as Json | undefined) ?? e);
      const plain = (v: unknown) => (v && typeof v === "object" ? (v as Json).$value : v);
      const e = all.find((x) => plain(x.effectName) === s.name && x.$type === `ink${s.effect}Effect`);
      return e && s.param in e ? (v) => (e[s.param] = v[0]) : undefined;
    }
    default:
      return undefined;
  }
}
