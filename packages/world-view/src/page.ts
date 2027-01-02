// @edgemodders/world-view, the page half (the API agreed with EDGEbuilder in EDGEbuilder #8): the game's
// things in a three.js scene. Each unique mesh is drawn as one InstancedMesh per GLB primitive with all its
// placements; things with no mesh are markers; the caller's own objects go in the same scene. Picking is a
// ray against each placement's box, so it stays fast with thousands of copies. Browser only: a webview, a
// REDnode overlay page or any page with WebGL.

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createStage, type LightSettings, type Stage } from "./stage";
import { createVolume, type Volume } from "./volume";
import { createOverlays } from "./overlays";
import { createHandles, type Handles } from "./handles";
import { anglesOf, lookAlong, gamePoint, meshMatrix, neatPoint, overlayItemId, overlayItemOf, toView, type GamePoint, type Overlay, type OverlayChange, type OverlayItem, type OverlayMesh, type OverlayNode } from "./overlayItems";

export type { LightSettings } from "./stage";
export type { Volume } from "./volume";
export * from "./overlayItems";
export { overlayColour } from "./overlays";
export type { HandledItem, HandleEvent, Handles } from "./handles";

/** As the host half sends them. */
export interface PagePlacement {
  id: string;
  matrix: number[];
  range?: number;
  /** The node's mesh appearance: which material each submesh shows, once setMaterials has named them. */
  appearance?: string;
  /** The distances at which the game hides it (the host half's Placement.hide): culling "streaming" goes by them too. */
  hide?: { near?: number; far?: number };
  /** The node's class: a look that names one goes only on a node of it. */
  class?: string;
  /** A stand-in mesh for distance (the host half's Placement.proxy): WorldViewOptions.proxies is for these. */
  proxy?: boolean;
}

/** A mesh appearance as the host half's meshMaterials reads it: the material named per submesh index. */
export interface PageAppearance {
  name: string;
  chunkMaterials: string[];
}

export interface PageMarker {
  id: string;
  kind: string;
  class: string;
  resource?: string;
  matrix: number[];
  box?: { min: number[]; max: number[] };
  range?: number;
}

export interface Pose {
  position: number[];
  target: number[];
}

/** The camera in the game's axes: where it stands, and how it looks (yaw 0 is +Y, counterclockwise; pitch up is positive). */
export interface GameCamera {
  position: GamePoint;
  yaw: number;
  pitch: number;
  /** Degrees from the top to the bottom of the view. */
  fov: number;
}

export interface WorldViewOptions {
  /** Each mesh in its own colour, or each material name in its own. */
  colourBy?: "mesh" | "material";
  /** "streaming": a placement shows only within its streaming distance of the camera, as in the game. "none": all of them. */
  culling?: "streaming" | "none";
  /**
   * The stand-in meshes for distance (PagePlacement.proxy), in every sector loaded: as the rest, see-through, or not at
   * all. One that is selected, or has a look of an overlay's, shows all the same. "shown" when not given.
   */
  proxies?: "shown" | "ghost" | "hidden";
  background?: THREE.ColorRepresentation;
  /** Draw the markers (things with no mesh). On at first. */
  markers?: boolean;
  light?: Partial<LightSettings>;
  /** The selection colour. */
  accent?: THREE.ColorRepresentation;
}

/** What a click on the ground gives (groundAt): a place on what is drawn there, by its faces and not by its box. */
export interface GroundPoint {
  /** In the game's axes. */
  position: GamePoint;
  /** The way the surface faces there: 0, 0, 1 on a level floor. */
  normal: GamePoint;
  /** What was clicked, by its id in the view; null where nothing is drawn: then the place is level with what the camera orbits. */
  id: string | null;
}

/** What the copies of a mesh wear, in one of its appearances or in all the rest. */
export interface MeshDress {
  appearance?: string;
  /** By submesh. */
  materials: (THREE.Material | undefined)[];
  /** For a submesh with none. */
  rest: THREE.Material;
}

export interface Picked {
  id: string;
  point: THREE.Vector3;
}

export interface WorldView {
  addMesh(mesh: string, glb: ArrayBuffer, placements: PagePlacement[]): Promise<void>;
  addMarkers(markers: PageMarker[]): void;
  /** Takes out every id under "<sector>#". */
  unloadSector(path: string): void;
  addObject(id: string, object: THREE.Object3D): void;
  removeObject(id: string): void;
  /**
   * Draws a tool's overlay (overlayItems.ts: points, boxes, volumes, frustums and meshes, in the game's axes), or
   * draws it anew, and gives the sectors' own things the looks in its nodes. Its items are picked, selected,
   * highlighted and framed by overlayItemId(overlay, item); frame() of everything leaves them out. A mesh item is
   * drawn as the sectors' meshes are once its .glb is there: meshesWanted() names the ones to hand to addMesh, with
   * no placements. Until then a small box stands in for it.
   */
  setOverlay(id: string, overlay: Overlay): void;
  changeOverlay(id: string, change: OverlayChange): void;
  removeOverlay(id: string): void;
  /** The meshes that overlays' items wait for, each once, as the items name them. */
  meshesWanted(): string[];
  /** Of an overlay's nodes, the ones that nothing loaded answers to: another number, another mesh, or not loaded. */
  overlayNodesMissing(id: string): OverlayNode[];
  /** The place on the ground under the cursor, or on a wall or a thing. Ghosted things do not count. Null towards the sky. */
  groundAt(x: number, y: number): GroundPoint | null;
  /**
   * Takes the next click as a place, and shows where it would be under the cursor meanwhile. The camera works as
   * before, and a click picks nothing. cb gets the place once, or null when it was ended (by what it returns, or by
   * another pickGround).
   */
  pickGround(cb: (at: GroundPoint | null) => void, onHover?: (at: GroundPoint | null) => void): () => void;
  /** A place is waited for, or was clicked a moment ago: a double click then belongs to it too. */
  readonly placing: boolean;
  /** Handles to move, turn and scale overlays' items with. */
  readonly handles: Handles;
  /** An overlay's item, by the id a pick gives. */
  overlayItem(id: string): OverlayItem | undefined;
  /** Flies to all of an overlay; false when it holds nothing. */
  flyToOverlay(id: string): boolean;
  /** Flies to a place in the game's axes, to see this many metres round it (5 when not given). */
  flyToPlace(position: GamePoint, radius?: number): void;
  /** The camera in the game's axes, to read and to set (fov is the view's own). */
  gameCamera(): GameCamera;
  setGameCamera(camera: { position: GamePoint; yaw: number; pitch?: number }): void;
  /**
   * Draws a placement with another .glb (a textured mesh, an entity) instead of the plain mesh. prepare, when
   * given, sees the loaded scene before it is drawn, such as to set its materials.
   */
  replaceMesh(id: string, glb: ArrayBuffer, prepare?: (scene: THREE.Object3D) => void | Promise<void>): Promise<void>;
  /** Draws a placement replaced by replaceMesh with its plain mesh again. */
  restoreMesh(id: string): void;
  /**
   * Draws every copy of a mesh with these materials, one for each submesh, in place of its plain colour; null for the
   * plain colour again. A dress with no appearance is for the copies no other names. A copy that is ghosted,
   * tinted or a see-through layer's stays so, and a selected one gets a box round it, so its colours can be judged.
   * The materials stay the caller's to dispose.
   */
  dressMesh(mesh: string, dresses: MeshDress[] | null): void;
  /** Whether a thing is drawn with the materials dressMesh gave its mesh. */
  isDressed(id: string): boolean;
  /** Which part (submesh) of a mesh placement is under the cursor, by its faces; null when none of them is. */
  partAt(id: string, x: number, y: number): number | null;
  /** A mesh's appearances, for colouring by material: each placement's parts by the materials its appearance names. */
  setMaterials(mesh: string, appearances: PageAppearance[]): void;
  setHidden(ids: string[], how: "hidden" | "ghost" | "shown"): void;
  /**
   * A sector's things drawn see-through in one colour, as a layer under the sector in focus; null draws them
   * as usual. They stay pickable and selectable.
   */
  setSectorLook(sector: string, look: { colour: number; opacity: number } | null): void;
  /** Draws these in the selection colour; with current, that one in it and the rest paler. */
  highlight(ids: string[], current?: string | null): void;
  /**
   * What a box on the screen takes (client coordinates): each shown thing whose middle is inside it, at any
   * depth, or with touching, whose box reaches into it. Hidden things are left out; ghosted ones are in.
   */
  idsInRect(x0: number, y0: number, x1: number, y1: number, options?: { touching?: boolean }): string[];
  /** What a box in the world takes: each shown thing whose middle is in it, or with touching, whose box touches it. */
  idsInBox(box: THREE.Box3, options?: { touching?: boolean }): string[];
  /** Every shown thing, for a Select All. */
  idsShown(): string[];
  /** Shift+drag on the canvas draws a box on the screen; this hears it when the button comes up (with the event, for Ctrl). */
  onBoxSelect(cb: (rect: { x0: number; y0: number; x1: number; y1: number }, event: PointerEvent) => void): () => void;
  /** The volume tool: a box in the world to select with. */
  readonly volume: Volume;
  pick(x: number, y: number): Picked | null;
  onPick(cb: (picked: Picked | null, event: PointerEvent) => void): () => void;
  onPointer(cb: (type: "down" | "move" | "up", event: PointerEvent, id: string | null) => void): () => void;
  toCanvas(world: THREE.Vector3): [number, number];
  rayFrom(x: number, y: number): { origin: THREE.Vector3; direction: THREE.Vector3 };
  /** The three.js camera, for a gizmo, with its pose (where it is and what it orbits) to read and set. */
  readonly camera: WorldCamera;
  frame(ids?: string[]): void;
  /** frame, with the camera gliding there. from: look from above, or from the side the view starts on; else from where it is. */
  flyTo(ids?: string[], from?: "top" | "start"): void;
  /** A camera move held on or off, for on-screen buttons; fast and slow as Shift and Ctrl on the keys. */
  hold(move: CameraMove, on: boolean, how?: { fast?: boolean; slow?: boolean }): void;
  /** The fly speed's multiplier, 1 at first; the wheel changes it while the right button is held. */
  flySpeed: number;
  onFlySpeed(cb: (speed: number) => void): () => void;
  setOptions(options: Partial<WorldViewOptions>): void;
  /** How many placements, markers and draws are on screen now, for a status line. */
  /**
   * What is loaded and drawn. With a sector's path, only its things (placements whose id starts `<sector>#`):
   * the meshes with any, its placements, and how many of them show; its markers; draws stays the whole view's. proxies:
   * how many of the placements are stand-in meshes, and proxiesHidden how many of those the proxies option keeps out.
   */
  stats(sector?: string): { meshes: number; placements: number; shown: number; markers: number; draws: number; proxies: number; proxiesHidden: number };
  /** The sectors with things loaded, by the ids' `<sector>#` part, in the order first seen. */
  sectors(): string[];
  readonly lighting: Stage;
  readonly scene: THREE.Scene;
  readonly renderer: THREE.WebGLRenderer;
  dispose(): void;
}

