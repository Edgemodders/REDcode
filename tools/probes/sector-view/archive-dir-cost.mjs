// Does project.export get slower with the number of files in its archiveDir? (EDGEweb's O1 run and
// coarser-rate.mjs: the export rate falls as the sector cache's archive folder fills.) Exports a few meshes
// already in a big archive folder twice: from that folder, then each copied alone into an empty one.
//   node tools/probes/sector-view/archive-dir-cost.mjs <big cache folder> [count]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { BridgeClient } = require("../../../extensions/redcode/dist/bridgeClient.js");

function setting(key) {
  try {
    const text = fs.readFileSync(path.join(process.env.APPDATA ?? "", "Code", "User", "settings.json"), "utf8");
    const m = new RegExp(`"${key.replace(/\./g, "\\.")}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`).exec(text);
    return m ? JSON.parse(`"${m[1]}"`) : undefined;
  } catch {
    return undefined;
  }
}

const [big, countArg = "5"] = process.argv.slice(2);
const archiveDir = path.join(big, "archive");
const files = fs.readdirSync(archiveDir, { recursive: true }).filter((f) => f.endsWith(".mesh"));
console.log(`${files.length} meshes in ${archiveDir}`);
const pick = files.filter((_, i) => i % Math.floor(files.length / Number(countArg)) === 0).slice(0, Number(countArg));
const client = new BridgeClient({ exe: process.env.REDBRIDGE_EXE || setting("redcode.bridgePath"), gamePath: process.env.REDCODE_GAME_PATH || setting("redcode.gamePath") });
client.start();
const out = fs.mkdtempSync(path.join(os.tmpdir(), "redcode-archive-dir-cost-"));
try {
  const rows = [];
  for (const rel of pick) {
    const t0 = Date.now();
    await client.request("project.export", { file: path.join(archiveDir, rel), archiveDir, rawDir: path.join(out, "a"), options: { meshBinary: true, meshMaterials: false, meshLodFilter: true } });
    const t1 = Date.now();
    const alone = fs.mkdtempSync(path.join(out, "alone-"));
    fs.mkdirSync(path.dirname(path.join(alone, rel)), { recursive: true });
    fs.copyFileSync(path.join(archiveDir, rel), path.join(alone, rel));
    const t2 = Date.now();
    await client.request("project.export", { file: path.join(alone, rel), archiveDir: alone, rawDir: path.join(out, "b"), options: { meshBinary: true, meshMaterials: false, meshLodFilter: true } });
    const t3 = Date.now();
    // The output folder too: alone again, into the big cache's raw folder.
    const alone2 = fs.mkdtempSync(path.join(out, "alone-"));
    fs.mkdirSync(path.dirname(path.join(alone2, rel)), { recursive: true });
    fs.copyFileSync(path.join(archiveDir, rel), path.join(alone2, rel));
    const t4 = Date.now();
    await client.request("project.export", { file: path.join(alone2, rel), archiveDir: alone2, rawDir: path.join(big, "raw"), options: { meshBinary: true, meshMaterials: false, meshLodFilter: true } });
    const t5 = Date.now();
    rows.push({ mesh: path.basename(rel), "big folder ms": t1 - t0, "alone ms": t3 - t2, "alone into big raw ms": t5 - t4 });
  }
  console.table(rows);
} finally {
  await client.stop?.();
  fs.rmSync(out, { recursive: true, force: true });
}
