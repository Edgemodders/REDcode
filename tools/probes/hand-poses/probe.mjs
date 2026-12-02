// The hand pose probe (REDcode's docs/design/animation-timeline.md, Hand poses, TL10): which of the game's own clips
// hold good hand poses (fist, relaxed, open, point, phone grip) on man_base and woman_base. For each clip of the sets
// below it reads the right hand at every frame and measures each finger's bend (the angle of each joint's local turn
// from the rest pose, summed along the finger), the thumb's, and the spread; then ranks the moments for each pose.
//   node tools/probes/hand-poses/probe.mjs [--side Left|Right] [--json out.json]
// The exe and game come from REDBRIDGE_EXE and REDCODE_GAME_PATH, else VS Code's settings. Build the extension and
// anim-core first. Reads only; the exports go in a cache under the temp folder (game data, never in the repo), and
// the output names clips and moments, never their angles' source data.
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

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const side = arg("side", "Right");
const jsonOut = arg("json", undefined);

const BS = String.fromCharCode(92);
const p = (...parts) => parts.join(BS);
const Sets = {
  man: [
    p("base", "animations", "ui", "photomode", "photomode__male__idle.anims"),
    p("base", "animations", "ui", "photomode", "photomode__male__action.anims"),
    p("ep1", "animations", "ui", "photomode", "ep1_photomode__male__idle.anims"),
    p("ep1", "animations", "ui", "photomode", "ep1_photomode__male__action.anims"),
    p("base", "animations", "npc", "generic_characters", "male_average", "interactive_scene", "generic_male_average__stand__2h_on_sides__01.anims"),
  ],
  woman: [
    p("base", "animations", "ui", "photomode", "photomode__female__idle.anims"),
    p("base", "animations", "ui", "photomode", "photomode__female__action.anims"),
    p("ep1", "animations", "ui", "photomode", "ep1_photomode__female__idle.anims"),
    p("ep1", "animations", "ui", "photomode", "ep1_photomode__female__action.anims"),
    p("base", "animations", "npc", "generic_characters", "female_average", "interactive_scene", "generic_female_average__stand__2h_on_sides__01.anims"),
  ],
};
// The crowd's phone clip, read over the stretch the phone is out (phone_on at frame 124, phone_off at 660).
const PhoneClip = "stand__2h_on_sides__01__wait_long__01";

const exe = process.env.REDBRIDGE_EXE || setting("redcode.bridgePath");
const gamePath = process.env.REDCODE_GAME_PATH || setting("redcode.gamePath");
const cache = path.join(os.tmpdir(), "hand-poses-cache");
const client = new BridgeClient({ exe, gamePath });
const bridge = ac.asBridge(client);
client.start();

const deg = (q) => (2 * Math.acos(Math.min(1, Math.abs(q[3]))) * 180) / Math.PI;
const rel = (rest, q) => ac.qmul(ac.qconj(rest), q);
const Fingers = ["Thumb", "Index", "Middle", "Ring", "Pinky"];

/** The finger's joints on this rig, base first: the InHand bone, then the numbered ones. */
function chainOf(names, finger) {
  return [`${side}InHand${finger}`, ...[1, 2, 3].map((n) => `${side}Hand${finger}${n}`)].filter((n) => names.includes(n));
}

function measure(f) {
  const names = [...f.rot.keys()];
  const rest = new Map(f.json.nodes.filter((n) => n.name).map((n) => [n.name, n.rotation ?? [0, 0, 0, 1]]));
  const chains = Object.fromEntries(Fingers.map((fi) => [fi, chainOf(names, fi)]));
  const keyed = new Set(f.keyed.map((k) => k.split("/")[0]));
  const fingerKeyed = Fingers.some((fi) => chains[fi].slice(1).some((b) => keyed.has(b)));
  const frames = [];
  for (let i = 0; i < f.count; i++) {
    const bend = {};
    for (const fi of Fingers) {
      // The numbered joints' bends (the InHand bone is the palm's, measured on its own).
      bend[fi] = chains[fi].slice(1).map((b) => Math.round(deg(rel(rest.get(b), f.rot.get(b)[i]))));
      bend[`${fi}Base`] = chains[fi][0] ? Math.round(deg(rel(rest.get(chains[fi][0]), f.rot.get(chains[fi][0])[i]))) : 0;
    }
    frames.push(bend);
  }
  return { fingerKeyed, frames, chains };
}

const sum = (a) => a.reduce((s, x) => s + x, 0);
const curlOf = (b) => ({
  thumb: sum(b.Thumb),
  index: sum(b.Index),
  middle: sum(b.Middle),
  ring: sum(b.Ring),
  pinky: sum(b.Pinky),
});

