// The 3D mesh viewer, bundled into media/mesh/viewer.js and loaded by the CR2W editor's mesh mode and
// by the .glb/.gltf viewer. It shows the glTF WolvenKit's exporter writes: one node per submesh and
// LOD, named submesh_03_LOD_1 (LOD 1 is the most detailed), each mesh's material name in its extras.
// Shading: flat colours per material name; a GLB's own materials and textures, for models made
// elsewhere (Blender, a model service); or materials EDGEmat renders, through the host (REDcode
// issue #6). A .mesh's appearances can be switched: each submesh then shows the material that
// appearance's chunkMaterials names for it. See docs/design/view.md, V1.

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mountAnimations } from "./animViewer";
import { mountSector } from "./sectorViewer";
import { cssColour, el, lightControls, sideSplitter, type LightSettings } from "./viewerKit";
import { createStage } from "../../../packages/world-view/src/stage";
import { paintTuner, type PaintTuner } from "./paintTuner";
import { PaintTuning, disposeLive, isLive, renderedMaterial, setLiveUniforms, watchShaderErrors, type RenderedMaps } from "./renderedMaterial";

export interface MeshSource {
  /** The bytes of a .glb. */
  data?: ArrayBuffer;
  /** A .gltf as JSON text, its buffers and images inline as data URIs. */
  json?: string;
}

interface Part {
  object: THREE.Mesh;
  submesh: number;
  lod: number;
  /** The material name the file gives the submesh. */
  base: string;
  /** The material name shown, from the chosen appearance. */
  material: string;
  /** The glTF's own material, for the Own textures shading. */
  own: THREE.Material | THREE.Material[];
  triangles: number;
  vertices: number;
}

export type { RenderedMaps } from "./renderedMaterial";

export interface MountOptions {
  /** A .mesh's appearances: each names one material per submesh (render chunk), by index. */
  appearances?: { name: string; chunkMaterials: string[] }[];
  /** The appearance to show first (REDcodeApi.openMesh); the first when not given or not in the mesh. */
  appearance?: string;
  /** The appearance shown changed: picked in the bar, or asked for by REDcodeApi.openMesh. */
  onAppearance?: (name: string) => void;
  /** Renderable materials by name for an appearance, when EDGEmat is there. */
  materials?: (appearance: string | undefined, names: string[]) => Promise<Record<string, RenderedMaps>>;
  /** Toolbar buttons after Frame; each gets the appearance shown. Find Items is one. */
  actions?: { label: string; title: string; run: (appearance: string | undefined) => Promise<unknown> }[];
  /** The light kept for the window (REDcode issue #31), and where a change goes to be kept. */
  light?: Partial<LightSettings>;
  onLight?: (settings: LightSettings) => void;
  /** The side list's width in pixels, kept for the window; undefined is the default width. */
  sideWidth?: number;
  onSideWidth?: (width: number | undefined) => void;
  /** Temporary: the car paint sliders (webview/paintTuner.ts), in a development host only. */
  tune?: boolean;
  /** A line for REDcode's output channel, such as a live material's shader error (REDcode #43). */
  log?: (line: string) => void;
}

/** EDGEmat's change: with `uniforms`, only those numbers of live materials changed (REDcode #43). */
export interface MaterialsChange {
  mesh?: string;
  materials?: string[];
  uniforms?: Record<string, Record<string, number | number[]>>;
}

export interface MeshView {
  dispose(): void;
  /** Asks for the rendered materials again, such as after EDGEmat changed one; a live material's numbers are set in place. */
  refreshMaterials(change?: MaterialsChange): void;
  /** Shows the mesh's appearance of this name (matched without case); false when the mesh has none such (#38). */
  showAppearance(name: string): boolean;
}

type Shading = "flat" | "own" | "edgemat";

/** A colour per material name, stable across opens, so submeshes that share a material look alike. */
function colourFor(name: string): THREE.Color {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return new THREE.Color().setHSL((h % 360) / 360, 0.35, 0.6);
}

