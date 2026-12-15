// W2 (docs/design/sector-overlaps.md): findOverlaps from the world index against reading each sector as it goes, on
// real sectors, with Helpers off and on and Nearby 5 m. The index must be complete (REDcode: Build World Index).
//   npm run build --workspace packages/world-view
//   node tools/probes/world-index/w2-check.mjs <REDbridge.exe> <game folder> <cache dir> <sector game path>...
// Prints, per search, both layer counts and times, sectors listed only one way, and layers whose match counts differ.
import { createRequire } from "node:module";
import * as path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..", "..", "..");
const require = createRequire(import.meta.url);
const wv = await import(pathToFileURL(path.join(repo, "packages", "world-view", "dist", "host.mjs")).href);
const { BridgeClient } = require(path.join(repo, "extensions", "redcode", "dist", "bridgeClient.js"));

const [exe, game, cacheDir, ...sectors] = process.argv.slice(2);
if (!sectors.length) {
  console.log("node w2-check.mjs <REDbridge.exe> <game folder> <cache dir> <sector game path>...");
  process.exit(2);
}
const client = new BridgeClient({ exe, gamePath: game });
client.start();
const bridge = { request: (m, p) => client.request(m, p) };
let differ = 0;
try {
  const status = wv.worldIndexStatus(game);
  if (status.state !== "complete") throw new Error(`the world index is ${status.state}: build it first`);
  for (const sector of sectors) {
    for (const opts of [{}, { helpers: true }, { margin: 5 }]) {
      const name = `${sector.split("\\").pop()} ${JSON.stringify(opts)}`;
      let t = Date.now();
      const read = await wv.findOverlaps(bridge, sector, { cacheDir, ...opts });
      const tRead = Date.now() - t;
      const index = wv.openWorldIndex(game);
      t = Date.now();
      let q;
      const fromIndex = await wv.findOverlaps(bridge, sector, { cacheDir, ...opts, index, onQuery: (x) => (q = x) });
      const tIndex = Date.now() - t;
      index.close();
      const a = new Map(read.map((l) => [l.path.toLowerCase(), l]));
      const b = new Map(fromIndex.map((l) => [l.path.toLowerCase(), l]));
      const onlyRead = [...a.keys()].filter((k) => !b.has(k));
      const onlyIndex = [...b.keys()].filter((k) => !a.has(k));
      const counts = [...a.keys()].filter((k) => b.has(k) && a.get(k).reach !== b.get(k).reach);
      const same = !onlyRead.length && !onlyIndex.length && !counts.length;
      if (!same) differ++;
      console.log(`${same ? "same" : "DIFF"} ${name}: read ${read.length} layers in ${tRead} ms, index ${fromIndex.length} in ${tIndex} ms (${q?.candidates} candidates)`);
      const short = (k) => k.split("\\").pop();
      if (onlyRead.length) console.log(`     only when read: ${onlyRead.map(short).join(", ")}`);
      if (onlyIndex.length) console.log(`     only from the index: ${onlyIndex.map((k) => `${short(k)} (${b.get(k).reach})`).join(", ")}`);
      if (counts.length) console.log(`     matches differ (read/index): ${counts.map((k) => `${short(k)} ${a.get(k).reach}/${b.get(k).reach}`).join("; ")}`);
    }
  }
} finally {
  await client.stop?.();
}
console.log(differ ? `${differ} differ` : "all the same");
