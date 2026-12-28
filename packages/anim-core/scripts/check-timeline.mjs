// anim-core's check of the Animation Timeline (TL1 in REDcode's docs/design/animation-timeline.md): the rules on
// made-up rigs, a person's and an AV's, with no game and no REDbridge.
//   npm run build && node scripts/check-timeline.mjs
import * as esbuild from "esbuild";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as core from "../dist/index.mjs";

let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const fps = 30;
const deg = (d) => (d * Math.PI) / 180;
const qy = (d) => [0, Math.sin(deg(d) / 2), 0, Math.cos(deg(d) / 2)];
const qz = (d) => [0, 0, Math.sin(deg(d) / 2), Math.cos(deg(d) / 2)];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** A rig as glTF nodes, from [name, parent, translation] rows, and a clip on it as Frames. */
function rig(rows) {
  const nodes = rows.map(([name, , t]) => ({ name, translation: t, rotation: [0, 0, 0, 1], children: [] }));
  rows.forEach(([, parent], i) => parent && nodes[rows.findIndex((r) => r[0] === parent)].children.push(i));
  return nodes;
}
function clip(nodes, seconds, motion = () => ({})) {
  const count = Math.round(seconds * fps) + 1;
  const rot = new Map();
  const pos = new Map();
  for (const n of nodes) {
    rot.set(n.name, Array.from({ length: count }, () => [...n.rotation]));
    pos.set(n.name, Array.from({ length: count }, () => [...n.translation]));
  }
  for (let i = 0; i < count; i++) {
    for (const [bone, v] of Object.entries(motion(i / fps))) {
      if (v.r) rot.get(bone)[i] = v.r;
      if (v.p) pos.get(bone)[i] = v.p;
    }
  }
  const keyed = nodes.flatMap((n) => [`${n.name}/rotation`, `${n.name}/translation`]);
  return { json: { asset: { version: "2.0" }, nodes, scenes: [{ nodes: [0] }], scene: 0, animations: [{ name: "clip", channels: [], samplers: [] }] }, name: "clip", extras: {}, fps, count, rot, pos, keyed };
}
const world = (frames, bone, t) => core.worldPath(frames, bone)[Math.round(t * fps)];

const person = rig([
  ["Root", null, [0, 0, 0]],
  ["Hips", "Root", [0, 1, 0]],
  ["LeftUpLeg", "Hips", [0.1, 0, 0]], ["LeftLeg", "LeftUpLeg", [0, -0.45, 0.02]], ["LeftFoot", "LeftLeg", [0, -0.45, 0]],
  ["RightUpLeg", "Hips", [-0.1, 0, 0]], ["RightLeg", "RightUpLeg", [0, -0.45, 0.02]], ["RightFoot", "RightLeg", [0, -0.45, 0]],
  ["Spine", "Hips", [0, 0.1, 0]], ["Spine1", "Spine", [0, 0.15, 0]], ["Spine2", "Spine1", [0, 0.15, 0]],
  ["Neck", "Spine2", [0, 0.1, 0]], ["Head", "Neck", [0, 0.1, 0]],
  ["LeftShoulder", "Spine2", [0.05, 0.05, 0]], ["LeftArm", "LeftShoulder", [0.15, 0, 0]], ["LeftForeArm", "LeftArm", [0, -0.27, -0.06]], ["LeftHand", "LeftForeArm", [0, -0.26, 0]],
  ["RightShoulder", "Spine2", [-0.05, 0.05, 0]], ["RightArm", "RightShoulder", [-0.15, 0, 0]], ["RightForeArm", "RightArm", [0, -0.27, -0.06]], ["RightHand", "RightForeArm", [0, -0.26, 0]],
]);
// The base: standing, the spine swaying ±10° and the hips bobbing, arms hanging. Clip C: the right arm rising sideways.
const base = clip(person, 4, (t) => ({ Spine: { r: qy(10 * Math.sin(t * 2)) }, Hips: { p: [0, 1 + 0.02 * Math.sin(t * 3), 0] } }));
const still = clip(person, 4);
const clipC = clip(person, 4, (t) => ({ RightArm: { r: qz(-20 * t) } }));
const C = { file: "clipC.glb" };
const sources = (c) => (c.file === "clipC.glb" ? clipC : undefined);
const run = (steps, from = base) => core.evaluateTimeline(from, steps, { sources });
const baseBlock = { step: "anim", track: 0, start: 0, length: 4 };
const raise = { up: 0.6, forward: 0.2 };
const moveA = (start = 0.5) => ({ step: "move", track: 1, start, length: 1, on: { ik: "RightHand" }, keys: [{ at: 1, place: raise }] });
const moveB = (start, track = 1, keys = [{ at: 1, place: { up: -0.3, forward: 0.1 } }]) => ({ step: "move", track, start, length: 1, on: { ik: "RightHand" }, keys });

