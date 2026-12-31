// Check of lips from a voice (docs/design/made-lines.md, W4), with no Docker and no game: the voice read from a WAV,
// the messages sent, a stand-in Audio2Face on this PC answering them, the lips kept in a line's record, and the download
// and the start with a stand-in for Docker.
// Usage (after npm run build --workspace packages/lipsync-core): node scripts/check-voice.mjs
import { createRequire } from "node:module";
import * as http2 from "node:http2";
import { fakeAddress, fakeDocker } from "./fake-docker.mjs";

const require = createRequire(import.meta.url);
const core = require("../dist/index.cjs");

const failed = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed.push(what);
};
const near = (a, b, by) => Math.abs(a - b) <= by;

// ---- A WAV of a tone, in the forms EDGEwave and others write.
const wavOf = (rate, channels, bits, seconds, tone = 440) => {
  const n = Math.round(rate * seconds);
  const width = bits / 8;
  const data = Buffer.alloc(n * channels * width);
  for (let i = 0; i < n; i++) {
    const v = 0.5 * Math.sin((2 * Math.PI * tone * i) / rate);
    for (let c = 0; c < channels; c++) {
      const at = (i * channels + c) * width;
      if (bits === 32) data.writeFloatLE(v, at);
      else data.writeIntLE(Math.round(v * (2 ** (bits - 1) - 1)), at, width);
    }
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(bits === 32 ? 3 : 1, 20);
  h.writeUInt16LE(channels, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * channels * width, 28);
  h.writeUInt16LE(channels * width, 32);
  h.writeUInt16LE(bits, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
};
const loud = (s) => Math.sqrt(s.reduce((x, v) => x + (v / 32767) ** 2, 0) / s.length);
for (const [rate, channels, bits] of [[16000, 1, 16], [44100, 1, 16], [48000, 2, 24], [48000, 1, 32], [22050, 2, 16]]) {
  const s = core.voiceSamples(wavOf(rate, channels, bits, 1));
  let turns = 0;
  for (let i = 1; i < s.length; i++) if (s[i - 1] < 0 && s[i] >= 0) turns++;
  check(near(s.length, 16000, 1) && near(turns, 440, 2) && near(loud(s), 0.3536, 0.005), `${rate} Hz, ${channels} channel(s), ${bits} bits is the same second and tone at 16 kHz (${s.length}, ${turns} Hz, ${loud(s).toFixed(3)})`);
}
check(loud(core.voiceSamples(wavOf(48000, 1, 16, 1, 12000))) < 0.01, "a tone 16 kHz cannot hold is taken out, not folded into the voice");
let refused;
try {
  core.voiceSamples(Buffer.from("OggS this is not a WAV, but a longer line of text than a header"));
} catch (e) {
  refused = e.message;
}
check(/not a WAV/.test(refused ?? ""), `another kind of file is refused in plain words: ${refused}`);

// ---- A stand-in Audio2Face: it counts the sound it is sent and answers in the form of the real one.
const varint = (n) => {
  const out = [];
  for (; n > 127; n = Math.floor(n / 128)) out.push((n % 128) | 128);
  return Buffer.from([...out, n]);
};
const field = (id, b) => Buffer.concat([varint(id * 8 + 2), varint(b.length), b]);
const float32 = (v) => {
  const b = Buffer.alloc(4);
  b.writeFloatLE(v);
  return b;
};
const float64 = (v) => {
  const b = Buffer.alloc(9);
  b[0] = 9;
  b.writeDoubleLE(v, 1);
  return b;
};
const frameOf = (m) => {
  const h = Buffer.alloc(5);
  h.writeUInt32BE(m.length, 1);
  return Buffer.concat([h, m]);
};
const shapes = ["JawOpen", "MouthClose", "BrowInnerUp", "EyeBlinkLeft", "MouthPressLeft", "MouthPressRight"];
let mode = "speak";
const heard = [];
const server = http2.createServer();
server.on("stream", (stream, headers) => {
  const parts = [];
  stream.on("data", (c) => parts.push(c));
  stream.on("end", () => {
    const all = Buffer.concat(parts);
    const sizes = [];
    for (let at = 0; at < all.length; at += 5 + all.readUInt32BE(at + 1)) sizes.push(all.readUInt32BE(at + 1));
    heard.push({ path: headers[":path"], type: headers["content-type"], sizes });
    if (mode === "refuse") {
      stream.respond({ ":status": 200, "content-type": "application/grpc", "grpc-status": "8", "grpc-message": "all%20streams%20are%20taken" }, { endStream: true });
      return;
    }
    stream.respond({ ":status": 200, "content-type": "application/grpc" }, { waitForTrailers: true });
    stream.on("wantTrailers", () => stream.sendTrailers({ "grpc-status": "0" }));
    if (mode === "fail") {
      stream.end(frameOf(field(4, Buffer.concat([Buffer.from([8, 3]), field(2, Buffer.from("out of memory"))]))));
      return;
    }
    const out = [frameOf(field(1, field(2, Buffer.concat(shapes.map((n) => field(1, Buffer.from(n)))))))];
    // Two seconds at 60 a second: the jaw opens and shuts once a second, the lips press at its start, and MouthClose stays up.
    for (let f = 0; f <= 120; f++) {
      const jaw = 0.5 - 0.5 * Math.cos((2 * Math.PI * f) / 60);
      const press = f % 60 < 6 ? 0.35 : 0.1;
      out.push(frameOf(field(2, field(1, field(1, Buffer.concat([float64(f / 60), field(2, Buffer.concat([jaw, 0.4, 0.3, 0.9, press, press].map(float32)))]))))));
    }
    out.push(frameOf(field(4, Buffer.from([8, 0]))));
    const answer = Buffer.concat(out);
    // In odd pieces, as a network gives them.
    for (let at = 0; at < answer.length; at += 777) stream.write(answer.subarray(at, at + 777));
    stream.end();
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const timings = { characters: [..."mama mia"], starts: [0.1, 0.3, 0.5, 0.7, 0.9, 1.0, 1.2, 1.4], ends: [0.3, 0.5, 0.7, 0.9, 1.0, 1.2, 1.4, 1.7] };
try {
  const samples = core.voiceSamples(wavOf(44100, 1, 16, 2));
  const clip = await core.voiceClip(port, samples, "test");
  const track = (n) => clip.tracks.find((t) => t.name === `${n}LipsyncPoseOutput`);
  check(heard[0].path.endsWith("/ProcessAudioStream") && heard[0].type === "application/grpc" && heard[0].sizes.length === 4 && near(heard[0].sizes[1], 32000, 12), `the voice went out as a header, two seconds of sound and an end (${heard[0].sizes.join(", ")} bytes)`);
  check(near(clip.seconds, 2, 0.01) && track("jaw_mid_open").keys.length === 2 * 61 && near(track("jaw_mid_open").keys[2], 1 / 30, 1e-6), "the clip is as long as the voice, on the game's 30 frames a second");
  check(near(core.sampleTrack(track("jaw_mid_open"), 0.5), track("jaw_mid_open").max, 0.001) && core.sampleTrack(track("jaw_mid_open"), 1) < 0.01, "the jaw follows the answer's own");
  check(near(core.sampleTrack(track("lips_together_up"), 1), 1, 0.02), `closed lips close whole (${core.sampleTrack(track("lips_together_up"), 1).toFixed(2)})`);
  check(core.sampleTrack(track("lips_together_up"), 0.5) < 0.01, "and are open again while the jaw is, though MouthClose is up");
  check(clip.tracks.some((t) => /brows/.test(t.name)) && !clip.tracks.some((t) => /blink/.test(t.name)), "the brows come with it, the blinks do not");

  check(clip.tracks.every((t) => Math.abs(t.keys[1]) === 0 && Math.abs(t.keys.at(-1)) === 0) && near(core.sampleTrack(track("lips_together_up"), 1), 1, 0.02) && core.edges(0.1, 2) === 1 && core.edges(1.9, 2) === 1, "it starts and ends at rest, as the game's lines do, and is whole a tenth of a second in");

  // ---- A pause: the same answer to a voice that is silent from 0.9 to 1.7 seconds.
  const paused = samples.map((v, i) => (i >= 0.9 * 16000 && i < 1.7 * 16000 ? v % 20 : v));
  const quiet = core.silences(paused);
  check(core.silences(samples).length === 0 && quiet.length === 1 && near(quiet[0][0], 0.9, 0.03) && near(quiet[0][1], 1.7, 0.03), `a pause is found where it is (${quiet.map((q) => q.map((x) => x.toFixed(2)).join(" to ")).join(", ")})`);
  check(core.silences(samples.map((v, i) => (i % 8000 < 1600 ? 0 : v))).length === 0, "a stop inside a word is not a pause");
  const rested = await core.voiceClip(port, paused, "test");
  const at = (c, n, t) => core.sampleTrack(c.tracks.find((x) => x.name === `${n}LipsyncPoseOutput`), t);
  check([1, 1.1, 1.3, 1.5].every((t) => at(rested, "jaw_mid_open", t) < 0.01 && at(rested, "lips_together_up", t) < 0.01) && at(clip, "jaw_mid_open", 1.4) > 0.3, `the mouth rests in it (${at(rested, "jaw_mid_open", 1.4).toFixed(2)}, ${at(clip, "jaw_mid_open", 1.4).toFixed(2)} without it)`);
  check([0.2, 0.5, 0.8, 1.7, 1.9].every((t) => near(at(rested, "jaw_mid_open", t), at(clip, "jaw_mid_open", t), 0.001)), "and speaks as before on both sides, open again as the sound comes");
  const brow = clip.tracks.find((t) => t.part === "brow").name.replace("LipsyncPoseOutput", "");
  check(near(at(rested, brow, 1.3), at(clip, brow, 1.3) * 0.35, 0.01), "the brows settle, not to nothing");
  check(core.speaking([[0, 0.5]], 0, 2) === 0 && core.speaking([[1.5, 2]], 2, 2) === 0, "a silent start and end are at rest");

  // ---- What a record keeps, and what the tab shows of it.
  const rec = { clip: "f_0000000000000001", seconds: 2, timings, lips: { from: "voice", model: "m", fps: 30, poses: Object.fromEntries(clip.tracks.map((t) => [t.name.replace("LipsyncPoseOutput", ""), t.keys.filter((_, i) => i % 2).join(" ")])) } };
  const back = core.madeClip(rec);
  check(back.tracks.length === clip.tracks.length && back.tracks.every((t) => near(core.sampleTrack(t, 0.77), core.sampleTrack(clip.tracks.find((x) => x.name === t.name), 0.77), 0.001) && t.part === clip.tracks.find((x) => x.name === t.name).part), "a record's lips come back as they were made");
  const names = (c) => c.tracks.map((t) => t.name).sort().join();
  const letters = core.madeClip(rec, "letters");
  check(letters.events.length > 0 && back.events.length === letters.events.length && names(letters) !== names(back), "the letters' lips are still there beside them");
  check(names(core.madeClip({ ...rec, lips: undefined })) === names(letters), "a record from before shows its letters' lips");

  // ---- Refusals, in words.
  const said = async (m) => {
    mode = m;
    return core.voiceClip(port, samples, "test").then(() => undefined, (e) => e.message);
  };
  check(/refused the voice: all streams are taken/.test(await said("refuse")), "a refusal is passed on");
  check(/failed: out of memory/.test(await said("fail")), "a failure is passed on");
  mode = "speak";
  check(/too short/.test(await core.voiceClip(port, samples.subarray(0, 100), "test").then(() => "", (e) => e.message)), "a voice too short to have lips is said so");
} finally {
  server.close();
}
const gone = await core.faceFromVoice(port, new Int16Array(16000)).then(() => "", (e) => e.message);
check(/did not answer/.test(gone), `nothing there to answer: ${gone}`);

// ---- Docker, by a stand-in: the image not here, its download, one stopped halfway, and a card it cannot use.
const why = (p) => p.then(() => "nothing", (e) => `${e.why}: ${e.message}`);
process.env.DOCKER_HOST = `npipe://${fakeAddress()}`;
check((await core.faceServerState().catch((e) => e.why)) === "no-docker" && /^no-docker: .*Docker Desktop/.test(await why(core.startFaceServer())), "no Docker is said so");
const fake = await fakeDocker(fakeAddress());
try {
  check((await core.faceServerState()) === "no-image" && /^no-image/.test(await why(core.startFaceServer())) && !fake.state.container, "without NVIDIA's image nothing is started or downloaded");
  const seen = [];
  await core.pullFaceImage({ onProgress: (share, text) => seen.push([share, text]) });
  check(seen.length > 20 && seen.every(([x], i) => x >= 0 && x <= 1 && (!i || x >= seen[i - 1][0] - 1e-9)) && seen.some(([, t]) => t === "5.0 of about 10 GB") && seen.at(-1)[0] === 1 && /unpacking, 2 of 2/.test(seen.at(-1)[1]), `the download tells how far it is: ${seen[20][1]}, then ${seen.at(-1)[1]}`);
  fake.state.image = false;
  fake.state.stepMs = 50;
  const abort = new AbortController();
  setTimeout(() => abort.abort(), 200);
  check(/^stopped/.test(await why(core.pullFaceImage({ signal: abort.signal }))) && !fake.state.image, "it can be stopped");
  fake.state.refuse = "unauthorized: access denied";
  check(/^failed: .*unauthorized/.test(await why(core.pullFaceImage())), "a refusal is told in Docker's words");
  fake.state.image = true;
  const noCard = await why(core.startFaceServer());
  check(/^failed: Audio2Face needs an NVIDIA RTX graphics card/.test(noCard) && !fake.state.container, `a card Docker cannot use is said so, and no container is left: ${noCard.slice(0, 110)}`);
} finally {
  fake.close();
}

console.log(failed.length ? `\n${failed.length} failed` : "\nall passed");
process.exit(failed.length ? 1 : 0);
