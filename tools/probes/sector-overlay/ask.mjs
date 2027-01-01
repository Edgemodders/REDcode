// An assistant draws in the sector view (REDcode issue #35, P5; SV-35 to SV-41 in docs/testing.md): calls
// redcode-mcp's sector_overlay_set and sector_overlay_clear as an assistant does, and prints each answer. It writes
// nothing but the request REDcode's window reads. Needs npm run mcp:build, and a REDcode window for all but "wrong".
//
//   node tools/probes/sector-overlay/ask.mjs draw | again | quiet | place | wrong | clear-one | clear
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../packages/redcode-mcp/", import.meta.url));
const require = createRequire(root + "package.json");
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { StdioClientTransport } = require("@modelcontextprotocol/sdk/client/stdio.js");

// Corpo Plaza's rest area: two benches (#67, #68) with a planter between them.
const sector = "base\\worlds\\03_night_city\\_compiled\\default\\exterior_-22_7_0_0.streamingsector";
const lamps = {
  title: "Where the lamps would stand",
  id: "lamps",
  sector,
  colour: "#3CE6F0",
  items: [
    { kind: "point", label: "Lamp 1", position: [-1346, 452, 9], yaw: 90 },
    { kind: "point", label: "Lamp 2", position: [-1343, 452, 9], shape: "ring" },
    { kind: "box", label: "Kiosk", position: [-1344, 455, 10], size: [2, 1, 2], rotation: [0, 0, 0.3826834, 0.9238795], colour: "#ffcc00" },
    { kind: "volume", label: "Keep clear", outline: [[-1348, 449, 9], [-1342, 449, 9], [-1342, 451, 9], [-1348, 451, 9]], height: 1.5 },
  ],
  nodes: [{ entry: 68, look: "highlight" }],
};
const one = (title, id, more) => ({ title, id, sector, items: [{ kind: "point", label: title, position: [-1344, 450, 9] }], ...more });
const calls = {
  draw: [["set", lamps]],
  // The same id draws it anew; one mesh that is nowhere and one entry the sector does not have are said back.
  again: [["set", { ...lamps, items: [...lamps.items.slice(0, 1), { kind: "mesh", mesh: "base\\nothing\\here.mesh", position: [-1344, 450, 9] }], nodes: [{ entry: 999999, look: "ghost" }] }]],
  quiet: [["set", one("A quiet mark", "quiet", { show: false })]],
  // No sector named: the one with the most things round the first place.
  place: [["set", { title: "Found by its place", items: [{ kind: "point", label: "Here", position: [-1346, 452, 9] }] }]],
  wrong: [["set", { title: "No size", sector, items: [{ kind: "box", position: [0, 0, 0] }] }], ["set", { title: "Nothing" }]],
  "clear-one": [["clear", { id: "quiet" }]],
  clear: [["clear", {}]],
}[process.argv[2] ?? "draw"];
if (!calls) throw new Error("draw, again, quiet, place, wrong, clear-one or clear");

const client = new Client({ name: "sector-overlay", version: "1.0.0" });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [root + "dist/server.cjs"], stderr: "ignore", env: process.env }));
for (const [what, args] of calls) {
  const started = Date.now();
  const r = await client.callTool({ name: `sector_overlay_${what}`, arguments: args }, undefined, { timeout: 240000 });
  console.log(`sector_overlay_${what}: ${r.isError ? "refused" : "done"} in ${Date.now() - started} ms\n${r.content[0].text}`);
}
await client.close();
