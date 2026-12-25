// The Camera track (the owner, 2026-12-06; docs/design/animation-timeline.md, the Camera track): a track of its own
// whose blocks move V's first person camera only, never the body. Its blocks are moves on `{ camera: true }`:
// - Look: keys of a look (yaw, pitch, roll in degrees; + yaw to the left, + pitch up) and a place (right, up, forward
//   in metres along the view's own axes), each a change from the camera as made, eased between keys;
// - Follow Head: `follow: { amount, smooth }`: the camera takes `amount` of the head's turn and place, its moves
//   averaged over `smooth` seconds, with a Look's keys on top.
// Blends on the track ease from the camera as it was at the blend's start into the camera after it (the block under
// it, or the block that starts where it ends). With no block the
// camera is as the clip made it: held on the chest (V's control rig). The camera is the group
// Torso_fppCamera_Control_GRP, whose Aim and Target joints are held under it; a look turns it about the eye.
// No Node imports: the page's Eyes view runs the same.
import { add, lerp, qrot, slerp, sub, type V } from "./pose";
import { lookTurn, type HeadView } from "./controls";
import type { MoveKey, TimelineStep, Transition } from "./timeline";

/**
 * Where the game turns V's camera group: about a point 20 cm along its parent's (Torso_Chest_Control_GRP's) +Y in the
 * export's axes (the game's +Z), not about the group's own origin. Measured by the camera composition probe in the
 * game (2026-12-14, REDcode docs/testing.md): the game shows a clip's group at `t + (I − R) p`, which fits all five
 * probe clips to 0.00 cm. Before this, a look turned about the eye in REDcode moved the eye about 16 cm in the game.
 */
export const CameraPivot: V = [0, 0.2, 0];

/** The camera group's place as the game shows it, from its place in a clip (local turn r, local place p). */
export const shownCameraPlace = (r: V, p: V): V => add(p, sub(CameraPivot, qrot(r, CameraPivot)));

/** The camera group's place to write in a clip, so that the game shows it at p (local turn r). */
export const clipCameraPlace = (r: V, p: V): V => sub(p, sub(CameraPivot, qrot(r, CameraPivot)));

type Move = Extract<TimelineStep, { step: "move" }>;
type Blend = Extract<TimelineStep, { step: "blend" }>;

/** The camera group's local turn and place, under its parent. */
export interface CamPose {
  r: V;
  p: V;
}

export interface CameraBlock {
  start: number;
  length: number;
  keys: MoveKey[];
  ease?: Transition | Transition[];
  follow?: { amount: number; smooth?: number };
}

export interface CameraPlan {
  blocks: CameraBlock[];
  blends: { start: number; length: number; ease?: Transition }[];
}

/** A look and a place at a moment of a block. */
export interface CamLook {
  yaw: number;
  pitch: number;
  roll: number;
  right: number;
  up: number;
  forward: number;
}

const Zero: CamLook = { yaw: 0, pitch: 0, roll: 0, right: 0, up: 0, forward: 0 };

/** The tracks marked as the Camera track. */
export const cameraTracks = (steps: { step: string }[]): Set<number> =>
  new Set(steps.filter((s): s is Extract<TimelineStep, { step: "track" }> => s.step === "track" && !!(s as { camera?: boolean }).camera).map((s) => s.track));

/** Whether a step belongs to the Camera track (a block or a blend on it, or a move on the camera anywhere). */
export function isCameraStep(s: { step: string }, tracks: Set<number>): boolean {
  if (s.step === "move" && "camera" in ((s as Move).on ?? {})) return true;
  if ((s.step === "move" || s.step === "blend" || s.step === "anim") && tracks.has((s as { track?: number }).track ?? -1)) return true;
  return false;
}

/** The Camera track's blocks and blends, from a clip's steps; undefined when it has none. */
export function cameraPlan(steps: { step: string }[]): CameraPlan | undefined {
  const tracks = cameraTracks(steps);
  const off = new Set(steps.filter((s): s is Extract<TimelineStep, { step: "track" }> => s.step === "track" && !!(s as { off?: boolean }).off).map((s) => s.track));
  const blocks: CameraBlock[] = [];
  const blends: CameraPlan["blends"] = [];
  for (const s of steps) {
    if (!isCameraStep(s, tracks) || off.has((s as { track?: number }).track ?? -1)) continue;
    if (s.step === "move") {
      const m = s as Move & { follow?: CameraBlock["follow"] };
      blocks.push({ start: m.start, length: m.length, keys: m.keys ?? [], ease: m.ease, ...(m.follow ? { follow: m.follow } : {}) });
    } else if (s.step === "blend") {
      const b = s as Blend;
      blends.push({ start: b.start, length: b.length, ease: b.ease });
    }
  }
  if (!blocks.length) return undefined;
  blocks.sort((a, b) => a.start - b.start);
  return { blocks, blends };
}

const turnOf = (k: MoveKey) => (k.turn && !Array.isArray(k.turn) ? k.turn : {});
const placeOf = (k: MoveKey) => (k.place && !Array.isArray(k.place) ? k.place : {});
const lookOf = (k: MoveKey): CamLook => {
  const t = turnOf(k);
  const p = placeOf(k);
  return { yaw: t.yaw ?? 0, pitch: t.pitch ?? 0, roll: t.roll ?? 0, right: p.right ?? 0, up: p.up ?? 0, forward: p.forward ?? 0 };
};
const easeBy = (kind: Transition | undefined, u: number) => {
  if (kind === "linear") return u;
  if (kind === "hold") return u < 1 ? 0 : 1;
  if (kind === "in") return u * u;
  if (kind === "out") return 1 - (1 - u) * (1 - u);
  return u * u * (3 - 2 * u);
};