/**
 * The camera's moves. forward and back fly where the camera looks; left and right strafe; up and down go up
 * and down in the world; panUp and panDown move along the screen's up; zoomIn and zoomOut go closer to and
 * further from what it orbits; orbitLeft and orbitRight turn round it.
 */
export type CameraMove = "forward" | "back" | "left" | "right" | "up" | "down" | "panUp" | "panDown" | "zoomIn" | "zoomOut" | "orbitLeft" | "orbitRight";

export type WorldCamera = THREE.PerspectiveCamera & { readonly pose: Pose; readonly goal: Pose; setPose(pose: Pose): void };

/** A place a mesh is drawn: a sector's, or an overlay's item. */
type Placed = PagePlacement & { overlay?: string; tint?: THREE.Color };

interface MeshRecord {
  key: string;
  name: string;
  /** The GLB's primitives, each baked into the mesh's own space. */
  parts: { geometry: THREE.BufferGeometry; material: string; submesh: number }[];
  /** From setMaterials: the material per submesh, by appearance name in lower case; first is the first appearance's. */
  materials?: { byName: Map<string, string[]>; first: string[] };
  box: THREE.Box3;
  placements: Placed[];
  matrices: THREE.Matrix4[];
  boxes: THREE.Box3[];
  drawn: THREE.InstancedMesh[];
  /** Which placement each instance slot shows. */
  slots: number[];
}

/** An overlay's mesh items and its looks for the sectors' things. */
interface ToolSet {
  visible: boolean;
  colour?: string;
  items: Map<string, OverlayMesh>;
  wants: Want[];
}

interface Want {
  node: OverlayNode;
  colour: THREE.Color;
  visible: boolean;
  found: boolean;
}

/** Which look counts where two overlays name one thing. */
const LookStrength = { highlight: 1, ghost: 2, hide: 3 };
const NodeGhost = 0xff8a8a;

interface MarkerRecord {
  marker: PageMarker;
  matrix: THREE.Matrix4;
  box: THREE.Box3;
}

const MarkerColours: Record<string, number> = { entity: 0xffb347, decal: 0x9ab8ff, light: 0xffe066, collision: 0x55606f, sound: 0x7cfc9a, area: 0xc39bff, other: 0x8a94a6 };

/**
 * A stable colour for a name. Hue, saturation and lightness each come from their own bits of the hash, so
 * names whose hues are close still differ.
 */
export function colourFor(name: string): THREE.Color {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  h >>>= 0;
  const hue = (h % 360) / 360;
  const sat = 0.3 + ((h >>> 9) % 8) * 0.05;
  const light = 0.36 + ((h >>> 13) % 6) * 0.04;
  return new THREE.Color().setHSL(hue, sat, light);
}

const sectorOf = (id: string) => id.slice(0, id.lastIndexOf("#"));