// 0. The rig profiles.
check(core.rigProfile(person.map((n) => n.name)).kind === "person", "a person's rig is known by its bones");

// 1. A chain: B touching A starts on A's last pose.
{
  const r = run([baseBlock, moveA(), moveB(1.5)]);
  const a = world(r.frames, "RightHand", 1.5 - 1 / fps);
  const b = world(r.frames, "RightHand", 1.5);
  check(dist(a.position, b.position) < 0.01, `B starts where A ended (${(dist(a.position, b.position) * 1000).toFixed(1)} mm between the frames)`);
  check(!r.jumps.some((x) => Math.abs(x - 1.5) < 0.01), "no jump where B touches A");
  // A's key is reached: the hand's place in its shoulder's frame is what is beneath at A's start, plus the raise.
  const sh0 = world(base, "RightShoulder", 0.5);
  const h0 = world(base, "RightHand", 0.5);
  const local0 = core.qrot(core.qconj(sh0.rotation), core.sub(h0.position, sh0.position));
  const want = core.add(local0, core.qrot(core.qconj(sh0.rotation), [0, 0.6, 0.2]));
  const sh = world(r.frames, "RightShoulder", 1.5 - 1 / fps);
  const got = core.qrot(core.qconj(sh.rotation), core.sub(a.position, sh.position));
  check(dist(got, want) < 0.001, `the hand reaches A's key (${(dist(got, want) * 1000).toFixed(2)} mm off)`);
}

// 2. A gap: B later starts from what shows through, and A's end jumps.
{
  const r = run([baseBlock, moveA(), moveB(2)]);
  const d = dist(world(r.frames, "RightHand", 2).position, world(base, "RightHand", 2).position);
  check(d < 0.005, `after a gap B starts from the base (${(d * 1000).toFixed(1)} mm)`);
  check(r.jumps.some((x) => Math.abs(x - 1.5) < 0.01), `A's end with nothing after it is a jump (${r.jumps.map((x) => x.toFixed(2)).join(", ")})`);
}

// 3. What shows through can be a cut piece of another clip on a lower track.
{
  const piece = { step: "anim", track: 1, start: 1.6, length: 0.8, clip: C, from: 1.6 };
  const r = run([baseBlock, piece, { ...moveA(), track: 2 }, moveB(2, 2)]);
  const under = run([baseBlock, piece]);
  const d = dist(world(r.frames, "RightHand", 2).position, world(under.frames, "RightHand", 2 - 1 / fps).position);
  check(d < 0.005, `after a gap B starts from Clip C's piece (${(d * 1000).toFixed(1)} mm)`);
  check(dist(world(under.frames, "RightHand", 2).position, world(base, "RightHand", 2).position) > 0.05, "and Clip C's piece is not the base there");
}

// 4. A cut piece keeps its frames.
{
  const r = run([baseBlock, { step: "anim", track: 1, start: 3, length: 0.5, clip: C, from: 1 }]);
  const a = core.angleBetween(r.frames.rot.get("RightArm")[90], clipC.rot.get("RightArm")[30]);
  check(a < 0.01, `a piece at 3 s from 1 s plays Clip C's frame at 1 s (${a.toFixed(4)}°)`);
}

// 5. A blend after A goes into the live motion.
{
  const r = run([baseBlock, moveA(), { step: "blend", track: 1, start: 1.5, length: 1 }]);
  check(!r.jumps.length, `no jump at either end of the blend (${r.jumps.join(", ") || "none"})`);
  let after = 0;
  for (let i = 75; i < r.frames.count; i++) for (const n of r.frames.rot.keys()) after = Math.max(after, core.angleBetween(r.frames.rot.get(n)[i], base.rot.get(n)[i]));
  check(after < 1e-4, `after the blend the base plays as it is (${after.toExponential(1)}°)`);
  let spine = 0;
  for (let i = 45; i < 75; i++) spine = Math.max(spine, core.angleBetween(r.frames.rot.get("Spine")[i], base.rot.get("Spine")[i]));
  check(spine < 1e-4, `the spine keeps swaying through the blend (${spine.toExponential(1)}°)`);
  const end = dist(world(r.frames, "RightHand", 2.5 - 1 / fps).position, world(base, "RightHand", 2.5 - 1 / fps).position);
  check(end < 0.002, `the blend's last frame is on the base (${(end * 1000).toFixed(2)} mm)`);
}

