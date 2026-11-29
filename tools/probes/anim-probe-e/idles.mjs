// Probe E, part 3: V's standing idles in interactive_scene, with the rig each set is on and its clips' lengths.
//   node tools/probes/anim-probe-e/idles.mjs [filter]
// Reads only. Which set can be the reference for a clip made for each of V's skeletons.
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
const client = new BridgeClient({ exe: process.env.REDBRIDGE_EXE || setting("redcode.bridgePath"), gamePath: process.env.REDCODE_GAME_PATH || setting("redcode.gamePath") });
client.start();
const filter = new RegExp(process.argv[2] ?? "stand", "i");
try {
  const sets = (await client.request("archive.search", { query: "base\\animations\\player\\interactive_scene\\", limit: 4000 })).items
    .map((i) => i.name)
    .filter((n) => /\.anims$/i.test(n) && filter.test(path.basename(n)));
  for (const s of sets.sort()) {
    const doc = await client.request("cr2w.open", { path: s });
    try {
      const rig = await client.request("cr2w.getNode", { doc: doc.doc, path: "rig", offset: 0, limit: 10 });
      const info = await client.request("anims.info", { path: s }).catch(() => undefined);
      const clips = (info?.clips ?? info?.animations ?? []).map((c) => `${c.name ?? c}${c.duration ? ` ${Number(c.duration).toFixed(1)}s` : ""}`);
      console.log(`${path.basename(s)} | ${JSON.stringify(rig.value ?? rig.preview ?? rig).slice(0, 120)} | ${clips.slice(0, 4).join(", ")}`);
    } finally {
      await client.request("cr2w.close", { doc: doc.doc });
    }
  }
} finally {
  client.stop();
}
