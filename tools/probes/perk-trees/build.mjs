// PT0 (docs/design/perk-trees.md): puts the test mods together and compiles their scripts, in a new folder.
//   node tools/probes/perk-trees/build.mjs <new folder outside the repo>
// Writes four mods, each a folder and a zip to add in EDGEdeck:
//   EDGE Perk Test                a small perk screen, and a report on V's perks
//   EDGE Perk Test Move           moves a perk and changes what three perks need, by TweakXL alone
//   EDGE Perk Test New 900, 901   a brand new perk, under two numbers: only one at a time in the game
// The scripts are compiled with the game's own compiler in a box of its own, beside Codeware's and TweakXL's, as each
// set of mods would be in the game. The game's folder is only read (REDCODE_GAME_PATH).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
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
  const zip = spawnSync(tar, ["-a", "-c", "-f", path.join(out, `${m.name}.zip`), "r6"], { cwd: m.dir, encoding: "utf8" });
  if (zip.status) throw new Error(zip.stderr);
}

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
const ok = [compile("screen", [mods[0]]), compile("screen and new 900", [mods[0], mods[2]]), compile("screen and new 901", [mods[0], mods[3]])];
process.exit(ok.every(Boolean) ? 0 : 1);
