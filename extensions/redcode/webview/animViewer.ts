// The animation view (docs/design/animation.md, A1 and A2), bundled with the mesh viewer into
// media/mesh/viewer.js and loaded by the CR2W editor's animations mode. It shows an .anims file's rig
// as bones and joints, or a body on it, and plays the animation picked: the list and the skeleton come
// first, and each animation's keys come from the host when it is picked, since an export can hold
// hundreds of MB. Root motion is a switch: its keys come from a second export.

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { cssColour, el, lightControls, sideSplitter, type LightSettings } from "./viewerKit";
import { createStage } from "../../../packages/world-view/src/stage";
import { editPanel, sourceName, type EditApi, type EditStep } from "./animEdit";
import { timelinePanel, type Block, type ClipSearch, type GrabValue, type TimelinePanel } from "./animTimeline";
import { animViews, type PaneState, type Views } from "./animViews";
import { coveredFrom } from "./bonePick";
import { boneUnder, handOnSkin, holdOnScreen, namedPoints, pointUnder, PosedBody, type DrawnBody } from "./pairBodies";
import { holdWeight, type HoldPoint, type PairHold } from "../../../packages/anim-core/src/pairHold";
import type { PairPlace } from "../../../packages/anim-core/src/pairData";
import { pairPanel, type PairPanel, type PairPerson, type PairSource } from "./animPair";
import { createDeformer, type DeformGraph, type Deformer } from "./deformGraph";
import type { Frames } from "../../../packages/anim-core/src/pose";
import { rigProfile, viewLookAt, type LayerSource } from "../../../packages/anim-core/src/timeline";
import { cameraLookShown, cameraPlan, cameraPoseAt, lookOnPose, shownCameraPlace } from "../../../packages/anim-core/src/camera";
import { applyControlRig, type HeadView } from "../../../packages/anim-core/src/controls";
import { renderedMaterial, type RenderedMaps } from "./renderedMaterial";

/**
 * A clip's camera group (V's first person camera) moved to where the game shows it: the game turns the group about a
 * point 20 cm ahead of it, not its origin (anim-core's CameraPivot, the camera composition probe of 2026-12-14). So
 * Eyes, the eye camera's box and the view follow what the game shows. Clips with no camera group are left as they are.
 */
function asGameShowsCamera(clip: THREE.AnimationClip): THREE.AnimationClip {
  const node = THREE.PropertyBinding.sanitizeNodeName("Torso_fppCamera_Control_GRP");
  const place = clip.tracks.find((t) => t.name === `${node}.position`);
  const turn = clip.tracks.find((t) => t.name === `${node}.quaternion`);
  // A still group (no turn track) keeps the turn it rests at; V's own clips rest it unturned, so nothing moves.
  if (!place || !turn) return clip;
  const at = turn.createInterpolant();
  for (let i = 0; i < place.times.length; i++) {
    const r = Array.from(at.evaluate(place.times[i]) as ArrayLike<number>);
    const p = [place.values[i * 3], place.values[i * 3 + 1], place.values[i * 3 + 2]];
    place.values.set(shownCameraPlace(r, p), i * 3);
  }
  return clip;
}

/**
 * A body's .glb, and its parts: more meshes skinned on the same rigs (V's arms, which the game keeps in a mesh of
 * their own beside the torso and legs).
 */
export interface BodyData {
  data: ArrayBuffer;
  label: string;
  notes: string[];
  parts?: ArrayBuffer[];
}

/**
 * The body's scene with its parts' skinned meshes moved into it and bound to the body's bones by name, so the
 * clip and the deformation graph move them too. A part that cannot be read is left out. A part's own joints that the
 * body lacks (a head's face) come along under the body's bone they hang from, as plain objects: they follow it, and the
 * lists and lines of the rig's bones do not show them.
 */
async function bodyScene(loader: GLTFLoader, body: BodyData): Promise<THREE.Object3D> {
  const scene = (await loader.parseAsync(body.data, "")).scene;
  if (!body.parts?.length) return scene;
  const bones = new Map<string, THREE.Bone>();
  let host: THREE.Object3D = scene;
  scene.traverse((o) => {
    if ((o as THREE.Bone).isBone && !bones.has(o.name)) bones.set(o.name, o as THREE.Bone);
    if ((o as THREE.SkinnedMesh).isSkinnedMesh && host === scene && o.parent) host = o.parent;
  });
  for (const data of body.parts) {
    let part: THREE.Object3D;
    try {
      part = (await loader.parseAsync(data, "")).scene;
    } catch (e) {
      console.log("body part not read", e);
      continue;
    }
    part.updateMatrixWorld(true);
    const meshes: THREE.SkinnedMesh[] = [];
    part.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
    });
    const joints = new Set(meshes.flatMap((m) => m.skeleton.bones));
    for (const b of joints) {
      const under = b.parent && !bones.has(b.name) ? bones.get(b.parent.name) : undefined;
      if (under && b.parent !== under) under.add(b);
    }
    for (const b of joints) if (!bones.has(b.name)) (b as { isBone: boolean }).isBone = false;
    for (const mesh of meshes) {
      const skeleton = new THREE.Skeleton(mesh.skeleton.bones.map((b) => bones.get(b.name) ?? b), mesh.skeleton.boneInverses);
      mesh.removeFromParent();
      host.add(mesh);
      mesh.bind(skeleton, mesh.bindMatrix);
    }
  }
  return scene;
}

export interface AnimClipInfo {
  name: string;
  duration: number;
  frames: number;
  /** The file gives the clip root motion: it carries the whole rig through the scene. */
  rootMotion?: boolean;
}

/**
 * Whether any bone of the clip visibly changes while it plays: some of the game's clips hold one pose, or only carry
 * the whole rig. Under a millimetre, or about 0.1° of a turn, is the compression's drift (a car's Base, 0.4 mm).
 */
function clipMoves(clip: THREE.AnimationClip): boolean {
  return clip.tracks.some((t) => {
    const size = t.getValueSize();
    for (let i = size; i < t.values.length; i++) if (Math.abs(t.values[i] - t.values[i % size]) > 1e-3) return true;
    return false;
  });
}

export interface AnimsSource {
  /** The bytes of a .glb with the rig's nodes, and no animations. */
  skeleton: ArrayBuffer;
  /** The game path of the rig the file names. */
  rig: string;
  animations: AnimClipInfo[];
  /** The bytes of a .glb holding only the animation at this index, with its root motion or in place. */
  clip: (index: number, rootMotion: boolean) => Promise<ArrayBuffer>;
  /**
   * A body on the rig (A2): a .glb whose skin has the bones the clips drive, by name. A base body, or a
   * character's or vehicle's meshes. Without one, the bones show alone.
   */
  body?: BodyData;
  /** The body's deformation graph, cut to what deformGraph.ts runs: its muscle and twist helpers follow the clip. */
  deform?: DeformGraph;
  /** Use in Timeline: a clip of this file onto the made clip's timeline last worked on, in its own tab. */
  useInTimeline?(clip: string): Promise<unknown>;
  /** Tells the host this page has a timeline, so clips from other tabs can come to it. */
  timelineHere?(): void;
  /** The game clip search, ranked by fit to this file's rig; missing when the clip index was never built. */
  clipSearch?(query: string): Promise<ClipSearch>;
  /** Builds the clip index (about two minutes, once per game build); null when cancelled. */
  buildClipIndex?(): Promise<{ files: number; clips: number } | null>;
  /** A game clip in its own tab, on its own rig's body. */
  openGameClip?(set: string, clip: string): Promise<unknown>;
  /** PS3: an item and a slot for an Equip mark, picked in VS Code (null: closed). */
  pickItem?(item?: string): Promise<{ item: string; slot: string } | null>;
  /** PS3: the mesh an item shows (a .glb in base64, its place on the item's entity in the game's axes), or why none. */
  itemMesh?(item: string): Promise<
    | { data: string; mesh: string; position: number[]; orientation: number[]; chunkMaterials?: string[]; maps?: Record<string, RenderedMaps> }
    | { why: string }
  >;
  /** Why there is no body, or not the one asked for. */
  bodyNote?: string;
  /** Plays the root motion at first: the whole rig moves through the scene. */
  rootMotion?: boolean;
  /** The player's Field of View setting in the game (across a 16:9 picture), for Eyes; 80, the game's default, without it. */
  gameFov?: number;
  /** The animation to open at, by name. */
  initial?: string;
  /** Shown in the toolbar, such as when the file has unsaved edits. */
  note?: string;
  /** Says something to the person: a name that is not in the file; with plain true, news that is not a problem. */
  /** The line at the page's bottom; detail: more of it, in the line's tooltip. */
  say?: (message: string, plain?: boolean, detail?: string) => void;
  /** A3: a synced clip's set, from the host. Without it, no set is offered. */
  set?: SetApi;
  /** Plays the set of the animation opened at first (REDcodeApi.openAnimation's set). */
  playSet?: boolean;
  /** The light kept for the window (REDcode issue #31), and where a change goes to be kept. */
  light?: Partial<LightSettings>;
  onLight?: (settings: LightSettings) => void;
  /** The side list's width in pixels, kept for the window; undefined is the default width. */
  sideWidth?: number;
  onSideWidth?: (width: number | undefined) => void;
  /** Making clips (docs/design/animation-tools.md, AT2). Without it, no Make panel. */
  make?: MakeApi;
  /** Editing a made clip (docs/design/animation-editor.md, AE2). Without it, or on a file that is not a made clip's own set, no Edit panel. */
  edit?: EditApi;
  /** Where a view stood before it was built again (a rebuild from the Edit panel): its camera, clip, moment and speed. */
  restore?: AnimsViewState;
  /** The pair mode (docs/design/pair-mode.md, PM1): a second person beside a made clip. */
  pair?: PairSource;
  /** A lip sync set (docs/design/lipsync.md): opens the Lip Sync editor at the shown clip's line. */
  lipSync?: (clip: string | undefined) => void;
  /** Copy and paste across clips (TL10): the copy kept by the host, so a paste in another tab finds it. */
  clipboard?: { put(copy: AnimCopy | CopiedPlace): Promise<unknown>; get(): Promise<AnimCopy | null>; place?(): Promise<CopiedPlace | null> };
  /** A workspot (the phone scene's PS0): its entry tree in place of the plain list, the bodies it plays on, its walk. */
  workspot?: WorkspotSource;
  /**
   * Make for V (the phone scene's PS1): the clip shown (or, in a workspot, its walk; the host asks which) as a new clip
   * for V in the project, each game clip a block on its timeline. Without it, no button.
   */
  makeForV?: (clip: string | undefined) => Promise<unknown>;
  /** A clip that cannot be edited here, the game's: a copy of it to edit, or why there can be none (a body REDcode makes no clips for). */
  copy?: { why?: string; title: string; run(clip: string | undefined): Promise<unknown> };
}

/** A workspot as the animation view shows it (docs/design/animation-timeline.md, the phone scene's plan, PS0). */
export interface WorkspotSource {
  /** The entry tree in the file's order; index is the row's clip in animations, when its sets have it. */
  rows: { kind: string; depth: number; label: string; index?: number; detail?: string }[];
  /** Who it can play on: V's bodies (its clips fitted to V) and the workspot's own rigs. */
  bodies: { id: string; label: string }[];
  body: string;
  /** The walk through it as the game plays it, as indexes into animations. */
  through: number[];
  /** Clips its rows name that its sets for this body lack. */
  missing: string[];
  /** Plays it on another body: the host loads it there and the view is built again. */
  setBody(id: string): void | Promise<void>;
}

/**
 * What Ctrl+C took (docs/design/animation-timeline.md, Copy and paste; decision 11): a block of a made clip's
 * timeline, the chosen bones' pose at the time marker, or their motion over the range. `label` is the status line's.
 */
export type AnimCopy =
  | { kind: "block"; block: Block; made: string; label: string }
  | { kind: "pose"; turns: Record<string, number[]>; label: string }
  /** `source` is the made clip when copied from one; else the host fills in the game clip by its set. */
  | { kind: "motion"; clip: string; from: number; length: number; bones: string[]; label: string; source?: LayerSource };

/**
 * Copy Position (the owner, 2026-12-24): where a bone was, in metres from the floor where its animation's person starts.
 * Kept by the host beside what Ctrl+C took, for any limb, time, animation or tab. `made`: the made clip whose tab it was
 * copied in, since the other person of a pair measures from another place. `out`: the copied place is a spot on someone's
 * skin, which faces this way, and not a bone's joint (a click on a chest; EDGEweb's NP-6, 2026-12-28: a hand put on the
 * chest's joint went in through the back). `of`: the made clip of the person whose skin it is.
 */
export interface CopiedPlace {
  kind: "place";
  at: [number, number, number];
  bone: string;
  made?: string;
  out?: [number, number, number];
  of?: string;
}

/** What the Make panel asks of the host. */
export interface MakeApi {
  /** Why clips cannot be made here (no project open, another rig), or undefined when they can. */
  why?: string;
  /** The file is the game's: a replacement goes into a copy of its set in the project. */
  game: boolean;
  /** This file is the own set of the project's made clip of this name: replacing makes it again. */
  made?: string;
  /** How that made clip was made (its record's source): prompt, model, length, upperBodyOnly, inPlace, made; or source "glb" and file. */
  from?: Record<string, unknown>;
  /** Who a new clip can be for (anim-core's rigs: the NPCs' and V's), and the open set's, when it is one of them. */
  rigs?: { id: string; label: string }[];
  rig?: string;
  run(req: MakeAsk): Promise<{ clip: string; set: string; cost?: number; notes: string[] }>;
}

export interface MakeAsk {
  action: "generate" | "glb";
  prompt?: string;
  length?: number;
  model?: string;
  inPlace?: boolean;
  upperBodyOnly?: boolean;
  asWritten?: boolean;
  name?: string;
  /** The clip to replace, by name: the one the view shows. */
  replace?: string;
  /** A new clip's rig, by anim-core's id (a V clip is made on the NPC rig and given V's control bones). */
  for?: string;
}

/** Uthana's text-to-motion models, as anim-core prices them (Uthana's docs, 2026-11-22). */
const MakeModels = [
  { id: "text-to-motion-3.0", label: "3.0", perSecond: 0.1, min: 4 },
  { id: "text-to-motion-3.0-lite", label: "3.0 Lite", perSecond: 0.1, min: 5 },
  { id: "text-to-motion-3.0-mini", label: "3.0 Mini", perSecond: 0.075, min: 5 },
];

/** A made clip's line: what it was made from, with what, when. */
function madeFromText(from: Record<string, unknown>): string {
  const when = typeof from.made === "string" && !Number.isNaN(Date.parse(from.made)) ? new Date(from.made).toLocaleString() : "";
  if (from.source === "glb") return `Made from ${typeof from.file === "string" ? from.file : "a .glb"}${when ? `, ${when}` : ""}.`;
  // Only words went to a service: a figure standing still, a game clip and a clip from another body did not.
  if (typeof from.prompt !== "string") {
    const at = when ? `, ${when}` : "";
    if (from.source === "standing") return `Started from scratch, from a figure standing still${at}.`;
    if (from.source === "body") return `Made from ${String(from.clip ?? "another animation")}, for this body${at}.`;
    return `Made from the game's animations${at}.`;
  }
  const m = MakeModels.find((x) => x.id === from.model);
  const secs = typeof from.length === "number" ? from.length : undefined;
  const cost = m && secs ? `, about $${(m.perSecond * secs).toFixed(2)}` : "";
  const how = [m ? `Uthana ${m.label}` : "Uthana", secs ? `${secs} s` : "", from.upperBodyOnly ? "upper body only" : "", from.inPlace === false ? "with travel" : ""].filter(Boolean).join(", ");
  const sent = typeof from.sent === "string" && from.sent !== from.prompt ? " The words went with REDcode's grounding rule." : "";
  return `Made with ${how}${cost}${when ? `, ${when}` : ""}, from the words below.${sent}`;
}

/** The stages in order, for the progress bar, with each one's short name for the busy button. */
const MakeSteps: [stage: string, short: string][] = [
  ["start", "Starting"],
  ["stand-in", "Stand-in"],
  ["queued", "Queued"],
  ["running", "Uthana is making it"],
  ["downloading", "Downloading"],
  ["fitting", "Fitting"],
  ["importing", "Writing"],
  ["done", "Opening"],
];
const MakeStages: Record<string, string> = {
  "stand-in": "Getting the stand-in character on Uthana (uploaded once per rig)…",
  queued: "Uthana has the job…",
  running: "Uthana is making the motion…",
  downloading: "Downloading the motion…",
  fitting: "Fitting it onto the game's rig…",
  importing: "Writing the animation into the project…",
  done: "Opening the animation…",
};

/** A member of a synced moment, as the host lists it. */
export interface SetMemberInfo {
  role: string;
  file: string;
  /** The file's name, for the list. */
  name: string;
  clip: string;
  rig: string;
  duration: number;
  /** How many other files have the same role (the player's male and female files). */
  alternatives: number;
  /** Shown at first. */
  active: boolean;
  /** The clip this view has open. */
  self: boolean;
  /** Its animation buffer: "compressed" or "simd". */
  buffer?: string;
}

/** Where a member stands relative to the opened clip's member, or why it could not be placed. */
export interface SetPlace {
  index: number;
  /** Column-major 4x4, as Matrix4.fromArray takes it. */
  matrix: number[] | null;
  /** The track that placed it, in words. */
  from: string;
  spread: number | null;
  ambiguous: boolean;
  problem: string | null;
}

export interface SetApi {
  /** The members of the clip's moment, the clip's own first; empty when it is not synced. why says what is missing. */
  list(clip: string): Promise<{ members: SetMemberInfo[]; why?: string }>;
  place(clip: string, include: number[]): Promise<SetPlace[]>;
  /** A member's skeleton, its clip with root motion, and its body when its rig has one. */
  member(index: number): Promise<{ skeleton: ArrayBuffer; clip: ArrayBuffer; body?: BodyData; bodyNote?: string }>;
}

export interface AnimsViewState {
  clip?: string;
  time: number;
  speed: number;
  camera: number[];
  target: number[];
  /** PS2: the view the modder was in (Orbit when left out), and the Eyes view's field of view. */
  view?: "orbit" | "eyes" | "shot";
  fov?: number;
  /** The other views beside the main one (webview/animViews.ts), none with one view. */
  panes?: PaneState[];
}

export interface AnimsView {
  /** Where the view stands, for a view built again to come back to. */
  state?(): AnimsViewState;
  dispose(): void;
  refreshMaterials(): void;
  /** Goes to an animation by name, and plays it; with playSet, plays its synced set too. */
  showAnimation(name: string, options?: { playSet?: boolean }): void;
  /** A stage of a make the Make panel started, from the host. */
  makeStage?(stage: string, detail?: string): void;
  /** The pair mode: the other person or their place changed in another tab. */
  pairChanged?(): void;
  /** Goes to this clip, moment and camera (from a pair's other person). */
  goTo?(state: AnimsViewState): void;
  /** Use in Timeline from another tab: a game clip onto this page's timeline, at its time marker, on a new track. */
  addGameClip?(set: string, clip: string): void;
}

/** Each member's colour in the view and the list, after the opened one's. */
const MemberColours = [0xffb347, 0x7cfc9a, 0xff6ad5, 0x9ab8ff, 0xffe066, 0x66e0ff, 0xc39bff, 0xff8a65];

const Speeds = [0.1, 0.25, 0.5, 1, 2];

interface PlayingMember {
  index: number;
  group: THREE.Group;
  mixer: THREE.AnimationMixer;
  action: THREE.AnimationAction;
  duration: number;
  /** Its joints but for its helper joints, for Frame. */
  framed: THREE.Bone[];
  lines: THREE.SkeletonHelper;
  meshes: THREE.Object3D[];
  material: THREE.Material;
  root: THREE.Object3D;
  /** Its muscle and twist helpers (a pair's other person). */
  deformer?: Deformer;
}

const seconds = (t: number) => `${t.toFixed(2)} s`;
const fpsOf = (a: AnimClipInfo) => (a.duration > 0 && a.frames > 1 ? Math.round((a.frames - 1) / a.duration) : 0);

