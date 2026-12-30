// W3's check (docs/design/sector-overlaps.md): Find Every Copy's answer from the world index against REDbridge reading
// the same sectors. Reads the game; writes only the lookup into the index it is given.
//   EDGEMODDERS_WORLD_INDEX=<a copy of the index's folder> REDBRIDGE_EXE=... REDCODE_GAME_PATH=...
//   node tools/probes/world-index/w3-check.mjs [<sector> <mesh> ...]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { BridgeClient } = require("../../../extensions/redcode/dist/bridgeClient.js");
const wv = require("../../../extensions/redcode/dist/worldViewHost.js");

const game = process.env.REDCODE_GAME_PATH;
if (!process.env.EDGEMODDERS_WORLD_INDEX) throw new Error("Set EDGEMODDERS_WORLD_INDEX to a copy: this check makes the lookup in the index it uses");
const bridge = new BridgeClient({ exe: process.env.REDBRIDGE_EXE, gamePath: game });
let bad = 0;
const say = (ok, what) => (ok || bad++, console.log(`${ok ? "ok  " : "FAIL"} ${what}`));
const time = async (what, f) => {
  const t = performance.now();
  const r = await f();
  console.log(`     ${what}: ${Math.round(performance.now() - t)} ms`);
  return r;
};
const meshes = process.argv.slice(2).length
  ? process.argv.slice(2)
  : [
      "base\\environment\\decoration\\food\\drinks\\soda_can\\soda_can_f_trash.mesh",
      "base\\environment\\decoration\\food\\drinks\\drink_bottle\\drink_bottle_e_beer.mesh",
      "base\\environment\\architecture\\common\\int\\int_ent_industrial_a\\int_ent_industrial_a_wall_mf_h400_l600_b.mesh",
      "engine\\meshes\\global_ocean_patch\\global_ocean_patch.mesh",
    ];
try {
  await bridge.start();
  const status = await time("status", () => wv.worldIndexStatus(game));
  say(status.state === "complete", `the index is ${status.state}: ${status.read} of ${status.sectors} sectors, ${status.file}`);
  let made = false;
  let ticks = 0;
  const tick = setInterval(() => ticks++, 100);
  say(await time("the lookup", () => wv.prepareCopies(status, () => (made = true))), made ? "the lookup is made" : "the lookup was there");
  clearInterval(tick);
  if (made) say(ticks > 10, `the caller stayed free meanwhile (${ticks} ticks of 100 ms)`);
  const index = await time("open", () => wv.openWorldIndex(game, undefined, status));
  for (const mesh of meshes) {
    const found = await time(mesh.split("\\").pop(), () => wv.findCopies(bridge, { resource: mesh, index }));
    console.log(`     ${found.count} copies, ${found.things} entries, ${found.sectors.length} sectors, ${JSON.stringify(found.roles)}, most in ${found.sectors[0]?.sector.split("\\").pop()} (${found.sectors[0]?.count})`);
    // The most, the middle and the least of the list, each against REDbridge's own reading.
    for (const s of new Set([found.sectors[0], found.sectors[found.sectors.length >> 1], found.sectors.at(-1)])) {
      if (!s) continue;
      const { items } = await bridge.request("sector.nodes", { path: s.sector });
      const flat = (list) => list.flatMap((t) => t.places.map((p, i) => `${t.entry}.${i} ${p.map((v) => Math.round(v * 100)).join(",")}`));
      const a = flat(s.things);
      const b = flat(wv.copiesIn(s.sector, items, mesh));
      const near = a.length === b.length && a.every((x, i) => x.split(" ")[0] === b[i].split(" ")[0] && x.split(" ")[1].split(",").every((v, k) => Math.abs(Number(v) - Number(b[i].split(" ")[1].split(",")[k])) <= 1));
      say(near, `${s.sector.split("\\").pop()}: ${a.length} from the index, ${b.length} read`);
    }
  }
  // Nearest first, from a copy.
  const first = (await wv.findCopies(bridge, { resource: meshes[0], index })).sectors[1];
  const from = { sector: first.sector, entry: first.things[0].entry, copy: 0 };
  const near = await wv.findCopies(bridge, { resource: meshes[0], index, from });
  const d = near.sectors.map((s) => s.distance);
  say(near.sectors[0].sector === first.sector && d[0] === 0 && d.slice(1).every((v, i) => !i || v >= d[i]), `nearest first from ${first.sector.split("\\").pop()}#${from.entry}: ${d.slice(0, 5).map((v) => v.toFixed(1)).join(", ")} m`);
  index.close();
} finally {
  bridge.stop?.();
}
console.log(bad ? `${bad} failed` : "all passed");
process.exit(bad ? 1 : 0);
