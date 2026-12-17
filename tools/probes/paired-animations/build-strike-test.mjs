// S1 (docs/research/strike-animations.md): the archive of the strike test, from the player's own game files.
//   node tools/probes/paired-animations/build-strike-test.mjs <out folder outside the repo>
// For V as a woman and as a man:
//   edge_tests\strike\<body>\swing.anims   combo_attack_01, the game's katana swing under the fists' name
//   edge_tests\strike\<body>\kick.anims    combo_attack_02, a kick of the game's people put on V
//   edge_tests\strike\<body>\kick_spot.anims and .workspot   the same kick as edge_kick, for the third person
//   edge_tests\strike\<body>\device.ent    a bare object at V's feet that carries the workspot and a camera
// and an ArchiveXL file that gives V the first two sets only while the switch edge_style is on.
// REDBRIDGE_EXE and REDCODE_GAME_PATH, else VS Code's settings. The output holds game data: keep it out of the repo.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
const require = createRequire(import.meta.url);
const { startBridge } = require("../../../packages/lipsync-core/scripts/bridge.cjs");
const ac = require("../../../packages/anim-core/dist/index.cjs");

const out = path.resolve(process.argv[2] ?? "");
if (!process.argv[2] || fs.existsSync(out)) throw new Error("Give a new folder for the output");
const { client } = await startBridge();
const bridge = ac.asBridge(client);
const cacheDir = path.join(path.dirname(out), "strike-cache");
const project = ac.ensureProject(out, "EdgeStrikeTest");
const cname = (v) => ({ $type: "CName", $storage: "string", $value: v });
const res = (p, Flags = "Soft") => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: p }, Flags });
const bits = (m) => ({ $type: "FixedPoint", Bits: Math.round(m * 131072) });
const json = async (p) => { const r = await client.request("cr2w.toJson", { path: p }); return JSON.parse(typeof r === "string" ? r : r.json); };
const instance = async (type) => { const r = await client.request("cr2w.createInstance", { type }); const v = r.value ?? r.instance ?? r; return typeof v === "string" ? JSON.parse(v) : v; };
const fnv64 = (t) => { let h = 0xcbf29ce484222325n; for (const b of Buffer.from(t)) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n); return h.toString(); };

function cut(f, from, to) {
  const g = ac.copyFrames(f);
  for (const m of [g.rot, g.pos]) for (const [k, v] of m) m.set(k, v.slice(from, to + 1));
  return { ...g, count: to - from + 1 };
}
/** A bone's place in the model at a frame, from the clip's own nodes. */
function worldPos(f, bone, i) {
  const nodes = f.json.nodes, parent = new Map();
  nodes.forEach((n, p) => (n.children ?? []).forEach((c) => parent.set(c, p)));
  const turn = ([x, y, z, w], v) => { const t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])]; return [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]]; };
  let at = nodes.findIndex((n) => n.name === bone), v = [0, 0, 0];
  while (at !== undefined && at >= 0) {
    const n = nodes[at], q = f.rot.get(n.name)?.[i] ?? n.rotation ?? [0, 0, 0, 1], p = f.pos.get(n.name)?.[i] ?? n.translation ?? [0, 0, 0];
    v = turn(q, v).map((x, k) => x + p[k]);
    at = parent.get(at);
  }
  return v;
}
const add = async (rig, set, clip, glb, seconds) => {
  const r = await ac.addClip(bridge, project, rig, clip, glb, { seconds, license: { source: "game", note: "A test, from the game's own clips" } }, undefined, set);
  console.log(`  ${r.set}: ${clip} ${seconds.toFixed(2)} s`);
};

