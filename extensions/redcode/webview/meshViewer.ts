// The 3D mesh viewer, bundled into media/mesh/viewer.js and loaded by the CR2W editor's mesh mode and
// by the .glb/.gltf viewer. It shows the glTF WolvenKit's exporter writes: one node per submesh and
// LOD, named submesh_03_LOD_1 (LOD 1 is the most detailed), each mesh's material name in its extras.
// Shading: flat colours per material name; a GLB's own materials and textures, for models made
// elsewhere (Blender, a model service); or materials EDGEmat renders, through the host (REDcode
// issue #6). A .mesh's appearances can be switched: each submesh then shows the material that
// appearance's chunkMaterials names for it. See docs/design/view.md, V1.

import * as THREE from "three";
import { drawnAt } from "./drawnAt";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mountAnimations } from "./animViewer";
import { mountSector } from "./sectorViewer";
import { cssColour, el, iconButton, lightControls, sideSplitter, type LightSettings } from "./viewerKit";
import { createStage } from "../../../packages/world-view/src/stage";
import { isCoated, disposeLive, isLive, renderedMaterial, setColourOnly, setLiveUniforms, watchShaderErrors, type RenderedMaps } from "./renderedMaterial";
import { modelPoint, partMenu, type PartAction, type PartPick, type PartSpace } from "../src/partActions";
import { createPartMotions } from "./partMotions";
import { createPartOutline } from "./partOutline";
import { choose, chosen, sharedStart, step, type PartChoice } from "../src/partSelection";
import type { ModelMotions } from "../src/modelMotions";
import type { ModelButton, ModelRow, ModelSection, RowState } from "../src/modelSection";

/** A row as the page gets it (REDcode #62): the host has read each picture into a data: URI; the page reads no file. */
export type PageRow = Omit<ModelRow, "pictures"> & { pictures?: { src: string; label: string }[] };
/** A tool's section as the page gets it. */
export type PageSection = Omit<ModelSection, "rows"> & { rows?: PageRow[] };
/** A button pressed in the tool's section: a row's when row is given. */
export interface ModelPress {
  button: string;
  row?: string;
}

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
  /** How the view looked before it was built again (MeshView.state), after another tool changed the mesh's shape (#59). */
  state?: MeshViewState;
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
  /** A line for REDcode's output channel, such as a live material's shader error (REDcode #43). */
  log?: (line: string) => void;
  /**
   * The actions of the tool that opened the file with REDcodeApi.openModel (REDcode issue #57): a right-click on a
   * part opens a menu of them at the cursor. None leaves the right button as it was (OrbitControls' pan).
   */
  partActions?: PartAction[];
  /** The axes the picked point is given in: the GLB's own (the default), or the game's for a .mesh. */
  space?: PartSpace;
  /** An action picked on a part. */
  onPartAction?: (pick: PartPick) => void;
  /** A button pressed in the section of the tool that opened the file (REDcode issue #62). */
  onModelEvent?: (press: ModelPress) => void;
  /** The modder picked a tab of the side list (REDcode issue #63): true for Submeshes, false for the tool's section. */
  onPartsTab?: (parts: boolean) => void;
}

/** EDGEmat's change: with `uniforms`, only those numbers of live materials changed (REDcode #43). */
export interface MaterialsChange {
  mesh?: string;
  materials?: string[];
  uniforms?: Record<string, Record<string, number | number[]>>;
}

/** What the modder set in a mesh view, kept while it is built again: the camera, the level of detail, the shading and the hidden parts. */
export interface MeshViewState {
  camera: number[];
  target: number[];
  lod: number;
  shading: string;
  hidden: number[];
  /** Colour only (REDcode issue #56). */
  colourOnly?: boolean;
  /** The model's motions are paused (REDcode issue #68). */
  paused?: boolean;
}

export interface MeshView {
  dispose(): void;
  /**
   * The mesh's appearances as they are now, after another tool changed them on disk (REDcode issue #59): the list and
   * the one shown are drawn again, camera and light left alone; the first shows when the one shown is gone.
   */
  setAppearances(list: { name: string; chunkMaterials: string[] }[]): Promise<void>;
  /** How the view looks now, for one mounted in its place. */
  state(): MeshViewState | undefined;
  /** Asks for the rendered materials again, such as after EDGEmat changed one; a live material's numbers are set in place. */
  refreshMaterials(change?: MaterialsChange): void;
  /** Shows the mesh's appearance of this name (matched without case); false when the mesh has none such (#38). */
  showAppearance(name: string): boolean;
  /** The opening tool's actions on a part changed (openModel again, REDcode issue #57); an empty list takes the menu away. */
  setPartActions(actions: PartAction[]): void;
  /**
   * The opening tool's section in the side list (REDcode issue #62); null takes it away. A section that was not there
   * shows its tab, or Submeshes with partsTab (the modder's choice, in a view mounted again).
   */
  setSection(section: PageSection | null, partsTab?: boolean): void;
  /** A section given without rows: its head (title, line, bar, buttons) changes, the rows stay. */
  setHead(head: Omit<PageSection, "rows">): void;
  /** One row of the section changed, or a new one at its end. */
  updateRow(row: PageRow): void;
  /** Materials set in place by name (null puts the file's own back); the camera, LOD and hidden parts stay. */
  setMaterials(maps: Record<string, RenderedMaps | null>): Promise<void>;
  /** The opening tool's motions on the parts or the whole model (REDcode issue #68), in place; null puts everything back at rest. */
  setMotions(motions: ModelMotions | null): void;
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
  // The opening tool's section (REDcode issue #62) and the submeshes, as tabs while there is a section (issue #63);
  // renderSide redraws only the submeshes.
  const tabRow = el("div", "sidetabs");
  tabRow.hidden = true;
  const sectionBox = el("div", "modelsection sidepane");
  sectionBox.hidden = true;
  const partsBox = el("div", "meshparts sidepane");
  side.append(tabRow, sectionBox, partsBox);
  const note = el("div", "note", "Loading the mesh…");
  stage.appendChild(note);
  const body = el("div", "meshbody");
  body.append(stage, side);
  sideSplitter(body, side, { view: "mesh", name: "Submeshes", width: options.sideWidth, onWidth: options.onSideWidth });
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
      setPartActions: () => undefined,
      setSection: () => undefined,
      setHead: () => undefined,
      updateRow: () => undefined,
      setMaterials: async () => undefined,
      setMotions: () => undefined,
      setAppearances: async () => undefined,
      state: () => undefined,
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

