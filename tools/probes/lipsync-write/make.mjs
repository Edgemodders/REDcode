// Lip Sync L2 write probe (REDcode #51): one made line written as the game's lip sync .anims, then read back.
// The line is an EDGEwave take already on disk (its WAV and its letter timings), so no service is called.
// 1. A game lip sync clip on the same head rig is exported as the template: its joints, channels and extras.
// 2. speechClip turns the letter timings into the mouth's LipsyncPoseOutput tracks; each gets its
//    AnimOverrideWeight (its negative, as in every game clip), and the envelopes the game's clips carry
//    (lipSyncEnvelope, muzzleLips, jaliJaw, lowerFace) are made from when the line is spoken.
// 3. The template's joints are held still for the line's length (WolvenKit takes a clip's length from its channels),
//    every other track is held at 0, and the clip is named f_<hex> of a made string id.
// 4. REDbridge's project.import writes a new set on the head's rig; the set is exported again and its tracks compared.
// Usage: node tools/probes/lipsync-write/make.mjs <take.timings.json> <project folder> [set path] [rig] [hex id] [female|male]
// ("" for a default). Without a hex id the clip gets a stand-in id, which the game gives no lips (P-line try 1).
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";

const require = createRequire(import.meta.url);
const core = require("../../../packages/lipsync-core/scripts/bridge.cjs");
const anim = require("../../../packages/anim-core/dist/index.cjs");

const [takeFile, projectDir] = process.argv.slice(2, 4);
if (!takeFile || !projectDir) throw new Error("Usage: make.mjs <take.timings.json> <project folder> [set path] [rig]");
const setPath = process.argv[4] || "lipsyncprobe\\lipsync\\en-us\\judy.anims";
// process.argv[5], the rig: not read yet; the template's head rig (Judy's) is used.
const templateSet = "base\\localization\\en-us\\lipsync\\base\\media\\finalboards\\scenes\\fb_judy_nomads_hut\\judy.anims";
const templateClip = "f_18D9A0303A4EA004";

// ---- The take: words, timings, the WAV's length.
const take = JSON.parse(fs.readFileSync(takeFile, "utf8"));
const wavFile = takeFile.replace(/\.timings\.json$/, ".wav");
const wav = fs.readFileSync(wavFile);
function wavSeconds(b) {
  let at = 12;
  let fmt;
  while (at + 8 <= b.length) {
    const id = b.toString("latin1", at, at + 4);
    const size = b.readUInt32LE(at + 4);
    if (id === "fmt ") fmt = { channels: b.readUInt16LE(at + 10), rate: b.readUInt32LE(at + 12), bits: b.readUInt16LE(at + 22) };
    if (id === "data" && fmt) return size / (fmt.rate * fmt.channels * (fmt.bits / 8));
    at += 8 + size + (size % 2);
  }
  throw new Error(`${wavFile}: no data chunk`);
}
const seconds = wavSeconds(wav);

