// P3 and P1 (docs/design/paired-animations.md): finisher entries of our own, from the player's own game files.
//   node tools/probes/paired-animations/build-pair-test.mjs <out folder outside the repo>
// EdgePairTest3.archive holds:
//   edge_tests\pair\edge_pairs.es          a finisher list of our own with two entries; no file of the game is replaced
//     Edge_FistCopy    the game's fist finisher copied under our own names, in our own files, with no knockout
//     Edge_Handshake   a handshake made from the game's quest clips: V's, and an NPC's (man or woman), about 5 s each
//   edge_tests\pair\...                     the copied and made clips, and four workspots
// Where the NPC stands comes from the sync offset in each workspot entry (the game's fist finisher: 0.78 m in front of V,
// turned to face V), so our clips need no partner tracks.
// REDBRIDGE_EXE and REDCODE_GAME_PATH, else VS Code's settings. The output holds game data: keep it out of the repo.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
const require = createRequire(import.meta.url);
const { startBridge } = require("../../../packages/lipsync-core/scripts/bridge.cjs");
const ac = require("../../../packages/anim-core/dist/index.cjs");

// Where the NPC stands for the handshake, from V's root: measured from the clips' right hands during the shake (both
// hands 0.92 to 0.95 m apart forward, the NPC's 0.25 m (man) to 0.32 m (woman) to V's right of V's; 7 to 10 cm apart in height).
const HANDSHAKE = { forward: 0.93, right: 0.28 };
// Every entry of the game's names a real effector (the knockout), so ours does too: a short cooldown on a hit reaction.
// P7, hands on shoulders: how far ahead of V the other person stands, close enough for V's palm to reach the front of a shoulder.
const HOLD = { forward: 0.6, right: 0 };
const HARMLESS = "Effectors.HitReactionTBHCooldown";
const out = path.resolve(process.argv[2] ?? "");
if (!process.argv[2] || fs.existsSync(out)) throw new Error("Give a new folder for the output");
const { client } = await startBridge();
const bridge = ac.asBridge(client);
const cacheDir = path.join(path.dirname(out), "pair-cache");
const project = ac.ensureProject(out, "EdgePairTest3");
const P = "edge_tests\\pair";
const file = (p) => path.join(project.archiveDir, ...p.split("\\"));
const cname = (v) => ({ $type: "CName", $storage: "string", $value: v });
const res = (p, Flags = "Default") => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: p }, Flags });
const json = async (p) => { const r = await client.request("cr2w.toJson", { path: p }); return JSON.parse(typeof r === "string" ? r : r.json); };
const save = (p, doc) => client.request("cr2w.fromJson", { outFile: file(p), json: JSON.stringify(doc) });
const fnv64 = (t) => { let h = 0xcbf29ce484222325n; for (const b of Buffer.from(t)) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n); return h.toString(); };
const v = (x) => (x && typeof x === "object" && "$value" in x ? x.$value : x && x.DepotPath ? x.DepotPath.$value : x);
const RIG = { pma: "base\\characters\\entities\\player\\player_man_skeleton.rig", pwa: "base\\characters\\entities\\player\\player_woman_skeleton.rig", ma: "base\\characters\\base_entities\\man_base\\man_base.rig", wa: "base\\characters\\base_entities\\woman_base\\woman_base.rig", mb: "base\\characters\\base_entities\\man_big\\man_big.rig" };

function join(pieces, name) {
  const f = pieces.map(([glb, from, to]) => { const fr = ac.framesOf(glb); const a = Math.round(from * fr.fps), b = Math.min(fr.count - 1, Math.round(to * fr.fps)); const g = ac.copyFrames(fr); for (const m of [g.rot, g.pos]) for (const [k, x] of m) m.set(k, x.slice(a, b + 1)); return { ...g, count: b - a + 1 }; });
  const first = f[0], all = ac.copyFrames(first);
  for (const m of ["rot", "pos"]) for (const [k] of all[m]) all[m].set(k, f.flatMap((x, i) => (x[m].get(k) ?? []).slice(i ? 1 : 0)));
  const count = f.reduce((n, x, i) => n + x.count - (i ? 1 : 0), 0);
  return { glb: ac.writeFrames({ ...all, count }, name), seconds: (count - 1) / first.fps };
}
const mix = (a, b, u) => {
  const s = a.length === 4 && a.reduce((n, x, k) => n + x * b[k], 0) < 0 ? -1 : 1;
  const v = a.map((x, k) => x * (1 - u) + s * b[k] * u);
  const l = a.length === 4 ? Math.hypot(...v) : 1;
  return v.map((x) => x / l);
};
/**
 * Hand up, shake, and hand down by the same way: the intro, the shake, and the intro backwards, crossed over a third of
 * a second. A finisher has no blend at its end, so a clip that stops away from its first pose makes V's view jump in one
 * frame (14 cm and 22 degrees here: the flash the owner saw); the game's own end exactly where they began.
 */
