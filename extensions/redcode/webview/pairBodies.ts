// The two bodies of a pair in the animation view, for Hold Together (docs/design/pair-mode.md, PM3): the holds worked
// into the pose shown, by the same code Make for Game runs (anim-core's pairHold.ts), and places on a body's skin, named
// ones and the one under the pointer.

import * as THREE from "three";
import type { PairPlace } from "../../../packages/anim-core/src/pairData";
import { flatTurn, palmAt, Palms, solveHolds, type HoldBody, type HoldHand, type HoldPoint, type PairHold } from "../../../packages/anim-core/src/pairHold";
import type { Frames, Skeleton } from "../../../packages/anim-core/src/pose";

/** A body as drawn: what its bones hang from, and the space its person stands in (the scene, or the other's group). */
export interface DrawnBody {
  root: THREE.Object3D;
  /** The person's own space; null is the scene's. */
  space: THREE.Object3D | null;
}

const ArmBones = ["RightArm", "RightForeArm", "RightHand", "LeftArm", "LeftForeArm", "LeftHand"];

/** One drawn body's bones as anim-core's single frame, read from the pose on screen and written back to it. */
export class PosedBody {
  readonly bones = new Map<string, THREE.Bone>();
  private readonly body: HoldBody;
  /** Bones that hang from no bone: where their parent stands in the person's space. */
  private readonly tops = new Map<string, { r: THREE.Quaternion; p: THREE.Vector3 }>();
  /** The arms as the clip has them, and as a hold left them: the mixer does not write a value it wrote before. */
  private readonly kept = new Map<string, { clip: THREE.Quaternion; held: THREE.Quaternion }>();

  constructor(readonly drawn: DrawnBody) {
    const order: string[] = [];
    const parent = new Map<string, string>();
    drawn.root.updateWorldMatrix(true, true);
    const into = drawn.space ? drawn.space.matrixWorld.clone().invert() : new THREE.Matrix4();
    drawn.root.traverse((o) => {
      const b = o as THREE.Bone;
      if (!b.isBone || !b.name || this.bones.has(b.name)) return;
      this.bones.set(b.name, b);
      order.push(b.name);
      const up = b.parent as THREE.Bone | null;
      if (up?.isBone && up.name) parent.set(b.name, up.name);
      else {
        const top = { r: new THREE.Quaternion(), p: new THREE.Vector3() };
        (up ? up.matrixWorld.clone().premultiply(into) : into.clone()).decompose(top.p, top.r, new THREE.Vector3());
        this.tops.set(b.name, top);
      }
    });
    const f: Frames = { json: { nodes: [] } as unknown as Frames["json"], name: "", extras: {}, fps: 30, count: 1, rot: new Map(), pos: new Map(), keyed: [] };
    for (const n of order) {
      f.rot.set(n, [[0, 0, 0, 1]]);
      f.pos.set(n, [[0, 0, 0]]);
    }
    const sk: Skeleton = { parent, order };
    this.body = { f, sk };
  }

  /** The pose on screen, with the arms as the clip has them. */
  read(): HoldBody {
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    for (const [n, b] of this.bones) {
      const k = this.kept.get(n);
      if (k && b.quaternion.equals(k.held)) b.quaternion.copy(k.clip);
      q.copy(b.quaternion);
      p.copy(b.position);
      const top = this.tops.get(n);
      if (top) {
        p.applyQuaternion(top.r).add(top.p);
        q.premultiply(top.r);
      }
      this.body.f.rot.get(n)![0] = q.toArray();
      this.body.f.pos.get(n)![0] = p.toArray();
    }
    this.kept.clear();
    return this.body;
  }

  /** The arms as the holds left them, onto the screen. */
  write(): void {
    for (const n of ArmBones) {
      const b = this.bones.get(n);
      if (!b) continue;
      const clip = b.quaternion.clone();
      b.quaternion.fromArray(this.body.f.rot.get(n)![0] as [number, number, number, number]);
      this.kept.set(n, { clip, held: b.quaternion.clone() });
    }
    this.drawn.root.updateMatrixWorld(true);
  }
}

