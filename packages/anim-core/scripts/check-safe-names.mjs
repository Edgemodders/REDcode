// A tampered record cannot make anim-core delete or write outside a project (a modder's report, 2026-12-21): copyClip
// once emptied the folder a record's own "name" pointed at, with ..\ parts reaching outside the project. No game needed.
//   node scripts/check-safe-names.mjs
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as core from "../dist/index.mjs";

let failed = 0;
const check = (what, ok) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const throws = (fn) => {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
};

const root = fs.mkdtempSync(path.join(os.tmpdir(), "anim-safe-"));
const project = (name) => {
  const dir = path.join(root, name);
  fs.mkdirSync(path.join(dir, "source", "raw"), { recursive: true });
  fs.mkdirSync(path.join(dir, "source", "archive"), { recursive: true });
  return core.projectAt ? core.projectAt(dir) : { dir, name, archiveDir: path.join(dir, "source", "archive"), rawDir: path.join(dir, "source", "raw") };
};

// A folder outside both projects that a tampered name aims at; it must survive.
const victim = path.join(root, "victim");
fs.mkdirSync(victim, { recursive: true });
fs.writeFileSync(path.join(victim, "keep.txt"), "mine");

const from = project("Library Item");
const to = project("My Mod");

/** A made clip's files in a project, under the file name given, with the record's own name field set to `inner`. */
function plant(p, fileName, inner, id) {
  const dir = path.join(p.rawDir, core.slug(p.name, "mod"), "anims", fileName);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${fileName}.edgefab.json`), JSON.stringify({ kind: "anim", version: 1, id, name: inner, anim: { rig: "man_base", seconds: 1, fps: 30, rootMotion: false, loop: false, name: inner } }));
  fs.writeFileSync(path.join(dir, `${fileName}.glb`), "glb");
  const arch = path.join(p.archiveDir, core.slug(p.name, "mod"), "anims", fileName);
  fs.mkdirSync(arch, { recursive: true });
  fs.writeFileSync(path.join(arch, `${fileName}.anims`), "anims");
}

check("isSafeName takes a made name", core.isSafeName("wave_hello_2") && core.isSafeName("Sample-Wave"));
for (const bad of ["..", "a\\b", "a/b", "..\\..\\victim", "c:", "", "a.b", 7, undefined]) check(`isSafeName refuses ${JSON.stringify(bad)}`, !core.isSafeName(bad));
check("isInside: below is inside, the folder itself and outside are not", core.isInside(root, path.join(root, "a", "b")) && !core.isInside(root, root) && !core.isInside(path.join(root, "a"), path.join(root, "a", "..", "b")));

// 1. The report's case: a record whose own name climbs out of the project.
// The name climbs a little only, and where the unfixed code would have emptied is worked out first (the name sits twice
// in the path, <name>\<name>.anims): if that is not inside this check's own temp folder, stop before calling anything.
// Never let a regression here aim a recursive delete at a real folder (2026-12-21, an earlier probe aimed one at the user folder).
const climb = "..\\..\\..\\victim";
const oldTarget = path.dirname(path.join(to.rawDir, ...["my_mod", "anims", climb, `${climb}.anims`].join("\\").split("\\")));
if (!core.isInside(root, oldTarget) && path.resolve(oldTarget) !== path.resolve(root)) {
  console.log(`FAIL the probe name would aim outside the check's temp folder (${oldTarget}): not run`);
  process.exit(1);
}
plant(from, "wave", climb, "id-climb");
const found = core.madeClips(from).find((c) => c.id === "id-climb");
check("madeClips takes the name from the file, not the record", found?.name === "wave");
const copied = core.copyClip(from, found, to);
check("copyClip puts the clip in the project's own folder", copied?.name === "wave" && fs.existsSync(path.join(to.rawDir, "my_mod", "anims", "wave", "wave.edgefab.json")));
check("the folder the record aimed at is untouched", fs.existsSync(path.join(victim, "keep.txt")));

// 2. A record file named "...edgefab.json" (the name "..") is not a clip at all.
const dotDir = path.join(from.rawDir, "library_item", "anims", "dots");
fs.mkdirSync(dotDir, { recursive: true });
fs.writeFileSync(path.join(dotDir, "...edgefab.json"), JSON.stringify({ kind: "anim", version: 1, id: "id-dots", name: "..", anim: { rig: "man_base", seconds: 1, fps: 30 } }));
check('a record file named "...edgefab.json" is skipped', !core.madeClips(from).some((c) => c.id === "id-dots"));

// 3. copyClip refuses a clip handed to it with an unsafe name, and anything that would land outside.
check("copyClip refuses a clip whose name is a path", throws(() => core.copyClip(from, { ...found, name: climb }, to, { replace: true })) && fs.existsSync(path.join(victim, "keep.txt")));

// 4. Pairs: a pair file's own name field cannot place a file outside the project.
const pairs = path.join(from.rawDir, "library_item", "pairs");
fs.mkdirSync(pairs, { recursive: true });
plant(from, "wave_partner", "wave_partner", "id-partner");
const person = (c) => ({ clip: c, clipId: c === "wave" ? "id-climb" : "id-partner", rig: "man_base" });
fs.writeFileSync(path.join(pairs, "shake.pair.json"), JSON.stringify({ kind: "pair", version: 1, id: "pair-1", name: "..\\..\\..\\..\\victim\\owned", people: [person("wave"), person("wave_partner")], place: core.PairPlaceStart }));
const pair = core.pairsOf(from).find((p) => p.id === "pair-1");
check("pairsOf takes the pair's name from its file", pair?.name === "shake");
if (pair) {
  core.copyPair(from, pair, to);
  check("copyPair writes the pair inside the project", fs.existsSync(path.join(to.rawDir, "my_mod", "pairs", "shake.pair.json")));
}
check("nothing was written beside the victim", fs.readdirSync(victim).join() === "keep.txt" && !fs.existsSync(path.join(root, "owned.pair.json")));
check("savePair refuses a new pair whose name is a path", throws(() => core.savePair(to, { kind: "pair", version: 1, id: "pair-2", name: "..\\x", people: pair.people, place: core.PairPlaceStart })));

fs.rmSync(root, { recursive: true, force: true });
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
