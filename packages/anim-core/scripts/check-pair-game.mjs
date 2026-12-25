// Make for Game (REDcode's pair mode, PM2) against the game, in a throwaway project: what it writes and what it refuses.
//   npm run build && node scripts/check-pair-game.mjs <REDbridge.exe> <game folder> [folder to keep the project in]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as core from "../dist/index.mjs";

const [exe, game, keep] = process.argv.slice(2);
if (!exe || !game) throw new Error("Give REDbridge.exe and the game folder");
let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const text = (x) => (typeof x === "string" ? x : (x?.$value ?? x?.DepotPath?.$value));
const { BridgeClient } = createRequire(new URL("../../../extensions/redcode/package.json", import.meta.url))("./dist/bridgeClient.js");
const client = new BridgeClient({ exe, gamePath: game });
client.start();
const dir = keep ?? fs.mkdtempSync(path.join(os.tmpdir(), "anim-core-pair-game-"));
try {
  const bridge = core.asBridge(client);
  const cacheDir = path.join(os.tmpdir(), "anim-core-check-pair");
  const project = core.ensureProject(dir, "Pair Game Check");
  const json = async (p) => JSON.parse((await client.request("cr2w.fileToJson", { file: path.join(project.archiveDir, ...p.split("\\")) })).json).Data.RootChunk;
  const stand = async (rig, name, seconds) => {
    const s = await core.standingGlb(bridge, cacheDir, core.Rigs[rig], seconds, name);
    await core.addClip(bridge, project, core.Rigs[rig], name, s.glb, { seconds: s.seconds });
    return core.madeClips(project).find((c) => c.name === name);
  };
  const v = await stand("player_woman", "throw_v", 2);
  const man = await stand("man_base", "throw_man", 2);
  const woman = await stand("woman_base", "hug_woman", 3);

  const pair = core.newPair(project, "throw", v, man, { right: 0.28, forward: 0.93, up: 0, turn: 170 });
  const r = await core.makePairForGame(bridge, project, pair, { cacheDir });
  check(r.notes.length === 0, `nothing to warn about on two still clips (${r.notes.join(" ") || "none"})`);
  const base = "pair_game_check\\pairs";
  check(r.files.length === 7 && r.files.every((f) => fs.existsSync(path.join(dir, f))), `seven files: ${r.files.map((f) => path.basename(f)).join(", ")}`);
  for (const who of ["v", "other"]) {
    const names = (await json(`${base}\\throw\\${who}.anims`)).animations.map((e) => text(e.Data.animation.Data.name));
    check(names.includes("throw") && !names.includes("throw_v") && !names.includes("throw_man"), `${who}.anims plays under the pair's name (${names.join(", ")})`);
    const tree = (await json(`${base}\\throw\\${who}.workspot`)).workspotTree.Data;
    const own = tree.finalAnimsets.filter((s) => [...s.animations.gameplay, ...s.animations.cinematics].some((e) => text(e.animSet) === `${base}\\throw\\${who}.anims`)).map((s) => text(s.rig).split("\\").pop());
    check(own.join() === (who === "v" ? "player_man_skeleton.rig,player_woman_skeleton.rig" : "man_base.rig"), `${who}.workspot has the clip for ${own.join(" and ")}`);
    check(!JSON.stringify(tree).includes("fist_finisher"), `${who}.workspot keeps nothing of the fist finisher's clips`);
    const at = JSON.stringify(tree).match(/"syncOffset":(\{.*?\}\})/g) ?? [];
    check(at.length > 0 && JSON.stringify(tree).includes('"X":0.28') && JSON.stringify(tree).includes('"Y":0.93'), `${who}.workspot has the pair's place`);
  }
  let list = await json(`${base}\\pair_game_check.es`);
  check(list.effects.map((e) => text(e.tag)).join() === "throw", "the list holds the pair");

  // A second pair, the woman leading: the list keeps both, and the place is turned to V's side.
  const v2 = await stand("player_man", "hug_v", 2);
  const second = core.savePair(project, core.swapLead(core.newPair(project, "hug", v2, woman, { right: 0, forward: 0.5, up: 0, turn: 180 })));
  const r2 = await core.makePairForGame(bridge, project, { ...second, file: core.pairsOf(project).find((p) => p.name === "hug").file }, { cacheDir });
  check(/differ by 1\.0 s/.test(r2.notes.join()), `two lengths are told (${r2.notes.join(" ")})`);
  list = await json(`${base}\\pair_game_check.es`);
  check(list.effects.map((e) => text(e.tag)).sort().join() === "hug,throw", "the list holds both pairs");
  const ids = [...JSON.stringify(list).matchAll(/"HandleId":"(\d+)"/g)].map((m) => m[1]);
  check(new Set(ids).size === ids.length, `no two entries share a handle (${ids.length})`);
  const script = fs.readFileSync(path.join(dir, r2.script), "utf8");
  check(/n"hug"\) \{\s+if Equals\(body, n"WomanAverage"/.test(script) && /n"throw"\) \{\s+if Equals\(body, n"ManAverage"/.test(script), "the script knows whose body each pair is for");

  // Hold Together and End as It Began, read back from the set the game gets.
  const shoulder = { name: "left shoulder", bone: "LeftArm", at: [-0.03, 0.06, 0.02], out: core.norm([-0.2, 0.9, 0.3]) };
  const near = core.savePair(project, { ...core.pairsOf(project).find((p) => p.name === "throw"), place: { right: 0, forward: 0.4, up: 0, turn: 180 }, endAsBegan: 0.4, marks: [{ id: "m2", name: "release", at: 1.2 }, { id: "m1", name: "grab", at: 0.5 }], holds: [{ id: "h", by: 1, hand: "RightHand", point: shoulder, from: 0.5, to: 1.2, blend: 0.3, flat: true }] });
  const before = fs.readFileSync(man.glb);
  const r3 = await core.makePairForGame(bridge, project, near, { cacheDir });
  check(r3.notes.length === 0, `a hold in reach has nothing to tell (${r3.notes.join(" ") || "none"})`);
  const told = [...fs.readFileSync(path.join(dir, r3.script), "utf8").matchAll(/this\.Mark\(pair, n"(\w+)", ([\d.]+)/g)].map((m) => `${m[1]} ${m[2]}`);
  check(told.slice(told.length - 3).join() === "grab 0.50,release 1.20,end 2.00" || told.join().includes("grab 0.50,release 1.20,end 2.00"), `the script tells the marks in order, and the end (${told.join(", ")})`);
  check(before.equals(fs.readFileSync(man.glb)), "the made clip itself is not changed");
  const out = path.join(cacheDir, "pair-back");
  fs.rmSync(out, { recursive: true, force: true });
  const read = async (who) => {
    const e = await client.request("project.export", { file: path.join(project.archiveDir, ...base.split("\\"), "throw", `${who}.anims`), archiveDir: project.archiveDir, rawDir: out, options: {} });
    if (!e.ok) throw new Error("no export");
    return core.framesOf(core.clipOf(path.join(out, ...base.split("\\"), "throw", `${who}.anims.glb`), "throw"));
  };
  const game2 = [await read("v"), await read("other")];
  const i = 30;
  const w = game2.map((f) => core.worldAt(f, core.skeletonOf(f.json.nodes), i));
  const M = core.placeMatrix(near.place);
  const skin = core.add(w[0].p.get("LeftArm"), core.qrot(w[0].r.get("LeftArm"), shoulder.at));
  const p = core.add(w[1].p.get("RightHand"), core.qrot(w[1].r.get("RightHand"), core.Palms.RightHand.at));
  const palm = [0, 1, 2].map((k) => M[k] * p[0] + M[k + 4] * p[1] + M[k + 8] * p[2] + M[k + 12]);
  check(core.len(core.sub(palm, skin)) < 0.005, `in the game's own file the palm is on V's shoulder (${(core.len(core.sub(palm, skin)) * 100).toFixed(2)} cm off)`);
  check((await json(`${base}\\throw\\other.anims`)).animations.length === 1, "and the set still holds the one clip");

  // The Action Camera keyed on V's clip: a camera object, and its keys in the script.
  check(!script.includes("CameraTick") && !fs.existsSync(path.join(project.archiveDir, "pair_game_check", "pairs", "camera.ent")), "no Action Camera, none of it in the script");
  await core.editClip(bridge, project, "throw_v", [{ step: "shot", keys: [{ at: 0.4, position: [0.8, 1.55, 2.4], target: [0, 1.2, -0.5], fov: 50.5 }, { at: 1.5, position: [-1, 1.4, 1.5], target: [0, 1.1, -0.5] }], glideIn: 0.2, glideOut: 0.25 }], { cacheDir });
  const r4 = await core.makePairForGame(bridge, project, core.pairsOf(project).find((p) => p.name === "throw"), { cacheDir });
  const filmed = fs.readFileSync(path.join(dir, r4.script), "utf8");
  check(/Equals\(entry, n"throw"\) \{\s+this\.m_glideIn = 0\.20;\s+this\.m_glideOut = 0\.25;\s+this\.CameraKey\(0\.40, new Vector4\(0\.800, -2\.400, 1\.550, 0\.0\), new Vector4\(0\.000, 0\.500, 1\.200, 0\.0\), 50\.5\);\s+this\.CameraKey\(1\.50,/.test(filmed), "its keys in the script, in the game's axes and field of view");
  check(/SetLocalPosition\(this\.m_origin \+ Quaternion\.Transform\(this\.m_facing, from\)\)/.test(filmed) && /Transform\(this\.m_facing, to - from\)/.test(filmed) && /this\.m_origin = player\.GetWorldPosition\(\)/.test(filmed), "the camera is placed in the world, from where V stands and faces (the game takes it so)");
  check(/ToFloat\(GameInstance\.GetSimTime\(this\.GetGameInstance\(\)\) - this\.m_start\)/.test(filmed) && !/ToFloat\(GameInstance\.GetSimTime\(this\.GetGameInstance\(\)\)\)/.test(filmed), "its clock is taken from the start before it is a Float, so a long save moves it smoothly");
  const eye = await json(`${base}\\camera.ent`);
  check(eye.components.map((c) => (c.Data ?? c).$type).join() === "gameCameraComponent" && eye.compiledData.Data.Chunks.length === 2 && r4.files.some((f) => f.endsWith("camera.ent")), "and a camera on an object of the mod's own");
  if (keep) fs.writeFileSync(path.join(dir, "filmed.reds"), filmed);
  // Keyed by REDcode 0.10.19, which kept the camera in the steps only.
  const vRecord = core.madeClips(project).find((c) => c.name === "throw_v").record;
  const { actionCamera: _camera, ...older } = JSON.parse(fs.readFileSync(vRecord, "utf8"));
  fs.writeFileSync(vRecord, JSON.stringify(older));
  // While it runs, the pair is changed in a tab: the change stays, and the pair shows as changed.
  const throwNow = () => core.pairsOf(project).find((p) => p.name === "throw");
  const slow = { request: async (method, params) => {
    if (method === "cr2w.fromJson" && throwNow().place.forward !== 0.85) core.savePair(project, { ...throwNow(), place: { ...throwNow().place, forward: 0.85 } });
    return bridge.request(method, params);
  } };
  const r5 = await core.makePairForGame(slow, project, throwNow(), { cacheDir });
  check(fs.readFileSync(path.join(dir, r5.script), "utf8").includes("this.CameraKey(0.40,"), "a camera keyed by an older REDcode is in the script too");
  check(throwNow().place.forward === 0.85 && throwNow().game.place.forward === 0.4 && core.pairGameChanged(throwNow()), "a change made while it ran is kept, and shows as changed");
  await core.makePairForGame(bridge, project, throwNow(), { cacheDir });
  check(!core.pairGameChanged(throwNow()), "made again it is current");
  check(/writes it again, so to change the key/.test(fs.readFileSync(path.join(dir, r.files.find((f) => f.endsWith("Try.reds"))), "utf8")), "the trial key's script says it is written again");

  // What it refuses, and taking a pair out.
  const two = core.newPair(project, "both_v", v, v2);
  let why = "";
  try { await core.makePairForGame(bridge, project, two, { cacheDir }); } catch (e) { why = e.message; }
  check(/both animations are V's/.test(why), `two Vs are refused (${why})`);
  why = "";
  try { await core.makePairForGame(bridge, project, core.newPair(project, "no_v", man, woman), { cacheDir }); } catch (e) { why = e.message; }
  check(/neither of the two is V/.test(why), `no V is refused (${why})`);
  const trial = path.join(dir, r.files.find((f) => f.endsWith("Try.reds")));
  fs.rmSync(trial);
  core.removePair(core.pairsOf(project).find((p) => p.name === "hug"));
  await core.removePairForGame(bridge, project, "hug");
  list = await json(`${base}\\pair_game_check.es`);
  check(list.effects.length === 1 && !fs.existsSync(path.join(project.archiveDir, "pair_game_check", "pairs", "hug")), "a pair taken out leaves the list and its folder");
  check(!fs.existsSync(trial), "a trial key the modder deleted stays gone");
} finally {
  client.stop();
  if (!keep) fs.rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