// 5b. Two animation blocks back to back (the phone scene's PS1, Make for V): the base, then Clip C from 2 s on, which
// starts with its arm already 40 degrees round. Alone the join jumps; a blend from the join on, on the track above,
// eases from the base's last pose into Clip C's motion and lands on it.
{
  const joined = [{ step: "anim", track: 0, start: 0, length: 1.5 }, { step: "anim", track: 0, start: 1.5, length: 2, clip: C, from: 2 }];
  const cutOnly = run(joined);
  check(cutOnly.jumps.some((x) => Math.abs(x - 1.5) < 0.01), "two blocks back to back jump at the join");
  const blended = run([...joined, { step: "blend", track: 1, start: 1.5, length: 0.4 }]);
  check(!blended.jumps.length, `a blend from the join on takes the jump away (${blended.jumps.join(", ") || "none"})`);
  const first = core.angleBetween(blended.frames.rot.get("RightArm")[45], base.rot.get("RightArm")[44]);
  check(first < 5, `its first frame stays near the pose before the join (${first.toFixed(2)}°)`);
  const landed = core.angleBetween(blended.frames.rot.get("RightArm")[60], clipC.rot.get("RightArm")[75]);
  check(landed < 0.01, `after the blend Clip C plays as it is (${landed.toFixed(4)}°)`);
}

// 5c. Repeat (the owner, 2026-12-05: an idle three times): one second of Clip C played three times spans 3 s, each pass
// from the stretch's start again, the block's last frame on the last pass's end.
{
  const r = run([baseBlock, { step: "anim", track: 1, start: 0.5, length: 1, clip: C, repeat: 3 }]);
  const at = (t, srcT) => core.angleBetween(r.frames.rot.get("RightArm")[Math.round(t * fps)], clipC.rot.get("RightArm")[Math.round(srcT * fps)]);
  check(at(1.0, 0.5) < 0.01 && at(2.0, 0.5) < 0.01 && at(3.0, 0.5) < 0.01, `each pass plays the same stretch (${at(1.0, 0.5).toFixed(4)}°, ${at(2.0, 0.5).toFixed(4)}°, ${at(3.0, 0.5).toFixed(4)}°)`);
  check(at(3.5 - 1 / fps, 1.0 - 1 / fps) < 0.01, `its last frame is the last pass's last frame (${at(3.5 - 1 / fps, 1.0 - 1 / fps).toFixed(4)}°)`);
  const after = core.angleBetween(r.frames.rot.get("RightArm")[Math.round(3.6 * fps)], base.rot.get("RightArm")[Math.round(3.6 * fps)]);
  check(after < 1e-4, `after 3 passes the base plays again (${after.toExponential(1)}°)`);
}

// 5d. A looping clip's blend back (the owner, 2026-12-05): its last frames ease into its own first frame, so it goes round
// with no jump; before that stretch it plays as it is. The last frame is the block's end frame, which the applied loop
// (<name>_loop, start to end inclusive) plays last (L5, 2026-12-07: a frame earlier left the loop's last frame unblended).
{
  const r = run([baseBlock, { step: "anim", track: 1, start: 1, length: 1, clip: C, loop: true, loopBlend: 0.4 }]);
  const arm = (i) => r.frames.rot.get("RightArm")[i];
  const lastF = Math.round(2 * fps);
  const firstF = Math.round(1 * fps);
  const round = core.angleBetween(arm(lastF), arm(firstF));
  check(round < 0.01, `its last frame is its first frame's pose (${round.toFixed(4)}°)`);
  const before = core.angleBetween(arm(Math.round(1.5 * fps)), clipC.rot.get("RightArm")[Math.round(0.5 * fps)]);
  check(before < 0.01, `before the blend back it plays the clip as it is (${before.toFixed(4)}°)`);
  const plain = run([baseBlock, { step: "anim", track: 1, start: 1, length: 1, clip: C, loop: true }]);
  check(core.angleBetween(plain.frames.rot.get("RightArm")[lastF - 1], plain.frames.rot.get("RightArm")[firstF]) > 5, "without a blend back its end stays its own");
}

// 6. A blend before a move that starts with its own key, on its lane or on a lower track.
{
  const b = moveB(2.5, 1, [{ at: 0, place: { up: 0.5 } }, { at: 1, place: { up: 0.4 } }]);
  const without = run([baseBlock, b]);
  check(without.jumps.some((x) => Math.abs(x - 2.5) < 0.01), "a move with a key at 0 s jumps in");
  const same = run([baseBlock, b, { step: "blend", track: 1, start: 2, length: 0.5 }]);
  check(!same.jumps.some((x) => Math.abs(x - 2.5) < 0.01), `a blend before it on its lane takes the jump away (${same.jumps.join(", ") || "none"})`);
  const lower = run([baseBlock, { ...b, track: 2 }, { step: "blend", track: 1, start: 2, length: 0.5 }]);
  check(!lower.jumps.some((x) => Math.abs(x - 2.5) < 0.01), `so does a blend on a lower track (${lower.jumps.join(", ") || "none"})`);
}

