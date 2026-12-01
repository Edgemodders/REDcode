// anim-core's check of clips for V (Probe E, docs/design/animation-tools.md AT4): V's control rig learnt from V's
// own clips, V's own wave rebuilt from its body bones alone, and an NPC clip fitted onto both of V's skeletons.
// Needs REDbridge and the game (no Uthana, no key):
//   npm run build && node scripts/check-v.mjs [<REDbridge.exe> <game folder>]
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
const ang = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180) / Math.PI;

/** Imports a clip as a new set on the rig in a scratch project, exports it again and compares each bone's turns. */
async function checkRoundTrip(rig, glb) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "anim-core-check-v-project-"));
  try {
    const project = core.projectAt(dir);
    const { set } = await core.addClip(bridge, project, rig, "check_v", glb, { seconds: 1 });
    const file = path.join(project.archiveDir, ...set.split("\\"));
    const doc = (await bridge.request("cr2w.open", { file })).doc;
    let type = "?";
    try {
      const node = await bridge.request("cr2w.getNode", { doc, path: "animations.0.Data.animation.Data.animBuffer.Data" });
      type = node.type;
    } finally {
      await bridge.request("cr2w.close", { doc });
    }
    const rawDir = path.join(dir, "raw-back");
    const r = await bridge.request("project.export", { file, archiveDir: project.archiveDir, rawDir, options: {} });
    const back = core.framesOf(core.readGlb(fs.readFileSync(path.resolve(rawDir, r.written.find((w) => w.toLowerCase().endsWith(".glb"))))));
    const made = core.framesOf(core.readGlb(glb));
    let worst = 0;
    let bone = "";
    for (const [name, keys] of made.rot) {
      const got = back.rot.get(name);
      if (!got) continue;
      for (let i = 0; i < Math.min(keys.length, got.length); i++) {
        const d = ang(keys[i], got[i]);
        if (d > worst) [worst, bone] = [d, name];
      }
    }
    return { type, worst, bone, bones: made.rot.size };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const exe = process.argv[2] || process.env.REDBRIDGE_EXE || setting("redcode.bridgePath");
const game = process.argv[3] || process.env.REDCODE_GAME_PATH || setting("redcode.gamePath");
const cache = path.join(os.tmpdir(), "anim-core-check-v");
const client = new BridgeClient({ exe, gamePath: game });
const bridge = core.asBridge(client);
client.start();
try {
  for (const id of ["player_man", "player_woman"]) {
    const rig = core.Rigs[id];
    const npc = core.Rigs[rig.madeOn];
    console.log(`\n${rig.label} (${path.basename(rig.rig)}), made on ${npc.id}`);
    const t0 = Date.now();
    const controls = await core.controlRigFor(bridge, cache, rig);
    const computed = controls.rules.filter((r) => r.pos || r.rot);
    console.log(`     control rig: ${controls.rules.length} bones, ${computed.length} follow the body (learnt in ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    check(controls.rules.length === 81, "V's skeleton has 81 control bones beyond the NPC rig's");
    const byPos = controls.rules.filter((r) => r.pos).length;
    console.log(`     ${byPos} follow a body bone's position, ${controls.rules.filter((r) => r.rot).length} its rotation`);
    check(byPos >= 30, "at least 30 control bones follow a body bone's position");
    check(["Torso_World_RightArm_Hand_IK_JNT", "arm_left_ik", "leg_left_ik", "Torso_LeftLeg_Foot_IK_JNT"].every((b) => controls.rules.find((r) => r.bone === b)?.pos), "the hand and foot IK targets follow the body");
    const again = await core.controlRigFor(bridge, cache, rig);
    check(JSON.stringify(again) === JSON.stringify(controls), "the control rig comes back the same from the cache");

    // V's own wave, its control bones taken away and worked out again from its body.
    const setFile = await core.exportGame(bridge, cache, rig.referenceSet, ".anims.glb", {}, "anims");
    const own = core.framesOf(core.clipOf(setFile, rig.referenceClip));
    const rebuilt = core.applyControlRig(own, controls);
    const sk = core.skeletonOf(own.json.nodes);
    let worst = 0;
    for (let i = 0; i < own.count; i++) {
      const a = core.worldAt(own, sk, i);
      const b = core.worldAt(rebuilt, sk, i);
      for (const r of controls.rules) if (r.pos) worst = Math.max(worst, core.len(core.sub(a.p.get(r.bone), b.p.get(r.bone))) * 100);
    }
    console.log(`     V's own wave rebuilt: the body-following control bones within ${worst.toFixed(2)} cm`);
    check(worst < 1, "rebuilt from its body, V's own wave puts those bones within 1 cm");

    // An NPC clip onto V: the NPC rig's standing idle, as if it were a made motion.
    const motion = await core.referenceClip(bridge, cache, npc);
    const { glb, report } = await core.fitFor(bridge, cache, rig, motion, "check_v", {});
    const out = core.readGlb(glb);
    const a = out.json.animations[0];
    const names = new Set(a.channels.map((c) => `${out.json.nodes[c.target.node].name}/${c.target.path}`));
    console.log(`     NPC idle on V: ${a.channels.length} channels, missing ${report.missingBones.length}, controls ${JSON.stringify(report.controls)}, facing ${report.facing.toFixed(1)} deg, lift ${(report.grounding.lift * 100).toFixed(1)} cm`);
    check(out.json.nodes.length === 153, "the clip is on V's skeleton (153 nodes)");
    check(a.channels.length === 304 && controls.rules.every((r) => names.has(`${r.bone}/rotation`) && names.has(`${r.bone}/translation`)), "every bone keyed, rotation and translation, the control bones too (304 channels)");
    check(report.missingBones.length === 0, "no body bone missing");
    check(a.extras?.schema?.type === "wkit.cp2077.gltf.anims", "WolvenKit's clip extras kept");
    // The body: the motion's rotations on V's bones.
    const f = core.framesOf(out);
    const mf = core.framesOf(motion);
    let body = 0;
    for (const n of ["Spine2", "LeftArm", "RightForeArm", "Head", "LeftUpLeg"]) body = Math.max(body, ang(f.rot.get(n)[0], mf.rot.get(n)[0]));
    check(body < 0.5, `the body's turns are the motion's (worst ${body.toFixed(2)} deg on five bones)`);
    // The first person camera's control under the chest, not at the origin (what threw the camera in REDnode's test).
    const w = core.worldAt(f, core.skeletonOf(out.json.nodes), 0);
    const cam = w.p.get("Torso_fppCamera_Aim_JNT");
    const head = w.p.get("Head");
    console.log(`     camera aim at ${cam.map((v) => v.toFixed(2)).join(", ")}, head at ${head.map((v) => v.toFixed(2)).join(", ")}`);
    check(core.len(core.sub(cam, head)) < 1.2, "the camera's aim stays near the head");

    // The same motion with its Root starting turned 37 degrees and the hips turned back (the world pose unchanged), as
    // a GLB from Uthana comes: V's camera hangs from the Root, so it must still look where the body faces (the owner,
    // 2026-12-01: V's first person view turned about 30 degrees while the body faced ahead).
    const turned = core.framesOf(motion);
    const t = [0, Math.sin((37 * Math.PI) / 360), 0, Math.cos((37 * Math.PI) / 360)];
    const tb = core.qconj(t);
    turned.rot.set("Root", turned.rot.get("Root").map((q) => core.qmul(q, t)));
    turned.rot.set("Hips", turned.rot.get("Hips").map((q) => core.qmul(tb, q)));
    turned.pos.set("Hips", turned.pos.get("Hips").map((p) => core.qrot(tb, p)));
    const fitTurned = await core.fitFor(bridge, cache, rig, core.readGlb(core.writeFrames(turned, "check_v")), "check_v", {});
    const ft = core.framesOf(core.readGlb(fitTurned.glb));
    const look = (fr) => {
      const w = core.worldAt(fr, core.skeletonOf(fr.json.nodes), 0);
      const d = core.sub(w.p.get("Torso_fppCamera_Target_JNT"), w.p.get("Torso_fppCamera_Aim_JNT"));
      return (Math.atan2(d[0], -d[2]) * 180) / Math.PI;
    };
    const off = Math.abs(((look(ft) - look(f) + 540) % 360) - 180);
    console.log(`     Root started turned: moved ${(fitTurned.report.rootStart ?? 0).toFixed(1)} deg back onto the hips; the camera looks ${off.toFixed(1)} deg from the plain fit's`);
    check(off < 1, "with the motion's Root started turned, the camera still looks where the body faces");

    // Into a .anims and read back. V's standing set is SIMD and its export says preferSIMD; WolvenKit's SIMD encoder
    // garbled V's clips (the owner, 2026-12-01: arms and a leg gone in the game), so made clips ask for its compressed one.
    check(a.extras?.optimizationHints?.preferSIMD === false, "the clip asks WolvenKit for its compressed buffer, not SIMD");
    const roundTrip = await checkRoundTrip(rig, glb);
    console.log(`     imported and read back: ${roundTrip.type}, worst ${roundTrip.worst.toFixed(2)} deg on ${roundTrip.bone} over ${roundTrip.bones} bones`);
    check(roundTrip.type === "animAnimationBufferCompressed", "the .anims holds a compressed buffer");
    check(roundTrip.worst < 2, "every bone reads back within 2 degrees of the clip as made");
  }
} finally {
  client.stop();
}
console.log(failed ? `\n${failed} failed` : "\nall pass");
process.exit(failed ? 1 : 0);
