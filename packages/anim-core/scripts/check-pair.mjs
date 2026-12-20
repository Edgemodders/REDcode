// Pairs (REDcode's pair mode, PM1): the placing, and the records in a throwaway project, with no game and no REDbridge.
//   npm run build && node scripts/check-pair.mjs
// With REDbridge, also a standing partner on two rigs and a clip with unapplied steps:
//   node scripts/check-pair.mjs <REDbridge.exe> <game folder>
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as core from "../dist/index.mjs";

let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const near = (a, b, e = 1e-6) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < e);
const apply = (m, [x, y, z]) => [0, 1, 2].map((r) => m[r] * x + m[r + 4] * y + m[r + 8] * z + m[r + 12]);

// 1. The placing: the game's axes into the view's, and back.
{
  const p = { right: 0.28, forward: 0.93, up: 0, turn: 180 };
  const m = core.placeMatrix(p);
  check(near(apply(m, [0, 0, 0]), [0.28, 0, -0.93]), "0.93 m in front is the view's -z, 0.28 m to the right its +x");
  // The other's front (the view's -z) points back at the leader.
  const front = apply(m, [0, 0, -1]).map((v, i) => v - apply(m, [0, 0, 0])[i]);
  check(near(front, [0, 0, 1]), "turned 180, the other faces the leader");
  const left = apply(core.placeMatrix({ ...p, right: 0, forward: 0, turn: 90 }), [0, 0, -1]);
  check(near(left, [-1, 0, 0]), "turned 90, the front points to the leader's left (counterclockwise from above)");
  check(JSON.stringify(core.placeOf(m)) === JSON.stringify(p), `a matrix gives its place back (${JSON.stringify(core.placeOf(m))})`);
  const q = { right: -0.4, forward: 1.3, up: 0.1, turn: 35 };
  const there = core.placeMatrix(q);
  const back = core.placeMatrix(core.inversePlace(q));
  const at = [0.3, 1.2, -0.7];
  check(near(apply(back, apply(there, at)), at), "the place turned round takes a point back to where it was");
  check(core.turnOf(-180) === 180 && core.turnOf(540) === 180 && core.turnOf(-90) === -90, "turns are kept between -180 and 180");
}

// A draft that says nothing new is no change.
{
  const base = { step: "anim", track: 0, start: 0, length: 7, clip: "base" };
  check(!core.stepsDiffer([base], undefined, 7) && !core.stepsDiffer([base], [], 7) && !core.stepsDiffer(undefined, [], 7) && !core.stepsDiffer([base], [base], 7), "the clip as made as one block is no change");
  check(core.stepsDiffer([{ ...base, length: 5 }], [], 7) && core.stepsDiffer([{ ...base, loop: true }], [], 7) && core.stepsDiffer([{ step: "trim", to: 3 }], [], 7) && core.stepsDiffer([], [{ step: "trim", to: 3 }], 7), "a cut, a loop, a step added or taken out is one");
}

// A name with an end fits in 40 characters and is another one for every number, however long the name is.
{
  const long = "stand_2h_on_sides_01_to_stand_rh_phone_0";
  for (const length of [40, 39, 38, 31, 30, 5]) {
    const name = long.slice(0, length).replace(/_+$/, "");
    const has = new Set([name]);
    for (const end of ["partner", "big", "out", "v", ""]) {
      for (let i = 0; i < 12; i++) {
        let asked = 0;
        const free = core.freeName(name, (n) => {
          // Stops a loop that would never end.
          if (++asked > 50) throw new Error(`no free name for ${name} with ${end}`);
          return has.has(n);
        }, end);
        if (has.has(free) || free.length > 40 || free !== core.slug(free) || !free.includes(end)) check(false, `${free} for ${name} with ${end}`);
        has.add(free);
      }
    }
    check(has.size === 61, `${name.length} characters: 60 names of their own, such as ${[...has].slice(1, 3).join(", ")}`);
  }
  check(core.freeName("wave", (n) => n === "wave_partner", "partner") === "wave_partner_2" && core.freeName("wave", () => false) === "wave", "a short name is kept whole");
  check(core.exitNameOf("wave") === "wave_out" && core.exitNameOf(long) === "stand_2h_on_sides_01_to_stand_rh_pho_out", `an exit clip's name fits too (${core.exitNameOf(long)})`);
}

