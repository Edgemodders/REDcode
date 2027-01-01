// PT0 and PT2 (docs/design/perk-trees.md): puts the test mods together and compiles their scripts, in a new folder.
//   node tools/probes/perk-trees/build.mjs <new folder outside the repo>
// Writes four mods, each a folder and a zip to add in EDGEdeck:
//   EDGE Perk Test                a small perk screen, and a report on V's perks
//   EDGE Perk Test Move           moves a perk and changes what three perks need, by TweakXL alone
//   EDGE Perk Test New 900, 901   a brand new perk, under two numbers: only one at a time in the game
// and, when REDBRIDGE_EXE names REDbridge, one made by the Perk Trees editor's own code (build REDcode first):
//   EDGE Perk Edit Test           the game's Body tree changed in every way the editor has
// The scripts are compiled with the game's own compiler in a box of its own, beside Codeware's and TweakXL's, as each
// set of mods would be in the game. The game's folder is only read (REDCODE_GAME_PATH).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const game = process.env.REDCODE_GAME_PATH;
const out = path.resolve(process.argv[2] ?? "");
if (!process.argv[2] || fs.existsSync(out)) throw new Error("Give a new folder for the output");
if (!game || !fs.existsSync(path.join(game, "engine", "tools", "scc.exe"))) throw new Error("Set REDCODE_GAME_PATH to the game's folder");
fs.mkdirSync(out, { recursive: true });

// Windows' own tar writes zip files; Git's does not.
const tar = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
const mods = [
  { name: "EDGE Perk Test", from: "screen" },
  { name: "EDGE Perk Test Move", from: "move" },
  { name: "EDGE Perk Test New 900", from: "new" },
  { name: "EDGE Perk Test New 901", from: "new", number: 901 },
];
for (const m of mods) {
  m.dir = path.join(out, m.name);
  fs.cpSync(path.join(here, m.from), m.dir, { recursive: true });
  if (m.number) {
    const f = path.join(m.dir, "r6", "scripts", "EdgePerkTestNew", "EdgePerkTestNew.reds");
    const text = fs.readFileSync(f, "utf8");
    if (text.split("return 900;").length !== 2) throw new Error("The number is not where build.mjs looks for it");
    fs.writeFileSync(f, text.replace("return 900;", `return ${m.number};`));
  }
  zip(m);
}
function zip(m) {
  const done = spawnSync(tar, ["-a", "-c", "-f", path.join(out, `${m.name}.zip`), "r6"], { cwd: m.dir, encoding: "utf8" });
  if (done.status) throw new Error(done.stderr);
}

/** PT2: what the editor's Apply writes into a project, for V at Body 4 and up. */
async function edited(name) {
  const dist = (f) => createRequire(import.meta.url)(path.join(here, "../../../extensions/redcode/dist", f));
  const { perkData } = dist("perkTrees.js"), edit = dist("perkEdit.js"), { applyPerks } = dist("perkProject.js"), { BridgeClient } = dist("bridgeClient.js");
  const bridge = new BridgeClient({ exe: process.env.REDBRIDGE_EXE, gamePath: game });
  bridge.start();
  try {
    const data = await perkData((m, p) => bridge.request(m, p), path.join(out, "work", "cache"), "en-us", () => undefined);
    const tree = data.trees.find((t) => t.id === "BodyAttributeData"), perk = (n) => tree.perks.find((p) => p.name === n) ?? fail(n), id = (n) => perk(n).id;
    const fail = (n) => {
      throw new Error(`The game has no perk ${n} in Body`);
    };
    // A small one and a large one change places.
    let changes = edit.movePerk(data, tree, {}, id("Speed Junkie"), perk("Fury Road").slot);
    // One of the row above comes down to this one and needs nothing any more.
    changes = edit.movePerk(data, tree, changes, id("Fly Swatter"), "Left_Milestone_1");
    changes[id("Fly Swatter")].requires = [];
    changes = edit.takeOutPerk(changes, id("Comeback Kid"));
    changes[id("Army of One")] = {
      name: "EDGE Renamed",
      icon: perk("Quake").icon,
      levels: [{ of: perk("Adrenaline Rush").levelIds[0] }, { stats: [{ stat: "BaseStats.Health", kind: "Additive", value: 100 }] }, { text: "The third level, in words of our own. Health +10%.", stats: [{ stat: "BaseStats.Health", kind: "AdditiveMultiplier", value: 0.1 }] }],
    };
    changes[id("Dorph-head")] = { requires: [...perk("Dorph-head").requires, id("Army of One")] };
    const project = path.join(out, "work", "project");
    fs.mkdirSync(project, { recursive: true });
    await applyPerks(data, project, name, { version: 1, changes: edit.tidyChanges(data, edit.cleanChanges(changes)), made: [] });
    const m = { name, dir: path.join(out, name) };
    fs.cpSync(path.join(project, "source", "resources"), m.dir, { recursive: true });
    zip(m);
    return m;
  } finally {
    await bridge.stopAndWait();
  }
}
const byEditor = process.env.REDBRIDGE_EXE ? await edited("EDGE Perk Edit Test") : undefined;

// The compiler takes everything under one scripts folder, as in the game.
function compile(label, sets) {
  const box = path.join(out, "check", label);
  for (const d of ["engine/tools", "r6/cache", "r6/logs", "r6/scripts"]) fs.mkdirSync(path.join(box, d), { recursive: true });
  for (const f of ["scc.exe", "scc_lib.dll"]) fs.copyFileSync(path.join(game, "engine", "tools", f), path.join(box, "engine", "tools", f));
  const cache = path.join(game, "r6", "cache"), kept = path.join(cache, "final.redscripts.bk");
  fs.copyFileSync(fs.existsSync(kept) ? kept : path.join(cache, "final.redscripts"), path.join(box, "r6", "cache", "final.redscripts"));
  for (const p of ["Codeware", "TweakXL"]) fs.cpSync(path.join(game, "red4ext", "plugins", p, "Scripts"), path.join(box, "r6", "scripts", p), { recursive: true });
  for (const m of sets) fs.cpSync(path.join(m.dir, "r6", "scripts"), path.join(box, "r6", "scripts"), { recursive: true });
  spawnSync(path.join(box, "engine", "tools", "scc.exe"), ["-compile", path.join(box, "r6", "scripts")], { encoding: "utf8" });
  const log = fs.readFileSync(path.join(box, "r6", "logs", "redscript_rCURRENT.log"), "utf8");
  const bad = log.split(/\r?\n(?=\[)/).filter((l) => /\[(ERROR|WARN)/.test(l));
  console.log(`${label}: ${/Compilation complete/.test(log) && !/\[ERROR/.test(log) ? "compiles" : "DOES NOT COMPILE"}`);
  for (const l of bad) console.log(`  ${l.trim()}`);
  return !/\[ERROR/.test(log) && /Compilation complete/.test(log);
}
const ok = [compile("screen", [mods[0]]), compile("screen and new 900", [mods[0], mods[2]]), compile("screen and new 901", [mods[0], mods[3]]), ...(byEditor ? [compile("made by the editor", [byEditor])] : [])];
process.exit(ok.every(Boolean) ? 0 : 1);