export function createWorldView(canvas: HTMLCanvasElement, options: WorldViewOptions = {}): WorldView {
  let opts: Required<Pick<WorldViewOptions, "colourBy" | "culling" | "markers">> & WorldViewOptions = { colourBy: "mesh", culling: "streaming", markers: true, ...options } as Required<Pick<WorldViewOptions, "colourBy" | "culling" | "markers">> & WorldViewOptions;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.background ?? 0x0d1017);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 20000);
  camera.position.set(30, 30, 30);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.screenSpacePanning = true;
  // As EDGEbuilder's free camera: the left button orbits (Shift or Ctrl with it pans), the middle pans, the
  // right looks round and flies with the keys (below), and the wheel goes towards the cursor.
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: null };
  controls.zoomToCursor = true;
  const stage = createStage(renderer, scene, options.light);
  const accent = new THREE.Color(options.accent ?? 0x19f3ff);
  /** The rest of a selection, beside its current one. */
  const paleAccent = accent.clone().lerp(new THREE.Color(1, 1, 1), 0.55);
  const white = new THREE.Color(1, 1, 1);
  const loader = new GLTFLoader();

  const world = new THREE.Group();
  scene.add(world);
  const records = new Map<string, MeshRecord>();
  const markers = new Map<string, MarkerRecord>();
  const objects = new Map<string, THREE.Object3D>();
  const replaced = new Map<string, THREE.Object3D>();
  const hidden = new Set<string>();
  const ghosted = new Set<string>();
  /** Sectors drawn see-through in a colour (layers), by lower-case path. */
  const looks = new Map<string, { key: string; colour: THREE.Color; opacity: number }>();
  const lookMaterials = new Map<string, THREE.MeshStandardMaterial>();
  const lookOf = (id: string) => (looks.size ? looks.get(sectorOf(id).toLowerCase()) : undefined);
  let highlighted = new Set<string>();
  let current: string | null = null;
  const highlightColour = (id: string) => (current === null || id === current ? accent : paleAccent);
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  let markerMeshes: THREE.InstancedMesh[] = [];
  let markerSlots: string[][] = [];
  const ghostGroup = new THREE.Group();
  scene.add(ghostGroup);

  /** A stand-in mesh that the proxies option draws see-through, or keeps out; an overlay's look goes first. */
  const faded = (p: Placed) => !!p.proxy && opts.proxies === "ghost" && !nodeLooks.has(p.id);
  const keptOut = (p: Placed) => !!p.proxy && opts.proxies === "hidden" && !nodeLooks.has(p.id) && !highlighted.has(p.id);

  const dresses = new Map<string, MeshDress[]>();
  /** What a copy wears (an index in its mesh's dresses), or -1: a look, a tint and a layer's see-through go first. */
  const dressOf = (record: MeshRecord, p: Placed): number => {
    const list = dresses.size ? dresses.get(record.key) : undefined;
    if (!list || p.tint || nodeLooks.has(p.id) || lookOf(p.id) || faded(p)) return -1;
    const own = (p.appearance ?? "").toLowerCase();
    const named = list.findIndex((d) => d.appearance !== undefined && d.appearance.toLowerCase() === own);
    return named >= 0 ? named : list.findIndex((d) => d.appearance === undefined);
  };

  /** Coloured by material once the mesh's names are known: then each copy's colour is its instance colour. */
  const byMaterial = (record: MeshRecord) => opts.colourBy === "material" && !!record.materials;
  const materialFor = (record: MeshRecord) => {
    const name = byMaterial(record) ? "white" : `r:${record.key}`;
    let m = materials.get(name);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: name === "white" ? 0xffffff : colourFor(name), roughness: 0.8, metalness: 0 });
      materials.set(name, m);
    }
    return m;
  };
  const materialColours = new Map<string, THREE.Color>();
  /** A copy's colour for one part: the selection's, or (by material) its material's, or white over the mesh's colour. */
  const copyColour = (record: MeshRecord, part: MeshRecord["parts"][number], placement: Placed) => {
    if (highlighted.has(placement.id)) return highlightColour(placement.id);
    const node = nodeLooks.get(placement.id);
    if (node) return node.colour;
    if (placement.tint) return placement.tint;
    const look = lookOf(placement.id);
    if (look) return look.colour;
    // Its own colour, on the see-through material that all of them share.
    if (!byMaterial(record)) return faded(placement) ? materialFor(record).color : white;
    const m = record.materials!;
    const names = (placement.appearance && m.byName.get(placement.appearance.toLowerCase())) || m.first;
    const name = names[part.submesh] || part.material;
    let c = materialColours.get(name);
    if (!c) materialColours.set(name, (c = colourFor(`m:${name}`)));
    return c;
  };

  // ---- overlays' meshes, and their looks for the sectors' things (overlayItems.ts) ----
  const toolSets = new Map<string, ToolSet>();
  /** Where each mesh item is drawn, by its id in the view. */
  const toolAt = new Map<string, MeshRecord>();
  /** The items whose mesh is not here yet, by the mesh in lower case. */
  const waiting = new Map<string, Map<string, { overlay: string; item: OverlayMesh }>>();
  /** The sectors' things with a look, by their id as drawn. */
  const nodeLooks = new Map<string, Want>();
  /** The looks asked for, by "<sector>#<entry>" or "<sector>#<entry>.<copy>" in lower case. */
  const wants = new Map<string, Want[]>();
  /** A mesh drawn see-through (a ghosted thing), or in one plain colour (a tint, a highlight), beside the sectors' looks. */
  const drawKey = (record: MeshRecord, p: Placed) => {
    const worn = dressOf(record, p);
    if (worn >= 0) return `dress:${worn}`;
    const node = nodeLooks.get(p.id);
    if (node) return node.node.look === "ghost" ? "ghost" : "flat";
    return p.tint ? "flat" : (lookOf(p.id)?.key ?? (faded(p) ? "ghost" : ""));
  };
  lookMaterials.set("ghost", new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false }));
  lookMaterials.set("flat", new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 }));

  /** Gives a thing its look, when one is asked for and it is still the thing meant. */
  const lookFor = (id: string, mesh: string | undefined, cls: string | undefined) => {
    if (!wants.size) return;
    const key = id.toLowerCase();
    const dot = key.lastIndexOf(".");
    for (const k of dot > key.lastIndexOf("#") ? [key, key.slice(0, dot)] : [key]) {
      for (const w of wants.get(k) ?? []) {
        if (w.node.mesh && w.node.mesh.toLowerCase() !== mesh) continue;
        if (w.node.class && cls !== undefined && w.node.class.toLowerCase() !== cls) continue;
        w.found = true;
        const now = nodeLooks.get(id);
        if (w.visible && (!now || LookStrength[w.node.look] > LookStrength[now.node.look])) nodeLooks.set(id, w);
      }
    }
  };
  const lookAll = () => {
    nodeLooks.clear();
    wants.clear();
    for (const s of toolSets.values())
      for (const w of s.wants) {
        w.found = false;
        w.visible = s.visible;
        const key = `${w.node.sector}#${w.node.entry}${w.node.copy === undefined ? "" : `.${w.node.copy}`}`.toLowerCase();
        const list = wants.get(key);
        if (list) list.push(w);
        else wants.set(key, [w]);
      }
    if (!wants.size) return;
    for (const r of records.values()) for (const p of r.placements) if (!p.overlay) lookFor(p.id, r.key, p.class?.toLowerCase());
    for (const m of markers.values()) lookFor(m.marker.id, undefined, m.marker.class.toLowerCase());
  };
  /** Things drawn with another .glb follow what hides them. */
  const showReplaced = () => {
    for (const [id, o] of replaced) o.visible = !hidden.has(id) && !ghosted.has(id) && nodeLooks.get(id)?.node.look !== "hide" && toolSets.get(overlayItemOf(id)?.overlay ?? "")?.visible !== false;
  };

  const place = (record: MeshRecord, p: Placed) => {
    const m = new THREE.Matrix4().fromArray(p.matrix);
    record.placements.push(p);
    record.matrices.push(m);
    record.boxes.push(record.box.clone().applyMatrix4(m));
  };
  /** Takes places out of a mesh; false when none of them were its. */
  const keepPlaces = (record: MeshRecord, keep: (p: Placed) => boolean) => {
    const at = record.placements.map((p, i) => (keep(p) ? i : -1)).filter((i) => i >= 0);
    if (at.length === record.placements.length) return false;
    record.placements = at.map((i) => record.placements[i]);
    record.matrices = at.map((i) => record.matrices[i]);
    record.boxes = at.map((i) => record.boxes[i]);
    return true;
  };
  /** Draws a mesh again, or forgets it when nothing draws it any more. */
  const settle = (record: MeshRecord) => {
    redraw(record);
    if (dresses.has(record.key)) drawWornBoxes();
    if (record.placements.length) return;
    for (const part of record.parts) part.geometry.dispose();
    records.delete(record.key);
  };
  const placeItem = (record: MeshRecord, overlay: string, item: OverlayMesh) => {
    const id = overlayItemId(overlay, item.id);
    const tint = item.colour ?? toolSets.get(overlay)?.colour;
    const matrix = meshMatrix(item);
    place(record, { id, matrix, overlay, ...(item.appearance ? { appearance: item.appearance } : {}), ...(tint ? { tint: new THREE.Color(tint) } : {}) });
    toolAt.set(id, record);
    replaced.get(id)?.matrix.fromArray(matrix);
  };
  /** An overlay's mesh items taken out and put in: one moved is both. */
  const placeMeshes = (overlay: string, gone: Iterable<string>, come: Iterable<OverlayMesh>) => {
    const touched = new Set<MeshRecord>();
    const out = new Map<MeshRecord, Set<string>>();
    const left = new Set<string>();
    for (const item of gone) {
      const id = overlayItemId(overlay, item);
      for (const [mesh, list] of waiting) if (list.delete(id) && !list.size) waiting.delete(mesh);
      const record = toolAt.get(id);
      if (!record) continue;
      toolAt.delete(id);
      left.add(id);
      const ids = out.get(record);
      if (ids) ids.add(id);
      else out.set(record, new Set([id]));
    }
    for (const [record, ids] of out) if (keepPlaces(record, (p) => !ids.has(p.id))) touched.add(record);
    for (const item of come) {
      const key = item.mesh.toLowerCase();
      const record = records.get(key);
      if (record) {
        placeItem(record, overlay, item);
        touched.add(record);
      } else {
        const list = waiting.get(key) ?? new Map<string, { overlay: string; item: OverlayMesh }>();
        list.set(overlayItemId(overlay, item.id), { overlay, item });
        waiting.set(key, list);
      }
      left.delete(overlayItemId(overlay, item.id));
    }
    for (const record of touched) settle(record);
    for (const id of left) {
      const old = replaced.get(id);
      if (old) world.remove(old);
      replaced.delete(id);
    }
  };
  /** Its nodes as looks, in the overlay's colour where they name none. */
  const wantsOf = (nodes: OverlayNode[], colour?: string): Want[] =>
    nodes.map((node) => ({ node, colour: new THREE.Color(node.colour ?? (node.look === "ghost" ? NodeGhost : (colour ?? 0xffd54a))), visible: true, found: false }));
  const lookAgain = () => {
    lookAll();
    showReplaced();
    redrawAll();
  };

  // ---- drawing the placements ----
  const camPos = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const visible = (record: MeshRecord, i: number) => {
    const p = record.placements[i];
    if (hidden.has(p.id) || ghosted.has(p.id) || replaced.has(p.id) || nodeLooks.get(p.id)?.node.look === "hide" || keptOut(p)) return false;
    if (p.overlay) return toolSets.get(p.overlay)?.visible !== false;
    if (opts.culling !== "streaming" || ((p.range === undefined || p.range === null) && !p.hide)) return true;
    const d = record.boxes[i].getCenter(centre).distanceTo(camPos);
    // As the game: out of its streaming range, a proxy closer than it shows from, a mesh farther than it shows to.
    if (p.range !== undefined && p.range !== null && d > p.range) return false;
    return !(p.hide?.near !== undefined && d < p.hide.near) && !(p.hide?.far !== undefined && d > p.hide.far);
  };

  const overlays = createOverlays({ canvas, scene, camera, handled: () => handles.on, meshBox: (item) => records.get(item.mesh.toLowerCase())?.box.clone().applyMatrix4(new THREE.Matrix4().fromArray(meshMatrix(item))) });

  /** Rebuilds a mesh's instanced draws for the placements that show now. */
  const redraw = (record: MeshRecord) => {
    for (const d of record.drawn) {
      world.remove(d);
      d.dispose();
    }
    record.drawn = [];
    record.slots = [];
    for (let i = 0; i < record.placements.length; i++) if (visible(record, i)) record.slots.push(i);
    if (!record.slots.length) return;
    // Placements of a sector with a look go into their own see-through draw, and the tinted into a plain one.
    const groups = new Map<string, number[]>();
    for (const pi of record.slots) {
      const key = drawKey(record, record.placements[pi]);
      const g = groups.get(key);
      if (g) g.push(pi);
      else groups.set(key, [pi]);
    }
    for (const part of record.parts) {
      for (const [key, slots] of groups) {
        const dress = key.startsWith("dress:") ? dresses.get(record.key)![Number(key.slice(6))] : undefined;
        const im = new THREE.InstancedMesh(part.geometry, dress ? (dress.materials[part.submesh] ?? dress.rest) : key ? lookMaterials.get(key)! : materialFor(record), slots.length);
        slots.forEach((pi, slot) => {
          im.setMatrixAt(slot, record.matrices[pi]);
          if (!dress) im.setColorAt(slot, copyColour(record, part, record.placements[pi]));
        });
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.frustumCulled = false;
        im.userData.record = record.key;
        if (key && key !== "flat" && !dress) im.renderOrder = 1;
        world.add(im);
        record.drawn.push(im);
      }
    }
  };

  const redrawAll = () => {
    for (const r of records.values()) redraw(r);
    drawMarkers();
    drawWornBoxes();
  };

  /** Selected things that keep their own colours: a box round each instead. */
  const wornBoxes = new THREE.Group();
  scene.add(wornBoxes);
  const unitEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
  function drawWornBoxes() {
    for (const c of [...wornBoxes.children] as THREE.LineSegments[]) {
      wornBoxes.remove(c);
      c.geometry.dispose();
      (c.material as THREE.Material).dispose();
    }
    if (!dresses.size || !highlighted.size) return;
    const at: Record<"now" | "rest", number[]> = { now: [], rest: [] };
    const edges = unitEdges.getAttribute("position");
    const v = new THREE.Vector3();
    for (const key of dresses.keys()) {
      const r = records.get(key);
      for (const i of r?.slots ?? []) {
        const p = r!.placements[i];
        if (!highlighted.has(p.id) || dressOf(r!, p) < 0) continue;
        // Round the mesh as it stands, turned with it.
        const size = r!.box.getSize(new THREE.Vector3());
        const mid = r!.box.getCenter(new THREE.Vector3());
        const into = at[current === null || p.id === current ? "now" : "rest"];
        for (let e = 0; e < edges.count; e++) into.push(...v.fromBufferAttribute(edges, e).multiply(size).add(mid).applyMatrix4(r!.matrices[i]).toArray());
      }
    }
    for (const k of ["now", "rest"] as const) {
      if (!at[k].length) continue;
      const lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at[k], 3)), new THREE.LineBasicMaterial({ color: k === "now" ? accent : paleAccent }));
      lines.frustumCulled = false;
      wornBoxes.add(lines);
    }
  }

  const drawMarkers = () => {
    for (const m of markerMeshes) {
      world.remove(m);
      m.dispose();
    }
    markerMeshes = [];
    markerSlots = [];
    if (opts.markers === false) return;
    const byKind = new Map<string, MarkerRecord[]>();
    for (const r of markers.values()) {
      const id = r.marker.id;
      if (hidden.has(id) || ghosted.has(id) || nodeLooks.get(id)?.node.look === "hide") continue;
      if (opts.culling === "streaming" && r.marker.range !== undefined && r.box.getCenter(centre).distanceTo(camPos) > r.marker.range) continue;
      const list = byKind.get(r.marker.kind) ?? [];
      list.push(r);
      byKind.set(r.marker.kind, list);
    }
    const unit = new THREE.BoxGeometry(1, 1, 1);
    for (const [kind, list] of byKind) {
      const material = new THREE.MeshBasicMaterial({ color: MarkerColours[kind] ?? MarkerColours.other, wireframe: true, transparent: true, opacity: 0.55 });
      const im = new THREE.InstancedMesh(unit, material, list.length);
      const m = new THREE.Matrix4();
      list.forEach((r, slot) => {
        const size = r.box.getSize(new THREE.Vector3()).max(new THREE.Vector3(0.05, 0.05, 0.05));
        m.compose(r.box.getCenter(new THREE.Vector3()), new THREE.Quaternion(), size);
        im.setMatrixAt(slot, m);
        im.setColorAt(slot, highlighted.has(r.marker.id) ? highlightColour(r.marker.id) : (nodeLooks.get(r.marker.id)?.colour ?? white));
      });
      im.frustumCulled = false;
      world.add(im);
      markerMeshes.push(im);
      markerSlots.push(list.map((r) => r.marker.id));
    }
  };

  const drawGhosts = () => {
    for (const c of [...ghostGroup.children]) {
      ghostGroup.remove(c);
      (c as THREE.Box3Helper).dispose?.();
    }
    for (const box of boxesOf(ghosted)) ghostGroup.add(new THREE.Box3Helper(box, 0xff6a6a));
  };

  /** The world boxes of ids: placements', markers', objects' and overlays' items'. In one pass over what is drawn. */
  const boxesOf = (ids: Iterable<string>): THREE.Box3[] => {
    const out: THREE.Box3[] = [];
    const left = new Set(ids);
    if (left.size) for (const r of records.values()) r.placements.forEach((p, i) => left.delete(p.id) && out.push(r.boxes[i].clone()));
    for (const id of left) {
      const o = objects.get(id) ?? replaced.get(id);
      const box = markers.get(id)?.box.clone() ?? (o ? new THREE.Box3().setFromObject(o) : overlays.boxOf(id));
      if (box) out.push(box);
    }
    return out;
  };

  // ---- culling as the camera moves ----
  let culledAt = new THREE.Vector3(Infinity, 0, 0);
  const cull = () => {
    if (opts.culling !== "streaming") return;
    camera.getWorldPosition(camPos);
    if (camPos.distanceTo(culledAt) < 2) return;
    culledAt = camPos.clone();
    redrawAll();
  };

  // ---- picking ----
  const handles = createHandles({
    canvas,
    scene,
    camera,
    item: (id) => overlays.item(id),
    draw(items) {
      const by = new Map<string, OverlayItem[]>();
      for (const x of items) by.set(x.overlay, [...(by.get(x.overlay) ?? []), x.item]);
      for (const [id, set] of by) changeOverlay(id, { set });
    },
    orbit: (on) => void (controls.enabled = on),
  });
  /** The pointer whose press a handle took: its clicks and moves are not the view's. */
  let handled: number | null = null;

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const rayFrom = (x: number, y: number) => {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return { origin: raycaster.ray.origin.clone(), direction: raycaster.ray.direction.clone() };
  };
  const hit = new THREE.Vector3();
  /** An overlay's pin, label or line under the cursor first, then the world, then an overlay's face. */
  const pick = (x: number, y: number): Picked | null => overlays.pickNear(x, y) ?? pickWorld(x, y) ?? (rayFrom(x, y), overlays.pickFace(raycaster.ray));
  const pickWorld = (x: number, y: number): Picked | null => {
    rayFrom(x, y);
    const ray = raycaster.ray;
    let best: Picked | null = null;
    let bestD = Infinity;
    const consider = (id: string, box: THREE.Box3) => {
      if (!ray.intersectBox(box, hit)) return;
      const d = hit.distanceTo(ray.origin);
      // A box inside another wins over it: a small thing on a big one.
      if (d < bestD || (best && d - bestD < 0.5 && box.containsPoint(best.point))) {
        bestD = d;
        best = { id, point: hit.clone() };
      }
    };
    // A see-through stand-in often has the detail it stands for inside it: it is picked only where nothing else is.
    const behind: [string, THREE.Box3][] = [];
    for (const r of records.values()) for (const i of r.slots) faded(r.placements[i]) ? behind.push([r.placements[i].id, r.boxes[i]]) : consider(r.placements[i].id, r.boxes[i]);
    markerSlots.forEach((ids) => ids.forEach((id) => consider(id, markers.get(id)!.box)));
    for (const [id, o] of [...objects, ...replaced]) {
      const hits = raycaster.intersectObject(o, true);
      if (hits[0] && hits[0].distance < bestD) {
        bestD = hits[0].distance;
        best = { id, point: hits[0].point.clone() };
      }
    }
    if (!best) for (const [id, box] of behind) consider(id, box);
    return best;
  };

  // ---- a place on the ground: the faces under the cursor, as a box is far too rough to stand a thing on ----
  const probe = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const groundAt = (x: number, y: number): GroundPoint | null => {
    rayFrom(x, y);
    const ray = raycaster.ray;
    const near: { far: number; id: string; record: MeshRecord; i: number }[] = [];
    for (const r of records.values()) {
      for (const i of r.slots) {
        const id = r.placements[i].id;
        if (nodeLooks.get(id)?.node.look === "ghost" || faded(r.placements[i]) || !ray.intersectBox(r.boxes[i], hit)) continue;
        near.push({ far: r.boxes[i].containsPoint(ray.origin) ? 0 : hit.distanceTo(ray.origin), id, record: r, i });
      }
    }
    near.sort((a, b) => a.far - b.far);
    let best: { far: number; id: string; point: THREE.Vector3; normal: THREE.Vector3 } | null = null;
    const take = (id: string, hits: THREE.Intersection[]) => {
      for (const h of hits) {
        if (!h.face || (best && h.distance >= best.far)) continue;
        const normal = h.face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(h.object.matrixWorld)).normalize();
        // Towards the one who looks: a mirrored copy, or a face seen from behind, points the other way.
        if (normal.dot(ray.direction) > 0) normal.negate();
        best = { far: h.distance, id, point: h.point.clone(), normal };
      }
    };
    for (const n of near) {
      if (best && n.far > (best as { far: number }).far) break;
      for (const part of n.record.parts) {
        probe.geometry = part.geometry;
        probe.matrixWorld.copy(n.record.matrices[n.i]);
        const hits: THREE.Intersection[] = [];
        probe.raycast(raycaster, hits);
        take(n.id, hits);
      }
    }
    for (const [id, o] of [...objects, ...replaced]) if (o.visible && nodeLooks.get(id)?.node.look !== "ghost") take(id, raycaster.intersectObject(o, true));
    const found = best as { id: string; point: THREE.Vector3; normal: THREE.Vector3 } | null;
    if (found) return { position: neatPoint(gamePoint(found.point.toArray())), normal: neatPoint(gamePoint(found.normal.toArray())), id: found.id };
    // Nothing is drawn there: a level floor as high as what the camera orbits, when the cursor points down to it.
    const down = (controls.target.y - ray.origin.y) / ray.direction.y;
    if (!Number.isFinite(down) || down <= 0 || down > 2000) return null;
    return { position: neatPoint(gamePoint(ray.at(down, new THREE.Vector3()).toArray())), normal: { x: 0, y: 0, z: 1 }, id: null };
  };

  let placing: { done: (at: GroundPoint | null) => void; hover?: (at: GroundPoint | null) => void; at: { x: number; y: number } | null; stale: boolean } | null = null;
  let placedAt = -Infinity;
  let placedFrom = { x: 0, y: 0 };
  /** Where it would stand: a ring on the surface and a line the way it faces, over everything. */
  const spot = new THREE.Group();
  {
    // Bright on a dark edge, so it shows on a light pavement as on a dark street.
    const part = (shape: THREE.BufferGeometry, color: THREE.ColorRepresentation, order: number) => {
      const m = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, side: THREE.DoubleSide }));
      m.renderOrder = order;
      spot.add(m);
    };
    const ring = (inner: number, outer: number) => new THREE.RingGeometry(inner, outer, 40).rotateX(-Math.PI / 2);
    const stem = (wide: number, high: number) => new THREE.CylinderGeometry(wide, wide, high, 8).translate(0, high / 2, 0);
    part(ring(0.76, 1.1), 0x05080c, 12);
    part(stem(0.11, 1.65), 0x05080c, 12);
    part(ring(0.84, 1.02), accent, 13);
    part(stem(0.045, 1.58), accent, 13);
    spot.visible = false;
    scene.add(spot);
  }
  const endPlacing = (at: GroundPoint | null) => {
    const p = placing;
    if (!p) return;
    placing = null;
    spot.visible = false;
    canvas.style.cursor = "";
    handles.hide(false);
    if (at) placedAt = performance.now();
    p.done(at);
  };
  /** Once a frame: reading the faces under the cursor at every move of the mouse would do it twice over. */
  const spotSeen = new THREE.Matrix4();
  const showSpot = () => {
    if (!placing?.at) return;
    // The camera turned under a still mouse: another place is there now.
    if (!spotSeen.equals(camera.matrixWorld)) placing.stale = true;
    if (!placing.stale) return;
    spotSeen.copy(camera.matrixWorld);
    placing.stale = false;
    const at = looking ? null : groundAt(placing.at.x, placing.at.y);
    spot.visible = !!at;
    if (at) {
      spot.position.set(...toView(at.position));
      spot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...toView(at.normal)).normalize());
      spot.scale.setScalar(Math.max(0.05, spot.position.distanceTo(camera.position) * 0.02));
    }
    placing.hover?.(at);
  };
  const recentlyPlaced = () => !!placing || performance.now() - placedAt < 500;
  /** A click of the left button: a place when one is waited for, else a pick. */
  const clicked = (e: PointerEvent, p: Picked | null) => {
    if (placing) {
      // A tool that asks for the next place at once: a double click is one place, not two.
      if (performance.now() - placedAt < 500 && Math.hypot(e.clientX - placedFrom.x, e.clientY - placedFrom.y) < 6) return;
      const at = groundAt(e.clientX, e.clientY);
      placedFrom = { x: e.clientX, y: e.clientY };
      if (at) endPlacing(at);
      return;
    }
    if (recentlyPlaced()) return;
    for (const l of pickListeners) l(p, e);
  };

  const pickListeners = new Set<(p: Picked | null, e: PointerEvent) => void>();
  const pointerListeners = new Set<(t: "down" | "move" | "up", e: PointerEvent, id: string | null) => void>();
  let downAt: { x: number; y: number } | null = null;
  /** The right button held: the camera turns where it stands, and the wheel sets the fly speed. */
  let looking: { pointer: number; x: number; y: number } | null = null;
  /** The pointer lock asked for this look (and not refused). */
  let lockAsked = false;
  /** Before the camera's own mouse sees it: a press on a handle is not a drag of the view. */
  const onPress = (e: PointerEvent) => {
    handled = e.button === 0 && handles.over && !volume.drawing ? e.pointerId : null;
    if (handled !== null) controls.enabled = false;
  };
  const onDown = (e: PointerEvent) => {
    glide = null;
    if (e.button === 2) {
      looking = { pointer: e.pointerId, x: e.clientX, y: e.clientY };
      controls.enableZoom = false;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // No such pointer (a scripted event): the moves still come while the cursor is over the canvas.
      }
      // The cursor held where it is while looking, as a game does: without the lock it wandered out of the
      // window onto the desktop (the owner, 2026-12-01). Where the page may not lock it, looking works as before.
      try {
        lockAsked = true;
        const locked = (canvas.requestPointerLock as () => Promise<void> | void)();
        if (locked && typeof (locked as Promise<void>).catch === "function") (locked as Promise<void>).catch(() => (lockAsked = false));
      } catch {
        // No pointer lock here.
        lockAsked = false;
      }
    }
    // Any button gives the view the keyboard (W A S D, and the caller's Ctrl+A, F and Esc).
    canvas.focus({ preventScroll: true });
    if (e.button === 0) downAt = { x: e.clientX, y: e.clientY };
    if (handled === e.pointerId) return;
    if (pointerListeners.size) {
      const p = pick(e.clientX, e.clientY);
      for (const l of pointerListeners) l("down", e, p?.id ?? null);
    }
  };
  const onMove = (e: PointerEvent) => {
    if (looking && e.pointerId === looking.pointer) {
      // Locked, the cursor stays put and only the movement comes.
      if (document.pointerLockElement === canvas) look(e.movementX, e.movementY);
      else look(e.clientX - looking.x, e.clientY - looking.y);
      looking.x = e.clientX;
      looking.y = e.clientY;
    }
    if (placing) Object.assign(placing, { at: { x: e.clientX, y: e.clientY }, stale: true });
    if (!pointerListeners.size || handles.dragging) return;
    const p = pick(e.clientX, e.clientY);
    for (const l of pointerListeners) l("move", e, p?.id ?? null);
  };
  const onUp = (e: PointerEvent) => {
    if (looking && e.pointerId === looking.pointer && e.button === 2) {
      looking = null;
      controls.enableZoom = true;
      lockAsked = false;
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    }
    if (handled === e.pointerId || handles.dragging) {
      handled = null;
      const from = downAt;
      downAt = null;
      if (!handles.dragging) controls.enabled = true;
      // Ctrl adds what stands behind a handle to the selection: that click is the view's, as long as it dragged nothing.
      if (e.button === 0 && e.ctrlKey && from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 3) clicked(e, pick(e.clientX, e.clientY));
      return;
    }
    const p = pick(e.clientX, e.clientY);
    for (const l of pointerListeners) l("up", e, p?.id ?? null);
    // A click of the left button, not a drag of the camera.
    if (e.button === 0 && downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 4) clicked(e, p);
    if (e.button === 0) downAt = null;
  };
  const onLost = () => {
    // Taking the pointer lock may release the capture: the look goes on, and ends with the right button.
    if (looking && lockAsked) return;
    looking = null;
    controls.enableZoom = true;
  };
  canvas.addEventListener("pointerdown", onPress, { capture: true });
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("lostpointercapture", onLost);

  /** Every placement, marker and overlay's item that shows, with its world box: what a selection box can take. */
  const shownBoxes = (): [string, THREE.Box3][] => {
    const out: [string, THREE.Box3][] = [];
    const c = new THREE.Vector3();
    const inRange = (b: THREE.Box3, range?: number, hide?: { near?: number; far?: number }) => {
      if (opts.culling !== "streaming" || ((range === undefined || range === null) && !hide)) return true;
      const d = b.getCenter(c).distanceTo(camera.position);
      return !(range !== undefined && range !== null && d > range) && !(hide?.near !== undefined && d < hide.near) && !(hide?.far !== undefined && d > hide.far);
    };
    for (const r of records.values()) {
      r.placements.forEach((p, i) => {
        if (hidden.has(p.id) || nodeLooks.get(p.id)?.node.look === "hide" || keptOut(p) || (p.overlay && toolSets.get(p.overlay)?.visible === false)) return;
        if (inRange(r.boxes[i], p.range, p.hide)) out.push([p.id, r.boxes[i]]);
      });
    }
    if (opts.markers !== false) for (const [id, m] of markers) if (!hidden.has(id) && nodeLooks.get(id)?.node.look !== "hide" && inRange(m.box, m.marker.range)) out.push([id, m.box]);
    out.push(...overlays.boxes());
    return out;
  };

  // ---- Shift+drag: a box on the screen, as in EDGEbuilder's viewport (it takes Shift's pan from the left button) ----
  const boxListeners = new Set<(rect: { x0: number; y0: number; x1: number; y1: number }, e: PointerEvent) => void>();
  let boxing: { pointer: number; x0: number; y0: number; x: number; y: number; el: HTMLDivElement } | null = null;
  const drawBox = () => {
    if (!boxing) return;
    const st = boxing.el.style;
    st.left = `${Math.min(boxing.x0, boxing.x)}px`;
    st.top = `${Math.min(boxing.y0, boxing.y)}px`;
    st.width = `${Math.abs(boxing.x - boxing.x0)}px`;
    st.height = `${Math.abs(boxing.y - boxing.y0)}px`;
  };
  const onBoxDown = (e: PointerEvent) => {
    if (e.button !== 0 || !e.shiftKey || !boxListeners.size || volume.drawing || handles.over) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    const div = document.createElement("div");
    const hex = accent.getHexString();
    div.style.cssText = `position:fixed;pointer-events:none;z-index:10;border:1px solid #${hex};background:#${hex}22`;
    document.body.appendChild(div);
    boxing = { pointer: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, el: div };
    drawBox();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // No such pointer (a scripted event).
    }
  };
  const onBoxMove = (e: PointerEvent) => {
    if (!boxing || e.pointerId !== boxing.pointer) return;
    boxing.x = e.clientX;
    boxing.y = e.clientY;
    drawBox();
  };
  const onBoxUp = (e: PointerEvent) => {
    if (!boxing || e.pointerId !== boxing.pointer) return;
    e.stopImmediatePropagation();
    const b = boxing;
    boxing = null;
    b.el.remove();
    const rect = { x0: b.x0, y0: b.y0, x1: e.clientX, y1: e.clientY };
    if (Math.hypot(rect.x1 - rect.x0, rect.y1 - rect.y0) < 4) {
      // A Shift+click: a pick, as a click is.
      clicked(e, pick(e.clientX, e.clientY));
      return;
    }
    for (const l of boxListeners) l(rect, e);
  };
  canvas.addEventListener("pointerdown", onBoxDown, { capture: true });
  canvas.addEventListener("pointermove", onBoxMove, { capture: true });
  canvas.addEventListener("pointerup", onBoxUp, { capture: true });

  const volume = createVolume({
    canvas,
    scene,
    camera,
    accent,
    rayFrom,
    pointAt: (x, y) => pickWorld(x, y)?.point ?? null,
    target: () => controls.target.clone(),
  });

  /** Turns the camera where it stands: what it orbits moves round it. */
  const look = (dx: number, dy: number) => {
    const offset = controls.target.clone().sub(camera.position);
    const s = new THREE.Spherical().setFromVector3(offset);
    s.theta -= dx * 0.004;
    s.phi = Math.min(Math.PI - 0.02, Math.max(0.02, s.phi + dy * 0.004));
    controls.target.copy(camera.position).add(new THREE.Vector3().setFromSpherical(s));
  };

  // ---- flying: W A S D move the camera and what it orbits, Q and E go down and up, Shift is faster, Ctrl slower ----
  const keys = new Set<string>();
  const KeyMoves: Record<string, CameraMove> = { w: "forward", s: "back", a: "left", d: "right", e: "up", q: "down" };
  const onKey = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (!(k in KeyMoves) && k !== "shift" && k !== "control") return;
    // Ctrl+A is a Select All for the caller, not a slow strafe.
    if (k === "a" && (e.ctrlKey || e.metaKey) && e.type === "keydown") return;
    if (e.type === "keydown") {
      keys.add(k);
      if (k in KeyMoves) glide = null;
    } else keys.delete(k);
  };
  canvas.tabIndex = canvas.tabIndex >= 0 ? canvas.tabIndex : 0;
  canvas.addEventListener("keydown", onKey);
  canvas.addEventListener("keyup", onKey);
  const onBlur = () => keys.clear();
  canvas.addEventListener("blur", onBlur);
  /** Moves held by on-screen buttons, with their own fast and slow. */
  const held = new Map<CameraMove, { fast?: boolean; slow?: boolean }>();
  let flySpeed = 1;
  const speedListeners = new Set<(speed: number) => void>();
  const setFlySpeed = (v: number) => {
    flySpeed = Math.min(20, Math.max(0.05, v));
    for (const l of speedListeners) l(flySpeed);
  };
  const onWheel = (e: WheelEvent) => {
    if (!looking) return;
    e.preventDefault();
    setFlySpeed(flySpeed * (e.deltaY < 0 ? 1.25 : 0.8));
  };
  canvas.addEventListener("wheel", onWheel, { passive: false });
  const fly = (dt: number) => {
    const moves = new Map<CameraMove, number>();
    const keyRate = (keys.has("shift") ? 4 : 1) * (keys.has("control") ? 0.25 : 1);
    for (const [k, m] of Object.entries(KeyMoves)) if (keys.has(k)) moves.set(m, keyRate);
    for (const [m, how] of held) moves.set(m, Math.max(moves.get(m) ?? 0, (how.fast ? 4 : 1) * (how.slow ? 0.25 : 1)));
    if (!moves.size) return;
    const rate = (m: CameraMove) => moves.get(m) ?? 0;
    const distance = camera.position.distanceTo(controls.target);
    const speed = 15 * flySpeed * dt * Math.max(1, distance / 30);
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
    const screenUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const move = new THREE.Vector3()
      .addScaledVector(forward, rate("forward") - rate("back"))
      .addScaledVector(right, rate("right") - rate("left"))
      .addScaledVector(screenUp, rate("panUp") - rate("panDown"));
    move.y += rate("up") - rate("down");
    if (move.lengthSq() > 0) {
      move.multiplyScalar(speed);
      camera.position.add(move);
      controls.target.add(move);
    }
    // Closer and further, and round, move the camera only.
    const zoom = rate("zoomIn") - rate("zoomOut");
    const orbit = rate("orbitRight") - rate("orbitLeft");
    if (zoom || orbit) {
      const offset = camera.position.clone().sub(controls.target);
      if (zoom) offset.multiplyScalar(Math.exp(-1.2 * flySpeed * zoom * dt));
      if (orbit) offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.9 * orbit * dt);
      if (offset.length() < 0.1) offset.setLength(0.1);
      camera.position.copy(controls.target).add(offset);
    }
  };

  // ---- gliding: flyTo moves there over a moment; any move of the modder's stops it ----
  let glide: { from: Pose; to: Pose; t: number } | null = null;
  const Glide = 0.45;
  const stepGlide = (dt: number) => {
    if (!glide) return;
    glide.t = Math.min(1, glide.t + dt / Glide);
    const k = 1 - Math.pow(1 - glide.t, 3);
    const lerp = (a: number[], b: number[]) => new THREE.Vector3().fromArray(a).lerp(new THREE.Vector3().fromArray(b), k);
    camera.position.copy(lerp(glide.from.position, glide.to.position));
    controls.target.copy(lerp(glide.from.target, glide.to.target));
    if (glide.t >= 1) {
      glide = null;
      culledAt.set(Infinity, 0, 0);
    }
  };

  // ---- the loop ----
  const resize = () => {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  let running = true;
  const clock = new THREE.Clock();
  let sinceCull = 0;
  const tick = () => {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.1);
    fly(dt);
    stepGlide(dt);
    controls.update();
    sinceCull += dt;
    if (sinceCull > 0.25) {
      sinceCull = 0;
      cull();
    }
    stage.update(camera);
    showSpot();
    renderer.render(scene, camera);
    overlays.draw();
    requestAnimationFrame(tick);
  };
  tick();

  /** Where the camera goes to frame these ids, or everything; null when there is nothing. */
  const framing = (ids?: string[], from?: "top" | "start"): Pose | null => {
    const box = new THREE.Box3();
    if (ids?.length) for (const b of boxesOf(ids)) box.union(b);
    else {
      // The meshes and the caller's objects; markers only when there is nothing else, since sound and AI
      // spots can sit far from what is drawn.
      for (const r of records.values()) r.boxes.forEach((b, i) => r.placements[i].overlay || box.union(b));
      for (const o of objects.values()) box.union(new THREE.Box3().setFromObject(o));
      if (box.isEmpty()) for (const m of markers.values()) box.union(m.box);
    }
    return framingBox(box, from);
  };
  const framingBox = (box: THREE.Box3, from?: "top" | "start"): Pose | null => {
    if (box.isEmpty()) return null;
    const c = box.getCenter(new THREE.Vector3());
    const radius = Math.max(box.getBoundingSphere(new THREE.Sphere()).radius, 1);
    const distance = radius / Math.sin((camera.fov * Math.PI) / 360);
    const dir = from === "top" ? new THREE.Vector3(0, 1, 0.001) : from === "start" ? new THREE.Vector3(1, 0.7, 1) : camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 1e-6) dir.set(1, 0.7, 1);
    // Near and far follow the size, so a small thing close up is not clipped and a whole sector is not cut off.
    camera.near = Math.max(0.05, distance / 2000);
    camera.far = Math.max(20000, distance * 50);
    camera.updateProjectionMatrix();
    return { position: c.clone().add(dir.normalize().multiplyScalar(distance)).toArray(), target: c.toArray() };
  };
  const frame = (ids?: string[]) => {
    const pose = framing(ids);
    if (!pose) return;
    glide = null;
    camera.position.fromArray(pose.position);
    controls.target.fromArray(pose.target);
    controls.update();
    culledAt.set(Infinity, 0, 0);
    cull();
  };
  const flyTo = (ids?: string[], from?: "top" | "start") => glideTo(framing(ids, from));
  const glideTo = (to: Pose | null) => {
    if (!to) return;
    glide = { from: { position: camera.position.toArray(), target: controls.target.toArray() }, to, t: 0 };
  };

  const worldCamera = Object.defineProperties(camera, {
    pose: { get: () => ({ position: camera.position.toArray(), target: controls.target.toArray() }) },
    goal: { get: () => glide?.to ?? { position: camera.position.toArray(), target: controls.target.toArray() } },
    setPose: {
      value: (pose: Pose) => {
        camera.position.fromArray(pose.position);
        controls.target.fromArray(pose.target);
        controls.update();
        culledAt.set(Infinity, 0, 0);
      },
    },
  }) as WorldCamera;

  const changeOverlay = (id: string, change: OverlayChange) => {
    const s = toolSets.get(id);
    if (!s) return;
    const shown = change.visible !== undefined && change.visible !== s.visible;
    const coloured = change.colour !== undefined && change.colour !== s.colour;
    if (change.visible !== undefined) s.visible = change.visible;
    if (change.colour !== undefined) s.colour = change.colour;
    overlays.change(id, change);
    const had = s.wants.length;
    if (change.nodes) s.wants = wantsOf(change.nodes, s.colour);
    else if (coloured && had) s.wants = wantsOf(s.wants.map((w) => w.node), s.colour);
    const gone = new Set([...(change.remove ?? []), ...(change.set ?? []).map((x) => x.id)].filter((x) => s.items.has(x)));
    for (const x of change.remove ?? []) s.items.delete(x);
    const come = new Map<string, OverlayMesh>();
    for (const x of change.set ?? []) {
      s.items.delete(x.id);
      if (x.kind !== "mesh") continue;
      s.items.set(x.id, x);
      come.set(x.id, x);
    }
    // The overlay's colour is the tint of the meshes that name none: they are drawn again.
    if (coloured) for (const [x, item] of s.items) if (!item.colour) come.set(x, item), gone.add(x);
    if (gone.size || come.size) placeMeshes(id, gone, come.values());
    if ((had || s.wants.length) && (change.nodes || shown || coloured)) lookAgain();
    else if (shown && s.items.size) {
      showReplaced();
      for (const r of new Set([...s.items.keys()].map((x) => toolAt.get(overlayItemId(id, x))))) if (r) redraw(r);
    }
    handles.changed();
  };

  const view: WorldView = {
    async addMesh(mesh, glb, placements) {
      const key = mesh.toLowerCase();
      let record = records.get(key);
      if (!record) {
        const gltf = await loader.parseAsync(glb, "");
        gltf.scene.updateMatrixWorld(true);
        // Another sector, or an overlay, handed the same mesh over while this one was read: that one stands.
        record = records.get(key);
        if (!record) {
          const parts: MeshRecord["parts"] = [];
          const box = new THREE.Box3();
          gltf.scene.traverse((o) => {
            const m = o as THREE.Mesh;
            if (!m.isMesh) return;
            const geometry = m.geometry.clone().applyMatrix4(m.matrixWorld);
            geometry.computeBoundingBox();
            if (geometry.boundingBox) box.union(geometry.boundingBox);
            const material = Array.isArray(m.material) ? m.material[0] : m.material;
            // WolvenKit names each part submesh_03_LOD_1: the index is what an appearance's chunkMaterials go by.
            const sub = /submesh_(\d+)/i.exec(m.name || m.parent?.name || "");
            parts.push({ geometry, material: material?.name || m.name || key, submesh: sub ? Number(sub[1]) : parts.length });
          });
          if (box.isEmpty()) box.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(1, 1, 1));
          record = { key, name: mesh, parts, box, placements: [], matrices: [], boxes: [], drawn: [], slots: [] };
          records.set(key, record);
        }
      }
      const known = new Set(record.placements.map((p) => p.id));
      for (const p of placements) {
        if (known.has(p.id)) continue;
        place(record, p);
        lookFor(p.id, key, p.class?.toLowerCase());
      }
      const items = waiting.get(key);
      waiting.delete(key);
      for (const w of items?.values() ?? []) placeItem(record, w.overlay, w.item);
      camera.getWorldPosition(camPos);
      settle(record);
      if (items) overlays.meshChanged(key);
    },
    addMarkers(list) {
      for (const marker of list) {
        const matrix = new THREE.Matrix4().fromArray(marker.matrix);
        const box = marker.box
          ? new THREE.Box3(new THREE.Vector3().fromArray(marker.box.min), new THREE.Vector3().fromArray(marker.box.max))
          : new THREE.Box3().setFromCenterAndSize(new THREE.Vector3().setFromMatrixPosition(matrix), new THREE.Vector3(0.4, 0.4, 0.4));
        markers.set(marker.id, { marker, matrix, box });
        lookFor(marker.id, undefined, marker.class.toLowerCase());
      }
      drawMarkers();
    },
    unloadSector(sector) {
      const lower = sector.toLowerCase();
      const ofSector = (id: string) => sectorOf(id).toLowerCase() === lower;
      for (const r of [...records.values()]) if (keepPlaces(r, (p) => !ofSector(p.id))) settle(r);
      for (const id of [...markers.keys()]) if (ofSector(id)) markers.delete(id);
      for (const [id, o] of [...replaced]) if (ofSector(id)) {
        world.remove(o);
        replaced.delete(id);
      }
      if (wants.size) lookAll();
      drawMarkers();
    },
    addObject(id, object) {
      const old = objects.get(id);
      if (old) world.remove(old);
      objects.set(id, object);
      world.add(object);
    },
    removeObject(id) {
      const o = objects.get(id);
      if (o) world.remove(o);
      objects.delete(id);
    },
    setOverlay(id, given) {
      const overlay = handles.dragging ? { ...given, items: given.items.map((x) => handles.held(overlayItemId(id, x.id), x)) } : given;
      const old = toolSets.get(id);
      const items = new Map(overlay.items.filter((x): x is OverlayMesh => x.kind === "mesh").map((x) => [x.id, x]));
      toolSets.set(id, { visible: overlay.visible !== false, colour: overlay.colour, items, wants: wantsOf(overlay.nodes ?? [], overlay.colour) });
      overlays.set(id, overlay);
      placeMeshes(id, old?.items.keys() ?? [], items.values());
      if (old?.wants.length || overlay.nodes?.length) lookAgain();
      handles.changed();
    },
    changeOverlay(id, change) {
      // What a drag has stays where the drag has it: a tool that answers each step is a moment behind.
      const set = handles.dragging ? change.set?.map((x) => handles.held(overlayItemId(id, x.id), x)) : undefined;
      changeOverlay(id, set ? { ...change, set } : change);
    },
    removeOverlay(id) {
      const s = toolSets.get(id);
      if (!s) return;
      placeMeshes(id, s.items.keys(), []);
      toolSets.delete(id);
      overlays.remove(id);
      if (s.wants.length) lookAgain();
      handles.changed();
    },
    meshesWanted: () => [...waiting.values()].map((list) => [...list.values()][0].item.mesh),
    overlayNodesMissing: (id) => (toolSets.get(id)?.wants ?? []).filter((w) => !w.found).map((w) => w.node),
    groundAt,
    pickGround(cb, onHover) {
      endPlacing(null);
      const own = { done: cb, hover: onHover, at: null, stale: false };
      placing = own;
      canvas.style.cursor = "crosshair";
      handles.hide(true);
      return () => {
        if (placing === own) endPlacing(null);
      };
    },
    get placing() {
      return recentlyPlaced();
    },
    handles,
    overlayItem: (id) => overlays.item(id),
    flyToOverlay(id) {
      let box = overlays.boxOfAll(id);
      if (!box) {
        // Only looks for the sectors' things: to those.
        const own = new Set(toolSets.get(id)?.wants);
        const ids = [...records.values()].flatMap((r) => r.placements.map((p) => p.id)).concat([...markers.keys()]);
        const keys = new Set([...wants].filter(([, list]) => list.some((w) => own.has(w))).map(([k]) => k));
        box = boxesOf(ids.filter((x) => keys.has(x.toLowerCase()) || keys.has(x.toLowerCase().replace(/(#\d+)\.\d+$/, "$1")))).reduce((a, b) => a.union(b), new THREE.Box3());
        if (box.isEmpty()) return false;
      }
      glideTo(framingBox(box));
      return true;
    },
    flyToPlace(position, radius = 5) {
      const c = new THREE.Vector3(...toView(position));
      const r = Math.max(0.5, radius) / Math.sqrt(3);
      glideTo(framingBox(new THREE.Box3(c.clone().subScalar(r), c.clone().addScalar(r))));
    },
    gameCamera() {
      const d = camera.getWorldDirection(new THREE.Vector3());
      return { position: gamePoint(camera.position.toArray()), ...anglesOf(gamePoint(d.toArray())), fov: camera.fov };
    },
    setGameCamera(to) {
      glide = null;
      // It orbits what is ahead of it, as far off as what it orbited before. Straight up or down has no side to
      // turn round: a hair off it.
      const far = Math.min(Math.max(camera.position.distanceTo(controls.target), 1), 20);
      const pitch = Math.min(89.9, Math.max(-89.9, to.pitch ?? 0));
      const d = new THREE.Vector3(...toView(lookAlong(to.yaw, pitch)));
      camera.position.set(...toView(to.position));
      // A shot can stand close to what it films: the near edge of a framed sector would cut it away.
      camera.near = Math.min(camera.near, 0.1);
      camera.updateProjectionMatrix();
      worldCamera.setPose({ position: camera.position.toArray(), target: camera.position.clone().addScaledVector(d, far).toArray() });
    },
    async replaceMesh(id, glb, prepare) {
      const gltf = await loader.parseAsync(glb, "");
      if (prepare) await prepare(gltf.scene);
      let matrix: THREE.Matrix4 | undefined;
      for (const r of records.values()) {
        const i = r.placements.findIndex((p) => p.id === id);
        if (i >= 0) matrix = r.matrices[i];
      }
      matrix ??= markers.get(id)?.matrix;
      if (!matrix) throw new Error(`Nothing drawn as ${id}`);
      const holder = new THREE.Group();
      holder.matrixAutoUpdate = false;
      holder.matrix.copy(matrix);
      holder.add(gltf.scene);
      const old = replaced.get(id);
      if (old) world.remove(old);
      replaced.set(id, holder);
      world.add(holder);
      redrawAll();
    },
    restoreMesh(id) {
      const old = replaced.get(id);
      if (!old) return;
      world.remove(old);
      replaced.delete(id);
      redrawAll();
    },
    dressMesh(mesh, list) {
      const key = mesh.toLowerCase();
      if (list?.length) dresses.set(key, list);
      else if (!dresses.delete(key)) return;
      const record = records.get(key);
      if (record) redraw(record);
      drawWornBoxes();
    },
    isDressed(id) {
      for (const key of dresses.keys()) {
        const r = records.get(key);
        const p = r?.placements.find((x) => x.id === id);
        if (p) return dressOf(r!, p) >= 0;
      }
      return false;
    },
    partAt(id, x, y) {
      rayFrom(x, y);
      let best: { far: number; part: number } | null = null;
      for (const r of records.values()) {
        const i = r.placements.findIndex((p) => p.id === id);
        if (i < 0) continue;
        for (const part of r.parts) {
          probe.geometry = part.geometry;
          probe.matrixWorld.copy(r.matrices[i]);
          const hits: THREE.Intersection[] = [];
          probe.raycast(raycaster, hits);
          for (const h of hits) if (!best || h.distance < best.far) best = { far: h.distance, part: part.submesh };
        }
        break;
      }
      return best ? (best as { part: number }).part : null;
    },
    setMaterials(mesh, appearances) {
      const record = records.get(mesh.toLowerCase());
      if (!record) return;
      record.materials = { byName: new Map(appearances.map((a) => [a.name.toLowerCase(), a.chunkMaterials])), first: appearances[0]?.chunkMaterials ?? [] };
      if (opts.colourBy === "material") redraw(record);
    },
    setSectorLook(sector, look) {
      const lower = sector.toLowerCase();
      if (!look) looks.delete(lower);
      else {
        const key = `${look.opacity}`;
        if (!lookMaterials.has(key)) lookMaterials.set(key, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0, transparent: true, opacity: look.opacity, depthWrite: false }));
        looks.set(lower, { key, colour: new THREE.Color(look.colour), opacity: look.opacity });
      }
      redrawAll();
    },
    setHidden(ids, how) {
      for (const id of ids) {
        // Of an overlay's items only its meshes: pins, lines and areas stay as they are.
        if (overlayItemOf(id) && !toolAt.has(id)) continue;
        hidden.delete(id);
        ghosted.delete(id);
        if (how === "hidden") hidden.add(id);
        else if (how === "ghost") ghosted.add(id);
        const o = objects.get(id);
        if (o) o.visible = how === "shown";
      }
      showReplaced();
      redrawAll();
      drawGhosts();
    },
    highlight(ids, now) {
      highlighted = new Set(ids);
      current = now && highlighted.has(now) && highlighted.size > 1 ? now : null;
      overlays.highlight(highlighted, highlightColour);
      redrawAll();
    },
    idsInRect(x0, y0, x1, y1, o) {
      const r = canvas.getBoundingClientRect();
      const toNdc = (x: number, y: number) => [((x - r.left) / r.width) * 2 - 1, -(((y - r.top) / r.height) * 2 - 1)];
      const [ax, ay] = toNdc(Math.min(x0, x1), Math.max(y0, y1));
      const [bx, by] = toNdc(Math.max(x0, x1), Math.min(y0, y1));
      const v = new THREE.Vector3();
      const inFront = (q: THREE.Vector3) => q.z > -1 && q.z < 1;
      const takes = (b: THREE.Box3) => {
        b.getCenter(v).project(camera);
        if (inFront(v) && v.x >= ax && v.x <= bx && v.y >= ay && v.y <= by) return true;
        if (!o?.touching) return false;
        // The box's corners on the screen: with any of them behind the camera, only the middle counts.
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (let i = 0; i < 8; i++) {
          v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(camera);
          if (!inFront(v)) return false;
          minX = Math.min(minX, v.x);
          maxX = Math.max(maxX, v.x);
          minY = Math.min(minY, v.y);
          maxY = Math.max(maxY, v.y);
        }
        return maxX >= ax && minX <= bx && maxY >= ay && minY <= by;
      };
      return shownBoxes().filter(([, b]) => takes(b)).map(([id]) => id);
    },
    idsInBox(box, o) {
      const c = new THREE.Vector3();
      return shownBoxes()
        .filter(([, b]) => (o?.touching ? box.intersectsBox(b) : box.containsPoint(b.getCenter(c))))
        .map(([id]) => id);
    },
    idsShown() {
      return shownBoxes().map(([id]) => id);
    },
    onBoxSelect(cb) {
      boxListeners.add(cb);
      return () => boxListeners.delete(cb);
    },
    volume,
    pick,
    onPick(cb) {
      pickListeners.add(cb);
      return () => pickListeners.delete(cb);
    },
    onPointer(cb) {
      pointerListeners.add(cb);
      return () => pointerListeners.delete(cb);
    },
    toCanvas(p) {
      const v = p.clone().project(camera);
      const rect = canvas.getBoundingClientRect();
      return [rect.left + ((v.x + 1) / 2) * rect.width, rect.top + ((1 - v.y) / 2) * rect.height];
    },
    rayFrom,
    camera: worldCamera,
    frame,
    flyTo,
    hold(move, on, how) {
      if (on) {
        glide = null;
        held.set(move, how ?? {});
      } else held.delete(move);
    },
    get flySpeed() {
      return flySpeed;
    },
    set flySpeed(v: number) {
      setFlySpeed(v);
    },
    onFlySpeed(cb) {
      speedListeners.add(cb);
      return () => speedListeners.delete(cb);
    },
    setOptions(next) {
      const recolour = next.colourBy && next.colourBy !== opts.colourBy;
      opts = { ...opts, ...next };
      if (recolour) {
        for (const m of materials.values()) m.dispose();
        materials.clear();
      }
      if (next.light) stage.set(next.light);
      culledAt.set(Infinity, 0, 0);
      camera.getWorldPosition(camPos);
      redrawAll();
    },
    stats(sector?: string) {
      let placements = 0;
      let shown = 0;
      let draws = 0;
      let meshes = 0;
      const prefix = sector ? `${sector.toLowerCase()}#` : "";
      const mine = (id: string) => !prefix || id.toLowerCase().startsWith(prefix);
      for (const r of records.values()) {
        draws += r.drawn.length;
        const own = r.placements.reduce((n, p) => n + (!p.overlay && mine(p.id) ? 1 : 0), 0);
        if (!own) continue;
        meshes++;
        placements += own;
        shown += r.slots.reduce((n, i) => n + (!r.placements[i].overlay && mine(r.placements[i].id) ? 1 : 0), 0);
      }
      let proxies = 0;
      let proxiesHidden = 0;
      for (const r of records.values())
        for (const p of r.placements)
          if (p.proxy && !p.overlay && mine(p.id)) {
            proxies++;
            if (keptOut(p)) proxiesHidden++;
          }
      let markerCount = 0;
      for (const id of markers.keys()) if (mine(id)) markerCount++;
      return { meshes, placements, shown, markers: markerCount, draws: draws + markerMeshes.length, proxies, proxiesHidden };
    },
    sectors() {
      const seen = new Map<string, string>();
      const add = (id: string) => {
        const cut = id.lastIndexOf("#");
        if (cut > 0 && !seen.has(id.slice(0, cut).toLowerCase())) seen.set(id.slice(0, cut).toLowerCase(), id.slice(0, cut));
      };
      for (const r of records.values()) for (const p of r.placements) if (!p.overlay) add(p.id);
      for (const id of markers.keys()) add(id);
      return [...seen.values()];
    },
    lighting: stage,
    scene,
    renderer,
    dispose() {
      running = false;
      endPlacing(null);
      handles.dispose();
      observer.disconnect();
      controls.dispose();
      canvas.removeEventListener("pointerdown", onPress, { capture: true });
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("lostpointercapture", onLost);
      canvas.removeEventListener("keydown", onKey);
      canvas.removeEventListener("keyup", onKey);
      canvas.removeEventListener("blur", onBlur);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("pointerdown", onBoxDown, { capture: true });
      canvas.removeEventListener("pointermove", onBoxMove, { capture: true });
      canvas.removeEventListener("pointerup", onBoxUp, { capture: true });
      boxing?.el.remove();
      volume.dispose();
      overlays.dispose();
      for (const r of records.values()) {
        for (const d of r.drawn) d.dispose();
        for (const p of r.parts) p.geometry.dispose();
      }
      for (const m of markerMeshes) m.dispose();
      for (const c of wornBoxes.children as THREE.LineSegments[]) {
        c.geometry.dispose();
        (c.material as THREE.Material).dispose();
      }
      unitEdges.dispose();
      for (const m of [...materials.values(), ...lookMaterials.values()]) m.dispose();
      stage.dispose();
      renderer.dispose();
    },
  };
  return view;
}
