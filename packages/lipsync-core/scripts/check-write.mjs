// Check of made lines into the game (docs/design/made-lines.md, W1), against the game through REDbridge, with no
// service called: EDGEwave takes already on disk are written into a scratch project, then read back.
// 1. A line with REDcode's own id: the set, the record, the WAV, the registration (subtitles, map, .xl).
// 2. A line with the caller's id on another speaker (a man's head): its own set on its own rig, not registered.
// 3. The first line again: the same clip replaced, not added; the registration still has one entry.
// 4. Read back: each clip's keys as written, its length the WAV's, the subtitle file's entry.
// 6. The voice (W2), with a stand-in for EDGEwave's Wwise: the .wem beside the set, listed in the voice-over map;
//    kept for the same WAV, dropped for another take, and given to a line written without one.
// 7. Lips from the voice (W4), with made-up ones for Audio2Face's: written into a line of the project and taken out.
// Usage (after npm run build --workspace packages/lipsync-core and the extension's build):
//   node scripts/check-write.mjs [<woman's take.timings.json>] [<man's take.timings.json>]
// Without takes it uses EDGEwave's under %LOCALAPPDATA%\EDGEwave\lines (judy's, then panam's as a woman's).
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";

const require = createRequire(import.meta.url);
const core = require("./bridge.cjs");

const failed = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed.push(what);
};

const linesRoot = path.join(process.env.LOCALAPPDATA ?? "", "EDGEwave", "lines");
const firstTake = (who) => {
  const dir = path.join(linesRoot, who);
  const f = fs.existsSync(dir) && fs.readdirSync(dir).find((n) => n.endsWith(".timings.json"));
  return f ? path.join(dir, f) : undefined;
};
const takeA = process.argv[2] || firstTake("judy");
const takeB = process.argv[3] || firstTake("panam");
if (!takeA || !takeB) throw new Error("Give two takes (<name>.timings.json with <name>.wav beside), or have EDGEwave's judy and panam takes.");

/** A .glb's JSON chunk: the float tracks are in its animations' extras. */
const glbJson = (file) => {
  const b = fs.readFileSync(file);
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8"));
};

const project = fs.mkdtempSync(path.join(os.tmpdir(), "redcode-made-lines-"));
fs.writeFileSync(path.join(project, "CheckLines.cpmodproj"), "");
fs.mkdirSync(path.join(project, "source", "archive"), { recursive: true });
console.log(`project ${project}`);