try {
  // The kick, cut to the half second before the foot is furthest from the hips and the recovery after it.
  const KICKS = "base\\animations\\synced\\encounter_workspots\\synced_ma_encounter_workspot.anims";
  const kicks = ac.clipOf(await ac.exportGame(bridge, cacheDir, KICKS, ".anims.glb", {}, "anims"), "ganger_kick_victim_unarmed_01");
  const whole = ac.framesOf(kicks);
  let best = { d: 0, i: 0, foot: "" };
  for (const foot of ["LeftFoot", "RightFoot"]) for (let i = 0; i < whole.count; i++) {
    const a = worldPos(whole, foot, i), h = worldPos(whole, "Hips", i), d = Math.hypot(a[0] - h[0], a[2] - h[2]);
    if (d > best.d) best = { d, i, foot };
  }
  const from = Math.max(0, best.i - 15), to = Math.min(whole.count - 1, best.i + 24);
  console.log(`kick: ${best.foot} furthest out (${best.d.toFixed(2)} m) at ${(best.i / whole.fps).toFixed(2)} of ${(whole.count / whole.fps).toFixed(2)} s; cut ${from} to ${to}, the hit at ${((best.i - from) / whole.fps).toFixed(2)} s`);
  const motion = ac.readGlb(ac.writeFrames(cut(whole, from, to), "kick"));
  const kickSeconds = (to - from) / whole.fps;

  const xl = ["animations:"];
  const template = await json("base\\workspots\\common\\ground\\generic__stand_ground_arms_crossed__01.workspot").catch(() => null)
    ?? await json("base\\workspots\\quest\\main_quests\\part1\\q116\\q116_05_mikoshi\\q116__player__stand__hand_shake__01.workspot");
  const empty = await json("base\\quest\\minor_quests\\mq061\\entities\\mq061_empty_entity.ent");

  for (const [body, id, letter] of [["woman", "player_woman", "w"], ["man", "player_man", "m"]]) {
    console.log(body);
    const rig = ac.Rigs[id], dir = `edge_tests\\strike\\${body}`;
    const swing = ac.framesOf(ac.clipOf(await ac.exportGame(bridge, cacheDir, `base\\animations\\weapon\\katana\\p${letter}a_katana.anims`, ".anims.glb", {}, "anims"), "combo_attack_01"));
    await add(rig, `${dir}\\swing.anims`, "combo_attack_01", ac.writeFrames(swing, "combo_attack_01"), (swing.count - 1) / swing.fps);
    for (const [file, clip] of [["kick", "combo_attack_02"], ["kick_spot", "edge_kick"]]) {
      const fit = await ac.fitFor(bridge, cacheDir, rig, motion, clip, { inPlace: true });
      await add(rig, `${dir}\\${file}.anims`, clip, fit.glb, kickSeconds);
    }
    for (const s of ["swing", "kick"]) {
      const ents = [`base\\characters\\entities\\player\\player_${letter}a_fpp.ent`, `ep1\\characters\\entities\\player\\player_${letter}a_fpp_ep1.ent`];
      xl.push("  - entity:", ...ents.map((e) => `      - ${e}`), `    set: ${dir}\\${s}.anims`, "    vars: [ edge_style ]", "    priority: 64");
    }

    // The workspot: the kick once, then out (as REDnode's world.writeWorkspot makes one).
    const ws = structuredClone(template), tree = ws.Data.RootChunk.workspotTree.Data, set = `${dir}\\kick_spot.anims`;
    tree.rootEntry.Data.list = [{ HandleId: "200001", Data: { $type: "workSequence", category: "Any", disableAutoTransition: 0, flags: 0, id: { $type: "workWorkEntryId", id: 901 }, idleAnim: cname("edge_kick"), loopInfinitely: 0, previousLoopInfinitely: 0,
      list: [{ HandleId: "200002", Data: { $type: "workAnimClip", animName: cname("edge_kick"), blendOutTime: 0.15, flags: 2, id: { $type: "workWorkEntryId", id: 902 } } }] } }];
    Object.assign(tree, { idCounter: 903, inertializationDurationEnter: 0.1, inertializationDurationExitNatural: 0.2, inertializationDurationExitForced: 0.2, autoTransitionBlendTime: 0.1, customTransitionAnims: [], workspotRig: res(rig.rig) });
    const setup = structuredClone(tree.finalAnimsets[0]);
    setup.rig = res(rig.rig);
    setup.animations.cinematics = [{ $type: "animAnimSetupEntry", animSet: res(set, "Default"), priority: 200, variableNames: [] }];
    setup.animations.gameplay = [];
    setup.animations.hash = fnv64(`${rig.rig}|${set}`);
    setup.loadingHandles = [res(set, "Default")];
    tree.finalAnimsets = [setup];
    const file = (p) => path.join(project.archiveDir, ...p.split("\\"));
    await client.request("cr2w.fromJson", { outFile: file(`${dir}\\kick.workspot`), json: JSON.stringify(ws) });

    // The device: the workspot, and a camera behind V's right shoulder that looks past V (x right, y forward, z up).
    const ent = structuredClone(empty), root = ent.Data.RootChunk;
    const spot = await instance("workWorkspotResourceComponent"), cam = await instance("gameCameraComponent");
    Object.assign(spot, { name: cname("edge_workspot"), id: "5150001", workspotResource: res(`${dir}\\kick.workspot`) });
    const yaw = (16 * Math.PI) / 360, pitch = (-9 * Math.PI) / 360;
    Object.assign(cam, { name: cname("edge_camera"), id: "5150002", localTransform: { $type: "WorldTransform", Position: { $type: "WorldPosition", x: bits(0.8), y: bits(-2.4), z: bits(1.55) },
      Orientation: { $type: "Quaternion", i: Math.cos(yaw) * Math.sin(pitch), j: Math.sin(yaw) * Math.sin(pitch), k: Math.sin(yaw) * Math.cos(pitch), r: Math.cos(yaw) * Math.cos(pitch) } } });
    root.components = [spot, cam];
    root.compiledData.Data.Chunks = [root.compiledData.Data.Chunks[0], structuredClone(spot), structuredClone(cam)];
    root.compiledData.Data.CruidDict = { 0: "0", 1: "5150001", 2: "5150002" };
    await client.request("cr2w.fromJson", { outFile: file(`${dir}\\device.ent`), json: JSON.stringify(ent) });
    const back = await client.request("cr2w.fileToJson", { file: file(`${dir}\\device.ent`) });
    const b = JSON.parse(back.json).Data.RootChunk;
    console.log(`  device.ent: components ${b.components.map((c) => (c.Data ?? c).$type).join(", ")}; compiled ${b.compiledData.Data.Chunks.map((c) => c.$type).join(", ")}`);
  }
  const packed = await client.request("project.pack", { dir: project.archiveDir, outDir: path.join(out, "packed"), modName: "EdgeStrikeTest" });
  fs.writeFileSync(path.join(path.dirname(packed.archive), "EdgeStrikeTest.archive.xl"), xl.join("\n") + "\n");
  console.log(packed.archive, fs.statSync(packed.archive).size, "bytes");
  console.log(`kick ${kickSeconds.toFixed(3)} s, hit at ${((best.i - from) / whole.fps).toFixed(3)} s`);
} finally {
  client.stop();
}
