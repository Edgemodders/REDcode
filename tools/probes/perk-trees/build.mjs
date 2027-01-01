// PT0, PT2, PT4 and PT5 (docs/design/perk-trees.md): puts the test mods together and compiles their scripts, in a new folder.
//   node tools/probes/perk-trees/build.mjs <new folder outside the repo>
// Writes four mods, each a folder and a zip to add in EDGEdeck:
//   EDGE Perk Test                a small perk screen, and a report on V's perks
//   EDGE Perk Test Move           moves a perk and changes what three perks need, by TweakXL alone
//   EDGE Perk Test New 900, 901   a brand new perk, under two numbers: only one at a time in the game
// and, when REDBRIDGE_EXE names REDbridge, four made by the Perk Trees editor's own code (build REDcode first):
//   EDGE Perk Edit Test           the game's Body tree changed in every way the editor has
//   EDGE Perk Fresh Test          five new perks in the game's trees
//   EDGE Perk Fresh Test 2        the same mod, later: one of them taken out, one with fewer levels (never both in the game)
//   EDGE Perk Screen Test         three perk screens of our own, and a small script that uses them
// The scripts are compiled with the game's own compiler in a box of its own, beside Codeware's and TweakXL's, as each
// set of mods would be in the game. The game's folder is only read (REDCODE_GAME_PATH).
import { spawn, spawnSync } from "node:child_process";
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

