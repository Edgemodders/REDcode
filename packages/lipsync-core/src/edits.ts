// Changes to a line's lips by hand (docs/design/made-lines.md, W5), kept as steps over the lips as they were made:
// a stretch of a lane made stronger or weaker, moved in time or smoothed, and one curve pulled up or down. The steps
// are worked out again from the start each time, so any of them can be taken back. No Node here: the Lip Sync tab's
// page runs it too, for every move of a slider.

/** What a step needs of a clip (lines.ts's LipsyncClip; not imported, as that file is Node's). */
interface EditTrack {
  name: string;
  group: string;
  part: string;
  keys: number[];
  min: number;
  max: number;
}
interface EditClip {
  seconds: number;
  fps: number;
  tracks: EditTrack[];
}

/** The lanes a step can name, in place of single poses: the tab's own. `rest` is the throat, the neck and the like. */
export const LipLanes = ["jaw", "lips", "tongue", "brow", "eye", "rest"] as const;

export type LipEditKind = "strength" | "time" | "smooth" | "pull";

export interface LipEdit {
  kind: LipEditKind;
  /** Lanes (LipLanes), or poses by name without LipsyncPoseOutput, such as `jaw_mid_open`. */
  on: string[];
  /** The stretch, in seconds. A step fades in and out just outside it. */
  from: number;
  to: number;
  /** strength: times this, 0 to 3. time: seconds later (or earlier, negative), up to 0.3. smooth: seconds, up to
   *  0.2. pull: added at `at`, -1 to 1, falling to nothing at the stretch's ends. */
  amount: number;
  /** pull only: where it was grabbed. */
  at?: number;
}

const Limits: Record<LipEditKind, [number, number]> = { strength: [0, 3], time: [-0.3, 0.3], smooth: [0, 0.2], pull: [-1, 1] };
const MaxEdits = 200;

/** The steps in what a record or a page holds: anything that is not one is left out, and amounts are kept in range. */
export function readLipEdits(x: unknown): LipEdit[] {
  if (!Array.isArray(x)) return [];
  return x.slice(0, MaxEdits).flatMap((e: any): LipEdit[] => {
    const limits = typeof e?.kind === "string" && Object.prototype.hasOwnProperty.call(Limits, e.kind) ? Limits[e.kind as LipEditKind] : undefined;
    const on = Array.isArray(e?.on) ? e.on.filter((n: unknown) => typeof n === "string" && /^\w{1,80}$/.test(n)).slice(0, 100) : [];
    if (!limits || !on.length || ![e.from, e.to, e.amount].every(Number.isFinite) || e.to <= e.from) return [];
    const edit: LipEdit = { kind: e.kind, on, from: e.from, to: e.to, amount: Math.min(limits[1], Math.max(limits[0], e.amount)) };
    if (e.kind === "pull") {
      if (!Number.isFinite(e.at) || e.at < e.from || e.at > e.to) return [];
      edit.at = e.at;
    }
    return [edit];
  });
}

const poseOf = (t: EditTrack) => t.name.replace(/LipsyncPoseOutput$/, "");

/** The lane a lip sync track is drawn in, or nothing for the game's other tracks (envelopes, overrides). */
export function laneOf(t: Pick<EditTrack, "group" | "part">): (typeof LipLanes)[number] | undefined {
  if (t.group !== "lipsync") return undefined;
  return (["jaw", "lips", "tongue", "brow", "eye"] as const).find((l) => l === t.part) ?? "rest";
}

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** Lips with the steps over them. The clip given stays as it is. */
export function editLips<C extends EditClip>(clip: C, edits: readonly LipEdit[] | undefined): C {
  if (!edits?.length) return clip;
  const fps = clip.fps > 0 ? clip.fps : 30;
  const count = Math.floor(clip.seconds * fps + 1e-6) + 1;
  const tracks = clip.tracks.map((t) => {
    const lane = laneOf(t);
    const mine = edits.filter((e) => e.on.includes(poseOf(t)) || (lane && e.on.includes(lane)));
    if (!mine.length || !t.keys.length) return t;
    // On the game's frames, walking the keys once.
    let k = 0;
    let values = Array.from({ length: count }, (_, f) => {
      const s = f / fps;
      while (k + 2 < t.keys.length && t.keys[k + 2] <= s) k += 2;
      if (s <= t.keys[k] || k + 2 >= t.keys.length) return t.keys[k + 1];
      return t.keys[k + 1] + ((t.keys[k + 3] - t.keys[k + 1]) * (s - t.keys[k])) / (t.keys[k + 2] - t.keys[k]);
    });
    // A pose goes from 0 to 1; one that already went further may go as far as it did.
    const lo = Math.min(0, ...values);
    const hi = Math.max(1, ...values);
    const clamp = (v: number) => Math.min(hi, Math.max(lo, v));
    for (const e of mine) values = applied(values, e, fps).map(clamp);
    return { ...t, keys: values.flatMap((v, f) => [f / fps, v]), min: Math.min(0, ...values), max: Math.max(0, ...values) };
  });
  return { ...clip, tracks };
}

function applied(values: number[], e: LipEdit, fps: number): number[] {
  // How much of the step a moment gets: all of it inside the stretch, less over `fade` seconds outside it.
  const share = (s: number, fade: number) => ease((s - e.from) / fade + 1) * ease((e.to - s) / fade + 1);
  if (e.kind === "strength") return values.map((v, f) => v * (1 + (e.amount - 1) * share(f / fps, 0.07)));
  if (e.kind === "pull") {
    const at = e.at ?? (e.from + e.to) / 2;
    return values.map((v, f) => {
      const s = f / fps;
      const reach = s < at ? at - e.from : e.to - at;
      return v + e.amount * (reach > 0 ? ease(1 - Math.abs(s - at) / reach) : s === at ? 1 : 0);
    });
  }
  if (e.kind === "time") {
    // A fade long enough that time never runs backwards on the way in and out.
    const fade = Math.max(0.07, 1.7 * Math.abs(e.amount));
    return values.map((_, f) => {
      const x = Math.min(values.length - 1, Math.max(0, f - e.amount * share(f / fps, fade) * fps));
      const i = Math.floor(x);
      return i + 1 < values.length ? values[i] + (values[i + 1] - values[i]) * (x - i) : values[i];
    });
  }
  const sigma = e.amount * fps;
  if (sigma < 0.05) return values;
  const reach = Math.ceil(sigma * 3);
  const weights = Array.from({ length: 2 * reach + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * sigma * sigma)));
  const whole = weights.reduce((a, b) => a + b, 0);
  return values.map((v, f) => {
    const w = share(f / fps, 0.07);
    if (!w) return v;
    let sum = 0;
    weights.forEach((g, i) => (sum += g * values[Math.min(values.length - 1, Math.max(0, f + i - reach))]));
    return v + (sum / whole - v) * w;
  });
}
