// Probe E, part 4: the clips of a set exported through REDbridge, with their frames, channels and how much each moves.
//   node tools/probes/anim-probe-e/clips.mjs <game path of an .anims> [<another> ...]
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
const deg = (q1, q2) => (2 * Math.acos(Math.min(1, Math.abs(q1[0] * q2[0] + q1[1] * q2[1] + q1[2] * q2[2] + q1[3] * q2[3]))) * 180) / Math.PI;
client.start();
try {
  for (const set of process.argv.slice(2)) {
    const g = ac.readGlb(fs.readFileSync(await ac.exportGame(bridge, cache, set, ".anims.glb", {}, "anims")));
    console.log(`${path.basename(set)}: ${g.json.nodes.length} nodes`);
    for (const a of g.json.animations ?? []) {
      const frames = ac.readAccessor(g, a.samplers[a.channels[0].sampler].input).length;
      let most = 0;
      for (const c of a.channels.filter((c) => c.target.path === "rotation")) {
        const v = ac.readAccessor(g, a.samplers[c.sampler].output);
        for (const x of v) most = Math.max(most, deg(x, v[0]));
      }
      console.log(`  ${a.name}: ${frames} frames, ${a.channels.length} channels, most turn ${most.toFixed(1)} deg, root motion ${a.extras?.rootMotionType}`);
      if (process.env.CLIP && a.name === process.env.CLIP) {
        // Which bones move in it, and by how much (rotation in degrees, translation in cm), V's control bones first.
        const body = new Set(["Root", "Hips", "reference_joint"]);
        const moves = [];
        for (const c of a.channels) {
          const name = g.json.nodes[c.target.node].name;
          const v = ac.readAccessor(g, a.samplers[c.sampler].output);
          let r = 0;
          for (const x of v) r = Math.max(r, c.target.path === "rotation" ? deg(x, v[0]) : Math.hypot(...x.map((e, i) => (e - v[0][i]) * 100)));
          if (r > (c.target.path === "rotation" ? 1 : 0.5)) moves.push({ name, path: c.target.path, r, control: /_JNT$|_GRP$|_ik|ik_|_space|weapon_|End$/.test(name) && !body.has(name) });
        }
        const fmt = (m) => `${m.name}/${m.path[0]} ${m.r.toFixed(1)}`;
        console.log(`    control bones moving: ${moves.filter((m) => m.control).map(fmt).join(", ") || "none"}`);
        console.log(`    body bones moving: ${moves.filter((m) => !m.control).length}`);
      }
    }
  }
} finally {
  client.stop();
}
