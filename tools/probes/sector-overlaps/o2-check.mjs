// O2 (docs/design/sector-overlaps.md): what a layer draws when it draws only what matched, against its whole
// sector. Finds a sector's overlaps through REDbridge, then for each listed layer counts the meshes it would
// export and the places and markers it would draw, both ways. Nothing is exported.
//   node tools/probes/sector-overlaps/o2-check.mjs [sector name] [cache folder]
// The exe and game come from REDBRIDGE_EXE and REDCODE_GAME_PATH, else VS Code's settings. Build the extension first.
// The cache folder keeps each sector's boxes between runs (a fresh one takes about a minute and a half).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { BridgeClient } = require("../../../extensions/redcode/dist/bridgeClient.js");
const wv = require("../../../extensions/redcode/dist/worldViewHost.js");

function setting(key) {
  try {
    const text = fs.readFileSync(path.join(process.env.APPDATA ?? "", "Code", "User", "settings.json"), "utf8");
    const m = new RegExp(`"${key.replace(/\./g, "\\.")}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`).exec(text);
    return m ? JSON.parse(`"${m[1]}"`) : undefined;
  } catch {
    return undefined;
  }
}

const [name = "exterior_-6_4_0_2", cacheArg] = process.argv.slice(2);
const cacheDir = cacheArg ?? path.join(os.tmpdir(), "redcode-o2-check");
const client = new BridgeClient({ exe: process.env.REDBRIDGE_EXE || setting("redcode.bridgePath"), gamePath: process.env.REDCODE_GAME_PATH || setting("redcode.gamePath") });
client.start();
const short = (p) => p.slice(p.lastIndexOf("\\") + 1).replace(/\.streamingsector$/i, "");
try {
  const all = (await client.request("sector.find", {})).sectors;
  const opened = all.find((s) => s.path.toLowerCase().endsWith(`\\${name.toLowerCase()}.streamingsector`));
  if (!opened) throw new Error(`No sector ${name}`);
  const t0 = Date.now();
  const layers = await wv.findOverlaps(client, opened.path, { cacheDir });
  console.log(`${short(opened.path)}: ${layers.length} layers in ${Math.round((Date.now() - t0) / 1000)} s (cache ${cacheDir})`);
  const count = (b) => ({ meshes: b.meshes.size, places: [...b.meshes.values()].reduce((n, m) => n + m.placements.length, 0), markers: b.markers.length });
  const sum = { whole: { meshes: 0, places: 0, markers: 0 }, matched: { meshes: 0, places: 0, markers: 0 } };
  const rows = [];
  let wrong = 0;
  for (const l of layers) {
    const items = (await client.request("sector.nodes", { path: l.path })).items;
    const whole = count(wv.itemsToBatches(l.path, items));
    const only = wv.itemsToBatches(l.path, items, undefined, new Set(l.entries.map(String)));
    const matched = count(only);
    // Every drawn id belongs to a matching entry, and every matching entry is drawn.
    const drawn = new Set([...[...only.meshes.values()].flatMap((m) => m.placements.map((p) => p.id)), ...only.markers.map((m) => m.id)].map((id) => Number(id.slice(id.lastIndexOf("#") + 1).split(".")[0])));
    if (l.entries.length !== l.reach || drawn.size !== new Set(l.entries).size || [...drawn].some((e) => !l.entries.includes(e))) wrong++;
    for (const k of ["meshes", "places", "markers"]) {
      sum.whole[k] += whole[k];
      sum.matched[k] += matched[k];
    }
    rows.push({ layer: short(l.path), group: l.group, reach: l.reach, "meshes whole": whole.meshes, "meshes matched": matched.meshes, "places whole": whole.places, "places matched": matched.places, "markers whole": whole.markers, "markers matched": matched.markers });
  }
  console.table(rows.slice(0, 25));
  console.log(`all ${layers.length} layers: whole`, sum.whole, "matched", sum.matched);
  console.log(`layers whose drawn things are not exactly their matching entries: ${wrong}`);
} finally {
  await client.stop?.();
  process.exit(0);
}