  // The opening tool's motions (REDcode issue #68), by the parts' material names.
  const motions = createPartMotions(root, parts);
  let paused = options.state?.paused === true;

  // Appearances: each submesh's material is the one the appearance names for its index.
  let appearances = options.appearances ?? [];
  // REDcodeApi.openMesh's appearance (REDcode issue #38), matched without case; the first when it is not in the mesh.
  const lookNamed = (name: string | undefined) => (name ? appearances.find((a) => a.name.toLowerCase() === name.toLowerCase())?.name : undefined);
  let appearance: string | undefined = lookNamed(options.appearance) ?? appearances[0]?.name;
  const nameFor = (p: Part) => appearances.find((a) => a.name === appearance)?.chunkMaterials[p.submesh] || p.base;

  // Rendered materials from EDGEmat, by name, for the current appearance.
  const rendered = new Map<string, THREE.MeshStandardMaterial>();
  const textures: THREE.Texture[] = [];
  const canShade: Record<Shading, boolean> = { flat: true, own: hasTextures, edgemat: !!options.materials };
  const keptShading = options.state?.shading as Shading | undefined;
  let shading: Shading = keptShading && canShade[keptShading] ? keptShading : options.materials ? "edgemat" : hasTextures ? "own" : "flat";
  let note2: HTMLElement | undefined;
  const texture = async (b64: string | undefined, colour: boolean, into: THREE.Texture[] = textures) => {
    if (!b64) return null;
    const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
    try {
      const t = await new THREE.TextureLoader().loadAsync(url);
      t.flipY = false; // the glTF UV convention
      t.wrapS = t.wrapT = THREE.RepeatWrapping; // the game repeats textures past 0 to 1
      if (colour) t.colorSpace = THREE.SRGBColorSpace;
      into.push(t);
      return t;
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  /** Raised by each load, so one overtaken by a later (a mesh's new looks and EDGEmat's change arrive together) stops. */
  let loadTurn = 0;
  const loadRendered = async () => {
    if (!options.materials) return;
    const turn = ++loadTurn;
    const names = [...new Set(parts.map(nameFor))];
    try {
      const maps = await options.materials(appearance, names);
      if (turn !== loadTurn) return;
      let approximate = false;
      const made = new Map<string, THREE.MeshStandardMaterial>();
      for (const [name, r] of Object.entries(maps)) {
        made.set(name, await renderedMaterial(r, texture));
        if (r.fidelity !== "checked") approximate = true;
      }
      const drop = turn === loadTurn ? [...rendered.values()] : [...made.values()];
      for (const m of drop) {
        disposeLive(m);
        m.dispose();
      }
      if (turn !== loadTurn) return;
      rendered.clear();
      for (const [name, m] of made) rendered.set(name, m);
      // Car paint reads as paint only with a sky and ground to reflect; the modder's own pick wins.
      lighting.suggest([...rendered.values()].some(isCoated) ? "outdoors" : "room");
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
  /** Forgets the rendered materials, for a look or a file they are not of: the EDGEmat shading asks again when it is picked. */
  const dropRendered = () => {
    loadTurn++;
    for (const m of rendered.values()) {
      disposeLive(m);
      m.dispose();
    }
    rendered.clear();
  };
  // Materials the opening tool set in place (REDcode issue #62), by material name, each with its own textures; shown
  // over any shading while showSet (the section's Before and After switch).
  const setMats = new Map<string, { material: THREE.MeshStandardMaterial; textures: THREE.Texture[] }>();
  let showSet = true;
  const allMaterials = () => [...flat.values(), ...rendered.values(), ...[...setMats.values()].map((s) => s.material), ...parts.flatMap((p) => (Array.isArray(p.own) ? p.own : [p.own]))];
  const paint = () => {
    for (const p of parts) {
      p.material = nameFor(p);
      const set = showSet ? setMats.get(p.material) : undefined;
      p.object.material = set ? set.material : shading === "own" ? p.own : shading === "edgemat" && rendered.has(p.material) ? rendered.get(p.material)! : flatFor(p.material);
    }
  };

  // Most detailed first, by triangles: WolvenKit names them LOD_1, LOD_2 and so on, and the least detailed
  // parts LOD_0 (lodMask 0), so the numbers alone do not give the order.
  const lodTris = new Map<number, number>();
  for (const p of parts) lodTris.set(p.lod, (lodTris.get(p.lod) ?? 0) + p.triangles);
  const lods = [...lodTris.keys()].sort((a, b) => lodTris.get(b)! - lodTris.get(a)! || a - b);
  let lod = options.state && lods.includes(options.state.lod) ? options.state.lod : (lods[0] ?? 1);
  const hidden = new Set<number>(options.state?.hidden ?? []);
  const bounds = new THREE.Box3Helper(new THREE.Box3(), 0xfcee0a);
  bounds.visible = false;
  scene.add(bounds);
  const grid = new THREE.GridHelper(1, 10, 0x2a3346, 0x1a2030);
  scene.add(grid);
  const stats = el("span", "dim");

  const visible = () => parts.filter((p) => p.lod === lod && !hidden.has(p.submesh));
  const boxOf = (some: Part[]) => {
    const box = new THREE.Box3();
    for (const p of some) box.expandByObject(p.object);
    return box;
  };
  let wireframe = false;
  let colourOnly = options.state?.colourOnly === true;
  /** Wireframe and Colour only, on every material there is: after each paint, which can make new ones. */
  const setModes = () => {
    for (const m of allMaterials()) {
      (m as THREE.MeshStandardMaterial).wireframe = wireframe;
      setColourOnly(m, colourOnly);
    }
  };
  const apply = () => {
    for (const p of parts) p.object.visible = p.lod === lod && !hidden.has(p.submesh);
    const shown = visible();
    const box = motions.atRest(() => boxOf(shown));
    bounds.box.copy(box);
    const size = box.getSize(new THREE.Vector3());
    const tris = shown.reduce((n, p) => n + p.triangles, 0);
    const verts = shown.reduce((n, p) => n + p.vertices, 0);
    stats.textContent = `${shown.length} submesh${shown.length === 1 ? "" : "es"} · ${Math.round(tris).toLocaleString()} triangles · ${verts.toLocaleString()} vertices · ${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m`;
    updateMarks();
  };

  // Parts marked for the tool's section (REDcode issue #62): the parts of the row pointed at, outlined, and of every
  // working row, outlined with a slow pulse, in #57's cyan, drawn over the model so the eye finds them.
  const marks: THREE.Box3Helper[] = [];
  let pulsing: THREE.Box3Helper[] = [];
  /** The row the pointer is on, by id: its material is read when the marks are drawn, so a row changed under it still marks right. */
  let pointedRow: string | undefined;
  let sectionRows: PageRow[] = [];
  /** The one selection (REDcode issue #64): what was clicked, in a list or on the model. What it marks is worked out as it is drawn. */
  let choice: PartChoice = null;
  /** The selected parts, outlined on the model, and their boxes, shown only for a part too small on the screen to see. */
  const outline = createPartOutline(renderer);
  let outlined = new Set<THREE.Mesh>();
  let chosenBoxes: { helper: THREE.Box3Helper; middle: THREE.Vector3; across: number }[] = [];
  const levelParts = () => parts.filter((p) => p.lod === lod);
  const markedNow = () => chosen(choice, sectionRows, levelParts());
  const markAt = (i: number) => {
    if (!marks[i]) {
      const b = new THREE.Box3Helper(new THREE.Box3(), 0x19f3ff);
      const m = b.material as THREE.LineBasicMaterial;
      m.transparent = true;
      m.depthTest = false;
      b.renderOrder = 10;
      b.visible = false;
      scene.add(b);
      marks[i] = b;
    }
    return marks[i];
  };
  function updateMarks(): void {
    const want: { material?: string; submesh?: number; pulse: boolean }[] = [];
    const pointedMaterial = pointedRow === undefined ? undefined : sectionRows.find((r) => r.id === pointedRow)?.material;
    if (pointedMaterial) want.push({ material: pointedMaterial, pulse: false });
    for (const r of sectionRows) if (r.state === "working" && r.material && r.material !== pointedMaterial && !want.some((w) => w.material === r.material)) want.push({ material: r.material, pulse: true });
    let i = 0;
    pulsing = [];
    // The selected parts are outlined in the HUD's yellow (partOutline.ts); a box of their own shows only on a part
    // too small to see. A working row's parts, and those of the row pointed at, have cyan boxes.
    const marked = markedNow().submeshes;
    outlined = new Set(visible().filter((p) => marked.includes(p.submesh)).map((p) => p.object));
    chosenBoxes = [];
    const chosenParts = marked.slice(0, 64).map((submesh) => ({ submesh, material: undefined, pulse: false }));
    for (const w of [...chosenParts, ...want.slice(0, 16)]) {
      const box = new THREE.Box3();
      for (const p of visible()) if (w.submesh === undefined ? p.material === w.material : p.submesh === w.submesh) box.expandByObject(p.object);
      if (box.isEmpty()) continue;
      // Padded a little, so the outline stands off the part's own edges and reads as a mark.
      const size = box.getSize(new THREE.Vector3());
      box.expandByScalar(Math.max(size.x, size.y, size.z) * (w.submesh === undefined ? 0.03 : 0.012));
      const b = markAt(i++);
      b.box.copy(box);
      const line = b.material as THREE.LineBasicMaterial;
      line.opacity = 1;
      line.color.set(w.submesh === undefined ? 0x19f3ff : 0xfcee0a);
      b.visible = true;
      if (w.pulse) pulsing.push(b);
      if (w.submesh !== undefined) chosenBoxes.push({ helper: b, middle: box.getCenter(new THREE.Vector3()), across: size.length() });
    }
    for (; i < marks.length; i++) marks[i].visible = false;
  }

  const frame = () => {
    // At rest, so the view and the grid do not depend on when a moving model was framed.
    const box = motions.atRest(() => boxOf(visible()));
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

  /** Moves the camera to some parts, from the side it looks from now; the whole model stays in its reach. */
  const frameParts = (some: Part[]) => {
    const box = boxOf(some);
    if (box.isEmpty()) return;
    const centre = box.getCenter(new THREE.Vector3());
    const radius = box.getBoundingSphere(new THREE.Sphere()).radius || 1;
    const distance = (radius / Math.sin((camera.fov * Math.PI) / 360)) * 1.3;
    const side = camera.position.clone().sub(controls.target).normalize();
    camera.near = Math.min(camera.near, Math.max(0.001, distance / 1000));
    camera.far = Math.max(camera.far, distance * 100);
    camera.position.copy(centre).add(side.multiplyScalar(distance));
    camera.updateProjectionMatrix();
    controls.target.copy(centre);
    controls.update();
  };

  // Toolbar: LOD, wireframe, bounds, grid, frame.
  if (title) bar.appendChild(el("span", "name", title));
  if (lods.length > 1) {
    const pick = el("select");
    for (const l of lods) {
      const o = el("option", "", `LOD ${l}${l === lods[0] ? " (most detail)" : ""}`);
      o.value = String(l);
      o.selected = l === lod;
      pick.appendChild(o);
    }
    pick.addEventListener("change", () => { lod = Number(pick.value); renderSide(); apply(); revealChoice(); });
    bar.appendChild(pick);
  }
  let lookPick: HTMLSelectElement | undefined;
  const showLook = async (name: string) => {
    appearance = name;
    options.onAppearance?.(name);
    if (lookPick) lookPick.value = name;
    if (shading === "edgemat") await loadRendered();
    else dropRendered();
    paint();
    setModes();
    renderSide();
  };
  const pickLook = (lookPick = el("select"));
  pickLook.title = "The appearance: which material each submesh shows";
  const fillLooks = () => {
    pickLook.hidden = appearances.length === 0;
    pickLook.replaceChildren(
      ...appearances.map((a) => {
        const o = el("option", "", a.name);
        o.value = a.name;
        o.selected = a.name === appearance;
        return o;
      }),
    );
  };
  fillLooks();
  pickLook.addEventListener("change", () => void showLook(pickLook.value));
  bar.appendChild(pickLook);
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
      setModes();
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
    return b;
  };
  toggle("Wireframe", false, (on) => { wireframe = on; setModes(); }, "Show the triangles");
  toggle("Bounds", false, (on) => { bounds.visible = on; }, "The box around what is shown");
  toggle("Grid", true, (on) => { grid.visible = on; }, "A ground grid, one metre per line at this scale");
  const fit = el("button", "", "Frame");
  fit.title = "Fit the view to what is shown";
  fit.addEventListener("click", frame);
  note2 = el("span", "dim");
  // Play and Pause for the opening tool's motions, there while the model has some: a part that moves is hard to click.
  const playButton = el("button");
  const renderPlay = () => {
    playButton.hidden = !motions.any;
    playButton.textContent = paused ? "Play" : "Pause";
    playButton.title = paused ? "Play the model's motion" : "Stop the model's motion where it is, such as to click a part";
  };
  playButton.addEventListener("click", () => { paused = !paused; renderPlay(); });
  renderPlay();
  const setMotions = (next: ModelMotions | null) => {
    // Gone and given again later, they play.
    if (!next && motions.any) paused = false;
    motions.set(next);
    renderPlay();
    updateMarks();
    const log = options.log ?? console.warn;
    for (const name of Object.keys(next?.parts ?? {})) {
      const some = parts.filter((p) => p.material === name);
      if (!some.length) log(`3D view: the model has no material named ${name}, so its motion moves nothing`);
      else if (some.some((p) => (p.object as THREE.SkinnedMesh).isSkinnedMesh)) log(`3D view: ${name} is on a skeleton, which holds it: its motion does not show`);
    }
  };
  bar.append(fit, playButton);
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
  const lights = lightControls(lighting, options.onLight) as (HTMLButtonElement | HTMLSelectElement)[];
  // With Colour only there is no light to set.
  const lightsOff = () => lights.forEach((c) => (c.disabled = colourOnly));
  bar.append(...lights);
  toggle("Colour only", colourOnly, (on) => { colourOnly = on; setModes(); lightsOff(); }, "The colours as the textures have them, with no light, shine, shadow or glow, to compare with another picture");
  lightsOff();
  bar.append(stats, note2);

  let section: PageSection | null = null;
  interface RowView {
    element: HTMLElement;
    update: (r: PageRow) => void;
  }
  const rowsBox = el("div", "modelrows");
  const rowViews = new Map<string, RowView>();
  // Side list: the submeshes of the current LOD, with their material and counts.
  // The checkbox shows and hides a part and answers only its own click; a click anywhere else on a row selects it (#64).
  const partsHead = el("div", "partshead");
  const partsTitle = el("div", "label", "Submeshes");
  const allOn = iconButton("rect 2.5 2.5 11 11|path M5 8.2 7.2 10.4 11 5.8", "Select All: show every part");
  const allOff = iconButton("rect 2.5 2.5 11 11", "De-select All: hide every part");
  const partsButtons = el("div", "partsbuttons");
  partsButtons.append(allOn, allOff);
  partsHead.append(partsTitle, partsButtons);
  const partsList = el("div", "partslist");
  const listBox = (list: HTMLElement, name: string) => {
    list.tabIndex = 0;
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", name);
  };
  listBox(partsList, "Submeshes");
  partsBox.append(partsHead, partsList);
  let partRows: { part: Part; element: HTMLElement; box: HTMLInputElement }[] = [];
  /** The checkboxes as the parts are shown; a button that would change nothing is off. */
  const renderChecks = () => {
    for (const r of partRows) r.box.checked = !hidden.has(r.part.submesh);
    allOn.disabled = partRows.every((r) => r.box.checked);
    allOff.disabled = partRows.every((r) => !r.box.checked);
  };
  const showParts = (list: Part[], on: boolean) => {
    for (const p of list) if (on) hidden.delete(p.submesh); else hidden.add(p.submesh);
    renderChecks();
    apply();
  };
  allOn.addEventListener("click", () => showParts(levelParts(), true));
  allOff.addEventListener("click", () => showParts(levelParts(), false));
  // A list scrolls to the selection when it changes, or when its tab is opened after that.
  let revealIn = { rows: false, parts: false };
  /** Marks the selection in both lists and on the model. */
  const renderChoice = () => {
    const { rows, submeshes } = markedNow();
    const mark = (list: HTMLElement, items: { element: HTMLElement; on: boolean }[]) => {
      for (const x of items) x.element.setAttribute("aria-selected", String(x.on));
      const first = items.find((x) => x.on)?.element.id;
      if (first) list.setAttribute("aria-activedescendant", first);
      else list.removeAttribute("aria-activedescendant");
    };
    mark(partsList, partRows.map((r) => ({ element: r.element, on: submeshes.includes(r.part.submesh) })));
    mark(rowsBox, sectionRows.flatMap((r) => { const v = rowViews.get(r.id); return v ? [{ element: v.element, on: rows.includes(r.id) }] : []; }));
    updateMarks();
  };
  const revealNow = () => {
    const show = (list: HTMLElement) => list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
    if (revealIn.rows && !sectionBox.hidden) { revealIn.rows = false; show(rowsBox); }
    if (revealIn.parts && !partsBox.hidden) { revealIn.parts = false; show(partsList); }
  };
  function revealChoice(): void {
    revealIn = { rows: true, parts: true };
    revealNow();
  }
  const setChoice = (next: PartChoice) => {
    choice = next;
    renderChoice();
    revealChoice();
  };
  const clickChoice = (clicked: PartChoice) => setChoice(choose(choice, clicked, sectionRows, levelParts()));
  /** A click on a row selects it, but not on its checkbox (its buttons see to it themselves), nor while its words are being marked to copy. */
  const rowClicks = (row: HTMLElement, clicked: () => PartChoice, itsParts: () => Part[]) => {
    const own = (e: Event) => !(e.target as HTMLElement).closest("button, input");
    row.addEventListener("click", (e) => {
      const words = getSelection();
      if (!own(e) || e.detail > 1 || (words?.toString() && row.contains(words.anchorNode))) return;
      clickChoice(clicked());
    });
    row.addEventListener("dblclick", (e) => {
      if (!own(e)) return;
      getSelection()?.removeAllRanges();
      setChoice(clicked());
      frameParts(itsParts().filter((p) => !hidden.has(p.submesh)));
    });
  };
  partsList.addEventListener("keydown", (e) => {
    if (e.target !== partsList) return;
    const marked = markedNow().submeshes;
    const to = step(e.key, partRows.findIndex((r) => marked.includes(r.part.submesh)), partRows.length);
    if (to !== undefined) setChoice({ submesh: partRows[to].part.submesh });
    else if (e.key === " " && marked.length) {
      const some = levelParts().filter((p) => marked.includes(p.submesh));
      showParts(some, some.some((p) => hidden.has(p.submesh)));
    } else return;
    e.preventDefault();
  });
  const onEscape = (e: KeyboardEvent) => {
    // The part menu's Escape closes the menu, and a field's or a hidden view's is its own.
    if (e.key !== "Escape" || e.defaultPrevented || !choice || !container.getClientRects().length) return;
    if ((e.target as HTMLElement | null)?.closest?.('select, textarea, input:not([type="checkbox"])')) return;
    setChoice(null);
  };
  document.addEventListener("keydown", onEscape);
  const renderSide = () => {
    partsTitle.hidden = !!section; // the tab says it
    partRows = [];
    // The start every name shares is left out, so a narrow list tells the parts apart; the tooltip has the whole name.
    const start = sharedStart(parts.map((p) => p.material)).length;
    for (const p of levelParts().sort((a, b) => a.submesh - b.submesh)) {
      const row = el("div", "part");
      row.id = `meshpart-${p.submesh}`;
      row.setAttribute("role", "option");
      const box = el("input");
      box.type = "checkbox";
      box.title = "Show this part";
      box.setAttribute("aria-label", `Show ${p.submesh} ${p.material}`);
      box.addEventListener("change", () => showParts([p], box.checked));
      rowClicks(row, () => ({ submesh: p.submesh }), () => [p]);
      const swatch = el("span", "swatch");
      swatch.style.background = `#${colourFor(p.material).getHexString()}`;
      row.append(box, swatch, el("span", "name", `${p.submesh}  ${p.material.slice(start)}`), el("span", "size", `${Math.round(p.triangles).toLocaleString()} tris`));
      row.title = `${p.object.name}\n${p.material}`;
      partRows.push({ part: p, element: row, box });
    }
    partsList.replaceChildren(...partRows.map((r) => r.element));
    renderChecks();
    renderChoice();
  };

  // The opening tool's section (REDcode issue #62): its title on its tab, its head (line, bar, buttons), the Before and
  // After switch while it has set materials, and its rows, which scroll under them. Every word goes in as text; pictures come as data: URIs from the host.
  // Updates change the elements in place: a button stays the same element while its list is unchanged, so a click that
  // spans an update is not lost and the keyboard stays on it.
  const StateWords: Record<RowState, string> = { waiting: "Waiting", working: "Working", done: "Done", kept: "Kept", failed: "Failed" };
  /** A bar whose fill is set in place. */
  const progressBar = () => {
    const b = el("div", "modelbar");
    const fill = el("div");
    b.append(fill);
    b.setAttribute("role", "progressbar");
    b.setAttribute("aria-valuemin", "0");
    b.setAttribute("aria-valuemax", "100");
    const set = (progress: number | undefined) => {
      b.hidden = progress === undefined;
      if (progress === undefined) return;
      const p = Math.min(1, Math.max(0, progress));
      fill.style.width = `${Math.round(p * 1000) / 10}%`;
      b.setAttribute("aria-valuenow", String(Math.round(p * 100)));
    };
    return { element: b, set };
  };
  /** A line of text shown only when it has words. */
  const textLine = (cls: string) => {
    const e = el("div", cls);
    const set = (s: string | undefined) => {
      e.hidden = !s;
      if (e.textContent !== (s ?? "")) e.textContent = s ?? "";
    };
    return { element: e, set };
  };
  /** Buttons rebuilt only when their ids or labels change. */
  const buttonRow = (row?: string) => {
    const box = el("div", "modelbuttons");
    let key = "";
    const set = (list: ModelButton[] | undefined) => {
      const next = JSON.stringify((list ?? []).map((b) => [b.id, b.label]));
      box.hidden = !list?.length;
      if (next === key) return;
      key = next;
      box.replaceChildren(
        ...(list ?? []).map((b) => {
          const button = el("button", "", b.label);
          button.addEventListener("click", (e) => {
            e.stopPropagation();
            // A row's button works on that row, so it is the one selected (#64): never cleared by it.
            if (row !== undefined) setChoice({ row });
            options.onModelEvent?.(row === undefined ? { button: b.id } : { button: b.id, row });
          });
          return button;
        }),
      );
    };
    return { element: box, set };
  };
  // The tabs (REDcode issue #63): the tool's shows when its section first appears, then the modder's choice stays.
  let toolShown = true;
  const pickTab = (tool: boolean) => {
    toolShown = tool;
    // A row hidden under the mouse sends no pointerleave, so its outline is taken off here.
    pointedRow = undefined;
    updateMarks();
    renderTabs();
    revealNow();
    options.onPartsTab?.(!tool);
  };
  const toolTab = el("button", "sidetab");
  toolTab.addEventListener("click", () => pickTab(true));
  const partsTab = el("button", "sidetab", "Submeshes");
  partsTab.title = "The model's parts, each shown or hidden by its box";
  partsTab.addEventListener("click", () => pickTab(false));
  tabRow.append(toolTab, partsTab);
  const renderTabs = () => {
    tabRow.hidden = !section;
    side.classList.toggle("tabbed", !!section);
    // Without a section both are in one list: the Before and After switch, when there is one, over the submeshes.
    sectionBox.hidden = section ? !toolShown : setMats.size === 0;
    partsBox.hidden = !!section && toolShown;
    partsTitle.hidden = !!section;
    for (const [b, on] of [[toolTab, toolShown], [partsTab, !toolShown]] as const) {
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
    }
  };
  const headText = textLine("modeltext");
  const headBar = progressBar();
  const headButtons = buttonRow();
  const head = el("div", "modelhead");
  head.append(headText.element, headBar.element, headButtons.element);
  const setHead = (h: Omit<PageSection, "rows"> | null) => {
    head.hidden = !h;
    if (!h) return;
    if (toolTab.textContent !== h.title) toolTab.textContent = toolTab.title = h.title;
    headText.set(h.text);
    headBar.set(h.progress);
    headButtons.set(h.buttons);
  };
  // Before and After, made once and switched in place.
  const switcher = el("div", "modelswitch");
  const switchLabel = el("div", "label", "Materials");
  const switchGroup = el("div", "modelbuttons");
  const switchButton = (label: string, on: boolean, tip: string) => {
    const b = el("button", "", label);
    b.title = tip;
    b.addEventListener("click", () => {
      if (showSet === on) return;
      showSet = on;
      paint();
      setModes();
      renderSwitch();
    });
    return b;
  };
  const before = switchButton("Before", false, "The file's own materials");
  const after = switchButton("After", true, "The materials the tool set");
  switchGroup.append(before, after);
  switcher.append(switchLabel, switchGroup);
  const renderSwitch = () => {
    const none = setMats.size === 0;
    switcher.hidden = none;
    renderTabs();
    switchLabel.hidden = !!section;
    for (const [b, on] of [[before, !showSet], [after, showSet]] as const) {
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
    }
  };
  // The rows, each kept by its id with its parts, changed in place.
  sectionBox.append(head, switcher, rowsBox);
  const sameList = <T>(a: T[] | undefined, b: T[] | undefined, same: (x: T, y: T) => boolean) => (a ?? []).length === (b ?? []).length && (a ?? []).every((x, i) => same(x, (b ?? [])[i]));
  let rowCount = 0;
  listBox(rowsBox, "Parts");
  rowsBox.addEventListener("keydown", (e) => {
    if (e.target !== rowsBox) return;
    const marked = markedNow().rows;
    const to = step(e.key, sectionRows.findIndex((r) => marked.includes(r.id)), sectionRows.length);
    if (to === undefined) return;
    e.preventDefault();
    setChoice({ row: sectionRows[to].id });
  });
  const makeRow = (id: string): RowView => {
    const row = el("div", "modelrow");
    row.dataset.row = id;
    row.id = `modelrow-${++rowCount}`;
    row.setAttribute("role", "option");
    const material = () => sectionRows.find((r) => r.id === id)?.material;
    rowClicks(row, () => ({ row: id }), () => levelParts().filter((p) => !!p.material && p.material === material()));
    const top = el("div", "modelrowtop");
    const state = el("span", "modelstate");
    const label = el("span", "modellabel");
    const name = el("span", "modelname");
    name.append(state, label);
    // The swatches take a line of their own when the label needs the room.
    const colours = el("span", "modelswatches");
    top.append(name, colours);
    const bar = progressBar();
    const detail = textLine("modeltext");
    const pics = el("div", "modelpics");
    const buttons = buttonRow(id);
    row.append(top, bar.element, detail.element, pics, buttons.element);
    let shown: PageRow | undefined;
    row.addEventListener("pointerenter", () => {
      pointedRow = id;
      updateMarks();
    });
    row.addEventListener("pointerleave", () => {
      if (pointedRow === id) pointedRow = undefined;
      updateMarks();
    });
    const update = (r: PageRow) => {
      row.className = `modelrow ${r.state}`;
      if (r.material) row.title = r.material;
      else row.removeAttribute("title");
      const word = StateWords[r.state] ?? r.state;
      if (state.textContent !== word) state.textContent = word;
      if (label.textContent !== r.label) label.textContent = r.label;
      if (!shown || !sameList(shown.swatches, r.swatches, (a, b) => a === b)) {
        colours.replaceChildren(
          ...(r.swatches ?? []).map((s) => {
            const sw = el("span", "swatch");
            sw.style.background = /^#[0-9a-f]{6}$/i.test(s) ? s : "transparent";
            sw.title = s;
            return sw;
          }),
        );
      }
      colours.hidden = !r.swatches?.length;
      bar.set(r.progress);
      detail.set(r.detail);
      const pictures = (r.pictures ?? []).filter((p) => typeof p.src === "string" && /^data:image\/(png|jpeg|gif|webp);base64,/.test(p.src));
      if (!shown || !sameList(shown.pictures, pictures, (a, b) => a.src === b.src && a.label === b.label)) {
        pics.replaceChildren(
          ...pictures.map((p) => {
            const fig = el("figure");
            const img = el("img");
            img.src = p.src;
            img.alt = p.label;
            fig.append(img);
            if (p.label) fig.append(el("figcaption", "", p.label));
            return fig;
          }),
        );
      }
      pics.hidden = pictures.length === 0;
      buttons.set(r.buttons);
      shown = { ...r, pictures };
    };
    return { element: row, update };
  };
  const renderRows = () => {
    const ids = new Set(sectionRows.map((r) => r.id));
    for (const [id, v] of [...rowViews]) {
      if (ids.has(id)) continue;
      v.element.remove();
      rowViews.delete(id);
    }
    const order: HTMLElement[] = [];
    for (const r of sectionRows) {
      let v = rowViews.get(r.id);
      if (!v) rowViews.set(r.id, (v = makeRow(r.id)));
      v.update(r);
      order.push(v.element);
    }
    // Moved only when the order changed: moving an element takes the keyboard off it.
    const now = [...rowsBox.children];
    if (now.length !== order.length || order.some((e, i) => now[i] !== e)) rowsBox.replaceChildren(...order);
    if (pointedRow !== undefined && !ids.has(pointedRow)) pointedRow = undefined;
  };
  const showSection = (s: PageSection | null, partsTab = false) => {
    if (s && !section) toolShown = !partsTab;
    section = s;
    sectionRows = s?.rows ? [...s.rows] : [];
    // A row that is gone takes its selection with it, so one of that name later does not come up selected.
    const at = choice;
    if (at && "row" in at && !sectionRows.some((r) => r.id === at.row)) choice = null;
    setHead(s);
    renderSwitch();
    renderRows();
    renderChoice();
  };
  /** A section given without rows: its head changes, the rows stay. */
  const changeHead = (h: Omit<PageSection, "rows">) => {
    if (!h || typeof h !== "object") return;
    section = { ...h, rows: sectionRows };
    setHead(h);
    renderSwitch();
  };
  const changeRow = (r: PageRow) => {
    if (!section || !r || typeof r.id !== "string") return;
    const at = sectionRows.findIndex((x) => x.id === r.id);
    if (at >= 0) sectionRows[at] = r;
    else sectionRows.push(r);
    let v = rowViews.get(r.id);
    if (!v) {
      rowViews.set(r.id, (v = makeRow(r.id)));
      rowsBox.append(v.element);
    }
    v.update(r);
    renderChoice();
  };
  // setMaterials: each name built on its own and swapped in as soon as it is ready; the one it replaces is disposed only
  // after the parts were painted with the new one. A later call for a name wins over one still loading.
  const setTokens = new Map<string, number>();
  let alive = true;
  const disposeSet = (s: { material: THREE.MeshStandardMaterial; textures: THREE.Texture[] } | undefined) => {
    if (!s) return;
    disposeLive(s.material);
    s.material.dispose();
    for (const t of s.textures) t.dispose();
  };
  /** Puts a material in (or takes it out, with undefined), paints, then disposes the one it replaced. */
  const swapSet = (name: string, next: { material: THREE.MeshStandardMaterial; textures: THREE.Texture[] } | undefined) => {
    const old = setMats.get(name);
    if (next) setMats.set(name, next);
    else setMats.delete(name);
    // With none left, After is what shows next time (a clean start, or every material taken back).
    if (setMats.size === 0) showSet = true;
    paint();
    setModes();
    renderSwitch();
    disposeSet(old);
  };
  const known = () => new Set(parts.map((p) => nameFor(p)));
  const setMaterials = async (maps: Record<string, RenderedMaps | null>) => {
    const names = known();
    const jobs: Promise<void>[] = [];
    for (const [name, r] of Object.entries(maps ?? {})) {
      const token = (setTokens.get(name) ?? 0) + 1;
      setTokens.set(name, token);
      if (!r) {
        swapSet(name, undefined);
        continue;
      }
      if (!names.has(name)) (options.log ?? console.warn)(`3D view: the model has no material named ${name}; it is kept, and shows if a part comes to use that name`);
      jobs.push(
        (async () => {
          const own: THREE.Texture[] = [];
          let m: THREE.MeshStandardMaterial;
          try {
            m = await renderedMaterial(r, (png, colour) => texture(png, colour, own));
          } catch (e) {
            for (const t of own) t.dispose();
            (options.log ?? console.warn)(`3D view: the material set for ${name} could not be drawn: ${e instanceof Error ? e.message : "one of its images does not decode"}`);
            return;
          }
          if (!alive || setTokens.get(name) !== token) {
            disposeSet({ material: m, textures: own });
            return;
          }
          swapSet(name, { material: m, textures: own });
        })(),
      );
    }
    await Promise.all(jobs);
  };

  if (shading === "edgemat") await loadRendered();
  paint();
  setModes();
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
  const kept = options.state;
  if (kept) {
    camera.position.fromArray(kept.camera);
    controls.target.fromArray(kept.target);
    controls.update();
  }
  let running = true;
  const extent = new THREE.Vector3();
  let last = performance.now();
  const tick = () => {
    if (!running) return;
    const now = performance.now();
    // A tab that was hidden goes on from where it stopped.
    const seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (motions.any && !paused) {
      motions.step(seconds);
      // The boxes go with the parts; the outline is drawn from the parts themselves.
      if (chosenBoxes.length || marks.some((b) => b.visible)) updateMarks();
    }
    controls.update();
    lighting.update(camera);
    // A working row's parts pulse softly (#62), about once a second.
    if (pulsing.length) {
      const a = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin((performance.now() / 1000) * 5));
      for (const b of pulsing) (b.material as THREE.LineBasicMaterial).opacity = a;
    }
    for (const { helper, middle, across } of chosenBoxes) {
      // Under 24 pixels the outline is a dot: a box that stays about 40 pixels across says where the part is.
      const pixel = (2 * middle.distanceTo(camera.position) * Math.tan((camera.fov * Math.PI) / 360)) / (stage.clientHeight || 1);
      helper.visible = across < 24 * pixel;
      if (helper.visible) helper.box.setFromCenterAndSize(middle, extent.setScalar(24 * pixel));
    }
    renderer.render(scene, camera);
    outline.render(root, camera, visible().map((p) => p.object), outlined);
    requestAnimationFrame(tick);
  };
  tick();

  // Actions on a clicked part (REDcode issue #57): a right-click on a part, with no drag (a right drag pans), opens the
  // tool's actions at the cursor, the part's material on top. The right-click selects the part too (issue #64), so its outline says which it is. No hover
  // highlight: it would raycast on every move and fight the shading's shared materials.
  let partActions = options.partActions ?? [];
  const raycaster = new THREE.Raycaster();
  let menu: HTMLElement | null = null;
  let rightDown: { x: number; y: number } | null = null;
  const closeMenu = () => {
    if (!menu) return;
    menu.remove();
    menu = null;
    document.removeEventListener("pointerdown", outside, true);
    window.removeEventListener("blur", closeMenu);
  };
  /** The press that closed the menu: it does only that, and selects nothing. */
  let closedBy: Event | null = null;
  const outside = (e: Event) => {
    if (!menu || menu.contains(e.target as Node)) return;
    closedBy = e;
    closeMenu();
  };
  const partAt = (clientX: number, clientY: number) => {
    const r = renderer.domElement.getBoundingClientRect();
    if (!r.width || !r.height) return undefined;
    raycaster.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), camera);
    const shown = visible();
    // The first part that shows something there (issue #65): one cut out at that spot is seen through, so clicked through.
    const hit = raycaster.intersectObjects(shown.map((p) => p.object), false).find(drawnAt);
    const part = hit && shown.find((p) => p.object === hit.object);
    return part && hit ? { part, point: hit.point } : undefined;
  };
  const openMenu = (clientX: number, clientY: number, part: Part, point: THREE.Vector3) => {
    closeMenu();
    const spec = partMenu(part, partActions);
    // Where that spot is on the part at rest, so a part caught in motion gives the place on it that was clicked.
    const still = motions.restPoint(part, point);
    const at = modelPoint([still.x, still.y, still.z], new THREE.Matrix4().elements, options.space ?? "gltf");
    const m = (menu = el("div", "partmenu"));
    m.setAttribute("role", "menu");
    m.setAttribute("aria-label", spec.heading);
    const head = el("div", "partmenuhead", spec.heading);
    head.title = `${spec.detail}, LOD ${part.lod}`;
    m.append(head);
    const buttons = spec.items.map((item) => {
      const b = el("button", "", item.label);
      b.setAttribute("role", "menuitem");
      b.addEventListener("click", () => {
        closeMenu();
        options.onPartAction?.({ action: item.id, material: part.material, submesh: part.submesh, lod: part.lod, point: at, space: options.space ?? "gltf", ...(appearance ? { appearance } : {}) });
      });
      return b;
    });
    m.append(...buttons);
    m.addEventListener("keydown", (e) => {
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "Escape") {
        e.preventDefault();
        closeMenu();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
        e.preventDefault();
        const n = buttons.length;
        const next = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : e.key === "ArrowDown" ? (i + 1) % n : (i - 1 + n) % n;
        buttons[next]?.focus();
      } else if (e.key === "Tab") {
        // The menu keeps the keyboard until it closes.
        e.preventDefault();
        buttons[(i + (e.shiftKey ? buttons.length - 1 : 1)) % buttons.length]?.focus();
      }
    });
    m.style.left = `${clientX}px`;
    m.style.top = `${clientY}px`;
    document.body.appendChild(m);
    // Kept inside the window, flipped to the cursor's other side near an edge.
    const box = m.getBoundingClientRect();
    if (box.right > window.innerWidth) m.style.left = `${Math.max(0, clientX - box.width)}px`;
    if (box.bottom > window.innerHeight) m.style.top = `${Math.max(0, clientY - box.height)}px`;
    buttons[0]?.focus();
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("blur", closeMenu);
  };
  // A left click without a drag selects the part under it, and beside the model nothing (REDcode issue #64).
  let leftDown: { x: number; y: number } | null = null;
  renderer.domElement.addEventListener("click", (e) => {
    const from = leftDown;
    leftDown = null;
    if (!from || e.detail > 1 || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) return;
    const found = partAt(e.clientX, e.clientY);
    clickChoice(found ? { submesh: found.part.submesh } : null);
  });
  renderer.domElement.addEventListener("pointerdown", (e) => {
    leftDown = e.button === 0 && e !== closedBy ? { x: e.clientX, y: e.clientY } : null;
    if (e.button === 2) rightDown = { x: e.clientX, y: e.clientY };
  });
  renderer.domElement.addEventListener("contextmenu", (e) => {
    const from = rightDown;
    rightDown = null;
    if (!partActions.length) return;
    e.preventDefault();
    // A right drag pans the view; only a click without one opens the menu.
    if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) return;
    const found = partAt(e.clientX, e.clientY);
    if (found) {
      setChoice({ submesh: found.part.submesh });
      openMenu(e.clientX, e.clientY, found.part, found.point);
    } else closeMenu();
  });
  renderer.domElement.addEventListener("wheel", closeMenu, { passive: true });

  return {
    dispose: () => {
      running = false;
      closeMenu();
      document.removeEventListener("keydown", onEscape);
      observer.disconnect();
      controls.dispose();
      lighting.dispose();
      renderer.dispose();
      for (const m of rendered.values()) disposeLive(m);
      for (const m of [...flat.values(), ...rendered.values()]) m.dispose();
      for (const t of textures) t.dispose();
      alive = false;
      for (const s of setMats.values()) disposeSet(s);
      setMats.clear();
      for (const b of marks) b.dispose();
      outline.dispose();
    },
    refreshMaterials: (change?: MaterialsChange) => {
      // Another shading shows: EDGEmat's is drawn anew when it is picked.
      if (shading !== "edgemat") return dropRendered();
      // Only a live material's numbers changed: set them, no new render (a slider drag redraws as it moves).
      const live = change?.uniforms ? Object.entries(change.uniforms) : [];
      if (live.length && live.every(([name]) => rendered.has(name) && isLive(rendered.get(name)!))) {
        if (live.every(([name, values]) => setLiveUniforms(rendered.get(name)!, values))) return;
      }
      void loadRendered().then(() => {
        paint();
        setModes();
      });
    },
    /** Shows an appearance by name, without case (REDcodeApi.openMesh on an open view); false when the mesh has none of that name. */
    showAppearance: (name: string): boolean => {
      const found = lookNamed(name);
      if (!found) return false;
      if (found !== appearance) void showLook(found);
      return true;
    },
    setAppearances: async (list: { name: string; chunkMaterials: string[] }[]) => {
      appearances = list;
      const next = lookNamed(appearance) ?? appearances[0]?.name;
      fillLooks();
      if (next !== undefined) return showLook(next);
      appearance = undefined;
      paint();
      setModes();
      renderSide();
    },
    state: () => ({ camera: camera.position.toArray(), target: controls.target.toArray(), lod, shading, hidden: [...hidden], colourOnly, paused }),
    setPartActions: (actions: PartAction[]) => {
      partActions = Array.isArray(actions) ? actions : [];
      closeMenu();
    },
    setSection: (s: PageSection | null, partsTab?: boolean) => showSection(s && typeof s === "object" ? s : null, partsTab),
    setHead: changeHead,
    updateRow: changeRow,
    setMaterials,
    setMotions,
  };
}

// Exposed for the plain scripts that host the viewer (the CR2W editor page and the glTF viewer page).
(window as unknown as { REDcodeMesh: { mount: typeof mount; mountAnimations: typeof mountAnimations; mountSector: typeof mountSector } }).REDcodeMesh = { mount, mountAnimations, mountSector };