// 7. Nothing below is the rest pose.
{
  const r = run([moveA(1)]);
  let a = 0;
  for (const n of r.frames.rot.keys()) a = Math.max(a, core.angleBetween(r.frames.rot.get(n)[10], [0, 0, 0, 1]));
  check(a < 1e-6 && dist(r.frames.pos.get("Hips")[10], [0, 1, 0]) < 1e-9, "with no animation block, the rest pose shows");
}

// 8. A raise and a turn on the same hand both show.
{
  const turn = { step: "move", track: 2, start: 0.5, length: 1, on: { ik: "RightHand" }, keys: [{ at: 0, turn: { pitch: 45 } }] };
  const both = run([baseBlock, moveA(), turn], still);
  const raiseOnly = run([baseBlock, moveA()], still);
  const t = 1.3;
  const d = dist(world(both.frames, "RightHand", t).position, world(raiseOnly.frames, "RightHand", t).position);
  check(d < 0.001, `the hand is raised as by the raise alone (${(d * 1000).toFixed(2)} mm)`);
  const a = core.angleBetween(world(both.frames, "RightHand", t).rotation, world(still, "RightHand", t).rotation);
  check(Math.abs(a - 45) < 0.5, `and turned 45° by the turn (${a.toFixed(2)}°)`);
}

// 9. The same thing on two tracks: the upper wins. 10. Weight 0.5 goes halfway. 11. Add puts a change on top.
{
  // Relative turns (degrees) for weight and Add; poses (quaternions, the bone's local rotation) for the upper track winning.
  const head = (track, yaw, extra = {}) => ({ step: "move", track, start: 0, length: 4, on: { bones: ["Head"] }, keys: [{ at: 0, turn: extra.pose ? qy(yaw) : { yaw } }], ...extra });
  const head0 = world(still, "Head", 1).rotation;
  const angle = (r) => core.angleBetween(world(r.frames, "Head", 1).rotation, head0);
  check(Math.abs(angle(run([baseBlock, head(1, 30, { pose: true }), head(2, -20, { pose: true })], still)) - 20) < 0.01, "the upper track's turn wins on the same bone");
  check(Math.abs(angle(run([baseBlock, head(1, 40, { weight: 0.5 })], still)) - 20) < 0.01, "weight 0.5 turns halfway");
  check(Math.abs(angle(run([baseBlock, head(1, 30), head(2, 10, { mode: "add" })], still)) - 40) < 0.01, "Add turns 10° on top of 30°");
}

