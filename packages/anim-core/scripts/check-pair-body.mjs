// A clip and a pair on another body (REDcode's pair mode, PM4) against the game, in a throwaway project.
//   npm run build && node scripts/check-pair-body.mjs <REDbridge.exe> <game folder> [folder to keep the project in]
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
const dir = keep ?? fs.mkdtempSync(path.join(os.tmpdir(), "anim-core-pair-body-"));
try {
  const bridge = core.asBridge(client);
  const cacheDir = path.join(os.tmpdir(), "anim-core-check-body");
  const project = core.ensureProject(dir, "Pair Body Check");
  const clip = (name) => core.madeClips(project).find((c) => c.name === name);
  const frames = (c) => core.framesOf(core.readGlb(fs.readFileSync(c.glb)));

  // 1. Game clips on the big man: the feet hold, the limbs point the same way, the bones are his.
  const onto = await core.referenceClip(bridge, cacheDir, core.Rigs.man_big);
  const his = core.framesOf(onto);
  const A = (folder, file) => `base\\animations\\npc\\generic_characters\\${folder}\\open_world\\${file}.anims`;
  for (const [set, name] of [
    [A("male_average", "generic_male_average_work__boxing__01"), "stand__robot_boxing__01__block_lh_side_punch__01"],
    [A("female_average", "generic_female_average_work__stand__dance__02"), "stand__dance__02__dancing__01"],
  ]) {
    const src = core.clipOf(await core.exportGame(bridge, cacheDir, set, ".anims.glb", {}, "anims"), name);
    const r = core.frameOnBody(src, onto);
    const a = core.framesOf(src);
    const [ska, skb] = [core.skeletonOf(a.json.nodes), core.skeletonOf(r.frames.json.nodes)];
    let feet = 0;
    let arms = 0;
    for (let i = 0; i < a.count; i += 2) {
      const [x, y] = [core.worldAt(a, ska, i), core.worldAt(r.frames, skb, i)];
      for (const s of ["Left", "Right"]) {
        const [p, q] = [x.p.get(`${s}Foot`), y.p.get(`${s}Foot`)];
        feet = Math.max(feet, Math.hypot(p[0] - q[0], p[2] - q[2]));
        const way = (w) => core.norm(core.sub(w.p.get(`${s}Hand`), w.p.get(`${s}ForeArm`)));
        arms = Math.max(arms, (Math.acos(Math.min(1, core.dot(way(x), way(y)))) * 180) / Math.PI);
      }
    }
    check(feet < 0.005 && arms < 0.1, `${name}: the feet stay within ${(feet * 100).toFixed(2)} cm, the forearms within ${arms.toFixed(2)}°`);
    const bones = ["LeftForeArm", "LeftLeg", "Spine3"].every((b) => Math.abs(core.len(r.frames.pos.get(b)[0]) - core.len(his.json.nodes.find((n) => n.name === b).translation)) < 0.01);
    check(bones, "on bones of his own length");
  }

  // 2. A pair, then the same move with the big man and with a woman.
  const stand = async (rig, name, seconds) => {
    const s = await core.standingGlb(bridge, cacheDir, core.Rigs[rig], seconds, name);
    await core.addClip(bridge, project, core.Rigs[rig], name, s.glb, { seconds: s.seconds });
    return clip(name);
  };
  const v = await stand("player_woman", "throw_v", 2);
  const man = await stand("man_base", "throw_man", 2);
  const shoulder = { name: "left shoulder, top", bone: "LeftArm", at: [-0.03, 0.06, 0.02], out: core.norm([-0.2, 0.9, 0.3]) };
  const first = core.savePair(project, { ...core.newPair(project, "throw", v, man, { right: 0, forward: 0.5, up: 0, turn: 180 }), holds: [{ id: "h", by: 0, hand: "RightHand", point: shoulder, from: 0.5, to: 1.2, blend: 0.3, flat: true }], marks: [{ id: "m", name: "grab", at: 0.5 }], endAsBegan: 0.4 });
  const big = (await core.pairOnBody(bridge, project, first, core.Rigs.man_big, { cacheDir })).pair;
  check(big.name === "throw_big" && big.of === first.id && big.clips[1].name === "throw_big" && big.clips[0].id === v.id, `the big man's: the pair ${big.name}, his clip ${big.clips[1].name}, V's clip the same one`);
  check(big.holds.length === 1 && big.marks.length === 1 && big.place.forward === 0.5 && big.endAsBegan === 0.4, "with the place, the hold, the mark and the end");
  // Asked for from the big man's side: still made from the first.
  const woman = (await core.pairOnBody(bridge, project, big, core.Rigs.woman_base, { cacheDir })).pair;
  check(woman.of === first.id && woman.clips[1].source.clip === "throw_man", "the woman's comes from the first one too");
  let why = "";
  try { await core.pairOnBody(bridge, project, woman, core.Rigs.man_big, { cacheDir }); } catch (e) { why = e.message; }
  check(/has a Big man already/.test(why), `one of each (${why})`);
  check(core.bodiesOf(project, woman).map((p) => p.name).join() === "throw,throw_big,throw_woman", "the three know each other");

  // 3. The first one's motion changes: the big man's is brought up to date, his own change kept.
  await core.editClip(bridge, project, "throw_big", [{ step: "key", bone: "Head", at: 1, rotate: [0, 20, 0] }], { cacheDir }).catch((e) => console.log("     (no key step:", e.message, ")"));
  const own = clip("throw_big").edits?.length ?? 0;
  check(core.bodySourceChanged(project, clip("throw_big")) === undefined, "up to date as made");
  await core.editClip(bridge, project, "throw_man", [{ step: "trim", from: 0, to: 1.5 }], { cacheDir });
  check(core.bodySourceChanged(project, clip("throw_big"))?.name === "throw_man", "and behind, once throw_man was applied again");
  const before = clip("throw_big").id;
  await core.clipForBody(bridge, project, clip("throw_man"), core.Rigs.man_big, "throw_big", { cacheDir });
  const now = clip("throw_big");
  check(Math.abs(now.anim.seconds - 1.5) < 0.04 && now.id === before && (now.edits?.length ?? 0) === own && !core.bodySourceChanged(project, now), `matched: ${now.anim.seconds} s, the same clip, its ${own} change(s) kept`);

  // Matched with steps of its own waiting, or failing half way: nothing of it is lost.
  core.saveDraft(project, "throw_big", [...(now.edits ?? []), { step: "trim", to: 1 }]);
  const match = () => core.clipForBody(bridge, project, clip("throw_man"), core.Rigs.man_big, "throw_big", { cacheDir }).then(() => "", (e) => e.message);
  const refused = await match();
  check(/throw_big has changes not applied yet/.test(refused) && clip("throw_big").draft?.length > 0, `refused while changes wait (${refused})`);
  core.saveDraft(project, "throw_big", null);
  const recordOf = () => JSON.parse(fs.readFileSync(clip("throw_big").record, "utf8"));
  const whole = recordOf();
  fs.writeFileSync(clip("throw_big").record, JSON.stringify({ ...whole, edits: [{ step: "layer", source: { made: "gone" }, group: "upperBody" }] }));
  const kept = JSON.stringify(recordOf());
  const motion = fs.readFileSync(clip("throw_big").glb);
  const lost = await match();
  check(/the animation gone is not in/.test(lost) && JSON.stringify(recordOf()) === kept && motion.equals(fs.readFileSync(clip("throw_big").glb)) && fs.existsSync(path.join(project.archiveDir, ...now.set.split("\\"))), `a step that cannot be done again leaves it as it was (${lost})`);
  fs.writeFileSync(clip("throw_big").record, JSON.stringify(whole, null, 2));

  // Every rebuild is a change, also one that leaves no steps, as an Undo or a save from Blender does.
  await match();
  await core.editClip(bridge, project, "throw_man", [], { cacheDir });
  check(core.bodySourceChanged(project, clip("throw_big"))?.name === "throw_man" && !clip("throw_man").edited, "the first one put back as made: the big man's is behind");
  await match();
  check(!core.bodySourceChanged(project, clip("throw_big")), "and matched again");
  await core.rebaseClip(bridge, project, "throw_man", fs.readFileSync(clip("throw_man").glb), { cacheDir });
  check(core.bodySourceChanged(project, clip("throw_big"))?.name === "throw_man" && !!clip("throw_man").reshaped, "a save from Blender on a clip with no steps: behind too");
  await match();

  // Swap Lead on the pair shown, then another body: their clip, not V's.
  {
    const fam = core.ensureProject(path.join(dir, "swapped"), "Swapped");
    const copy = core.together(project, clip("throw_v"));
    for (const c of copy.clips.filter((c) => c.name !== "throw_big")) core.copyClip(project, c, fam);
    for (const p of copy.pairs.filter((p) => p.name !== "throw_big")) core.copyPair(project, p, fam);
    const shown = core.pairsOf(fam).find((p) => p.name === "throw_woman");
    const turned = core.savePair(fam, { ...core.swapLead(shown), file: shown.file });
    const r = (await core.pairOnBody(bridge, fam, turned, core.Rigs.man_big, { cacheDir })).pair;
    check(r.clips[0].source.clip === "throw_man" && r.clips[0].name === "throw_big" && r.clips[1].name === "throw_v", `with the lead swapped, the big man still gets ${r.clips[0].source.clip}'s motion`);
  }

  // 4. For the game: one name, the entry by the person's build.
  const g = await core.makeBodiesForGame(bridge, project, core.pairsOf(project).find((p) => p.name === "throw_big"), { cacheDir });
  const json = async (p) => JSON.parse((await client.request("cr2w.fileToJson", { file: path.join(project.archiveDir, ...p.split("\\")) })).json).Data.RootChunk;
  const base = "pair_body_check\\pairs";
  check((await json(`${base}\\pair_body_check.es`)).effects.map((e) => text(e.tag)).sort().join() === "throw,throw_big,throw_woman", "the list holds all three");
  const tree = (await json(`${base}\\throw_big\\other.workspot`)).workspotTree.Data;
  const rigs = tree.finalAnimsets.filter((s) => [...s.animations.gameplay, ...s.animations.cinematics].some((e) => text(e.animSet) === `${base}\\throw_big\\other.anims`)).map((s) => text(s.rig).split("\\").pop());
  check(rigs.join() === "man_big.rig", `his workspot has the clip for ${rigs.join(" and ")}`);
  const script = fs.readFileSync(path.join(dir, g.script), "utf8");
  check(/Equals\(pair, n"throw"\) \{\s+if Equals\(body, n"ManAverage"\) \{ return n"throw"; \}\s+if Equals\(body, n"ManBig"\) \{ return n"throw_big"; \}\s+if Equals\(body, n"WomanAverage"\) \{ return n"throw_woman"; \}/.test(script) && !script.includes('Equals(pair, n"throw_big")'), "the script plays throw with whoever it is");
  check(/Play\(n"throw", target\)/.test(fs.readFileSync(path.join(dir, g.files.find((f) => f.endsWith("Try.reds"))), "utf8")), "and so does the trial key");
  // His hand on V's shoulder: the palm of a bigger hand is further from the wrist, so it lies on the skin and not in it.
  const near = { ...big, place: { right: 0, forward: 0.45, up: 0, turn: 180 }, holds: [{ id: "b", by: 1, hand: "RightHand", point: shoulder, from: 0.5, to: 1, blend: 0.3, flat: true }] };
  const baked = core.bakeHolds([frames(clip("throw_v")), frames(clip("throw_big"))], near.place, near.holds);
  const palm = core.palmAt("RightHand", his.pos.get("RightHandMiddle1")[0]);
  check(baked.report.holds[0].miss < 0.005 && palm[1] > 0.019 && palm[0] < -0.08 && core.palmAt("RightHand", [-0.062, 0, 0])[1] === 0.011, `his hand reaches V's shoulder with a palm of his own (${(palm[1] * 100).toFixed(1)} cm deep, ${(baked.report.holds[0].miss * 100).toFixed(2)} cm off)`);
  console.log(`     notes: ${g.notes.join(" | ") || "none"}`);

  // 5. Carried to another project whole, and the first one taken apart.
  const to = core.ensureProject(path.join(dir, "other"), "Other Mod");
  const all = core.together(project, v);
  check(all.clips.length === 4 && all.pairs.length === 3, "V's clip goes with everyone's");
  for (const c of all.clips) core.copyClip(project, c, to);
  for (const p of all.pairs) core.copyPair(project, p, to);
  check(core.bodiesOf(to, core.pairsOf(to)[0]).length === 3, "and they know each other there");
  core.removePair(core.pairsOf(to).find((p) => p.name === "throw"), to);
  const left = core.pairsOf(to);
  check(left.length === 2 && left[0].of === undefined && left[1].of === left[0].id, "with the first taken apart, the next leads the rest");
  if (keep) console.log(`     script: ${path.join(dir, g.script)}`);
} finally {
  client.stop();
  if (!keep) fs.rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