/** Builds the view into container: the canvas with its transport, and the list of animations. */
export async function mountAnimations(container: HTMLElement, source: AnimsSource): Promise<AnimsView> {
  container.replaceChildren();
  container.classList.add("meshview");
  const bar = el("div", "toolbar");
  const stage = el("div", "meshstage");
  const side = el("div", "meshside animside");
  // What the view waits on, over the stage with a spinner until its first clip shows (the owner, 2026-12-18: a few
  // seconds of stillness with nothing to say it was loading), and again while a second person comes in.
  const note = el("div", "note stagewait");
  note.setAttribute("role", "status");
  const noteText = el("span", "", "");
  const waits = new Map<string, string>();
  const busy = (text: string | null, what = "clip") => {
    if (text === null) waits.delete(what);
    else waits.set(what, text);
    const now = [...waits.values()][0];
    if (!now) return note.remove();
    noteText.textContent = now;
    note.replaceChildren(el("span", "makespin"), noteText);
    if (!note.isConnected) stage.appendChild(note);
  };
  /** The page draws what it was told before the next heavy step holds it. */
  const drawn = () => new Promise<void>((resolve) => setTimeout(resolve, 30));
  busy("Loading the rig…");
  const body = el("div", "meshbody");
  // The main view, and beside it the other views when the modder asks for them (animViews.ts takes the stage in).
  const viewsBox = el("div", "animviewsbox");
  viewsBox.append(stage);
  body.append(viewsBox, side);
  const drawer = sideSplitter(body, side, { view: "anim", name: "Animations", width: source.sideWidth, onWidth: source.onSideWidth });
  const transport = el("div", "toolbar animtransport");
  container.append(bar, body, transport);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  const scene = new THREE.Scene();
  scene.background = cssColour("--vscode-editor-background", "#0d1017");
  const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 10000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;

  const loader = new GLTFLoader();
  let root: THREE.Object3D;
  try {
    root = (await loader.parseAsync(source.skeleton, "")).scene;
  } catch (e) {
    note.className = "note";
    note.replaceChildren(document.createTextNode(`Could not read the rig: ${e instanceof Error ? e.message : String(e)}`));
    return { dispose: () => renderer.dispose(), refreshMaterials: () => undefined, showAnimation: () => undefined };
  }
  // A body, when there is one, is what the clips move: its bones carry the same names as the rig's.
  let bodyRoot: THREE.Object3D | undefined;
  let bodyError = "";
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x9aa3b5, roughness: 0.75, metalness: 0 });
  /** A base head's eyes, pale and shiny, so a face has eyes and not holes. */
  const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0xd9dee8, roughness: 0.2, metalness: 0 });
  const isEye = (o: THREE.Object3D) => /^he_/i.test(o.name) || /^he_/i.test(o.parent?.name ?? "");
  /** The eyes' other layers (the shadow of the lids, the wet line), which need their own see-through materials. */
  const isEyeShell = (o: THREE.Object3D) => isEye(o) && !/submesh_00/i.test(`${o.name} ${o.parent?.name ?? ""}`);
  const isHead = (o: THREE.Object3D) => /^h[0e]_/i.test(o.name) || /^h[0e]_/i.test(o.parent?.name ?? "");
  /** This body's own head, left out in Eyes: V does not see it from inside. */
  const ownHead: THREE.Object3D[] = [];
  if (source.body) {
    busy("Loading the body…");
    await drawn();
    try {
      bodyRoot = await bodyScene(loader, source.body);
      // Exported without materials: one plain material, and no culling by the bind pose's bounds, which
      // root motion leaves behind.
      bodyRoot.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.material = isEye(mesh) ? eyeMaterial : bodyMaterial;
        mesh.frustumCulled = false;
        if (isHead(mesh)) ownHead.push(mesh);
      });
      const shells: THREE.Object3D[] = [];
      bodyRoot.traverse((o) => (o as THREE.Mesh).isMesh && isEyeShell(o) && shells.push(o));
      shells.forEach((o) => o.removeFromParent());
    } catch (e) {
      bodyError = `Could not read the body: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
  const animated = bodyRoot ?? root;
  // The body's muscle and twist helpers, run by its deformation graph after the clip (deformGraph.ts); Muscles turns it off.
  let deformer: Deformer | undefined;
  let deformOn = true;
  if (bodyRoot && source.deform) {
    const rigBones = new Set<string>();
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) rigBones.add(o.name);
    });
    try {
      deformer = createDeformer(bodyRoot, source.deform, rigBones);
      if (deformer.missing.length) console.log("deformation graph: not found", deformer.missing.slice(0, 20).join(", "), deformer.missing.length);
    } catch (e) {
      console.log("deformation graph failed", e instanceof Error ? e.stack ?? e.message : String(e));
      deformer = undefined;
    }
  }
  /** A3: the other members of a synced set while it plays, each on its own rig, placed, on the main clip's clock. */
  let playingSet: PlayingMember[] = [];
  /** The pair mode (PM1): the other person of the pair, on the same clock. */
  let pairMember: PlayingMember | undefined;
  let pair: PairPanel | undefined;
  /** Marking a place for a hold (the next click on a body): ends it. */
  let giveUp: (() => void) | undefined;
  /** Works the pair's holds into the poses on screen (set with the Pair tab below). */
  let applyHolds: () => number[] | null = () => null;
  const members = () => (pairMember ? [...playingSet, pairMember] : playingSet);
  /** Puts every member at the main clip's moment (or its own end, when it is shorter). */
  const syncSet = () => {
    const t = action?.time ?? 0;
    for (const m of members()) {
      m.action.time = Math.min(t, m.duration);
      m.mixer.update(0);
    }
  };
  stage.appendChild(renderer.domElement);
  busy(source.edit ? "Getting the editor ready…" : "Getting the animation ready…");
  await drawn();
  // An environment for reflections, tone mapping and the modder's light (REDcode issue #31).
  const lighting = createStage(renderer, scene, source.light);
  scene.add(animated);
  animated.updateMatrixWorld(true);

  // Bones as lines from each bone to its parent, joints as dots, both over anything else.
  const bones: THREE.Bone[] = [];
  animated.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.push(o as THREE.Bone);
  });
  /** The rig's own bones, which the clip moves; on a body, its helper joints are not among them. */
  const rigBoneNames = new Set<string>();
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone && o.name) rigBoneNames.add(o.name);
  });
  const clipBone = (n: string) => !bodyRoot || rigBoneNames.has(n);
  const lines = new THREE.SkeletonHelper(animated);
  const accent = cssColour("--vscode-textLink-foreground", "#19f3ff");
  (lines.material as THREE.LineBasicMaterial).vertexColors = false;
  (lines.material as THREE.LineBasicMaterial).color = accent;
  scene.add(lines);
  const dotGeometry = new THREE.BufferGeometry();
  const dotPositions = new Float32Array(bones.length * 3);
  dotGeometry.setAttribute("position", new THREE.BufferAttribute(dotPositions, 3));
  const dotMaterial = new THREE.PointsMaterial({ color: 0xffffff, size: 4, sizeAttenuation: false, depthTest: false, transparent: true });
  const dots = new THREE.Points(dotGeometry, dotMaterial);
  dots.frustumCulled = false;
  scene.add(dots);
  // The bones chosen in the Bones tab (TL10, choosing bones): bold yellow dots over everything.
  let chosenBones: THREE.Bone[] = [];
  const chosenPositions = new Float32Array(Math.max(1, bones.length) * 3);
  const chosenGeometry = new THREE.BufferGeometry();
  chosenGeometry.setAttribute("position", new THREE.BufferAttribute(chosenPositions, 3));
  chosenGeometry.setDrawRange(0, 0);
  const chosenDots = new THREE.Points(chosenGeometry, new THREE.PointsMaterial({ color: 0xfcee0a, size: 9, sizeAttenuation: false, depthTest: false, transparent: true }));
  chosenDots.frustumCulled = false;
  chosenDots.renderOrder = 3;
  scene.add(chosenDots);
  const at = new THREE.Vector3();
  const moveDots = () => {
    bones.forEach((b, i) => {
      b.getWorldPosition(at);
      at.toArray(dotPositions, i * 3);
    });
    dotGeometry.attributes.position.needsUpdate = true;
    chosenBones.forEach((b, i) => {
      b.getWorldPosition(at);
      at.toArray(chosenPositions, i * 3);
    });
    chosenGeometry.setDrawRange(0, chosenBones.length);
    chosenGeometry.attributes.position.needsUpdate = true;
  };
  moveDots();

  const grid = new THREE.GridHelper(1, 10, 0x2a3346, 0x1a2030);
  scene.add(grid);

  // Joints the fit leaves out: reference_joint can sit metres from the body (3.9 to 14.6 m in the
  // Trauma Team soldiers' landing; a synced set's shared point, unverified), and Root and Trajectory
  // stay on the ground while the body starts up in the AV (3.1 m at the landing's start).
  const HelperJoints = new Set(["reference_joint", "trajectory", "root"]);
  const framed = bones.filter((b) => !HelperJoints.has(b.name.toLowerCase()));
  const headJoint = bones.find((b) => b.name === "Head");
  const poseBox = () => {
    animated.updateMatrixWorld(true);
    const box = new THREE.Box3();
    for (const b of framed.length ? framed : bones) box.expandByPoint(b.getWorldPosition(at));
    // The Head joint is at the neck's top: the head itself goes on from there, whichever way it points.
    if (headJoint) box.union(new THREE.Box3().setFromCenterAndSize(headJoint.getWorldPosition(at), new THREE.Vector3(0.5, 0.5, 0.5)));
    // A playing set is framed whole: every member's joints, but for their helper joints.
    for (const m of members()) {
      m.group.updateMatrixWorld(true);
      for (const b of m.framed) box.expandByPoint(b.getWorldPosition(at));
    }
    return box;
  };
  /**
   * Fits the view: in place, to the whole animation, so a drop or a climb stays in view; with root
   * motion, to the pose now, since the view follows the rig.
   */
  const frame = (gridOnly = false) => {
    let box = poseBox();
    const a = info();
    // In place, or with a set playing (which stays where it is), the whole animation is framed.
    if (action && a && (!rootMotion || members().length > 0) && a.duration > 0) {
      const keep = action.time;
      for (let k = 0; k <= 8; k++) {
        action.time = (a.duration * k) / 8;
        mixer.update(0);
        syncSet();
        box = box.union(poseBox());
      }
      action.time = keep;
      mixer.update(0);
      syncSet();
      moveDots();
    }
    if (box.isEmpty()) return;
    fittedTo = { centre: box.getCenter(new THREE.Vector3()), radius: Math.max(box.getBoundingSphere(new THREE.Sphere()).radius, 0.25) };
    if (gridOnly) {
      const size = box.getSize(new THREE.Vector3());
      span = Math.ceil(Math.max(size.x, size.z, 1) * 2);
      sizeGrid();
      grid.position.y = box.min.y;
      return;
    }
    const centre = box.getCenter(new THREE.Vector3());
    const radius = Math.max(box.getBoundingSphere(new THREE.Sphere()).radius, 0.25);
    const distance = radius / Math.sin((camera.fov * Math.PI) / 360);
    camera.near = Math.max(0.001, distance / 1000);
    camera.far = distance * 100;
    camera.position.copy(centre).add(new THREE.Vector3(1, 0.6, 1).normalize().multiplyScalar(distance));
    camera.updateProjectionMatrix();
    controls.target.copy(centre);
    controls.update();
    const size = box.getSize(new THREE.Vector3());
    span = Math.ceil(Math.max(size.x, size.z, 1) * 2);
    sizeGrid();
    grid.position.y = box.min.y;
    followed = undefined;
    views?.fit();
  };
  /** What the view was last fitted to, for the other views. */
  let fittedTo: { centre: THREE.Vector3; radius: number } | undefined;
  let views: Views | undefined;
  let span = 1;
  // With root motion the grid stays where it is and spans more, so the rig's travel shows against it.
  const sizeGrid = () => grid.scale.setScalar(rootMotion && members().length === 0 ? Math.max(span, 50) : span);

  // With root motion on, the camera keeps to the body: it moves by as much as Hips moved. Root would not
  // do: it stays on the ground while a body drops from the AV (3.1 m below the hips at the start), so the
  // drop would leave the view. A rig with no Hips (a vehicle's) follows its Root.
  const rootBone = bones.find((b) => b.name === "Hips") ?? bones.find((b) => b.name === "Root");
  let followed: THREE.Vector3 | undefined;
  const follow = () => {
    // A set stays where it is: the view frames all of it instead of following one member.
    if (!rootBone || !rootMotion || members().length > 0) {
      followed = undefined;
      return;
    }
    const now = rootBone.getWorldPosition(new THREE.Vector3());
    if (followed) {
      const by = now.clone().sub(followed);
      camera.position.add(by);
      controls.target.add(by);
      views?.moveBy(by);
    }
    followed = now;
  };

  // ---- the transport ---------------------------------------------------------------------------
  const mixer = new THREE.AnimationMixer(animated);
  let rootMotion = !!source.rootMotion;
  let action: THREE.AnimationAction | null = null;
  let current = -1;
  let playing = false;
  /** It reached its end with Loop off: Play starts it again. */
  let ended = false;
  let loop = true;
  let speed = 1;
  /** Parsed clips, the newest last; a few are kept so going back and forth does not ask again. */
  const clips = new Map<number, THREE.AnimationClip>();
  let asking = 0;
  /** The status line says the picked clip stands still; the next pick clears it. */
  let stillSaid = false;
  /** A workspot's Play Through: where in its walk it is, or -1 when a clip plays on its own. */
  let throughAt = -1;

  /** Which way it plays: 1 forward, -1 backward. */
  let direction = 1;
  // The transport's buttons as the usual media icons (the owner's AE5 run, 2026-11-25).
  const transportButton = (shape: string, title: string) => {
    const b = el("button", "icon animtbtn");
    setIcon(b, shape, title);
    return b;
  };
  const setIcon = (b: HTMLButtonElement, shape: string, title: string) => {
    b.title = title;
    b.setAttribute("aria-label", title.split(" (")[0]);
    b.innerHTML = `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="${shape}"/></svg>`;
  };
  const Shapes = {
    play: "M3.5 2.5v11L12.5 8z",
    playBack: "M12.5 2.5v11L3.5 8z",
    pause: "M4 3h3v10H4zM9 3h3v10H9z",
  };
  const toStart = transportButton("M2 3h1.6v10H2zM9.4 3v10L3.8 8zM15 3v10L9.4 8z", "Jump to the beginning (Home)");
  const back = transportButton("M3 3h1.6v10H3zM13 3v10L5.4 8z", "Step back one frame (Left arrow)");
  const playBack = transportButton(Shapes.playBack, "Play backward");
  const stop = transportButton("M3.5 3.5h9v9h-9z", "Stop, back to the beginning");
  const play = transportButton(Shapes.play, "Play forward (Space)");
  const forward = transportButton("M3 3v10L10.6 8zM11.4 3H13v10h-1.6z", "Step forward one frame (Right arrow)");
  const toEnd = transportButton("M1 3v10L6.6 8zM6.6 3v10L12.2 8zM12.4 3H14v10h-1.6z", "Jump to the end (End)");
  const scrub = el("input", "animscrub");
  scrub.type = "range";
  scrub.min = "0";
  scrub.max = "1";
  scrub.step = "any";
  scrub.value = "0";
  scrub.title = "Drag to any moment";
  const time = el("span", "dim mono animtime", "");
  const loopButton = el("button", "on", "Loop");
  loopButton.title = "Play it again from the start when it ends";
  const speedPick = el("select");
  speedPick.title = "Playback speed";
  for (const s of Speeds) {
    const o = el("option", "", `${s}×`);
    o.value = String(s);
    if (s === 1) o.selected = true;
    speedPick.appendChild(o);
  }
  const buttons = el("span", "animtbuttons");
  buttons.append(toStart, back, playBack, stop, play, forward, toEnd);
  // The range a motion copy takes (TL10): I and O at the time marker, or Shift+drag on the timeline's ruler.
  const rangeChip = el("button", "animrange", "");
  rangeChip.hidden = true;
  rangeChip.title = "The range: Ctrl+C with bones chosen copies their motion over it, not their pose. I and O set its start and end at the time marker; Shift+drag on the timeline's ruler draws it. Click to clear it";
  transport.append(buttons, scrub, time, rangeChip, loopButton, speedPick);
  let range: { from: number; to: number } | null = null;
  const setRange = (r: { from: number; to: number } | null) => {
    range = r && r.to > r.from ? r : null;
    rangeChip.hidden = !range;
    if (range) rangeChip.textContent = `${range.from.toFixed(2)} to ${range.to.toFixed(2)} s ×`;
    timeline?.tick();
  };
  const markRange = (end: "in" | "out") => {
    const t = Math.round((action?.time ?? 0) * 1000) / 1000;
    const length = info()?.duration ?? t;
    if (end === "in") setRange({ from: t, to: range && range.to > t ? range.to : length });
    else setRange({ from: range && range.from < t ? range.from : 0, to: t });
    if (range) source.say?.(`Range ${range.from.toFixed(2)} to ${range.to.toFixed(2)} s: Ctrl+C with bones chosen copies their motion over it`, true);
  };
  rangeChip.addEventListener("click", () => setRange(null));

  const fit = el("button", "", "Frame");
  fit.title = "Fit the view to the rig";
  fit.addEventListener("click", () => frame());
  const rigName = el("span", "dim mono animrig", source.rig ? `Rig ${source.rig.split("\\").pop()}` : "");
  rigName.title = source.rig;
  const toggle = (label: string, title: string, on: boolean, set: (on: boolean) => void) => {
    const b = el("button", on ? "on" : "", label);
    b.title = title;
    b.addEventListener("click", () => {
      const now = !b.classList.contains("on");
      b.classList.toggle("on", now);
      set(now);
    });
    return b;
  };
  // With a body the bones are off at first; without one they are all there is to see. A set's members
  // follow the same two switches.
  let bonesShown = !bodyRoot;
  let bodyShown = true;
  // Only (TL10): the chosen bones alone, bold, over a see-through body; the other joints and lines hidden.
  let onlyChosen = false;
  const keptLook = new Map<THREE.Material, { transparent: boolean; opacity: number; depthWrite: boolean }>();
  const applyOnly = () => {
    const on = onlyChosen && chosenBones.length > 0;
    lines.visible = !on && bonesShown;
    dots.visible = !on && bonesShown;
    bodyRoot?.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (on) {
          if (!keptLook.has(m)) keptLook.set(m, { transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite });
          m.transparent = true;
          m.opacity = 0.18;
          m.depthWrite = false;
        } else {
          const k = keptLook.get(m);
          if (!k) continue;
          Object.assign(m, k);
          keptLook.delete(m);
        }
        m.needsUpdate = true;
      }
    });
  };
  const showBones = (on: boolean) => {
    bonesShown = on;
    lines.visible = on;
    dots.visible = on;
    for (const m of members()) m.lines.visible = on || m.meshes.length === 0;
    if (onlyChosen) applyOnly();
  };
  const bonesButton = toggle("Bones", "Show the bones and joints", !bodyRoot, showBones);
  bar.append(fit);
  if (bodyRoot) {
    const meshes: THREE.Object3D[] = [];
    bodyRoot.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes.push(o);
    });
    bar.append(
      toggle("Body", "Show the body", true, (on) => {
        bodyShown = on;
        meshes.forEach((m) => (m.visible = on && !(view === "eyes" && ownHead.includes(m))));
        for (const p of members()) p.meshes.forEach((m) => (m.visible = on));
      }),
      bonesButton,
    );
    if (deformer) {
      bar.append(
        toggle("Muscles", `The body's muscle and twist helpers moved by its deformation graph (${deformer.nodes} nodes), as the game moves them. Off: the plain skinning, where a hard-turned shoulder folds`, true, (on) => {
          deformOn = on;
          if (!on) deformer!.reset();
          if (!on) pairMember?.deformer?.reset();
        }),
      );
    }
  }
  /** Root motion on or off: the keys come again from the other export, and the same animation goes on at the same moment. */
  const applyRootMotion = async (on: boolean) => {
    rootMotion = on;
    rootMotionButton.classList.toggle("on", on);
    // A set is placed by its members' root motion: without it, it stops.
    if (!on && playingSet.length > 0) stopSet();
    const at = action?.time ?? 0;
    action?.stop();
    action = null;
    for (const c of clips.values()) mixer.uncacheClip(c);
    clips.clear();
    sizeGrid();
    // The rig jumps to where the other keys put it: the view goes with it.
    if (current >= 0) {
      await pick(current, at, true);
      frame();
    }
  };
  const rootMotionButton = toggle("Root motion", "Move the whole rig as the animation moves it through the scene; off, it plays in place", rootMotion, (on) => void applyRootMotion(on));
  bar.append(rootMotionButton, ...lightControls(lighting, source.onLight), rigName);

  // ---- PS2: the views. Orbit (the camera round the rig, as before) and Eyes: V's first person camera, from
  // Torso_fppCamera_Aim_JNT towards Torso_fppCamera_Target_JNT, the head hidden as the game hides it in first person,
  // the body drawn below it, so a look down shows the chest, legs and feet (the owner, 2026-12-05). Eyes is offered only
  // on a rig with those joints (V's skeletons). ----
  const objectNamed = (name: string) => {
    let found: THREE.Object3D | undefined;
    animated.traverse((o) => {
      if (!found && o.name === name) found = o;
    });
    return found;
  };
  const eyeAim = objectNamed("Torso_fppCamera_Aim_JNT");
  const eyeTarget = objectNamed("Torso_fppCamera_Target_JNT");
  const headBone = objectNamed("Head");
  let view: "orbit" | "eyes" | "shot" = "orbit";
  /**
   * The field of view in Eyes, as the game's own setting counts it: degrees across a 16:9 picture (the owner,
   * 2026-12-07: Eyes and the frustum were wider than the game; read in the game the same day, its 80 is 51.0 degrees
   * top to bottom at 16:9). Eyes shows the game's 16:9 frame inside the view, dimming what lies outside it.
   */
  let eyeFov = source.gameFov ?? 80;
  const GameAspect = 16 / 9;
  /** The game's picture top to bottom, in degrees, for eyeFov across 16:9. */
  const eyeFovV = () => (2 * Math.atan(Math.tan((eyeFov * Math.PI) / 360) / GameAspect) * 180) / Math.PI;
  /** The game's 16:9 frame in Eyes: the view outside it dimmed. */
  const eyeFrame = el("div", "animeyeframe");
  eyeFrame.hidden = true;
  stage.append(eyeFrame);
  /** The orbit camera while in Eyes, put back on the way out. */
  let orbitKept: { position: THREE.Vector3; target: THREE.Vector3; fov: number; near: number } | undefined;
  /** The head's own scale, kept while it is shrunk away in Eyes. */
  const headKeep = new THREE.Vector3(1, 1, 1);
  const eyeFrom = new THREE.Vector3();
  const eyeTo = new THREE.Vector3();
  /** Each frame in Eyes: the camera on the aim joint looking at the target joint, then the head shrunk out of the way. */
  // PS4: the camera on the head and the View lane's look, as anim-core works them out on Apply (controls.ts): the
  // group Torso_fppCamera_Control_GRP on the head at the learnt offset, a look turned about the eye. lookLive is a
  // drag in Eyes not keyed yet.
  const camGroup = objectNamed("Torso_fppCamera_Control_GRP");
  const lookLive = { yaw: 0, pitch: 0, right: 0, up: 0, forward: 0 };
  const liveMoved = () => !!(lookLive.yaw || lookLive.pitch || lookLive.right || lookLive.up || lookLive.forward);
  const clearLive = () => Object.assign(lookLive, { yaw: 0, pitch: 0, right: 0, up: 0, forward: 0 });
  const pq = new THREE.Quaternion();
  const pv = new THREE.Vector3();
  const gq = new THREE.Quaternion();
  const hq = new THREE.Quaternion();
  const tq = new THREE.Quaternion();
  const tmpQ = new THREE.Quaternion();
  const hp = new THREE.Vector3();
  const axisV = new THREE.Vector3();
  const vf = new THREE.Vector3();
  const vu = new THREE.Vector3();
  const D2R = Math.PI / 180;
  /** The look's turn in the group's frame: yaw about its up, pitch about its right, roll about its forward. */
  const lookQ = (hv: HeadView, l: { yaw: number; pitch: number; roll: number }, out: THREE.Quaternion) => {
    out.setFromAxisAngle(axisV.fromArray(hv.up), l.yaw * D2R);
    out.multiply(tmpQ.setFromAxisAngle(axisV.fromArray(hv.right), l.pitch * D2R));
    return out.multiply(tmpQ.setFromAxisAngle(axisV.fromArray(hv.forward), l.roll * D2R));
  };
  const appliedView = () => editInfo?.steps.find((s): s is Extract<EditStep, { step: "view" }> => s.step === "view");
  /**
   * V's eye this frame, as Eyes shows it and Apply writes it: eyeFrom, eyeTo (a metre along the look) and, when a key
   * rolls it, vu as its up (the answer: whether it is rolled). The skeleton's matrices must be current.
   */
  const eyePose = (): boolean => {
    if (!eyeAim || !eyeTarget) return false;
    eyeAim.getWorldPosition(eyeFrom);
    eyeTarget.getWorldPosition(eyeTo);
    const hv = editInfo?.headView;
    // The Camera track: the clip playing has it in its joints, the applied clip and the timeline's preview alike (the
    // preview works V's control bones and the track out as Apply does), so Eyes reads the joints. A drag not keyed yet
    // goes on top of the group as it plays.
    const camSteps = timeline?.cameraSteps() ?? null;
    if (hv && camGroup?.parent && camSteps && cameraPlan(camSteps)) {
      if (liveMoved()) {
        camGroup.parent.getWorldQuaternion(pq);
        camGroup.parent.getWorldPosition(pv);
        const now = { r: camGroup.quaternion.toArray() as number[], p: camGroup.position.toArray() as number[] };
        const pose = lookOnPose(hv, now, { yaw: lookLive.yaw, pitch: lookLive.pitch, roll: 0, right: lookLive.right, up: lookLive.up, forward: lookLive.forward });
        gq.copy(pq).multiply(tmpQ.fromArray(pose.r));
        const gp = vf.fromArray(pose.p).applyQuaternion(pq).add(pv);
        eyeFrom.copy(axisV.fromArray(hv.aim).applyQuaternion(gq).add(gp));
        eyeTo.copy(eyeFrom).add(axisV.fromArray(hv.forward).applyQuaternion(gq));
        vu.fromArray(hv.up).applyQuaternion(gq);
        // The view's own up: right at any pitch, and a roll when a key has one.
        return true;
      }
      return false;
    }
    const vs = timeline?.viewStep();
    const t = action?.time ?? 0;
    let rolled = false;
    if (hv && camGroup && headBone && (vs || appliedView() || lookLive.yaw || lookLive.pitch)) {
      // The group's world turn before the look: on the head (follow), else the group as the clip plays it with the
      // applied look taken back out, so a look already in the clip is not turned twice.
      if (vs?.follow) {
        headBone.getWorldQuaternion(hq);
        headBone.getWorldPosition(hp);
        gq.copy(hq).multiply(tmpQ.fromArray(hv.rule.r!));
        eyeFrom.copy(axisV.fromArray(hv.rule.p!).applyQuaternion(hq).add(hp)).add(vf.fromArray(hv.aim).applyQuaternion(gq));
      } else {
        camGroup.getWorldQuaternion(gq);
        const was = appliedView();
        if (was?.keys?.length) gq.multiply(lookQ(hv, viewLookAt(was.keys, t), tq).invert());
      }
      const now = viewLookAt(vs?.keys, t);
      const look = { yaw: now.yaw + lookLive.yaw, pitch: now.pitch + lookLive.pitch, roll: now.roll };
      gq.multiply(lookQ(hv, look, tq));
      vf.fromArray(hv.forward).applyQuaternion(gq);
      eyeTo.copy(eyeFrom).add(vf);
      if (look.roll) {
        rolled = true;
        vu.fromArray(hv.up).applyQuaternion(gq);
      }
    } else if (lookLive.yaw || lookLive.pitch || timeline?.viewStep()?.keys?.length) {
      // Without the learnt rule: the view's direction turned directly (yaw about the world's up, pitch about its right).
      const now = viewLookAt(timeline?.viewStep()?.keys, t);
      vf.subVectors(eyeTo, eyeFrom).normalize();
      vf.applyAxisAngle(axisV.set(0, 1, 0), (now.yaw + lookLive.yaw) * D2R);
      const right = vu.crossVectors(vf, axisV.set(0, 1, 0)).normalize();
      vf.applyAxisAngle(right, (now.pitch + lookLive.pitch) * D2R);
      eyeTo.copy(eyeFrom).add(vf);
    }
    return rolled;
  };
  const placeEyes = () => {
    if (!eyeAim || !eyeTarget) return;
    if (headBone) headBone.scale.copy(headKeep);
    eyesInto(camera, eyeFrame);
    if (headBone) {
      headKeep.copy(headBone.scale);
      headBone.scale.setScalar(1e-4);
    }
  };
  /** V's eye into a camera, its game picture marked by the frame. The head must have its own size. */
  const eyesInto = (camera: THREE.PerspectiveCamera, eyeFrame: HTMLElement) => {
    animated.updateMatrixWorld(true);
    const rolled = eyePose();
    // The game's 16:9 picture fitted inside the view: its full height on a wider view, its full width on a narrower one.
    const w = stage.clientWidth || 1;
    const h = stage.clientHeight || 1;
    const wide = w / h >= GameAspect;
    const v = eyeFovV();
    const fov = wide ? v : (2 * Math.atan((Math.tan((v * Math.PI) / 360) * GameAspect) / (w / h)) * 180) / Math.PI;
    if (Math.abs(camera.fov - fov) > 1e-6 || camera.near !== 0.02) {
      camera.fov = fov;
      camera.near = 0.02;
      camera.updateProjectionMatrix();
    }
    const fw = wide ? h * GameAspect : w;
    const fh = wide ? h : w / GameAspect;
    const box = `${Math.round((w - fw) / 2)}px,${Math.round((h - fh) / 2)}px,${Math.round(fw)}px,${Math.round(fh)}px`;
    if (eyeFrame.dataset.box !== box) {
      eyeFrame.dataset.box = box;
      Object.assign(eyeFrame.style, { left: `${(w - fw) / 2}px`, top: `${(h - fh) / 2}px`, width: `${fw}px`, height: `${fh}px` });
    }
    camera.position.copy(eyeFrom);
    if (rolled) camera.up.copy(vu);
    else camera.up.set(0, 1, 0);
    camera.lookAt(eyeTo);
  };
  // In Orbit and Shot: V's eye camera drawn where it is and where it looks, as the clip plays (the owner, 2026-12-06):
  // its frustum at Eyes' field of view, and a line two metres along the look. The frustum is the game's 16:9 picture
  // and reaches 60 cm, past a held phone (36 to 43 cm from the eye in the owner's phone_ws_v; at 30 cm it stuck out).
  const eyeCam = new THREE.PerspectiveCamera(eyeFovV(), GameAspect, 0.03, 0.6);
  const eyeHelper = new THREE.CameraHelper(eyeCam);
  const eyeRayGeometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]);
  const eyeRay = new THREE.Line(eyeRayGeometry, new THREE.LineBasicMaterial({ color: 0xfcee0a, depthTest: false, transparent: true, opacity: 0.85 }));
  eyeHelper.visible = eyeRay.visible = false;
  eyeRay.renderOrder = 10;
  scene.add(eyeHelper, eyeRay);
  /** V's own head is away: the Action Camera is in V's eyes, or just out of them. */
  let shotInHead = false;
  const placeEyeMarker = (show = !!eyeAim && !!eyeTarget && view !== "eyes" && !shotInHead) => {
    eyeHelper.visible = eyeRay.visible = show;
    if (!show) return;
    animated.updateMatrixWorld(true);
    const rolled = eyePose();
    const v = eyeFovV();
    if (Math.abs(eyeCam.fov - v) > 1e-6) {
      eyeCam.fov = v;
      eyeCam.updateProjectionMatrix();
    }
    eyeCam.position.copy(eyeFrom);
    if (rolled) eyeCam.up.copy(vu);
    else eyeCam.up.set(0, 1, 0);
    eyeCam.lookAt(eyeTo);
    eyeCam.updateMatrixWorld(true);
    eyeHelper.update();
    const p = eyeRayGeometry.attributes.position as THREE.BufferAttribute;
    vf.subVectors(eyeTo, eyeFrom).normalize().multiplyScalar(2).add(eyeFrom);
    p.setXYZ(0, eyeFrom.x, eyeFrom.y, eyeFrom.z);
    p.setXYZ(1, vf.x, vf.y, vf.z);
    p.needsUpdate = true;
    eyeRayGeometry.computeBoundingSphere();
  };
  /**
   * Each frame in the Action Camera view: the camera between the lane's keys at the time marker (eased in and out between
   * two), held at the first before it and the last after it. On a clip on V's skeleton it is V's own view until the
   * glide in before the first key, and V's own view again after the glide out past the last, as the game will show it.
   * With no keys it stays where Orbit left it.
   */
  const shotFrom = new THREE.Vector3();
  const shotTo = new THREE.Vector3();
  const shotB = new THREE.Vector3();
  const eyeVec = new THREE.Vector3();
  /** V's own head is away while the Action Camera is in V's eyes or just out of them, as in Eyes: else its inside fills the view. */
  const shotNote = el("div", "animshotnote", "V's own view");
  shotNote.hidden = true;
  stage.appendChild(shotNote);
  const shotHead = (away: boolean) => {
    if (!headBone || away === shotInHead) return;
    if (away) headKeep.copy(headBone.scale);
    headBone.scale.copy(away ? new THREE.Vector3().setScalar(1e-4) : headKeep);
    shotInHead = away;
    ownHead.forEach((o) => (o.visible = bodyShown && !away));
    // With nothing in front of V this is an empty picture, which looked broken (EDGEweb, 2026-12-20): it says what it is.
    if (shotNote.hidden === away) shotNote.hidden = !away;
  };
  const placeShot = () => {
    shotHead(false);
    if (shotInto(camera, orbitKept?.near ?? camera.near)) shotHead(true);
  };
  /** The Action Camera into a camera: whether it is in V's head, or null with no keys. The head must have its own size. */
  const shotInto = (camera: THREE.PerspectiveCamera, usualNear: number): boolean | null => {
    let inHead = false;
    const keys = timeline?.shotKeys() ?? [];
    if (!keys.length) return null;
    const t = action?.time ?? 0;
    let i = keys.findIndex((k) => k.at > t);
    if (i < 0) i = keys.length;
    const a = keys[Math.max(0, i - 1)];
    const b = keys[Math.min(keys.length - 1, i)];
    const span = b.at - a.at;
    const u0 = span > 1e-6 ? Math.min(1, Math.max(0, (t - a.at) / span)) : 0;
    const u = u0 * u0 * (3 - 2 * u0);
    shotFrom.fromArray(a.position).lerp(shotB.fromArray(b.position), u);
    shotTo.fromArray(a.target).lerp(shotB.fromArray(b.target), u);
    let fov = (a.fov ?? orbitKept?.fov ?? 45) + ((b.fov ?? orbitKept?.fov ?? 45) - (a.fov ?? orbitKept?.fov ?? 45)) * u;
    // The glides: from V's eyes into the first key, and from the last key back into them.
    const glides = timeline?.shotGlides();
    if (glides && eyeAim && eyeTarget) {
      const first = keys[0].at;
      const last = keys[keys.length - 1].at;
      const w0 = t >= first ? 1 : glides.glideIn > 0 ? Math.min(1, Math.max(0, (t - (first - glides.glideIn)) / glides.glideIn)) : 0;
      const w1 = t <= last ? 1 : glides.glideOut > 0 ? Math.min(1, Math.max(0, 1 - (t - last) / glides.glideOut)) : 0;
      const w = Math.min(w0, w1);
      if (w < 1) {
        animated.updateMatrixWorld(true);
        eyePose();
        const s = w * w * (3 - 2 * w);
        // shotFrom and shotTo hold the keys' camera; the eyes' is eyeFrom and eyeTo.
        shotFrom.lerpVectors(eyeFrom, eyeVec.copy(shotFrom), s);
        shotTo.lerpVectors(eyeTo, eyeVec.copy(shotTo), s);
        fov = eyeFovV() + (fov - eyeFovV()) * s;
        inHead = shotFrom.distanceTo(eyeFrom) < 0.25;
      }
    }
    const near = inHead ? 0.02 : usualNear;
    if (Math.abs(camera.fov - fov) > 1e-4 || camera.near !== near) {
      camera.fov = fov;
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(shotFrom);
    camera.up.set(0, 1, 0);
    camera.lookAt(shotTo);
    return inHead;
  };

  // ---- PS3: the Props lane's items, each hung on its slot's bone (AttachmentSlots.WeaponRight on the bone
  // WeaponRight) from its Equip mark to the next mark on that slot. The mesh is the one the item's entity shows,
  // exported plain; the game puts it at the slot with the component's own place on the entity. ----
  /** Each item's mesh, loaded once: its scene, or why there is none. */
  const itemScenes = new Map<string, Promise<THREE.Object3D | string>>();
  /** What hangs on each slot's bone now: the item and its copy of the scene. */
  const hung = new Map<string, { item: string; object: THREE.Object3D }>();
  const itemsSaid = new Set<string>();
  /** Loaded scenes (or why not), for the frames after; and the items asked for. */
  const itemScenesReady = new Map<string, THREE.Object3D | string>();
  const itemScenesAsked = new Set<string>();
  /** A rendered map for an item's material, from base64 PNG (glTF's UV convention, repeated as the game does). */
  const itemTexture = async (b64png: string | undefined, colour: boolean) => {
    if (!b64png) return null;
    const bytes = Uint8Array.from(atob(b64png), (ch) => ch.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
    try {
      const t = await new THREE.TextureLoader().loadAsync(url);
      t.flipY = false;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (colour) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  const itemScene = (item: string): Promise<THREE.Object3D | string> => {
    let p = itemScenes.get(item);
    if (!p) {
      p = (async () => {
        if (!source.itemMesh) return "no item meshes here";
        const r = await source.itemMesh(item);
        if ("why" in r) return r.why;
        const bytes = Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0));
        const scene = (await loader.parseAsync(bytes.buffer, "")).scene;
        // The component's place on the item's entity, from the game's axes (Z up) to glTF's (Y up), as the mesh was.
        const [x, y, z] = r.position;
        const [qi, qj, qk, qr] = r.orientation;
        scene.position.set(x, z, -y);
        scene.quaternion.set(qi, qk, -qj, qr);
        // Each part with its material, rendered as the sector view renders a picked thing's (by the material its
        // appearance names for the submesh); a part with none, plain grey.
        const meshes: THREE.Mesh[] = [];
        scene.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
        });
        const made = new Map<string, Promise<THREE.Material>>();
        const grey = new THREE.MeshStandardMaterial({ color: 0x8a8f98, roughness: 0.55, metalness: 0.2 });
        for (const mesh of meshes) {
          const sub = /submesh_(\d+)/i.exec(mesh.name || mesh.parent?.name || "");
          const name = sub ? r.chunkMaterials?.[Number(sub[1])] : undefined;
          const maps = name ? r.maps?.[name] : undefined;
          if (!name || !maps) {
            mesh.material = grey;
            continue;
          }
          if (!made.has(name)) made.set(name, renderedMaterial(maps, itemTexture));
          mesh.material = await made.get(name)!.catch(() => grey);
        }
        scene.name = `item:${item}`;
        return scene;
      })().catch((e: Error) => e.message);
      itemScenes.set(item, p);
    }
    return p;
  };
  const placeItems = () => {
    const marks = timeline?.props() ?? [];
    const t = (action?.time ?? 0) + 1e-6;
    // Per slot, the last mark at or before the time: an Equip hangs its item, an Unequip leaves the slot empty.
    const want = new Map<string, string>();
    for (const m of marks) {
      if (m.at > t) break;
      const slot = m.equip ? m.slot || "AttachmentSlots.WeaponRight" : m.unequip || m.slot;
      if (!slot) continue;
      if (m.equip) want.set(slot, m.equip);
      else want.delete(slot);
    }
    for (const [slot, h] of hung) {
      if (want.get(slot) === h.item) continue;
      h.object.removeFromParent();
      hung.delete(slot);
    }
    for (const [slot, item] of want) {
      if (hung.has(slot)) continue;
      const bone = objectNamed(slot.replace(/^AttachmentSlots\./, ""));
      if (!bone) {
        if (!itemsSaid.has(slot)) source.say?.(`This rig has no bone ${slot.replace(/^AttachmentSlots\./, "")}: ${item} is not shown`);
        itemsSaid.add(slot);
        continue;
      }
      const ready = itemScenesReady.get(item);
      if (ready === undefined) {
        // Loaded in the background; hung on a later frame.
        if (!itemScenesAsked.has(item)) {
          itemScenesAsked.add(item);
          void itemScene(item).then((s) => {
            itemScenesReady.set(item, s);
            if (typeof s === "string" && !itemsSaid.has(item)) {
              itemsSaid.add(item);
              source.say?.(`${item} is not shown: ${s}`);
            }
          });
        }
        continue;
      }
      if (typeof ready === "string") continue;
      // An item's mesh may be skinned to bones of its own: a plain clone would stay bound to the loaded scene's bones,
      // which are not in the view, and draw at the origin (seen with the crowd's phone, 2026-12-06).
      const object = cloneSkinned(ready);
      bone.add(object);
      hung.set(slot, { item, object });
    }
  };
  const viewPick = el("select", "animview") as HTMLSelectElement;
  /** Set by the timeline's buttons that go with a view: called whenever the main view changes, its list, Swap or code. */
  let viewChanged = () => {};
  viewPick.title =
    "Orbit: the camera round the rig. Eyes: V's own first person camera, from the camera joints the game uses, with the head hidden; look down to see V's body. Action: the Action Camera, one of your own, keyed on the timeline's Action Camera lane (Key Camera in Orbit), gliding out of V's eyes and back as the game will show it; Apply keeps it in the animation's record for the game";
  const addViewOption = (value: string, label: string) => {
    const o = el("option", "", label) as HTMLOptionElement;
    o.value = value;
    viewPick.append(o);
  };
  addViewOption("orbit", "Orbit");
  if (eyeAim && eyeTarget) addViewOption("eyes", "Eyes");
  const fovBox = el("input", "animfov") as HTMLInputElement;
  fovBox.type = "number";
  fovBox.min = "50";
  fovBox.max = "120";
  fovBox.step = "1";
  fovBox.value = String(eyeFov);
  fovBox.title =
    "Field of view in Eyes, as the game's own setting counts it (Settings, Graphics, Field of View: degrees across a 16:9 picture, 80 by default). Taken from your game's settings; the frame shows the game's 16:9 picture";
  fovBox.hidden = true;
  fovBox.addEventListener("change", () => {
    const v = Number(fovBox.value);
    if (Number.isFinite(v)) eyeFov = Math.min(120, Math.max(50, v));
    fovBox.value = String(eyeFov);
  });
  const setView = (to: "orbit" | "eyes" | "shot") => {
    if (to === view || (to === "eyes" && (!eyeAim || !eyeTarget)) || (to === "shot" && !timeline)) return;
    // The head comes back whatever the view goes to; Eyes shrinks it again.
    if (view === "eyes" && headBone) headBone.scale.copy(headKeep);
    shotHead(false);
    if (view === "orbit") {
      orbitKept = { position: camera.position.clone(), target: controls.target.clone(), fov: camera.fov, near: camera.near };
      controls.enabled = false;
      fit.disabled = true;
    }
    if (to === "eyes" && headBone) headKeep.copy(headBone.scale);
    if (to === "orbit") {
      if (orbitKept) {
        camera.position.copy(orbitKept.position);
        controls.target.copy(orbitKept.target);
        camera.fov = orbitKept.fov;
        camera.near = orbitKept.near;
        camera.updateProjectionMatrix();
      }
      camera.up.set(0, 1, 0);
      controls.enabled = true;
      fit.disabled = false;
      controls.update();
    }
    view = to;
    viewPick.value = to;
    ownHead.forEach((o) => (o.visible = bodyShown && to !== "eyes"));
    fovBox.hidden = eyeFrame.hidden = to !== "eyes";
    keyShotButton.hidden = !timeline || to !== "orbit";
    timeline?.showShotLane(to === "shot");
    viewChanged();
    if (to === "shot" && !timeline?.shotKeys().length) source.say?.("No Action Camera keys yet: in Orbit, place the view, then Key Camera at each moment", true);
  };
  viewPick.addEventListener("change", () => setView(viewPick.value as "orbit" | "eyes" | "shot"));
  /** Key Shot (in Orbit, on a clip with a timeline): the camera as it is now, a key on the Shot lane at the time marker. */
  const keyShotButton = el("button", "", "Key Camera") as HTMLButtonElement;
  keyShotButton.title = "A key of the Action Camera at the time marker, from the view as it is now: the Action view moves between the keys, and Apply keeps the camera in the animation's record for the game";
  keyShotButton.hidden = true;
  keyShotButton.addEventListener("click", () => {
    const r = (v: THREE.Vector3) => v.toArray().map((n) => Math.round(n * 10000) / 10000) as [number, number, number];
    timeline?.keyShot({ position: r(camera.position), target: r(controls.target), fov: Math.round(camera.fov * 10) / 10 });
  });
  if (eyeAim && eyeTarget) bar.append(viewPick, fovBox);
  // ---- V2: two or four views at once (animViews.ts). Each is drawn like the main one, on the same renderer: the head
  // away through V's eyes and on from outside, whatever the main view shows, and no handles, which are the main view's.
  const drawView = (camera: THREE.Camera, place: () => boolean | null): boolean => {
    const away = view === "eyes" || shotInHead;
    const scale = headBone?.scale.clone();
    const seen = ownHead.map((o) => o.visible);
    if (headBone && away) headBone.scale.copy(headKeep);
    const hide = place();
    if (hide !== null) {
      if (headBone && hide) headBone.scale.setScalar(1e-4);
      if (hide || away) ownHead.forEach((o) => (o.visible = bodyShown && !hide));
      const tools = scene.children.filter((o) => (o as { isTransformControlsRoot?: boolean }).isTransformControlsRoot && o.visible);
      tools.forEach((o) => (o.visible = false));
      lighting.update(camera);
      renderer.render(scene, camera);
      tools.forEach((o) => (o.visible = true));
    }
    if (headBone && scale) headBone.scale.copy(scale);
    ownHead.forEach((o, i) => (o.visible = seen[i]));
    return hide !== null;
  };
  views = animViews(
    {
      renderer,
      scene,
      stage,
      kinds: () => ["orbit", ...(eyeAim && eyeTarget ? (["eyes"] as const) : []), ...(timeline ? (["shot"] as const) : [])],
      main: {
        kind: () => view,
        set: setView,
        camera: () => {
          const s = viewState();
          return { position: s.camera, target: s.target, fov: view !== "orbit" && orbitKept ? orbitKept.fov : camera.fov };
        },
        setCamera: (position, target) => {
          camera.position.fromArray(position);
          controls.target.fromArray(target);
          controls.update();
        },
      },
      bounds: () => {
        if (fittedTo) return fittedTo;
        const box = poseBox();
        return { centre: box.getCenter(new THREE.Vector3()), radius: Math.max(box.getBoundingSphere(new THREE.Sphere()).radius, 0.25) };
      },
      drawOwn: (kind, camera, frame) =>
        drawView(camera, () => {
          eyeHelper.visible = eyeRay.visible = false;
          if (kind === "shot") return shotInto(camera, 0.01);
          eyesInto(camera, frame);
          return true;
        }),
      drawOutside: (camera) =>
        void drawView(camera, () => {
          placeEyeMarker(!!eyeAim && !!eyeTarget);
          return false;
        }),
    },
    source.restore?.panes,
  );
  viewsBox.replaceWith(views.box);
  bar.append(views.pick);
  const ws = source.workspot;
  if (ws) {
    // A workspot plays in place, as the game plays it; who it plays on, and its walk.
    rootMotionButton.hidden = true;
    const who = el("select", "animwho");
    who.title = "Who plays the workspot: V (its animations fitted to V's skeleton, in memory) or one of the bodies it has animations for";
    for (const b of ws.bodies) {
      const o = el("option", "", b.label);
      o.value = b.id;
      o.selected = b.id === ws.body;
      who.append(o);
    }
    who.addEventListener("change", () => void ws.setBody(who.value));
    const through = el("button", "", "Play Through");
    through.title = "Play the workspot as the game does for someone who walks up standing: the entry, its idle, each animation of its sequences back to the idle, then the exit. A click on a row stops it";
    through.disabled = ws.through.length === 0;
    through.addEventListener("click", () => {
      throughAt = 0;
      loop = false;
      loopButton.classList.toggle("on", false);
      source.say?.(`Play Through: 1 of ${ws.through.length}, ${source.animations[ws.through[0]]?.name ?? ""}`, true);
      void pick(ws.through[0]);
    });
    bar.prepend(who, through);
  }
  if (source.makeForV) {
    const forV = el("button", "", "Make for V");
    forV.title = ws
      ? "A new animation for V in the project: the workspot's walk, or the animation shown, each game animation a clip on its timeline, joined by blends. Then paste, pose and trim it there"
      : "A new animation for V in the project from the animation shown, on its own timeline. Then paste, pose and trim it there";
    forV.addEventListener("click", () => {
      forV.disabled = true;
      source.makeForV!(source.animations[current]?.name).then(
        (r) => {
          forV.disabled = false;
          const made = (r as { clip?: string } | null)?.clip;
          if (made) source.say?.(`Made ${made} for V: it opens in its own tab`, true);
        },
        (e) => {
          forV.disabled = false;
          source.say?.(e instanceof Error ? e.message : String(e));
        },
      );
    });
    // After the workspot's body and Play Through, or first in the bar.
    const after = ws ? bar.children[1] : undefined;
    if (after) after.after(forV);
    else bar.prepend(forV);
  }
  if (ws) {
    if (ws.missing.length) source.say?.(`${ws.missing.length} of the workspot's animations are not in its sets for this body: ${ws.missing.slice(0, 3).join(", ")}${ws.missing.length > 3 ? ", …" : ""}`);
  }
  if (bodyRoot && source.body) {
    const bodyName = el("span", "dim animrig", `On ${source.body.label}`);
    bodyName.title = [source.body.label, ...source.body.notes].join("\n");
    bar.append(bodyName);
  }
  const bodyProblem = bodyError || source.bodyNote;
  if (bodyProblem) {
    const warn = el("span", "dim", bodyRoot ? "(not the entity asked for)" : "(bones only)");
    warn.title = bodyProblem;
    bar.append(warn);
    source.say?.(bodyProblem);
  }
  if (source.note) bar.append(el("span", "dim", source.note));
  if (bodyRoot) showBones(false);

  /** While the timeline plays its own frames (TL2): their length, in place of the clip's. */
  let previewDuration: number | undefined;
  const info = () => {
    const a = source.animations[current];
    return a && previewDuration !== undefined ? { ...a, duration: previewDuration } : a;
  };
  const showTime = () => {
    const a = info();
    if (!a) {
      time.textContent = "";
      return;
    }
    const t = action?.time ?? 0;
    time.textContent = `${seconds(t)} / ${seconds(a.duration)}`;
    if (document.activeElement !== scrub) scrub.value = String(t);
    timeline?.tick();
  };
  const setPlaying = (on: boolean) => {
    playing = on;
    const forwards = on && direction > 0;
    const backwards = on && direction < 0;
    play.classList.toggle("on", forwards);
    playBack.classList.toggle("on", backwards);
    // The button playing shows Pause, and pauses (the owner, 2026-11-26).
    setIcon(play, forwards ? Shapes.pause : Shapes.play, forwards ? "Pause at this frame (Space)" : "Play forward (Space)");
    setIcon(playBack, backwards ? Shapes.pause : Shapes.playBack, backwards ? "Pause at this frame (Space)" : "Play backward");
    if (action) {
      action.paused = !on;
      action.timeScale = direction;
    }
  };
  /** Shows the pose at a moment, playing or not. */
  const seek = (t: number) => {
    if (!action) return;
    ended = false;
    const a = info();
    action.time = Math.max(0, Math.min(t, a?.duration ?? t));
    action.paused = !playing;
    action.enabled = true;
    mixer.update(0);
    syncSet();
    moveDots();
    follow();
    showTime();
  };
  const step = (by: number) => {
    const a = info();
    if (!a || !action) return;
    setPlaying(false);
    const fps = fpsOf(a) || 30;
    seek(Math.round((action.time + by / fps) * fps) / fps);
  };

  /** Plays one way from where it stands; at that way's end, from the other end. */
  const playWay = (way: number) => {
    if (!action) return;
    const a = info();
    const length = a?.duration ?? 0;
    direction = way;
    const frameLength = 1 / (fpsOf(a!) || 30);
    if (way > 0 && (ended || action.time >= length - frameLength / 2)) action.time = 0;
    if (way < 0 && (ended || action.time <= frameLength / 2)) action.time = length;
    ended = false;
    action.enabled = true;
    action.paused = false;
    if (!action.isRunning()) action.play();
    setPlaying(true);
    showTime();
  };
  // Play while playing that way pauses; the other way turns round.
  play.addEventListener("click", () => (playing && direction > 0 ? setPlaying(false) : playWay(1)));
  playBack.addEventListener("click", () => (playing && direction < 0 ? setPlaying(false) : playWay(-1)));
  // Stop: no more playing, and back to the beginning (the owner, 2026-11-26).
  stop.addEventListener("click", () => {
    setPlaying(false);
    seek(0);
  });
  toStart.addEventListener("click", () => {
    setPlaying(false);
    seek(0);
  });
  toEnd.addEventListener("click", () => {
    setPlaying(false);
    seek(info()?.duration ?? 0);
  });
  back.addEventListener("click", () => step(-1));
  forward.addEventListener("click", () => step(1));
  // The keys of the transport, while the 3D view or the transport (not a text box) has the keyboard. On the view's
  // own elements, which go with it, not on the page's container, which the tree uses too.
  stage.tabIndex = -1;
  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (e.key === "Escape" && theirBone) return showTheirs(null);
    // The timeline's keys first (Delete, S, Ctrl+Z, W and E for the grabbed bone, Esc), while the view has the keyboard.
    if (timeline?.key(e)) return;
    // Without a timeline (a game clip's tab), Ctrl+C copies the chosen bones' pose or motion; Ctrl+V says where it goes.
    if (copyKeys(e)) return;
    if (e.ctrlKey || e.altKey || e.metaKey || t.closest('input:not([type="range"]), textarea, select')) return;
    // A slider keeps its own arrows, Home and End.
    if (t.closest("input") && !["Space", "KeyI", "KeyO"].includes(e.code)) return;
    // Space on a button presses that button.
    if (e.code === "Space" && t.closest("button")) return;
    const keys: Record<string, () => void> = {
      Space: () => (playing ? setPlaying(false) : playWay(direction)),
      ArrowLeft: () => step(-1),
      ArrowRight: () => step(1),
      Home: () => toStart.click(),
      End: () => toEnd.click(),
      KeyI: () => markRange("in"),
      KeyO: () => markRange("out"),
    };
    const run = keys[e.code];
    if (!run) return;
    e.preventDefault();
    run();
  };
  stage.addEventListener("keydown", onKey);
  transport.addEventListener("keydown", onKey);
  // With the keyboard nowhere, as when Revert goes grey under it, the page's keys are the view's. On a button of the
  // panels or the bar only the timeline's own few work: its undo and redo, H, and Esc for the grabbed bone. The view stays
  // in the page, hidden, while Tree shows: then no key is its own (EDGEweb: Delete there took a track away unseen).
  const onPageKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || !body.getClientRects().length) return;
    if (e.target === document.body || e.target === document.documentElement) return onKey(e);
    if (e.ctrlKey || e.metaKey ? /^[zy]$/i.test(e.key) : e.key === "Escape" || /^h$/i.test(e.key)) timeline?.key(e);
  };
  document.addEventListener("keydown", onPageKey);
  scrub.addEventListener("input", () => {
    setPlaying(false);
    seek(Number(scrub.value));
  });
  loopButton.addEventListener("click", () => {
    loop = !loop;
    loopButton.classList.toggle("on", loop);
    action?.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
  });
  speedPick.addEventListener("change", () => {
    speed = Number(speedPick.value);
  });
  mixer.addEventListener("finished", () => {
    // A workspot's Play Through goes on to the next clip of its walk.
    const walk = source.workspot?.through;
    if (throughAt >= 0 && walk && throughAt + 1 < walk.length) {
      throughAt++;
      source.say?.(`Play Through: ${throughAt + 1} of ${walk.length}, ${source.animations[walk[throughAt]]?.name ?? ""}`, true);
      void pick(walk[throughAt]);
      return;
    }
    if (throughAt >= 0) source.say?.("Play Through: the end", true);
    throughAt = -1;
    ended = true;
    setPlaying(false);
    showTime();
  });

  // ---- the list --------------------------------------------------------------------------------
  const filter = el("input", "animfilter");
  filter.type = "text";
  filter.placeholder = `Filter ${source.animations.length.toLocaleString()} animations`;
  filter.spellcheck = false;
  const list = el("div", "animlist");
  // A3: the picked clip's synced set, when it has one.
  const setBox = el("div", "animset");
  setBox.hidden = true;
  if (source.lipSync) {
    const lipSyncButton = el("button", "", "Open in Lip Sync");
    lipSyncButton.title = "See this character's lip synced lines in the Lip Sync editor, at the line shown here: its voice, its curves and the head it was made for";
    lipSyncButton.addEventListener("click", () => source.lipSync!(info()?.name));
    bar.insertBefore(lipSyncButton, bar.firstChild);
  }
  // AT2: the Make panel above the list, shown by the bar's Make button.
  const make = source.make ? makePanel(source.make, () => info()?.name) : undefined;
  // AE2: the Edit panel on a made clip's own set, shown by the bar's Edit button.
  const editInfo = source.edit ? await source.edit.info().catch(() => null) : null;
  // A marker on the bone a step's form names; clicking a joint in the view picks it.
  // A dot of a fixed size on screen, over the body: a small ball inside the head did not show (the owner's AE2 run).
  const markerGeometry = new THREE.BufferGeometry();
  markerGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0]), 3));
  const marker = new THREE.Points(markerGeometry, new THREE.PointsMaterial({ color: 0xfcee0a, size: 14, sizeAttenuation: false, depthTest: false, transparent: true }));
  marker.renderOrder = 10;
  marker.frustumCulled = false;
  const showBone = (name: string | null) => {
    marker.removeFromParent();
    marker.position.set(0, 0, 0);
    const b = name ? bones.find((x) => x.name === name) : undefined;
    if (b) b.add(marker);
  };
  /** The bone the Edit tab's form names: marked only while that tab is open (else a yellow dot sat on a foot for no reason seen). */
  let editBone: string | null = null;
  let editOpen = false;
  let timeline: TimelinePanel | undefined;
  const editor = editInfo && source.edit
    ? editPanel(source.edit, editInfo, {
        changed: () => timeline?.changed(),
        changing: () => timeline?.remember(),
        now: () => action?.time ?? 0,
        seek: (t: number) => {
          setPlaying(false);
          seek(t);
        },
        showBone: (name) => {
          editBone = name;
          if (!name || editOpen) showBone(name);
        },
        say: (message: string) => source.say?.(message),
        // A step clicked in the Edit tab: its block selected on the timeline.
        select: (index: number) => timeline?.select(index),
      })
    : undefined;
  // ---- the Animation Timeline under the view (docs/design/animation-timeline.md, TL2 to TL4) ----
  /** The timeline's own frames, played in place of the applied clip while its blocks are changed. */
  let previewClip: THREE.AnimationClip | undefined;
  /** Puts the Curl and Fist sliders where the pose now shown has them (set with the sliders below). */
  let refreshCurls = () => undefined as void;
  /** The timeline's frames playing in place of the edited clip's own (previewFrames), kept so that clip read again shows them. */
  let timelinePlays: Frames | null = null;
  const previewFrames = (given: Frames | null) => {
    timelinePlays = given;
    const t = action?.time ?? 0;
    // On V: the control bones worked out as Apply does, the Camera track with them (its smoothing too). Without it the
    // camera's parents (the COG and chest controls) sat 12 cm from where Apply puts them, so Eyes changed on Apply
    // (EDGEweb's C7, 2026-12-06).
    let f = given;
    if (f && editInfo?.controls) {
      try {
        // An exit clip keeps the camera it was made with (reversed), as its Apply does.
        f = applyControlRig(f, editInfo.controls, undefined, { camera: cameraPlan(timeline?.cameraSteps() ?? []), ...(editInfo.ownCamera ? { ownCamera: true } : {}) });
      } catch {
        f = given;
      }
    }
    if (!f) {
      // Back to the applied clip (an Undo to "As applied"): the sliders follow that pose too (EDGEweb's R4).
      if (!previewClip) return refreshCurls();
      mixer.uncacheClip(previewClip);
      previewClip = undefined;
      previewDuration = undefined;
      if (current >= 0) void pick(current, t, true).then(() => refreshCurls());
      else refreshCurls();
      return;
    }
    const times = Float32Array.from({ length: f.count }, (_, i) => i / f.fps);
    const tracks: THREE.KeyframeTrack[] = [];
    for (const [name, rots] of f.rot) {
      const node = THREE.PropertyBinding.sanitizeNodeName(name);
      if (!animated.getObjectByName(node)) continue;
      tracks.push(new THREE.QuaternionKeyframeTrack(`${node}.quaternion`, times, rots.flat()));
      const pos = f.pos.get(name);
      if (pos) tracks.push(new THREE.VectorKeyframeTrack(`${node}.position`, times, pos.flat()));
    }
    const duration = (f.count - 1) / f.fps;
    const clip = asGameShowsCamera(new THREE.AnimationClip(`${f.name} (timeline)`, duration, tracks));
    action?.stop();
    if (previewClip) mixer.uncacheClip(previewClip);
    previewClip = clip;
    previewDuration = duration;
    action = mixer.clipAction(clip);
    action.clampWhenFinished = true;
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    action.play();
    action.time = Math.min(t, duration);
    action.paused = !playing;
    scrub.max = String(duration || 1);
    mixer.update(0);
    refreshCurls();
    moveDots();
    showTime();
    sayAsked();
  };
  // The grabbed bone's buttons in the view itself, where the eye is (the owner, 2026-11-26: Turn was not found in the
  // timeline's bar). Move only where it means something: a hand or foot, the root or hips.
  const grabBox = el("div", "animgrab");
  grabBox.hidden = true;
  stage.appendChild(grabBox);
  /** The Bones tab's row for the bone selected in the view, set once the tab is built. */
  let markBone: (name: string | null) => void = () => undefined;
  const grabButton = (label: string, title: string, on: boolean, run: () => void) => {
    const x = el("button", on ? "on" : "", label);
    x.title = title;
    x.addEventListener("click", (e) => {
      e.stopPropagation();
      run();
    });
    return x;
  };
  // ---- a bone's position in numbers, copied and pasted (the owner, 2026-12-24) ----
  /** The bone of the other person of a pair picked in the view: its position can be read and copied here. */
  let theirBone: THREE.Bone | null = null;
  /** The boxes of the row shown, and the bone they read. */
  let placeRow: { bone: THREE.Bone; inputs: HTMLInputElement[] } | null = null;
  /**
   * The spot of the skin a bone was picked by, in the bone's own axes: what Copy Position takes there, since a chest's
   * joint is near the back. A hand, a foot or another bone that can be moved keeps its joint, so its numbers are where it goes.
   */
  let spot: { bone: THREE.Bone; at: THREE.Vector3; out: THREE.Vector3 } | null = null;
  const spotFrom = (bone: THREE.Bone, skin: { at: THREE.Vector3; out: THREE.Vector3 }): typeof spot => ({
    bone,
    at: bone.worldToLocal(skin.at.clone()),
    out: skin.out.clone().applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize(),
  });
  /** Where a bone's box says it is: the spot it was picked by, else its joint. */
  const placeOf = (bone: THREE.Bone, into: THREE.Vector3) => (spot?.bone === bone ? bone.localToWorld(into.copy(spot.at)) : bone.getWorldPosition(into));
  const placeV = new THREE.Vector3();
  const cm = (v: number) => (Math.abs(v) < 0.0005 ? "0.000" : v.toFixed(3));
  /** The boxes follow the bone as it moves; one being typed in is left alone. */
  const showPlace = () => {
    if (!placeRow || grabBox.hidden) return;
    placeOf(placeRow.bone, placeV);
    placeRow.inputs.forEach((input, i) => {
      if (document.activeElement === input) return;
      const text = cm(placeV.getComponent(i));
      if (input.value !== text) input.value = text;
    });
  };
  let copiedPlace: CopiedPlace | null = null;
  const placeControls = (bone: THREE.Bone, mine: boolean): HTMLElement => {
    const row = el("div", "animplace");
    const settable = mine && !!timeline?.canMove(bone.name);
    const axes: [string, string][] = [
      ["X", "X: metres to the right of the spot where this animation's person starts; below zero, to the left (the red arrow)"],
      ["Y", "Y: metres above the floor (the green arrow)"],
      ["Z", "Z: metres behind the spot where this animation's person starts; below zero, in front (the blue arrow)"],
    ];
    const inputs = axes.map(([name, title], i) => {
      const wrap = el("label", `animaxis axis${name.toLowerCase()}`);
      wrap.title = settable ? `${title}. Type a number and press Enter to put ${bone.name} there at the time marker` : title;
      const input = el("input");
      input.type = "text";
      input.inputMode = "decimal";
      input.spellcheck = false;
      input.readOnly = !settable;
      if (settable) {
        input.addEventListener("focus", () => {
          setPlaying(false);
          input.select();
        });
        const enter = () => {
          const v = Number(input.value.trim().replace(",", "."));
          bone.getWorldPosition(placeV);
          if (input.value.trim() === "" || !Number.isFinite(v)) return void (input.value = cm(placeV.getComponent(i)));
          if (Math.abs(v - placeV.getComponent(i)) < 0.0005) return;
          putBone(placeV.clone().setComponent(i, v), "Moved");
        };
        input.addEventListener("change", enter);
        input.addEventListener("keydown", (e) => {
          if (e.key === "Escape") input.value = cm(bone.getWorldPosition(placeV).getComponent(i));
          if (e.key === "Enter" || e.key === "Escape") stage.focus({ preventScroll: true });
          // With nothing typed here (media/typing.js takes the keys while there is), Ctrl+Z would go to another box's words.
          if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) e.preventDefault();
          e.stopPropagation();
        });
      }
      wrap.append(document.createTextNode(name), input);
      row.append(wrap);
      return input;
    });
    placeRow = { bone, inputs };
    const what = spot?.bone === bone ? `the spot you clicked on ${bone.name}` : `where ${bone.name} is now`;
    row.append(grabButton("Copy Position", `Copy Position: ${what}, to paste on any hand, foot or hips, here or in another animation`, false, () => {
      const r4 = (v: THREE.Vector3) => v.toArray().map((x) => Math.round(x * 1e4) / 1e4) as [number, number, number];
      const at = r4(placeOf(bone, new THREE.Vector3()));
      const c: CopiedPlace = { kind: "place", at, bone: bone.name, ...(editInfo ? { made: editInfo.clip } : {}) };
      if (spot?.bone === bone) {
        c.out = r4(spot.out.clone().applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion())));
        const of = mine ? editInfo?.clip : pair?.other()?.name;
        if (of) c.of = of;
      }
      copiedPlace = c;
      source.clipboard?.put(c).catch(() => undefined);
      source.say?.(`Copied the ${c.out ? "spot you clicked on" : "position of"} ${mine ? bone.name : `${bone.name} of ${pair?.other()?.name ?? "the other person"}`}: ${at.map(cm).join(", ")}`, true);
    }));
    if (settable) {
      row.append(
        grabButton("Paste Position", `Paste Position: ${bone.name} goes to the copied position at the time marker; drag it from there to adjust it`, false, () => void pastePlace(bone.name)),
        grabButton("Hold Here", `Hold Here: ${bone.name} stays where it is from the time marker for a second, while the body moves; drag its clip on the timeline to hold it longer`, false, () => {
          setPlaying(false);
          toFrame();
          if (sayHeld(bone.name)) return;
          const v = grabValue("now");
          if (v) timeline?.holdHere(v);
        }),
      );
    }
    showPlace();
    return row;
  };
  /** The time marker on a whole frame, where the timeline's keys are, so the pose read is the one keyed. */
  const toFrame = () => {
    const t = action?.time ?? 0;
    const f = Math.min(Math.round(t * 30) / 30, info()?.duration ?? t);
    if (Math.abs(f - t) > 1e-4) seek(f);
    animated.updateMatrixWorld(true);
  };
  const pastePlace = async (name: string) => {
    const c = (source.clipboard?.place ? await source.clipboard.place().catch(() => null) : null) ?? copiedPlace;
    if (!c) return source.say?.("No position copied yet: click a bone, then Copy Position");
    if (grabbedBone?.name !== name) return;
    const at = new THREE.Vector3().fromArray(c.at);
    // Copied in the tab of the other person of this pair, whose numbers start at their feet: the same spot, from here.
    const from = c.made && c.made !== editInfo?.clip ? pair?.from(c.made) : null;
    const across = from ? new THREE.Matrix4().fromArray(from) : null;
    if (across) at.applyMatrix4(across);
    if (!c.out) return putBone(at, "Pasted");
    const out = new THREE.Vector3().fromArray(c.out);
    if (across) out.transformDirection(across);
    putBone(at, "Pasted", { out: out.normalize(), self: !!c.of && c.of === editInfo?.clip });
  };
  /** Where a bone was asked to go: once the timeline has worked the pose out, how far off it ended is said. */
  let asked: { bone: THREE.Bone; at: THREE.Vector3; did: string } | null = null;
  /** The pair's hold that has this hand now (set with the Pair tab below), as words. */
  let heldNow: (bone: string, turning: boolean) => { said: string; where: string } | null = () => null;
  /** Says so when a hold of the Pair tab has this hand now: the hold comes after every clip, so a move would not show. */
  const sayHeld = (bone: string, turning = false): boolean => {
    const why = heldNow(bone, turning);
    if (why) source.say?.(why.said, false, why.where);
    return !!why;
  };
  /**
   * The grabbed bone to this spot at the time marker, as a drag of its handles would: keyed, one Undo. On `skin`, a hand
   * lies on it and does not sink in, and a foot stops short of it by its sole; on the person's own, it goes along with them.
   */
  const putBone = (at: THREE.Vector3, did: string, skin?: { out: THREE.Vector3; self: boolean }) => {
    if (!grabbedBone || !timeline?.canMove(grabbedBone.name)) return;
    setPlaying(false);
    toFrame();
    if (sayHeld(grabbedBone.name)) return showPlace();
    timeline.setGrabMode("move");
    timeline.grabStart(true, skin?.self);
    handleAt.position.copy(at);
    const chain = skin ? timeline.profile()?.chains[grabbedBone.name] : undefined;
    let turned = false;
    if (skin && chain && /Hand$/.test(grabbedBone.name)) {
      const laid = handOnSkin(grabbedBone, boneNamed(chain.bones[0])!.getWorldPosition(new THREE.Vector3()), at, skin.out);
      handleAt.position.copy(laid.wrist);
      handleAt.quaternion.copy(laid.turn);
      turned = !laid.fist;
    } else if (skin && chain) handleAt.position.addScaledVector(skin.out, SoleDepth);
    const v = grabValue(turned ? "asked" : undefined);
    asked = { bone: grabbedBone, at: handleAt.position.clone(), did };
    if (v) timeline.grabMove(v);
    timeline.grabEnd();
  };
  /** From an ankle to the sole of a bare foot, metres. */
  const SoleDepth = 0.08;
  const sayAsked = () => {
    const a = asked;
    asked = null;
    if (!a) return;
    animated.updateMatrixWorld(true);
    const miss = a.bone.getWorldPosition(placeV).distanceTo(a.at);
    const text = `${a.did} ${a.bone.name} at ${(action?.time ?? 0).toFixed(2)} s`;
    if (miss < 0.01) return source.say?.(text, true);
    // An arm or a leg too short for it, or something above it on the timeline.
    const chain = timeline?.profile()?.chains[a.bone.name]?.bones.map(boneNamed);
    let reach = "";
    if (chain?.every((b) => !!b)) {
      const [top, mid, end] = chain.map((b) => b!.getWorldPosition(new THREE.Vector3()));
      if (top.distanceTo(a.at) > top.distanceTo(mid) + mid.distanceTo(end) - 0.005) reach = `the ${/Foot/.test(a.bone.name) ? "leg" : "arm"} is too short to reach it. Move the hips closer${timeline?.staysPut() ? "" : ", then do this again"}`;
    }
    source.say?.(`${text}, but it stops ${(miss * 100).toFixed(0)} cm away: ${reach || "another clip on the timeline moves it too"}`);
  };
  /** A bone of the other person: its position to read and copy, no handles (their animation is edited in its own tab). */
  const showTheirs = (bone: THREE.Bone | null) => {
    if (bone) timeline?.grab(null);
    if (!bone && !theirBone) return;
    theirBone = bone;
    if (spot?.bone !== bone) spot = null;
    marker.removeFromParent();
    marker.position.set(0, 0, 0);
    grabBox.hidden = !bone;
    if (!bone) return;
    bone.add(marker);
    if (spot) marker.position.copy(spot.at);
    const name = el("span", "animgrabname", `${bone.name} · ${pair?.other()?.name ?? "the other person"}`);
    name.title = "A bone of the other person: copy its position here; double-click them to edit their animation";
    grabBox.replaceChildren(name, grabButton("Let Go", "Let Go (Esc)", false, () => showTheirs(null)), placeControls(bone, false));
  };
  const showGrabBox = (bone: string | null, mode: "move" | "turn") => {
    markBone(bone);
    theirBone = null;
    placeRow = null;
    grabBox.hidden = !bone || !timeline;
    if (!bone || !timeline) return;
    const t = timeline;
    const b = grabButton;
    const own = boneNamed(bone);
    if (spot && (spot.bone !== own || t.canMove(bone))) spot = null;
    if (spot) marker.position.copy(spot.at);
    const chain = t.isChain(bone);
    const hand = handOf(bone);
    const curls: HTMLElement[] = [];
    if (hand && t.profile()?.kind === "person" && source.edit?.handPose) {
      // TL10: Curl and the hand poses go toward the game's own hands (docs/design/animation-timeline.md, Hand poses).
      for (const id of ["fist", "open", handPoseId]) void loadHandPose(id, hand.side);
      if (hand.finger) curls.push(curlSlider("Curl", `Curl: the ${hand.finger.toLowerCase()} toward the game's fist (right) or open (left), every joint of it together`, hand.side, [hand.finger]));
      curls.push(...handPoseControls(hand.side));
    }
    grabBox.replaceChildren(
      el("span", "animgrabname", bone),
      ...(t.canMove(bone) ? [b("Move", chain ? "Move: drag the hand or foot by its arrows; the arm or leg bends after it (W)" : "Move: slide the bone by its arrows (W)", mode === "move", () => t.setGrabMode("move"))] : []),
      b("Turn", "Turn: drag a ring to turn the bone about that axis (E)", mode === "turn", () => t.setGrabMode("turn")),
      ...curls,
      b("Let Go", "Let Go: take the handles away (Esc)", false, () => t.grab(null)),
      ...(own ? [placeControls(own, true)] : []),
    );
  };

  // ---- Curl and the hand poses (TL10, docs/design/animation-timeline.md, Hand poses) ----
  // The game's own hands, read from the modder's game through the host (only references ship): each slider turns
  // the joints from the pose shown toward the game's pose, the thumb's base (InHandThumb) among them. They replace
  // the bends by hand of 2026-11-26, which turned the thumb outward and the middle joints too little (the owner's R4).
  /** The hand a bone belongs to, and its finger: LeftHand, RightHandIndex2, RightInHandPinky. */
  const handOf = (bone: string): { side: "Left" | "Right"; finger: string | null } | null => {
    const m = /^(Left|Right)(?:Hand|InHand)(Thumb|Index|Middle|Ring|Pinky)?(?:\d*)$/.exec(bone);
    return m ? { side: m[1] as "Left" | "Right", finger: m[2] ?? null } : null;
  };
  const HandPoseList: [string, string][] = [["fist", "Fist"], ["relaxed", "Relaxed"], ["open", "Open"], ["phone", "Phone grip"]];
  /** The pose the Pose list shows, and whether it takes the wrist's turn too. */
  let handPoseId = "fist";
  let withWrist = false;
  /** Each pose's turns per hand, as the host read them: bone name to local rotation. */
  const handPoseCache = new Map<string, Promise<Record<string, number[]> | null>>();
  const loadedHandPose = new Map<string, Record<string, number[]> | null>();
  const loadHandPose = (id: string, side: "Left" | "Right") => {
    const key = `${id}:${side}`;
    let p = handPoseCache.get(key);
    if (!p) {
      p = source.edit!.handPose!(id, side).then(
        (r) => r.bones,
        () => null,
      );
      handPoseCache.set(key, p);
      void p.then((b) => loadedHandPose.set(key, b));
    }
    return p;
  };
  /** A finger's bones: its InHand bone and its joints; the thumb's base turns with it as in the game's fist. */
  const fingerBones = (side: string, finger: string) =>
    [`${side}InHand${finger}`, ...[1, 2, 3].map((n) => `${side}Hand${finger}${n}`)].map(boneNamed).filter((x): x is THREE.Bone => !!x);
  const FingerNames = ["Thumb", "Index", "Middle", "Ring", "Pinky"];
  /** Each bone of a slider: where it starts (the pose shown), where it goes at 1 and, for Curl, at -1. */
  type CurlJoint = { bone: THREE.Bone; base: THREE.Quaternion; to: THREE.Quaternion; back?: THREE.Quaternion };
  const quat = (q: number[] | undefined) => (q ? new THREE.Quaternion(q[0], q[1], q[2], q[3]) : undefined);
  /** The plan for a slider, or null while a pose is still being read (or the game has none for this hand). */
  const curlPlan = (side: "Left" | "Right", key: string): CurlJoint[] | null => {
    const [kind, arg] = key.split("|");
    const plan: CurlJoint[] = [];
    if (kind === "curl") {
      const fist = loadedHandPose.get(`fist:${side}`);
      const open = loadedHandPose.get(`open:${side}`);
      if (!fist) return null;
      for (const b of fingerBones(side, arg)) {
        const to = quat(fist[b.name]);
        if (to) plan.push({ bone: b, base: b.quaternion.clone(), to, back: quat(open?.[b.name]) });
      }
      return plan;
    }
    const pose = loadedHandPose.get(`${arg}:${side}`);
    if (!pose) return null;
    for (const [name, q] of Object.entries(pose)) {
      if (name === `${side}Hand` && !withWrist) continue;
      const b = boneNamed(name);
      if (b) plan.push({ bone: b, base: b.quaternion.clone(), to: quat(q)! });
    }
    return plan;
  };
  /** The turn of a plan's bone at a slider's value: toward `to` above 0, toward `back` below (where it has one). */
  const curlAt = (p: CurlJoint, v: number) => (v >= 0 ? p.base.clone().slerp(p.to, v) : p.back ? p.base.clone().slerp(p.back, -v) : p.base.clone());
  /** A slider's own turn: the pose it started from, kept while the same slider stays at the same moment. */
  let curl: { key: string; time: number; plan: CurlJoint[]; value: number } | null = null;
  let curling = false;
  /**
   * The kept turn still holds: same slider, same moment, and the joints still where it put them. An Undo or another
   * edit puts them elsewhere, and the slider starts again at 0 (EDGEweb's R4: Fist showed 0.93 after its Undo).
   */
  const curlHolds = (key: string, time: number) =>
    !!curl &&
    curl.key === key &&
    curl.time === time &&
    // 0.01 rad: the pose comes back sampled at the timeline's frames; an Undo moves the joints tens of degrees.
    curl.plan.every((p) => p.bone.quaternion.angleTo(curlAt(p, curl!.value)) < 0.01);
  refreshCurls = () => {
    if (curling) return;
    const time = Math.round((action?.time ?? 0) * 1000) / 1000;
    for (const input of grabBox.querySelectorAll<HTMLInputElement>("input[data-curl]")) {
      input.value = curlHolds(input.dataset.curl!, time) ? String(curl!.value) : "0";
    }
  };
  /** A slider that turns a plan's bones from the pose shown: Curl on one finger (-1 to 1), or Amount toward a pose. */
  const curlSlider = (label: string, title: string, side: "Left" | "Right", fingers: string[] | null, min = -1) => {
    const keyNow = () => (fingers ? `curl|${fingers.join(",")}|${side}` : `pose|${handPoseId}|${side}|${withWrist ? "wrist" : ""}`);
    const box = el("label", "animcurl");
    box.title = title;
    const input = el("input");
    input.type = "range";
    input.dataset.curl = keyNow();
    input.min = String(min);
    input.max = "1";
    input.step = "0.01";
    const now = () => Math.round((action?.time ?? 0) * 1000) / 1000;
    input.value = curlHolds(keyNow(), now()) ? String(curl!.value) : "0";
    input.addEventListener("input", () => {
      if (!timeline) return;
      if (!curling) {
        const key = keyNow();
        input.dataset.curl = key;
        // A new slider or another moment: the turn starts again from the pose now shown.
        let c = curlHolds(key, now()) ? curl : null;
        if (!c) {
          const plan = curlPlan(side, fingers ? `curl|${fingers[0]}` : `pose|${handPoseId}`);
          if (!plan) {
            input.value = "0";
            source.say?.(loadedHandPose.get(fingers ? `fist:${side}` : `${handPoseId}:${side}`) === null ? `The game has no ${fingers ? "fist" : HandPoseList.find((x) => x[0] === handPoseId)?.[1].toLowerCase()} for the ${side.toLowerCase()} hand` : "Reading the hand pose from the game: try again in a moment");
            return;
          }
          c = curl = { key, time: now(), plan, value: 0 };
        }
        if (!c.plan.length) return;
        setPlaying(false);
        timeline.poseStart(c.plan.map((p) => p.bone.name));
        curling = true;
      }
      const v = Number(input.value);
      curl!.value = v;
      const turns: Record<string, number[]> = {};
      for (const p of curl!.plan) turns[p.bone.name] = curlAt(p, v).toArray();
      timeline.poseSet(turns);
    });
    input.addEventListener("change", () => {
      if (!curling) return;
      curling = false;
      timeline?.poseEnd();
    });
    box.append(document.createTextNode(label), input);
    return box;
  };
  /** The Pose list, its Amount and Wrist, for a grabbed hand (TL10). */
  const handPoseControls = (side: "Left" | "Right"): HTMLElement[] => {
    const select = el("select", "animposelist");
    select.title = "Pose: a hand from the game's own animations, read from your game. Amount turns the hand toward it";
    for (const [id, label] of HandPoseList) {
      const o = el("option", "", label);
      o.value = id;
      select.appendChild(o);
    }
    select.value = handPoseId;
    const amountTitle = "Amount: from the hand as it is (left) to the pose (right), at the time marker";
    const amount = curlSlider("Amount", amountTitle, side, null, 0);
    // Amount waits while the pose is read from the game (the phone grip's crowd clip takes a few seconds the first time),
    // so a drag then is not lost (EDGEweb's HP4, 2026-12-03).
    const ready = (id: string) => {
      const input = amount.querySelector("input")!;
      if (loadedHandPose.has(`${id}:${side}`)) {
        input.disabled = false;
        amount.title = amountTitle;
        return;
      }
      input.disabled = true;
      amount.title = "Reading the pose from your game…";
      void loadHandPose(id, side).then(() => {
        if (handPoseId === id) ready(id);
      });
    };
    ready(handPoseId);
    select.addEventListener("change", () => {
      handPoseId = select.value;
      const input = amount.querySelector("input")!;
      input.value = "0";
      ready(handPoseId);
    });
    const wrist = el("label", "animcurl");
    wrist.title = "Wrist: take the pose's wrist turn too (a phone grip may need it); off, the arm's motion keeps the wrist";
    const check = el("input");
    check.type = "checkbox";
    check.checked = withWrist;
    check.addEventListener("change", () => {
      withWrist = check.checked;
      amount.querySelector("input")!.value = "0";
    });
    wrist.append(check, document.createTextNode("Wrist"));
    return [select, amount, wrist];
  };
  // The grabbed bone's handles (TL4): three.js's TransformControls on a stand-in that sits on the bone.
  let handles: TransformControls | undefined;
  const handleAt = new THREE.Object3D();
  /** The handles are dragged on a hand that a hold has: nothing is keyed, and they go back when let go. */
  let heldDrag = false;
  let grabbedBone: THREE.Bone | undefined;
  let grabMode: "move" | "turn" = "turn";
  const placeHandles = () => {
    if (!grabbedBone || handles?.dragging) return;
    grabbedBone.getWorldPosition(handleAt.position);
    grabbedBone.getWorldQuaternion(handleAt.quaternion);
  };
  const boneNamed = (name: string) => bones.find((b) => b.name === name);
  /**
   * The grabbed bone's value at the time marker, as the timeline's keys hold it (TL1's rules): what the handles change
   * (Move or Turn). `now`: its place and its turn, as it stands; `asked`: both, as the handles stand.
   */
  const grabValue = (what?: "now" | "asked"): GrabValue | undefined => {
    if (!grabbedBone || !timeline) return undefined;
    // The animation's own space, for a hold: what the skeleton's top bone hangs from.
    let top: THREE.Object3D = grabbedBone;
    while ((top.parent as THREE.Bone | null)?.isBone) top = top.parent!;
    const space = top.parent ?? animated;
    const whole = !!what;
    if (what === "now") {
      grabbedBone.getWorldPosition(handleAt.position);
      grabbedBone.getWorldQuaternion(handleAt.quaternion);
    }
    const inside = (o: THREE.Object3D) => {
      o.updateWorldMatrix(true, false);
      const place = () => o.worldToLocal(handleAt.position.clone()).toArray();
      const turn = () => o.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(handleAt.quaternion).toArray();
      return whole ? { place: place(), turn: turn() } : grabMode === "move" ? { place: place() } : { turn: turn() };
    };
    const profile = timeline.profile();
    const chain = profile?.chains[grabbedBone.name];
    const anchor = chain ? (chain.space === "root" ? boneNamed(profile!.root) : boneNamed(chain.bones[0])?.parent) : grabbedBone.parent;
    if (!anchor) return undefined;
    return { ...inside(anchor), scene: inside(space) };
  };
  const timelineHost = editor && editInfo && source.edit?.clip
    ? {
        info: editInfo,
        steps: () => editor.steps(),
        setSteps: (next: Parameters<typeof editor.setSteps>[0]) => editor.setSteps(next),
        dirty: () => editor.dirty(),
        apply: () => editor.apply(),
        clip: (src?: Parameters<NonNullable<EditApi["clip"]>>[0]) => source.edit!.clip!(src),
        now: () => action?.time ?? 0,
        seek: (t: number, keep?: boolean) => {
          // Play Block jumps back to its block's start and plays on.
          if (!keep) setPlaying(false);
          seek(t);
        },
        playing: () => playing,
        // A block selected on the timeline: the Edit tab marks its step.
        selected: (index: number | null) => editor.mark(index),
        togglePlay: () => (playing ? setPlaying(false) : playWay(direction)),
        preview: previewFrames,
        chooseStep: (index: number) => {
          drawer.open();
          if (editTab) showTab(editTab);
          editor.choose(index);
        },
        grabbed: (bone: string | null, mode: "move" | "turn") => {
          grabMode = mode;
          grabbedBone = bone ? boneNamed(bone) : undefined;
          showBone(bone);
          showGrabBox(grabbedBone ? bone : null, mode);
          if (!grabbedBone) {
            handles?.detach();
            return;
          }
          if (!handles) {
            handles = new TransformControls(camera, renderer.domElement);
            handles.setSize(0.8);
            scene.add(handleAt, handles.getHelper());
            handles.addEventListener("dragging-changed", (ev) => {
              controls.enabled = !ev.value;
              if (ev.value) {
                setPlaying(false);
                heldDrag = !!grabbedBone && sayHeld(grabbedBone.name, grabMode === "turn");
                if (!heldDrag) timeline?.grabStart();
              } else if (heldDrag) {
                heldDrag = false;
                placeHandles();
              } else timeline?.grabEnd();
            });
            handles.addEventListener("objectChange", () => {
              if (!handles?.dragging) return;
              const v = grabValue();
              if (v) timeline?.grabMove(v);
            });
          }
          placeHandles();
          handles.attach(handleAt);
          handles.setMode(mode === "move" ? "translate" : "rotate");
          handles.setSpace(mode === "move" ? "world" : "local");
        },
        say: (message: string, plain?: boolean) => source.say?.(message, plain),
        // TL10: the Bones tab's chosen bones, for a block's On list and the Add form.
        chosen: () => chosenBones.map((b) => b.name),
        // TL10: copy and paste across clips, through the host; the range a motion copy takes.
        copy: () => copyNow(),
        paste: () => void pasteNow(),
        picked: () => (lastPick = "block"),
        range: () => range,
        setRange,
        markRange,
        clipSearch: source.clipSearch,
        buildClipIndex: source.buildClipIndex,
        openGameClip: source.openGameClip,
        pickItem: source.pickItem,
        // PM1: the other person's tracks, under this clip's, to read.
        other: () => pair?.other() ?? null,
        openOther: () => pair?.open(),
      }
    : undefined;
  if (timelineHost) {
    timeline = timelinePanel(timelineHost);
    source.timelineHere?.();
    container.insertBefore(timeline.box, transport);
    // PS2's Shot: a view of its own, keyed on the timeline's Shot lane by Key Shot in Orbit.
    addViewOption("shot", "Action");
    keyShotButton.hidden = view !== "orbit";
    if (!viewPick.isConnected) bar.append(viewPick, fovBox);
    bar.append(keyShotButton);
    // The Camera track (the owner, 2026-12-06): in Eyes a drag aims, the wheel moves the eye closer or further, a
    // right-drag slides it; Key View keys that on the camera block at the time marker (a Look block when there is none).
    // An older View step (Head and View keys) becomes a block on the Camera track when the clip opens.
    if (eyeAim && eyeTarget) {
      if (editInfo?.headView) timeline.upgradeView();
      /** The camera block's look at the time marker (zero outside one), which a key adds the drag to. */
      const blockLook = () => {
        const plan = cameraPlan(timeline?.cameraSteps() ?? []);
        // As the view draws it: a block still holds its end frame, where a frozen clip parks, and an ease is part way.
        return plan ? cameraLookShown(plan, action?.time ?? 0) : { yaw: 0, pitch: 0, roll: 0, right: 0, up: 0, forward: 0 };
      };
      const keyViewButton = el("button", "", "Key View") as HTMLButtonElement;
      keyViewButton.title = "In Eyes, drag to aim, the wheel moves closer or further, a right-drag slides; Key View keys it at the time marker on the Camera track (double-click the view to drop the drag)";
      const keyLook = () => {
        const b = blockLook();
        timeline!.keyCamera({ yaw: b.yaw + lookLive.yaw, pitch: b.pitch + lookLive.pitch, roll: b.roll, right: b.right + lookLive.right, up: b.up + lookLive.up, forward: b.forward + lookLive.forward });
        clearLive();
      };
      keyViewButton.addEventListener("click", keyLook);
      // Auto Key (the owner, 2026-12-24): letting go of a drag, or the wheel at rest, keys the look by itself.
      const AutoKeyName = "redcode.autoKey";
      let autoKey = false;
      try {
        autoKey = localStorage.getItem(AutoKeyName) === "1";
      } catch {
        // Off.
      }
      const autoButton = el("button", autoKey ? "on" : "", "Auto Key") as HTMLButtonElement;
      autoButton.title = "Auto Key: while this is on, letting go of a drag in Eyes keys the look at the time marker, with no press of Key View";
      autoButton.addEventListener("click", () => {
        autoKey = !autoKey;
        autoButton.classList.toggle("on", autoKey);
        try {
          localStorage.setItem(AutoKeyName, autoKey ? "1" : "");
        } catch {
          // Not kept.
        }
        // A drag waiting for Key View is keyed as it is switched on.
        if (autoKey && liveMoved()) keyLook();
      });
      let wheelRest: ReturnType<typeof setTimeout> | undefined;
      const autoKeyNow = () => {
        clearTimeout(wheelRest);
        if (autoKey && view === "eyes" && liveMoved() && !lookFrom) keyLook();
      };
      const showViewButtons = () => (keyViewButton.hidden = autoButton.hidden = view !== "eyes");
      timeline.onDraw(showViewButtons);
      viewChanged = showViewButtons;
      showViewButtons();
      bar.append(keyViewButton, autoButton);
      /** The look and place as a drag leaves them, said on the line under the view. */
      const sayLook = () => {
        const b = blockLook();
        const p = b.pitch + lookLive.pitch;
        const y = b.yaw + lookLive.yaw;
        const f = b.forward + lookLive.forward;
        source.say?.(`Look: ${Math.abs(p).toFixed(0)}° ${p < 0 ? "down" : "up"}, ${Math.abs(y).toFixed(0)}° ${y > 0 ? "left" : "right"}${Math.abs(f) >= 0.005 ? `, ${Math.abs(f).toFixed(2)} m ${f > 0 ? "closer" : "back"}` : ""}. ${autoKey ? "Let go to key it" : "Key View keeps it"} at the time marker`, true);
      };
      // A left drag aims, a right drag slides the eye (right and up); not keyed until Key View.
      let lookFrom: { x: number; y: number; slide: boolean } | null = null;
      renderer.domElement.addEventListener("pointerdown", (e) => {
        if (view !== "eyes" || (e.button !== 0 && e.button !== 2)) return;
        // The key goes where the drag began, not where the animation has played on to.
        if (autoKey) setPlaying(false);
        lookFrom = { x: e.clientX, y: e.clientY, slide: e.button === 2 };
      });
      renderer.domElement.addEventListener("contextmenu", (e) => {
        if (view === "eyes") e.preventDefault();
      });
      window.addEventListener("pointermove", (e) => {
        if (!lookFrom || view !== "eyes") return;
        const dx = e.clientX - lookFrom.x;
        const dy = e.clientY - lookFrom.y;
        if (lookFrom.slide) {
          lookLive.right += dx * 0.001;
          lookLive.up -= dy * 0.001;
        } else {
          lookLive.yaw -= dx * 0.15;
          lookLive.pitch = Math.max(-89, Math.min(89, lookLive.pitch - dy * 0.15));
        }
        lookFrom = { ...lookFrom, x: e.clientX, y: e.clientY };
        sayLook();
      });
      window.addEventListener("pointerup", () => {
        if (!lookFrom) return;
        lookFrom = null;
        autoKeyNow();
      });
      // The wheel moves the eye along the look: closer (forward) or further, a centimetre a notch.
      renderer.domElement.addEventListener(
        "wheel",
        (e) => {
          if (view !== "eyes") return;
          e.preventDefault();
          lookLive.forward = Math.max(-1, Math.min(1, lookLive.forward - Math.sign(e.deltaY) * 0.01));
          sayLook();
          if (!autoKey) return;
          setPlaying(false);
          clearTimeout(wheelRest);
          wheelRest = setTimeout(autoKeyNow, 400);
        },
        { passive: false },
      );
      renderer.domElement.addEventListener("dblclick", () => {
        if (view !== "eyes") return;
        clearLive();
        sayLook();
      });
    }
    const timelineButton = el("button", "on", "Timeline");
    timelineButton.title = "Show the timeline under the view: the animation's clips on tracks, its keys and blends";
    timelineButton.addEventListener("click", () => {
      timeline!.box.hidden = !timeline!.box.hidden;
      timelineButton.classList.toggle("on", !timeline!.box.hidden);
    });
    bar.insertBefore(timelineButton, bar.firstChild);
  }
  // ---- picking a bone in the view: the joint under the pointer, else the part of the body (a modder and the owner,
  // 2026-12-19: a click that missed a joint by a little did nothing, and the joints are hidden under the body) ----
  const rayFrom = (e: PointerEvent): THREE.Raycaster => {
    const r = renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    return ray;
  };
  /** Bones that mean the one they hang from to someone who clicks on a body: the foot, the head, the hand. */
  const Minor = /Heel$|Eye$|^Weapon|InHand/;
  const bodySeen = () => !!bodyRoot && bodyShown && !onlyChosen;
  /** The bone of the other person under the pointer, when they stand in front (boneAt sets it). */
  let overTheirs: THREE.Bone | null = null;
  /** The spot of skin boneAt took its bone from; null where a joint near the pointer won. */
  let skinAt: { at: THREE.Vector3; out: THREE.Vector3 } | null = null;
  const theirsAt = (e: PointerEvent, skin: THREE.Bone): THREE.Bone => {
    const r = renderer.domElement.getBoundingClientRect();
    let best: { bone: THREE.Bone; d: number } | null = null;
    // A hand or a foot near the pointer, as on this animation's own person; else the part clicked.
    pairMember!.root.traverse((o) => {
      if (!(o as THREE.Bone).isBone || !timeline?.isChain(o.name)) return;
      const p = o.getWorldPosition(new THREE.Vector3()).project(camera);
      const d = Math.hypot(((p.x + 1) / 2) * r.width - (e.clientX - r.left), ((1 - p.y) / 2) * r.height - (e.clientY - r.top));
      if (p.z <= 1 && d < 14 && (!best || d < best.d)) best = { bone: o as THREE.Bone, d };
    });
    if (best) {
      skinAt = null;
      return (best as { bone: THREE.Bone }).bone;
    }
    let b: THREE.Object3D = skin;
    while (Minor.test(b.name) && (b.parent as THREE.Bone | null)?.isBone) b = b.parent!;
    return b as THREE.Bone;
  };
  /**
   * The bone a click here takes, always one a clip moves: never a muscle's or a twist's helper joint. On the body it is the
   * part clicked, a hand or a foot when its joint is near; with the joints shown, or beside the body, the nearest joint.
   */
  const boneAt = (e: PointerEvent): string | null => {
    overTheirs = null;
    skinAt = null;
    const r = renderer.domElement.getBoundingClientRect();
    const ray = rayFrom(e);
    const seen = bodySeen();
    const skin = seen ? boneUnder(bodyRoot!, ray) : null;
    // The other person of a pair, when they are drawn and stand in front: their clip is edited in its own tab.
    const theirs = pairMember?.meshes.length && bodyShown ? boneUnder(pairMember.root, ray) : null;
    const covered = coveredFrom(theirs?.distance ?? null, seen, skin?.distance ?? null);
    if (covered === 0) {
      skinAt = theirs;
      overTheirs = theirsAt(e, theirs!.bone);
      return null;
    }
    let best: { name: string; d: number } | null = null;
    let chain: { name: string; d: number } | null = null;
    for (const b of framed.length ? framed : bones) {
      if (!clipBone(b.name) || (!bonesShown && Minor.test(b.name))) continue;
      const w = b.getWorldPosition(new THREE.Vector3());
      const away = w.distanceTo(camera.position);
      // A joint well behind the skin under the pointer is another part of the body.
      if (skin && away > skin.distance + 0.2) continue;
      if (away > covered) continue;
      const p = w.project(camera);
      if (p.z > 1) continue;
      const d = Math.hypot(((p.x + 1) / 2) * r.width - (e.clientX - r.left), ((1 - p.y) / 2) * r.height - (e.clientY - r.top));
      if (d < 14 && (!best || d < best.d)) best = { name: b.name, d };
      if (d < 14 && timeline?.isChain(b.name) && (!chain || d < chain.d)) chain = { name: b.name, d };
    }
    // A hand or a foot among the joints there wins over the helper joints crowded round a wrist or an ankle.
    if (chain) return (chain as { name: string }).name;
    if (best && (!skin || bonesShown)) return (best as { name: string }).name;
    skinAt = skin;
    let b: THREE.Object3D | null = skin?.bone ?? null;
    while (b && !((b as THREE.Bone).isBone && clipBone(b.name) && !Minor.test(b.name))) b = b.parent;
    return b?.name ?? null;
  };
  // Under the pointer: the joint a click would take lights up, with its name beside it.
  const hoverDot = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(3), 3)), new THREE.PointsMaterial({ color: 0xfcee0a, size: 11, sizeAttenuation: false, depthTest: false, transparent: true, opacity: 0.9 }));
  hoverDot.frustumCulled = false;
  hoverDot.renderOrder = 4;
  const hoverName = el("div", "animhover");
  hoverName.hidden = true;
  stage.appendChild(hoverName);
  let hovered: string | null = null;
  const showHover = (name: string | null, e?: PointerEvent, theirs?: THREE.Bone | null) => {
    if (theirs) name = `${theirs.name} · ${pair?.other()?.name ?? "the other person"}`;
    if (name !== hovered) {
      hovered = name;
      hoverDot.removeFromParent();
      const b = theirs ?? (name ? bones.find((x) => x.name === name) : undefined);
      if (b) b.add(hoverDot);
      hoverName.textContent = name ?? "";
      hoverName.hidden = !name;
      renderer.domElement.style.cursor = name ? "pointer" : "";
    }
    if (name && e) {
      const r = stage.getBoundingClientRect();
      hoverName.style.left = `${e.clientX - r.left + 14}px`;
      hoverName.style.top = `${e.clientY - r.top + 14}px`;
    }
  };
  /** A workspot and Eyes have nothing to grab; marking a hold's place has a cursor of its own. */
  const picks = () => !giveUp && view !== "eyes" && !source.workspot;
  let hoverAsked: PointerEvent | null = null;
  renderer.domElement.addEventListener("pointermove", (e) => {
    const first = !hoverAsked;
    hoverAsked = e;
    if (!first) return;
    requestAnimationFrame(() => {
      const at = hoverAsked;
      hoverAsked = null;
      if (!at || !picks()) return hovered ? showHover(null) : undefined;
      // Turning the view, or on the handles of a bone or of the other person.
      if (at.buttons || handles?.axis || handles?.dragging || pair?.over()) return showHover(null);
      const own = boneAt(at);
      showHover(own, at, overTheirs);
    });
  });
  renderer.domElement.addEventListener("pointerleave", () => showHover(null));
  let down: { x: number; y: number } | null = null;
  renderer.domElement.addEventListener("pointerdown", (e) => (down = e.button !== 0 || handles?.axis || pair?.over() || !picks() ? null : { x: e.clientX, y: e.clientY }));
  // A click, not a drag: it fills the Edit form's bone when the form has one, and grabs the bone for the timeline.
  renderer.domElement.addEventListener("pointerup", (e) => {
    const from = down;
    down = null;
    if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) return;
    // TL10: Ctrl+click on a joint adds it to the chosen bones, or takes it out, as in the Bones tab.
    const choosing = e.ctrlKey || e.metaKey;
    const name = boneAt(e);
    // The other person's: its position to copy (the owner, 2026-12-24: a fist put where the other's jaw is).
    if (!name && overTheirs && !choosing) {
      spot = skinAt && spotFrom(overTheirs, skinAt);
      return showTheirs(overTheirs);
    }
    if (!name) return;
    if (choosing) return toggleChosen(name);
    if (!editor) return viewOnly(name);
    const forForm = editor.wantsBone();
    const grabbing = !!timeline && !timeline.box.hidden;
    const picked = boneNamed(name);
    spot = picked && skinAt ? spotFrom(picked, skinAt) : null;
    if (forForm) editor.pickBone(name, grabbing);
    if (grabbing) timeline!.grab(name);
    else if (!forForm) source.say?.(`Press Timeline, top left, to pose ${name}`, true);
  });
  // A clip that is not the modder's own: what a click would have done, why it does not, and the way there.
  const viewNote = el("div", "animviewonly");
  viewNote.hidden = true;
  stage.appendChild(viewNote);
  let copying = false;
  const copyClip = async (button: HTMLButtonElement) => {
    if (copying) return;
    copying = true;
    button.disabled = true;
    try {
      await source.copy!.run(source.animations[current]?.name);
      viewNote.hidden = true;
    } catch (e) {
      source.say?.(e instanceof Error ? e.message : String(e));
    } finally {
      copying = false;
      button.disabled = false;
    }
  };
  const viewOnly = (name: string) => {
    showBone(name);
    const close = el("button", "animviewclose", "×");
    close.title = "Close";
    close.addEventListener("click", () => (viewNote.hidden = true));
    const text = el("span", "", source.copy?.why ?? (source.copy ? "This animation is view-only. To move its bones, edit a copy." : "This animation is view-only here: only one made in REDcode or EDGEanim can be posed."));
    const kids: HTMLElement[] = [text];
    if (source.copy && !source.copy.why) {
      const copy = el("button", "", "Edit a Copy");
      copy.title = source.copy.title;
      copy.addEventListener("click", () => void copyClip(copy));
      kids.push(copy);
    }
    viewNote.replaceChildren(...kids, close);
    viewNote.hidden = false;
  };
  if (source.copy && !source.copy.why) {
    const copy = el("button", "", "Edit a Copy");
    copy.title = source.copy.title;
    copy.addEventListener("click", () => void copyClip(copy));
    bar.prepend(copy);
  }
  // The side column's tabs (the owner, 2026-11-25): Clip, Edit and Animations, each with the column's whole height,
  // where the Make and Edit panels above the list squeezed each other and the list.
  const animPane = el("div", "animpane");
  animPane.append(el("div", "label", "Animations"), filter, list, setBox);
  const tabRow = el("div", "sidetabs");
  type SideTab = { button: HTMLButtonElement; pane: HTMLElement; shown?: () => void; left?: () => void };
  const sideTabs: SideTab[] = [];
  let currentTab: SideTab | undefined;
  const showTab = (t: SideTab) => {
    if (currentTab && currentTab !== t) currentTab.left?.();
    for (const x of sideTabs) {
      x.pane.hidden = x !== t;
      x.button.classList.toggle("on", x === t);
    }
    currentTab = t;
    const edit = !!editor && t.pane === editor.box;
    if (edit && !editOpen && editBone) showBone(editBone);
    editOpen = edit;
  };
  const addTab = (label: string, title: string, pane: HTMLElement, shown?: () => void, left?: () => void): SideTab => {
    const button = el("button", "sidetab", label) as HTMLButtonElement;
    button.title = title;
    pane.classList.add("sidepane");
    const t: SideTab = { button, pane, shown, left };
    button.addEventListener("click", () => {
      showTab(t);
      t.shown?.();
      // The pane takes the keyboard, so its keys work at once: Ctrl+C on the Bones tab copies the bones chosen
      // (EDGEweb's CP5 run, 2026-12-04: Ctrl+C straight after a click on the tab did nothing).
      if (pane.hasAttribute("tabindex")) pane.focus({ preventScroll: true });
    });
    sideTabs.push(t);
    tabRow.append(button);
    side.append(pane);
    return t;
  };
  side.append(tabRow);
  const clipTab = make
    ? addTab("Make", source.make!.why ?? "Make an animation from words with Uthana, or from a .glb, as a new animation or in place of the one shown", make.box, () => make.focus())
    : undefined;
  const editTab = editor
    ? addTab("Edit", "Edit this animation: pin a sliding foot, key a bone, lay another animation on some bones, trim, loop. The unedited animation is kept", editor.box, undefined, () => showBone(null))
    : undefined;
  // ---- the pair mode (docs/design/pair-mode.md, PM1): a second person on this clip's clock ----
  // Hold Together (PM3): the pair's holds worked into both poses after the clips have set them.
  let holding: { place: PairPlace; me: 0 | 1; holds: PairHold[] } | null = null;
  let posed: { member: PlayingMember; bodies: [PosedBody, PosedBody] } | undefined;
  const drawnBodies = (): { mine: DrawnBody; theirs: DrawnBody } | null => (pairMember ? { mine: { root: animated, space: null }, theirs: { root: pairMember.root, space: pairMember.group } } : null);
  applyHolds = () => {
    if (!holding || !pairMember) return null;
    const d = drawnBodies()!;
    // Someone else beside this clip's person (another body): their arms are given back first, else they stay as the last hold
    // left them, since the mixer does not write a value it wrote before.
    if (posed && posed.member !== pairMember) posed.bodies[0].read();
    if (posed?.member !== pairMember) posed = { member: pairMember, bodies: [new PosedBody(d.mine), new PosedBody(d.theirs)] };
    const [mine, theirs] = posed.bodies;
    const miss = holdOnScreen(holding.me === 0 ? [mine, theirs] : [theirs, mine], holding.place, holding.holds, action?.time ?? 0);
    moveDots();
    return miss;
  };
  heldNow = (bone, turning) => {
    const h = pairMember && holding?.holds.find((x) => x.by === holding!.me && x.hand === bone && (!turning || x.flat) && holdWeight(x, action?.time ?? 0) > 0.999);
    if (!h) return null;
    const said = `${bone} is held to ${h.to.toFixed(2)} s: move it in the Pair tab`;
    return { said, where: `${said}. It is held on ${pair?.other()?.name ?? "the other person"} (${h.point.name})` };
  };
  const places = new WeakMap<THREE.Object3D, HoldPoint[]>();
  if (source.pair && editInfo) {
    pair = pairPanel(source.pair, {
      scene,
      camera,
      dom: renderer.domElement,
      controls,
      seconds: () => info()?.duration ?? 0,
      state: () => viewState(),
      show: showPair,
      move: (matrix) => {
        if (!pairMember) return;
        pairMember.group.matrix.fromArray(matrix);
        pairMember.group.updateMatrixWorld(true);
      },
      hold: (p) => {
        // The arms go back to their clips before the next holds are worked in.
        if (holding && pairMember) {
          holding = { ...holding, holds: [] };
          applyHolds();
        }
        holding = p;
      },
      reach: (list) => {
        const out = list.map((h) => ({ miss: 0, at: h.from }));
        if (!holding || !pairMember || !action) return out;
        const keep = action.time;
        const was = holding;
        holding = { ...holding, holds: list };
        const times = new Set(list.flatMap((h) => Array.from({ length: 9 }, (_, i) => h.from + ((h.to - h.from) * i) / 8)));
        for (const t of times) {
          if (t > (info()?.duration ?? t)) continue;
          action.time = t;
          mixer.update(0);
          syncSet();
          applyHolds()?.forEach((m, i) => {
            if (m > out[i].miss) out[i] = { miss: m, at: t };
          });
        }
        action.time = keep;
        mixer.update(0);
        syncSet();
        holding = was;
        applyHolds();
        return out;
      },
      points: (mine) => {
        const d = drawnBodies();
        if (!d) return [];
        const body = mine ? d.mine : d.theirs;
        // Found once for a body: it does not change while it is shown.
        if (!places.has(body.root)) places.set(body.root, namedPoints(body));
        return places.get(body.root)!;
      },
      mark: (mine) =>
        new Promise<HoldPoint | null>((resolve) => {
          giveUp?.();
          source.say?.("Click the place on the body where the palm should lie. Esc gives up", true);
          const end = (p: HoldPoint | null) => {
            renderer.domElement.removeEventListener("pointerdown", down, true);
            renderer.domElement.removeEventListener("pointerup", up, true);
            window.removeEventListener("keydown", key, true);
            renderer.domElement.style.cursor = "";
            giveUp = undefined;
            if (p) source.say?.(`Marked: ${p.name}`, true);
            resolve(p);
          };
          let from: { x: number; y: number } | null = null;
          // A drag still turns the view; only a click marks.
          const down = (e: PointerEvent) => (from = e.button === 0 ? { x: e.clientX, y: e.clientY } : null);
          const up = (e: PointerEvent) => {
            const d = drawnBodies();
            if (!from || !d || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) return;
            const r = renderer.domElement.getBoundingClientRect();
            const ray = new THREE.Raycaster();
            ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
            const hit = pointUnder((mine ? d.mine : d.theirs).root, ray);
            if (hit) end(hit.point);
            else source.say?.(`That click missed ${mine ? "this animation's person" : "the other person"}: click on their body, or Esc to give up`, true);
          };
          const key = (e: KeyboardEvent) => {
            if (e.key === "Escape") end(null);
          };
          giveUp = () => end(null);
          renderer.domElement.style.cursor = "crosshair";
          renderer.domElement.addEventListener("pointerdown", down, true);
          renderer.domElement.addEventListener("pointerup", up, true);
          window.addEventListener("keydown", key, true);
        }),
      now: () => action?.time ?? 0,
      seek: (t) => {
        setPlaying(false);
        seek(t);
      },
      hide: () => {
        if (pairMember) disposeMember(pairMember);
        pairMember = undefined;
        sizeGrid();
      },
      shownSeconds: () => pairMember?.duration,
      frame: () => {
        if (view === "orbit") frame();
      },
      lanes: () => timeline?.tick(),
      busy: (text) => busy(text, "pair"),
      say: (message, plain) => source.say?.(message, plain),
    });
    addTab("Pair", "A second person beside this one, for a handshake, a throw or a counter: both on one clock, placed from each other", pair.box, undefined, () => {
      giveUp?.();
      pair!.left();
    });
    // A double-click on the other person opens their clip, to edit it. With Body off they are not there to click: a ray
    // meets hidden meshes too, and two quick clicks on a joint here would open their tab.
    renderer.domElement.addEventListener("dblclick", (e) => {
      if (view !== "orbit" || !pairMember || !bodyShown || pair!.over()) return;
      const r = renderer.domElement.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      // The bounds kept by a skinned mesh are of the pose it was first asked in: worked out again for this one.
      const fresh = (o: THREE.Object3D) => {
        const s = o as THREE.SkinnedMesh;
        if (s.isSkinnedMesh) s.boundingSphere = s.boundingBox = null as never;
      };
      pairMember.meshes.forEach(fresh);
      const theirs = ray.intersectObjects(pairMember.meshes, false)[0];
      if (!theirs) return;
      const own: THREE.Object3D[] = [];
      bodyRoot?.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) own.push(o);
      });
      own.forEach(fresh);
      const mine = ray.intersectObjects(own, false)[0];
      if (!mine || theirs.distance < mine.distance) pair!.open();
    });
  }
  const animsTab = addTab("Animations", "The animations in this file", animPane);
  // ---- the Bones tab (the owner, 2026-11-26): every bone by name, filtered; a click selects it in the view ----
  // A collapsible tree as REDcode's other trees, a filter with its clear button, and Add Clip under the list.
  const bonesPane = el("div", "animpane bonepane");
  const filterBox = el("div", "bonefilterbox");
  const boneFilter = el("input", "animfilter");
  boneFilter.type = "text";
  boneFilter.spellcheck = false;
  const filterClear = el("button", "bonefilterclear", "×");
  filterClear.title = "Clear the filter";
  filterClear.hidden = true;
  filterBox.append(boneFilter, filterClear);
  const boneList = el("div", "animlist bonelist");
  const boneTools = el("div", "toolbar bonetools");
  const addClipButton = el("button", "", "Add Clip");
  boneTools.append(addClipButton);
  // Choosing bones (TL10, agreed with the owner on 2026-12-02): a group to start from, Grow, Shrink, Children, Only, Clear.
  const chooseTools = el("div", "toolbar bonechoose");
  const toolButton = (label: string, title: string, run: () => void) => {
    const b = el("button", "", label);
    b.title = title;
    b.addEventListener("click", run);
    return b;
  };
  const GroupLabels: Record<string, string> = { leftHand: "Left hand", rightHand: "Right hand", leftFingers: "Left fingers", rightFingers: "Right fingers", leftArm: "Left arm", rightArm: "Right arm", head: "Head", upperBody: "Upper body", legs: "Legs", all: "Every bone" };
  const rigGroups = rigProfile(bones.filter((b) => b.name).map((b) => b.name)).groups;
  const groupList = el("select", "bonegroups") as HTMLSelectElement;
  groupList.title = "Choose a named group of bones to start from";
  for (const [value, label] of [["", "Group…"], ...Object.keys(rigGroups).map((g) => [g, GroupLabels[g] ?? g])]) {
    const o = el("option", "", label);
    o.value = value;
    groupList.appendChild(o);
  }
  const growButton = toolButton("Grow", "Grow: add the next ring of connected bones, the parents and children of the chosen ones", () => grow());
  const shrinkButton = toolButton("Shrink", "Shrink: take away the chosen bones at the edge, those next to a bone not chosen", () => shrink());
  const childrenButton = toolButton("Children", "Children: add every bone below the chosen ones (the hand and Children is the whole hand)", () => addChildren());
  const onlyButton = toolButton("Only", "Only: show the chosen bones alone, bold, with the body see-through. Again to see everything", () => {
    onlyChosen = !onlyChosen;
    onlyButton.classList.toggle("on", onlyChosen);
    applyOnly();
  });
  const clearButton = toolButton("Clear", "Clear: choose no bones", () => setChosen([]));
  const chosenCount = el("span", "dim bonecount", "");
  chooseTools.append(groupList, growButton, shrinkButton, childrenButton, onlyButton, clearButton, chosenCount);
  bonesPane.append(el("div", "label", "Bones"), filterBox, boneList, chooseTools, boneTools);
  type BoneNode = { bone: THREE.Bone; row: HTMLElement; toggle: HTMLElement; parent: BoneNode | null; children: BoneNode[]; depth: number };
  const boneNodes = new Map<string, BoneNode>();
  /** Bones whose children show: at first every one but the hands, so the fingers wait under them. */
  const openBones = new Set<string>();
  let markedBone: string | null = null;
  const selectBone = (name: string) => {
    // With the timeline, the bone is grabbed, handles and all; without it (a game clip), marked in the view.
    if (timeline) timeline.grab(name);
    else showBone(name);
    markBone(name);
  };
  const filterWords = () => boneFilter.value.toLowerCase().split(/\s+/).filter(Boolean);
  /** Shows the rows: while filtered, every match flat; else each bone whose parents are all open. */
  const showBoneRows = () => {
    const words = filterWords();
    for (const n of boneNodes.values()) {
      let shown: boolean;
      if (words.length) shown = words.every((w) => n.bone.name.toLowerCase().includes(w));
      else {
        shown = true;
        for (let p = n.parent; p; p = p.parent) if (!openBones.has(p.bone.name)) shown = false;
      }
      n.row.hidden = !shown;
      n.row.style.paddingLeft = `${6 + (words.length ? 0 : Math.min(n.depth, 14) * 12)}px`;
      n.toggle.textContent = words.length || !n.children.length ? "" : openBones.has(n.bone.name) ? "▾" : "▸";
    }
    filterClear.hidden = !boneFilter.value;
  };
  const fillBones = () => {
    if (boneNodes.size || !bones.length) return;
    const named = bones.filter((b) => b.name);
    boneFilter.placeholder = `Filter ${named.length.toLocaleString()} bones`;
    for (const b of named) {
      const row = el("div", "row bonerow");
      const toggle = el("span", "toggle", "");
      row.append(toggle, el("span", "name", b.name));
      row.title = `${b.name}${b.parent?.name ? `\nIn ${b.parent.name}` : ""}\nClick to select it in the view and choose it; Ctrl+click adds it to the chosen bones or takes it out, Shift+click chooses a range`;
      const parent = b.parent && boneNodes.get(b.parent.name) ? boneNodes.get(b.parent.name)! : null;
      const node: BoneNode = { bone: b, row, toggle, parent, children: [], depth: parent ? parent.depth + 1 : 0 };
      parent?.children.push(node);
      boneNodes.set(b.name, node);
      if (!/^(Left|Right)Hand$/.test(b.name)) openBones.add(b.name);
      toggle.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!node.children.length || filterWords().length) return;
        if (openBones.has(b.name)) openBones.delete(b.name);
        else openBones.add(b.name);
        showBoneRows();
      });
      row.addEventListener("click", (e) => clickBone(b.name, e));
      boneList.append(row);
    }
    showBoneRows();
    markBone(markedBone);
    for (const n of boneNodes.values()) n.row.classList.toggle("chosen", chosenNames.has(n.bone.name));
  };
  // ---- choosing bones (TL10): a click chooses one bone and grabs it, Ctrl+click adds or takes one out, Shift+click a
  // range in the tree's order; Ctrl+click on a joint in the view as Ctrl+click here ----
  const chosenNames = new Set<string>();
  let chosenAnchor: string | null = null;
  /** What was selected last (TL10, decision 11): a block on the timeline, or bones; Ctrl+C copies that. */
  let lastPick: "block" | "bones" | null = null;
  const boneByName = (n: string) => bones.find((b) => b.name === n);
  const setChosen = (names: Iterable<string>) => {
    chosenNames.clear();
    // Only the rig's own bones, which a clip moves: the body's muscle and twist helpers under them are left out
    // (Children on the right hand gave 37, 17 of them r_*_mscl_JNT; EDGEweb's CB2, 2026-12-03).
    for (const n of names) if (boneByName(n) && clipBone(n)) chosenNames.add(n);
    // In the rig's order, so a block's bones and the status read as the tree does.
    chosenBones = bones.filter((b) => b.name && chosenNames.has(b.name));
    for (const n of boneNodes.values()) n.row.classList.toggle("chosen", chosenNames.has(n.bone.name));
    chosenCount.textContent = chosenNames.size ? `${chosenNames.size} chosen` : "";
    if (chosenNames.size) lastPick = "bones";
    for (const b of [growButton, shrinkButton, childrenButton, onlyButton, clearButton]) b.disabled = chosenNames.size === 0;
    applyOnly();
    moveDots();
    timeline?.chosenChanged();
  };
  const toggleChosen = (name: string) => {
    const next = new Set(chosenNames);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    chosenAnchor = name;
    setChosen(next);
  };
  const clickBone = (name: string, e: MouseEvent) => {
    if (e.ctrlKey || e.metaKey) return toggleChosen(name);
    if (e.shiftKey && chosenAnchor) {
      const order = [...boneNodes.values()].filter((n) => !n.row.hidden).map((n) => n.bone.name);
      let a = order.indexOf(chosenAnchor);
      let z = order.indexOf(name);
      if (a >= 0 && z >= 0) {
        if (a > z) [a, z] = [z, a];
        return setChosen([...chosenNames, ...order.slice(a, z + 1)]);
      }
    }
    chosenAnchor = name;
    setChosen([name]);
    selectBone(name);
  };
  /**
   * How far a weapon slot stands from its hand in metres, when the shown clip keeps it away from the hand; undefined
   * when it is in the hand, or no slot. Some game clips park it (action_hook_punch 1.9 m off, a swim 7 m; the owner's
   * stray dot, 2026-12-16), and motion copied with it would carry a held item there.
   */
  const strayedSlot = (n: string): number | undefined => {
    if (!/^Weapon(Left|Right)$/.test(n)) return undefined;
    const b = boneByName(n);
    if (!b?.parent) return undefined;
    const away = b.getWorldPosition(new THREE.Vector3()).distanceTo(b.parent.getWorldPosition(new THREE.Vector3()));
    return away > 0.25 ? away : undefined;
  };
  /** A bone's parent and children that are bones of the rig, but a weapon slot away from its hand. */
  const neighbours = (n: string): string[] => {
    const b = boneByName(n);
    if (!b) return [];
    // The rig's own bones only: a helper joint, which cannot be chosen, would make every bone it hangs from an edge
    // for Shrink (EDGEweb's CB-R1: Shrink took 12 bones of the hand, not the wrist alone).
    const up = b.parent && (b.parent as THREE.Bone).isBone && b.parent.name && clipBone(b.parent.name) ? [b.parent.name] : [];
    return [...up, ...b.children.filter((c) => (c as THREE.Bone).isBone && c.name && clipBone(c.name) && strayedSlot(c.name) === undefined).map((c) => c.name)];
  };
  const grow = () => setChosen([...chosenNames, ...[...chosenNames].flatMap(neighbours)]);
  const shrink = () => setChosen([...chosenNames].filter((n) => neighbours(n).every((m) => chosenNames.has(m))));
  const addChildren = () => {
    const out = new Set(chosenNames);
    const left: string[] = [];
    for (const n of chosenNames)
      boneByName(n)?.traverse((o) => {
        if (!(o as THREE.Bone).isBone || !o.name || out.has(o.name)) return;
        const away = strayedSlot(o.name);
        if (away === undefined) out.add(o.name);
        else left.push(`${o.name} left out: this animation keeps the weapon slot ${away.toFixed(1)} m from the hand. Ctrl+click it in the list to add it`);
      });
    setChosen(out);
    if (left.length) source.say?.(left.join(". "), true);
  };
  groupList.addEventListener("change", () => {
    const g = rigGroups[groupList.value];
    groupList.value = "";
    if (g) setChosen(g);
  });
  setChosen([]);

  // ---- copy and paste across clips (TL10; docs/design/animation-timeline.md, Copy and paste, decisions 11 to 13) ----
  // What was selected last decides what Ctrl+C takes: a block on the timeline, else the chosen bones' pose at the time
  // marker, or their motion over the range. The host keeps the copy, so it can be pasted on another clip's timeline.
  let localCopy: AnimCopy | null = null;
  const madeName = () => (editInfo && info()?.name === editInfo.clip ? editInfo.clip : undefined);
  const bonesText = (names: string[]) => (names.length === 1 ? names[0] : `${names[0]} and ${names.length - 1} more`);
  const copyNow = () => {
    const block = timeline?.selectedBlock() ?? null;
    const names = chosenBones.map((b) => b.name);
    const clip = info()?.name ?? "this animation";
    let c: AnimCopy;
    if (block && (lastPick === "block" || !names.length)) {
      const what = block.step === "anim" ? `clip${block.clip && block.clip !== "base" ? ` of ${sourceName(block.clip)}` : ""}` : block.step;
      c = { kind: "block", block, made: editInfo?.clip ?? clip, label: `Copied: the ${what}, ${(block.length ?? 0).toFixed(2)} s, from ${clip}` };
      if (block.step === "anim" && block.length === undefined) c.label = `Copied: the ${what}, from ${clip}`;
    } else if (names.length && range) {
      const made = madeName();
      c = {
        kind: "motion",
        clip,
        from: range.from,
        length: Math.round((range.to - range.from) * 1000) / 1000,
        bones: names,
        label: `Copied: the motion of ${bonesText(names)}, ${range.from.toFixed(2)} to ${range.to.toFixed(2)} s, from ${clip}`,
        ...(made ? { source: { made } } : {}),
      };
    } else if (names.length) {
      const turns: Record<string, number[]> = {};
      for (const b of chosenBones) turns[b.name] = b.quaternion.toArray().map((v) => Math.round(v * 1e6) / 1e6);
      c = { kind: "pose", turns, label: `Copied: a pose of ${bonesText(names)}, at ${(action?.time ?? 0).toFixed(2)} s, from ${clip}` };
    } else return source.say?.("Nothing to copy: select a clip on the timeline, or choose bones in the Bones tab (with I and O for a range, their motion)");
    localCopy = c;
    source.say?.(c.label, true);
    source.clipboard?.put(c).catch((e) => source.say?.(`The copy stays in this tab: ${e instanceof Error ? e.message : String(e)}`));
  };
  const pasteNow = async () => {
    if (!timeline) return source.say?.("Paste goes on an animation's timeline: open one from your project, then Ctrl+V there");
    const c = (source.clipboard ? await source.clipboard.get().catch(() => null) : null) ?? localCopy;
    if (!c) return source.say?.("Nothing copied yet: select a clip or choose bones, then Ctrl+C");
    // Bones are matched by name; those this rig lacks are left out and named (decision 13).
    const here = (n: string) => !!boneByName(n) && clipBone(n);
    // A pasted block stays inside the clip; when it was cut to fit, say so and how to make room.
    const cutText = (cut: number | undefined) => (cut === undefined ? "" : ` Cut to ${cut.toFixed(2)} s to end with the animation: drag the end marker (▼) later, then the clip's edge, for the rest.`);
    const missingText = (gone: string[]) => (gone.length ? ` ${gone.length} bone${gone.length === 1 ? "" : "s"} not on this rig, left out: ${gone.slice(0, 4).join(", ")}${gone.length > 4 ? ", …" : ""}.` : "");
    if (c.kind === "pose") {
      const turns = Object.fromEntries(Object.entries(c.turns).filter(([n]) => here(n)));
      const gone = Object.keys(c.turns).filter((n) => !here(n));
      if (!Object.keys(turns).length) return source.say?.(`None of the copied bones is on this rig.${missingText(gone)}`);
      timeline.pastePose(turns);
      return source.say?.(`Pasted a pose of ${bonesText(Object.keys(turns))}, held a second from the time marker with a blend in and out: drag its ends to cover any stretch.${missingText(gone)}`, !gone.length);
    }
    if (c.kind === "motion") {
      if (!c.source) return source.say?.("This copy names no animation to play: copy it again");
      const bones = c.bones.filter(here);
      const gone = c.bones.filter((n) => !here(n));
      if (!bones.length) return source.say?.(`None of the copied bones is on this rig.${missingText(gone)}`);
      const cut = timeline.pasteMotion(c.source, c.from, c.length, bones);
      return source.say?.(`Pasted the motion of ${bonesText(bones)} from ${c.clip}, ${c.length.toFixed(2)} s, on a new track at the time marker.${cutText(cut)}${missingText(gone)}`, !gone.length && cut === undefined);
    }
    // A block: from another made clip, its "base" is that clip, as applied.
    const b = JSON.parse(JSON.stringify(c.block)) as Block;
    const self = editInfo?.clip === c.made;
    if (!self && b.step === "anim" && (!b.clip || b.clip === "base")) b.clip = { made: c.made };
    let gone: string[] = [];
    if (!self && b.step === "anim" && b.bones) {
      gone = b.bones.filter((n) => !here(n));
      b.bones = b.bones.filter(here);
      if (!b.bones.length) return source.say?.(`None of the clip's bones is on this rig.${missingText(gone)}`);
    }
    if (!self && b.step === "move") {
      const on = "ik" in b.on ? [b.on.ik] : "bones" in b.on ? b.on.bones : [];
      gone = on.filter((n) => !here(n));
      if (gone.length) return source.say?.(`This move turns bones this rig lacks, so it was not pasted.${missingText(gone)} Copy those bones' pose or motion instead`);
    }
    const cut = timeline.pasteBlock(b);
    source.say?.(`Pasted the ${b.step === "anim" ? "clip" : b.step} at the time marker.${cutText(cut)}${missingText(gone)}`, !gone.length && cut === undefined);
  };
  /** Ctrl+C and Ctrl+V where the timeline does not take them (a game clip's tab, the Bones tab): true when taken. */
  const copyKeys = (e: KeyboardEvent): boolean => {
    const t = e.target as HTMLElement | null;
    if (!(e.ctrlKey || e.metaKey) || e.altKey || t?.closest("input, textarea, select")) return false;
    const k = e.key.toLowerCase();
    if (k !== "c" && k !== "v") return false;
    e.preventDefault();
    if (k === "c") copyNow();
    else void pasteNow();
    return true;
  };
  // The Bones tab takes the keyboard on a click in its list, so Ctrl+C there copies the bones just chosen.
  bonesPane.tabIndex = -1;
  boneList.addEventListener("click", () => bonesPane.focus({ preventScroll: true }));
  bonesPane.addEventListener("keydown", (e) => {
    if (copyKeys(e)) return;
    const t = e.target as HTMLElement | null;
    if (e.ctrlKey || e.metaKey || e.altKey || t?.closest("input, textarea, select")) return;
    if (e.code === "KeyI" || e.code === "KeyO") {
      e.preventDefault();
      markRange(e.code === "KeyI" ? "in" : "out");
    }
  });

  markBone = (name) => {
    markedBone = name;
    // The bone selected in the view: its parents opened so its row shows, lit and in sight.
    const node = name ? boneNodes.get(name) : undefined;
    let opened = false;
    for (let p = node?.parent; p; p = p.parent)
      if (!openBones.has(p.bone.name)) {
        openBones.add(p.bone.name);
        opened = true;
      }
    if (opened) showBoneRows();
    for (const n of boneNodes.values()) n.row.classList.toggle("selected", n.bone.name === name);
    if (node && !bonesPane.hidden) node.row.scrollIntoView({ block: "nearest" });
    showAddClip();
  };
  boneFilter.addEventListener("input", showBoneRows);
  filterClear.addEventListener("click", () => {
    boneFilter.value = "";
    showBoneRows();
    boneFilter.focus();
  });
  boneFilter.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && boneFilter.value) {
      boneFilter.value = "";
      showBoneRows();
    }
  });
  // Add Clip: a short move and its blend for the selected bone, on the selected track at the time marker; greyed, with
  // why in its tooltip, when there is no room there (a later step may splice it in; the owner, 2026-11-26).
  const showAddClip = () => {
    if (!timeline) {
      addClipButton.disabled = true;
      addClipButton.title = "Add Clip works on an animation with a timeline";
      return;
    }
    const room = timeline.addClipRoom(markedBone);
    addClipButton.disabled = !room.ok;
    addClipButton.title = room.ok ? `Add Clip: a short move for ${markedBone} and a blend after it, on the selected track at the time marker` : room.why;
  };
  addClipButton.addEventListener("click", () => {
    if (timeline && markedBone) timeline.addClip(markedBone);
    showAddClip();
  });
  timeline?.onDraw(() => {
    if (!bonesPane.hidden) showAddClip();
  });
  addTab("Bones", "Every bone of the rig by name, with a filter: a click selects it in the view", bonesPane, () => {
    fillBones();
    showAddClip();
    boneFilter.focus();
  });
  tabRow.hidden = sideTabs.length < 2;
  // A clip just rebuilt from the Edit panel opens on Edit, where the modder left it, and an edited clip too, since its
  // steps are what it is about; a made clip's own tab opens on Clip, its words and how it was made.
  showTab(editTab && (editInfo?.open || editInfo?.edited || editInfo?.draft) ? editTab : clipTab && source.make?.from && !source.make.why ? clipTab : animsTab);
  /** Each row's clip by index (a workspot's sequence or random list has none), and the words its filter matches. */
  const rowClip: (number | undefined)[] = [];
  const rowWords: string[] = [];
  /** A workspot's rows: kind, clip, indented by depth; a row without a clip only shows the tree. */
  const workspotRow = (w: WorkspotSource["rows"][number]) => {
    const row = el("div", "part animrow");
    row.style.paddingLeft = `${6 + w.depth * 12}px`;
    const kind = el("span", "dim", w.kind);
    kind.style.marginRight = "6px";
    const a = w.index !== undefined ? source.animations[w.index] : undefined;
    row.append(kind, el("span", "name", w.label || (w.detail ?? "")));
    if (a) row.append(el("span", "size", seconds(a.duration)));
    row.title = [`${w.kind}${w.label ? `: ${w.label}` : ""}`, w.detail ?? "", a ? seconds(a.duration) : ""].filter(Boolean).join("\n");
    if (w.index !== undefined) {
      const i = w.index;
      row.addEventListener("click", () => {
        // Play Through's "n of 17" goes too (EDGEweb's W4: it stayed while one clip played alone).
        if (throughAt >= 0) source.say?.(`Plays ${source.animations[i]?.name ?? "this animation"} alone`, true);
        throughAt = -1;
        void pick(i);
      });
    } else row.style.cursor = "default";
    rowClip.push(w.index);
    rowWords.push(`${w.kind} ${w.label} ${w.detail ?? ""}`.toLowerCase());
    return row;
  };
  const rows: HTMLElement[] = source.workspot ? source.workspot.rows.map(workspotRow) : source.animations.map((a, i) => {
    const row = el("div", "part animrow");
    const fps = fpsOf(a);
    row.append(el("span", "name", a.name), el("span", "size", seconds(a.duration)));
    row.title = `${a.name}\n${seconds(a.duration)}, ${a.frames.toLocaleString()} frames${fps ? `, ${fps} fps` : ""}`;
    row.addEventListener("click", () => void pick(i));
    rowClip.push(i);
    rowWords.push(a.name.toLowerCase());
    // Use in Timeline: this clip onto the made clip being edited in another tab (docs/design/animation-timeline.md).
    if (source.useInTimeline) {
      const use = el("button", "animuse", "Use");
      use.title = "Use in Timeline: put this animation on the timeline of the one you are editing in another tab, at its time marker, on a new track";
      use.addEventListener("click", (e) => {
        e.stopPropagation();
        source.useInTimeline!(a.name).then(
          (r) => source.say?.(`${a.name} is on ${(r as { to?: string })?.to ?? "the timeline"}'s timeline`),
          (err) => source.say?.(err instanceof Error ? err.message : String(err)),
        );
      });
      row.append(use);
    }
    return row;
  });
  list.append(...rows);
  filter.addEventListener("input", () => {
    const words = filter.value.toLowerCase().split(/\s+/).filter(Boolean);
    rows.forEach((r, k) => (r.hidden = !words.every((w) => rowWords[k].includes(w))));
  });

  /**
   * Goes to an animation: asks the host for its keys unless they are here, then plays it, from at when
   * given. sameClip: the same animation again (root motion switched), so a playing set goes on.
   */
  async function pick(index: number, at?: number, sameClip = false): Promise<void> {
    const a = source.animations[index];
    if (!a) return;
    const mine = ++asking;
    if (!sameClip) {
      stopSet();
      void refreshSet(a.name);
    }
    rows.forEach((r, k) => r.classList.toggle("selected", rowClip[k] === index));
    rows.find((r, k) => rowClip[k] === index && !r.hidden)?.scrollIntoView({ block: "nearest" });
    current = index;
    make?.refresh();
    if (stillSaid) source.say?.("", true);
    stillSaid = false;
    time.textContent = "Loading…";
    let clip = clips.get(index);
    if (!clip) {
      // Read, and on V fitted: some seconds the first time.
      time.replaceChildren(el("span", "makespin"), document.createTextNode(" Getting the animation ready…"));
      try {
        const parsed = await loader.parseAsync(await source.clip(index, rootMotion), "");
        clip = parsed.animations[0];
        if (!clip) throw new Error("the export holds no keys for it");
        asGameShowsCamera(clip);
        // The file's length, not the last key's time: a still channel has one key, at any time.
        if (a.duration > 0) clip.duration = a.duration;
      } catch (e) {
        if (mine === asking) busy(null);
        if (mine === asking) time.textContent = `Could not read it: ${e instanceof Error ? e.message : String(e)}`;
        return;
      }
      clips.set(index, clip);
      if (clips.size > 8) {
        const oldest = clips.keys().next().value as number;
        if (oldest !== current) {
          mixer.uncacheClip(clips.get(oldest)!);
          clips.delete(oldest);
        }
      }
    }
    if (mine !== asking) return;
    busy(null);
    action?.stop();
    ended = false;
    action = mixer.clipAction(clip);
    action.reset();
    action.clampWhenFinished = true;
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    action.play();
    scrub.max = String(a.duration || 1);
    scrub.value = "0";
    // A clip of a frame or two is a pose: looped, it would flicker (or seem to run backwards, as each
    // screen frame lands just short of the last), so it opens paused.
    const pose = a.duration < 0.1;
    const wasPlaying = (at === undefined || playing) && !pose;
    setPlaying(wasPlaying);
    if (at !== undefined) action.time = Math.min(at, a.duration);
    mixer.update(0);
    syncSet();
    moveDots();
    follow();
    showTime();
    // A timeline running over a skeleton that stands still looks broken (the owner, 2026-12-16, on a car): say why.
    // Not for a person's made animation, which starts as a still figure to pose: Root motion shows nothing more there.
    if (!pose && !(editInfo && headJoint) && throughAt < 0 && !clipMoves(clip)) {
      stillSaid = true;
      source.say?.(
        a.rootMotion && !rootMotion
          ? "No bone moves in this animation: it carries the whole rig. Turn on Root motion to see it"
          : "Nothing moves in this animation: it holds one pose",
        true,
      );
    }
    // The first animation shown fits the view to itself; later picks keep the camera where it is.
    if (fitted !== true) {
      const gridOnly = fitted === "grid";
      fitted = true;
      frame(gridOnly);
    }
    // The timeline's changes not applied yet play on this clip. They are worked out while the clip is read, and a clip
    // read last (after a save it is exported again) put the applied one back over them, with the timeline still saying
    // it played as changed (the owner, 2026-12-24: the Camera track did nothing after Ctrl+S).
    if (timelinePlays && a.name === editInfo?.clip) {
      previewFrames(timelinePlays);
      if (at !== undefined && at > a.duration) seek(at);
    } else previewDuration = undefined;
  }
  /** Whether the view is fitted yet; "grid": built again after Apply, so only the floor grid is fitted, not the camera. */
  let fitted: boolean | "grid" = false;

  // ---- the synced set (A3) ---------------------------------------------------------------------
  /** The picked clip's set as the host listed it, which members are checked, and each one's last placing. */
  let setMembers: SetMemberInfo[] = [];
  let setClip = "";
  let setWhy = "";
  const chosen = new Set<number>();
  const placing = new Map<number, SetPlace>();
  let setBusy = "";
  let setAsking = 0;
  /** Play the set once the picked clip's set is listed (REDcodeApi.openAnimation's set). */
  let wantSet = !!source.playSet;

  const colourOf = (i: number) => MemberColours[(setMembers.slice(0, i).filter((m) => !m.self).length) % MemberColours.length];
  const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;

  async function refreshSet(clip: string): Promise<void> {
    const mine = ++setAsking;
    setMembers = [];
    setClip = clip;
    setWhy = "";
    chosen.clear();
    placing.clear();
    renderSetBox();
    if (!source.set || !clip.toLowerCase().startsWith("synced__")) return;
    try {
      const r = await source.set.list(clip);
      if (mine !== setAsking) return;
      setMembers = r.members;
      setWhy = r.why ?? "";
      setMembers.forEach((m, i) => {
        if (!m.self && m.active) chosen.add(i);
      });
    } catch (e) {
      if (mine !== setAsking) return;
      setWhy = e instanceof Error ? e.message : String(e);
    }
    renderSetBox();
    if (wantSet) {
      wantSet = false;
      if (setMembers.some((m) => !m.self)) void playSet();
    }
  }

  function renderSetBox(): void {
    const others = setMembers.filter((m) => !m.self);
    setBox.hidden = others.length === 0 && !setWhy;
    if (setBox.hidden) return;
    const moment = setClip.split("__").slice(1, -1).join("__");
    const head = el("div", "label", "Synced set");
    head.title = moment;
    const rowsOut: HTMLElement[] = [];
    setMembers.forEach((m, i) => {
      const row = el("div", `setrow${m.self ? " self" : ""}`);
      const swatch = el("span", "swatch");
      swatch.style.background = m.self ? cssColourHex("--vscode-textLink-foreground", "#19f3ff") : hex(colourOf(i));
      const name = el("span", "name", m.role);
      const file = el("span", "dim", m.self ? "this file" : m.name.replace(/\.anims$/i, ""));
      row.title = `${m.clip}\n${m.file}\n${m.rig ? `Rig ${m.rig}` : "No rig named"}${m.alternatives ? `\nOne of ${m.alternatives + 1} files for ${m.role}: one shows at a time` : ""}`;
      if (!m.self) {
        const box = el("input");
        box.type = "checkbox";
        box.checked = chosen.has(i);
        box.disabled = !!setBusy;
        box.title = m.alternatives ? `Show this ${m.role} (the others for ${m.role} go)` : `Show ${m.role}`;
        box.addEventListener("change", () => {
          if (box.checked) {
            // One file per role: the player's male and female files are alternatives.
            setMembers.forEach((o, j) => {
              if (j !== i && !o.self && o.role.toLowerCase() === m.role.toLowerCase()) chosen.delete(j);
            });
            chosen.add(i);
          } else chosen.delete(i);
          if (playingSet.length > 0) void playSet();
          else renderSetBox();
        });
        row.append(box);
      }
      row.append(swatch, name, file);
      const p = placing.get(i);
      if (p && !m.self) {
        const state = el("span", "dim why", p.matrix ? (p.ambiguous ? "placed, unsure" : "placed") : "not placed");
        state.title = p.matrix ? `From ${p.from}${p.spread !== null ? `; it stays within ${p.spread.toFixed(3)} m over the animation` : ""}${p.ambiguous ? ". Another member fits that track as well, so the two may be swapped" : ""}` : (p.problem ?? "");
        row.append(state);
      }
      rowsOut.push(row);
    });
    const button = el("button", playingSet.length > 0 ? "on" : "", setBusy || (playingSet.length > 0 ? "Stop the Set" : "Play the Set"));
    button.title = playingSet.length > 0 ? "Show this animation alone again" : "Play every checked member on one clock, each where the sync tracks put it, with root motion on";
    button.disabled = !!setBusy || (playingSet.length === 0 && chosen.size === 0);
    button.addEventListener("click", () => {
      if (playingSet.length > 0) {
        stopSet();
        frame();
      } else void playSet();
    });
    const out: HTMLElement[] = [head, ...rowsOut];
    if (others.length > 0) out.push(button);
    if (setWhy) out.push(el("div", "dim setnote", setWhy));
    setBox.replaceChildren(...out);
  }

  function cssColourHex(name: string, fallback: string): string {
    return `#${cssColour(name, fallback).getHexString()}`;
  }

  /** Places the checked members and plays them with this clip, replacing a set already playing. */
  async function playSet(): Promise<void> {
    if (!source.set || setBusy) return;
    const clip = setClip;
    const include = [...chosen];
    setBusy = "Placing…";
    renderSetBox();
    try {
      if (!rootMotion) await applyRootMotion(true);
      const places = await source.set.place(clip, include);
      if (clip !== setClip) return;
      placing.clear();
      for (const p of places) placing.set(p.index, p);
      const loaded: PlayingMember[] = [];
      for (const p of places) {
        const m = setMembers[p.index];
        if (!m || m.self || !p.matrix) continue;
        setBusy = `Loading ${m.role}…`;
        renderSetBox();
        loaded.push(await loadMember(p.index, p.matrix));
        if (clip !== setClip) {
          loaded.forEach(disposeMember);
          return;
        }
      }
      stopSet();
      playingSet = loaded;
      showBones(bonesShown);
      syncSet();
      frame();
      const missing = places.filter((p) => !p.matrix && !setMembers[p.index]?.self).map((p) => setMembers[p.index]?.role);
      if (missing.length) source.say?.(`Not placed: ${missing.join(", ")}. Hover them in the set for why.`);
    } catch (e) {
      setWhy = e instanceof Error ? e.message : String(e);
      source.say?.(setWhy);
    } finally {
      setBusy = "";
      renderSetBox();
    }
  }

  async function loadMember(index: number, matrix: number[]): Promise<PlayingMember> {
    const data = await source.set!.member(index);
    return buildMember(data, matrix, { index, colour: colourOf(index), name: setMembers[index]?.role ?? "", duration: setMembers[index]?.duration });
  }

  /** The pair's other person drawn: with a body (or for the first time) built, else their clip put on the one drawn. */
  async function showPair(person: PairPerson, matrix: number[]): Promise<void> {
    if (!person.body && pairMember) {
      const clip = (await loader.parseAsync(person.glb, "")).animations[0];
      if (!clip) throw new Error("the animation holds no keys");
      asGameShowsCamera(clip);
      const m = pairMember;
      if (!m) return;
      m.mixer.stopAllAction();
      m.mixer.uncacheClip(m.action.getClip());
      m.action = m.mixer.clipAction(clip);
      m.action.setLoop(THREE.LoopOnce, 1);
      m.action.clampWhenFinished = true;
      m.action.play();
      m.duration = clip.duration;
      m.group.matrix.fromArray(matrix);
      m.group.updateMatrixWorld(true);
    } else {
      const made = await buildMember({ skeleton: person.glb, clip: person.glb, body: person.body }, matrix, { index: -1, colour: MemberColours[0], name: person.name });
      if (person.deform && person.body) {
        const own = new Set<string>();
        (await loader.parseAsync(person.glb, "")).scene.traverse((o) => {
          if ((o as THREE.Bone).isBone) own.add(o.name);
        });
        try {
          made.deformer = createDeformer(made.root, person.deform, own);
        } catch (e) {
          console.log("deformation graph failed", e instanceof Error ? e.message : String(e));
        }
      }
      if (pairMember) disposeMember(pairMember);
      pairMember = made;
      sizeGrid();
    }
    syncSet();
  }

  async function buildMember(data: { skeleton: ArrayBuffer; clip: ArrayBuffer; body?: BodyData }, matrix: number[], who: { index: number; colour: number; name: string; duration?: number }): Promise<PlayingMember> {
    const { index, colour } = who;
    const material = new THREE.MeshStandardMaterial({ color: new THREE.Color(colour).lerp(new THREE.Color(0x9aa3b5), 0.55), roughness: 0.75, metalness: 0 });
    const skeleton = (await loader.parseAsync(data.skeleton, "")).scene;
    let memberBody: THREE.Object3D | undefined;
    if (data.body) {
      try {
        memberBody = await bodyScene(loader, data.body);
      } catch {
        memberBody = undefined;
      }
    }
    const meshes: THREE.Object3D[] = [];
    const shells: THREE.Object3D[] = [];
    memberBody?.traverse((o) => (o as THREE.Mesh).isMesh && isEyeShell(o) && shells.push(o));
    shells.forEach((o) => o.removeFromParent());
    memberBody?.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = isEye(mesh) ? eyeMaterial : material;
      mesh.frustumCulled = false;
      mesh.visible = bodyShown;
      meshes.push(mesh);
    });
    const memberRoot = memberBody ?? skeleton;
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    group.matrix.fromArray(matrix);
    group.add(memberRoot);
    scene.add(group);
    group.updateMatrixWorld(true);
    const memberBones: THREE.Bone[] = [];
    memberRoot.traverse((o) => {
      if ((o as THREE.Bone).isBone) memberBones.push(o as THREE.Bone);
    });
    const memberLines = new THREE.SkeletonHelper(memberRoot);
    (memberLines.material as THREE.LineBasicMaterial).vertexColors = false;
    (memberLines.material as THREE.LineBasicMaterial).color = new THREE.Color(colour);
    memberLines.visible = bonesShown || meshes.length === 0;
    scene.add(memberLines);
    const clip = (await loader.parseAsync(data.clip, "")).animations[0];
    if (!clip) throw new Error(`${who.name}: the export holds no keys for it`);
    asGameShowsCamera(clip);
    const memberMixer = new THREE.AnimationMixer(memberRoot);
    const memberAction = memberMixer.clipAction(clip);
    memberAction.setLoop(THREE.LoopOnce, 1);
    memberAction.clampWhenFinished = true;
    memberAction.play();
    const framedBones = memberBones.filter((b) => !HelperJoints.has(b.name.toLowerCase()));
    return { index, group, mixer: memberMixer, action: memberAction, duration: who.duration ?? clip.duration, framed: framedBones.length ? framedBones : memberBones, lines: memberLines, meshes, material, root: memberRoot };
  }

  function disposeMember(m: PlayingMember): void {
    m.mixer.stopAllAction();
    scene.remove(m.group);
    scene.remove(m.lines);
    m.lines.dispose();
    m.material.dispose();
    m.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }

  function stopSet(): void {
    if (playingSet.length === 0) return;
    playingSet.forEach(disposeMember);
    playingSet = [];
    sizeGrid();
    renderSetBox();
  }

  function viewState(): AnimsViewState {
    return {
      clip: info()?.name,
      time: action?.time ?? 0,
      speed,
      // In Eyes and in the Action Camera's view the orbit camera kept aside is the one to come back to.
      camera: (view !== "orbit" && orbitKept ? orbitKept.position : camera.position).toArray(),
      target: (view !== "orbit" && orbitKept ? orbitKept.target : controls.target).toArray(),
      view,
      fov: eyeFov,
      panes: views?.state(),
    };
  }

  const showAnimation = (name: string, options?: { playSet?: boolean }) => {
    const index = source.animations.findIndex((a) => a.name.toLowerCase() === name.toLowerCase());
    if (index < 0) {
      source.say?.(`This file has no animation named ${name}`);
      return;
    }
    filter.value = "";
    rows.forEach((r) => (r.hidden = false));
    if (options?.playSet) {
      if (index === current && setMembers.length > 0) {
        void playSet();
        return;
      }
      wantSet = true;
    }
    void pick(index);
  };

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
  const clock = new THREE.Clock();
  const tick = () => {
    if (!running) return;
    // At most a tenth of a second at once, so coming back to a hidden tab does not skip ahead.
    const delta = Math.min(clock.getDelta(), 0.1);
    if (playing && action) {
      mixer.update(delta * speed);
      syncSet();
      moveDots();
      follow();
      showTime();
    }
    applyHolds();
    if (deformer && deformOn) deformer.update();
    if (pairMember?.deformer && deformOn) pairMember.deformer.update();
    placeItems();
    placeEyeMarker();
    placeHandles();
    // The other person went, or came back on another body: the bone read is no longer in the view.
    if (theirBone && !pairMember?.root.getObjectById(theirBone.id)) showTheirs(null);
    showPlace();
    if (view === "eyes") placeEyes();
    else if (view === "shot") placeShot();
    else controls.update();
    // The other views first: the canvas keeps the main one's picture.
    const marked = eyeHelper.visible;
    views?.draw();
    eyeHelper.visible = eyeRay.visible = marked;
    lighting.update(camera);
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  };
  tick();

  const kept = source.restore;
  const backIndex = kept?.clip ? source.animations.findIndex((a) => a.name === kept!.clip) : -1;
  if (kept && backIndex >= 0) {
    // Built again after an edit: the same clip, paused at the same moment, from the same camera and speed. The floor
    // grid is fitted to the clip again, as when the tab opened (EDGEweb, 2026-12-07: right after Apply the grid sat
    // larger and elsewhere, about 1% of the picture, until a reopen).
    fitted = "grid";
    speed = kept.speed;
    speedPick.value = String(kept.speed);
    camera.position.fromArray(kept.camera);
    controls.target.fromArray(kept.target);
    controls.update();
    void pick(backIndex, kept.time);
    // Built again (after Apply): the same view, and the same field of view in Eyes.
    if (kept.fov) {
      eyeFov = kept.fov;
      fovBox.value = String(eyeFov);
    }
    if (kept.view && kept.view !== "orbit") setView(kept.view);
  } else if (source.initial && source.animations.some((a) => a.name.toLowerCase() === source.initial!.toLowerCase())) showAnimation(source.initial);
  else if (!source.initial && editInfo && source.animations.some((a) => a.name === editInfo.clip)) {
    // A made clip's set can hold its loop too (<name>_loop, first): it opens on the clip itself, which its timeline edits.
    showAnimation(editInfo.clip);
  } else {
    if (source.initial) source.say?.(`This file has no animation named ${source.initial}`);
    // A workspot opens on its walk's first clip: its entry, not a reaction's idle.
    if (source.animations.length > 0) void pick(source.workspot?.through[0] ?? 0);
  }
  if (source.animations.length === 0) busy(null);
  // The pair's other person comes after the clip itself; the first time, the view is fitted to both.
  void pair?.refresh(!kept);

  return {
    dispose: () => {
      running = false;
      document.removeEventListener("keydown", onPageKey);
      timeline?.dispose();
      handles?.dispose();
      stopSet();
      pair?.dispose();
      if (pairMember) disposeMember(pairMember);
      pairMember = undefined;
      observer.disconnect();
      views?.dispose();
      controls.dispose();
      mixer.stopAllAction();
      lighting.dispose();
      renderer.dispose();
      dotGeometry.dispose();
      dotMaterial.dispose();
      bodyMaterial.dispose();
      eyeMaterial.dispose();
      bodyRoot?.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      lines.dispose();
      grid.dispose();
    },
    refreshMaterials: () => undefined,
    showAnimation,
    makeStage: (stage, detail) => make?.stage(stage, detail),
    addGameClip: (set, clip) => {
      if (!timeline) return;
      timeline.box.hidden = false;
      timeline.addAnimation({ game: { set, clip } });
    },
    state: viewState,
    pairChanged: () => void pair?.refresh(),
    goTo: (s) => {
      const i = source.animations.findIndex((a) => a.name === s.clip);
      setView("orbit");
      camera.position.fromArray(s.camera);
      controls.target.fromArray(s.target);
      controls.update();
      setPlaying(false);
      if (i < 0 || i === current) seek(s.time);
      else void pick(i, s.time);
    },
  };
}