// ---- A made string id: FNV-1a 64 of the words, as a stand-in until the line has a real one (EDGEquest's or L2's).
function fnv1a64(text) {
  let h = 0xcbf29ce484222325n;
  for (const byte of Buffer.from(text, "utf8")) {
    h ^= BigInt(byte);
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return h;
}
// A registered line's id given as hex (the game plays lips only for a registered line: P-line, 2026-12-12).
const given = process.argv[6];
const stringId = given ? BigInt(`0x${given}`) : fnv1a64(`redcode-made-line:${take.text}`);
const hex = stringId.toString(16).toUpperCase().padStart(16, "0");
const clipName = `${process.argv[7] === "male" ? "m" : "f"}_${hex}`;

// ---- The made clip's tracks.
const made = core.speechClip(take.timings, { name: clipName, seconds });
const spoken = made.events.filter((e) => e.end > e.start);
const talkFrom = Math.max(0, Math.min(...spoken.map((e) => e.start)) - 0.15);
const talkTo = Math.min(seconds, Math.max(...spoken.map((e) => e.end)) + 0.1);
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const envelope = (t, ramp = 0.25) => ease((t - (talkFrom - ramp)) / ramp) * (1 - ease((t - talkTo) / ramp));
const sampled = (fn, step = 1 / 30) => {
  const keys = [];
  for (let t = 0; t <= seconds + 1e-6; t += step) keys.push(+t.toFixed(4), +fn(t).toFixed(5));
  if (keys[keys.length - 2] < seconds - 1e-4) keys.push(+seconds.toFixed(4), +fn(seconds).toFixed(5));
  return keys;
};
const tracks = new Map(); // name -> flat [t, v, ...]
for (const t of made.tracks) {
  tracks.set(t.name, t.keys);
  const pose = t.name.replace(/LipsyncPoseOutput$/, "");
  tracks.set(`${pose}AnimOverrideWeight`, t.keys.map((v, i) => (i % 2 ? +(-v).toFixed(5) : v)));
}
const jaw = made.tracks.find((t) => t.name === "jaw_mid_openLipsyncPoseOutput");
tracks.set("lipSyncEnvelope", sampled((t) => envelope(t)));
tracks.set("muzzleLips", sampled((t) => envelope(t)));
tracks.set("lowerFace", sampled((t) => 0.35 * envelope(t)));
if (jaw) tracks.set("jaliJaw", sampled((t) => 0.85 * core.sampleTrack(jaw, t)));

const { client, call } = await core.startBridge();
try {
  // ---- 1. The template.
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "lipsync-make-"));
  const tArchive = path.join(work, "archive");
  const tRaw = path.join(work, "raw");
  const tFile = path.join(tArchive, templateSet);
  fs.mkdirSync(path.dirname(tFile), { recursive: true });
  fs.mkdirSync(tRaw, { recursive: true });
  await call("archive.extract", { path: templateSet, outFile: tFile });
  const ex = await call("project.export", { file: tFile, archiveDir: tArchive, rawDir: tRaw, options: { animations: [templateClip] } });
  const tGlb = path.join(tRaw, ex.written[0]);
  const names = anim.readGlbHead(tGlb).json.skins.find((s) => Array.isArray(s?.extras?.trackNames)).extras.trackNames;
  const rig = anim.readGlbHead(tGlb).json.skins.find((s) => s?.extras?.rigPath)?.extras?.rigPath;
  const one = anim.clipOf(tGlb, templateClip);
  const json = one.json;
  const a = json.animations[0];

  // ---- 2 and 3. Extras: our keys, every other track held at 0.
  const index = new Map(names.map((n, i) => [n, i]));
  const unknown = [...tracks.keys()].filter((n) => !index.has(n));
  const trackKeys = [];
  for (const [name, keys] of tracks) {
    const i = index.get(name);
    if (i === undefined) continue;
    for (let k = 0; k < keys.length; k += 2) trackKeys.push({ trackIndex: i, time: keys[k], value: keys[k + 1] });
  }
  // The buffer keeps keys on the game's 30 frames a second, and speechClip keys at 60: every track is sampled on
  // the game's frames, keeping a frame only where the value changes, so the game reads what was meant.
  {
    const frames = Math.round(seconds * 30);
    const byTrack = new Map();
    for (const k of trackKeys) {
      let list = byTrack.get(k.trackIndex);
      if (!list) byTrack.set(k.trackIndex, (list = []));
      list.push(k.time, k.value);
    }
    trackKeys.length = 0;
    for (const [i, flat] of byTrack) {
      const track = { keys: flat };
      const values = Array.from({ length: frames + 1 }, (_, f) => +core.sampleTrack(track, Math.min(seconds, f / 30)).toFixed(5));
      values.forEach((v, f) => {
        const same = f > 0 && f < frames && v === values[f - 1] && v === values[f + 1];
        if (!same) trackKeys.push({ trackIndex: i, time: +Math.min(seconds, f / 30).toFixed(4), value: v });
      });
    }
  }
  const keyed = new Set(trackKeys.map((k) => k.trackIndex));
  const constTrackKeys = names.map((_, i) => i).filter((i) => !keyed.has(i)).map((i) => ({ trackIndex: i, time: 0, value: 0 }));
  a.name = clipName;
  a.extras = { ...a.extras, trackKeys, constTrackKeys, animEvents: null };

  // The joints held still: each sampler keeps its first value; the moving ones get a second key at the end.
  const parts = [one.bin];
  let length = one.bin.length;
  const addFloats = (values, type) => {
    const pad = (4 - (length % 4)) % 4;
    if (pad) { parts.push(Buffer.alloc(pad)); length += pad; }
    const buf = Buffer.alloc(values.length * 4);
    values.forEach((v, i) => buf.writeFloatLE(v, i * 4));
    json.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: buf.length });
    parts.push(buf);
    length += buf.length;
    const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type];
    const acc = { bufferView: json.bufferViews.length - 1, componentType: 5126, count: values.length / n, type };
    if (type === "SCALAR") Object.assign(acc, { min: [Math.min(...values)], max: [Math.max(...values)] });
    json.accessors.push(acc);
    return json.accessors.length - 1;
  };
  let lengthened = 0;
  for (const s of a.samplers) {
    if ((s.interpolation ?? "LINEAR") === "STEP") continue;
    const first = anim.readAccessor(one, s.output)[0];
    const type = json.accessors[s.output].type;
    s.input = addFloats([0, seconds], "SCALAR");
    s.output = addFloats([...first, ...first], type);
    lengthened++;
  }
  json.buffers = [{ byteLength: length }];
  const glb = anim.writeGlb(json, Buffer.concat(parts));

  // ---- 4. Into the project, a new set on the head's rig.
  const archiveDir = path.join(projectDir, "source", "archive");
  const rawDir = path.join(projectDir, "source", "raw");
  const rawGlb = path.join(rawDir, `${setPath}.glb`);
  fs.mkdirSync(path.dirname(rawGlb), { recursive: true });
  fs.writeFileSync(rawGlb, glb);
  const exists = fs.existsSync(path.join(archiveDir, setPath));
  const r = await call("project.import", { file: rawGlb, rawDir, archiveDir, keep: exists, rig: exists ? null : rig });
  if (!r?.ok) throw new Error(`import failed: ${JSON.stringify(r).slice(0, 800)}`);
  const setFile = path.join(archiveDir, setPath);
  const wavOut = path.join(rawDir, path.dirname(setPath), `${clipName}.wav`);
  fs.copyFileSync(wavFile, wavOut);

  // ---- Read back.
  const back = await call("project.export", { file: setFile, archiveDir, rawDir: path.join(work, "back"), options: { animations: [clipName] } });
  const bGlb = path.join(work, "back", back.written[0]);
  const bj = anim.clipOf(bGlb, clipName).json.animations[0];
  const bk = bj.extras.trackKeys;
  const info = await call("anims.info", { files: [setFile] }).then((x) => x?.items?.[0]).catch((e) => ({ error: String(e) }));
  const sample = (list, i, t) => {
    const ks = list.filter((k) => k.trackIndex === i).sort((x, y) => x.time - y.time);
    if (!ks.length) return 0;
    if (t <= ks[0].time) return ks[0].value;
    for (let k = 1; k < ks.length; k++) if (t <= ks[k].time) return ks[k - 1].value + ((ks[k].value - ks[k - 1].value) * (t - ks[k - 1].time)) / (ks[k].time - ks[k - 1].time || 1);
    return ks[ks.length - 1].value;
  };
  let worst = { d: 0, track: "", t: 0 };
  for (const i of keyed) for (let t = 0; t <= seconds; t += 1 / 30) {
    const d = Math.abs(sample(trackKeys, i, t) - sample(bk, i, t));
    if (d > worst.d) worst = { d, track: names[i], t: +t.toFixed(3) };
  }
  console.log(JSON.stringify({
    text: take.text, stringId: stringId.toString(), hex, clip: clipName, seconds: +seconds.toFixed(4), ms: Math.round(seconds * 1000),
    rig, set: setPath, setFile, wav: wavOut, glb: rawGlb,
    import: { from: r.anims?.from, added: r.anims?.added, updated: r.anims?.updated, skipped: r.anims?.skipped, notes: r.anims?.notes },
    written: { tracks: keyed.size, keys: trackKeys.length, unknownTracks: unknown, channelsLengthened: lengthened },
    readBack: { keys: bk.length, const: bj.extras.constTrackKeys.length, tracks: new Set(bk.map((k) => k.trackIndex)).size, worstDifference: worst },
    info: info?.clips ? info.clips.map((c) => ({ name: c.name, seconds: c.duration ?? c.seconds, frames: c.frames ?? c.numFrames, type: c.type ?? c.animationType })) : info,
  }, null, 1));
} finally {
  client.stop();
}
