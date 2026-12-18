// Hold Together (REDcode's pair mode, PM3): hands kept on a body that moves, on the real rigs' standing poses.
//   npm run build && node scripts/check-pair-hold.mjs <REDbridge.exe> <game folder>
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import * as core from "../dist/index.mjs";

const [exe, game] = process.argv.slice(2);
if (!exe || !game) throw new Error("Give REDbridge.exe and the game folder");
let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const { BridgeClient } = createRequire(new URL("../../../extensions/redcode/package.json", import.meta.url))("./dist/bridgeClient.js");
const client = new BridgeClient({ exe, gamePath: game });
client.start();
const cm = (m) => `${(m * 100).toFixed(2)} cm`;
try {
  const bridge = core.asBridge(client);
  const cacheDir = path.join(os.tmpdir(), "anim-core-check-pair");
  const stand = async (id, seconds) => core.framesOf(core.readGlb((await core.standingGlb(bridge, cacheDir, core.Rigs[id], seconds, id)).glb));
  /** Leaning from side to side at the waist, so a shoulder travels. */
  const sway = (f, degrees, phase = 0) => {
    const rest = f.rot.get("Spine")[0];
    f.rot.set("Spine", f.rot.get("Spine").map((_, i) => core.qnorm(core.qmul(rest, core.qaxis([0, 1, 0], degrees * Math.sin((2 * Math.PI * i) / 60 + phase))))));
    return f;
  };
  const man = sway(await stand("man_base", 3), 12);
  const woman = sway(await stand("woman_base", 3), 9, 1.2);
  const place = { right: 0, forward: 0.42, up: 0, turn: 180 };
  const shoulder = { name: "left shoulder", bone: "LeftArm", at: [-0.03, 0.06, 0.02], out: core.norm([-0.2, 0.9, 0.3]) };
  const arm = { name: "right forearm", bone: "RightForeArm", at: [-0.12, -0.04, 0], out: [0, -1, 0] };
  const hold = (id, by, hand, point, more = {}) => ({ id, by, hand, point, from: 0.6, to: 2.2, blend: 0.4, flat: true, ...more });

  // Where a palm and a point are, worked out here on their own, in the leader's space.
  const M = core.placeMatrix(place);
  const through = ([x, y, z], w = 1) => [0, 1, 2].map((r) => M[r] * x + M[r + 4] * y + M[r + 8] * z + M[r + 12] * w);
  const measure = (clips, h, i) => {
    const w = clips.map((f) => core.worldAt(f, core.skeletonOf(f.json.nodes), Math.min(i, f.count - 1)));
    const at = (who, bone, v) => { const p = core.add(w[who].p.get(bone), core.qrot(w[who].r.get(bone), v)); return who === 1 ? through(p) : p; };
    const dir = (who, bone, v) => { const p = core.qrot(w[who].r.get(bone), v); return who === 1 ? through(p, 0) : p; };
    const palm = core.Palms[h.hand];
    return { gap: core.len(core.sub(at(h.by, h.hand, palm.at), at(1 - h.by, h.point.bone, h.point.at))), facing: core.dot(dir(h.by, h.hand, palm.out), dir(1 - h.by, h.point.bone, h.point.out)), point: at(1 - h.by, h.point.bone, h.point.at) };
  };
  const during = (clips, h) => { const l = []; for (let i = Math.ceil(h.from * 30); i <= h.to * 30; i++) l.push(measure(clips, h, i)); return l; };
  const worst = (clips, h) => Math.max(...during(clips, h).map((x) => x.gap));

  // 1. One hand on a shoulder that moves.
  const a = hold("a", 0, "RightHand", shoulder);
  const one = core.bakeHolds([man, woman], place, [a]);
  const path3 = during(one.clips, a);
  const travel = Math.max(...path3.map((x) => core.len(core.sub(x.point, path3[0].point))));
  check(worst(one.clips, a) < 0.001, `a palm stays on a shoulder that moves ${cm(travel)}: ${cm(worst(one.clips, a))} off at most (${cm(worst([man, woman], a))} without the hold)`);
  check(Math.min(...path3.map((x) => -x.facing)) > 0.999, "the palm lies flat on it, facing the body");
  check(one.report.holds[0].miss < 0.001, "and the report says so");
  // The bend of the wrist: between the forearm and the fingers.
  const bend = (f, i) => { const w = core.worldAt(f, core.skeletonOf(f.json.nodes), i); const fore = core.norm(core.sub(w.p.get("RightHand"), w.p.get("RightForeArm"))); return (Math.acos(Math.min(1, core.dot(fore, core.qrot(w.r.get("RightHand"), core.Palms.RightHand.fingers)))) * 180) / Math.PI; };
  const bends = [18, 30, 45, 60].map((i) => bend(one.clips[0], i));
  check(Math.max(...bends) < 60, `the wrist bends as a wrist can (${Math.max(...bends).toFixed(0)}° at most)`);
  const same = (f, g, bones, i) => bones.every((b) => f.rot.get(b)[i].every((x, k) => Math.abs(x - g.rot.get(b)[i][k]) < 1e-9));
  const arms = ["RightArm", "RightForeArm", "RightHand"];
  check([0, 5, 89].every((i) => same(one.clips[0], man, arms, i)) && !same(one.clips[0], man, arms, 40), "outside the hold and its blends the clip is as it was");
  const all = [...man.rot.keys()].filter((b) => !arms.includes(b));
  check(all.every((b) => same(one.clips[0], man, [b], 40)) && [...woman.rot.keys()].every((b) => same(one.clips[1], woman, [b], 40)), "only the holding arm changes");

  // 2. The blends have no jump.
  const hand = one.clips[0].rot.get("RightForeArm");
  const steps = hand.slice(1).map((q, i) => (2 * Math.acos(Math.min(1, Math.abs(core.qmul(q, core.qconj(hand[i]))[3]))) * 180) / Math.PI);
  check(Math.max(...steps) < 25, `the arm goes there and back smoothly (at most ${Math.max(...steps).toFixed(0)}° in a frame)`);

  // 3. Both hold the other's shoulder at once.
  const b = hold("b", 1, "RightHand", shoulder);
  const both = core.bakeHolds([man, woman], place, [a, b]);
  check(worst(both.clips, a) < 0.001 && worst(both.clips, b) < 0.001, `both at once: ${cm(worst(both.clips, a))} and ${cm(worst(both.clips, b))} off at most`);

  // 4. Each holds the other's forearm: the two arms move each other.
  const c = hold("c", 0, "RightHand", arm);
  const d = hold("d", 1, "RightHand", arm);
  const grip = core.bakeHolds([man, woman], place, [c, d]);
  check(worst(grip.clips, c) < 0.001 && worst(grip.clips, d) < 0.001, `a grip on each other's forearms: ${cm(worst(grip.clips, c))} and ${cm(worst(grip.clips, d))} off at most`);

  check(Math.abs(grip.report.holds[0].miss - worst(grip.clips, c)) < 1e-4, "and what it reports is what is there");

  // 5. Too far to reach: told, with the moment.
  const far = core.bakeHolds([man, woman], { ...place, forward: 1.2 }, [a]);
  check(far.report.holds[0].miss > 0.1 && far.report.holds[0].at >= 0.6, `out of reach is told: ${cm(far.report.holds[0].miss)} short at ${far.report.holds[0].at.toFixed(2)} s`);

  // 6. A twist turns the hand on the spot; a hand not laid flat keeps its own turn.
  const t = hold("t", 0, "RightHand", shoulder, { twist: 40 });
  const twisted = core.bakeHolds([man, woman], place, [t]);
  check(worst(twisted.clips, t) < 0.001 && Math.min(...during(twisted.clips, t).map((x) => -x.facing)) > 0.999, "a twisted hand stays on the point, flat");
  const free = hold("f", 0, "RightHand", shoulder, { flat: false });
  const kept = core.bakeHolds([man, woman], place, [free]);
  const turn = (f) => core.worldAt(f, core.skeletonOf(f.json.nodes), 40).r.get("RightHand");
  check(Math.abs(core.qmul(turn(kept.clips[0]), core.qconj(turn(man)))[3]) > 0.99999 && worst(kept.clips, free) < 0.001, "a hand not laid flat keeps its clip's turn");

  // 7. End as It Began.
  const open = sway(await stand("player_woman", 3), 12, 0.8);
  const ended = core.endAsBegan(open, 0.4);
  const jump = (f) => core.endJump(core.writeFrames(f, "x"));
  check(jump(open).degrees > 1 && jump(ended).cm < 0.01 && jump(ended).degrees < 0.1, `a clip that stops ${jump(open).cm.toFixed(1)} cm and ${jump(open).degrees.toFixed(0)}° away ends where it began`);
  check(same(ended, open, ["Spine"], 60), "and is untouched before its last 0.4 s");
  check(core.holdProblem(a) === undefined && !!core.holdProblem({ ...a, to: 0.1 }) && !!core.holdProblem({ ...a, point: { ...shoulder, out: [0, 0, 0] } }), "a hold that is not complete is refused");
} finally {
  client.stop();
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
