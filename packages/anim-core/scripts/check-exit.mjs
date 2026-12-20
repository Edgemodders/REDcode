// The exit clip (the phone scene's end, 2026-12-07) against REDbridge: makeExitClip on a copy of the phone probe's
// phone_ws_v, then reads what it made.
//   node scripts/check-exit.mjs <REDbridge.exe> <game folder> <PhoneProbe project folder>
// Build anim-core first (npm run build). Nothing in the project is changed: it works on a copy in the temp folder.
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as core from "../dist/index.mjs";

const [exe, game, probe] = process.argv.slice(2);
if (!exe || !game || !probe) {
  console.log("node scripts/check-exit.mjs <REDbridge.exe> <game folder> <PhoneProbe project folder>");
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
const D = 180 / Math.PI;
// The angle between two turns from the chord between the quaternions (acos near 1 cannot tell float32 values apart).
const angle = (a, b) => {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  const c = Math.hypot(a[0] - s * b[0], a[1] - s * b[1], a[2] - s * b[2], a[3] - s * b[3]);
  return 4 * Math.asin(Math.min(1, c / 2)) * D;
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// 1. The pure parts: reversed marks.
{
  const steps = [
    { step: "prop", at: 0.8, equip: "Items.crowd_cellphone", slot: "AttachmentSlots.WeaponRight", name: "phone_on" },
    { step: "prop", at: 2, unequip: "AttachmentSlots.WeaponRight" },
    { step: "prop", at: 2.5, equip: "Items.crowd_shard_a" },
    { step: "prop", at: 9, unequip: "AttachmentSlots.WeaponRight" },
    { step: "anim", track: 0, start: 0, length: 3 },
  ];
  const r = core.reversedProps(steps, 3);
  const said = JSON.stringify(r.map((p) => [p.at, p.equip ?? null, p.unequip ?? p.slot ?? null]));
  check(
    said === JSON.stringify([[0, "Items.crowd_shard_a", core.DefaultSlot], [0.5, null, core.DefaultSlot], [1, "Items.crowd_cellphone", "AttachmentSlots.WeaponRight"], [2.2, null, "AttachmentSlots.WeaponRight"]]),
    `reversedProps over 3 s: the shard held at the end is put there at 0 and goes at 0.5 s; the phone comes back at 1 s and goes at 2.2 s; the mark past the end is left out (${said})`,
  );
}

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "anim-core-exit-check-"));
const b = new BridgeClient({ exe, gamePath: game });
b.start();
try {
  const bridge = core.asBridge(b);
  const proj = path.join(scratch, "PhoneProbe");
  fs.cpSync(probe, proj, { recursive: true, filter: (f) => !/[\\/](packed|\.git)([\\/]|$)/.test(f) });
  const project = core.projectAt(proj);
  const cacheDir = path.join(os.tmpdir(), "anim-core-check-v");
  const clip = "phone_ws_v";
  const orig = core.recordOf(project, clip);
  const origGlb = path.join(path.dirname(path.join(project.rawDir, ...core.addedSet(project, clip).split("\\"))), `${clip}.glb`);
  const of = core.framesOf(core.readGlb(fs.readFileSync(origGlb)));
  const T = (of.count - 1) / of.fps;
  console.log(`${clip}: ${T.toFixed(3)} s as applied, ${of.count} frames; marks ${JSON.stringify((orig.edits ?? []).filter((s) => s.step === "prop").map((s) => [s.at, s.equip ?? s.unequip]))}`);

  // 2. Made.
  const r = await core.makeExitClip(bridge, project, clip, { cacheDir });
  check(r.name === "phone_ws_v_out" && Math.abs(r.seconds - T) < 1e-6, `${r.name}, ${r.seconds.toFixed(3)} s, as long as the clip as applied`);
  const rec = core.recordOf(project, r.name);
  check(rec?.ownCamera === true && rec.exitOf?.clip === clip && rec.exitOf.set === core.addedSet(project, clip), `its record keeps its camera and names its clip (${JSON.stringify({ ownCamera: rec?.ownCamera, exitOf: rec?.exitOf })})`);
  check(core.exitsOf(project, clip).map((m) => m.name).join() === r.name, "exitsOf finds it");

  // 3. Its frames: the clip's backwards, exactly in its .glb, and within the game's compression in its set.
  const exitGlb = path.join(path.dirname(path.join(project.rawDir, ...r.set.split("\\"))), `${r.name}.glb`);
  const ef = core.framesOf(core.readGlb(fs.readFileSync(exitGlb)));
  let worstR = 0;
  let worstP = 0;
  // The camera group's last half second is eased to dead ahead (core.easeExitCamera): left out of this comparison.
  const eased = (bone, i) => bone === "Torso_fppCamera_Control_GRP" && i > of.count - 1 - Math.round(core.ExitEaseSeconds * of.fps);
  for (const [bone, rots] of of.rot) {
    const e = ef.rot.get(bone);
    if (!e) continue;
    for (let i = 0; i < of.count; i++) if (!eased(bone, i)) worstR = Math.max(worstR, angle(rots[of.count - 1 - i], e[i]));
  }
  for (const [bone, ps] of of.pos) {
    const e = ef.pos.get(bone);
    if (!e) continue;
    for (let i = 0; i < of.count; i++) if (!eased(bone, i)) worstP = Math.max(worstP, dist(ps[of.count - 1 - i], e[i]));
  }
  check(ef.count === of.count && worstR < 1e-3 && worstP < 1e-6, `frame i of the exit is frame ${of.count - 1} - i of the clip, every bone (${ef.count} frames, worst ${worstR.toExponential(1)}°, ${worstP.toExponential(1)} m)`);
  const out = fs.mkdtempSync(path.join(scratch, "export-"));
  const setFile = (set) => path.join(project.archiveDir, ...set.split("\\"));
  const exported = async (set, name) => {
    await bridge.request("project.export", { file: setFile(set), archiveDir: project.archiveDir, rawDir: out, options: {} });
    return core.framesOf(core.clipOf(path.join(out, ...set.split("\\")).replace(/\.anims$/i, ".anims.glb"), name));
  };
  const gameOrig = await exported(core.addedSet(project, clip), clip);
  const gameExit = await exported(r.set, r.name);
  // As the game shows the camera group (turned about CameraPivot): the exit's end eases the view about the eye.
  const CG = "Torso_fppCamera_Control_GRP";
  const shown = (f) => {
    const pos = new Map(f.pos);
    if (f.rot.has(CG) && f.pos.has(CG)) pos.set(CG, f.pos.get(CG).map((p, k) => core.shownCameraPlace(f.rot.get(CG)[k], p)));
    return { ...f, pos };
  };
  const eye = (f, i) => core.worldAt(shown(f), core.skeletonOf(f.json.nodes), i).p.get("Torso_fppCamera_Aim_JNT");
  const hand = (f, i) => core.worldAt(f, core.skeletonOf(f.json.nodes), i).p.get("RightHand");
  let worstEye = 0;
  let worstHand = 0;
  for (let i = 0; i < gameOrig.count; i += 5) {
    const j = gameOrig.count - 1 - i;
    worstEye = Math.max(worstEye, dist(eye(gameOrig, j), eye(gameExit, i)));
    worstHand = Math.max(worstHand, dist(hand(gameOrig, j), hand(gameExit, i)));
  }
  check(worstEye < 0.005 && worstHand < 0.005, `in the game's sets, V's eye and right hand on the exit follow the clip's backwards (worst ${(worstEye * 1000).toFixed(2)} mm, ${(worstHand * 1000).toFixed(2)} mm)`);
  const look = (f, i) => {
    const w = core.worldAt(shown(f), core.skeletonOf(f.json.nodes), i);
    const a = w.p.get("Torso_fppCamera_Aim_JNT");
    const t = w.p.get("Torso_fppCamera_Target_JNT");
    return Math.asin((t[1] - a[1]) / dist(t, a)) * D;
  };
  const side = (f, i) => {
    const w = core.worldAt(shown(f), core.skeletonOf(f.json.nodes), i);
    const a = w.p.get("Torso_fppCamera_Aim_JNT");
    const t = w.p.get("Torso_fppCamera_Target_JNT");
    return Math.atan2(-(t[0] - a[0]), -(t[2] - a[2])) * D;
  };
  // Its last half second eases the view to dead ahead and level, where V's own camera looks once the workspot lets go
  // (2026-12-15: the hand-over snapped by the start pose's 4.1° down and 2.4° to the side).
  const last = gameExit.count - 1;
  const easeFrames = Math.round(core.ExitEaseSeconds * gameExit.fps) + 1;
  check(
    Math.abs(look(gameExit, last)) < 0.5 && Math.abs(side(gameExit, last)) < 0.5 && Math.abs(look(gameExit, last - easeFrames) - look(gameOrig, easeFrames)) < 0.5,
    `the exit's view ends dead ahead and level (${look(gameExit, last).toFixed(1)}° up, ${side(gameExit, last).toFixed(1)}° to the side; the clip starts at ${look(gameOrig, 0).toFixed(1)}°), and follows the clip's until the ease`,
  );
  check(Math.abs(look(gameExit, 0) - look(gameOrig, gameOrig.count - 1)) < 0.5, `the exit's view starts as the clip's ends (${look(gameExit, 0).toFixed(1)}° against ${look(gameOrig, gameOrig.count - 1).toFixed(1)}°)`);

  // 4. Its item events, reversed.
  const ev = await core.readClipEvents(bridge, setFile(r.set), r.name);
  const expect = core.reversedProps(orig.edits ?? [], T);
  check(r.marks === expect.length && ev.length === expect.length, `${ev.length} item events in the exit's set, as reversedProps says (${expect.length})`);
  check(
    ev[0]?.equip?.item === "Items.crowd_cellphone" && Math.round(ev[0].at * 30) === 0 && !!ev[1]?.unequip && Math.abs(ev[1].at - (T - 0.833)) < 1.5 / 30,
    `the phone is in the hand from frame 0 and goes at ${ev[1]?.at.toFixed(3)} s (${T.toFixed(3)} - 0.833) (${JSON.stringify(ev)})`,
  );
  // The exit ends on a still hold of its last pose (2026-12-15: played whole on a loop, it started again before the
  // game's stop took), in the same set, named in the record, with nothing put in the hands.
  const held = core.recordOf(project, r.name);
  const inSet = await core.clipsIn(bridge, setFile(r.set));
  check(
    inSet.length === 2 && inSet.includes(r.name) && inSet.includes(`${r.name}_loop`) && held?.anim?.loopClip === `${r.name}_loop` && Math.abs((held?.anim?.loopFrom ?? -1) - T) < 1.5 / 30,
    `the exit's set holds the exit and its still hold ${r.name}_loop from ${held?.anim?.loopFrom} s (${inSet.join(", ")})`,
  );
  const holdEvents = await core.readClipEvents(bridge, setFile(r.set), `${r.name}_loop`).catch(() => []);
  check(holdEvents.length === 0, `the hold puts nothing in the hands (${JSON.stringify(holdEvents)})`);

  // 5. An Apply on the exit keeps its camera (ownCamera); the same frames with the camera rule would lose it.
  const before = core.framesOf(core.readGlb(fs.readFileSync(exitGlb)));
  const steps = [...(rec.edits ?? core.recordOf(project, r.name).edits ?? []), { step: "trim", to: Math.round((T - 1 / 30) * 1000) / 1000 }];
  await core.editClip(bridge, project, r.name, steps, { cacheDir, set: r.set });
  const after = core.framesOf(core.readGlb(fs.readFileSync(exitGlb)));
  const G = "Torso_fppCamera_Control_GRP";
  let worstG = 0;
  for (let i = 0; i < after.count; i++) worstG = Math.max(worstG, angle(before.rot.get(G)[i], after.rot.get(G)[i]));
  const controls = await core.controlRigFor(bridge, cacheDir, core.rigFor(rec.anim.rig));
  const ruled = core.applyControlRig(before, controls);
  let ruleApart = 0;
  for (let i = 0; i < before.count; i++) ruleApart = Math.max(ruleApart, angle(before.rot.get(G)[i], ruled.rot.get(G)[i]));
  check(worstG < 0.01, `an Apply with a trim keeps the exit's camera group (worst ${worstG.toFixed(4)}°; the camera rule alone would move it up to ${ruleApart.toFixed(1)}°)`);
  check((await core.readClipEvents(bridge, setFile(r.set), r.name)).length === expect.length, "its marks are still written after that Apply");

  // 6. Made again: over an exit whose only steps are its marks it needs no asking; with a step of the modder's it does.
  const id = core.recordOf(project, r.name).id;
  let asked = false;
  try {
    await core.makeExitClip(bridge, project, clip, { cacheDir });
  } catch (e) {
    asked = e instanceof core.EditedClipError;
  }
  check(asked, "made again over an exit with a step of the modder's (the trim): EditedClipError");
  const again = await core.makeExitClip(bridge, project, clip, { cacheDir, overwriteEdited: true });
  check(core.recordOf(project, again.name).id === id && core.recordOf(project, again.name).edits.every((s) => s.step === "prop"), "made again with the modder's word: the same id, the trim gone, the marks back");
  const third = await core.makeExitClip(bridge, project, clip, { cacheDir });
  check(core.recordOf(project, third.name).id === id, "and again with only its marks: no asking, the same id");

  // 7. Long names: two clips whose exits would be cut to the same name get one each, and keep it when made again.
  const long = "stand_2h_on_sides_01_to_stand_rh_phone";
  const exits = [];
  for (const n of [`${long}_0`, `${long}_1`]) {
    await core.addClip(bridge, project, core.rigFor(rec.anim.rig), n, fs.readFileSync(origGlb), { seconds: T });
    exits.push((await core.makeExitClip(bridge, project, n, { cacheDir })).name);
  }
  const remade = (await core.makeExitClip(bridge, project, `${long}_1`, { cacheDir })).name;
  check(exits[0] !== exits[1] && exits.every((n) => n.length <= 40) && remade === exits[1], `the exits of two long names: ${exits.join(" and ")}`);
} finally {
  await b.stop?.();
  fs.rmSync(scratch, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
