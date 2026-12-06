// V's control bones (REDcode's Probe E, 2026-11-29; docs/design/animation-tools.md, AT4). V's skeletons
// (player_man_skeleton.rig, player_woman_skeleton.rig) have man_base's and woman_base's 72 nodes and 81 more: the
// animators' control rig (the hand and foot IK targets, the hips and chest controls, the first person camera's aim,
// the weapon IK). V's own clips key them all, and they follow the body. A clip made on the NPC rig has none of them,
// and REDnode's #47 test saw such a clip throw V's first person camera over. So a clip for V works them out from its
// body pose, by rules learnt from V's own clips:
// - a control bone whose position (or rotation) keeps a steady offset from one body bone across V's clips (under
//   1 cm, or 2 degrees) takes that body bone's, with the offset V's reference clip has at its first frame;
// - otherwise it keeps the reference's local value under its parent, so it still moves with its parent.
// Rebuilt this way from their body bones, V's own clips put the pinned bones within a few millimetres of where they
// are; the camera's aim, the arm pole vectors, the arms' spaces and the spine's aim targets come out 10 to 85 cm off
// (aim constraints, not rigid links). Whether the game reads those on a V playing a workspot is unverified.
// No Node imports, so a page can use it.

import { add, qaxis, qconj, qmul, qnorm, qrot, sub, len, skeletonOf, worldAt, type Frames, type Skeleton, type V } from "./pose";

export interface ControlRule {
  bone: string;
  /** The body bone its position follows, with the offset in that bone's frame. */
  pos?: string;
  p?: V;
  /** The body bone its rotation follows, with the offset. */
  rot?: string;
  r?: V;
  /** The reference's local values, for what follows no body bone. */
  heldPos: V;
  heldRot: V;
}

/** Rules for every control bone, in skeleton order (a parent before its children). */
export interface ControlRig {
  rules: ControlRule[];
  /** PS4: the first person camera on the head, learnt from the reference clip; missing in a rig learnt before it. */
  headView?: HeadView;
}

/** The camera group's bones (V's skeletons): the group, and the eye and the point it looks at, held under it. */
export const CameraGroup = "Torso_fppCamera_Control_GRP";
export const CameraAim = "Torso_fppCamera_Aim_JNT";
export const CameraTarget = "Torso_fppCamera_Target_JNT";

/**
 * The camera group following Head (its rule, at the reference's offset), and in the group's own frame the eye's
 * place and the look's axes (forward from the eye to the target, up as the world's up at the reference, right).
 */
export interface HeadView {
  rule: ControlRule;
  aim: V;
  forward: V;
  up: V;
  right: V;
}

/** PS4: how the camera is worked out (from a "view" step): on the head or not, and the look at each frame in degrees. */
export interface ViewOptions {
  follow?: boolean;
  look?: (frame: number) => { yaw: number; pitch: number; roll: number };
}

const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => {
  const l = len(a) || 1;
  return a.map((x) => x / l);
};
const scale = (a: V, s: number): V => a.map((x) => x * s);
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The camera on the head, from the reference clip's first frame (worlds rw), or undefined on a rig without it. */
function learnHeadView(reference: Frames, rw: { r: Map<string, V>; p: Map<string, V> }): HeadView | undefined {
  const g = rw.r.get(CameraGroup);
  const h = rw.r.get("Head");
  const aim = reference.pos.get(CameraAim)?.[0];
  const target = reference.pos.get(CameraTarget)?.[0];
  if (!g || !h || !aim || !target) return undefined;
  const rule: ControlRule = {
    bone: CameraGroup,
    pos: "Head",
    p: qrot(qconj(h), sub(rw.p.get(CameraGroup)!, rw.p.get("Head")!)),
    rot: "Head",
    r: qmul(qconj(h), g),
    heldPos: [...reference.pos.get(CameraGroup)![0]],
    heldRot: [...reference.rot.get(CameraGroup)![0]],
  };
  // The view's axes in the group's frame: forward from the eye to the target; up the world's (glTF: +Y), made square to it.
  const forward = unit(sub(target, aim));
  const worldUp = qrot(qconj(g), [0, 1, 0]);
  const up = unit(sub(worldUp, scale(forward, dot(worldUp, forward))));
  const right = cross(forward, up);
  return { rule, aim: [...aim], forward, up, right };
}

export interface LearnOptions {
  /** The largest spread, in cm and degrees, for a bone to count as following a body bone (1 and 2). */
  cm?: number;
  degrees?: number;
}

const angle = (a: V, b: V) => (2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180) / Math.PI;

/**
 * Learns the control rig from V's own clips: `clips` (as many frames as there are, on V's skeleton), `body` (the
 * NPC rig's bone names: everything else is a control bone) and `reference` (the clip whose first frame gives the
 * offsets and the held values).
 */
