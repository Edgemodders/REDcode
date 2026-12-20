// A probe for importing an FBX (2026-12-20): the motion of Unreal's mannequin (sample.py's numbers) on the game's people,
// two actors of one recording as a pair. No Blender here.
//   node retarget.mjs <REDbridge.exe> <game> <project folder> <cache> <name> <one.json> <rig> <two.json> <rig>
// The first actor leads. Kept: where the limbs point, the trunk, head, hands and fingers as they turn from rest, and the
// feet and bodies where the recording has them, to the centimetre, so the two stay as near each other as they were.
import * as fs from "node:fs";
import * as path from "node:path";
import { createRequire } from "node:module";
import * as ac from "../../../packages/anim-core/dist/index.mjs";

const { BridgeClient } = createRequire(import.meta.url)("../../../extensions/redcode/dist/bridgeClient.js");
const [exe, gamePath, dir, cacheDir, name, fileA, rigA, fileB, rigB] = process.argv.slice(2);
const { qmul, qconj, qrot, qnorm, qbetween, sub, add, norm, len } = ac;

/** Unreal's mannequin (UE4's and UE5's) by the game's bones. */
const Fingers = { Thumb: "thumb", Index: "index", Middle: "middle", Ring: "ring", Pinky: "pinky" };
const Map5 = { Hips: "pelvis", Spine: "spine_01", Spine1: "spine_02", Spine2: "spine_03", Spine3: "spine_05", Neck: "neck_01", Neck1: "neck_02", Head: "head" };
for (const [side, s] of [["Left", "l"], ["Right", "r"]]) {
  Object.assign(Map5, { [`${side}Shoulder`]: `clavicle_${s}`, [`${side}Arm`]: `upperarm_${s}`, [`${side}ForeArm`]: `lowerarm_${s}`, [`${side}Hand`]: `hand_${s}`, [`${side}UpLeg`]: `thigh_${s}`, [`${side}Leg`]: `calf_${s}`, [`${side}Foot`]: `foot_${s}`, [`${side}ToeBase`]: `ball_${s}` });
  // The thumb has a metacarpal of its own in both, named 01 there.
  for (const [g, u] of Object.entries(Fingers)) for (const k of [1, 2, 3]) Map5[`${side}Hand${g}${k}`] = u === "thumb" ? `thumb_0${k + 1}_${s}` : `${u}_0${k}_${s}`;
  Map5[`${side}InHandThumb`] = `thumb_01_${s}`;
}
const LimbChild = Object.fromEntries(["Left", "Right"].flatMap((s) => [[`${s}Arm`, `${s}ForeArm`], [`${s}ForeArm`, `${s}Hand`], [`${s}UpLeg`, `${s}Leg`], [`${s}Leg`, `${s}Foot`]]));

/** Blender's world (z up) as the view's (y up). */
const view = (v) => ({ p: [v[0], v[2], -v[1]], r: qnorm([v[3], v[5], -v[4], v[6]]) });
const yaw = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
/** The way someone faces, level, from a vector across the hips (left to right). */
const ahead = (left, right) => norm(ac.cross([0, 1, 0], norm([right[0] - left[0], 0, right[2] - left[2]])));
const turnTo = (from, to) => Math.atan2(from[2] * to[0] - from[0] * to[2], from[0] * to[0] + from[2] * to[2]);

function read(file) {
  const d = JSON.parse(fs.readFileSync(file, "utf8"));
  const rest = new Map(Object.entries(d.rest).map(([n, v]) => [n, view(v)]));
  const frames = d.frames.map((f) => new Map(d.bones.map((n, i) => [n, view(f[i])])));
  return { fps: d.fps, rest, frames };
}