/** Works the holds into both bodies as they are on screen; answers how far each palm stays from its point. Leader first. */
export function holdOnScreen(bodies: [PosedBody, PosedBody], place: PairPlace, holds: PairHold[], t: number): number[] {
  const read: [HoldBody, HoldBody] = [bodies[0].read(), bodies[1].read()];
  const miss = solveHolds(read, place, holds, t);
  bodies.forEach((b) => b.write());
  return miss;
}

// ---- places on the skin ----

/** The named places, found on the body's own mesh in the pose it was made in. */
const Named: { name: string; bone: string; to?: string; along?: number; dir: (side: number) => [number, number, number]; on: RegExp; sides?: boolean }[] = [
  { name: "shoulder, top", bone: "Arm", dir: () => [0, 1, 0], on: /Shoulder|Arm$/, sides: true },
  { name: "shoulder, front", bone: "Arm", dir: () => [0, 0.25, -1], on: /Shoulder|Arm$|Spine3/, sides: true },
  { name: "upper arm", bone: "Arm", to: "ForeArm", along: 0.5, dir: (s) => [s, 0.3, 0], on: /Arm$/, sides: true },
  { name: "forearm", bone: "ForeArm", to: "Hand", along: 0.45, dir: (s) => [s, 0.3, 0], on: /ForeArm$/, sides: true },
  { name: "wrist", bone: "ForeArm", to: "Hand", along: 0.88, dir: (s) => [s, 0.3, 0], on: /ForeArm$|Hand$/, sides: true },
  { name: "side of the neck", bone: "Neck", dir: (s) => [s, 0.15, 0], on: /Neck|Head|Spine3|Shoulder/, sides: true },
  { name: "waist", bone: "Spine1", dir: (s) => [s, 0, 0], on: /Spine|Hips/, sides: true },
  { name: "back of the neck", bone: "Neck", dir: () => [0, 0.15, 1], on: /Neck|Head|Spine3|Shoulder/ },
  { name: "side of the head", bone: "Head", dir: (s) => [s, 0.35, 0], on: /Head|Neck/, sides: true },
  { name: "jaw", bone: "Head", dir: (s) => [s, -0.12, -0.9], on: /Head|Neck/, sides: true },
  { name: "back of the head", bone: "Head", dir: () => [0, 0.4, 1], on: /Head|Neck/ },
  { name: "forehead", bone: "Head", dir: () => [0, 0.75, -1], on: /Head|Neck/ },
  { name: "chest", bone: "Spine3", dir: () => [0, 0, -1], on: /Spine|Shoulder/ },
  { name: "belly", bone: "Spine", dir: () => [0, 0, -1], on: /Spine|Hips/ },
  { name: "upper back", bone: "Spine3", dir: () => [0, 0, 1], on: /Spine|Shoulder/ },
  { name: "lower back", bone: "Spine", dir: () => [0, 0, 1], on: /Spine|Hips/ },
];

/** The rig's own bone a vertex follows most: helper joints (muscles and twists) count as the bone they hang from. */
function rigBoneAt(mesh: THREE.SkinnedMesh, vertex: number): THREE.Bone | null {
  const index = mesh.geometry.attributes.skinIndex as THREE.BufferAttribute;
  const weight = mesh.geometry.attributes.skinWeight as THREE.BufferAttribute;
  const by = new Map<THREE.Bone, number>();
  for (let k = 0; k < 4; k++) {
    let b: THREE.Object3D | null = mesh.skeleton.bones[index.getComponent(vertex, k)] ?? null;
    while (b && /_JNT$|_GRP$|^[lr]_|^Weapon|InHand|Roll|Twist/i.test(b.name)) b = b.parent;
    if ((b as THREE.Bone | null)?.isBone) by.set(b as THREE.Bone, (by.get(b as THREE.Bone) ?? 0) + weight.getComponent(vertex, k));
  }
  return [...by].sort((a, z) => z[1] - a[1])[0]?.[0] ?? null;
}

const skinned = (root: THREE.Object3D): THREE.SkinnedMesh[] => {
  const out: THREE.SkinnedMesh[] = [];
  root.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && out.push(o as THREE.SkinnedMesh));
  return out;
};

