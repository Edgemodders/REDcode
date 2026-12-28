// anim-core's check of a made clip's unapplied steps (saveDraft: the record's `draft`, kept as the Edit tab and the
// timeline change, so a closed tab loses nothing), on a made-up project in a temp folder: no game, no REDbridge.
//   npm run build && node scripts/check-draft.mjs
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as core from "../dist/index.mjs";

let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "anim-core-draft-"));
try {
  const project = core.ensureProject(dir, "drafttest");
  const clip = "wave";
  const set = core.addedSet(project, clip);
  const recordDir = path.dirname(path.join(project.rawDir, ...set.split("\\")));
  fs.mkdirSync(recordDir, { recursive: true });
  const recordFile = path.join(recordDir, `${clip}.edgefab.json`);
  const applied = [{ step: "trim", from: 0, to: 2 }];
  fs.writeFileSync(recordFile, JSON.stringify({ kind: "anim", id: "x1", name: clip, anim: { rig: "base\\characters\\base_entities\\man_base\\man_base.rig", seconds: 2, fps: 30, rootMotion: false, loop: false, name: clip }, edited: "2026-11-28T00:00:00.000Z", edits: applied }, null, 2));
  const read = () => JSON.parse(fs.readFileSync(recordFile, "utf8"));

  const draft = [...applied, { step: "loop", blend: 0.4 }];
  check(core.saveDraft(project, clip, draft, set) === true, "a draft is kept for a made clip");
  check(JSON.stringify(read().draft) === JSON.stringify(draft), "the record holds the draft");
  check(JSON.stringify(read().edits) === JSON.stringify(applied), "the applied steps stay as they were");
  check(core.hasEdits({ kind: "anim", id: "y", name: "y", anim: {}, draft: [{ step: "loop" }] }), "a draft alone counts as edits that making again would lose");

  core.saveDraft(project, clip, applied, set);
  check(!("draft" in read()), "a draft the same as the applied steps is taken out (Revert)");
  core.saveDraft(project, clip, draft, set);
  core.saveDraft(project, clip, null, set);
  check(!("draft" in read()), "no steps takes the draft out");

  const before = fs.statSync(recordFile).mtimeMs;
  const text = fs.readFileSync(recordFile, "utf8");
  core.saveDraft(project, clip, null, set);
  check(fs.readFileSync(recordFile, "utf8") === text && fs.statSync(recordFile).mtimeMs === before, "no draft to take out writes nothing");

  core.saveDraft(project, clip, [], set);
  check(JSON.stringify(read().draft) === "[]", "an empty list that differs from the applied steps (Clear) is kept");
  check(core.recordOf(project, clip, set)?.id === "x1", "the record's other fields stay");

  check(core.saveDraft(project, "nosuchclip", draft) === false, "a clip with no record keeps nothing");

  // Changes saved in the set's tree: a rebuild would lose them, so it is refused until told, and writes nothing.
  check(core.hasEdits(core.recordOf(project, clip, set)) && core.markTreeEdited(project, clip, set) && !!read().treeEdited && read().id === "x1", "a change saved in the tree is marked in the record");
  check(core.hasEdits({ kind: "anim", id: "y", name: "y", anim: {}, treeEdited: "2026-12-28T00:00:00.000Z" }), "a tree change alone counts as edits that making again would lose");
  const marked = fs.readFileSync(recordFile, "utf8");
  for (const [what, run] of [["editClip", () => core.editClip(null, project, clip, applied, { cacheDir: dir, set })], ["rebaseClip", () => core.rebaseClip(null, project, clip, Buffer.alloc(0), { cacheDir: dir, set })]]) {
    const e = await run().then(() => undefined, (x) => x);
    check(e instanceof core.TreeEditedError && fs.readFileSync(recordFile, "utf8") === marked, `${what} refuses it and writes nothing`);
  }
  check(core.markTreeEdited(project, "nosuchclip") === false, "a clip with no record is not marked");

  // A clip a newer REDcode made: steps this version does not know are named, not drawn wrongly.
  const known = [...applied, { step: "anim", track: 0, start: 0 }, { step: "prop", track: 1, at: 0 }, { step: "view", track: 2 }];
  check(core.unknownSteps(known).length === 0, "every step this version writes is known");
  check(JSON.stringify(core.unknownSteps([{ step: "warp" }, { step: "trim" }, { step: "warp" }, {}])) === JSON.stringify(["warp", "?"]), "unknown steps are named once each, a step with no name as ?");
  check(core.unknownSteps(undefined).length === 0, "no steps is nothing unknown");
  let thrown;
  try {
    core.checkSteps(clip, applied, [{ step: "warp" }]);
  } catch (e) {
    thrown = e;
  }
  check(thrown instanceof core.ClipTooNewError && /newer REDcode/.test(thrown.message) && /warp/.test(thrown.message), "a draft with an unknown step makes the clip too new");
  let applyThrown;
  await core.applyEdits(undefined, [{ step: "warp" }], { name: clip }).catch((e) => (applyThrown = e));
  check(applyThrown instanceof core.ClipTooNewError, "applyEdits refuses an unknown step before it reads the clip");
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