/** One actor on a rig of the game's people, the motion starting over the rig's own spot and facing ahead. */
function onto(src, reference) {
  const own = ac.framesOf(reference);
  const sk = ac.skeletonOf(own.json.nodes);
  const nodes = own.json.nodes.filter((n) => n.name);
  const restF = { ...own, count: 1, rot: new Map(nodes.map((n) => [n.name, [n.rotation ?? [0, 0, 0, 1]]])), pos: new Map(nodes.map((n) => [n.name, [n.translation ?? [0, 0, 0]]])) };
  const rb = ac.worldAt(restF, sk, 0);
  const S = (n) => src.rest.get(n).p;
  const front = ahead(rb.p.get("LeftUpLeg"), rb.p.get("RightUpLeg"));
  // Both rest poses looking the same way; then the whole motion, so that it starts that way too.
  const face = yaw(turnTo(ahead(S("thigh_l"), S("thigh_r")), front));
  const first = src.frames[0];
  const start = yaw(turnTo(ahead(first.get("thigh_l").p, first.get("thigh_r").p), front));
  const from = first.get("pelvis").p;
  const put = (p) => qrot(start, [p[0] - from[0], p[1], p[2] - from[2]]);

  // Each bone's turn from the mannequin's rest to the game's: limbs point alike, the rest as it stands in its own rest pose.
  const fix = new Map();
  for (const [g, u] of Object.entries(Map5)) {
    if (!rb.r.has(g) || !src.rest.has(u)) continue;
    let align = [0, 0, 0, 1];
    const c = LimbChild[g] ?? (/Hand(Thumb|Index|Middle|Ring|Pinky)[12]$/.test(g) ? g.replace(/\d$/, (k) => Number(k) + 1) : undefined);
    if (c && rb.p.has(c) && Map5[c] && src.rest.has(Map5[c])) align = qbetween(sub(rb.p.get(c), rb.p.get(g)), qrot(face, sub(S(Map5[c]), S(u))));
    else if (/Hand$/.test(g)) {
      // The palm as a whole: along the middle finger, and across from the index to the little one.
      const s = g.slice(0, -4);
      const frame = (hand, mid, idx, pky) => {
        const x = norm(sub(mid, hand));
        const across = sub(pky, idx);
        const z = norm(ac.cross(x, across));
        return { x, z };
      };
      const G = frame(rb.p.get(g), rb.p.get(`${s}HandMiddle1`), rb.p.get(`${s}HandIndex1`), rb.p.get(`${s}HandPinky1`));
      const l = s === "Left" ? "l" : "r";
      const U = frame(...[`hand_${l}`, `middle_01_${l}`, `index_01_${l}`, `pinky_01_${l}`].map((n) => qrot(face, S(n))));
      const one = qbetween(G.x, U.x);
      const two = qbetween(qrot(one, G.z), U.z);
      align = qmul(two, one);
    }
    // world(t) = start * motion * rest^-1 * face^-1 * align * gameRest
    fix.set(g, qmul(qconj(src.rest.get(u).r), qmul(qconj(face), qmul(align, rb.r.get(g)))));
  }
  const count = src.frames.length;
  const hold = (m) => new Map([...m].map(([k, v]) => [k, Array.from({ length: count }, () => [...v[0]])]));
  const out = { ...own, fps: src.fps, count, rot: hold(restF.rot), pos: hold(restF.pos) };
  const ankleUp = rb.p.get("LeftFoot")[1] - S("foot_l")[1];
  const legs = (f) => len(sub(f("a"), f("b"))) + len(sub(f("b"), f("c")));
  const ratio = legs((k) => rb.p.get({ a: "LeftUpLeg", b: "LeftLeg", c: "LeftFoot" }[k])) / legs((k) => S({ a: "thigh_l", b: "calf_l", c: "foot_l" }[k]));
  // The recording's own floor: where the lower foot mostly is, against the mannequin's standing ankle.
  const low = src.frames.map((f) => Math.min(f.get("foot_l").p[1], f.get("foot_r").p[1])).sort((a, b) => a - b);
  const floor = low[Math.floor(low.length * 0.35)] - S("foot_l")[1];
  let miss = 0;
  for (let i = 0; i < count; i++) {
    const now = src.frames[i];
    const done = { r: new Map(), p: new Map() };
    for (const n of sk.order) {
      const up = sk.parent.get(n);
      const pr = up ? done.r.get(up) : [0, 0, 0, 1];
      const pp = up ? done.p.get(up) : [0, 0, 0];
      if (fix.has(n)) ac.setWorldRot(out, sk, done, n, i, qmul(start, qmul(now.get(Map5[n]).r, fix.get(n))));
      if (n === "Hips") {
        const p = put(now.get("pelvis").p);
        const ankle = S("foot_l")[1];
        out.pos.get(n)[i] = qrot(qconj(pr), sub([p[0], (p[1] - floor - ankle) * ratio + ankle + ankleUp, p[2]], pp));
      }
      done.r.set(n, qnorm(qmul(pr, out.rot.get(n)[i])));
      done.p.set(n, add(pp, qrot(pr, out.pos.get(n)[i])));
    }
    for (const [s, l] of [["Left", "l"], ["Right", "r"]]) {
      const p = put(now.get(`foot_${l}`).p);
      miss = Math.max(miss, ac.solveTwoBone(out, sk, ac.Chains[`${s}Foot`], i, [p[0], Math.max(p[1] - floor, 0.02) + ankleUp, p[2]], done.r.get(`${s}Foot`)));
    }
  }
  return { frames: out, from, start, miss, ratio, floor };
}