/** A block's look at t seconds from its start: from the camera as made (no change) to the first key, then key to key. */
export function cameraLookAt(block: CameraBlock, t: number): CamLook {
  const keys = [...block.keys].sort((a, b) => a.at - b.at);
  if (!keys.length) return Zero;
  const points = keys[0].at > 1e-6 ? [{ at: 0, look: Zero }, ...keys.map((k) => ({ at: k.at, look: lookOf(k) }))] : keys.map((k) => ({ at: k.at, look: lookOf(k) }));
  if (t <= points[0].at) return points[0].look;
  const last = points[points.length - 1];
  if (t >= last.at) return last.look;
  const i = points.findIndex((p) => p.at > t);
  const a = points[i - 1];
  const b = points[i];
  const kind = Array.isArray(block.ease) ? block.ease[Math.min(i - 1, block.ease.length - 1)] : block.ease;
  const u = easeBy(kind, (t - a.at) / (b.at - a.at || 1));
  const mix = (k: keyof CamLook) => a.look[k] + (b.look[k] - a.look[k]) * u;
  return { yaw: mix("yaw"), pitch: mix("pitch"), roll: mix("roll"), right: mix("right"), up: mix("up"), forward: mix("forward") };
}

/**
 * The look the plan shows at t, its blends worked in: what a drag in Eyes starts from, so a key on an ease in or out
 * lands where the view was. A block's Follow Head is not in it.
 */
export function cameraLookShown(plan: CameraPlan, t: number): CamLook {
  const raw = (at: number): CamLook => {
    const b = cameraBlockAt(plan, at);
    return b ? cameraLookAt(b, at - b.start) : Zero;
  };
  const blend = plan.blends.find((b) => t >= b.start - 1e-6 && t < b.start + b.length);
  if (!blend || blend.length <= 0) return raw(t);
  const from = raw(blend.start - 1 / 60);
  const to = cameraBlockAt(plan, t) ? raw(t) : raw(blend.start + blend.length);
  const w = easeBy(blend.ease, (t - blend.start) / blend.length);
  const mix = (k: keyof CamLook) => from[k] + (to[k] - from[k]) * w;
  return { yaw: mix("yaw"), pitch: mix("pitch"), roll: mix("roll"), right: mix("right"), up: mix("up"), forward: mix("forward") };
}

/** A look on a pose: turned about the eye, then moved along the view's own axes (forward is along the new look). */
export function lookOnPose(view: HeadView, pose: CamPose, look: CamLook): CamPose {
  const { lr, lp } = lookTurn(view, pose.r, pose.p, look);
  const along = add(add(view.right.map((x) => x * look.right), view.up.map((x) => x * look.up)), view.forward.map((x) => x * look.forward));
  return { r: lr, p: add(lp, qrot(lr, along)) };
}

/**
 * The block playing at t: the latest-starting one whose stretch holds t, its end included. Times are kept to the
 * millisecond, so a block dragged to the clip's end can end a fraction before the clip's last frame (1.833 s against
 * 1.8333 s): it still holds that frame, or the camera snapped back to as made on the last frame, which a frozen hold
 * then keeps (found by the camera probe, 2026-12-07). Where two blocks meet, the later one plays.
 */
export function cameraBlockAt(plan: CameraPlan, at: number): CameraBlock | undefined {
  let found: CameraBlock | undefined;
  for (const b of plan.blocks) if (at >= b.start - 1e-6 && at <= b.start + b.length + 6e-4) found = b;
  return found;
}

/**
 * The camera group's local pose at time t under the plan. base: the camera as made at t (held); follow(t): the pose
 * on the head at t (already smoothed as the block asks, or undefined when it cannot be had).
 */
export function cameraPoseAt(plan: CameraPlan, view: HeadView, t: number, base: (t: number) => CamPose, follow: (t: number, block: CameraBlock) => CamPose | undefined): CamPose {
  const raw = (at: number): CamPose => {
    const block = cameraBlockAt(plan, at);
    const made = base(at);
    if (!block) return made;
    let pose = made;
    const amount = Math.max(0, Math.min(1, block.follow?.amount ?? 0));
    if (amount > 0) {
      const f = follow(at, block);
      if (f) pose = { r: slerp(made.r, f.r, amount), p: lerp(made.p, f.p, amount) };
    }
    return lookOnPose(view, pose, cameraLookAt(block, at - block.start));
  };
  const blend = plan.blends.find((b) => t >= b.start - 1e-6 && t < b.start + b.length);
  if (!blend || blend.length <= 0) return raw(t);
  const from = raw(blend.start - 1 / 60);
  // Into the camera after it: a block it lies on plays on under it; a blend between two blocks (REDcode's Add Blend
  // Here puts it there) eases into where the next one starts.
  const covered = !!cameraBlockAt(plan, t);
  const to = covered ? raw(t) : raw(blend.start + blend.length);
  const w = easeBy(blend.ease, (t - blend.start) / blend.length);
  return { r: slerp(from.r, to.r, w), p: lerp(from.p, to.p, w) };
}