// The score of a moment for each pose: higher is better.
const Poses = {
  fist: (c) => c.index + c.middle + c.ring + c.pinky + 0.5 * c.thumb - 2 * Math.max(0, 200 - Math.min(c.index, c.middle, c.ring, c.pinky)),
  relaxed: (c) => -[c.index, c.middle, c.ring, c.pinky].reduce((s, x, k) => s + Math.abs(x - (60 + 15 * k)), 0) - Math.abs(c.thumb - 30),
  open: (c) => -(c.index + c.middle + c.ring + c.pinky + c.thumb),
  point: (c) => -2 * c.index + c.middle + c.ring + c.pinky - 3 * Math.max(0, 180 - Math.min(c.middle, c.ring, c.pinky)),
};

const rows = [];
for (const [body, sets] of Object.entries(Sets)) {
  for (const set of sets) {
    let file;
    try {
      file = await ac.exportGame(bridge, cache, set, ".anims.glb", {}, "anims");
    } catch (e) {
      console.log(`${set}: not exported (${e.message})`);
      continue;
    }
    const head = ac.readGlbHead(file);
    const clips = (head.json.animations ?? []).map((a) => a.name);
    const onlyPhone = set.includes("2h_on_sides");
    for (const clip of clips) {
      if (onlyPhone && clip !== PhoneClip) continue;
      let f;
      try {
        const g = ac.clipOf(file, clip);
        f = ac.framesOfData(ac.parseGlb(ac.writeGlb(g.json, g.bin)));
      } catch (e) {
        console.log(`${clip}: not read (${e.message})`);
        continue;
      }
      const m = measure(f);
      if (!m.fingerKeyed) continue;
      const from = onlyPhone ? 124 : 0;
      const to = onlyPhone ? Math.min(660, f.count - 1) : f.count - 1;
      for (let i = from; i <= to; i += onlyPhone ? 3 : 1) {
        const c = curlOf(m.frames[i]);
        rows.push({ body, set, clip, frame: i, seconds: +(i / f.fps).toFixed(2), frames: f.count, curl: c, joints: m.frames[i], phone: onlyPhone });
      }
    }
  }
}
client.stop?.();

const best = {};
for (const body of Object.keys(Sets)) {
  const mine = rows.filter((r) => r.body === body && !r.phone);
  best[body] = {};
  for (const [pose, score] of Object.entries(Poses)) {
    // One moment per clip, its best; the clips ranked.
    const perClip = new Map();
    for (const r of mine) {
      const s = score(r.curl);
      const k = `${r.set}|${r.clip}`;
      if (!perClip.has(k) || perClip.get(k).s < s) perClip.set(k, { s, r });
    }
    best[body][pose] = [...perClip.values()].sort((a, b) => b.s - a.s).slice(0, 6).map(({ s, r }) => ({ score: Math.round(s), set: r.set.split(BS).pop(), clip: r.clip, frame: r.frame, seconds: r.seconds, curl: r.curl, joints: { Thumb: r.joints.Thumb, ThumbBase: r.joints.ThumbBase, Index: r.joints.Index, Middle: r.joints.Middle, Ring: r.joints.Ring, Pinky: r.joints.Pinky } }));
  }
  // The phone grip: the crowd clip's hand over the stretch the phone is out, its most common shape.
  const phone = rows.filter((r) => r.body === body && r.phone);
  if (phone.length) {
    const mid = phone[Math.floor(phone.length / 2)];
    best[body].phone = { clip: mid.clip, set: mid.set.split(BS).pop(), samples: phone.length, mid: { frame: mid.frame, seconds: mid.seconds, curl: mid.curl, joints: mid.joints }, range: Object.fromEntries(Object.keys(mid.curl).map((k) => [k, [Math.min(...phone.map((r) => r.curl[k])), Math.max(...phone.map((r) => r.curl[k]))]])) };
  }
}

const fmt = (c) => `T${c.thumb} I${c.index} M${c.middle} R${c.ring} P${c.pinky}`;
for (const [body, poses] of Object.entries(best)) {
  console.log(`\n=== ${body} (${side} hand)`);
  for (const [pose, list] of Object.entries(poses)) {
    if (pose === "phone") {
      console.log(`  phone grip: ${list.clip}, ${list.samples} samples; at ${list.mid.seconds}s ${fmt(list.mid.curl)}; ranges ${JSON.stringify(list.range)}`);
      continue;
    }
    console.log(`  ${pose}:`);
    for (const x of list) console.log(`    ${x.score.toString().padStart(6)}  ${x.set} / ${x.clip} @${x.frame} (${x.seconds}s)  ${fmt(x.curl)}  thumb ${x.joints.Thumb.join("/")} base ${x.joints.ThumbBase}  middle ${x.joints.Middle.join("/")}`);
  }
}
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(best, null, 1));
process.exit(0);