/** Where a ray meets a body, outermost first, with the bone there and the way the skin faces (world). */
function hits(root: THREE.Object3D, ray: THREE.Raycaster): { at: THREE.Vector3; out: THREE.Vector3; bone: THREE.Bone; distance: number }[] {
  const found: { at: THREE.Vector3; out: THREE.Vector3; bone: THREE.Bone; distance: number }[] = [];
  for (const mesh of skinned(root)) {
    // The bounds a skinned mesh keeps are of the pose it was first asked in.
    mesh.boundingSphere = mesh.boundingBox = null as never;
    for (const h of ray.intersectObject(mesh, false)) {
      const bone = h.face && rigBoneAt(mesh, h.face.a);
      if (!h.face || !bone) continue;
      const out = h.face.normal.clone().transformDirection(mesh.matrixWorld);
      if (out.dot(ray.ray.direction) > 0) out.negate();
      found.push({ at: h.point.clone(), out, bone, distance: h.distance });
    }
  }
  return found.sort((a, b) => a.distance - b.distance);
}

/** A place of the world in a bone's own axes, as a hold keeps it. */
const inBone = (name: string, bone: THREE.Bone, at: THREE.Vector3, out: THREE.Vector3): HoldPoint => {
  const r4 = (v: THREE.Vector3) => v.toArray().map((x) => Math.round(x * 1e4) / 1e4);
  bone.updateWorldMatrix(true, false);
  const n = out.clone().applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
  return { name, bone: bone.name, at: r4(bone.worldToLocal(at.clone())), out: n.toArray() };
};

/**
 * Puts every joint of these meshes where it was when they were skinned, a head's face joints too (three.js's own
 * Skeleton.pose() takes those for roots, as they are no bones here), and answers how they stood.
 */
function bindPose(meshes: THREE.SkinnedMesh[]): { b: THREE.Object3D; q: THREE.Quaternion; p: THREE.Vector3; s: THREE.Vector3 }[] {
  const bind = new Map<THREE.Object3D, THREE.Matrix4>();
  for (const m of meshes) m.skeleton.bones.forEach((b, i) => !bind.has(b) && bind.set(b, m.skeleton.boneInverses[i].clone().invert()));
  const was = [...bind.keys()].map((b) => ({ b, q: b.quaternion.clone(), p: b.position.clone(), s: b.scale.clone() }));
  for (const [b, world] of bind) {
    const up = b.parent && bind.get(b.parent);
    (up ? up.clone().invert().multiply(world) : world.clone()).decompose(b.position, b.quaternion, b.scale);
  }
  return was;
}

/** The named places a body has, by name. A body with no mesh has only its palms. */
export function namedPoints(drawn: DrawnBody): HoldPoint[] {
  const out: HoldPoint[] = [];
  const bones = new Map<string, THREE.Bone>();
  drawn.root.traverse((o) => (o as THREE.Bone).isBone && !bones.has(o.name) && bones.set(o.name, o as THREE.Bone));
  const meshes = skinned(drawn.root);
  if (meshes.length) {
    // In the pose the mesh was made in, so a place does not depend on the moment it is asked for.
    const was = bindPose(meshes);
    drawn.root.updateMatrixWorld(true);
    const turn = drawn.space ? new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(drawn.space.matrixWorld)) : new THREE.Quaternion();
    for (const spec of Named) {
      for (const side of spec.sides ? ["Left", "Right"] : [""]) {
        const bone = bones.get(side && !/Neck|Spine|Head/.test(spec.bone) ? side + spec.bone : spec.bone);
        if (!bone) continue;
        const from = bone.getWorldPosition(new THREE.Vector3());
        const to = spec.to ? bones.get(side + spec.to) : undefined;
        if (to) from.lerp(to.getWorldPosition(new THREE.Vector3()), spec.along ?? 0.5);
        // From outside in, so the skin comes first and not what lies between it and the bone. Where a ray slips through
        // the seam between two meshes (the neck), one a little higher or lower finds the skin.
        const cast = (tilt: number) => {
          const [x, y, z] = spec.dir(side === "Left" ? -1 : 1);
          const dir = new THREE.Vector3(x, y + tilt, z).normalize().applyQuaternion(turn);
          return hits(drawn.root, new THREE.Raycaster(from.clone().addScaledVector(dir, 0.45), dir.clone().negate(), 0, 0.45));
        };
        const good = (h: ReturnType<typeof cast>[number]) => spec.on.test(h.bone.name) && (!side || !/Arm|Hand/.test(h.bone.name) || h.bone.name.startsWith(side));
        const hit = [0, 0.12, -0.12, 0.25, -0.25].map((tilt) => cast(tilt).find(good)).find(Boolean);
        if (hit) out.push(inBone(side ? `${side.toLowerCase()} ${spec.name}` : spec.name, bone, hit.at, hit.out));
      }
    }
    for (const { b, q, p, s } of was) {
      b.quaternion.copy(q);
      b.position.copy(p);
      b.scale.copy(s);
    }
    drawn.root.updateMatrixWorld(true);
  }
  for (const hand of ["LeftHand", "RightHand"] as HoldHand[]) if (bones.has(hand)) out.push({ name: `${hand === "LeftHand" ? "left" : "right"} palm`, bone: hand, at: palmAt(hand, bones.get(`${hand}Middle1`)?.position.toArray()), out: Palms[hand].out });
  return out;
}

