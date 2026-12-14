// PS4's view against REDbridge: V's first person camera on the head, and a look on top of it, worked out with V's
// control bones on a made clip (the phone probe's phone_ws_v). Nothing is written to the project.
//   node scripts/check-view.mjs <REDbridge.exe> <game folder> <PhoneProbe project folder>
// Build anim-core first (npm run build).
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as core from "../dist/index.mjs";

const [exe, game, probe] = process.argv.slice(2);
if (!exe || !game || !probe) {
  console.log("node scripts/check-view.mjs <REDbridge.exe> <game folder> <PhoneProbe project folder>");
  process.exit(1);
}
const here = path.dirname(fileURLToPath(import.meta.url));
const req = createRequire(path.join(here, "../../../extensions/redcode/package.json"));
const { BridgeClient } = req("./dist/bridgeClient.js");

let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const deg = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180) / Math.PI;
const dirAngle = (a, b) => (Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (core.len(a) * core.len(b))))) * 180) / Math.PI;
const G = "Torso_fppCamera_Control_GRP";
const A = "Torso_fppCamera_Aim_JNT";
const T = "Torso_fppCamera_Target_JNT";

const b = new BridgeClient({ exe, gamePath: game });
b.start();
try {
  const bridge = core.asBridge(b);
  const cacheDir = path.join(os.tmpdir(), "anim-core-check-v");
  const rig = core.Rigs.player_woman;
  const controls = await core.controlRigFor(bridge, cacheDir, rig);
  check(!!controls?.headView, `V's control rig has the camera-on-the-head rule (${controls?.headView ? `eye ${controls.headView.aim.map((v) => v.toFixed(3))} in the group` : "none"})`);
  const glbFile = path.join(probe, "source", "raw", "phoneprobe", "anims", "phone_ws_v", "phone_ws_v.glb");
  const run = async (view) => core.framesOf(core.readGlb(await core.withControls(bridge, cacheDir, rig, fs.readFileSync(glbFile), "phone_ws_v", view)));
  const off = await run(undefined);
  // Times scaled to the clip: the owner edits phone_ws_v (3.67 s long since 2026-12-06; the checks were written on 12.2 s).
  const u = Math.min(1, (off.count - 1) / off.fps / 5.5);
  const follow = await run({ step: "view", follow: true });
  const look = await run({ step: "view", follow: true, keys: [{ at: 0, pitch: 0 }, { at: 4 * u, pitch: -60 }] });
  const sk = core.skeletonOf(off.json.nodes);
  // Measured where the game shows the camera group: it turns it about a point 20 cm ahead (camera.ts, CameraPivot), and
  // anim-core writes the group's place so that the game shows it where it was worked out.
  const shownCache = new WeakMap();
  const shown = (f) => {
    if (shownCache.has(f)) return shownCache.get(f);
    const rg = f.rot.get(G);
    const pg = f.pos.get(G);
    const pos = new Map(f.pos);
    if (rg && pg) pos.set(G, pg.map((p, i) => core.shownCameraPlace(rg[i], p)));
    const s = { ...f, pos };
    shownCache.set(f, s);
    return s;
  };
  const at = (f, i) => core.worldAt(shown(f), sk, i);
  // Held: the group keeps its place under the chest; following: under the head.
  let headSpread = 0;
  let chestSpreadFollow = 0;
  const w0 = at(follow, 0);
  const rel0 = core.qmul(core.qconj(w0.r.get("Head")), w0.r.get(G));
  const chest0 = core.qmul(core.qconj(w0.r.get("Torso_Chest_Control_GRP") ?? w0.r.get("Spine3")), w0.r.get(G));
  for (let i = 0; i < follow.count; i += 5) {
    const w = at(follow, i);
    headSpread = Math.max(headSpread, deg(core.qmul(core.qconj(w.r.get("Head")), w.r.get(G)), rel0));
    chestSpreadFollow = Math.max(chestSpreadFollow, deg(core.qmul(core.qconj(w.r.get("Torso_Chest_Control_GRP") ?? w.r.get("Spine3")), w.r.get(G)), chest0));
  }
  check(headSpread < 0.01, `on the head, the camera keeps its turn from the head every frame (${headSpread.toExponential(1)}° at most)`);
  check(chestSpreadFollow > 1, `and so it turns against the chest as the head moves (${chestSpreadFollow.toFixed(1)}° at most)`);
  // The view's direction with no view step is today's held camera: unchanged by PS4.
  const viewDir = (w) => core.sub(w.p.get(T), w.p.get(A));
  // Without a view step the camera group is held under the chest, as V's own clips hold it (the rig's held value).
  const heldRule = controls.rules.find((r) => r.bone === G);
  let heldDiff = 0;
  for (let i = 0; i < off.count; i += 5) heldDiff = Math.max(heldDiff, core.angleBetween(off.rot.get(G)[i], heldRule.heldRot));
  check(heldDiff < 0.01, `without a view step the camera is held as V's own clips hold it (${heldDiff.toExponential(1)}°)`);
  // The look: at 4 s the view is 60° lower than following alone, and the eye has not moved.
  const i4 = Math.round(4 * u * look.fps);
  const wf = at(follow, i4);
  const wl = at(look, i4);
  const df = viewDir(wf);
  const dl = viewDir(wl);
  const down = (v) => (Math.asin(v[1] / core.len(v)) * 180) / Math.PI;
  check(Math.abs(dirAngle(df, dl) - 60) < 0.5, `a key of pitch -60 at 4 s turns the view 60° (${dirAngle(df, dl).toFixed(2)}°)`);
  check(down(dl) < down(df) - 30, `and down, not up (${down(df).toFixed(1)}° to ${down(dl).toFixed(1)}° above level)`);
  const eyeMoved = core.len(core.sub(wl.p.get(A), wf.p.get(A)));
  check(eyeMoved < 0.001, `about the eye: it stays where it is (${(eyeMoved * 1000).toFixed(2)} mm)`);
  // Half way to the key, smoothstep: half the turn.
  const i2 = Math.round(2 * u * look.fps);
  const half = dirAngle(viewDir(at(follow, i2)), viewDir(at(look, i2)));
  check(Math.abs(half - 30) < 1, `half way there at 2 s (${half.toFixed(2)}°)`);
  check(core.isTimelineStep({ step: "view" }), "a View step is one of the timeline's steps");

  // The Camera track (the owner, 2026-12-06): blocks on { camera: true } on a track marked camera.
  const camRun = async (steps) => core.framesOf(core.readGlb(await core.withControls(bridge, cacheDir, rig, fs.readFileSync(glbFile), "phone_ws_v", undefined, core.cameraPlan(steps))));
  const track = { step: "track", track: 9, camera: true, name: "Camera" };
  const cam = (start, length, extra) => ({ step: "move", track: 9, start, length, on: { camera: true }, keys: [], ...extra });
  const full = await camRun([track, cam(0, 12.2, { follow: { amount: 1 } })]);
  let fullSpread = 0;
  for (let i = 0; i < full.count; i += 5) {
    const a = at(full, i);
    const b = at(follow, i);
    fullSpread = Math.max(fullSpread, dirAngle(viewDir(a), viewDir(b)));
  }
  check(fullSpread < 0.05, `Follow Head at 100% is the camera on the head (${fullSpread.toExponential(1)}° apart at most)`);
  const part = await camRun([track, cam(0, 12.2, { follow: { amount: 0.4 } })]);
  let partOk = true;
  let partMax = 0;
  for (let i = 0; i < part.count; i += 5) {
    const toHead = dirAngle(viewDir(at(part, i)), viewDir(at(follow, i)));
    const toMade = dirAngle(viewDir(at(part, i)), viewDir(at(off, i)));
    const whole = dirAngle(viewDir(at(follow, i)), viewDir(at(off, i)));
    if (whole > 2 && !(toMade < whole * 0.55 && toHead < whole * 0.75)) partOk = false;
    partMax = Math.max(partMax, toMade);
  }
  check(partOk, `Follow Head at 40% lies between the camera as made and on the head (up to ${partMax.toFixed(1)}° from as made)`);
  const smooth = await camRun([track, cam(0, 12.2, { follow: { amount: 1, smooth: 0.6 } })]);
  const jitter = (f) => {
    let sum = 0;
    for (let i = 1; i < f.count; i++) sum += dirAngle(viewDir(at(f, i)), viewDir(at(f, i - 1)));
    return sum;
  };
  check(jitter(smooth) < jitter(full) * 0.95, `smoothing 0.6 s takes the sway down (${jitter(full).toFixed(1)}° of turning in all to ${jitter(smooth).toFixed(1)}°)`);
  const looked = await camRun([track, cam(0, 12.2, { keys: [{ at: 4 * u, turn: { pitch: -40 }, place: { forward: 0.2 } }] })]);
  const wm = at(off, i4);
  const wk = at(looked, i4);
  check(Math.abs(dirAngle(viewDir(wm), viewDir(wk)) - 40) < 0.5, `a Look key of 40° down turns the view 40° (${dirAngle(viewDir(wm), viewDir(wk)).toFixed(2)}°)`);
  const moved = core.sub(wk.p.get(A), wm.p.get(A));
  const along = core.dot(moved, core.norm(viewDir(wk)));
  check(Math.abs(core.len(moved) - 0.2) < 0.005 && along > 0.195, `and 0.2 m forward moves the eye 0.2 m along the new look (${core.len(moved).toFixed(3)} m, ${along.toFixed(3)} along it)`);
  // Two blocks with a blend between: the blend starts at the first's look and ends at the second's.
  const blended = await camRun([track, cam(0, 4 * u, { keys: [{ at: 0, turn: { pitch: -40 } }] }), cam(4 * u, 8.2, { keys: [{ at: 0, turn: { pitch: 0 } }] }), { step: "blend", track: 9, start: 4 * u, length: u }]);
  const ang = (i) => dirAngle(viewDir(at(blended, i)), viewDir(at(off, i)));
  const f4 = Math.round(4 * u * blended.fps);
  const f45 = Math.round(4.5 * u * blended.fps);
  const f5 = Math.round(5.1 * u * blended.fps);
  check(Math.abs(ang(f4) - 40) < 2 && ang(f45) > 5 && ang(f45) < 35 && ang(f5) < 1, `a 1 s blend eases from 40° down to ahead (${ang(f4).toFixed(1)}°, ${ang(f45).toFixed(1)}°, ${ang(f5).toFixed(1)}°)`);
  // As REDcode's Add Blend Here puts it where two blocks meet (EDGEweb's C6, 2026-12-06): the blend takes the end of the
  // earlier block, between the two, and eases into where the later one starts.
  const between = await camRun([track, cam(0, 3 * u, { keys: [{ at: 0, turn: { pitch: -40 } }] }), cam(4 * u, 8.2, { keys: [{ at: 0, turn: { pitch: 0 } }] }), { step: "blend", track: 9, start: 3 * u, length: u }]);
  const angB = (t) => dirAngle(viewDir(at(between, Math.round(t * u * between.fps))), viewDir(at(off, Math.round(t * u * between.fps))));
  check(Math.abs(angB(2.9) - 40) < 2 && angB(3.5) > 5 && angB(3.5) < 35 && angB(3.97) < 4 && angB(4.1) < 1, `a blend between two blocks eases from the first's look into the second's (${[2.9, 3.5, 3.97, 4.1].map((t) => angB(t).toFixed(1)).join("°, ")}°)`);
  // The body is the timeline's: a camera step changes no body bone.
  const bodyFrames = core.framesOf(core.readGlb(fs.readFileSync(glbFile)));
  const plain = core.evaluateTimeline(bodyFrames, [{ step: "anim", track: 0, start: 0 }]);
  const withCam = core.evaluateTimeline(bodyFrames, [{ step: "anim", track: 0, start: 0 }, track, cam(0, 3, { keys: [{ at: 1, turn: { pitch: -40 } }] })]);
  let bodyMoved = 0;
  // Normalized: some of the game's keys are not quite unit length, and such a key against itself reads 0.06°.
  for (const [bone, list] of withCam.frames.rot) for (let i = 0; i < list.length; i += 7) bodyMoved = Math.max(bodyMoved, core.angleBetween(core.qnorm(list[i]), core.qnorm(plain.frames.rot.get(bone)[i])));
  check(bodyMoved < 0.01, `a camera step changes no body bone in the timeline (${bodyMoved.toExponential(1)}°)`);
  const vl = core.viewLookAt([{ at: 1, yaw: 10 }, { at: 3, yaw: 30, pitch: -20 }], 2);
  check(Math.abs(vl.yaw - 20) < 1e-9 && Math.abs(vl.pitch + 10) < 1e-9 && core.viewLookAt([{ at: 1, yaw: 10 }], 0).yaw === 10, `viewLookAt eases between keys and holds the ends (${JSON.stringify(vl)})`);
} finally {
  await b.stop?.();
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
