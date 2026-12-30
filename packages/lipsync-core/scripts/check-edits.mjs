// Check of the changes by hand over a line's lips (docs/design/made-lines.md, W5). No game, no VS Code.
// Usage (after npm run build --workspace packages/lipsync-core): node scripts/check-edits.mjs
import { createRequire } from "node:module";

const core = createRequire(import.meta.url)("../dist/index.cjs");
const failed = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed.push(what);
};
const near = (a, b, by = 0.01) => Math.abs(a - b) <= by;

// Two seconds: the jaw opens once, at 1 s; the two lip corners hold 0.4; a brow sits still; an envelope is the game's.
const track = (name, part, keys, group = "lipsync") => ({ name, group, part, keys, min: 0, max: Math.max(...keys.filter((_, i) => i % 2)) });
const clip = {
  set: "s", clip: "f_1", seconds: 2, fps: 30, frames: 60, trackCount: 414, held: [],
  tracks: [
    track("jaw_mid_openLipsyncPoseOutput", "jaw", [0, 0, 0.8, 0, 1, 0.6, 1.2, 0, 2, 0]),
    track("lips_l_corner_upLipsyncPoseOutput", "lips", [0, 0.4, 2, 0.4]),
    track("lips_r_corner_upLipsyncPoseOutput", "lips", [0, 0.4, 2, 0.4]),
    track("brows_l_raiseLipsyncPoseOutput", "brow", [0, 0.1, 2, 0.1]),
    track("lipSyncEnvelope", "other", [0, 1, 2, 1], "control"),
  ],
};
const was = JSON.stringify(clip);
const at = (c, i, s) => core.sampleTrack(c.tracks[i], s);
const top = (c, i) => {
  let best = [0, -1];
  for (let f = 0; f <= 60; f++) if (at(c, i, f / 30) > best[1]) best = [f / 30, at(c, i, f / 30)];
  return best;
};
const edit = (...e) => core.editLips(clip, e);
const jaw = { on: ["jaw"], from: 0.7, to: 1.3 };

check(core.editLips(clip, []) === clip && core.editLips(clip, undefined) === clip, "no changes: the same clip");
let c = edit({ kind: "strength", ...jaw, amount: 0.5 });
check(near(at(c, 0, 1), 0.3) && c.tracks[1] === clip.tracks[1] && near(c.tracks[0].max, 0.3), "half the strength halves the stretch, and other lanes are left alone");
c = edit({ kind: "strength", ...jaw, amount: 3 });
check(near(at(c, 0, 1), 1) && c.tracks[0].keys.every((v, i) => i % 2 === 0 || (v >= 0 && v <= 1)), "a pose never goes past 1 or below 0");
c = edit({ kind: "strength", on: ["lips"], from: 0.5, to: 1, amount: 0 });
check(near(at(c, 1, 0.75), 0) && near(at(c, 2, 0.5), 0) && near(at(c, 1, 0.4), 0.4) && near(at(c, 1, 1.1), 0.4), "it holds to the stretch's ends and is gone just outside them");
for (const by of [0.2, -0.3]) {
  c = edit({ kind: "time", ...jaw, amount: by });
  const [s, v] = top(c, 0);
  check(near(s, 1 + by, 0.034) && near(v, 0.6, 0.02), `${by} s in time: the jaw opens at ${s.toFixed(2)} s, as far as before`);
}
// Time never runs backwards: a rising ramp stays one.
const ramp = { ...clip, tracks: [track("jaw_mid_openLipsyncPoseOutput", "jaw", [0, 0, 2, 1])] };
for (const by of [0.3, -0.3]) {
  const v = core.editLips(ramp, [{ kind: "time", on: ["jaw"], from: 0.9, to: 1.1, amount: by }]).tracks[0].keys.filter((_, i) => i % 2);
  check(v.every((x, i) => i === 0 || x >= v[i - 1] - 1e-9), `${by} s on a short stretch: nothing plays backwards`);
}
c = edit({ kind: "smooth", ...jaw, amount: 0.1 });
check(at(c, 0, 1) < 0.45 && at(c, 0, 0.75) > 0.005 && near(at(c, 1, 1), 0.4), "smoothing lowers the peak and spreads it");
c = edit({ kind: "pull", on: ["lips_l_corner_up"], from: 0.8, to: 1.2, amount: 0.3, at: 1 });
check(near(at(c, 1, 1), 0.7) && near(at(c, 1, 0.8), 0.4) && near(at(c, 1, 1.2), 0.4) && c.tracks[2] === clip.tracks[2], "a pull lifts one curve where it was grabbed, down to nothing at the ends");
c = edit({ kind: "strength", ...jaw, amount: 0.5 }, { kind: "strength", ...jaw, amount: 2 });
check(near(at(c, 0, 1), 0.6), "changes go one over the other, in order");
c = edit({ kind: "strength", on: ["jaw", "lips", "tongue", "brow", "eye", "rest"], from: 0, to: 2, amount: 0 });
check(c.tracks.slice(0, 4).every((t) => t.max === 0) && c.tracks[4] === clip.tracks[4], "every lane, but never the game's envelopes");
check(JSON.stringify(clip) === was, "the clip given is as it was");

const read = core.readLipEdits([
  { kind: "strength", on: ["jaw"], from: 0, to: 1, amount: 99, extra: "x" }, { kind: "time", on: ["jaw"], from: 1, to: 1, amount: 0.1 }, { kind: "constructor", on: ["jaw"], from: 0, to: 1, amount: 1 },
  { kind: "pull", on: ["jaw_mid_open"], from: 0, to: 1, amount: 0.1, at: 5 }, { kind: "smooth", on: ["../x"], from: 0, to: 1, amount: 0.1 }, null, { kind: "smooth", on: ["lips"], from: 0, to: 1, amount: "1" },
]);
check(JSON.stringify(read) === JSON.stringify([{ kind: "strength", on: ["jaw"], from: 0, to: 1, amount: 3 }]) && core.readLipEdits("x").length === 0, "what is not a change is left out of a record, and amounts are kept in range");

console.log(failed.length ? `\n${failed.length} failed` : "\nall passed");
process.exit(failed.length ? 1 : 0);
