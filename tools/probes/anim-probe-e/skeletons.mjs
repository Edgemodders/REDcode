// Probe E, part 2 (REDcode's docs/design/animation-tools.md, AT4): V's two skeletons and V's bodies on them.
//   node tools/probes/anim-probe-e/skeletons.mjs
// - V's idle clip: for V's extra bones (not on man_base), is the clip's held value the rig's rest pose (the export's node)?
// - V's male and female bodies exported skinned on player_man_skeleton.rig and player_woman_skeleton.rig (what REDcode's
//   animation view would show), and how far the two skeletons differ from each other and from man_base / woman_base.
// Reads only; exports go in the temp cache (game data, never in the repo).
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
client.start();

const deg = (q1, q2) => {
  const d = Math.abs(q1[0] * q2[0] + q1[1] * q2[1] + q1[2] * q2[2] + q1[3] * q2[3]);
  return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI;
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const P = "base\\characters\\entities\\player\\";
const B = "base\\characters\\common\\player_base_bodies\\";
const VIDLE = "base\\animations\\player\\interactive_scene\\player_male__stand_thorton_mackinaw__2h_on_sides__01.anims";

try {
  const vGlb = ac.readGlb(fs.readFileSync(await ac.exportGame(bridge, cache, VIDLE, ".anims.glb", {}, "anims")));
  const npc = new Set(ac.readGlb(fs.readFileSync(await ac.exportGame(bridge, cache, ac.Rigs.man_base.referenceSet, ".anims.glb", {}, "anims"))).json.nodes.map((n) => n.name));
  const clip = vGlb.json.animations[0];
  let worst = { k: "", d: 0 };
  let off = 0;
  for (const c of clip.channels) {
    const node = vGlb.json.nodes[c.target.node];
    if (npc.has(node.name)) continue;
    const v0 = ac.readAccessor(vGlb, clip.samplers[c.sampler].output)[0];
    const rest = c.target.path === "rotation" ? node.rotation ?? [0, 0, 0, 1] : c.target.path === "translation" ? node.translation ?? [0, 0, 0] : node.scale ?? [1, 1, 1];
    const d = c.target.path === "rotation" ? deg(v0, rest) : c.target.path === "translation" ? dist(v0, rest) * 100 : dist(v0, rest);
    if (d > (c.target.path === "rotation" ? 0.1 : 0.05)) off++;
    if (d > worst.d) worst = { k: `${node.name}/${c.target.path}`, d };
  }
  console.log(`V's idle, extra bones: held values off the rest pose: ${off}; worst ${worst.k} ${worst.d.toFixed(3)}`);
  const paths = new Set(clip.channels.map((c) => c.target.path));
  console.log(`  channel kinds: ${[...paths].join(", ")}; frames ${ac.readAccessor(vGlb, clip.samplers[0].input).length}`);

  const bodies = {
    man: { body: `${B}player_man_average\\t0_000_pma_base__full.mesh`, rig: `${P}player_man_skeleton.rig`, deform: ac.Rigs.man_base.deformations },
    woman: { body: `${B}player_female_average\\t0_000_pwa_base__full.mesh`, rig: `${P}player_woman_skeleton.rig`, deform: ac.Rigs.woman_base.deformations },
  };
  const deformRigs = (await client.request("archive.search", { query: "deformations", limit: 400 })).items.map((i) => i.name).filter((n) => /player.*\.rig$/i.test(n));
  console.log(`player deformation rigs in the archives: ${deformRigs.join(", ") || "none"}`);
  const skel = {};
  for (const [k, b] of Object.entries(bodies)) {
    try {
      const f = await ac.exportGame(bridge, cache, b.body, ".glb", { rigs: [b.rig, b.deform], meshMaterials: false }, "rigged");
      const g = ac.readGlb(fs.readFileSync(f));
      skel[k] = new Map(g.json.nodes.filter((n) => n.name).map((n) => [n.name, n]));
      const skins = g.json.skins ?? [];
      console.log(`\nV ${k}: ${path.basename(f)} ${(fs.statSync(f).size / 1e6).toFixed(1)} MB, ${skins.length} skins, joints ${skins.map((s) => s.joints.length).join("/")}, meshes ${(g.json.meshes ?? []).length}`);
    } catch (e) {
      console.log(`\nV ${k}: could not export on ${b.rig}: ${e.message}`);
    }
  }
  const vn = new Map(vGlb.json.nodes.map((n) => [n.name, n]));
  const compare = (label, a, b) => {
    if (!a || !b) return;
    const shared = [...a.keys()].filter((n) => b.has(n));
    let wr = { n: "", d: 0 };
    let wt = { n: "", d: 0 };
    for (const n of shared) {
      const dr = deg(a.get(n).rotation ?? [0, 0, 0, 1], b.get(n).rotation ?? [0, 0, 0, 1]);
      const dt = dist(a.get(n).translation ?? [0, 0, 0], b.get(n).translation ?? [0, 0, 0]);
      if (dr > wr.d) wr = { n, d: dr };
      if (dt > wt.d) wt = { n, d: dt };
    }
    console.log(`${label}: shared ${shared.length}; worst rotation ${wr.n} ${wr.d.toFixed(2)} deg, worst translation ${wt.n} ${(wt.d * 100).toFixed(2)} cm`);
  };
  console.log("");
  compare("V man body's skeleton vs V's idle clip nodes", skel.man, vn);
  compare("V woman body's skeleton vs V's idle clip nodes", skel.woman, vn);
  compare("V man vs V woman skeleton", skel.man, skel.woman);
  const wb = ac.readGlb(fs.readFileSync(await ac.exportGame(bridge, cache, ac.Rigs.woman_base.referenceSet, ".anims.glb", {}, "anims")));
  compare("V woman skeleton vs woman_base clip nodes", skel.woman, new Map(wb.json.nodes.map((n) => [n.name, n])));
  if (skel.woman) console.log(`V woman skeleton nodes: ${skel.woman.size}; missing from V's idle: ${[...skel.woman.keys()].filter((n) => !vn.has(n)).slice(0, 20).join(" ") || "none"}`);
} finally {
  client.stop();
}