const Plain: Record<string, string> = { Arm: "upper arm", ForeArm: "forearm", Hand: "hand", Shoulder: "shoulder", UpLeg: "thigh", Leg: "shin", Foot: "foot", Hips: "hips", Spine: "belly", Spine1: "waist", Spine2: "ribs", Spine3: "chest", Neck: "neck", Head: "head" };

/** The bone that moves the part of a body under a ray, how far off it is, and the spot on the skin with the way it faces (world). */
export function boneUnder(root: THREE.Object3D, ray: THREE.Raycaster): { bone: THREE.Bone; distance: number; at: THREE.Vector3; out: THREE.Vector3 } | null {
  return hits(root, ray)[0] ?? null;
}

/**
 * Where a hand's wrist goes, and how the hand turns, to lie on a spot of someone's skin (Paste Position): an open hand
 * lies flat on it with its fingers running on from the arm, a fist keeps its turn and touches with its knuckles.
 */
export function handOnSkin(hand: THREE.Bone, shoulder: THREE.Vector3, at: THREE.Vector3, out: THREE.Vector3): { wrist: THREE.Vector3; turn: THREE.Quaternion; fist: boolean } {
  const side = hand.name as HoldHand;
  const joint = (n: string) => hand.getObjectByName(`${side}${n}`);
  const knuckle = joint("Middle1");
  const now = hand.getWorldQuaternion(new THREE.Quaternion());
  const fingers = new THREE.Vector3().fromArray(Palms[side].fingers);
  // A fist: the middle finger's last joint is folded back towards the palm.
  const tip = joint("Middle3");
  const fist = !!knuckle && !!tip && tip.getWorldPosition(new THREE.Vector3()).sub(knuckle.getWorldPosition(new THREE.Vector3())).dot(fingers.clone().applyQuaternion(now)) < 0.015;
  const turn = fist ? now : new THREE.Quaternion().fromArray(flatTurn(side, out.toArray(), at.clone().sub(shoulder).toArray()));
  const touch = fist ? fingers.clone().multiplyScalar(knuckle!.position.length() + 0.03) : new THREE.Vector3().fromArray(palmAt(side, knuckle?.position.toArray()));
  return { wrist: at.clone().sub(touch.applyQuaternion(turn)), turn, fist };
}

/** The place of a body's skin under a ray from the camera. */
export function pointUnder(root: THREE.Object3D, ray: THREE.Raycaster): { point: HoldPoint; distance: number; at: THREE.Vector3 } | null {
  const h = hits(root, ray)[0];
  if (!h) return null;
  const m = /^(Left|Right)?(.+)$/.exec(h.bone.name)!;
  const part = Plain[m[2]] ?? h.bone.name;
  return { point: inBone(`${m[1] ? `${m[1].toLowerCase()} ` : ""}${part}, where you clicked`, h.bone, h.at, h.out), distance: h.distance, at: h.at };
}