export function learnControlRig(clips: Frames[], body: Set<string>, reference: Frames, options: LearnOptions = {}): ControlRig {
  const cm = options.cm ?? 1;
  const degrees = options.degrees ?? 2;
  const sk = skeletonOf(reference.json.nodes);
  const control = sk.order.filter((n) => !body.has(n));
  const bodyBones = sk.order.filter((n) => body.has(n));
  const worlds = clips.flatMap((f) => Array.from({ length: f.count }, (_, i) => worldAt(f, sk, i)));
  if (!worlds.length) throw new Error("No frames to learn V's control rig from");
  const rw = worldAt(reference, sk, 0);
  const rules: ControlRule[] = [];
  for (const c of control) {
    let bp: { b: string; d: number } | undefined;
    let br: { b: string; d: number } | undefined;
    for (const b of bodyBones) {
      let dp = 0;
      let dr = 0;
      let first: { r: V; p: V } | undefined;
      for (const w of worlds) {
        const inv = qconj(w.r.get(b)!);
        const o = { r: qmul(inv, w.r.get(c)!), p: qrot(inv, sub(w.p.get(c)!, w.p.get(b)!)) };
        first ??= o;
        dp = Math.max(dp, len(sub(o.p, first.p)) * 100);
        dr = Math.max(dr, angle(o.r, first.r));
        if (dp >= (bp?.d ?? Infinity) && dr >= (br?.d ?? Infinity)) break;
      }
      if (!bp || dp < bp.d) bp = { b, d: dp };
      if (!br || dr < br.d) br = { b, d: dr };
    }
    const rule: ControlRule = { bone: c, heldPos: [...reference.pos.get(c)![0]], heldRot: [...reference.rot.get(c)![0]] };
    if (bp && bp.d < cm) {
      rule.pos = bp.b;
      rule.p = qrot(qconj(rw.r.get(bp.b)!), sub(rw.p.get(c)!, rw.p.get(bp.b)!));
    }
    if (br && br.d < degrees) {
      rule.rot = br.b;
      rule.r = qmul(qconj(rw.r.get(br.b)!), rw.r.get(c)!);
    }
    rules.push(rule);
  }
  const headView = learnHeadView(reference, rw);
  return headView ? { rules, headView } : { rules };
}

/**
 * The camera group's local rotation and place with a look on top, turned about the eye (so the eye stays where it
 * is and only the view turns): yaw about the view's up (+ to the left), pitch about its right (+ up), roll about its forward.
 */
export function lookTurn(view: HeadView, lr: V, lp: V, look: { yaw: number; pitch: number; roll: number }): { lr: V; lp: V } {
  if (!look.yaw && !look.pitch && !look.roll) return { lr, lp };
  const turn = qnorm(qmul(qaxis(view.up, look.yaw), qmul(qaxis(view.right, look.pitch), qaxis(view.forward, look.roll))));
  const nr = qnorm(qmul(lr, turn));
  return { lr: nr, lp: add(lp, sub(qrot(lr, view.aim), qrot(nr, view.aim))) };
}

/**
 * A clip on V's skeleton with its control bones worked out from its body, frame by frame (a new Frames). view (PS4):
 * the camera on the head and a look on top of it.
 */
export function applyControlRig(f: Frames, rig: ControlRig, sk: Skeleton = skeletonOf(f.json.nodes), view: ViewOptions = {}): Frames {
  const rules = new Map(rig.rules.map((r) => [r.bone, r]));
  const hv = rig.headView;
  if (view.follow && hv) rules.set(CameraGroup, hv.rule);
  const rot = new Map([...f.rot].map(([k, v]) => [k, v.map((x) => [...x])]));
  const pos = new Map([...f.pos].map(([k, v]) => [k, v.map((x) => [...x])]));
  for (let i = 0; i < f.count; i++) {
    const wr = new Map<string, V>();
    const wp = new Map<string, V>();
    for (const n of sk.order) {
      const par = sk.parent.get(n);
      const pr = par ? wr.get(par)! : [0, 0, 0, 1];
      const pp = par ? wp.get(par)! : [0, 0, 0];
      const rule = rules.get(n);
      let lr = rot.get(n)?.[i] ?? [0, 0, 0, 1];
      let lp = pos.get(n)?.[i] ?? [0, 0, 0];
      if (rule) {
        lr = rule.rot ? qnorm(qmul(qconj(pr), qnorm(qmul(wr.get(rule.rot)!, rule.r!)))) : [...rule.heldRot];
        lp = rule.pos ? qrot(qconj(pr), sub(add(wp.get(rule.pos)!, qrot(wr.get(rule.pos)!, rule.p!)), pp)) : [...rule.heldPos];
        if (n === CameraGroup && hv && view.look) ({ lr, lp } = lookTurn(hv, lr, lp, view.look(i)));
        if (!rot.has(n)) rot.set(n, Array.from({ length: f.count }, () => [0, 0, 0, 1]));
        if (!pos.has(n)) pos.set(n, Array.from({ length: f.count }, () => [0, 0, 0]));
        rot.get(n)![i] = lr;
        pos.get(n)![i] = lp;
      }
      wr.set(n, par ? qnorm(qmul(pr, lr)) : qnorm(lr));
      wp.set(n, par ? add(pp, qrot(pr, lp)) : [...lp]);
    }
  }
  const keyed = [...f.keyed];
  const have = new Set(keyed);
  for (const r of rig.rules) for (const p of ["rotation", "translation"]) if (!have.has(`${r.bone}/${p}`)) keyed.push(`${r.bone}/${p}`);
  return { ...f, rot, pos, keyed };
}

/** The rules as plain JSON, and back (for a cache). */
export const controlRigJson = (rig: ControlRig) => JSON.stringify(rig);
export const controlRigOf = (json: string): ControlRig => JSON.parse(json) as ControlRig;