function upAndBack(intro, shake, seconds, name) {
  const a = ac.framesOf(intro), b = ac.framesOf(shake), up = a.count - 1, hold = Math.round(seconds * b.fps), cross = 10;
  const all = ac.copyFrames(a);
  for (const m of ["rot", "pos"]) for (const [k, x] of a[m]) {
    const y = b[m].get(k) ?? x;
    const back = [...x].reverse().map((v, i) => (i < cross ? mix(y[Math.min(y.length - 1, hold + i)], v, (i + 1) / (cross + 1)) : v));
    all[m].set(k, [...x.slice(0, up), ...y.slice(0, hold), ...back]);
  }
  const count = up + hold + a.count;
  return { glb: ac.writeFrames({ ...all, count }, name), seconds: (count - 1) / a.fps };
}
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
/** A clip's first frame held for `seconds`, leaning from side to side at the waist (Spine, about the way they face) every `period` seconds. */
function sway(glb, degrees, seconds, period, name) {
  const f = ac.framesOf(glb), nodes = glb.json.nodes, count = Math.round(seconds * f.fps) + 1;
  const parent = new Map();
  nodes.forEach((n, i) => (n.children ?? []).forEach((c) => parent.set(c, i)));
  let above = [0, 0, 0, 1];
  for (let i = parent.get(nodes.findIndex((n) => n.name === "Spine")); i !== undefined; i = parent.get(i)) above = qmul(f.rot.get(nodes[i].name)?.[0] ?? nodes[i].rotation ?? [0, 0, 0, 1], above);
  const below = [-above[0], -above[1], -above[2], above[3]];
  const hold = (m) => new Map([...m].map(([k, x]) => [k, Array.from({ length: count }, () => [...x[0]])]));
  const rot = hold(f.rot), spine = f.rot.get("Spine")[0];
  // The way they face is the view's z.
  rot.set("Spine", Array.from({ length: count }, (_, i) => { const a = ((degrees * Math.PI) / 360) * Math.sin((2 * Math.PI * i) / f.fps / period); return qmul(qmul(qmul(below, [0, 0, Math.sin(a), Math.cos(a)]), above), spine); }));
  return { glb: ac.writeFrames({ ...f, count, rot, pos: hold(f.pos) }, name), seconds: (count - 1) / f.fps };
}
const add = async (rigPath, set, clip, glb, seconds) => {
  const rig = Object.values(ac.Rigs).find((r) => r.rig.toLowerCase() === rigPath.toLowerCase());
  const r = await ac.addClip(bridge, project, rig, clip, glb, { seconds, license: { source: "game", note: "A test, from the game's own clips" } }, undefined, set);
  console.log(`  ${r.set}: ${clip} ${seconds.toFixed(2)} s`);
};
const exported = async (set, clip) => ac.clipOf(await ac.exportGame(bridge, cacheDir, set, ".anims.glb", {}, "anims"), clip);

