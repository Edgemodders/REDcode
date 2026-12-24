// The Animation Editor's Undo and Redo across Blender saves, and the Pair tab's Match (src/animCommands.ts, src/animPairs.ts),
// over REDbridge and the game, in a throwaway project with VS Code and Blender faked: nothing here starts either.
//   node esbuild.mjs && node scripts/anim-edits.mjs <REDbridge.exe> <game folder>
// Build anim-core first (npm run build in packages/anim-core). The game is only read.
import { createRequire } from "node:module";
import * as path from "node:path";
import * as fs from "node:fs";
import * as os from "node:os";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import * as core from "../../../packages/anim-core/dist/index.mjs";

const [exe, gamePath] = process.argv.slice(2);
if (!exe || !gamePath) throw new Error("Give REDbridge.exe and the game folder");
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "anim-edits-"));
let failed = 0;
const check = (pass, what) => {
  if (!pass) failed++;
  console.log(`${pass ? "ok  " : "FAIL"} ${what}`);
};

const asked = [];
let answer;
globalThis.fakeVscode = {
  ProgressLocation: { Notification: 15 },
  Uri: { file: (f) => ({ fsPath: f, scheme: "file" }) },
  commands: { registerCommand: () => ({ dispose() {} }), executeCommand: async () => undefined },
  window: {
    withProgress: (_o, work) => work({ report() {} }),
    showWarningMessage: async (text, options) => (options?.modal ? (asked.push(text), answer) : undefined),
    showInformationMessage: async () => undefined,
    showErrorMessage: async () => undefined,
  },
};
const { BridgeClient } = createRequire(import.meta.url)("../dist/bridgeClient.js");
const client = new BridgeClient({ exe, gamePath });
try {
  await build({
    entryPoints: [path.join(root, "src/animCommands.ts")],
    outfile: path.join(dir, "animCommands.cjs"),
    bundle: true,
    platform: "node",
    format: "cjs",
    logLevel: "error",
    plugins: [{ name: "fake", setup: (b) => {
      b.onResolve({ filter: /^vscode$/ }, (a) => ({ path: a.path, namespace: "fake" }));
      b.onLoad({ filter: /.*/, namespace: "fake" }, () => ({ contents: "module.exports = globalThis.fakeVscode;" }));
    } }],
  });
  client.start();
  const bridge = core.asBridge(client);
  const cacheDir = path.join(dir, "cache");
  const project = core.ensureProject(path.join(dir, "project"), "Edits Check");
  const { registerAnimCommands } = createRequire(import.meta.url)(path.join(dir, "animCommands.cjs"));
  let blender;
  let dirty = false;
  const reloaded = [];
  const { maker, beforePack } = registerAnimCommands({ subscriptions: [] }, {
    deps: { bridge: () => client, projectDir: () => project.dir, cacheDir, uthanaKey: async () => undefined, log: { appendLine() {} }, refresh() {} },
    projectDir: () => project.dir,
    open: async () => undefined,
    keyFor: async () => undefined,
    blender: async (o) => ((blender = o), true),
    reload: async (file) => void reloaded.push(file),
    unsaved: () => dirty,
    pairChanged: () => undefined,
  });

  const clip = (name) => core.madeClips(project).find((c) => c.name === name);
  const fileOf = (name) => path.join(project.archiveDir, ...clip(name).set.split("\\"));
  const stand = async (rig, name, seconds) => {
    const s = await core.standingGlb(bridge, cacheDir, core.Rigs[rig], seconds, name);
    await core.addClip(bridge, project, core.Rigs[rig], name, s.glb, { seconds: s.seconds });
  };
  /** A save in Blender that leaves the clip this long. */
  const save = async (seconds) => {
    fs.writeFileSync(blender.glb, (await core.applyEdits(core.readGlb(fs.readFileSync(blender.glb)), [{ step: "trim", to: seconds }], { name: blender.label })).glb);
    await blender.onSave();
  };
  /** A clip's length and its steps, such as "2 trim". */
  const now = (name) => `${Math.round(clip(name).anim.seconds * 10) / 10} ${(clip(name).edits ?? []).map((s) => s.step).join()}`.trim();
  const said = (p) => p.then(() => "", (e) => e.message);

  // 1. Two Blender sessions, then Undo all the way back and Redo again.
  await stand("man_base", "wave", 3);
  const wave = fileOf("wave");
  await maker.edit(wave, [{ step: "trim", to: 2 }]);
  await maker.blender(wave);
  await save(1.5);
  await save(1.4);
  await maker.blender(wave);
  await save(1);
  const seen = [now("wave")];
  for (let i = 0; i < 3; i++) {
    await maker.undo(wave);
    seen.push(now("wave"));
  }
  check(seen.join(" < ") === "1 < 1.4 < 2 trim < 3", `Undo across two Blender sessions, back to the clip as made (${seen.join(" < ")})`);
  check((await said(maker.undo(wave))) === "Nothing to undo", "and no further");
  const again = [];
  for (let i = 0; i < 3; i++) {
    await maker.redo(wave);
    again.push(now("wave"));
  }
  check(again.join(" > ") === "2 trim > 1.4 > 1" && (await said(maker.redo(wave))) === "Nothing to redo", `and Redo to the last save (${again.join(" > ")})`);

  // 2. One session, with an Undo and an Apply in REDcode between its saves.
  await stand("man_base", "nod", 3);
  const nod = fileOf("nod");
  await maker.blender(nod);
  await save(2.5);
  await maker.undo(nod);
  await save(2);
  await maker.undo(nod);
  check(now("nod") === "3", `a save after an Undo: Undo still gives the clip as made (${now("nod")})`);
  await save(1.8);
  await maker.edit(nod, [{ step: "trim", to: 1.5 }]);
  await save(1.2);
  await maker.undo(nod);
  check(now("nod") === "1.5 trim", `a save after an Apply: Undo gives what was applied (${now("nod")})`);

  // 3. Match, on a clip changed in Blender.
  await stand("player_woman", "throw_v", 2);
  await stand("man_base", "throw_man", 2);
  const first = core.newPair(project, "throw", clip("throw_v"), clip("throw_man"));
  await core.pairOnBody(bridge, project, first, core.Rigs.man_big, { cacheDir });
  const big = fileOf("throw_big");
  await maker.blender(big);
  await save(1);
  await maker.edit(fileOf("throw_man"), [{ step: "trim", to: 1.5 }]);
  check(maker.pair.info(big).behind === "throw_man", "the big man's clip is behind");
  const wait = [{ step: "trim", to: 0.5 }];
  maker.draft(big, wait);
  const refused = await said(maker.pair.match(big));
  check(/throw_big has changes not applied yet: Apply or Revert them first/.test(refused) && JSON.stringify(clip("throw_big").draft) === JSON.stringify(wait) && !asked.length, `a change just made is kept, and Match refuses (${refused})`);
  core.saveDraft(project, "throw_big", null);
  await maker.pair.match(big);
  check(asked.length === 1 && /changed in Blender/.test(asked[0]) && now("throw_big") === "1", `cancelled, nothing changes (${asked[0]})`);
  answer = "Match";
  const info = await maker.pair.match(big);
  check(now("throw_big") === "1.5" && !info.behind && !clip("throw_big").reshaped, "matched, it is made again");

  // 4. Ctrl+S: what waits on the timeline is applied, once, and Undo takes it back.
  const cut = [{ step: "trim", to: 1 }];
  maker.draft(nod, cut);
  const both = await Promise.all([maker.applyWaiting(nod), maker.applyWaiting(nod)]);
  check(now("nod") === "1 trim" && !clip("nod").draft && both.join() === "applied,running", `a save applies what waits, and a second save does not start it twice (${now("nod")}, ${both.join()})`);
  check((await maker.applyWaiting(nod)) === "none", "with nothing waiting, a save rebuilds nothing");
  await maker.undo(nod);
  check(now("nod") === "1.5 trim", `Undo takes the save's Apply back (${now("nod")})`);

  // 5. Pack and Play: an animation with changes waiting is asked about, since the game gets it as last applied.
  asked.length = 0;
  reloaded.length = 0;
  check((await beforePack()) === true && !asked.length, "nothing waiting: it packs, and asks nothing");
  maker.draft(nod, cut);
  answer = undefined;
  check((await beforePack()) === false && asked.length === 1 && /^nod has changes/.test(asked[0]) && clip("nod").draft, `Cancel stops it, the changes kept (${asked[0]})`);
  answer = "Pack Without Them";
  check((await beforePack()) === true && now("nod") === "1.5 trim" && clip("nod").draft, "Pack Without Them leaves the changes waiting");
  answer = "Apply First";
  dirty = true;
  check(/nod has unsaved changes in its tree/.test(await said(beforePack())) && now("nod") === "1.5 trim", "changes in its tree are not written over");
  dirty = false;
  check((await beforePack()) === true && now("nod") === "1 trim" && !clip("nod").draft && reloaded.join() === nod, `Apply First puts them in, and its open view reads it again (${now("nod")})`);
} finally {
  client.stop();
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