const { client, call } = await core.startBridge();
try {
  const t0 = Date.now();
  // ---- 1.
  const a = await core.writeLine(call, { take: takeA, speaker: "judy", project });
  console.log(JSON.stringify({ ...a, import: a.import }, null, 1));
  check(a.set === "checklines\\lipsync\\en-us\\judy.anims", `the set is one per speaker and language: ${a.set}`);
  check(fs.existsSync(a.setFile), "the set is in the project");
  check(/^f_[0-9A-F]{16}$/.test(a.clip) && a.clip.slice(2) === a.hex && BigInt(a.stringId) < 2n ** 63n, `the clip is f_<hex> of a made id below 2^63: ${a.clip}`);
  check(a.stringId === core.madeStringId("checklines", "judy", JSON.parse(fs.readFileSync(takeA, "utf8")).text), "the made id is the same each time for the same line");
  check(a.registered === "redcode" && !!a.registration, "REDcode registers the line whose id it made");
  check(fs.existsSync(a.record) && fs.existsSync(a.wav), "the record and the WAV are beside the set's .glb");
  const rec = JSON.parse(fs.readFileSync(a.record, "utf8"));
  check(rec.redcode === "made-line" && rec.clip === a.clip && rec.timings?.characters?.length > 0 && rec.text === a.text, "the record has the words, the timings and the clip");
  check(!/\[/.test(a.text), `the subtitle has no directions: "${a.text}"`);
  const xl = fs.readFileSync(path.join(project, "source", "resources", "checklines_lines.archive.xl"), "utf8");
  check(xl.includes("subtitles:\n    en-us: checklines\\lipsync\\en-us\\subtitlemap.json") && !xl.includes("vomaps"), "the .xl lists the subtitle map, and no voice-over map without a .wem");
  const subsFile = path.join(project, "source", "archive", ...a.registration.subtitles.split("\\"));
  const subs = JSON.parse((await call("cr2w.fileToJson", { file: subsFile })).json).Data.RootChunk.root.Data.entries;
  check(subs.length === 1 && String(subs[0].stringId) === a.stringId && subs[0].femaleVariant === a.text, "the subtitle file has the line by its id");
  const map = JSON.parse((await call("cr2w.fileToJson", { file: path.join(project, "source", "archive", ...a.registration.subtitleMap.split("\\")) })).json).Data.RootChunk.root.Data.entries;
  check(map.length === 1 && map[0].subtitleFile.DepotPath.$value === a.registration.subtitles, "the subtitle map names the subtitle file");

  // ---- 2.
  const b = await core.writeLine(call, { take: takeB, speaker: "jackie", gender: "male", stringId: "0x1BDF0216222EF000", project });
  check(b.clip === "m_1BDF0216222EF000" && b.stringId === "2008326252916568064", `the caller's hex id names the clip: ${b.clip}`);
  check(b.registered === "caller" && !b.registration, "a line with the caller's id is the caller's to register");
  check(/jackie/.test(b.rig ?? "") && /judy/.test(a.rig ?? ""), `each set is on its speaker's head: ${a.rig}, ${b.rig}`);

  // ---- 3.
  const a2 = await core.writeLine(call, { take: takeA, speaker: "judy", project });
  check(a2.clip === a.clip, "the same line again keeps its clip");
  const subs2 = JSON.parse((await call("cr2w.fileToJson", { file: subsFile })).json).Data.RootChunk.root.Data.entries;
  check(subs2.length === 1, "the registration still has one entry");
  check(core.madeLines(project).length === 2, "two made lines are recorded");

  // ---- 4.
  for (const w of [a2, b]) {
    const back = fs.mkdtempSync(path.join(os.tmpdir(), "redcode-made-back-"));
    const ex = await call("project.export", { file: w.setFile, archiveDir: path.join(project, "source", "archive"), rawDir: back, options: { animations: [w.clip] } });
    const j = glbJson(path.join(back, ex.written[0]));
    const clips = (j.animations ?? []).map((x) => x.name);
    check(clips.length === 1 && clips[0] === w.clip, `${w.set} gives back ${clips.join(", ") || "nothing"}`);
    const info = JSON.parse((await call("cr2w.fileToJson", { file: w.setFile })).json).Data.RootChunk.animations ?? [];
    check(info.length === 1, `${w.set} holds ${info.length} clip (the line written again replaced, not added)`);
    const keys = j.animations[0].extras.trackKeys;
    const duration = info[0]?.Data?.animation?.Data?.duration;
    const rk = JSON.parse(fs.readFileSync(w.record, "utf8"));
    check(keys.length > 500 && Math.abs(duration - w.seconds) < 0.05, `${w.clip}: ${keys.length} keys, ${duration?.toFixed(3)} s against the WAV's ${w.seconds} s (${rk.text.slice(0, 40)})`);
    fs.rmSync(back, { recursive: true, force: true });
  }
  // ---- 5. A set another tool names, holding one line: REDnode's try set, filled by one speaker then another.
  const trySet = "mod\\rednode\\try\\try_1.anims";
  const t1 = await core.writeLine(call, { take: takeA, speaker: "judy", project, set: trySet, fresh: true, stringId: "0x686EAD16975BECB6", register: false });
  const t2 = await core.writeLine(call, { take: takeB, speaker: "jackie", project, set: trySet, fresh: true, stringId: "0x686EAD16975BECB6", register: false });
  check(t1.set === trySet && t2.set === trySet && t2.clip === "f_686EAD16975BECB6" && t2.registered === "caller", `a named set takes the try id's clip: ${t2.set} ${t2.clip}`);
  const tryClips = JSON.parse((await call("cr2w.fileToJson", { file: t2.setFile })).json).Data.RootChunk;
  check((tryClips.animations ?? []).length === 1 && /jackie/.test(t2.rig ?? ""), `a fresh set holds the one line, on the last speaker's head (${t2.rig})`);
  check(!fs.existsSync(t1.record) && fs.existsSync(t2.record), "the line it held before has no record left");
  check(core.madeLines(project).length === 2, "a set outside the mod's lip sync folder is not in the registration's lines");

  // ---- 6.
  const asked = [];
  const makeWem = async (o) => {
    asked.push(o);
    const file = path.join(o.project, "source", "archive", ...o.gamePath.split("\\"));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `stand-in for ${path.basename(o.take)}`);
    return { file };
  };
  const archive = path.join(project, "source", "archive");
  const vomap = path.join(archive, "checklines", "lipsync", "en-us", "voiceovermap.json");
  const place = `checklines\\lipsync\\en-us\\vo\\judy_${a.clip}.wem`.toLowerCase();
  check(a2.wem.at === place && !!a2.wem.none && !fs.existsSync(vomap), `without EDGEwave the answer says where a .wem belongs: ${a2.wem.at}`);
  const no = await core.voiceLine(call, project, a2.record, async () => ({ reason: "Wwise was not found." }));
  check(no.none === "Wwise was not found." && !JSON.parse(fs.readFileSync(a2.record, "utf8")).wem, "a refusal comes back in its own words, and the line stays as it was");
  const v = await core.voiceLine(call, project, a2.record, makeWem);
  const readMap = async () => JSON.parse((await call("cr2w.fileToJson", { file: vomap })).json).Data.RootChunk.root.Data.entries;
  const entries = await readMap();
  check(v.gamePath === place && fs.existsSync(v.file) && JSON.parse(fs.readFileSync(a2.record, "utf8")).wem.gamePath === place, "a line written without one gets its .wem, and its record names it");
  check(entries.length === 1 && String(entries[0].stringId) === a.stringId && entries[0].femaleResPath.DepotPath.$value === place && entries[0].maleResPath.DepotPath.$value === place, "the voice-over map lists it for both");
  check(fs.readFileSync(path.join(project, "source", "resources", "checklines_lines.archive.xl"), "utf8").includes("vomaps:\n    en-us: checklines\\lipsync\\en-us\\voiceovermap.json"), "the .xl lists the voice-over map");
  await core.voiceLine(call, project, a2.record, makeWem);
  const a3 = await core.writeLine(call, { take: takeA, speaker: "judy", project });
  check(asked.length === 1 && a3.wem.gamePath === place, "the same take again keeps its .wem and asks nobody");
  // Another take of the same words: the WAV's samples differ.
  const other = path.join(project, "other");
  fs.mkdirSync(other);
  fs.copyFileSync(takeA, path.join(other, "t-2.timings.json"));
  const wavBytes = fs.readFileSync(takeA.replace(/\.timings\.json$/i, ".wav"));
  wavBytes[wavBytes.length - 1] ^= 1;
  fs.writeFileSync(path.join(other, "t-2.wav"), wavBytes);
  const a4 = await core.writeLine(call, { take: path.join(other, "t-2.timings.json"), speaker: "judy", project });
  check(a4.clip === a.clip && !a4.wem.gamePath && !fs.existsSync(v.file) && !fs.existsSync(vomap), "another take without EDGEwave drops the earlier take's .wem and its map");
  const a5 = await core.writeLine(call, { take: takeA, speaker: "judy", project, makeWem });
  check(a5.wem.gamePath === place && asked.length === 2 && (await readMap()).length === 1, "another take with EDGEwave makes its own");
  // ---- 7.
  const keysOf = async (w) => {
    const back = fs.mkdtempSync(path.join(os.tmpdir(), "redcode-made-back-"));
    const ex = await call("project.export", { file: w.setFile, archiveDir: archive, rawDir: back, options: { animations: [w.clip] } });
    const j = glbJson(path.join(back, ex.written[0]));
    fs.rmSync(back, { recursive: true, force: true });
    const names = j.skins.find((s) => s.extras?.trackNames).extras.trackNames;
    return (track) => j.animations[0].extras.trackKeys.filter((k) => k.trackIndex === names.indexOf(track)).map((k) => k.value);
  };
  const before = JSON.parse(fs.readFileSync(a5.record, "utf8"));
  const wave = Array.from({ length: Math.floor(a5.seconds * 30) + 1 }, (_, f) => [f / 30, f % 10 < 5 ? 0.25 : 0.05]).flat();
  const own = { model: "made-up", clip: { ...core.madeClip(before), tracks: [{ name: "jaw_mid_openLipsyncPoseOutput", group: "lipsync", part: "jaw", keys: wave, min: 0, max: 0.25 }] } };
  const v1 = await core.lipsOfLine(call, project, a5.record, own);
  const r1 = JSON.parse(fs.readFileSync(v1.record, "utf8"));
  const k1 = await keysOf(v1);
  check(v1.clip === a5.clip && v1.set === a5.set && v1.stringId === a5.stringId && v1.registered === "redcode" && v1.wem.gamePath === place && asked.length === 2, "other lips keep the line's id, set, registration and .wem");
  check(r1.take === before.take && r1.text === before.text && r1.sent === before.sent && r1.lips?.model === "made-up" && Object.keys(r1.lips.poses).join() === "jaw_mid_open", "its record keeps the take and has the lips");
  check(Math.abs(Math.max(...k1("jaw_mid_openLipsyncPoseOutput")) - 0.25) < 0.01 && Math.abs(Math.min(...k1("jaw_mid_openAnimOverrideWeight")) + 0.25) < 0.01 && Math.max(...k1("lipSyncEnvelope")) > 0.99 && !k1("lips_together_upLipsyncPoseOutput").some((x) => x > 0.01), "the set has those lips alone, with their override and the line's envelope");
  check(Math.abs(core.sampleTrack(core.madeClip(r1).tracks[0], 0.1) - 0.25) < 0.01, "the record shows them again");
  const v2 = await core.lipsOfLine(call, project, v1.record);
  const k2 = await keysOf(v2);
  check(!JSON.parse(fs.readFileSync(v2.record, "utf8")).lips && Math.max(...k2("lips_together_upLipsyncPoseOutput")) > 0.3 && v2.clip === a5.clip, "without lips the line has the letters' again");
  check((await readMap()).length === 1 && core.madeLines(project).length === 2, "the project still has the same lines");
  // Changes by hand (W5) over those lips.
  const half = [{ kind: "strength", on: ["jaw"], from: 0, to: 0.6, amount: 0 }];
  const e1 = await core.lipsOfLine(call, project, v2.record, own, half);
  const x1 = JSON.parse(fs.readFileSync(e1.record, "utf8"));
  const jaw1 = (await keysOf(e1))("jaw_mid_openLipsyncPoseOutput");
  check(jaw1[0] === 0 && Math.abs(Math.max(...jaw1) - 0.25) < 0.01 && JSON.stringify(x1.edits) === JSON.stringify(half) && Math.abs(core.sampleTrack(core.madeClip(x1).tracks[0], 0.1) - 0.25) < 0.01, "a change by hand is in the set, and its record keeps the lips without it, beside it");
  const e2 = await core.lipsOfLine(call, project, e1.record, own);
  check(JSON.stringify(JSON.parse(fs.readFileSync(e2.record, "utf8")).edits) === JSON.stringify(half), "the same lips written again keep it");
  const e3 = await core.lipsOfLine(call, project, e2.record);
  check(!JSON.parse(fs.readFileSync(e3.record, "utf8")).edits, "other lips do not take it over");
  const stray = await core.lipsOfLine(call, project, path.join(other, "t-2.timings.json")).then(() => undefined, (e) => e.message);
  check(/not a made line's record/.test(stray ?? ""), `another file is refused: ${stray}`);

  // A record from elsewhere cannot send a write or a delete outside the project.
  const bad = path.join(other, `${a.clip}.json`);
  fs.copyFileSync(a5.wav, path.join(other, `${a.clip}.wav`));
  fs.writeFileSync(bad, JSON.stringify({ ...JSON.parse(fs.readFileSync(a5.record, "utf8")), set: "..\\..\\x\\judy.anims" }));
  const refused = await core.voiceLine(call, project, bad, makeWem).then(() => undefined, (e) => e.message);
  check(/not a set's game path/.test(refused ?? "") && asked.length === 2, `a record naming a set outside the project is refused: ${refused}`);
  const refused2 = await core.lipsOfLine(call, project, bad, own).then(() => undefined, (e) => e.message);
  check(/not a set REDcode/.test(refused2 ?? ""), `and so are other lips for it: ${refused2}`);

  console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s`);
} finally {
  client.stop();
}
if (failed.length) {
  console.log(`\n${failed.length} failed; the project is kept: ${project}`);
  process.exit(1);
}
fs.rmSync(project, { recursive: true, force: true });
console.log("\nall passed");