const dist = (f) => createRequire(import.meta.url)(path.join(here, "../../../extensions/redcode/dist", f));
/** A mod of what the editor's Apply writes into a project, and what else is beside it. */
async function applied(name, data, changes, screens, beside, mod = name, born = undefined) {
  const project = path.join(out, "work", name), m = { name, dir: path.join(out, name) };
  fs.mkdirSync(project, { recursive: true });
  await dist("perkProject.js").applyPerks(data, project, mod, { version: 1, changes, made: [], ...(born ? { born } : {}) }, screens);
  // Kept beside it as a project has them, to look at in the editor.
  for (const { id, design } of screens) dist("perkProject.js").addScreen(project, id, design);
  fs.cpSync(path.join(project, "source", "resources"), m.dir, { recursive: true });
  if (beside) fs.cpSync(path.join(here, beside), m.dir, { recursive: true });
  zip(m);
  return m;
}
/** PT2: the Body tree changed, for V at Body 4 and up. */
function edited(name, data) {
  const edit = dist("perkEdit.js"), tree = data.trees.find((t) => t.id === "BodyAttributeData"), perk = (n) => tree.perks.find((p) => p.name === n) ?? fail(n), id = (n) => perk(n).id;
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
  return applied(name, data, edit.tidyChanges(data, edit.cleanChanges(changes)), []);
}
/** PT5: new perks for V at Body 4 and Cool 4, one of the Relic's among them; `later`: the mod's next version. */
function fresh(name, data, later) {
  const edit = dist("perkEdit.js"), body = data.trees.find((t) => t.id === "BodyAttributeData"), cool = data.trees.find((t) => t.id === "CoolAttributeData"), relic = data.trees.find((t) => t.relic);
  const perk = (t, n) => t.perks.find((p) => p.name === n), health = (value) => ({ stats: [{ stat: "BaseStats.Health", kind: "Additive", value }] }), first = data.tiers[0];
  let changes = {}, born = {};
  const add = (t, where, what) => {
    const slot = edit.emptyPlaces(data, t, changes).find(where), made = slot && edit.addPerk(data, t, changes, {}, slot);
    if (!made) throw new Error(`No empty place for ${what.name}`);
    changes = made.changes;
    Object.assign(changes[made.id], what);
    return made.id;
  };
  const low = (s) => data.places[s].category === "Simple" && data.places[s].tier === first.id;
  // One that hangs on a perk of the game, one behind it, and one that needs nothing and asks the mod's code.
  const one = add(body, (s) => s === "Right_Perk_1_2", { name: "EDGE First", requires: [perk(body, "Fury Road").id], levels: [health(100)] });
  add(body, low, { name: "EDGE Second", requires: [one], levels: [health(50), health(50)] });
  add(body, low, { name: "EDGE Code", levels: [{ text: "Nothing by itself." }] });
  add(cool, low, { name: "EDGE Cool", levels: [health(10)] });
  // The Relic's places are all taken, so one of the game's goes.
  const end = relic.perks.find((p) => !relic.perks.some((x) => x.requires.includes(p.id)) && p.category === "Simple");
  changes = edit.takeOutPerk(changes, end.id);
  add(relic, (s) => s === end.slot, { name: "EDGE Relic", requires: end.requires, levels: [health(5)] });
  changes = edit.tidyChanges(data, edit.cleanChanges(changes));
  if (later) {
    born = Object.fromEntries(Object.entries(changes).filter(([, c]) => c.fresh).map(([id, c]) => [id, { tree: c.fresh, name: c.name }]));
    changes = edit.takeOutPerk(changes, one);
    changes["New.perk_2"] = { ...changes["New.perk_2"], levels: [health(50)] };
  }
  return applied(name, data, changes, [], undefined, "EDGE Perk Fresh Test", born);
}
/** PT4: a screen with every kind of circuit and point, one of the game's trees to compare with it, and one that only a key opens. */
function screens(name, data) {
  const ps = dist("perkScreens.js"), { art } = data, tree = (id) => data.trees.find((t) => t.id === id), level = (t, perk) => t.perks.find((p) => p.name === perk).levelIds[0];
  const body = tree("BodyAttributeData"), icon = (n) => body.perks[n].icon, health = (kind, value) => ({ stats: [{ stat: "BaseStats.Health", kind, value }] });
  const line = art.circuits.find((c) => c.across && !c.print);
  const own = ps.cleanScreen({
    title: "EDGE Screen",
    points: { from: "own", start: 3, each: 1 },
    colors: { bought: "#7dff5a" },
    background: "#060a12",
    perks: [
      { id: "steel_skin", x: 900, y: 1080, cell: "medium", name: "Steel Skin", icon: icon(0), levels: [health("Additive", 50), health("Additive", 50), { of: level(body, "Adrenaline Rush") }] },
      { id: "pay_day", x: 1500, y: 640, cell: "small", name: "Pay Day", icon: icon(2), levels: [{ text: "The mod's own code pays 100 eddies." }], needs: [{ id: "steel_skin" }] },
      { id: "side_step", x: 1500, y: 1520, cell: "small", name: "Side Step", icon: icon(3), levels: [health("Additive", 20)], needs: [{ id: "steel_skin" }] },
      { id: "giant", x: 2400, y: 1080, cell: "large", name: "Giant", icon: icon(4), cost: 2, levels: [health("AdditiveMultiplier", 0.1)], needs: [{ id: "pay_day" }, { id: "side_step" }] },
      { id: "core", x: 2400, y: 1700, cell: "relicSmall", name: "Core", icon: icon(5), levels: [health("Additive", 5)], needs: [{ id: "giant" }] },
    ],
    loose: [
      { id: "long", x: 1900, y: 320, part: line.part, w: line.w + 400, lit: "Bought" },
      { id: "turned", x: 3300, y: 900, part: line.part, turn: 1, flip: true, lit: "Available" },
    ],
    texts: [{ id: "note", x: 3300, y: 500, text: "Made in REDcode", size: 60, color: "#ffffff" }],
  });
  const same = { ...ps.screenFrom(data, tree("ReflexesAttributeData"), "EDGE Reflexes"), points: { from: "perk", start: 0, each: 0 } };
  const hidden = ps.cleanScreen({ title: "EDGE Hidden", button: false, points: { from: "relic" }, perks: [{ id: "one", x: 1920, y: 1080, cell: "relicLarge", name: "Only One", icon: icon(6), levels: [health("Additive", 1)] }] });
  const wires = new ps.Wiring(art.circuits).all(own).map((w) => w.laid);
  if (wires.some((w) => !w) || !wires.some((w) => w.turn || w.flip) || !wires.some((w) => w.grid)) throw new Error("EDGE Screen has no longer every kind of circuit: move its perks");
  return applied(name, data, {}, [{ id: "edge_screen", design: own }, { id: "edge_reflexes", design: same }, { id: "edge_hidden", design: hidden }], "own");
}
async function byTheEditor() {
  const { BridgeClient } = dist("bridgeClient.js"), bridge = new BridgeClient({ exe: process.env.REDBRIDGE_EXE, gamePath: game });
  bridge.start();
  try {
    const data = await dist("perkTrees.js").perkData((m, p) => bridge.request(m, p), path.join(out, "work", "cache"), "en-us", () => undefined);
    return [await edited("EDGE Perk Edit Test", data), await screens("EDGE Perk Screen Test", data), await fresh("EDGE Perk Fresh Test", data), await fresh("EDGE Perk Fresh Test 2", data, true)];
  } finally {
    await bridge.stopAndWait();
  }
}
const [editTest, screenTest, freshTest, freshLater] = process.env.REDBRIDGE_EXE ? await byTheEditor() : [];