const client = new BridgeClient({ exe, gamePath });
client.start();
try {
  const bridge = ac.asBridge(client);
  const project = ac.ensureProject(dir, path.basename(dir));
  const made = [];
  for (const [file, id] of [[fileA, rigA], [fileB, rigB]]) {
    const rig = ac.Rigs[id];
    const npc = rig.madeOn ? ac.Rigs[rig.madeOn] : rig;
    const r = onto(read(file), await ac.referenceClip(bridge, cacheDir, npc));
    const clip = `${name}_${{ man_base: "man", woman_base: "woman", man_big: "big" }[id] ?? "v"}${made.some((m) => m.id === id) ? "_2" : ""}`;
    let glb = ac.writeFrames(r.frames, clip);
    if (rig.madeOn) glb = (await ac.fitFor(bridge, cacheDir, rig, ac.readGlb(glb), clip, { face: false, ground: false })).glb;
    const seconds = (r.frames.count - 1) / r.frames.fps;
    await ac.addClip(bridge, project, rig, clip, glb, { seconds, fps: r.frames.fps, overwriteEdited: true, license: { source: "own", note: "From an FBX the modder gave" } }, { record: { source: "glb", file: path.basename(file), made: new Date().toISOString() } });
    made.push({ id, clip, ...r });
    console.log(clip, `${seconds.toFixed(2)} s, legs ${r.ratio.toFixed(2)} times the mannequin's, floor ${r.floor.toFixed(3)} m, a foot out of reach by ${(r.miss * 100).toFixed(1)} cm at worst`);
  }
  // Where the second stands from the first, as they were in the recording.
  const [a, b] = made;
  const off = qrot(a.start, [b.from[0] - a.from[0], 0, b.from[2] - a.from[2]]);
  const q = qmul(a.start, qconj(b.start));
  const turn = (Math.atan2(q[1], q[3]) * 360) / Math.PI;
  const place = ac.tidyPlace({ right: off[0], forward: -off[2], up: 0, turn });
  const clips = ac.madeClips(project);
  const find = (m) => clips.find((c) => c.name === m.clip);
  for (const p of ac.pairsOf(project)) if (p.name === name) ac.removePair(p, project);
  const pair = ac.newPair(project, name, find(a), find(b), place);
  console.log("pair", pair.name, place);
} finally {
  client.stop();
  setTimeout(() => process.exit(), 200);
}
