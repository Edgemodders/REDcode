// Check of made lines into the game (docs/design/made-lines.md, W1), against the game through REDbridge, with no
// service called: EDGEwave takes already on disk are written into a scratch project, then read back.
// 1. A line with REDcode's own id: the set, the record, the WAV, the registration (subtitles, map, .xl).
// 2. A line with the caller's id on another speaker (a man's head): its own set on its own rig, not registered.
// 3. The first line again: the same clip replaced, not added; the registration still has one entry.
// 4. Read back: each clip's keys as written, its length the WAV's, the subtitle file's entry.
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