// The compiler takes everything under one scripts folder, as in the game.
async function compile(label, sets) {
  const box = path.join(out, "check", label);
  for (const d of ["engine/tools", "r6/cache", "r6/logs", "r6/scripts"]) fs.mkdirSync(path.join(box, d), { recursive: true });
  for (const f of ["scc.exe", "scc_lib.dll"]) fs.copyFileSync(path.join(game, "engine", "tools", f), path.join(box, "engine", "tools", f));
  const cache = path.join(game, "r6", "cache"), kept = path.join(cache, "final.redscripts.bk");
  fs.copyFileSync(fs.existsSync(kept) ? kept : path.join(cache, "final.redscripts"), path.join(box, "r6", "cache", "final.redscripts"));
  for (const p of ["Codeware", "TweakXL"]) fs.cpSync(path.join(game, "red4ext", "plugins", p, "Scripts"), path.join(box, "r6", "scripts", p), { recursive: true });
  for (const m of sets) fs.cpSync(path.join(m.dir, "r6", "scripts"), path.join(box, "r6", "scripts"), { recursive: true });
  const file = path.join(box, "r6", "logs", "redscript_rCURRENT.log"), read = () => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "");
  const scc = spawn(path.join(box, "engine", "tools", "scc.exe"), ["-compile", path.join(box, "r6", "scripts")], { stdio: "ignore", windowsHide: true });
  // After an error it waits on a message box nobody sees: end it once its log has the answer and is still.
  let was = "";
  const timer = setInterval(() => {
    const now = read();
    if (/\[ERROR/.test(now) && now === was) scc.kill();
    was = now;
  }, 1000);
  await new Promise((done) => scc.on("exit", done));
  clearInterval(timer);
  const log = read();
  const bad = log.split(/\r?\n(?=\[)/).filter((l) => /\[(ERROR|WARN)/.test(l));
  console.log(`${label}: ${/Compilation complete/.test(log) && !/\[ERROR/.test(log) ? "compiles" : "DOES NOT COMPILE"}`);
  for (const l of bad) console.log(`  ${l.trim()}`);
  return !/\[ERROR/.test(log) && /Compilation complete/.test(log);
}
const ok = await Promise.all([compile("screen", [mods[0]]), compile("screen and new 900", [mods[0], mods[2]]), compile("screen and new 901", [mods[0], mods[3]]), ...(editTest ? [compile("trees by the editor", [editTest]), compile("trees and screens by the editor", [editTest, screenTest]), compile("new perks, a screen and another mod's new perk", [freshTest, screenTest, mods[0], mods[2]]), compile("new perks, later", [freshLater])] : [])]);
process.exit(ok.every(Boolean) ? 0 : 1);
