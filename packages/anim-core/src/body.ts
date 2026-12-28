// A clip on another body (REDcode's docs/design/pair-mode.md, PM4): an average man's clip on the big man, a woman's on a
// man. The game's main builds have the same bones by name, with lengths and a build of their own, so a clip copied as it
// is would stretch one to the other.
//
// Kept: where the feet stand, where the body goes, the way the arms, legs and head point, and the curl of the fingers.
// The new body's own: its bone lengths, the height its hips are at, the set of its spine, neck and shoulders. Where a hand
// was on something, it is near it but not on it: Hold Together puts a pair's hands back.

import * as fs from "node:fs";
import { framesOf, stepsDiffer, writeFrames } from "./edit";
import { addClip, addedSet, changedAt, editClip, fitFor, madeClips, orAsBefore, referenceClip, rigFor, Rigs, type Bridge, type MadeClip, type Project, type Rig } from "./game";
import { readGlb, type Glb } from "./glb";
import { add, Chains, copyFrames, len, norm, qbetween, qconj, qmul, qnorm, qrot, scale, setWorldRot, skeletonOf, solveTwoBone, sub, worldAt, type Frames, type Skeleton, type V } from "./pose";

export interface BodyReport {
  seconds: number;
  /** Metres, at worst: how far a foot stays from where the clip has it, beyond the leg's reach. */
  feet: number;
  /** How long the new legs are to the old ones. */
  legs: number;
}

/** A rig's rest pose as one frame. */
function restOf(f: Frames): Frames {
  const one = (path: "rotation" | "translation", none: V) => new Map<string, V[]>(f.json.nodes.filter((n) => n.name).map((n) => [n.name!, [[...((n[path] as V | undefined) ?? none)]]]));
  return { ...f, count: 1, rot: one("rotation", [0, 0, 0, 1]), pos: one("translation", [0, 0, 0]) };
}
const legOf = (rest: Frames) => len(rest.pos.get("LeftLeg")![0]) + len(rest.pos.get("LeftFoot")![0]);

/** A limb's bone points where it pointed: its child, by name. */
const Limbs: Record<string, string> = Object.fromEntries(
  ["Left", "Right"].flatMap((s) => [
    [`${s}Arm`, `${s}ForeArm`],
    [`${s}ForeArm`, `${s}Hand`],
    [`${s}Hand`, `${s}HandMiddle1`],
    [`${s}UpLeg`, `${s}Leg`],
    [`${s}Leg`, `${s}Foot`],
  ]),
);
/** The trunk, and the feet: turned from the body's own rest pose as the clip turns them from theirs. */
const FromRest = /^(Spine\d*|Neck\d*|Head|(Left|Right)(Shoulder|Foot|ToeBase|Heel))$/;

/** The motion of `clip` on the body `onto` is a clip of (any clip on it). Both are on rigs with the game's bone names. */
export function frameOnBody(clip: Glb, onto: Glb): { frames: Frames; report: BodyReport } {
  const a = framesOf(clip);
  const own = framesOf(onto);
  const ska = skeletonOf(a.json.nodes);
  const skb = skeletonOf(own.json.nodes);
  const restA = restOf(a);
  const restB = restOf(own);
  const wa = worldAt(restA, ska, 0);
  const wb = worldAt(restB, skb, 0);
  for (const b of ["Hips", "LeftUpLeg", "LeftLeg", "LeftFoot"]) if (!a.rot.has(b) || !own.rot.has(b)) throw new Error(`The animation cannot go on another body: ${b} is missing`);
  const legs = legOf(restB) / legOf(restA);

  const hold = (m: Map<string, V[]>) => new Map([...m].map(([k, v]) => [k, Array.from({ length: a.count }, () => [...v[0]])]));
  const out: Frames = copyFrames({ ...own, name: a.name, fps: a.fps, count: a.count, rot: hold(restB.rot), pos: hold(restB.pos) });
  // Each body bone's turn from the old body's to the new one's, the same at every moment.
  const turn = new Map<string, V>();
  for (const name of skb.order) {
    if (!a.rot.has(name) || !restA.rot.has(name)) continue;
    const child = Limbs[name];
    if (child && restA.pos.has(child) && restB.pos.has(child)) turn.set(name, qbetween(norm(restB.pos.get(child)![0]), norm(restA.pos.get(child)![0])));
    else if (FromRest.test(name)) turn.set(name, qnorm(qmul(qconj(wa.r.get(name)!), wb.r.get(name)!)));
    else if (name === "Hips") turn.set(name, [0, 0, 0, 1]);
  }
  const ankleA = wa.p.get("LeftFoot")![1];
  const ankleB = wb.p.get("LeftFoot")![1];
  let feet = 0;
  for (let i = 0; i < a.count; i++) {
    const now = worldAt(a, ska, i);
    const done = { r: new Map<string, V>(), p: new Map<string, V>() };
    for (const name of skb.order) {
      const up = skb.parent.get(name);
      const pr = up ? done.r.get(up)! : [0, 0, 0, 1];
      const pp = up ? done.p.get(up)! : [0, 0, 0];
      const t = turn.get(name);
      if (t) setWorldRot(out, skb, done, name, i, qmul(now.r.get(name)!, t));
      // Fingers, eyes, what a hand carries: as the clip turns them from rest, from this body's rest.
      else if (a.rot.has(name) && restA.rot.has(name)) out.rot.get(name)![i] = qnorm(qmul(restB.rot.get(name)![0], qmul(qconj(restA.rot.get(name)![0]), a.rot.get(name)![i])));
      const at = out.pos.get(name)!;
      if (name === "Hips") {
        // Over the same spot of the floor, as high as these legs have them.
        const h = now.p.get("Hips")!;
        at[i] = qrot(qconj(pr), sub([h[0], ankleB + (h[1] - ankleA) * legs, h[2]], pp));
      } else if (a.pos.has(name) && restA.pos.has(name)) at[i] = add(restB.pos.get(name)![0], sub(a.pos.get(name)![i], restA.pos.get(name)![0]));
      done.r.set(name, qnorm(qmul(pr, out.rot.get(name)![i])));
      done.p.set(name, add(pp, qrot(pr, at[i])));
    }
    // The feet where the clip has them, as high off the floor: nothing slides, and the other person is as near as before.
    for (const side of ["Left", "Right"]) {
      const foot = `${side}Foot`;
      const f = now.p.get(foot)!;
      const miss = solveTwoBone(out, skb, Chains[foot], i, [f[0], ankleB + (f[1] - ankleA), f[2]], done.r.get(foot)!);
      feet = Math.max(feet, miss);
    }
  }
  return { frames: out, report: { seconds: (a.count - 1) / a.fps, feet, legs } };
}