// 12. Not only people: an AV's door turns and its ramp slides, with no IK.
{
  const av = rig([["Root", null, [0, 0, 0]], ["body", "Root", [0, 0.8, 0]], ["door_fl", "body", [0.9, 0, 1.2]], ["ramp", "body", [0, -0.3, -2]]]);
  const parked = clip(av, 2);
  const p = core.rigProfile(av.map((n) => n.name));
  check(p.kind === "rig" && !Object.keys(p.chains).length, "an AV's rig is no person's: no arms or legs");
  const r = core.evaluateTimeline(parked, [
    { step: "move", track: 0, start: 0, length: 2, on: { bones: ["door_fl"] }, keys: [{ at: 1, turn: { yaw: 70 } }], ease: "smooth" },
    { step: "move", track: 1, start: 0, length: 2, on: { bones: ["ramp"] }, keys: [{ at: 1, place: { forward: 1 } }] },
  ]);
  const a = core.angleBetween(r.frames.rot.get("door_fl")[30], [0, 0, 0, 1]);
  check(Math.abs(a - 70) < 0.01, `the door is open 70° at 1 s (${a.toFixed(2)}°)`);
  const half = core.angleBetween(r.frames.rot.get("door_fl")[15], [0, 0, 0, 1]);
  // The move starts from the frame before it (-1), so 0.5 s is 16 of its 31 frames to the key.
  const smooth = (x) => x * x * (3 - 2 * x);
  check(Math.abs(half - 70 * smooth(16 / 31)) < 0.01, `and on the smooth curve at 0.5 s (${half.toFixed(2)}°)`);
  const slid = dist(r.frames.pos.get("ramp")[30], [0, -0.3, -2]);
  check(Math.abs(slid - 1) < 0.001, `the ramp slid 1 m (${slid.toFixed(4)} m)`);
  check(r.frames.keyed.includes("ramp/translation"), "the ramp's slide is written");
  let said = "";
  try {
    core.evaluateTimeline(parked, [{ step: "move", track: 0, start: 0, length: 1, on: { ik: "RightHand" }, keys: [{ at: 1, place: { up: 1 } }] }]);
  } catch (e) {
    said = e.message;
  }
  check(/not a person's/.test(said), `a move by IK on it says why it cannot (${said})`);
}

// 13. A lane turned off is left out; overlapping blocks on a lane are refused.
{
  const r = run([baseBlock, moveA(), { step: "track", track: 1, off: true }]);
  check(dist(world(r.frames, "RightHand", 1.4).position, world(base, "RightHand", 1.4).position) < 1e-9, "a lane turned off leaves the clip as below it");
  let said = "";
  try {
    run([baseBlock, moveA(0.5), moveB(1)]);
  } catch (e) {
    said = e.message;
  }
  check(/overlap/.test(said), "two blocks overlapping on a lane are refused");
  const end = run([baseBlock, moveA(), { step: "end", at: 3 }]);
  check(end.frames.count === 91, `the end marker sets the length (${end.frames.count} frames)`);
  // PS2's Shot camera is for watching: its step changes no frame.
  const shot = run([baseBlock, moveA(), { step: "end", at: 3 }, { step: "shot", keys: [{ at: 0, position: [0, 1.6, 3], target: [0, 1, 0] }, { at: 2, position: [3, 1.6, 0], target: [0, 1, 0], fov: 50 }] }]);
  let moved = 0;
  for (const [bone, list] of end.frames.rot) for (let i = 0; i < list.length; i++) moved = Math.max(moved, core.angleBetween(list[i], shot.frames.rot.get(bone)[i]));
  check(shot.frames.count === end.frames.count && moved < 1e-4, `a Shot step changes no frame (${shot.frames.count} frames, ${moved.toExponential(1)}° apart)`);
  check(core.isTimelineStep({ step: "shot" }), "a Shot step is one of the timeline's, so applyEdits does not refuse it");
  // PS3's Props marks: item events written after the import, nothing in the motion.
  const props = run([baseBlock, moveA(), { step: "end", at: 3 }, { step: "prop", at: 0.5, equip: "Items.crowd_cellphone", slot: "AttachmentSlots.WeaponRight" }, { step: "prop", at: 2, unequip: "AttachmentSlots.WeaponRight" }]);
  let movedP = 0;
  for (const [bone, list] of end.frames.rot) for (let i = 0; i < list.length; i++) movedP = Math.max(movedP, core.angleBetween(list[i], props.frames.rot.get(bone)[i]));
  check(props.frames.count === end.frames.count && movedP < 1e-4, `Props marks change no frame (${props.frames.count} frames, ${movedP.toExponential(1)}° apart)`);
  check(core.isTimelineStep({ step: "prop" }), "a Props mark is one of the timeline's steps");
  // A step in the motion below, at a block's edge, is the motion's (found in the harness on 2026-11-25: a game
  // clip's pinky starting at once where a move without keys began).
  const stepped = clip(person, 4, (t) => ({ LeftHand: { r: qz(t >= 1.4 ? 20 : 0) } }));
  const keyless = { step: "move", track: 1, start: 1.4, length: 1, on: { ik: "RightHand" }, keys: [] };
  const r2 = run([baseBlock, keyless], stepped);
  check(!r2.jumps.length, `a step already in the motion below a block's edge is not a jump (${r2.jumps.join(", ") || "none"})`);
}

// 14. applyEdits runs the timeline, then the other steps, on a .glb.
{
  const glb = core.readGlb(core.writeFrames(base));
  const steps = core.withBase([moveA(), { step: "blend", track: 1, start: 1.5, length: 1 }, { step: "trim", to: 3 }], 4);
  check(steps[0].step === "anim" && steps[0].clip === "base", "withBase puts the clip as made under the blocks");
  const out = await core.applyEdits(glb, steps);
  check(out.report.steps[0].step === "timeline" && out.frames.count === 91, `applyEdits: ${out.report.steps.map((s) => `${s.step}: ${s.did}`).join("; ")}`);
}

// 16. A pasted pose (TL10, decision 12), as the page pastes it: a move on the bones with one key at 0 s, held a
// second, a quarter second blend in and out on its track. The bones hold the pose within 0.1°; the rest is the base.
{
  const pose = { RightArm: qz(-40), RightForeArm: qy(15), RightHand: qz(10) };
  const [first, ...rest] = Object.keys(pose);
  const steps = [
    baseBlock,
    { step: "blend", track: 1, start: 0.75, length: 0.25, ease: "smooth" },
    { step: "blend", track: 1, start: 2, length: 0.25, ease: "smooth" },
    { step: "move", track: 1, start: 1, length: 1, on: { bones: Object.keys(pose) }, keys: [{ at: 0, turn: pose[first], bones: Object.fromEntries(rest.map((b) => [b, { turn: pose[b] }])) }] },
  ];
  const r = run(steps);
  // A block covers its start up to its end; the frame at its end is the next block's (here the blend out's first).
  let held = 0;
  for (let i = 30; i < 60; i++) for (const [b, q] of Object.entries(pose)) held = Math.max(held, core.angleBetween(r.frames.rot.get(b)[i], q));
  check(held < 0.1, `a pasted pose holds on its bones from 1 s to 2 s (${held.toFixed(4)}° off at most)`);
  let others = 0;
  for (let i = 0; i < r.frames.count; i++) others = Math.max(others, core.angleBetween(r.frames.rot.get("Spine")[i], base.rot.get("Spine")[i]));
  check(others < 1e-4, `the bones not pasted play the base (${others.toExponential(1)}°)`);
  check(!r.jumps.length, `no jump into or out of it, the blends take them (${r.jumps.join(", ") || "none"})`);
  let after = 0;
  for (let i = 68; i < r.frames.count; i++) for (const b of Object.keys(pose)) after = Math.max(after, core.angleBetween(r.frames.rot.get(b)[i], base.rot.get(b)[i]));
  check(after < 1e-4, `after the blend out the base again (${after.toExponential(1)}°)`);
}

// 17. A pasted motion: an animation block of another clip, from the range's start, on the copied bones only.
{
  const clipD = clip(person, 4, (t) => ({ RightArm: { r: qz(-20 * t) }, LeftArm: { r: qz(20 * t) } }));
  const D = { game: { set: "d.anims", clip: "d" } };
  const r = core.evaluateTimeline(base, [baseBlock, { step: "anim", track: 1, start: 0.5, clip: D, from: 1, length: 1.5, bones: ["RightArm"] }], { sources: (c) => (c.game?.clip === "d" ? clipD : undefined) });
  let src = 0;
  for (let i = 15; i < 60; i++) src = Math.max(src, core.angleBetween(r.frames.rot.get("RightArm")[i], clipD.rot.get("RightArm")[i + 15]));
  check(src < 0.01, `a pasted motion plays the source's frames on its bone, 1 s on (${src.toFixed(4)}° off at most)`);
  let left = 0;
  for (let i = 0; i < r.frames.count; i++) for (const b of ["LeftArm", "Spine"]) left = Math.max(left, core.angleBetween(r.frames.rot.get(b)[i], base.rot.get(b)[i]));
  check(left < 1e-4, `and nothing on the bones not copied: LeftArm, which the source moves, stays the base's (${left.toExponential(1)}°)`);
}

// 14b. The Action Camera for the game: the view's axes turned into the game's, keys by time, the glides' defaults.
{
  const none = core.actionCameraOf([{ step: "anim", track: 0, start: 0, length: 1 }]);
  check(none === undefined, "no Action Camera without a Shot step");
  const cam = core.actionCameraOf([{ step: "shot", keys: [{ at: 1.2, position: [0.8, 1.55, 2.4], target: [0, 1.1, -0.3], fov: 70 }, { at: 0.4, position: [1, 1.5, 2], target: [0, 1, 0] }] }]);
  check(cam?.keys[0].at === 0.4 && cam.keys[1].at === 1.2, "keys come out by time");
  check(JSON.stringify(cam?.keys[1].position) === JSON.stringify([0.8, -2.4, 1.55]), `behind V is the game's -Y and up its Z (${JSON.stringify(cam?.keys[1].position)})`);
  check(JSON.stringify(cam?.keys[1].target) === JSON.stringify([0, 0.3, 1.1]), `in front of V is the game's +Y (${JSON.stringify(cam?.keys[1].target)})`);
  check(cam?.glideIn === core.ActionCameraDefaults.glideIn && cam.glideOut === core.ActionCameraDefaults.glideOut && cam.keys[1].fov === 70 && cam.keys[0].fov === undefined, "the glides' defaults, and a key's own field of view");
  const set = core.actionCameraOf([{ step: "shot", keys: [{ at: 0, position: [0, 1, 1], target: [0, 1, 0] }], glideIn: 0, glideOut: 0.5 }]);
  check(set?.glideIn === 0 && set.glideOut === 0.5, "glides set on the step are kept, 0 included");
}

// 14b2. A hand put on one's own chest (EDGEweb's NP-6, 2026-12-28): the elbow comes round to the side, not through the back.
for (const side of ["Left", "Right"]) {
  const at = 1;
  const out = side === "Left" ? 1 : -1; // this rig looks along +z
  const chest = world(base, "Spine2", at).position;
  const spot = [chest[0], chest[1] - 0.05, chest[2] + 0.16];
  const move = { step: "move", track: 1, start: at, length: 1.5, on: { ik: `${side}Hand` }, space: "scene", keys: [{ at: 1, place: spot }] };
  const old = run([baseBlock, move]);
  const kept = run([baseBlock, { ...move, elbow: "clear" }]);
  const elbow = (r) => core.worldPath(r.frames, `${side}ForeArm`)[2 * fps].position;
  const hand = core.worldPath(kept.frames, `${side}Hand`)[2 * fps].position;
  const shoulder = world(kept.frames, `${side}Arm`, 2).position;
  const e = elbow(kept);
  check(dist(hand, spot) < 0.001 && (e[0] - shoulder[0]) * out > 0 && e[1] < shoulder[1] && e[2] > shoulder[2], `${side}Hand on the chest: the elbow is ${((e[0] - shoulder[0]) * out * 100).toFixed(0)} cm out and ${((shoulder[1] - e[1]) * 100).toFixed(0)} cm down (it was ${((elbow(old)[0] - shoulder[0]) * out * 100).toFixed(0)} cm out, ${((shoulder[2] - elbow(old)[2]) * 100).toFixed(0)} cm behind)`);
  // No jump on the way there, and a hand that stays away from the body keeps the elbow it had.
  const path = core.worldPath(kept.frames, `${side}ForeArm`).slice(at * fps - 1, 2.4 * fps).map((p) => p.position);
  const step = Math.max(...path.slice(1).map((p, i) => dist(p, path[i])));
  check(step < 0.05, `${side}: the elbow gets there with no jump (${(step * 100).toFixed(1)} cm a frame at most)`);
  const away = { ...move, keys: [{ at: 1, place: [chest[0] + 0.35 * out, chest[1] - 0.2, chest[2] + 0.2] }] };
  const same = dist(elbow(run([baseBlock, away])), elbow(run([baseBlock, { ...away, elbow: "clear" }])));
  check(same < 0.01, `${side}: a hand beside the body keeps its elbow (${(same * 100).toFixed(1)} cm apart)`);
}

// 14c. Hold Here: a hand kept on a spot of the animation's own space while the body moves under it.
{
  const at = 1;
  const { position, rotation: turn } = world(base, "RightHand", at);
  // The arm bent: hanging almost straight, it cannot follow the hips up.
  const spot = [position[0], position[1] + 0.15, position[2]];
  const handPath = (frames) => core.worldPath(frames, "RightHand").slice(at * fps, 2.5 * fps).map((p) => p.position);
  const hold = { step: "move", track: 1, start: at, length: 1.5, on: { ik: "RightHand" }, space: "scene", keys: [{ at: 0, place: spot, turn }] };
  const r = run([baseBlock, hold]).frames;
  const off = Math.max(...handPath(r).map((p) => dist(p, spot)));
  const free = Math.max(...handPath(base).map((p) => dist(p, spot)));
  check(free > 0.02 && off < 0.001, `a held hand stays on its spot (${(off * 1000).toFixed(2)} mm off at most; without the hold it drifts ${(free * 100).toFixed(1)} cm)`);
  const { space, ...shoulder } = hold;
  const s = run([baseBlock, { ...shoulder, keys: [{ at: 0, place: [0.1, -0.3, 0.1] }] }]).frames;
  const drift = Math.max(...handPath(s).map((p, _, all) => dist(p, all[0])));
  check(space === "scene" && drift > 0.02, `without "scene" a key still goes with the shoulder (${(drift * 100).toFixed(1)} cm)`);
  // The body moved by a clip on a track above, made after the hold: it does not carry the hand along.
  const hipsAt = world(base, "Hips", at).position;
  const hips = (track, bones = ["Hips"], more = {}) => ({ step: "move", track, start: at + 0.3, length: 0.8, on: { bones }, keys: [{ at: 0.4, place: { up: -0.1, forward: 0.05 } }], ...more });
  const after = (track) => ({ step: "blend", track, start: at + 1.1, length: 0.3, ease: "smooth" });
  const holdBlend = { step: "blend", track: 1, start: at + 1.5, length: 0.5, ease: "smooth" };
  const over = run([baseBlock, hold, holdBlend, hips(2), after(2)]);
  const offOver = Math.max(...handPath(over.frames).map((p) => dist(p, spot)));
  const sunk = Math.max(...core.worldPath(over.frames, "Hips").slice(at * fps, 2.5 * fps).map((p) => dist(p.position, hipsAt)));
  check(sunk > 0.08 && offOver < 0.001 && over.jumps.every((j) => j === at), `hips moved ${(sunk * 100).toFixed(0)} cm on a track above leave the held hand on its spot (${(offOver * 1000).toFixed(2)} mm off, no jump but the check's own at ${at} s)`);
  const under = run([baseBlock, hips(1), after(1), { ...hold, track: 2 }, { ...holdBlend, track: 2 }]).frames;
  const names = [...over.frames.rot.keys()];
  const apart = Math.max(...names.flatMap((n) => over.frames.rot.get(n).map((q, i) => core.angleBetween ? core.angleBetween(q, under.rot.get(n)[i]) : dist(q, under.rot.get(n)[i]))));
  check(apart < 0.01, `the same as with the hold on the track above (${apart.toFixed(4)} apart at most)`);
  // A clip above that moves the same arm still wins, and one under another arm's hold leaves both on their spots.
  const other = { step: "move", track: 2, start: at + 0.3, length: 0.8, on: { ik: "RightHand" }, space: "scene", keys: [{ at: 0, place: [spot[0], spot[1] + 0.1, spot[2]] }] };
  const won = run([baseBlock, hold, other]).frames;
  const mid = core.worldPath(won, "RightHand")[Math.round((at + 0.7) * fps)].position;
  check(Math.abs(mid[1] - spot[1] - 0.1) < 0.001, "a clip above that moves the same arm still wins over the hold");
  const left = world(base, "LeftHand", at);
  const leftSpot = [left.position[0], left.position[1] + 0.15, left.position[2]];
  const both = run([baseBlock, hold, { ...hold, track: 2, on: { ik: "LeftHand" }, keys: [{ at: 0, place: leftSpot, turn: left.rotation }] }, hips(3)]).frames;
  const offLeft = Math.max(...core.worldPath(both, "LeftHand").slice(at * fps, 2.5 * fps).map((p) => dist(p.position, leftSpot)));
  const offRight = Math.max(...handPath(both).map((p) => dist(p, spot)));
  check(offLeft < 0.001 && offRight < 0.001, `both hands held under one hips clip stay (${(offLeft * 1000).toFixed(2)} and ${(offRight * 1000).toFixed(2)} mm off)`);
  let said = "";
  try {
    run([baseBlock, hold, { ...hold, start: at + 0.5 }, hips(2)]);
  } catch (e) {
    said = e.message;
  }
  check(/Track 1/.test(said), "two holds over each other on one track are still refused by the track's own number");
  const far = run([baseBlock, { ...hold, keys: [{ at: 0, place: [spot[0] - 3, spot[1], spot[2]] }] }]).frames;
  check([...far.rot.values()].flat(2).every(Number.isFinite), "a spot out of reach stretches the arm toward it, with no broken numbers");
}

// 14c2. One arm blending out while the other's clip above plays on: the other arm does not jump at the blend's end.
{
  const right = [
    { step: "move", track: 1, start: 0, length: 1, on: { bones: ["RightArm"] }, keys: [{ at: 0.5, turn: { pitch: 40 } }] },
    { step: "blend", track: 1, start: 1, length: 0.5, ease: "smooth" },
  ];
  const left = (length) => [
    { step: "move", track: 2, start: 0.4, length, on: { ik: "LeftHand" }, keys: [{ at: 0.4, place: { up: 0.2 } }] },
    { step: "blend", track: 2, start: 0.4 + length, length: 0.5, ease: "smooth" },
  ];
  const steps = (frames, bone) => core.worldPath(frames, bone).map((p, i, all) => (i ? dist(p.position, all[i - 1].position) : 0));
  const alone = run([baseBlock, ...left(0.8)]);
  const both = run([baseBlock, ...right, ...left(0.8)]);
  const worst = Math.max(...steps(both.frames, "LeftHand"));
  const usual = Math.max(...steps(alone.frames, "LeftHand"));
  check(!both.jumps.length && worst < usual * 1.05, `the left hand keeps its own path while the right arm blends out (${(worst * 100).toFixed(1)} cm in a frame at most, ${(usual * 100).toFixed(1)} alone)`);
  // Into a clip that starts on the track above where the blend ends, the blend still eases.
  const next = { step: "move", track: 2, start: 1.5, length: 0.8, on: { bones: ["RightArm"] }, keys: [{ at: 0, turn: { pitch: 60 } }] };
  check(!run([baseBlock, ...right, next]).jumps.some((j) => Math.abs(j - 1.5) < 1e-6), "a blend still eases into the clip that starts at its end on the track above");
}

// 14d. The look the Camera track shows, its eases worked in (Auto Key and Key View start from it).
{
  const steps = [
    { step: "track", track: 5, camera: true },
    { step: "blend", track: 5, start: 0.5, length: 0.5, ease: "linear" },
    { step: "move", track: 5, start: 1, length: 1, on: { camera: true }, keys: [{ at: 0, turn: { yaw: 40 } }] },
    { step: "blend", track: 5, start: 2, length: 0.5, ease: "linear" },
  ];
  const plan = core.cameraPlan(steps);
  const yaw = (t) => core.cameraLookShown(plan, t).yaw;
  check(yaw(0.4) === 0 && Math.abs(yaw(0.75) - 20) < 0.01 && yaw(1) === 40 && yaw(1.9) === 40, "a look eases in before its clip and holds in it");
  check(Math.abs(yaw(2.25) - 20) < 0.01 && yaw(2.6) === 0, "and eases out after it");
}

// 15. The timeline runs in a page: its bundle for the browser needs nothing from Node.
{
  const here = path.dirname(fileURLToPath(import.meta.url));
  const r = await esbuild.build({ entryPoints: [path.join(here, "../src/timeline.ts")], bundle: true, platform: "browser", format: "esm", write: false, logLevel: "silent" });
  const js = r.outputFiles[0].text;
  check(!/node:|require\(/.test(js), `the page bundle has no Node imports (${(js.length / 1024).toFixed(0)} KB)`);
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
