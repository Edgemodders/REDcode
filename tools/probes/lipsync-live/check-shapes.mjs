// Spike LS2: works out, from the graph build-shapes.mjs wrote, what each sent shape does to the face's tracks once the
// easing has settled: with nothing sent every hold is times 1 and nothing is added (nobody's face changes); with a
// shape sent the holds are let go and its poses are added by their weights. Needs REDbridge.
// Usage: node tools/probes/lipsync-live/check-shapes.mjs <the written woman_average_sermo.animgraph>
import { createRequire } from "node:module";

const core = createRequire(import.meta.url)("../../../packages/lipsync-core/scripts/bridge.cjs");
const { client, call } = await core.startBridge();
let file;
try {
  file = JSON.parse((await call("cr2w.fileToJson", { file: process.argv[2] })).json);
} finally {
  client.stop();
}
const nodes = new Map();
const walk = (o) => {
  if (Array.isArray(o)) return o.forEach(walk);
  if (!o || typeof o !== "object") return;
  if (o.HandleId !== undefined && o.Data) nodes.set(String(o.HandleId), o.Data);
  Object.values(o).forEach(walk);
};
walk(file);
const at = (link) => (link?.node ? (link.node.Data ?? nodes.get(String(link.node.HandleRefId))) : undefined);
function value(node, sent) {
  if (node.$type === "animAnimNode_FloatConstant") return node.value;
  if (node.$type === "animAnimNode_FloatInput") return sent[node.name.$value] ?? 0;
  if (node.$type === "animAnimNode_DampFloat") return value(at(node.inputNode), sent);
  if (node.$type !== "animAnimNode_FloatMathOp") throw new Error(`not a node this check knows: ${node.$type}`);
  const a = value(at(node.firstInputNode), sent);
  const b = value(at(node.secondInputNode), sent);
  return { AGMO_Add: a + b, AGMO_Subtract: a - b, AGMO_Multiply: a * b, AGMO_Abs: Math.abs(a) }[node.operationType];
}
const near = (a, b) => Math.abs(a - b) < 1e-4;
let bad = 0;
const cases = [[{}, 1], ...core.MouthShapes.map((s) => [{ [s.id]: 1 }, 0]), [{ aa: 0.5 }, 0.5], [{ aa: 1, oo: 1 }, 0]];
for (const [weights, hold] of cases) {
  const sent = core.mouthFeatureFields(weights);
  const holds = [];
  const added = {};
  for (const d of nodes.values()) {
    if (d.$type !== "animAnimNode_FloatTrackModifier" || !at(d.floatInputNode)) continue;
    const v = value(at(d.floatInputNode), sent);
    if (d.operationType === "Multiply") holds.push(v);
    else if (v) added[d.floatTrack.name.$value] = (added[d.floatTrack.name.$value] ?? 0) + v;
  }
  const want = {};
  for (const [id, weight] of Object.entries(weights)) {
    for (const [pose, w] of Object.entries(core.livePoses(core.MouthShapes.find((s) => s.id === id)))) want[`${pose}LipsyncPoseOutput`] = (want[`${pose}LipsyncPoseOutput`] ?? 0) + weight * w;
  }
  const ok = holds.length === core.MouthHolds.length && holds.every((v) => near(v, hold)) && Object.keys(added).length === Object.keys(want).length && Object.entries(added).every(([n, v]) => near(v, want[n]));
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${JSON.stringify(weights)}: holds times ${holds[0]}, ${Object.keys(added).length} tracks added to`);
}
process.exit(bad ? 1 : 0);
