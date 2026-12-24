// The selected parts' own outline in the 3D view (REDcode issue #64): a solid line round what can be seen of each part,
// which tells a part that surrounds the others from the whole model, and a faint one round all of it, through what is
// in front. No tint: the modder may be judging the part's material. Drawn on the screen, not on the mesh, so it is as
// wide on a dense mesh as on a plain one: the parts are drawn as flat numbers into two targets, and a pass over the
// picture draws where neighbouring numbers differ. Costs nothing while nothing is selected.

import * as THREE from "three";

export interface PartOutline {
  /** Draws the outline over the picture on the canvas: `chosen` of the `shown` parts under `root`. */
  render(root: THREE.Object3D, camera: THREE.Camera, shown: THREE.Mesh[], chosen: Set<THREE.Mesh>): void;
  dispose(): void;
}

/** How many numbers the parts take turns with: two parts side by side get different ones. */
const Numbers = 64;

export function createPartOutline(renderer: THREE.WebGLRenderer): PartOutline {
  const flat = (red: number) => {
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, blending: THREE.NoBlending, toneMapped: false, fog: false });
    m.color.setRGB(red, 0, 0);
    return m;
  };
  const numbers = Array.from({ length: Numbers }, (_, i) => flat(((i + 1) * 3) / 255));
  /** What stands before a part hides it in the first target, and is not there in the second. */
  const others = flat(0);
  const absent = flat(0);
  absent.colorWrite = false;
  absent.depthWrite = false;
  const target = () => new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const seen = target();
  const whole = target();
  const overlay = new THREE.ShaderMaterial({
    uniforms: { seen: { value: seen.texture }, whole: { value: whole.texture }, reach: { value: new THREE.Vector2() } },
    vertexShader: "varying vec2 at; void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      uniform sampler2D seen;
      uniform sampler2D whole;
      uniform vec2 reach;
      varying vec2 at;
      float edge(sampler2D from, float wide) {
        float here = texture2D(from, at).r;
        float n = 0.0;
        for (int i = 0; i < 8; i++) {
          float turn = float(i) * 0.7853982;
          n += step(0.004, abs(texture2D(from, at + vec2(cos(turn), sin(turn)) * reach * wide).r - here));
        }
        return min(1.0, n / 3.0);
      }
      void main() {
        float line = max(edge(seen, 1.0), 0.4 * edge(whole, 1.0));
        // A dark rim, so the yellow stands out on a pale or yellow part too.
        float rim = 0.55 * edge(seen, 2.2);
        float alpha = max(line, rim);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(vec3(0.988, 0.933, 0.039) * (line / alpha), alpha);
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), overlay);
  sheet.frustumCulled = false;
  const page = new THREE.Scene();
  page.add(sheet);
  const size = new THREE.Vector2();

  return {
    render(root, camera, shown, chosen) {
      if (!shown.some((o) => chosen.has(o))) return;
      renderer.getDrawingBufferSize(size);
      for (const t of [seen, whole]) if (t.width !== size.x || t.height !== size.y) t.setSize(size.x, size.y);
      overlay.uniforms.reach.value.set((1.25 * renderer.getPixelRatio()) / size.x, (1.25 * renderer.getPixelRatio()) / size.y);
      const kept = shown.map((o) => o.material);
      const paint = (rest: THREE.Material) => {
        let i = 0;
        for (const o of shown) o.material = chosen.has(o) ? numbers[i++ % Numbers] : rest;
      };
      const autoClear = renderer.autoClear;
      try {
        renderer.autoClear = true;
        paint(others);
        renderer.setRenderTarget(seen);
        renderer.render(root, camera);
        paint(absent);
        renderer.setRenderTarget(whole);
        renderer.render(root, camera);
      } finally {
        shown.forEach((o, i) => (o.material = kept[i]));
        renderer.setRenderTarget(null);
        renderer.autoClear = false;
      }
      renderer.render(page, camera);
      renderer.autoClear = autoClear;
    },
    dispose() {
      for (const m of [...numbers, others, absent, overlay]) m.dispose();
      sheet.geometry.dispose();
      seen.dispose();
      whole.dispose();
    },
  };
}
