// What EDGEanim does with animations, over REDbridge and the game, in throwaway folders: a new one from scratch, from a
// GLB and from a game clip, on the Desk; then into a project, the other person of a pair with it; to the Library and back.
//   node esbuild.mjs && node scripts/desk-check.mjs [<REDbridge.exe> <game folder>]
// The exe and game default to REDBRIDGE_EXE and REDCODE_GAME_PATH. No key and no paid call. Needs REDcode built.
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createRequire } from "node:module";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "edgeanim-desk-"));
process.env.EDGEANIM_HOME = path.join(tmp, "home");
const require = createRequire(import.meta.url);
const work = require("../dist/work.js");
const { clipRows, Rigs } = require("../dist/clips.js");
const { gameAnims, treeOf } = require("../dist/games.js");
const { BridgeClient } = require("../../redcode/dist/bridgeClient.js");
const exe = process.argv[2] || process.env.REDBRIDGE_EXE;
const gamePath = process.argv[3] || process.env.REDCODE_GAME_PATH;
if (!exe || !gamePath) throw new Error("Give REDbridge.exe and the game folder");

let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const rows = () => clipRows(work.desk().dir);
const row = (name) => rows().find((r) => r.name === name);
const bridge = new BridgeClient({ exe, gamePath });
bridge.start();
try {
  let t = Date.now();
  const all = await gameAnims(bridge);
  const tree = treeOf(all);
  check(all.length > 3000 && tree.count === all.length, `the game's ${all.length} animation files, in ${tree.folders.length} top folders (${Date.now() - t} ms)`);

  for (const rig of ["man_base", "player_woman"]) {
    t = Date.now();
    const m = await work.fromScratch(bridge, { rig, seconds: 3 });
    const r = row(m.name);
    check(fs.existsSync(m.file) && r?.who === Rigs[rig].label && Math.abs(r.seconds - 3) < 0.05 && r.from === "from scratch", `from scratch for ${Rigs[rig].label}: ${m.name}, ${r?.seconds} s (${Date.now() - t} ms)`);
  }
  check(rows().map((r) => r.name).sort().join() === "new_animation,new_animation_2", "the second takes a name of its own");

  const set = await work.gameClips(bridge, Rigs.man_base.referenceSet);
  check(set.rig?.id === "man_base" && set.clips.length > 0, `a game set says its body and its ${set.clips.length} clips`);
  const g = await work.fromGame(bridge, { rig: set.rig, set: Rigs.man_base.referenceSet, clip: Rigs.man_base.referenceClip });
  check(fs.existsSync(g.file) && row(g.name)?.from === "from the game", `a copy of ${Rigs.man_base.referenceClip}: ${g.name}`);

  // The figure's own export is a GLB on the game's skeleton.
  const raw = work.partsOf(work.desk(), row("new_animation").id)[0];
  const glb = path.join(tmp, "My Move.glb");
  fs.copyFileSync(path.join(raw, "new_animation.glb"), glb);
  const i = await work.fromGlb(bridge, { rig: "man_base", file: glb });
  check(i.name === "my_move" && row("my_move")?.from === "from a GLB", `a GLB: ${i.name}${i.notes.length ? ` (${i.notes.join(" ")})` : ""}`);

  // Two of them as a pair, into a project.
  const id = (n) => row(n).id;
  const pairs = path.join(work.desk().dir, path.relative(work.desk().dir, path.resolve(raw, "..", "..")), "pairs");
  fs.mkdirSync(pairs, { recursive: true });
  const person = (n) => ({ clip: n, clipId: id(n), set: path.relative(work.desk().archiveDir, row(n).file).split(path.sep).join("\\"), rig: n === "new_animation_2" ? Rigs.player_woman.rig : Rigs.man_base.rig });
  fs.writeFileSync(path.join(pairs, "throw.pair.json"), JSON.stringify({ kind: "pair", version: 1, id: "p1", name: "throw", people: [person("new_animation_2"), person("my_move")], place: { right: 0, forward: 1, up: 0, turn: 180 } }, null, 2));
  check(row("my_move").pairedWith === "new_animation_2", "a pair on the Desk");
  const project = path.join(tmp, "My Mod");
  fs.mkdirSync(path.join(project, "source", "archive"), { recursive: true });
  fs.writeFileSync(path.join(project, "My Mod.cpmodproj"), "");
  check(work.clashes(work.desk(), id("my_move"), project).length === 0, "nothing to write over yet");
  const c = work.carry(work.desk(), id("my_move"), project, false);
  const there = clipRows(project);
  check(c.names.length === 2 && fs.existsSync(c.file) && there.length === 2 && there.every((r) => fs.existsSync(r.file)) && there.find((r) => r.name === "my_move").pairedWith === "new_animation_2", `into the project: ${c.names.join(" and ")}, still a pair`);
  check(work.clashes(work.desk(), id("my_move"), project).every((x) => x.same) && work.clashes(work.desk(), id("my_move"), project).length === 2, "a second time it says both are there");
  let refused = "";
  try {
    work.carry(work.desk(), id("my_move"), project, false);
  } catch (e) {
    refused = e.message;
  }
  check(!!refused, `and does not write over without being asked (${refused})`);
  work.carry(work.desk(), id("my_move"), project, true);
  check(clipRows(project).length === 2 && rows().length === 4, "replaced, one of each; the Desk keeps its own");
  const { doc } = await bridge.request("cr2w.open", { file: c.file });
  const node = await bridge.request("cr2w.getNode", { doc, path: "animations.0.Data.animation.Data.name" });
  await bridge.request("cr2w.close", { doc });
  check(JSON.stringify(node).includes("my_move"), "the project's file opens, with its clip in it");

  // To the Library and back: the item is the clip's two folders under a folder of their own.
  const lib = work.forLibrary(work.desk(), id("my_move"));
  const item = path.join(tmp, "Library", "my_move.anim.asset");
  fs.cpSync(lib.archiveDir, path.join(item, "source", "archive", ...lib.rel.split("/")), { recursive: true });
  fs.cpSync(lib.rawDir, path.join(item, "source", "raw", ...lib.rel.split("/")), { recursive: true });
  check(work.inLibrary(item)?.name === "my_move", "a Library item's animation is found");
  const bare = path.join(tmp, "Library", "Sample.anim.asset");
  fs.mkdirSync(bare, { recursive: true });
  fs.writeFileSync(path.join(bare, "asset.json"), JSON.stringify({ format: 1, kind: "anim", name: "Sample" }));
  check(work.inLibrary(bare) === undefined, "an item with no files in it has no animation");
  check(work.libraryToDesk(item).already, "one already on the Desk stays as it is");
  const was = id("my_move");
  for (const f of work.partsOf(work.desk(), was)) fs.rmSync(f, { recursive: true });
  check(!row("my_move") && row("new_animation_2") && !row("new_animation_2").pairedWith, "taken off the Desk, its pair with it, the other stays");
  const d = work.libraryToDesk(item);
  check(!d.already && fs.existsSync(d.file) && row("my_move")?.id === was, "and back on the Desk from the Library");
} finally {
  await bridge.stopAndWait?.();
  bridge.stop?.();
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
