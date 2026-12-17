// Temporary (the owner, 2026-12-17): sliders for car paint in the mesh view, to match it to the game by eye. Only in a
// development host (`tune` from the host). The values found become the defaults, and this file goes.

import * as THREE from "three";
import { PaintTuning } from "./renderedMaterial";

type Surroundings = "room" | "outdoors";

interface Values {
  surroundings: Surroundings;
  reflections: number;
  roughness: number;
  coatReflection: number;
  coatRoughness: number;
  tint: number;
  tintTurn: number;
}

/** How the view draws without the sliders. */
const Start: Values = { surroundings: "room", reflections: 0.45, roughness: 1, coatReflection: 0.04, coatRoughness: 0.05, tint: 1, tintTurn: 1 };

const Sliders: { key: Exclude<keyof Values, "surroundings">; label: string; title: string; min: number; max: number; step: number }[] = [
  { key: "roughness", label: "Paint roughness", title: "The paint under the lacquer, against what EDGEmat sends. Lower is smoother: a sharper mirror", min: 0, max: 1.5, step: 0.01 },
  { key: "coatReflection", label: "Lacquer reflection", title: "How much the lacquer reflects where it faces you (0.04 is a plain clear lacquer). Higher is more mirror and less paint", min: 0, max: 1, step: 0.01 },
  { key: "coatRoughness", label: "Lacquer roughness", title: "How soft the lacquer's own reflection is", min: 0.05, max: 0.6, step: 0.01 },
  { key: "tint", label: "Color shift", title: "How strong the lacquer's own color is, such as the Avenger's blue. 0 is none", min: 0, max: 1.5, step: 0.01 },
  { key: "tintTurn", label: "Shift at an angle", title: "How low the angle must be before the second color shows. Lower shows it sooner, against what the game's material says", min: 0.1, max: 3, step: 0.01 },
  { key: "reflections", label: "Surroundings light", title: "How bright the surroundings are in every reflection", min: 0, max: 2, step: 0.01 },
];

/** A street at noon as light comes from it: sky with clouds, sun, a dark skyline and dry ground. Nothing of the game's. */
function outdoors(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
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

export interface PaintTuner {
  /** Shows the Paint button when a coated material is on screen. */
  show(coated: boolean): void;
  dispose(): void;
}

/** The Paint button in the bar and its panel over the view. */
export function paintTuner(bar: HTMLElement, stage: HTMLElement, renderer: THREE.WebGLRenderer, scene: THREE.Scene): PaintTuner {
  const values: Values = { ...Start };
  const room = scene.environment;
  let street: THREE.WebGLRenderTarget | undefined;
  const set = () => {
    PaintTuning.roughness.value = values.roughness;
    PaintTuning.coatReflection.value = values.coatReflection;
    PaintTuning.coatRoughness.value = values.coatRoughness;
    PaintTuning.tint.value = values.tint;
    PaintTuning.tintTurn.value = values.tintTurn;
    if (values.surroundings === "outdoors") street ??= outdoors(renderer);
    scene.environment = values.surroundings === "outdoors" ? street!.texture : room;
    scene.environmentIntensity = values.reflections;
  };
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = "") => {
    const e = document.createElement(tag);
    e.textContent = text;
    if (cls) e.className = cls;
    return e;
  };
  const panel = make("div", "", "painttune");
  panel.hidden = true;
  const redraw: (() => void)[] = [];
  const pick = make("select");
  pick.title = "What the paint reflects: the view's soft white room, or a street with sky, towers and ground";
  for (const [value, label] of [["room", "Room (as now)"], ["outdoors", "Outdoors"]]) {
    const o = make("option", label);
    o.value = value;
    pick.append(o);
  }
  pick.addEventListener("change", () => {
    values.surroundings = pick.value as Surroundings;
    // A sky is brighter than the room's walls: start it where it reads as daylight, unless the slider was moved.
    if (values.reflections === (values.surroundings === "outdoors" ? Start.reflections : 1)) values.reflections = values.surroundings === "outdoors" ? 1 : Start.reflections;
    set();
    for (const r of redraw) r();
  });
  redraw.push(() => (pick.value = values.surroundings));
  const first = make("label");
  first.append(make("span", "Surroundings"), pick);
  panel.append(first);
  for (const s of Sliders) {
    const row = make("label");
    row.title = s.title;
    const range = make("input");
    range.type = "range";
    range.min = String(s.min);
    range.max = String(s.max);
    range.step = String(s.step);
    const shown = make("b");
    const draw = () => {
      range.value = String(values[s.key]);
      shown.textContent = values[s.key].toFixed(2);
    };
    range.addEventListener("input", () => {
      values[s.key] = Number(range.value);
      draw();
      set();
    });
    redraw.push(draw);
    row.append(make("span", s.label), range, shown);
    panel.append(row);
  }
  const buttons = make("div", "", "buttons");
  const copy = make("button", "Copy Values");
  copy.title = "Copies every value, to paste to Claude";
  copy.addEventListener("click", () => {
    void navigator.clipboard.writeText(`Paint values: ${JSON.stringify(values)}`).then(
      () => (copy.textContent = "Copied"),
      () => (copy.textContent = "Could not copy"),
    );
    setTimeout(() => (copy.textContent = "Copy Values"), 1500);
  });
  const reset = make("button", "Reset");
  reset.addEventListener("click", () => {
    Object.assign(values, Start);
    set();
    for (const r of redraw) r();
  });
  buttons.append(copy, reset);
  panel.append(buttons);
  for (const r of redraw) r();
  set();

  const button = make("button", "Paint");
  button.title = "Temporary: sliders for the car's paint";
  button.hidden = true;
  button.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    button.classList.toggle("on", !panel.hidden);
  });
  bar.append(button);
  stage.append(panel);
  return {
    show: (coated) => {
      button.hidden = !coated;
      if (!coated) panel.hidden = true;
    },
    dispose: () => street?.dispose(),
  };
}
