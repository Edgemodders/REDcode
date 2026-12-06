// Coarser levels' export rate (EDGEweb's O1 run of 2026-12-05: about 600 meshes a minute at the start, about
// 40 at the end). Lists the meshes Coarser levels would export for a sector, in the loader's order, then
// exports a sample spread over that order on a fresh REDbridge into a fresh folder, timing each. Slow late
// meshes on a fresh REDbridge mean heavy meshes; fast ones mean REDbridge slows as it runs.
//   node tools/probes/sector-view/coarser-rate.mjs [sector name] [sample size | all | loader] [cache folder]
// "all" exports every mesh in order on one REDbridge the old way (from the growing archive folder); "loader"
// runs the package's own loader over the list, then loads it again on the same cache.
// The exe and game come from REDBRIDGE_EXE and REDCODE_GAME_PATH, else VS Code's settings. Build the extension first.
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

const [name = "exterior_-11_11_0_1", sampleArg = "40", cacheArg] = process.argv.slice(2);
const sample = Number(sampleArg);
const cacheDir = cacheArg ?? fs.mkdtempSync(path.join(os.tmpdir(), "redcode-coarser-rate-"));
const client = new BridgeClient({ exe: process.env.REDBRIDGE_EXE || setting("redcode.bridgePath"), gamePath: process.env.REDCODE_GAME_PATH || setting("redcode.gamePath") });
client.start();
// REDbridge's working set, from Windows (the newest REDbridge process: the one this probe started).
async function memory() {
  const { execFileSync } = await import("node:child_process");
  try {
    const out = execFileSync("powershell", ["-NoProfile", "-Command", "(Get-Process REDbridge | Sort-Object StartTime | Select-Object -Last 1).WorkingSet64"], { encoding: "utf8" });
    return `${Math.round(Number(out.trim()) / 1048576)} MB`;
  } catch {
    return "(memory unknown)";
  }
}
const short = (p) => p.slice(p.lastIndexOf("\\") + 1).replace(/\.streamingsector$/i, "");
const level = (p) => Number(/_(\d+)\.streamingsector$/i.exec(p)?.[1] ?? -1);
try {
  const all = (await client.request("sector.find", {})).sectors;
  const opened = all.find((s) => s.path.toLowerCase().endsWith(`\\${name.toLowerCase()}.streamingsector`));
  if (!opened) throw new Error(`No sector ${name}`);
  const sectors = await wv.sectorsOver(client, opened.path);
  // The loader's queue: sector by sector, a batch per mesh; a mesh in two sectors exports once.
  const queue = [];
  const seen = new Set();
  const perLevel = {};
  for (const s of sectors) {
    const items = (await client.request("sector.nodes", { path: s, bounds: true })).items ?? [];
    const { meshes } = wv.itemsToBatches(s, items);
    for (const b of meshes.values()) {
      const key = b.mesh.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ mesh: b.mesh, sector: s, places: b.placements.length });
      perLevel[level(s)] = (perLevel[level(s)] ?? 0) + 1;
    }
  }
  console.log(`${name}: ${sectors.length} sectors, ${queue.length} meshes in the queue (cache ${cacheDir})`);
  console.log("meshes by the level of the sector that first draws them:", perLevel);
  if (sampleArg === "loader") {
    // The package's own loader over the whole list, as Coarser levels runs it: the rate per 500 handed over.
    let t = Date.now();
    const t0 = t;
    let next = 500;
    const loader = wv.createSectorLoader(client, {
      cacheDir,
      onMesh() {},
      onMarkers() {},
      onUnload() {},
      onProgress(p) {
        if (p.phase !== "exporting" || p.done < next) return;
        const now = Date.now();
        console.log(`${p.done} of ${p.total}: ${Math.round(((p.done - next + 500) * 60000) / (now - t))} a minute, ${Math.round((now - t0) / 1000)} s in all${p.etaMs ? `, about ${Math.round(p.etaMs / 1000)} s left` : ""}`);
        t = now;
        next = p.done + 500;
      },
    });
    const r = await loader.set(sectors);
    console.log(`done in ${Math.round((Date.now() - t0) / 1000)} s, ${r.skipped.length} placements skipped:`, [...new Set(r.skipped.map((s) => s.why))].slice(0, 10));
    const t1 = Date.now();
    loader.dispose();
    const meshes = new Set();
    let copies = 0;
    const again = wv.createSectorLoader(client, {
      cacheDir,
      onMesh(b) {
        meshes.add(b.mesh.toLowerCase());
        copies += b.placements.length;
      },
      onMarkers() {},
      onUnload() {},
    });
    const r2 = await again.set(sectors);
    console.log(`a second load on the same cache: ${Math.round((Date.now() - t1) / 1000)} s, ${meshes.size} different meshes handed over, ${copies} places, ${r2.skipped.length} places skipped`);
    process.exit(0);
  }
  if (sampleArg === "all") {
    // Every mesh in order on the one REDbridge, the rate said per 500: does REDbridge slow as it runs?
    let t = Date.now();
    const t0 = t;
    for (let i = 0; i < queue.length; i++) {
      const rel = queue[i].mesh.split(/[\\/]/);
      const file = path.join(cacheDir, "archive", ...rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      try {
        await client.request("archive.extract", { path: queue[i].mesh, outFile: file });
        await client.request("project.export", { file, archiveDir: path.join(cacheDir, "archive"), rawDir: path.join(cacheDir, "raw"), options: { meshBinary: true, meshMaterials: false, meshLodFilter: true } });
      } catch {
        // counted in the rate all the same
      }
      if ((i + 1) % 500 === 0 || i === queue.length - 1) {
        const now = Date.now();
        console.log(`${i + 1} of ${queue.length}: ${Math.round((500 * 60000) / (now - t))} a minute over the last 500, ${Math.round((now - t0) / 1000)} s in all, REDbridge ${await memory(client)}`);
        t = now;
      }
    }
    process.exit(0);
  }
  const rows = [];
  const step = Math.max(1, Math.floor(queue.length / sample));
  for (let i = 0; i < queue.length && rows.length < sample; i += step) {
    const q = queue[i];
    const rel = q.mesh.split(/[\\/]/);
    const file = path.join(cacheDir, "archive", ...rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const t0 = Date.now();
    try {
      await client.request("archive.extract", { path: q.mesh, outFile: file });
      const t1 = Date.now();
      await client.request("project.export", { file, archiveDir: path.join(cacheDir, "archive"), rawDir: path.join(cacheDir, "raw"), options: { meshBinary: true, meshMaterials: false, meshLodFilter: true } });
      const t2 = Date.now();
      const glb = wv.meshGlbPath(cacheDir, q.mesh);
      rows.push({ at: i, level: level(q.sector), "mesh KB": Math.round(fs.statSync(file).size / 1024), "glb KB": fs.existsSync(glb) ? Math.round(fs.statSync(glb).size / 1024) : -1, "extract ms": t1 - t0, "export ms": t2 - t1, mesh: rel.at(-1) });
    } catch (e) {
      rows.push({ at: i, level: level(q.sector), error: String(e?.message ?? e).slice(0, 80), mesh: rel.at(-1) });
    }
  }
  console.table(rows);
  // By tenth of the queue: the mean time per mesh.
  const tenths = {};
  for (const r of rows) {
    if (r.error) continue;
    const t = Math.floor((r.at / queue.length) * 10);
    (tenths[t] ??= []).push(r["extract ms"] + r["export ms"]);
  }
  console.log("mean ms per mesh by tenth of the queue:", Object.fromEntries(Object.entries(tenths).map(([t, v]) => [t, Math.round(v.reduce((a, b) => a + b, 0) / v.length)])));
} finally {
  await client.stop?.();
}
