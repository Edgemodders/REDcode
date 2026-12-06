// PS3's item events against REDbridge: reads the phone probe's phone_v (two events added by hand on 2026-12-05),
// then writes a Props lane's events into a scratch copy of another made clip's set and reads them back.
//   node scripts/check-events.mjs <REDbridge.exe> <game folder> <PhoneProbe project folder>
// Build anim-core first (npm run build). Nothing in the project is changed.
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as core from "../dist/index.mjs";

const [exe, game, probe] = process.argv.slice(2);
if (!exe || !game || !probe) {
  console.log("node scripts/check-events.mjs <REDbridge.exe> <game folder> <PhoneProbe project folder>");
  process.exit(1);
}
const here = path.dirname(fileURLToPath(import.meta.url));
const req = createRequire(path.join(here, "../../../extensions/redcode/package.json"));
const { BridgeClient } = req("./dist/bridgeClient.js");

let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const anims = (name) => path.join(probe, "source", "archive", "phoneprobe", "anims", name, `${name}.anims`);
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "anim-core-events-check-"));
const b = new BridgeClient({ exe, gamePath: game });
b.start();
try {
  const bridge = core.asBridge(b);

  // 1. The probe's events, read.
  const v = await core.readClipEvents(bridge, anims("phone_v"), "phone_v");
  check(v.length === 2, `phone_v has 2 item events (${v.length})`);
  check(v[0]?.name === "phone_on" && v[0].equip?.item === "Items.crowd_cellphone" && v[0].equip.slot === "AttachmentSlots.WeaponRight" && Math.abs(v[0].at - 124 / 30) < 1e-6, `the first equips Items.crowd_cellphone to WeaponRight at 4.13 s (${JSON.stringify(v[0])})`);
  check(v[1]?.name === "phone_off" && v[1].unequip === "AttachmentSlots.WeaponRight" && Math.abs(v[1].at - 22) < 1e-6, `the second unequips WeaponRight at 22 s (${JSON.stringify(v[1])})`);

  // 2. The lane's steps as events.
  const steps = [
    { step: "prop", at: 1.5, equip: "Items.crowd_cellphone", slot: "AttachmentSlots.WeaponRight", name: "phone_on" },
    { step: "prop", at: 6, unequip: "AttachmentSlots.WeaponRight", name: "phone_off" },
    { step: "prop", at: 0.2, equip: "Items.crowd_shard_a" },
    { step: "anim", track: 0, start: 0, length: 3 },
  ];
  const ev = core.propEvents(steps);
  check(ev.length === 3 && ev[0].at === 0.2 && ev[0].name === "item_on" && ev[0].equip.slot === core.DefaultSlot, `propEvents: 3, sorted, defaults filled (${JSON.stringify(ev.map((e) => [e.at, e.name]))})`);
  const tail = core.propEvents(steps, 1, 5);
  check(tail.length === 1 && Math.abs(tail[0].at - 0.5) < 1e-9, `propEvents from 1 to 5 s: the one at 1.5 s, at 0.5 s (${JSON.stringify(tail)})`);

  // 3. Written into a copy of a clip with no events, read back.
  const copy = path.join(scratch, "phone_ws_v.anims");
  fs.copyFileSync(anims("phone_ws_v"), copy);
  // The project's clip may carry events by now (PS3 applied there): the copy starts from none.
  await core.writeClipEvents(bridge, copy, { phone_ws_v: [] });
  check((await core.readClipEvents(bridge, copy, "phone_ws_v")).length === 0, "the copy starts with no item events");
  await core.writeClipEvents(bridge, copy, { phone_ws_v: ev });
  const back = await core.readClipEvents(bridge, copy, "phone_ws_v");
  check(back.length === 3, `3 events read back (${back.length})`);
  check(JSON.stringify(back.map((e) => [Math.round(e.at * 30), e.name, e.equip?.item ?? null, e.equip?.slot ?? e.unequip])) === JSON.stringify([[6, "item_on", "Items.crowd_shard_a", core.DefaultSlot], [45, "phone_on", "Items.crowd_cellphone", "AttachmentSlots.WeaponRight"], [180, "phone_off", null, "AttachmentSlots.WeaponRight"]]), `each at its frame with its item and slot (${JSON.stringify(back)})`);

  // 4. Written again: replaced, not added; then none.
  await core.writeClipEvents(bridge, copy, { phone_ws_v: ev.slice(1, 2) });
  check((await core.readClipEvents(bridge, copy, "phone_ws_v")).length === 1, "written again with one: one");
  await core.writeClipEvents(bridge, copy, { phone_ws_v: [] });
  check((await core.readClipEvents(bridge, copy, "phone_ws_v")).length === 0, "written with none: none");

  // 5. The motion untouched by the round trip: the clip's duration the same as the original's.
  const dur = async (f) => {
    const { doc } = await bridge.request("cr2w.open", { file: f });
    try {
      return (await bridge.request("cr2w.getNode", { doc, path: "animations.0.Data.animation.Data.duration" })).value;
    } finally {
      await bridge.request("cr2w.close", { doc });
    }
  };
  check((await dur(copy)) === (await dur(anims("phone_ws_v"))), "the clip's duration unchanged");

  // 6. Apply: editClip on a copy of the project, phone_ws_v's own steps with an Equip and an Unequip added.
  const proj = path.join(scratch, "PhoneProbe");
  fs.cpSync(probe, proj, { recursive: true, filter: (f) => !/[\\/](packed|\.git)([\\/]|$)/.test(f) });
  const project = core.projectAt(proj);
  const made = core.madeClips(project).find((m) => m.name === "phone_ws_v");
  // The clip's own steps as the owner left them, without its end marker, loop or freeze (they change as the owner
  // edits: on 2026-12-06 the clip ended at 3.70 s), so the marks at 3.2 s and 9 s both fall inside it.
  const own = (made.edits ?? [])
    .filter((s) => s.step !== "prop" && s.step !== "end")
    .map((s) => (s.step === "anim" ? (({ loop, loopBlend, freeze, ...rest }) => rest)(s) : s));
  const applySteps = [...own, { step: "prop", at: 3.2, equip: "Items.crowd_cellphone", slot: "AttachmentSlots.WeaponRight", name: "phone_on" }, { step: "prop", at: 3.5, unequip: "AttachmentSlots.WeaponRight", name: "phone_off" }];
  const t0 = Date.now();
  const r = await core.editClip(bridge, project, "phone_ws_v", applySteps, { cacheDir: path.join(os.tmpdir(), "anim-core-check-v"), set: made.set });
  const applied = await core.readClipEvents(bridge, path.join(project.archiveDir, ...made.set.split("\\")), "phone_ws_v");
  check(applied.length === 2 && applied[0].equip?.item === "Items.crowd_cellphone" && Math.round(applied[0].at * 30) === 96 && applied[1].unequip === "AttachmentSlots.WeaponRight" && Math.round(applied[1].at * 30) === 105, `Apply wrote both into the clip, at frames 96 and 105 (${JSON.stringify(applied)}; ${Math.round((Date.now() - t0) / 1000)} s)`);
  check(r.report.steps.some((s) => s.step === "prop" && /2 item events/.test(s.did)), `the report says so (${r.report.steps.find((s) => s.step === "prop")?.did})`);
  check(core.recordOf(project, "phone_ws_v", made.set)?.edits?.filter((s) => s.step === "prop").length === 2, "the record keeps the two marks");

  // 7. Freeze (the owner, 2026-12-06): the last animation block frozen; the clip ends with it, and <name>_loop is its
  // last pose held still, with no item events of its own (the phone stays in the hand).
  const blocks = own.filter((s) => s.step === "anim");
  const last = blocks.reduce((a, s) => (s.start > a.start ? s : a), blocks[0]);
  const frozenSteps = [...own.map((s) => (s === last ? { ...s, freeze: true } : s)), { step: "prop", at: 1, equip: "Items.crowd_cellphone", slot: "AttachmentSlots.WeaponRight" }];
  const fr = await core.editClip(bridge, project, "phone_ws_v", frozenSteps, { cacheDir: path.join(os.tmpdir(), "anim-core-check-v"), set: made.set });
  const setFile = path.join(project.archiveDir, ...made.set.split("\\"));
  const rec = core.recordOf(project, "phone_ws_v", made.set);
  check(rec?.anim?.loopClip === "phone_ws_v_loop", `the record names the hold (${rec?.anim?.loopClip})`);
  check(fr.report.steps.some((s) => s.step === "loop" && /held still/.test(s.did)), `the report says the pose is held (${fr.report.steps.filter((s) => s.step === "loop").map((s) => s.did).join("; ")})`);
  // The set as the game has it, exported back to a .glb.
  const rawOut = path.join(scratch, "frozen-raw");
  await bridge.request("project.export", { file: setFile, archiveDir: project.archiveDir, rawDir: rawOut, options: {} });
  const tmpGlb = path.join(rawOut, ...made.set.split("\\")).replace(/\.anims$/i, ".anims.glb");
  const clipNames = fs.existsSync(tmpGlb) ? (core.readGlb(fs.readFileSync(tmpGlb)).json.animations ?? []).map((a) => a.name) : [];
  check(clipNames.includes("phone_ws_v") && clipNames.includes("phone_ws_v_loop"), `the set has the clip and its hold (${clipNames.join(", ") || "no export"})`);
  const hold = core.framesOf(core.clipOf(tmpGlb, "phone_ws_v_loop"));
  const main = core.framesOf(core.clipOf(tmpGlb, "phone_ws_v"));
  let still = 0;
  let joined = 0;
  for (const [bone, list] of hold.rot) {
    for (const q of list) still = Math.max(still, core.angleBetween(q, list[0]));
    const m = main.rot.get(bone);
    if (m) joined = Math.max(joined, core.angleBetween(m[m.length - 1], list[0]));
  }
  // The game's own compression of the keys leaves a few hundredths of a degree.
  check(hold.count >= 2 && still < 0.1, `the hold is one pose, still (${hold.count} frames, ${still.toExponential(1)}° apart at most)`);
  check(joined < 0.5, `and it is the clip's last pose (${joined.toFixed(3)}° apart at most)`);
  // The game takes a workspot's items away between animations (the owner, 2026-12-06): the hold puts the phone back.
  const holdEvents = await core.readClipEvents(bridge, setFile, "phone_ws_v_loop");
  check(holdEvents.length === 1 && holdEvents[0].at === 0 && holdEvents[0].equip?.item === "Items.crowd_cellphone", `the hold puts the phone back in the hand at its start (${JSON.stringify(holdEvents)})`);
  check(core.heldEvents([{ step: "prop", at: 1, equip: "Items.a" }, { step: "prop", at: 2, unequip: "AttachmentSlots.WeaponRight" }, { step: "prop", at: 3, equip: "Items.b", slot: "AttachmentSlots.WeaponLeft" }], 2.5).length === 0 && core.heldEvents([{ step: "prop", at: 1, equip: "Items.a" }, { step: "prop", at: 3, equip: "Items.b", slot: "AttachmentSlots.WeaponLeft" }], 4).length === 2, "heldEvents: an unequipped slot is not put back; two held slots both are");
  check((await core.readClipEvents(bridge, setFile, "phone_ws_v")).some((e) => e.equip), "the clip itself still puts the phone in the hand");
} finally {
  await b.stop?.();
  fs.rmSync(scratch, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
