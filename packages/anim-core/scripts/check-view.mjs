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
  const follow = await run({ step: "view", follow: true });
  const look = await run({ step: "view", follow: true, keys: [{ at: 0, pitch: 0 }, { at: 4, pitch: -60 }] });
  const sk = core.skeletonOf(off.json.nodes);
  const at = (f, i) => core.worldAt(f, sk, i);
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
  const before = core.framesOf(core.readGlb(fs.readFileSync(glbFile)));
  let heldDiff = 0;
  for (let i = 0; i < off.count; i += 5) heldDiff = Math.max(heldDiff, dirAngle(viewDir(at(off, i)), viewDir(at(before, i))));
  check(heldDiff < 0.01, `without a view step the camera is as the clip had it (${heldDiff.toExponential(1)}°)`);
  // The look: at 4 s the view is 60° lower than following alone, and the eye has not moved.
  const i4 = Math.round(4 * look.fps);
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
  const i2 = Math.round(2 * look.fps);
  const half = dirAngle(viewDir(at(follow, i2)), viewDir(at(look, i2)));
  check(Math.abs(half - 30) < 1, `half way there at 2 s (${half.toFixed(2)}°)`);
  check(core.isTimelineStep({ step: "view" }), "a View step is one of the timeline's steps");
  const vl = core.viewLookAt([{ at: 1, yaw: 10 }, { at: 3, yaw: 30, pitch: -20 }], 2);
  check(Math.abs(vl.yaw - 20) < 1e-9 && Math.abs(vl.pitch + 10) < 1e-9 && core.viewLookAt([{ at: 1, yaw: 10 }], 0).yaw === 10, `viewLookAt eases between keys and holds the ends (${JSON.stringify(vl)})`);
} finally {
  await b.stop?.();
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