/** Builds the viewer into container: the canvas, a toolbar and a side list of submeshes. */
export async function mount(container: HTMLElement, source: MeshSource, title = "", options: MountOptions = {}): Promise<MeshView> {
  container.replaceChildren();
  container.classList.add("meshview");
  const bar = el("div", "toolbar");
  const stage = el("div", "meshstage");
  const side = el("div", "meshside");
  const note = el("div", "note", "Loading the mesh…");
  stage.appendChild(note);
  const body = el("div", "meshbody");
  body.append(stage, side);
  sideSplitter(body, side, options.sideWidth, options.onSideWidth);
  container.append(bar, body);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  watchShaderErrors(renderer, options.log ?? ((line) => console.warn(line)));
  const scene = new THREE.Scene();
  scene.background = cssColour("--vscode-editor-background", "#0d1017");
  const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 10000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  // An environment for reflections, tone mapping and the modder's light (REDcode issue #31).
  const lighting = createStage(renderer, scene, options.light);
  if (options.tune) PaintTuning.on = true;
  let tuner: PaintTuner | undefined;

  const loader = new GLTFLoader();
  let gltf;
  try {
    const input = source.data ?? source.json;
    if (input === undefined) throw new Error("no mesh data");
    gltf = await loader.parseAsync(input, "");
  } catch (e) {
    note.textContent = `Could not read the mesh: ${e instanceof Error ? e.message : String(e)}`;
    return {
      dispose: () => {
        lighting.dispose();
        renderer.dispose();
      },
      refreshMaterials: () => undefined,
      showAppearance: () => false,
    };
  }
  note.remove();
  stage.appendChild(renderer.domElement);

  // Cyberpunk is Z-up; glTF and three.js are Y-up. WolvenKit's exporter writes Y-up already.
  const root = gltf.scene;
  scene.add(root);
  const parts: Part[] = [];
  const flat = new Map<string, THREE.MeshStandardMaterial>();
  const flatFor = (name: string) => {
    if (!flat.has(name)) flat.set(name, new THREE.MeshStandardMaterial({ color: colourFor(name), roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide }));
    return flat.get(name)!;
  };
  let hasTextures = false;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = /submesh_(\d+)_LOD_(\d+)/i.exec(mesh.name || mesh.parent?.name || "");
    const extras = (mesh.userData ?? {}) as { materialNames?: string[] };
    const base = extras.materialNames?.[0] ?? (Array.isArray(mesh.material) ? "default" : mesh.material.name || "default");
    const own = mesh.material;
    for (const x of Array.isArray(own) ? own : [own]) if ((x as THREE.MeshStandardMaterial).map) hasTextures = true;
    const geometry = mesh.geometry;
    const vertices = geometry.attributes.position?.count ?? 0;
    const triangles = geometry.index ? geometry.index.count / 3 : vertices / 3;
    parts.push({ object: mesh, submesh: m ? Number(m[1]) : parts.length, lod: m ? Number(m[2]) : 1, base, material: base, own, triangles, vertices });
  });

  // Appearances: each submesh's material is the one the appearance names for its index.
  const appearances = options.appearances ?? [];
  // REDcodeApi.openMesh's appearance (REDcode issue #38), matched without case; the first when it is not in the mesh.
  const lookNamed = (name: string | undefined) => (name ? appearances.find((a) => a.name.toLowerCase() === name.toLowerCase())?.name : undefined);
  let appearance: string | undefined = lookNamed(options.appearance) ?? appearances[0]?.name;
  const nameFor = (p: Part) => appearances.find((a) => a.name === appearance)?.chunkMaterials[p.submesh] || p.base;

  // Rendered materials from EDGEmat, by name, for the current appearance.
  const rendered = new Map<string, THREE.MeshStandardMaterial>();
  const textures: THREE.Texture[] = [];
  let shading: Shading = options.materials ? "edgemat" : hasTextures ? "own" : "flat";
  let note2: HTMLElement | undefined;
  const texture = async (b64: string | undefined, colour: boolean) => {
    if (!b64) return null;
    const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
    try {
      const t = await new THREE.TextureLoader().loadAsync(url);
      t.flipY = false; // the glTF UV convention
      t.wrapS = t.wrapT = THREE.RepeatWrapping; // the game repeats textures past 0 to 1
      if (colour) t.colorSpace = THREE.SRGBColorSpace;
      textures.push(t);
      return t;
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  const loadRendered = async () => {
    if (!options.materials) return;
    const names = [...new Set(parts.map(nameFor))];
    try {
      const maps = await options.materials(appearance, names);
      for (const m of rendered.values()) {
        disposeLive(m);
        m.dispose();
      }
      rendered.clear();
      let approximate = false;
      for (const [name, r] of Object.entries(maps)) {
        rendered.set(name, await renderedMaterial(r, texture));
        if (r.fidelity !== "checked") approximate = true;
      }
      if (options.tune) (tuner ??= paintTuner(bar, stage, renderer, scene)).show([...rendered.values()].some((m) => !!m.userData.coatTint));
      if (note2) {
        note2.textContent = approximate ? "EDGEmat: approximate" : "";
        // What each material was drawn as, in the tooltip and for scripts (data-materials): a coat (#46) or a
        // live shader (#43) does not show in the words above.
        const drawn = Object.fromEntries(
          [...rendered].map(([name, m]) => [
            name,
            {
              type: m.type,
              live: isLive(m),
              ...(m instanceof THREE.MeshPhysicalMaterial ? { clearcoat: m.clearcoat, clearcoatRoughness: m.clearcoatRoughness, clearcoatMap: !!m.clearcoatMap } : {}),
              ...(m.transparent ? { opacity: m.opacity } : {}),
              ...(m.emissiveMap ? { glow: m.emissiveIntensity } : {}),
              ...(m.alphaMap ? { alphaMap: true } : {}),
              ...(m.polygonOffset ? { decal: true } : {}),
            },
          ]),
        );
        note2.dataset.materials = JSON.stringify(drawn);
        const special = Object.entries(drawn)
          .map(([name, d]) => [name, [d.live ? "live" : "", "clearcoat" in d ? `coat ${d.clearcoat}` : "", "decal" in d ? "decal" : "alphaMap" in d ? "cut out" : "opacity" in d ? "glass" : "", "glow" in d ? "glow" : ""].filter(Boolean).join(", ")])
          .filter(([, w]) => w);
        note2.title = special.length ? special.map(([n, w]) => `${n}: ${w}`).join("\n") : "";
      }
    } catch (e) {
      if (note2) note2.textContent = "EDGEmat: " + (e instanceof Error ? e.message : String(e));
    }
  };
  const allMaterials = () => [...flat.values(), ...rendered.values(), ...parts.flatMap((p) => (Array.isArray(p.own) ? p.own : [p.own]))];
  const paint = () => {
    for (const p of parts) {
      p.material = nameFor(p);
      p.object.material = shading === "own" ? p.own : shading === "edgemat" && rendered.has(p.material) ? rendered.get(p.material)! : flatFor(p.material);
    }
  };

  // Most detailed first, by triangles: WolvenKit names them LOD_1, LOD_2 and so on, and the least detailed
  // parts LOD_0 (lodMask 0), so the numbers alone do not give the order.
  const lodTris = new Map<number, number>();
  for (const p of parts) lodTris.set(p.lod, (lodTris.get(p.lod) ?? 0) + p.triangles);
  const lods = [...lodTris.keys()].sort((a, b) => lodTris.get(b)! - lodTris.get(a)! || a - b);
  let lod = lods[0] ?? 1;
  const hidden = new Set<number>();
  const bounds = new THREE.Box3Helper(new THREE.Box3(), 0xfcee0a);
  bounds.visible = false;
  scene.add(bounds);
  const grid = new THREE.GridHelper(1, 10, 0x2a3346, 0x1a2030);
  scene.add(grid);
  const stats = el("span", "dim");

  const visible = () => parts.filter((p) => p.lod === lod && !hidden.has(p.submesh));
  let wireframe = false;
  const setWireframe = () => {
    for (const m of allMaterials()) (m as THREE.MeshStandardMaterial).wireframe = wireframe;
  };
  const apply = () => {
    for (const p of parts) p.object.visible = p.lod === lod && !hidden.has(p.submesh);
    const shown = visible();
    const box = new THREE.Box3();
    for (const p of shown) box.expandByObject(p.object);
    bounds.box.copy(box);
    const size = box.getSize(new THREE.Vector3());
    const tris = shown.reduce((n, p) => n + p.triangles, 0);
    const verts = shown.reduce((n, p) => n + p.vertices, 0);
    stats.textContent = `${shown.length} submesh${shown.length === 1 ? "" : "es"} · ${Math.round(tris).toLocaleString()} triangles · ${verts.toLocaleString()} vertices · ${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m`;
  };

  const frame = () => {
    const box = new THREE.Box3();
    for (const p of visible()) box.expandByObject(p.object);
    if (box.isEmpty()) return;
    const centre = box.getCenter(new THREE.Vector3());
    const radius = box.getBoundingSphere(new THREE.Sphere()).radius || 1;
    const distance = radius / Math.sin((camera.fov * Math.PI) / 360);
    camera.near = Math.max(0.001, distance / 1000);
    camera.far = distance * 100;
    camera.position.copy(centre).add(new THREE.Vector3(1, 0.6, 1).normalize().multiplyScalar(distance));
    camera.updateProjectionMatrix();
    controls.target.copy(centre);
    const floor = Math.pow(10, Math.ceil(Math.log10(radius * 4)));
    grid.scale.setScalar(floor);
    grid.position.set(centre.x, box.min.y, centre.z);
    controls.update();
  };

  // Toolbar: LOD, wireframe, bounds, grid, frame.
  if (title) bar.appendChild(el("span", "name", title));
  if (lods.length > 1) {
    const pick = el("select");
    for (const l of lods) {
      const o = el("option", "", `LOD ${l}${l === lods[0] ? " (most detail)" : ""}`);
      o.value = String(l);
      pick.appendChild(o);
    }
    pick.addEventListener("change", () => { lod = Number(pick.value); renderSide(); apply(); });
    bar.appendChild(pick);
  }
  let lookPick: HTMLSelectElement | undefined;
  const showLook = async (name: string) => {
    appearance = name;
    options.onAppearance?.(name);
    if (lookPick) lookPick.value = name;
    if (shading === "edgemat") await loadRendered();
    paint();
    setWireframe();
    renderSide();
  };
  if (appearances.length > 0) {
    const pick = (lookPick = el("select"));
    pick.title = "The appearance: which material each submesh shows";
    for (const a of appearances) {
      const o = el("option", "", a.name);
      o.value = a.name;
      o.selected = a.name === appearance;
      pick.appendChild(o);
    }
    pick.addEventListener("change", () => void showLook(pick.value));
    bar.appendChild(pick);
  }
  const shadings: [Shading, string, boolean][] = [["flat", "Flat colours", true], ["own", "Own textures", hasTextures], ["edgemat", "EDGEmat", !!options.materials]];
  if (shadings.filter((s) => s[2]).length > 1) {
    const pick = el("select");
    pick.title = "How submeshes are shaded: a colour per material name, the file's own materials, or materials EDGEmat renders";
    for (const [value, label, on] of shadings) {
      if (!on) continue;
      const o = el("option", "", label);
      o.value = value;
      o.selected = value === shading;
      pick.appendChild(o);
    }
    pick.addEventListener("change", async () => {
      shading = pick.value as Shading;
      if (shading === "edgemat" && rendered.size === 0) await loadRendered();
      // EDGEmat's note speaks of its look: shown only while that look is chosen.
      if (note2) note2.hidden = shading !== "edgemat";
      paint();
      setWireframe();
      renderSide();
    });
    bar.appendChild(pick);
  }
  const toggle = (label: string, initial: boolean, onChange: (on: boolean) => void, tip: string) => {
    const b = el("button", initial ? "on" : "", label);
    b.title = tip;
    let on = initial;
    b.addEventListener("click", () => { on = !on; b.classList.toggle("on", on); onChange(on); });
    bar.appendChild(b);
  };
  toggle("Wireframe", false, (on) => { wireframe = on; setWireframe(); }, "Show the triangles");
  toggle("Bounds", false, (on) => { bounds.visible = on; }, "The box around what is shown");
  toggle("Grid", true, (on) => { grid.visible = on; }, "A ground grid, one metre per line at this scale");
  const fit = el("button", "", "Frame");
  fit.title = "Fit the view to what is shown";
  fit.addEventListener("click", frame);
  note2 = el("span", "dim");
  bar.append(fit);
  for (const a of options.actions ?? []) {
    const b = el("button", "", a.label);
    b.title = a.title;
    b.addEventListener("click", async () => {
      b.disabled = true;
      try {
        await a.run(appearance);
      } finally {
        b.disabled = false;
      }
    });
    bar.appendChild(b);
  }
  bar.append(...lightControls(lighting, options.onLight), stats, note2);

  // Side list: the submeshes of the current LOD, with their material and counts.
  const renderSide = () => {
    side.replaceChildren(el("div", "label", "Submeshes"));
    for (const p of parts.filter((x) => x.lod === lod).sort((a, b) => a.submesh - b.submesh)) {
      const row = el("label", "part");
      const box = el("input");
      box.type = "checkbox";
      box.checked = !hidden.has(p.submesh);
      box.addEventListener("change", () => { if (box.checked) hidden.delete(p.submesh); else hidden.add(p.submesh); apply(); });
      const swatch = el("span", "swatch");
      swatch.style.background = `#${colourFor(p.material).getHexString()}`;
      row.append(box, swatch, el("span", "name", `${p.submesh}  ${p.material}`), el("span", "size", `${Math.round(p.triangles).toLocaleString()} tris`));
      row.title = `${p.object.name}\n${p.material}`;
      side.appendChild(row);
    }
  };

  if (shading === "edgemat") await loadRendered();
  paint();
  renderSide();
  apply();
  const resize = () => {
    const w = stage.clientWidth || 1;
    const h = stage.clientHeight || 1;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();
  frame();
  let running = true;
  const tick = () => {
    if (!running) return;
    controls.update();
    lighting.update(camera);
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  };
  tick();
  return {
    dispose: () => {
      running = false;
      observer.disconnect();
      controls.dispose();
      tuner?.dispose();
      lighting.dispose();
      renderer.dispose();
      for (const m of rendered.values()) disposeLive(m);
      for (const m of [...flat.values(), ...rendered.values()]) m.dispose();
      for (const t of textures) t.dispose();
    },
    refreshMaterials: (change?: MaterialsChange) => {
      if (shading !== "edgemat") return;
      // Only a live material's numbers changed: set them, no new render (a slider drag redraws as it moves).
      const live = change?.uniforms ? Object.entries(change.uniforms) : [];
      if (live.length && live.every(([name]) => rendered.has(name) && isLive(rendered.get(name)!))) {
        if (live.every(([name, values]) => setLiveUniforms(rendered.get(name)!, values))) return;
      }
      void loadRendered().then(() => {
        paint();
        setWireframe();
      });
    },
    /** Shows an appearance by name, without case (REDcodeApi.openMesh on an open view); false when the mesh has none of that name. */
    showAppearance: (name: string): boolean => {
      const found = lookNamed(name);
      if (!found) return false;
      if (found !== appearance) void showLook(found);
      return true;
    },
  };
}

// Exposed for the plain scripts that host the viewer (the CR2W editor page and the glTF viewer page).
(window as unknown as { REDcodeMesh: { mount: typeof mount; mountAnimations: typeof mountAnimations; mountSector: typeof mountSector } }).REDcodeMesh = { mount, mountAnimations, mountSector };
