// Can three.js's FBXLoader stand in for Blender? Reads an FBX with it and compares every bone's place, at each of the
// recording's frames, with sample.py's numbers.
//   node three-read.mjs <file.fbx> <sample.json>
import * as fs from "node:fs";
import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";

const [file, json] = process.argv.slice(2);
// Textures are not wanted, and Node has no page to load them in.
THREE.TextureLoader.prototype.load = () => new THREE.Texture();
const t0 = performance.now();
const b = fs.readFileSync(file);
const root = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "");
console.log("read in", Math.round(performance.now() - t0), "ms; clips", root.animations.map((a) => `${a.name} ${a.duration.toFixed(3)} s, ${a.tracks.length} tracks`), "root scale", root.scale.toArray(), "turn", root.quaternion.toArray().map((v) => +v.toFixed(3)));
const s = JSON.parse(fs.readFileSync(json, "utf8"));
const bones = new Map();
root.traverse((o) => o.isBone && !bones.has(o.name) && bones.set(o.name, o));
console.log("bones", bones.size, "of Blender's", s.bones.length, "missing", s.bones.filter((n) => !bones.has(n)).slice(0, 10));
const mixer = new THREE.AnimationMixer(root);
mixer.clipAction(root.animations[0]).play();
const shared = s.bones.map((n, i) => [n, i]).filter(([n]) => bones.has(n));
// The loader keeps the file's own axes and centimetres, so each way round is tried: the right one fits to nothing.
const ways = { "y up": (p) => [p.x, -p.z, p.y], "z up": (p) => [p.x, p.y, p.z], "z up, turned half": (p) => [-p.x, -p.y, p.z], "z up, turned left": (p) => [-p.y, p.x, p.z], "z up, turned right": (p) => [p.y, -p.x, p.z] };
for (const [label, way] of Object.entries(ways)) {
  let worst = 0, sum = 0, n = 0, at = "";
  for (let i = 0; i < s.frames.length; i++) {
    mixer.setTime(Math.min(i / s.fps, root.animations[0].duration - 1e-6));
    root.updateMatrixWorld(true);
    for (const [name, k] of shared) {
      const f = s.frames[i][k];
      const p = way(new THREE.Vector3().setFromMatrixPosition(bones.get(name).matrixWorld).multiplyScalar(0.01));
      const d = Math.hypot(p[0] - f[0], p[1] - f[1], p[2] - f[2]);
      sum += d;
      n++;
      if (d > worst) [worst, at] = [d, `${name} at frame ${i}`];
    }
  }
  console.log(label.padEnd(20), "mean", (sum / n).toFixed(4), "m, worst", worst.toFixed(4), "m,", at);
}
