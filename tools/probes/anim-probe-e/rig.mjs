// Probe E, part 1 (REDcode's docs/design/animation-tools.md, AT4): what a clip for V needs, read from the game's files.
// V's skeleton (player_man_skeleton.rig, player_woman_skeleton.rig) has all 71 bones of man_base.rig and about 81 more.
// REDnode's #47 test (2026-11-23) found NPC clips do not play on V; clips for V must be on V's skeleton. This reads:
//   - V's clip sets and bodies in the archives;
//   - the rest pose of the shared bones on V's skeleton against the NPC rig's (can a man_base clip's rotations be copied?);
//   - which of V's extra bones V's own idle keys, and whether they move (what a converted clip must key for them).
//   node tools/probes/anim-probe-e/rig.mjs [--sets]
// The exe and game come from REDBRIDGE_EXE and REDCODE_GAME_PATH, else VS Code's settings. Build the extension and
// anim-core first. Reads only; the exports go in a cache under the temp folder (game data, never in the repo).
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

const exe = process.env.REDBRIDGE_EXE || setting("redcode.bridgePath");
const gamePath = process.env.REDCODE_GAME_PATH || setting("redcode.gamePath");
const cache = path.join(os.tmpdir(), "probeE-cache");
const client = new BridgeClient({ exe, gamePath });
const bridge = ac.asBridge(client);
client.start();

const deg = (q1, q2) => {
  const d = Math.abs(q1[0] * q2[0] + q1[1] * q2[1] + q1[2] * q2[2] + q1[3] * q2[3]);
  return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI;
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const search = async (query, limit = 400) => (await client.request("archive.search", { query, limit })).items.map((i) => i.name);

try {
  const sets = (await search("player_", 4000)).filter((n) => /\.anims$/i.test(n) && /\\player\\|player_(wo)?man|player_(fe)?male/i.test(n));
  console.log(`V's clip sets: ${sets.length}`);
  if (process.argv.includes("--sets")) for (const s of sets.sort()) console.log(`  ${s}`);
  const bodies = (await search("player_base_bodies", 400)).filter((n) => /\.mesh$/i.test(n) && /base__full/i.test(n));
  console.log(`V's full bodies:\n${bodies.map((b) => `  ${b}`).join("\n")}`);

  const idle = sets.find((s) => /player_male__stand_thorton_mackinaw__2h_on_sides__01\.anims$/i.test(s)) ?? sets.find((s) => /stand.*2h_on_sides/i.test(s));
  console.log(`\nV's idle set: ${idle}`);
  const vFile = await ac.exportGame(bridge, cache, idle, ".anims.glb", {}, "anims");
  const vGlb = ac.readGlb(fs.readFileSync(vFile));
  const clipNames = (vGlb.json.animations ?? []).map((a) => a.name);
  console.log(`  its clips: ${clipNames.join(", ")}`);

  for (const rig of [ac.Rigs.man_base, ac.Rigs.woman_base]) {
    const ref = await ac.referenceClip(bridge, cache, rig);
    const rn = new Map(ref.json.nodes.map((n) => [n.name, n]));
    const vn = new Map(vGlb.json.nodes.map((n) => [n.name, n]));
    const shared = [...rn.keys()].filter((n) => vn.has(n));
    const onlyV = [...vn.keys()].filter((n) => !rn.has(n));
    let worstR = { bone: "", d: 0 };
    let worstT = { bone: "", d: 0 };
    const rotOff = [];
    for (const n of shared) {
      const a = rn.get(n);
      const b = vn.get(n);
      const dr = deg(a.rotation ?? [0, 0, 0, 1], b.rotation ?? [0, 0, 0, 1]);
      const dt = dist(a.translation ?? [0, 0, 0], b.translation ?? [0, 0, 0]);
      if (dr > 0.5) rotOff.push(`${n} ${dr.toFixed(1)}`);
      if (dr > worstR.d) worstR = { bone: n, d: dr };
      if (dt > worstT.d) worstT = { bone: n, d: dt };
    }
    console.log(`\n${rig.id} against V's skeleton (from the clip export's nodes): ${rn.size} nodes, V ${vn.size}; shared ${shared.length}, only V's ${onlyV.length}`);
    console.log(`  rest rotation: worst ${worstR.bone} ${worstR.d.toFixed(2)} deg; over 0.5 deg: ${rotOff.length}${rotOff.length ? ` (${rotOff.slice(0, 12).join(", ")}${rotOff.length > 12 ? " ..." : ""})` : ""}`);
    console.log(`  rest translation: worst ${worstT.bone} ${(worstT.d * 100).toFixed(2)} cm`);
    // Parents of V's extra bones: where they hang.
    const parentOf = new Map();
    vGlb.json.nodes.forEach((n) => (n.children ?? []).forEach((c) => parentOf.set(vGlb.json.nodes[c].name, n.name)));
    const byParent = new Map();
    for (const n of onlyV) {
      const p = parentOf.get(n) ?? "(top)";
      const top = rn.has(p) ? p : "(another of V's)";
      byParent.set(top, [...(byParent.get(top) ?? []), n]);
    }
    if (rig.id === "man_base") {
      console.log(`  V's extra bones by the shared bone they hang from:`);
      for (const [p, ns] of byParent) console.log(`    ${p}: ${ns.join(" ")}`);
    }
  }

  // What V's own idle keys, and what moves.
  const clip = vGlb.json.animations?.[0];
  const nodes = vGlb.json.nodes;
  const keyed = new Map();
  for (const c of clip.channels) {
    const name = nodes[c.target.node].name;
    const s = clip.samplers[c.sampler];
    const vals = ac.readAccessor(vGlb, s.output);
    let range = 0;
    for (const v of vals) {
      const d = c.target.path === "rotation" ? deg(v, vals[0]) : c.target.path === "translation" ? dist(v, vals[0]) * 100 : 0;
      range = Math.max(range, d);
    }
    keyed.set(`${name}/${c.target.path}`, range);
  }
  const ref = await ac.referenceClip(bridge, cache, ac.Rigs.man_base);
  const npc = new Set(ref.json.nodes.map((n) => n.name));
  const extra = [...keyed.entries()].filter(([k]) => !npc.has(k.split("/")[0]));
  console.log(`\nV's idle ${clip.name}: ${clip.channels.length} channels; on V's extra bones ${extra.length}`);
  console.log(`  moving (rotation over 1 deg, translation over 0.5 cm): ${extra.filter(([k, r]) => r > (k.endsWith("rotation") ? 1 : 0.5)).map(([k, r]) => `${k} ${r.toFixed(1)}`).join(", ") || "none"}`);
  const keyedBones = new Set(extra.map(([k]) => k.split("/")[0]));
  const vExtra = nodes.map((n) => n.name).filter((n) => !npc.has(n));
  console.log(`  V's extra bones it leaves unkeyed: ${vExtra.filter((n) => !keyedBones.has(n)).join(" ") || "none"}`);
  const npcClipChannels = ref.json.animations[0].channels.length;
  console.log(`  the NPC idle keys ${npcClipChannels} channels`);
  console.log(`  extras of V's clip: ${JSON.stringify(clip.extras ?? {}).slice(0, 600)}`);
} finally {
  client.stop();
}
