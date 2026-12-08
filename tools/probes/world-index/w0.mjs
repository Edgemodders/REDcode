// Probe W0 of the world index (docs/design/sector-overlaps.md, The world index): how many sectors and placed things
// the whole game has, how long reading them all through REDbridge's sector.nodes takes, and how big the index would be.
// It reads a sample of sectors, drawn evenly from each kind and level, and scales each group up to its full count.
//   node tools/probes/world-index/w0.mjs [--sample N] [--seed N] [--out file.json]
// The exe and game come from REDBRIDGE_EXE and REDCODE_GAME_PATH, else VS Code's settings. Build the extension first
// (npm run build in extensions/redcode makes dist/bridgeClient.js). Writes nothing from the game: only counts, times
// and sizes, to --out when given.
import fs from "node:fs";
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

const args = process.argv.slice(2);
const value = (f, d) => (args.includes(f) ? args[args.indexOf(f) + 1] : d);
const sampleSize = Number(value("--sample", 600));
let seed = Number(value("--seed", 7));
const outFile = value("--out");
const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

/** The grid's cell, in metres, in the game's X and Y (the design's 64 m). */
const Cell = 64;
/** A box larger than this on a side is taken as wrong, as the overlaps cache does. */
const MaxBoxSide = 2000;

const client = new BridgeClient({ exe: process.env.REDBRIDGE_EXE || setting("redcode.bridgePath"), gamePath: process.env.REDCODE_GAME_PATH || setting("redcode.gamePath") });
client.start();
try {
  const info = await client.request("bridge.info", {}).catch(() => null);
  let t = Date.now();
  const all = (await client.request("sector.find", {})).sectors ?? [];
  const findMs = Date.now() - t;

  // Groups: kind and level, and Phantom Liberty's apart (another archive, another block).
  const keyOf = (s) => `${s.kind} L${s.level}${/^ep1\\/i.test(s.path) ? " ep1" : ""}`;
  const groups = new Map();
  for (const s of all) {
    const k = keyOf(s);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(s);
  }
  const variants = all.reduce((n, s) => n + (s.variants ?? 0), 0);
  const replaces = all.filter((s) => s.replaces).length;

  // The sample: each group in proportion to its size, at least 3 (or all when it has fewer).
  const picks = [];
  for (const [k, list] of groups) {
    const want = Math.min(list.length, Math.max(3, Math.round((sampleSize * list.length) / all.length)));
    const pool = [...list];
    for (let i = 0; i < want; i++) picks.push({ k, s: pool.splice(Math.floor(random() * pool.length), 1)[0] });
  }
  for (let i = picks.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [picks[i], picks[j]] = [picks[j], picks[i]];
  }

  // One read first, so REDbridge's own start-up is not counted against a sector.
  await client.request("sector.nodes", { path: picks[0].s.path, bounds: true });

  const per = new Map();
  let failed = 0;
  const classCount = new Map();
  const t0 = Date.now();
  for (let n = 0; n < picks.length; n++) {
    const { k, s } = picks[n];
    t = Date.now();
    let r;
    try {
      r = await client.request("sector.nodes", { path: s.path, bounds: true });
    } catch (e) {
      failed++;
      console.error(`failed: ${s.path}: ${e?.message ?? e}`);
      continue;
    }
    const ms = Date.now() - t;
    const items = r.items ?? [];
    let copies = 0;
    let boxes = 0;
    let wrong = 0;
    let cells = 0;
    const resources = new Set();
    for (const i of items) {
      copies += i.instances?.length ? i.instances.length : 1;
      if (i.resource) resources.add(i.resource);
      classCount.set(i.kind, (classCount.get(i.kind) ?? 0) + 1);
      const b = i.bounds;
      if (!b) continue;
      if ([0, 1, 2].some((a) => !Number.isFinite(b.min[a]) || !Number.isFinite(b.max[a]) || b.max[a] - b.min[a] > MaxBoxSide)) {
        wrong++;
        continue;
      }
      boxes++;
      const nx = Math.floor(b.max[0] / Cell) - Math.floor(b.min[0] / Cell) + 1;
      const ny = Math.floor(b.max[1] / Cell) - Math.floor(b.min[1] / Cell) + 1;
      cells += nx * ny;
    }
    // The index's sector part as the overlaps cache keeps it today (v3: per entry, names listed once), and with a
    // place per copy added (the index's ids go down to <entry>.<copy>).
    const num = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
    const table = { v: 3, classes: [...new Set(items.map((i) => i.kind))], resources: [...resources], e: [], c: [], r: [], f: [], b: [] };
    const placesOfCopies = [];
    for (const i of items) {
      table.e.push(i.index);
      table.c.push(table.classes.indexOf(i.kind));
      table.r.push(i.resource ? table.resources.indexOf(i.resource) : -1);
      table.f.push(0);
      const p = i.transform.position.slice(0, 3);
      if (i.bounds) table.b.push(...i.bounds.min.slice(0, 3).map(num), ...i.bounds.max.slice(0, 3).map(num));
      else table.b.push(...p.map(num), ...p.map(num));
      for (const c of i.instances ?? []) placesOfCopies.push(...c.position.slice(0, 3).map(num));
    }
    const tableBytes = JSON.stringify(table).length;
    const withCopies = tableBytes + (placesOfCopies.length ? JSON.stringify(placesOfCopies).length + 6 : 0);
    const g = per.get(k) ?? { n: 0, ms: 0, items: 0, copies: 0, boxes: 0, wrong: 0, cells: 0, answer: 0, table: 0, withCopies: 0, maxMs: 0, maxItems: 0 };
    g.n++;
    g.ms += ms;
    g.items += items.length;
    g.copies += copies;
    g.boxes += boxes;
    g.wrong += wrong;
    g.cells += cells;
    g.answer += JSON.stringify(r).length;
    g.table += tableBytes;
    g.withCopies += withCopies;
    g.maxMs = Math.max(g.maxMs, ms);
    g.maxItems = Math.max(g.maxItems, items.length);
    per.set(k, g);
    if ((n + 1) % 50 === 0) console.error(`${n + 1} of ${picks.length} read, ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  const sampleMs = Date.now() - t0;

  // Each group's means scaled to its full count.
  const rows = [];
  const total = { sectors: 0, sampled: 0, ms: 0, items: 0, copies: 0, boxes: 0, wrong: 0, cells: 0, answer: 0, table: 0, withCopies: 0 };
  for (const [k, list] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
    const g = per.get(k);
    const f = g ? list.length / g.n : 0;
    const row = {
      group: k,
      sectors: list.length,
      sampled: g?.n ?? 0,
      msEach: g ? Math.round(g.ms / g.n) : null,
      maxMs: g?.maxMs ?? null,
      itemsEach: g ? Math.round(g.items / g.n) : null,
      maxItems: g?.maxItems ?? null,
      ms: g ? g.ms * f : 0,
      items: g ? g.items * f : 0,
      copies: g ? g.copies * f : 0,
      boxes: g ? g.boxes * f : 0,
      wrong: g ? g.wrong * f : 0,
      cells: g ? g.cells * f : 0,
      answer: g ? g.answer * f : 0,
      table: g ? g.table * f : 0,
      withCopies: g ? g.withCopies * f : 0,
    };
    rows.push(row);
    total.sectors += list.length;
    total.sampled += row.sampled;
    for (const x of ["ms", "items", "copies", "boxes", "wrong", "cells", "answer", "table", "withCopies"]) total[x] += row[x];
  }
  const M = (b) => `${(b / 1048576).toFixed(1)} MB`;
  const k = (n) => Math.round(n).toLocaleString("en-GB");
  console.log(`REDbridge ${info?.version ?? "?"}; sector.find: ${all.length.toLocaleString("en-GB")} sectors in ${findMs} ms (${variants.toLocaleString("en-GB")} variants, ${replaces} Phantom Liberty sectors replacing a base one)`);
  console.log(`sample: ${total.sampled} sectors read in ${Math.round(sampleMs / 1000)} s, ${failed} failed`);
  console.log("");
  console.log("| Group | Sectors | Read | ms each | Slowest | Things each | Most | Things (est.) | Copies (est.) |");
  console.log("|---|---|---|---|---|---|---|---|---|");
  for (const r of rows) console.log(`| ${r.group} | ${k(r.sectors)} | ${r.sampled} | ${r.msEach ?? ""} | ${r.maxMs ?? ""} | ${r.itemsEach ?? ""} | ${r.maxItems ?? ""} | ${k(r.items)} | ${k(r.copies)} |`);
  console.log("");
  console.log(`Whole game, estimated: ${k(total.items)} things (node data entries), ${k(total.copies)} with each instanced copy counted, ${k(total.boxes)} with a box (${k(total.wrong)} boxes taken as wrong)`);
  console.log(`Reading every sector, one at a time as REDbridge answers: about ${Math.round(total.ms / 60000)} minutes`);
  console.log(`REDbridge's answers together: ${M(total.answer)}. The index, per entry (the overlaps cache's v3 tables): ${M(total.table)}; with a place per copy: ${M(total.withCopies)}`);
  console.log(`The grid (${Cell} m cells in X and Y): about ${k(total.cells)} cell entries (a box counted once per cell it reaches)`);
  const top = [...classCount].sort((a, b) => b[1] - a[1]).slice(0, 12);
  console.log(`Most common node classes in the sample: ${top.map(([c, n]) => `${c} ${n}`).join(", ")}`);
  if (outFile) fs.writeFileSync(outFile, JSON.stringify({ bridge: info?.version, findMs, sectors: all.length, variants, replaces, sampleMs, failed, rows, total, classes: Object.fromEntries(top) }, null, 1));
} finally {
  client.stop();
}
