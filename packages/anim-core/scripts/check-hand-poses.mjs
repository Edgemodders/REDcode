// anim-core's check of the hand poses (REDcode's docs/design/animation-timeline.md, Hand poses, TL10): every pose
// is read from the game for both bodies and hands it has; the fist is the game's (its middle joints, tips and the
// thumb's base as the probe measured them); and a pose held by a move on the hand's bones plays the game clip's
// moment within 0.1 degree over the move. Needs REDbridge and the game (no Uthana, no key):
//   npm run build && node scripts/check-hand-poses.mjs [<REDbridge.exe> <game folder>]
// The exe and game default to REDBRIDGE_EXE and REDCODE_GAME_PATH, else VS Code's settings. Exports go in a temp
// cache; nothing is written into a project.
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createRequire } from "node:module";
import * as core from "../dist/index.mjs";

const require = createRequire(import.meta.url);
const { BridgeClient } = require("../../../extensions/redcode/dist/bridgeClient.js");

function setting(key) {
  try {
    const text = fs.readFileSync(path.join(process.env.APPDATA ?? "", "Code", "User", "settings.json"), "utf8");
    const m = new RegExp(`"${key.replace(/\./g, "\\.")}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`).exec(text);
    return m ? JSON.parse(`"${m[1]}"`) : undefined;
  } catch {
    return undefined;
  }
}

let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};

const exe = process.argv[2] || process.env.REDBRIDGE_EXE || setting("redcode.bridgePath");
const game = process.argv[3] || process.env.REDCODE_GAME_PATH || setting("redcode.gamePath");
const cache = path.join(os.tmpdir(), "anim-core-hand-poses");
const client = new BridgeClient({ exe, gamePath: game });
client.start();
const bridge = core.asBridge(client);

const deg = (q) => (2 * Math.acos(Math.min(1, Math.abs(q[3]))) * 180) / Math.PI;
const between = (a, b) => deg(core.qmul(core.qconj(a), b));

try {
  // Every pose, both bodies, both hands where the game has one.
  const read = {};
  for (const pose of core.HandPoses) {
    for (const body of ["man", "woman"]) {
      for (const side of ["Right", "Left"]) {
        if (!pose.ref(body, side)) {
          check(pose.id === "phone" && side === "Left", `${pose.id} ${body} ${side}: none, as listed`);
          continue;
        }
        const r = await core.readHandPose(bridge, cache, pose.id, body, side);
        read[`${pose.id}:${body}:${side}`] = r.bones;
        // 19 hand bones and the wrist.
        check(Object.keys(r.bones).length === 20, `${pose.id} ${body} ${side}: ${Object.keys(r.bones).length} bones from ${r.ref.clip}`);
      }
    }
  }

  // The fist is the game's: measured against the rig's rest pose (the probe, 2026-12-02).
  const ref = await core.referenceClip(bridge, cache, core.Rigs.man_base);
  const rest = new Map(ref.json.nodes.filter((n) => n.name).map((n) => [n.name, n.rotation ?? [0, 0, 0, 1]]));
  const fist = read["fist:man:Right"];
  const bend = (b) => Math.round(between(rest.get(b), fist[b]));
  check(Math.abs(bend("RightHandMiddle2") - 66) <= 2 && Math.abs(bend("RightHandMiddle3") - 67) <= 2, `the fist's middle finger: ${bend("RightHandMiddle1")}/${bend("RightHandMiddle2")}/${bend("RightHandMiddle3")} (the game's 76/66/67)`);
  check(Math.abs(bend("RightInHandThumb") - 44) <= 2, `the fist's thumb base turns ${bend("RightInHandThumb")} degrees (the game's 44)`);
  const apart = Math.max(...Object.keys(fist).filter((b) => b !== "RightHand").map((b) => between(fist[b], read["fist:woman:Right"][b])));
  check(apart < 0.5, `the man's and the woman's fist are the same turns, finger by finger (${apart.toFixed(3)} degrees apart at most)`);

  // A pose held by a move on the hand's bones: one key at 0, held to the move's end, plays the game's moment.
  const base = core.framesOf(ref);
  const bones = core.handBones([...base.rot.keys()], "Right");
  check(bones.length === 19, `the right hand has ${bones.length} bones without the wrist`);
  const key = { at: 0, turn: fist[bones[0]], bones: Object.fromEntries(bones.slice(1).map((b) => [b, { turn: fist[b] }])) };
  const steps = [{ step: "move", track: 1, start: 0.5, length: 1, on: { bones }, keys: [key] }];
  const out = core.evaluateTimeline(base, core.withBase(steps, (base.count - 1) / base.fps)).frames;
  let worst = 0;
  // Its first frame, its middle and its last (the frame at 1.5 s is the clip's own again: the move ends before it).
  for (const i of [Math.round(0.5 * base.fps), Math.round(1 * base.fps), Math.round(1.5 * base.fps) - 1]) {
    for (const b of bones) worst = Math.max(worst, between(out.rot.get(b)[i], fist[b]));
  }
  check(worst < 0.1, `a held fist plays the game's moment within 0.1 degree over the move (worst ${worst.toFixed(3)})`);
  const before = Math.round(0.2 * base.fps);
  check(between(out.rot.get("RightHandMiddle2")[before], base.rot.get("RightHandMiddle2")[before]) < 0.1, "before the move, the hand is the clip's own");
  check(between(out.rot.get("LeftHandMiddle2")[Math.round(1 * base.fps)], base.rot.get("LeftHandMiddle2")[Math.round(1 * base.fps)]) < 0.1, "the other hand is left alone");
} catch (e) {
  check(false, `stopped: ${e.message}`);
} finally {
  client.stop?.();
}
console.log(failed ? `${failed} failed` : "all pass");
process.exit(failed ? 1 : 0);
