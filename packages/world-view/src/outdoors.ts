// @edgemodders/world-view: an outdoor environment to reflect, beside three.js's soft white room. A mirror-like
// finish, such as car paint, only reads as one when there is a sky, a horizon and ground in it. Drawn here from
// noise and simple shapes: nothing of the game's.

import * as THREE from "three";

/** A street at noon as light comes from it: sky with clouds, sun, a skyline of towers and dry ground, ready as `scene.environment`. */
export function outdoorEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const scene = new THREE.Scene();
  const geometry = new THREE.SphereGeometry(50, 64, 32);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: "varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
varying vec3 vDir;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec3 d = normalize(vDir);
  float turn = atan(d.z, d.x) / 6.2831853 + 0.5;
  vec3 c;
  if (d.y > 0.0) {
    c = mix(vec3(1.05, 1.08, 1.05), vec3(0.16, 0.36, 0.72), pow(d.y, 0.45));
    vec2 p = d.xz / (d.y + 0.15) * 1.6;
    float cloud = smoothstep(0.55, 0.8, noise(p) * 0.65 + noise(p * 2.7) * 0.35);
    c = mix(c, vec3(1.5), cloud * 0.7 * smoothstep(0.05, 0.3, d.y));
    c += vec3(60.0, 54.0, 44.0) * smoothstep(0.9988, 0.9994, dot(d, normalize(vec3(2.0, 4.0, 3.0))));
    // The skyline: towers of many heights, the far ones paler.
    for (int k = 0; k < 2; k++) {
      float n = k == 0 ? 26.0 : 44.0;
      float i = floor(turn * n);
      float h = (k == 0 ? 0.34 : 0.2) * pow(hash(i + float(k) * 91.0), 1.6) + 0.03;
      if (d.y < h) c = mix(vec3(0.05, 0.06, 0.07), vec3(0.24, 0.28, 0.32), k == 0 ? hash(i + 7.0) * 0.35 : 0.5 + 0.4 * hash(i + 3.0));
    }
  } else {
    float near = smoothstep(0.0, -0.5, d.y);
    c = mix(vec3(0.24, 0.19, 0.15), vec3(0.13, 0.1, 0.08), near) * (0.75 + 0.5 * noise(d.xz / (0.05 - d.y) * 3.0));
  }
  gl_FragColor = vec4(c, 1.0);
}`,
  });
  scene.add(new THREE.Mesh(geometry, material));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene);
  pmrem.dispose();
  geometry.dispose();
  material.dispose();
  return target;
}
