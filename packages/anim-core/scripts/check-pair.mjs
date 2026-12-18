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
