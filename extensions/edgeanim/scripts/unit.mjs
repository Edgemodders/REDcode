// What the views read, in a throwaway project: no VS Code, no REDbridge, no game.
//   node esbuild.mjs && node scripts/unit.mjs
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createRequire } from "node:module";
const { clipRows, clipOfFile, Models, cost, Rigs } = createRequire(import.meta.url)("../dist/clips.js");
const { filtered, treeOf } = createRequire(import.meta.url)("../dist/games.js");
let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "edgeanim-"));
try {
  fs.writeFileSync(path.join(dir, "Desk Check.cpmodproj"), "");
  const raw = path.join(dir, "source", "raw", "desk_check");
  const clip = (name, more = {}, anim = {}) => {
    const at = path.join(raw, "anims", name);
    fs.mkdirSync(at, { recursive: true });
    fs.writeFileSync(path.join(at, `${name}.glb`), "");
    fs.writeFileSync(path.join(at, `${name}.edgefab.json`), JSON.stringify({ kind: "anim", id: `id-${name}`, name, anim: { rig: Rigs.player_woman.rig, seconds: 5, fps: 30, rootMotion: false, loop: false, name, ...anim }, made: "2026-12-01T00:00:00Z", ...more }));
  };
  clip("wave", { source: { source: "uthana", prompt: "waves hello" }, edited: "2026-12-05T00:00:00Z", draft: [{ step: "trim", to: 3 }] });
  clip("wave_out", { exitOf: { clip: "wave", id: "id-wave" } });
  clip("throw_man", { source: { source: "glb", file: "x.glb" }, draft: [{ step: "anim", track: 0, start: 0, length: 5, clip: "base" }] }, { rig: Rigs.man_base.rig });
  fs.mkdirSync(path.join(raw, "pairs"), { recursive: true });
  const person = (n) => ({ clip: n, clipId: `id-${n}`, set: "", rig: "" });
  fs.writeFileSync(path.join(raw, "pairs", "throw.pair.json"), JSON.stringify({ kind: "pair", version: 1, id: "p", name: "throw", people: [person("wave"), person("throw_man")], place: { right: 0, forward: 1, up: 0, turn: 180 } }));
  const rows = clipRows(dir);
  const by = (n) => rows.find((r) => r.name === n);
  check(rows.length === 3 && rows[0].name === "wave", `the last changed comes first (${rows.map((r) => r.name).join(", ")})`);
  check(by("wave").who === "V (woman)" && by("throw_man").who === "Man (average)", "each says who it is for");
  check(by("wave").from === "from words" && by("wave").prompt === "waves hello" && by("throw_man").from === "from a GLB", "and how it began");
  check(by("wave").unapplied && !by("throw_man").unapplied, "a waiting change shows; a draft that changes nothing does not");
  check(by("wave").exits.join() === "wave_out" && by("wave_out").exitOf === "wave", "an exit clip knows its clip, and the clip its exit");
  check(by("wave").pairedWith === "throw_man" && by("throw_man").pairedWith === "wave", "the two of a pair know each other");
  check(clipOfFile(rows, path.join(dir, "source", "archive", "DESK_CHECK", "anims", "wave", "wave.anims"))?.name === "wave", "an open file finds its clip, whatever its case");
  check(cost("text-to-motion-3.0", 5) === 0.5 && Object.keys(Models).length === 3, "the price is the service's");
  const p = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const shown = JSON.stringify({ d: p.description, n: p.displayName, k: p.keywords, c: p.contributes.commands });
  check(!/uthana|elevenlabs|openai|gemini|tripo|claude/i.test(shown), "the store text and the commands name no service");
  const source = fs.readFileSync(new URL("../src/extension.ts", import.meta.url), "utf8");
  const own = new Set(p.contributes.commands.map((c) => c.command));
  check([...own].every((c) => source.includes(`"${c}"`)), "every command is there");
  check(p.contributes.views.edgeanim.every((v) => source.includes(`"${v.id}"`)) && p.contributes.views.edgeanim.map((v) => v.name).join() === "Create,Desk,Project,Library,Animations", "and every view, in the EDGE order");
  const used = Object.values(p.contributes.menus).flat().map((m) => m.command);
  const linked = p.contributes.viewsWelcome.flatMap((w) => [...w.contents.matchAll(/command:([\w.]+)/g)].map((m) => m[1]));
  check([...used, ...linked].filter((c) => c.startsWith("edgeanim.")).every((c) => own.has(c)), "every button has its command");

  const paths = ["base\\animations\\ui\\male\\a.anims", "base\\animations\\ui\\male\\b.anims", "base\\animations\\npc\\melee\\fists.anims", "ep1\\x\\y\\z.anims"];
  const tree = treeOf(paths);
  check(tree.count === 4 && tree.folders.map((f) => f.label).join() === "base\\animations,ep1\\x\\y" && tree.folders[0].folders.map((f) => `${f.label} ${f.count}`).join() === "npc\\melee 1,ui\\male 2", "the game's files by folder, a folder with only a folder in it drawn as one");
  check(filtered(paths, "FISTS npc").length === 1 && filtered(paths, " ").length === 4 && treeOf([]).count === 0, "filtered by words in any order");
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
