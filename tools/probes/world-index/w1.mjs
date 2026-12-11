// W1's measurement (docs/design/sector-overlaps.md, W1): builds the whole world index through REDbridge, as REDcode's
// Build World Index does, and reports the time, REDbridge's pace over the build, the size on disk and the counts.
//   node tools/probes/world-index/w1.mjs --root <folder> [--rebuild] [--limit N]
// --root is where the index goes (EDGEMODDERS_WORLD_INDEX); without it, the shared folder every tool reads.
// --limit stops after N sectors (a build goes on from there next time). The exe and game come from REDBRIDGE_EXE and
// REDCODE_GAME_PATH, else VS Code's settings. Build the extension first (npm run build in extensions/redcode).
// Writes the index only: numbers, names and paths, nothing from the game's files.
import fs from "node:fs";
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

const args = process.argv.slice(2);
const value = (f, d) => (args.includes(f) ? args[args.indexOf(f) + 1] : d);
const root = value("--root");
const limit = Number(value("--limit", 0));
const gameDir = process.env.REDCODE_GAME_PATH || setting("redcode.gamePath");

const client = new BridgeClient({ exe: process.env.REDBRIDGE_EXE || setting("redcode.bridgePath"), gamePath: gameDir });
client.start();
const t0 = Date.now();
let read = 0;
let windowMs = 0;
let windowN = 0;
const paces = [];
try {
  const result = await wv.buildWorldIndex(client, {
    gameDir,
    ...(root ? { root } : {}),
    rebuild: args.includes("--rebuild"),
    by: "w1 probe",
    stopped: () => limit > 0 && read >= limit,
    onFailed: (s, m) => console.error(`failed: ${s}: ${m}`),
    onSector: (s, ms) => {
      read++;
      windowMs += ms;
      windowN++;
      if (read % 1000 === 0) {
        const mean = Math.round(windowMs / windowN);
        paces.push(mean);
        const mem = Math.round(process.memoryUsage().rss / 1048576);
        console.error(`${read} read, ${mean} ms each over the last ${windowN}, ${Math.round((Date.now() - t0) / 60000)} min so far, probe ${mem} MB`);
        windowMs = 0;
        windowN = 0;
      }
    },
  });
  const MB = (b) => `${(b / 1048576).toFixed(1)} MB`;
  console.log(`REDbridge ${result.bridge ?? "?"}; index ${result.file}`);
  console.log(`state ${result.state}; ${result.sectors} sectors, ${result.read} read, ${result.failed} failed; ${result.things} things; ${MB(result.bytes)}`);
  console.log(`read now ${result.readNow} in ${Math.round(result.ms / 60000)} min (${Math.round(result.ms / Math.max(1, result.readNow))} ms each overall)`);
  console.log(`REDbridge's pace per 1,000 sectors (ms each): ${paces.join(", ")}`);
  const index = wv.openWorldIndex(gameDir, root);
  if (index) {
    // One query, timed: the things in a 268 m box around exterior_-22_7_0_0 (sector-layers.md's measure).
    const t = Date.now();
    const things = index.findThings({ box: { min: [-1440, 430, -50], max: [-1172, 698, 150] }, limit: 1_000_000 });
    console.log(`findThings over a 268 m box: ${things.length} things from ${new Set(things.map((x) => x.sector)).size} sectors in ${Date.now() - t} ms`);
    index.close();
  }
} finally {
  client.stop();
}
