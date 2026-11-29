// Probe E, part 5: V's control bones in V's own clips. For each bone V's skeleton has beyond man_base's, which body
// bone it follows: the body bone B whose frame holds it at the steadiest offset across every frame of the clips
// (world(C) = world(B) * offset). A small spread means a converted clip can work it out from the body pose.
//   node tools/probes/anim-probe-e/control.mjs <set> <clip> [<clip> ...]
// Reads only; the exports go in the temp cache.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { BridgeClient } = require("../../../extensions/redcode/dist/bridgeClient.js");
const ac = await import(new URL("../../../packages/anim-core/dist/index.mjs", import.meta.url).href);

function setting(key) {
  try {
    const text = fs.readFileSync(path.join(process.env.APPDATA ?? "", "Code", "User", "settings.json"), "utf8");
    const m = new RegExp(`"${key.replace(/\./g, "\\.")}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`).exec(text);
    return m ? JSON.parse(`"${m[1]}"`) : undefined;
  } catch {
    return undefined;
  }
}
const client = new BridgeClient({ exe: process.env.REDBRIDGE_EXE || setting("redcode.bridgePath"), gamePath: process.env.REDCODE_GAME_PATH || setting("redcode.gamePath") });
const bridge = ac.asBridge(client);
const cache = path.join(os.tmpdir(), "probeE-cache");
const { qmul, qconj, qrot, sub, len } = ac;
const ang = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180) / Math.PI;

const [set, ...clips] = process.argv.slice(2);
client.start();
try {
  const file = await ac.exportGame(bridge, cache, set, ".anims.glb", {}, "anims");
  const npc = new Set(ac.readGlb(fs.readFileSync(await ac.exportGame(bridge, cache, ac.Rigs.man_base.referenceSet, ".anims.glb", {}, "anims"))).json.nodes.map((n) => n.name));
  // Every frame of every clip, as world transforms.
  const worlds = [];
  let sk;
  for (const c of clips) {
    const f = ac.framesOf(ac.clipOf(file, c));
    sk ??= ac.skeletonOf(f.json.nodes);
    for (let i = 0; i < f.count; i++) worlds.push(ac.worldAt(f, sk, i));
  }
  const names = sk.order;
  const control = names.filter((n) => !npc.has(n));
  const body = names.filter((n) => npc.has(n));
  console.log(`${worlds.length} frames from ${clips.length} clips; ${control.length} control bones\n`);
  const rows = [];
  for (const c of control) {
    let best;
    for (const b of process.env.BODY_ONLY ? body : [...body, ...control.filter((x) => x !== c)]) {
      const offs = worlds.map((w) => {
        const inv = qconj(w.r.get(b));
        return { r: qmul(inv, w.r.get(c)), p: qrot(inv, sub(w.p.get(c), w.p.get(b))) };
      });
      // Spread about the first frame's offset.
      let dp = 0;
      let dr = 0;
      for (const o of offs) {
        dp = Math.max(dp, len(sub(o.p, offs[0].p)) * 100);
        dr = Math.max(dr, ang(o.r, offs[0].r));
      }
      const score = dp + dr * 0.2;
      if (!best || score < best.score) best = { b, dp, dr, score, d: len(offs[0].p) * 100 };
    }
    // Does it move at all in the world? (the spread of its own world position)
    let still = 0;
    for (const w of worlds) still = Math.max(still, len(sub(w.p.get(c), worlds[0].p.get(c))) * 100);
    rows.push({ c, parent: sk.parent.get(c), ...best, still });
  }
  console.log("control bone | parent | follows | spread cm | spread deg | distance cm | moves in world cm");
  for (const r of rows) console.log(`${r.c} | ${r.parent} | ${r.b}${npc.has(r.b) ? "" : " (control)"} | ${r.dp.toFixed(2)} | ${r.dr.toFixed(1)} | ${r.d.toFixed(1)} | ${r.still.toFixed(1)}`);
} finally {
  client.stop();
}
