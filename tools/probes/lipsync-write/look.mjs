// Lip Sync L2 write probe, step 0: a game lip sync clip exported through REDbridge, and the shape of what the
// .anims import reads back (the animation's extras, the skin's extras, the channels). Prints a summary only.
// Usage (packages built, see packages/lipsync-core/scripts/bridge.cjs): node tools/probes/lipsync-write/look.mjs [set] [clip]
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";

const require = createRequire(import.meta.url);
const core = require("../../../packages/lipsync-core/scripts/bridge.cjs");
const anim = require("../../../packages/anim-core/dist/index.cjs");

const set = process.argv[2] ?? "base\\localization\\en-us\\lipsync\\base\\media\\finalboards\\scenes\\fb_judy_nomads_hut\\judy.anims";
const clip = process.argv[3] ?? "f_18D9A0303A4EA004";

const { client, call } = await core.startBridge();
try {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "lipsync-look-"));
  const archiveDir = path.join(work, "archive");
  const rawDir = path.join(work, "raw");
  const file = path.join(archiveDir, set);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.mkdirSync(rawDir, { recursive: true });
  await call("archive.extract", { path: set, outFile: file });
  const r = await call("project.export", { file, archiveDir, rawDir, options: { animations: [clip] } });
  const glbFile = path.join(rawDir, r.written[0]);
  const one = anim.clipOf(glbFile, clip);
  const a = one.json.animations[0];
  const ex = a.extras;
  const short = Object.fromEntries(Object.entries(ex).map(([k, v]) => [k, Array.isArray(v) ? `[${v.length}] e.g. ${JSON.stringify(v[0])}` : v]));
  console.log("animation extras:", JSON.stringify(short, null, 1));
  const head = anim.readGlbHead(glbFile).json;
  const sx = head.skins?.find((s) => Array.isArray(s?.extras?.trackNames))?.extras ?? {};
  console.log("clipOf skins:", one.json.skins?.length, "full skins:", head.skins?.length);
  console.log("skin extras keys:", Object.keys(sx), "trackNames:", sx.trackNames?.length, "rig:", sx.rigPath);
  console.log("nodes:", one.json.nodes.length, "channels:", a.channels.length, "samplers:", a.samplers.length);
  const interp = {};
  for (const s of a.samplers) interp[s.interpolation ?? "LINEAR"] = (interp[s.interpolation ?? "LINEAR"] ?? 0) + 1;
  const paths = {};
  for (const c of a.channels) paths[c.target.path] = (paths[c.target.path] ?? 0) + 1;
  console.log("interpolation:", interp, "paths:", paths);
  const counts = a.samplers.map((s) => one.json.accessors[s.input].count);
  console.log("keys per sampler: min", Math.min(...counts), "max", Math.max(...counts));
  const keyed = new Set(ex.trackKeys.map((k) => k.trackIndex));
  const constant = new Set(ex.constTrackKeys.map((k) => k.trackIndex));
  const both = [...keyed].filter((i) => constant.has(i)).length;
  console.log(`tracks keyed ${keyed.size}, const ${constant.size}, both ${both}, neither ${sx.trackNames.length - keyed.size - constant.size + both}`);
  const nonzeroConst = ex.constTrackKeys.filter((k) => Math.abs(k.value) > 1e-6);
  console.log("const tracks not 0:", nonzeroConst.length, nonzeroConst.slice(0, 8).map((k) => `${sx.trackNames[k.trackIndex]}=${k.value}`));
  fs.writeFileSync(path.join(work, "template.glb"), anim.writeGlb(one.json, one.bin));
  console.log("template:", path.join(work, "template.glb"));
} finally {
  client.stop();
}