try {
  // 1. The fist finisher's clips under our own names, in our own files (a rename keeps the clips' data as it is).
  const fist = {};
  for (const k of ["pma", "pwa", "ma", "wa", "mb"]) {
    const doc = await json(`base\\animations\\weapon\\melee_fists\\${k}_fist_finisher.anims`);
    for (const e of doc.Data.RootChunk.animations) { const a = e.Data.animation.Data; a.name = cname(v(a.name).replace("finisher_melee_fist_", "edge_fist_")); }
    fist[k] = `${P}\\fist_${k}.anims`;
    await save(fist[k], doc);
    console.log(`  ${fist[k]}: ${doc.Data.RootChunk.animations.map((e) => v(e.Data.animation.Data.name)).join(", ")}`);
  }

  // 2. The handshake: the game's quest clips, the hand up, a shake, and down again (the woman's has no hand coming up).
  const VSET = "base\\animations\\player\\interactive_scene\\player_male__stand__rh_hand_shake__01.anims";
  const MSET = "ep1\\animations\\quest\\main_quests\\q307\\q307_01_pickup\\body\\q307_01_pickup__nusa_agent.anims";
  const WSET = "base\\animations\\quest_custom\\q003\\q003_p2_militech_agent\\animsets\\q003_militech_agent_female_average_custom_anims.anims";
  const vs = upAndBack(await exported(VSET, "stand__2h_on_sides__01__to__stand__rh_hand_shake__01__turn0__01"), await exported(VSET, "stand__rh_hand_shake__01"), 2.0, "edge_handshake");
  const ms = upAndBack(await exported(MSET, "stand__2h_back__01__to__stand__rh_shake__01__turn0__01"), await exported(MSET, "stand__rh_shake__01"), 1.634, "edge_handshake");
  const ws = join([[await exported(WSET, "stand__rh_shake__01"), 0, 5.0]], "edge_handshake");
  const shake = { pma: `${P}\\handshake_pma.anims`, ma: `${P}\\handshake_ma.anims`, wa: `${P}\\handshake_wa.anims` };
  await add(RIG.pma, shake.pma, "edge_handshake", vs.glb, vs.seconds);
  await add(RIG.ma, shake.ma, "edge_handshake", ms.glb, ms.seconds);
  await add(RIG.wa, shake.wa, "edge_handshake", ws.glb, ws.seconds);

  // 2b. P7's pair: both stand and sway at the waist, the other person by 8 degrees (a shoulder moves about 7 cm each way), V
  // by 2, and end on their first pose. No hand reaches: only the game's arm IK can put one on a shoulder. V stands as in the
  // shake, shoulders forward of the camera's usual place, but with the right arm down as at the handshake's start, so the
  // two can be far enough apart for V to see the hand (P7-1: 0.36 m was nose to nose).
  const hold = { pma: `${P}\\hold_pma.anims`, ma: `${P}\\hold_ma.anims`, wa: `${P}\\hold_wa.anims` };
  const shaking = ac.framesOf(ac.readGlb(vs.glb)), mid = Math.round(2.5 * shaking.fps), v0 = ac.copyFrames(shaking);
  const arm = /^Right(Shoulder|Arm|ForeArm|Hand|InHand.*|HandEnd)|^WeaponRight$/;
  for (const m of ["rot", "pos"]) for (const [k, x] of shaking[m]) v0[m].set(k, x.map(() => x[arm.test(k) ? 0 : mid]));
  const vPose = ac.applyControlRig(v0, await ac.controlRigFor(bridge, cacheDir, ac.Rigs.player_man), undefined, { ownCamera: true });
  for (const [k, pose, degrees] of [["pma", ac.readGlb(ac.writeFrames(vPose, "edge_hold")), 2], ["ma", await ac.referenceClip(bridge, cacheDir, ac.Rigs.man_base), 8], ["wa", await ac.referenceClip(bridge, cacheDir, ac.Rigs.woman_base), 8]]) {
    const s = sway(pose, degrees, 7, 3.5, "edge_hold");
    await add(RIG[k], hold[k], "edge_hold", s.glb, s.seconds);
  }

  // 3. Six workspots, from the game's fist finisher pair.
  const offset = (y, x = 0) => ({ $type: "Transform", orientation: { $type: "Quaternion", i: 0, j: 0, k: -1, r: 0 }, position: { $type: "Vector4", W: 0, X: x, Y: y, Z: 0 } });
  // The game takes one loading handle per animation entry, the gameplay ones first, then the cinematics: one short and it
  // reads past the list and crashes (P3-1, 2026-12-18). So the fist finisher's entry is replaced where it stands, and the
  // handles are made again from the entries.
  const setup = (s, set) => {
    const a = s.animations;
    for (const k of ["gameplay", "cinematics"]) a[k] = a[k].flatMap((e) => (!/fist_finisher/.test(v(e.animSet)) ? [e] : set ? [{ ...e, animSet: res(set) }] : []));
    const paths = [...a.gameplay, ...a.cinematics].map((e) => v(e.animSet));
    a.hash = fnv64(`${v(s.rig)}|${paths.join("|")}`);
    s.loadingHandles = paths.map((p) => res(p));
    if (set && !paths.includes(set)) throw new Error(`${set} is in no entry of ${v(s.rig)}`);
  };
  const checked = async (p) => {
    const doc = JSON.parse((await client.request("cr2w.fileToJson", { file: file(p) })).json);
    for (const s of doc.Data.RootChunk.workspotTree.Data.finalAnimsets) {
      const want = [...s.animations.gameplay, ...s.animations.cinematics].map((e) => v(e.animSet)), got = s.loadingHandles.map(v);
      if (JSON.stringify(want) !== JSON.stringify(got)) throw new Error(`${p}, ${v(s.rig)}: ${want.length} animation entries, ${got.length} loading handles`);
    }
  };
  const workspots = { fist: { y: 0.780353963, clip: "edge_fist_01", v: { pma: fist.pma, pwa: fist.pwa }, npc: { ma: fist.ma, wa: fist.wa, mb: fist.mb } },
    handshake: { y: HANDSHAKE.forward, x: HANDSHAKE.right, clip: "edge_handshake", v: { pma: shake.pma, pwa: shake.pma }, npc: { ma: shake.ma, wa: shake.wa } },
    hold: { y: HOLD.forward, x: HOLD.right, clip: "edge_hold", v: { pma: hold.pma, pwa: hold.pma }, npc: { ma: hold.ma, wa: hold.wa } } };
  const vTemplate = await json("base\\gameplay\\workspots\\finisher\\player_finisher.workspot");
  const nTemplate = await json("base\\gameplay\\workspots\\finisher\\npc_finisher.workspot");
  for (const [name, w] of Object.entries(workspots)) {
    const a = structuredClone(vTemplate), at = a.Data.RootChunk.workspotTree.Data, list = at.rootEntry.Data.list[0].Data;
    list.list = [list.list[0]];
    list.weights = [1];
    Object.assign(list.list[0].Data, { animName: cname(w.clip), slotName: cname(w.clip), syncOffset: offset(w.y, w.x) });
    for (const s of at.finalAnimsets) { const k = /player_man/.test(v(s.rig)) ? "pma" : /player_woman/.test(v(s.rig)) ? "pwa" : null; if (k) setup(s, w.v[k]); }
    await save(`${P}\\player_${name}.workspot`, a);
    await checked(`${P}\\player_${name}.workspot`);
    const n = structuredClone(nTemplate), nt = n.Data.RootChunk.workspotTree.Data, root = nt.rootEntry.Data;
    const exit = root.list.find((e) => e.Data.$type === "workExitAnim");
    Object.assign(exit.Data, { animName: cname(w.clip), slotName: cname(w.clip), syncOffset: offset(w.y, w.x) });
    root.list = root.list.filter((e) => e.Data.$type !== "workExitAnim" || e === exit);
    for (const s of nt.finalAnimsets) {
      const k = { "man_base.rig": "ma", "woman_base.rig": "wa", "man_big.rig": "mb" }[v(s.rig).split("\\").pop()];
      setup(s, k && w.npc[k]);
    }
    await save(`${P}\\npc_${name}.workspot`, n);
    await checked(`${P}\\npc_${name}.workspot`);
    console.log(`  ${P}\\player_${name}.workspot and npc_${name}.workspot: ${w.clip}, ${w.y} m ahead, ${w.x ?? 0} m right`);
  }

  // 4. A finisher list of our own: two copies of the game's fists entry, their handles renumbered (P3 had them in a copy of
  // the game's whole list, which replaced its file).
  const es = await json("base\\gameplay\\strike\\finisher.es");
  const effects = [];
  const fistsEntry = es.Data.RootChunk.effects.find((e) => v(e.tag) === "Wea_Fists");
  let next = Math.max(...JSON.stringify(es).match(/"Handle(?:Ref)?Id":"(\d+)"/g).map((m) => +m.match(/\d+/)[0])) + 1;
  for (const [tag, name, w] of [["Edge_FistCopy", "fist", workspots.fist], ["Edge_Handshake", "handshake", workspots.handshake], ["Edge_Hold", "hold", workspots.hold]]) {
    const map = new Map();
    const copy = JSON.parse(JSON.stringify(fistsEntry), (k, x) => { if ((k === "HandleId" || k === "HandleRefId") && typeof x === "string") { if (!map.has(x)) map.set(x, String(next++)); return map.get(x); } return x; });
    copy.tag = cname(tag);
    const scenario = JSON.stringify(copy).includes("gameRegular1v1FinisherScenario");
    if (!scenario) throw new Error("no scenario in the fists entry");
    const walk = (o) => { if (!o || typeof o !== "object") return; if (o.$type === "gameRegular1v1FinisherScenario") { o.attackerWorkspot = res(`${P}\\player_${name}.workspot`, "Soft"); o.targetWorkspot = res(`${P}\\npc_${name}.workspot`, "Soft"); o.syncData = [{ $type: "gameFinisherSyncData", effector: { $type: "TweakDBID", $storage: "string", $value: HARMLESS }, syncAnimSlotName: cname(w.clip) }]; } for (const x of Object.values(o)) walk(x); };
    walk(copy);
    effects.push(copy);
  }
  es.Data.RootChunk.effects = effects;
  const LIST = `${P}\\edge_pairs.es`;
  await save(LIST, es);
  const back = await client.request("cr2w.fileToJson", { file: file(LIST) });
  const tags = JSON.parse(back.json).Data.RootChunk.effects.map((e) => v(e.tag));
  console.log(`  ${LIST}: ${tags.join(", ")}`);

  const packed = await client.request("project.pack", { dir: project.archiveDir, outDir: path.join(out, "packed"), modName: "EdgePairTest3" });
  console.log(packed.archive, fs.statSync(packed.archive).size, "bytes");
} finally {
  client.stop();
}