/**
 * The Make panel (AT2): words for Uthana, or a .glb, made into a new clip in the project or in place of the clip
 * shown. The host does the work and opens the clip it made.
 */
function makePanel(api: MakeApi, shown: () => string | undefined): { box: HTMLElement; refresh: () => void; stage: (stage: string, detail?: string) => void; focus: () => void } {
  const box = el("div", "animmake");
  box.hidden = true;
  box.append(el("div", "label", "Make an Animation"));
  // The clip picked in the list, in the accent colour: what Replace acts on.
  const target = el("div", "maketarget", "");
  if (api.why) {
    box.append(el("div", "dim", api.why));
    return { box, refresh: () => undefined, stage: () => undefined, focus: () => undefined };
  }
  const prompt = el("textarea", "makeprompt");
  prompt.rows = 3;
  prompt.placeholder = "What it shows, such as: a man stands relaxed, raises his right hand and waves hello, then lowers it. Say what the feet do when they move; REDcode asks Uthana for feet that respect the ground (lifting, stepping, running and jumping are fine; floating and sliding are not)";
  prompt.spellcheck = true;

  const length = el("select");
  length.title = "How long, in seconds";
  const model = el("select");
  model.title = "Uthana's model and its price";
  for (const m of MakeModels) {
    const o = el("option", "", `${m.label}, $${m.perSecond.toFixed(m.perSecond < 0.1 ? 3 : 2)}/s`);
    o.value = m.id;
    model.appendChild(o);
  }
  const fillLengths = () => {
    const m = MakeModels.find((x) => x.id === model.value) ?? MakeModels[0];
    const keep = Number(length.value) || 5;
    length.replaceChildren();
    for (let s = m.min; s <= 10; s++) {
      const o = el("option", "", `${s} s`);
      o.value = String(s);
      if (s === Math.max(keep, m.min)) o.selected = true;
      length.appendChild(o);
    }
  };
  fillLengths();
  const check = (label: string, title: string, on: boolean) => {
    const wrap = el("label", "makecheck");
    const input = el("input");
    input.type = "checkbox";
    input.checked = on;
    wrap.title = title;
    wrap.append(input, document.createTextNode(` ${label}`));
    return { wrap, input };
  };
  const inPlace = check("In place", "No travel across the floor: workspots in the game apply no root motion. Off keeps the travel (untried in the game)", true);
  const upperBody = check("Upper body only", "The legs held still (Uthana's torso only), for arm and upper body motions such as a wave or a phone. Off, the whole body moves, with feet that respect the ground", false);
  const asWritten = check("As written", "Send the words as they are; otherwise Uthana rewrites them into a motion description first", false);
  const name = el("input", "makename");
  name.type = "text";
  name.placeholder = "Name: from the words";
  name.spellcheck = false;
  name.title = "The new animation's name: lowercase letters, digits and _";
  // Where the clip goes, as two choices in sight (a dropdown hid Replace: AT2's hand test).
  const goesName = `goesto${Math.random().toString(36).slice(2)}`;
  const choice = (label: string, title: string, on: boolean) => {
    const wrap = el("label", "makecheck");
    const input = el("input");
    input.type = "radio";
    input.name = goesName;
    input.checked = on;
    wrap.title = title;
    const text = el("span", "", label);
    wrap.append(input, document.createTextNode(" "), text);
    return { wrap, input, text };
  };
  const asNew = choice("New Animation", "A new animation, in its own set in the project", true);
  const asReplace = choice("Replace Animation", "In place of the animation picked in the list", false);
  const replacingNow = () => asReplace.input.checked;
  // Who a new clip is for: NPC clips do not play on V, nor V's on NPCs (REDnode #47's test), so each is made on
  // its own skeleton. One motion serves either: a V clip is made on the NPC rig and given V's control bones.
  const forRig = el("select");
  forRig.title = "Who the new animation is for: an NPC on the base man's or woman's rig, or V. A replacement stays on the set's own rig";
  for (const r of api.rigs ?? []) {
    const o = el("option", "", `For ${r.label}`);
    o.value = r.id;
    forRig.appendChild(o);
  }
  if (api.rig && (api.rigs ?? []).some((r) => r.id === api.rig)) forRig.value = api.rig;
  forRig.hidden = !(api.rigs ?? []).length;

  const generate = el("button", "on", "Generate");
  const fromGlb = el("button", "", "From a GLB…");
  fromGlb.title = "A .glb with an animation already on the game's rig (from Blender, say), through the same fit";
  const status = el("div", "dim makestatus", "");
  // While a make runs: how far along (a bar through the stages) and how long so far, in the button.
  const bar = el("div", "makebar");
  const barFill = el("div", "makebarfill");
  bar.appendChild(barFill);
  bar.hidden = true;
  const row = (...kids: HTMLElement[]) => {
    const r = el("div", "makerow");
    r.append(...kids);
    return r;
  };
  // A made clip's own tab: how it was made, and its words ready for another go.
  const from = api.from;
  const madeLine = from ? el("div", "dim makefrom", madeFromText(from)) : undefined;
  if (from && typeof from.prompt === "string") {
    prompt.value = from.prompt;
    if (typeof from.model === "string" && MakeModels.some((m) => m.id === from.model)) model.value = from.model;
    fillLengths();
    if (typeof from.length === "number") length.value = String(from.length);
    upperBody.input.checked = from.upperBodyOnly === true;
    if (typeof from.inPlace === "boolean") inPlace.input.checked = from.inPlace;
  }
  box.append(target);
  if (madeLine) box.append(madeLine);
  box.append(prompt, row(model, length, inPlace.wrap, upperBody.wrap, asWritten.wrap), row(asNew.wrap, asReplace.wrap), row(forRig, name), row(generate, fromGlb), bar, status);
  const inputs: (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement)[] = [prompt, model, length, inPlace.input, upperBody.input, asWritten.input, name, forRig, asNew.input, asReplace.input, generate, fromGlb];

  /** A make is running: every input stays off until it ends. */
  let busy = false;
  const price = () => {
    const m = MakeModels.find((x) => x.id === model.value) ?? MakeModels[0];
    return Math.round(m.perSecond * Number(length.value) * 100) / 100;
  };
  const refresh = () => {
    const clip = shown();
    target.textContent = api.made ?? clip ?? "";
    target.title = api.made ? "Replace makes this animation again, keeping its name and id" : clip ? `Replace puts the new motion in place of this animation${api.game ? ", in a copy of this game set in the project" : ""}` : "";
    asReplace.wrap.title = api.made ? `Make ${api.made} again, keeping its name and id` : clip ? `In place of ${clip}${api.game ? ", in a copy of this game set in the project" : ""}` : "Pick an animation in the list first";
    if (!busy) asReplace.input.disabled = !clip && !api.made;
    if (asReplace.input.disabled && asReplace.input.checked) asNew.input.checked = true;
    generate.textContent = `Generate, $${price().toFixed(2)}`;
    generate.title = "Uthana makes the motion from the words; it charges only a finished job";
    const replacing = replacingNow();
    if (!busy) {
      name.disabled = replacing;
      forRig.disabled = replacing;
    }
  };
  model.addEventListener("change", () => {
    fillLengths();
    refresh();
  });
  length.addEventListener("change", refresh);
  asNew.input.addEventListener("change", refresh);
  asReplace.input.addEventListener("change", refresh);
  refresh();

  let started = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  let busyButton: HTMLButtonElement = generate;
  let busyShort = "Starting";
  const elapsed = () => {
    const s = Math.floor((Date.now() - started) / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  const drawBusy = () => {
    const spin = el("span", "makespin");
    busyButton.replaceChildren(spin, document.createTextNode(` ${busyShort}… ${elapsed()}`));
  };
  /** Busy: every input off (so nothing changes under the make), a spinner and the time in the button, the bar. */
  const setBusy = (on: boolean, button: HTMLButtonElement, what: string) => {
    busy = on;
    for (const i of inputs) i.disabled = on;
    box.classList.toggle("busy", on);
    if (on) {
      busyButton = button;
      busyButton.title = what;
      started = Date.now();
      busyShort = MakeSteps[0][1];
      barFill.style.width = "0%";
      bar.hidden = false;
      drawBusy();
      timer = setInterval(drawBusy, 1000);
    } else {
      clearInterval(timer);
      timer = undefined;
      bar.hidden = true;
      fromGlb.textContent = "From a GLB…";
      fromGlb.title = "A .glb with an animation already on the game's rig (from Blender, say), through the same fit";
      refresh();
    }
  };
  const run = async (action: "generate" | "glb") => {
    if (busy) return;
    if (action === "generate" && !prompt.value.trim()) {
      status.textContent = "Say what the animation shows first.";
      prompt.focus();
      return;
    }
    setBusy(true, action === "generate" ? generate : fromGlb, action === "generate" ? "Generating" : "Making the animation from the .glb");
    status.textContent = action === "generate" ? "Starting…" : "Pick the .glb…";
    try {
      const replacing = replacingNow();
      const r = await api.run({
        action,
        ...(action === "generate" ? { prompt: prompt.value.trim(), length: Number(length.value), model: model.value, asWritten: asWritten.input.checked } : {}),
        inPlace: inPlace.input.checked,
        upperBodyOnly: upperBody.input.checked,
        ...(name.value.trim() && !replacing ? { name: name.value.trim() } : {}),
        ...(replacing ? { replace: api.made ?? shown() } : forRig.hidden ? {} : { for: forRig.value }),
      });
      // A name is for one clip: the next make names its own unless one is typed again.
      name.value = "";
      status.textContent = `Made ${r.clip}${r.cost !== undefined ? ` ($${r.cost.toFixed(2)})` : ""} in ${r.set}.${r.notes.length ? ` ${r.notes.join(" ")}` : ""}`;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      status.textContent = /cancel/i.test(message) ? "" : `Not made: ${message}`;
    } finally {
      setBusy(false, generate, "");
      // refresh() does not turn the name back on while replacing; the rest come back as they were.
    }
  };
  generate.addEventListener("click", () => void run("generate"));
  fromGlb.addEventListener("click", () => void run("glb"));
  return {
    box,
    refresh,
    stage: (stage, detail) => {
      if (!busy) return;
      status.textContent = MakeStages[stage] ?? `${stage}${detail ? ` ${detail}` : ""}`;
      const at = MakeSteps.findIndex(([s]) => s === stage);
      if (at >= 0) {
        busyShort = MakeSteps[at][1];
        barFill.style.width = `${Math.round(((at + 1) / MakeSteps.length) * 100)}%`;
        drawBusy();
      }
    },
    focus: () => prompt.focus(),
  };
}