/** A made clip's motion as applied, on another of anim-core's rigs: on V, with the control bones worked out. */
export async function clipOnRig(bridge: Bridge, cacheDir: string, clip: MadeClip, rig: Rig, name: string): Promise<{ glb: Buffer; report: BodyReport }> {
  const npc = rig.madeOn ? Rigs[rig.madeOn] : rig;
  const r = frameOnBody(readGlb(fs.readFileSync(clip.glb)), await referenceClip(bridge, cacheDir, npc));
  const glb = writeFrames(r.frames, name);
  if (!rig.madeOn) return { glb, report: r.report };
  return { glb: (await fitFor(bridge, cacheDir, rig, readGlb(glb), name, { face: false, ground: false })).glb, report: r.report };
}

/** What a clip on another body was made from: the clip, and its last Apply then. */
export interface BodySource {
  source: "body";
  clip: string;
  id: string;
  applied: string;
  made: string;
}

/**
 * A new clip with another made clip's motion, on another body; the same one again brings it up to date, its own changes
 * kept. What was done to it in Blender or saved in its tree is no step that can be done again, so a caller asks first
 * (`reshaped` and `treeEdited` in its record).
 */
export async function clipForBody(bridge: Bridge, project: Project, from: MadeClip, rig: Rig, name: string, options: { cacheDir: string }): Promise<{ clip: MadeClip; report: BodyReport; notes: string[] }> {
  const old = madeClips(project).find((c) => c.name === name);
  const was = old?.source as BodySource | undefined;
  if (old && (was?.source !== "body" || was.id !== from.id)) throw new Error(`The project already has an animation named ${name}`);
  // Made again, its record is a new one: steps waiting in the old one would go with it.
  if (old && stepsDiffer(old.draft, old.edits, old.anim.seconds)) throw new Error(`${name} has changes not applied yet: Apply or Revert them first`);
  const { glb, report } = await clipOnRig(bridge, options.cacheDir, from, rig, name);
  const record: BodySource = { source: "body", clip: from.name, id: from.id, applied: changedAt(from), made: new Date().toISOString() };
  const steps = (old?.edits ?? []) as Parameters<typeof editClip>[3];
  const notes: string[] = [];
  const make = async () => {
    notes.push(...(await addClip(bridge, project, rig, name, glb, { seconds: report.seconds, loop: false, license: from.license, overwriteEdited: !!old }, { record: { ...record } })).notes);
    if (steps.length) notes.push(...(await editClip(bridge, project, name, steps, { cacheDir: options.cacheDir })).notes);
  };
  // Its steps go in after the new motion; when that fails the clip is as it was, its steps with it.
  await (old ? orAsBefore(project, name, addedSet(project, name), make) : make());
  return { clip: madeClips(project).find((c) => c.name === name)!, report, notes };
}

/** The clip a clip on another body was made from, when that one was applied since: it can be brought up to date. */
export function bodySourceChanged(project: Project, clip: MadeClip): MadeClip | undefined {
  const s = clip.source as BodySource | undefined;
  if (s?.source !== "body") return undefined;
  const from = madeClips(project).find((c) => c.id === s.id);
  return from && changedAt(from) !== s.applied ? from : undefined;
}

/** The people a clip can be moved onto who are not V. */
export const otherBodies = (): Rig[] => Object.values(Rigs).filter((r) => !r.madeOn);
export const bodyOfClip = (c: { anim: { rig: string } }): Rig | undefined => rigFor(c.anim.rig);