// 2. The records, in a throwaway project with two made clips' records.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "anim-core-pair-"));
try {
  const project = core.ensureProject(dir, "Pair Check");
  const fake = (name, rig) => {
    const set = core.addedSet(project, name);
    const at = path.join(project.rawDir, ...path.dirname(set.split("\\").join("/")).split("/"));
    fs.mkdirSync(at, { recursive: true });
    fs.writeFileSync(path.join(at, `${name}.glb`), "");
    fs.writeFileSync(path.join(at, `${name}.edgefab.json`), JSON.stringify({ kind: "anim", id: `id-${name}`, name, anim: { rig, seconds: 2, fps: 30, rootMotion: false, loop: false, name } }));
  };
  fake("throw_v", core.Rigs.player_woman.rig);
  fake("throw_man", core.Rigs.man_base.rig);
  const made = core.madeClips(project);
  const [v, man] = ["throw_v", "throw_man"].map((n) => made.find((c) => c.name === n));
  const pair = core.newPair(project, "The Throw!", v, man);
  check(pair.name === "the_throw" && pair.file.endsWith(path.join("pair_check", "pairs", "the_throw.pair.json")), `a new pair's file: ${path.relative(dir, pair.file)}`);
  check(pair.place.turn === 180 && pair.place.forward === 1, "a new pair stands face to face, a metre apart");
  check(core.newPair(project, "The Throw!", v, man).name === "the_throw_2", "a second pair of the same name gets a number");
  core.removePair(core.pairsOf(project).find((p) => p.name === "the_throw_2"));
  const found = core.pairOf(project, man);
  check(found?.person === 1 && found.pair.id === pair.id && found.pair.clips[0]?.name === "throw_v", "a clip finds its pair and who it is in it");
  const moved = core.savePair(project, { ...found.pair, place: { right: 0.12345, forward: 0.9, up: 0, turn: 190 } });
  check(moved.place.right === 0.123 && moved.place.turn === -170, "a place is kept to the millimetre, its turn within half a circle");
  const swapped = core.swapLead(core.savePair(project, { ...moved, place: { right: 0.3, forward: 1, up: 0, turn: 180 } }));
  check(swapped.people[0].clip === "throw_man" && near([swapped.place.right, swapped.place.forward, swapped.place.turn], [0.3, 1, 180], 1e-3), `the lead swapped, face to face: the same place from the other side (${JSON.stringify(swapped.place)})`);
  fs.writeFileSync(path.join(path.dirname(pair.file), "newer.pair.json"), JSON.stringify({ kind: "pair", version: 2 }));
  const skipped = [];
  check(core.pairsOf(project, (f, why) => skipped.push(why)).length === 1 && /newer version/.test(skipped[0]), `a newer version's file is skipped by name (${skipped[0]})`);
  core.removePair(pair);
  check(core.pairOf(project, v) === undefined && core.madeClips(project).length === 2, "a pair removed leaves its clips");
  let self = "";
  try { core.newPair(project, "x", v, v); } catch (e) { self = e.message; }
  check(/itself/.test(self), "a clip is not paired with itself");

  // The same move on several bodies: still one move when the first one's file is gone.
  fake("throw_big", core.Rigs.man_big.rig);
  fake("throw_woman", core.Rigs.woman_base.rig);
  const clip = (n) => core.madeClips(project).find((c) => c.name === n);
  const first = core.newPair(project, "throw", clip("throw_v"), clip("throw_man"));
  const on = (n) => core.savePair(project, { ...core.newPair(project, "throw", clip("throw_v"), clip(n), undefined, n.slice(6)), of: first.id });
  const [big, woman] = [on("throw_big"), on("throw_woman")];
  const names = (p) => core.bodiesOf(project, p).map((x) => x.name).join();
  check([first, big, woman].every((p) => names(p) === "throw,throw_big,throw_woman"), `three bodies, one move (${names(woman)})`);
  fs.rmSync(first.file);
  check(names(big) === "throw_big,throw_woman" && names(woman) === names(big), `the first one's file deleted: the next leads the rest (${names(woman)})`);
  const again = core.savePair(project, { ...core.newPair(project, "throw", clip("throw_v"), clip("throw_man")), of: core.bodiesOf(project, woman)[0].id });
  check([again, big, woman].every((p) => names(p) === "throw_big,throw,throw_woman"), `and a body added then is one of them (${names(again)})`);
  core.removePair(core.pairsOf(project).find((p) => p.id === big.id), project);
  check(names(woman).split(",").length === 2 && names(again) === names(woman), `with that one taken apart the two stay together (${names(woman)})`);
  const all = core.together(project, clip("throw_v"));
  check(all.pairs.length === 2 && all.clips.length === 3, "and V's clip goes with both");
  for (const p of core.pairsOf(project)) core.removePair(p);

  // Who changes body, when neither is V and the lead was swapped in one of the two.
  const a = core.newPair(project, "hug", clip("throw_woman"), clip("throw_man"));
  core.savePair(project, { ...core.swapLead(core.newPair(project, "hug", clip("throw_woman"), clip("throw_big"), undefined, "big")), of: a.id });
  const family = core.bodiesOf(project, a);
  check(family.map((p) => p.clips[core.changesBody(p, family)].name).join() === "throw_man,throw_big", "without V, the one who changes is the one the pairs do not share");
  for (const p of core.pairsOf(project)) core.removePair(p);

  // When the files for the game are old: every rebuild counts, also one that leaves no steps.
  const at = (n) => `2026-12-20T0${n}:00:00.000Z`;
  const record = (n, more) => {
    const file = clip(n).record;
    const { applied: _a, edited: _e, ...r } = JSON.parse(fs.readFileSync(file, "utf8"));
    fs.writeFileSync(file, JSON.stringify({ ...r, ...more }));
  };
  record("throw_man", { made: at(1) });
  const t = core.newPair(project, "throw", clip("throw_v"), clip("throw_man"));
  const save = (game) => core.savePair(project, { ...core.pairsOf(project)[0], game: { script: core.PairScript, ...game } });
  save({ made: at(3), place: t.place });
  const changed = () => core.pairGameChanged(core.pairsOf(project)[0]);
  check(!changed(), "made after its clips: current");
  record("throw_man", { made: at(1), edited: at(4) });
  check(changed(), "a clip applied by an older REDcode since: changed");
  record("throw_man", { made: at(1), applied: at(4) });
  check(changed(), "a clip built with no steps since (an Undo, a save from Blender): changed");
  // An older tool writes a new `edited` and leaves the `applied` it finds.
  record("throw_man", { made: at(1), applied: at(2), edited: at(4) });
  check(changed() && core.changedAt(clip("throw_man")) === at(4), "a clip applied here and then by an older tool: changed");
  const body = { ...clip("throw_big"), source: { source: "body", id: "id-throw_man", applied: at(1) } };
  check(core.bodySourceChanged(project, body)?.name === "throw_man" && !core.bodySourceChanged(project, { ...body, source: { ...body.source, applied: at(4) } }), "and the clip on another body is behind it");

  // Carried again: the project's own files for the game stay listed, and show as changed.
  const to = core.ensureProject(path.join(dir, "mod"), "Mod");
  const carry = () => {
    const x = core.together(project, clip("throw_v"));
    for (const c of x.clips) {
      fs.mkdirSync(core.clipFolders(project, c).archive, { recursive: true });
      core.copyClip(project, c, to, { replace: true });
    }
    for (const p of x.pairs) core.copyPair(project, p, to);
    return x;
  };
  carry();
  const there = () => core.pairsOf(to)[0];
  check(!there().game, "what the Desk made for the game stays behind");
  core.savePair(to, { ...there(), game: { made: at(9), script: core.PairScript, place: there().place } });
  check(!core.pairGameChanged(there()), "the project makes it for the game");
  check(core.pairGameChanged({ ...there(), game: { ...there().game, script: core.PairScript - 1 } }) && core.pairGameChanged({ ...there(), game: { ...there().game, script: undefined } }), "made by an older REDcode, whose script was put right since: changed");
  carry();
  check(!!there().game && core.pairGameChanged(there()) && core.pairsOf(to).length === 1, "carried again it keeps what the project made, as changed");
  // A pair only the project has: its clip replaced by the Desk's, whose last change can be older than the pair's files.
  const inMod = (n) => core.madeClips(to).find((c) => c.name === n);
  const own = core.savePair(to, { ...core.newPair(to, "own", inMod("throw_v"), inMod("throw_man")), game: { made: at(9), script: core.PairScript, place: there().place } });
  const ownNow = () => core.pairsOf(to).find((p) => p.id === own.id);
  check(!core.pairGameChanged(ownNow()), "a pair of the project's own is made for the game");
  carry();
  check(!!ownNow().game && core.pairGameChanged(ownNow()), "its clip replaced from the Desk: changed");
  core.removePair(ownNow());

  // The clips a timeline plays go along, applied or waiting, and what those play in turn.
  for (const n of ["nod", "bow", "sway", "other"]) fake(n, core.Rigs.man_base.rig);
  record("throw_man", { edits: [{ step: "anim", track: 0, start: 0, clip: { made: "nod" } }, { step: "anim", track: 0, start: 1, clip: "base" }, { step: "layer", source: { game: { set: "x.anims", clip: "y" } } }], draft: [{ step: "layer", source: { made: "sway" } }] });
  record("nod", { edits: [{ step: "anim", track: 0, start: 0, clip: { made: "bow" } }, { step: "anim", track: 0, start: 1, clip: { made: "gone" } }] });
  record("bow", { edits: [{ step: "anim", track: 0, start: 0, clip: { made: "nod" } }] });
  const went = carry().clips.map((c) => c.name);
  check(went[0] === "throw_v" && went.slice().sort().join() === "bow,nod,sway,throw_man,throw_v", `with the clips its steps play (${went.join(", ")})`);
  check(core.clipsMissing(project, clip("throw_man")).join() === "gone" && core.clipsMissing(to, core.madeClips(to).find((c) => c.name === "bow")).join() === "gone", "a clip that is not there is named");

  // A rebuild that fails leaves the clip as it was.
  const m = clip("nod");
  const before = fs.readFileSync(m.record, "utf8");
  let failedWith = "";
  await core.orAsBefore(project, "nod", m.set, async () => {
    fs.writeFileSync(m.record, "{}");
    fs.writeFileSync(m.glb.replace(/\.glb$/, ".base.glb"), "new");
    throw new Error("REDbridge stopped");
  }).catch((e) => (failedWith = e.message));
  check(failedWith === "REDbridge stopped" && fs.readFileSync(m.record, "utf8") === before && !fs.existsSync(m.glb.replace(/\.glb$/, ".base.glb")), "a rebuild that fails puts the clip's files back");

  // 3. With REDbridge: a partner standing still, and a clip with unapplied steps.
  const [exe, game] = process.argv.slice(2);
  if (exe && game) {
    const req = createRequire(new URL("../../../extensions/redcode/package.json", import.meta.url));
    const { BridgeClient } = req("./dist/bridgeClient.js");
    const client = new BridgeClient({ exe, gamePath: game });
    client.start();
    try {
      const bridge = core.asBridge(client);
      const cacheDir = path.join(os.tmpdir(), "anim-core-check-pair");
      for (const id of ["man_base", "player_woman"]) {
        const s = await core.standingGlb(bridge, cacheDir, core.Rigs[id], 3.5, `stand_${id}`);
        const f = core.framesOf(core.readGlb(s.glb));
        const still = [...f.rot.values()].every((q) => near(q[0], q[q.length - 1], 1e-5));
        check(f.count === 106 && still, `${id} stands still for ${s.seconds.toFixed(2)} s (${f.count} frames, ${f.rot.size} bones)`);
        if (id !== "man_base") continue;
        await core.addClip(bridge, project, core.Rigs.man_base, "stander", s.glb, { seconds: s.seconds });
        const asMade = await core.clipAsShown(bridge, project, "stander", { cacheDir });
        core.saveDraft(project, "stander", [{ step: "trim", to: 1 }]);
        const draft = await core.clipAsShown(bridge, project, "stander", { cacheDir });
        const n = core.framesOf(core.readGlb(draft.glb)).count;
        check(!asMade.draft && draft.draft && n === 31, `a step not applied yet shows (${n} frames of 106), and the clip on disk is as it was`);
        check(core.framesOf(core.readGlb(fs.readFileSync(core.madeClips(project).find((c) => c.name === "stander").glb))).count === 106, "nothing was written by looking");
      }
    } finally {
      client.stop();
    }
  }
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
