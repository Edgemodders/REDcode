// Probe E, part 6: can V's control bones be worked out from the body alone? Anchors are learnt on some of V's clips
// (each control bone pinned to the body bone that holds it steadiest, when the spread is under 1 cm and 1 degree);
// then V's other clips are rebuilt from their body bones: a pinned bone from its anchor and the offset at the
// reference's first frame, every other control bone at the reference's local value under its parent. The error is
// each control bone's world distance from where V's own clip has it.
//   node tools/probes/anim-probe-e/rebuild.mjs <set> --learn <clip,...> --test <clip,...>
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
const arg = (k) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1].split(",") : [];
};
const client = new BridgeClient({ exe: process.env.REDBRIDGE_EXE || setting("redcode.bridgePath"), gamePath: process.env.REDCODE_GAME_PATH || setting("redcode.gamePath") });
const bridge = ac.asBridge(client);
const cache = path.join(os.tmpdir(), "probeE-cache");
const { qmul, qconj, qrot, qnorm, sub, add, len } = ac;
const ang = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180) / Math.PI;

const set = process.argv[2];
const PCM = Number(process.env.PCM ?? 1);
const RDEG = Number(process.env.RDEG ?? 2);
client.start();
try {
  const file = await ac.exportGame(bridge, cache, set, ".anims.glb", {}, "anims");
  const npc = new Set(ac.readGlb(fs.readFileSync(await ac.exportGame(bridge, cache, ac.Rigs.man_base.referenceSet, ".anims.glb", {}, "anims"))).json.nodes.map((n) => n.name));
  const learn = arg("--learn").map((c) => ac.framesOf(ac.clipOf(file, c)));
  const sk = ac.skeletonOf(learn[0].json.nodes);
  const control = sk.order.filter((n) => !npc.has(n));
  const body = sk.order.filter((n) => npc.has(n));
  const worlds = learn.flatMap((f) => Array.from({ length: f.count }, (_, i) => ac.worldAt(f, sk, i)));
  const anchors = new Map();
  for (const c of control) {
    // Position and rotation are pinned apart: a pole vector follows the knee's position but not its turn.
    let bp;
    let br;
    for (const b of body) {
      let dp = 0;
      let dr = 0;
      let first;
      for (const w of worlds) {
        const inv = qconj(w.r.get(b));
        const o = { r: qmul(inv, w.r.get(c)), p: qrot(inv, sub(w.p.get(c), w.p.get(b))) };
        first ??= o;
        dp = Math.max(dp, len(sub(o.p, first.p)) * 100);
        dr = Math.max(dr, ang(o.r, first.r));
      }
      if (!bp || dp < bp.d) bp = { b, d: dp };
      if (!br || dr < br.d) br = { b, d: dr };
    }
    anchors.set(c, { pos: bp.d < PCM ? bp.b : undefined, rot: br.d < RDEG ? br.b : undefined });
  }
  const pinnedP = control.filter((c) => anchors.get(c).pos);
  const pinnedR = control.filter((c) => anchors.get(c).rot);
  console.log(`Of ${control.length} control bones, position pinned ${pinnedP.length}, rotation pinned ${pinnedR.length} (under ${PCM} cm, ${RDEG} deg)`);
  console.log(`  neither: ${control.filter((c) => !anchors.get(c).pos && !anchors.get(c).rot).join(" ")}\n`);
  if (process.env.TABLE) for (const c of control) console.log(`  ${c}: pos ${anchors.get(c).pos ?? "-"}, rot ${anchors.get(c).rot ?? "-"}`);

  // The reference: the first learning clip's first frame, for the offsets and the held locals.
  const ref = learn[0];
  const rw = ac.worldAt(ref, sk, 0);
  const offset = new Map(control.map((c) => {
    const { pos, rot } = anchors.get(c);
    return [c, { p: pos ? qrot(qconj(rw.r.get(pos)), sub(rw.p.get(c), rw.p.get(pos))) : undefined, r: rot ? qmul(qconj(rw.r.get(rot)), rw.r.get(c)) : undefined }];
  }));

  for (const name of arg("--test")) {
    const f = ac.framesOf(ac.clipOf(file, name));
    const rebuilt = ac.copyFrames(f);
    for (let i = 0; i < f.count; i++) {
      // Body bones are the clip's own; control bones in skeleton order, so each parent is done first.
      const w = { r: new Map(), p: new Map() };
      for (const n of sk.order) {
        const par = sk.parent.get(n);
        let lr = rebuilt.rot.get(n)[i];
        let lp = rebuilt.pos.get(n)[i];
        if (!npc.has(n)) {
          const { pos, rot } = anchors.get(n);
          const o = offset.get(n);
          const pr = par ? w.r.get(par) : [0, 0, 0, 1];
          const pp = par ? w.p.get(par) : [0, 0, 0];
          lr = rot ? qnorm(qmul(qconj(pr), qnorm(qmul(w.r.get(rot), o.r)))) : ref.rot.get(n)[0];
          lp = pos ? qrot(qconj(pr), sub(add(w.p.get(pos), qrot(w.r.get(pos), o.p)), pp)) : ref.pos.get(n)[0];
          rebuilt.rot.get(n)[i] = lr;
          rebuilt.pos.get(n)[i] = lp;
        }
        if (par) {
          w.r.set(n, qnorm(qmul(w.r.get(par), lr)));
          w.p.set(n, add(w.p.get(par), qrot(w.r.get(par), lp)));
        } else {
          w.r.set(n, qnorm(lr));
          w.p.set(n, [...lp]);
        }
      }
    }
    // Compare the rebuilt control bones with V's own, in the world.
    const err = new Map();
    for (let i = 0; i < f.count; i++) {
      const a = ac.worldAt(f, sk, i);
      const b = ac.worldAt(rebuilt, sk, i);
      for (const c of control) {
        const e = err.get(c) ?? { p: 0, r: 0 };
        e.p = Math.max(e.p, len(sub(a.p.get(c), b.p.get(c))) * 100);
        e.r = Math.max(e.r, ang(a.r.get(c), b.r.get(c)));
        err.set(c, e);
      }
    }
    const worst = [...err].sort((x, y) => y[1].p - x[1].p);
    const over = worst.filter(([, e]) => e.p > 2 || e.r > 5);
    console.log(`${name} (${f.count} frames): position-pinned worst ${Math.max(...pinnedP.map((c) => err.get(c).p)).toFixed(2)} cm; bones over 2 cm or 5 deg: ${over.length}`);
    for (const [c, e] of over.slice(0, 30)) console.log(`   ${c} (pos ${anchors.get(c).pos ?? "held"}, rot ${anchors.get(c).rot ?? "held"}): ${e.p.toFixed(1)} cm, ${e.r.toFixed(1)} deg`);
  }
} finally {
  client.stop();
}
