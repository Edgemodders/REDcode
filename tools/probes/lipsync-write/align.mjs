// Lip Sync L2 probe: letter timings for a take that has none, without any service. Another take of the same words
// that has EDGEwave's timings (the guide) is stretched onto where the new WAV is voiced: the guide's phrases (split at
// its longest pauses) are mapped one to one onto the new WAV's voiced stretches (split at its longest silences), and
// every letter moves with its phrase. Rough, but the mouth opens and closes when the voice does.
// Writes <out>/<name>.timings.json with the WAV copied beside it, ready for make.mjs.
// Usage: node tools/probes/lipsync-write/align.mjs <new.wav> <guide.timings.json> <out folder> [phrases]
import * as fs from "node:fs";
import * as path from "node:path";

const [wavFile, guideFile, outDir, phraseArg] = process.argv.slice(2);
if (!wavFile || !guideFile || !outDir) throw new Error("Usage: align.mjs <new.wav> <guide.timings.json> <out folder> [phrases]");

function readWav(file) {
  const b = fs.readFileSync(file);
  let at = 12;
  let fmt;
  while (at + 8 <= b.length) {
    const id = b.toString("latin1", at, at + 4);
    const size = b.readUInt32LE(at + 4);
    if (id === "fmt ") fmt = { format: b.readUInt16LE(at + 8), channels: b.readUInt16LE(at + 10), rate: b.readUInt32LE(at + 12), bits: b.readUInt16LE(at + 22) };
    if (id === "data" && fmt) {
      const bytes = fmt.bits / 8;
      const n = Math.floor(size / (bytes * fmt.channels));
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let sum = 0;
        for (let c = 0; c < fmt.channels; c++) {
          const o = at + 8 + (i * fmt.channels + c) * bytes;
          sum += fmt.format === 3 ? b.readFloatLE(o) : fmt.bits === 16 ? b.readInt16LE(o) / 32768 : fmt.bits === 24 ? b.readIntLE(o, 3) / 8388608 : b.readInt32LE(o) / 2147483648;
        }
        out[i] = sum / fmt.channels;
      }
      return { rate: fmt.rate, samples: out, seconds: n / fmt.rate };
    }
    at += 8 + size + (size % 2);
  }
  throw new Error(`${file}: no data chunk`);
}

const wav = readWav(wavFile);
const guide = JSON.parse(fs.readFileSync(guideFile, "utf8"));
const t = guide.timings;
const spoken = t.spoken ?? t.characters.map(() => true);

// Where the new WAV is voiced: 10 ms frames, loud against the take's own loudest.
const hop = Math.round(wav.rate / 100);
const rms = [];
for (let i = 0; i + hop <= wav.samples.length; i += hop) {
  let s = 0;
  for (let k = i; k < i + hop; k++) s += wav.samples[k] * wav.samples[k];
  rms.push(Math.sqrt(s / hop));
}
const sorted = [...rms].sort((a, b) => a - b);
const floor = sorted[Math.floor(sorted.length * 0.1)];
const peak = sorted[Math.floor(sorted.length * 0.99)];
const threshold = Math.max(floor * 4, peak * 0.06);
let runs = [];
let start = -1;
rms.forEach((v, i) => {
  if (v >= threshold && start < 0) start = i;
  if ((v < threshold || i === rms.length - 1) && start >= 0) { runs.push([start / 100, i / 100]); start = -1; }
});
runs = runs.filter(([a, b]) => b - a >= 0.03);
// Join stretches split by short gaps.
const joined = [];
for (const r of runs) {
  const last = joined[joined.length - 1];
  if (last && r[0] - last[1] < 0.12) last[1] = r[1];
  else joined.push([...r]);
}

// The guide's spoken letters, split into phrases at its longest pauses; the WAV's stretches the same way.
const letters = t.characters.map((c, i) => ({ i, c, s: t.starts[i], e: t.ends[i], spoken: spoken[i] && /\p{L}|\p{N}/u.test(c) })).filter((l) => l.spoken);
const want = Number(phraseArg) || Math.min(joined.length, 4);
const splitAt = (items, gapOf, n) => {
  const gaps = items.slice(1).map((x, k) => ({ k: k + 1, gap: gapOf(items[k], x) })).sort((a, b) => b.gap - a.gap).slice(0, n - 1).map((g) => g.k).sort((a, b) => a - b);
  const parts = [];
  let from = 0;
  for (const k of [...gaps, items.length]) { parts.push(items.slice(from, k)); from = k; }
  return parts;
};
const n = Math.max(1, Math.min(want, joined.length));
const guidePhrases = splitAt(letters, (a, b) => b.s - a.e, n).map((p) => [p[0].s, p[p.length - 1].e]);
const wavPhrases = splitAt(joined, (a, b) => b[0] - a[1], n).map((p) => [p[0][0], p[p.length - 1][1]]);

// A piecewise straight map from the guide's time to the new WAV's.
const anchors = [[0, 0]];
guidePhrases.forEach((g, k) => { anchors.push([g[0], wavPhrases[k][0]], [g[1], wavPhrases[k][1]]); });
const guideEnd = Math.max(...t.ends);
anchors.push([Math.max(guideEnd, anchors[anchors.length - 1][0] + 0.01), Math.max(wav.seconds, anchors[anchors.length - 1][1] + 0.01)]);
const map = (x) => {
  for (let k = 1; k < anchors.length; k++) {
    const [a0, b0] = anchors[k - 1];
    const [a1, b1] = anchors[k];
    if (x <= a1) return b0 + ((b1 - b0) * (x - a0)) / (a1 - a0 || 1);
  }
  return anchors[anchors.length - 1][1];
};
const timings = { ...t, starts: t.starts.map((x) => +map(x).toFixed(4)), ends: t.ends.map((x) => +map(x).toFixed(4)) };
delete timings.normalized;

const name = path.basename(wavFile).replace(/(\.take)?\.wav$/i, "");
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, `${name}.timings.json`);
fs.writeFileSync(out, JSON.stringify({ ...guide, take: undefined, made: new Date().toISOString(), timings, alignedFrom: { guide: guideFile, wav: wavFile, guidePhrases, wavPhrases } }, null, 1));
fs.copyFileSync(wavFile, path.join(outDir, `${name}.wav`));
console.log(JSON.stringify({ out, seconds: +wav.seconds.toFixed(3), threshold: +threshold.toFixed(5), voiced: joined, guidePhrases, wavPhrases }, null, 1));
