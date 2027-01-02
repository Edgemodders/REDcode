// The sector view (docs/design/sector-view.md): a .streamingsector in 3D, read-only, in the CR2W editor's
// sector mode, drawn by @edgemodders/world-view's page half. The host streams the meshes over as they are
// exported (sectorMesh), with markers for things with no mesh; a click on a thing selects its node data
// entry, which the Properties view follows, and Show in Tree goes to it. Materials (docs/design/sector-materials.md):
// By material colours each copy by the materials its appearance names, and the Materials switch draws the
// picked thing with its own materials, EDGEmat's when it is installed. Selection (docs/design/sector-selection.md):
// Ctrl+click, Shift+drag and Volume select many, listed on the right, the current one followed by the panel.
// Scripts (docs/design/sector-scripts.md): the host's menu runs a script on every node or the selection, and
// the selection it makes comes back here.

import * as THREE from "three";
import {
  createWorldView,
  overlayColour,
  overlayItemId,
  overlayItemOf,
  isMeshFile,
  type CameraMove,
  type GameCamera,
  type GamePoint,
  type Overlay,
  type OverlayChange,
  type OverlayItem,
  type PageAppearance,
  type PageMarker,
  type PagePlacement,
  type WorldView,
  type HandledItem,
  type HandleEvent,
  type HandleMode,
} from "../../../packages/world-view/src/page";
import { cssColour, el, iconButton, lightControls, sideSplitter, type LightSettings } from "./viewerKit";
import { disposeLive, renderedMaterial, setLiveUniforms, watchShaderErrors, type RenderedMaps } from "./renderedMaterial";
import { createMeshLooks, plainPart, texturesInto, type RenderedLook } from "./meshLooks";
import { createToolPanel, type PickedNow } from "./toolPanel";
import type { PageSelect, SectorActionsMessage, SectorSectionMessage } from "../src/sectorTools";

/** The selected list's icons, drawn on a 16 px grid (see iconButton). */
const Icons = {
  back: "path M10 3 5 8 10 13",
  forward: "path M6 3 11 8 6 13",
  frame: "path M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4",
  isolate: "rect 2.5 2.5 11 11 dashed|circle 8 8 2.5 filled",
  add: "rect 2.5 2.5 11 11|path M8 5v6M5 8h6",
  copy: "rect 5.5 5.5 8 8|path M3 10.5V3.5a1 1 0 0 1 1-1h6.5",
  clear: "path M4 4l8 8M12 4l-8 8",
  again: "path M13 8a5 5 0 1 1-1.6-3.7M13 2v3h-3",
  open: "path M9 2.5h4.5V7M13.5 2.5 7.5 8.5M12 9.5v3.5a.5.5 0 0 1-.5.5h-8a.5.5 0 0 1-.5-.5v-8a.5.5 0 0 1 .5-.5H7",
  // A selected row's own buttons (the owner, 2026-11-24: their words covered the row).
  flyTo: "circle 8 8 4.5|path M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3",
  tree: "path M3 3.5h3M4.5 3.5v9M4.5 8h3M4.5 12.5h3|rect 8.5 6.5 5 3|rect 8.5 11 5 3",
  only: "path M2.5 3h11l-4.25 5v5l-2.5 1.2V8Z",
  mesh: "path M8 1.8 13.5 4.9v6.2L8 14.2l-5.5-3.1V4.9Z|path M2.5 4.9 8 8l5.5-3.1M8 8v6.2",
  material: "circle 8 8 5.5|path M5.2 6.4a3.2 3.2 0 0 1 2.6-1.9",
  // All Copies: one behind another behind another.
  copies: "rect 2 2 7 7|path M11 4.5h.5v7h-7V11M13.5 7v6.5H7",
  // Show in Game: a screen with a play mark.
  game: "rect 1.5 3 13 9|path M6.5 5.5v4l3.5-2Z|path M5.5 14h5",
};

/** What the host sends while a sector loads. */
export type SectorMessage =
  | { type: "sectorMesh"; mesh: string; data: string; placements: PagePlacement[] }
  | { type: "sectorMarkers"; sector: string; markers: PageMarker[] }
  | { type: "sectorUnload"; sector: string }
  | { type: "sectorProgress"; phase?: "reading" | "exporting"; done: number; total: number; etaMs?: number; current?: string; cached?: boolean }
  | { type: "sectorDone"; skipped: { id: string; why: string; helper?: boolean }[]; sectors: string[] }
  | { type: "sectorScript"; state: "running" | "done" | "applied"; name: string; done?: number; total?: number; note?: string; selected?: number[] | null; selectedIds?: string[] | null; line?: string }
  | { type: "sectorOverlapQuery"; query: OverlapQuery }
  | { type: "sectorOverlapLayer"; layer: OverlapLayer }
  | { type: "sectorOverlapProgress"; done: number; total: number }
  | { type: "sectorOverlapDone"; count: number; error?: string }
  | { type: "sectorToolMesh"; mesh: string; data?: string; error?: string }
  | ToolOverlay
  | { type: "sectorOverlayChange"; id: string; change: OverlayChange & { unsaved?: boolean } }
  | { type: "sectorOverlayGone"; id: string }
  | SectorActionsMessage
  | SectorSectionMessage
  | ({ type: "sectorAsk"; ask: number } & ToolAsk)
  | { type: "sectorAskEnd"; ask: number };

/** One question of a tool's (src/sectorTools.ts, PageAsk). */
export interface ToolAsk {
  camera?: true;
  show?: ToolTarget;
  selection?: true;
  select?: { things: PageSelect[]; add: boolean };
  sectors?: { box: GameBox; ghost: boolean };
  place?: { hint?: string; name: string };
  /** What of an overlay did not come into the view, once all that can has. */
  problems?: { overlay: string };
}

/** Another tool's overlay (REDcode issue #35; src/sectorTools.ts sends them): id is "<tool>/<overlay>", name the tool's own. */
export interface ToolOverlay {
  type: "sectorOverlay";
  id: string;
  tool: string;
  name: string;
  overlay: Overlay & { unsaved?: boolean };
}

/** Where a tool asks the camera to go (src/sectorTools.ts, PageTarget). */
export type ToolTarget =
  | { position: GamePoint; radius?: number }
  | { overlay: string; item?: string; select?: boolean }
  | { entry: number; position?: GamePoint; select?: boolean }
  | { camera: { position: GamePoint; yaw: number; pitch?: number } };

/** What a pick tells the tools: a thing of a sector's, or an overlay's item (overlay is the page's id). */
export type ToolThing =
  | { kind: "node"; sector: string; entry: number; copy?: number; mesh?: string; appearance?: string; class?: string; part?: number; material?: string }
  | { kind: "item"; overlay: string; item: string };

type GameBox = { min: number[]; max: number[] };

/** A thing in a match (the package's OverlapThing): game axes, Z up. */
export interface OverlapThing {
  entry: number;
  class: string;
  role: "detail" | "proxy" | "helper" | "unknown";
  resource?: string;
  box: GameBox;
  byPosition?: boolean;
  group?: boolean;
}

/** A sector whose things reach into the opened one (docs/design/sector-layers.md, sector-overlaps.md O1). */
export interface OverlapLayer {
  path: string;
  kind: string;
  level: number;
  group: "neighbours" | "levels" | "interiors" | "exteriors" | "global" | "other";
  reach: number;
  byPosition: number;
  variants: number;
  replaces: boolean;
  distance: number;
  /** Why it is listed: its first things that matched, each with the opened sector's thing it meets (null: the area). */
  matches: { thing: OverlapThing; meets: OverlapThing | null }[];
  leftOut: number;
  /** The project has its own copy, which is the one drawn. */
  project?: boolean;
}

/** The search as the host ran it (the package's OverlapQuery), for Copy Diagnostics. */
export interface OverlapQuery {
  sector: string;
  scope: "sector" | "area";
  area?: GameBox;
  margin: number;
  helpers: boolean;
  proxies: boolean;
  footprint: number;
  things: { total: number; boxes: number; byPosition: number; leftOut: number };
  leftOut: { entry: number; class: string; resource?: string; why: string }[];
  box: GameBox | null;
  candidates: number;
  via: "streaming" | "index";
}

/** The Overlaps tab's settings, sent with each search. */
export interface OverlapSettings {
  margin: number;
  helpers: boolean;
  proxies: boolean;
  /** Area: the box in the game's axes; null for the whole sector. */
  area: GameBox | null;
}

export interface SectorSource {
  /** The opened sector's game path. */
  sector: string;
  /** Asks the host to load the sector, with the coarser sectors over it or not; messages follow. */
  load(coarser: boolean): Promise<void>;
  /** A thing was picked: its node data entry in this sector's tree, or null for another sector's or nothing. */
  picked(path: string | null): void;
  /** Show in Tree: the tree at that path. copy: the copy of an instanced mesh it came from, for the entry's list of copies to mark. */
  showInTree(path: string, copy?: number): void;
  /** The entry or entries to select at first (REDcodeApi.openSector's select). */
  /** Node data entries; an instanced mesh's copy as "<entry>.<copy>". */
  select?: SectorPick;
  /** Where this tab was left (onPlace), for a window reload or a new view of the saved file; select wins over it. */
  restore?: SectorPlace;
  /** The camera, the selection or Materials changed: kept with the tab. */
  onPlace?(place: SectorPlace): void;
  /** A drawn mesh's appearances, each with the material it names per submesh. */
  meshInfo?(mesh: string): Promise<PageAppearance[]>;
  /** A mesh with its materials, for the picked thing: the .glb as base64, and EDGEmat's maps by material name when it is there. */
  render?(mesh: string, appearance?: string): Promise<RenderedThing>;
  /** The picked mesh's buttons. */
  action?(action: "openInEdgemat" | "openMesh" | "addMesh", mesh: string, appearance?: string): Promise<unknown>;
  /** The selected list's Add Meshes to Project: the host asks once for all of them. */
  addMeshes?(meshes: string[]): Promise<unknown>;
  /** The selected list's Copy: the text goes to the clipboard. */
  copy?(text: string): Promise<unknown>;
  /** The side panel's width in pixels, kept for the window as the mesh and animation views keep it; none for the default. */
  sideWidth?: number;
  onSideWidth?(width: number | undefined): void;
  /** The light kept for the window (REDcode issue #31), and where a change goes to be kept. */
  light?: Partial<LightSettings>;
  onLight?: (settings: LightSettings) => void;
  /** The ghosted layers' tint as #rrggbb, the modder's own (kept for every window); dark red without one. */
  ghostTint?: string;
  /** A tint chosen in the Overlaps tab, to keep; null when it went back to the default. */
  onGhostTint?: (hex: string | null) => void;
  /** A line for REDcode's output channel, such as a live material's shader error (REDcode #43). */
  log?: (line: string) => void;
  say?(message: string): void;
  /** The Scripts button: the host's menu, given the selected node data entries of this sector, and the whole selection by id (layers' things too). */
  scripts?(entries: number[], ids?: string[]): Promise<unknown>;
  /** The picked panel's Links (docs/design/sector-layers.md, L3): a thing's definition, placements, inner record and files. */
  links?(sector: string, entry: number): Promise<LinksInfo>;
  /** Show My Ad: an ad of the project's for one screen (docs/design/ad-editor.md, AD5). */
  showAd?(sector: string, entry: number): Promise<unknown>;
  /** A layer's thing in its own sector's tab, picked there. */
  openAt?(sector: string, entry: number, copy?: number): Promise<unknown>;
  /** A file a thing uses, opened in REDcode. */
  openFile?(path: string): Promise<unknown>;
  /** Find Every Copy: the host lists every sector of the game that places a mesh, nearest first from the thing it is asked on. */
  findCopies?(mesh: string, sector?: string, entry?: number, copy?: number): Promise<unknown>;
  /** Stop: ends the running script. */
  stopScript?(): Promise<unknown>;
  /** The Overlaps tab: the host finds the sectors whose things reach in, and sends them as it finds them. A new search stops the last. */
  overlaps?(settings?: OverlapSettings): Promise<unknown>;
  /** Build World Index, from the Overlaps tab's own line: the host asks, builds and shows its progress; answers when it ends. */
  buildWorldIndex?(): Promise<unknown>;
  /**
   * The layers turned on (Ghost or Shown), by game path: the host loads them beside the opened sector. full: of
   * those, the ones to draw whole; the rest draw only the things that matched (sector-overlaps.md, O2).
   */
  layers?(paths: string[], full?: string[]): Promise<unknown>;
  /** A layer's Open: its sector in its own tab. */
  openSector?(path: string): Promise<unknown>;
  /** Show in Game: EDGEbuilder's camera to a sector's node data entry ("focus"), or the pick sent along to it ("select"). */
  showInGame?(sector: string, entry: number, how: "focus" | "select"): Promise<unknown>;
  /** Other tools in the view (docs/design/sector-plugins.md): their overlays as they stand, and what goes back to them. */
  tools?: {
    overlays: ToolOverlay[];
    /** Their buttons and sections as they stand. */
    panels: (SectorActionsMessage | SectorSectionMessage)[];
    /** One of their buttons was pressed: on the picked thing, with what else is selected, or on the bar. */
    act(tool: string, action: string, thing: ToolThing | null, things: ToolThing[], left: ToolThing[]): void;
    /** A row or a button of a tool's section. */
    use(tool: string, row?: string, button?: string): void;
    /** A mesh's materials in one appearance, from a changed copy when a file is given. */
    look(mesh: string, appearance: string, file?: string): Promise<RenderedLook>;
    picked(thing: ToolThing | null): void;
    /** How many things are selected, a moment after it changed. */
    selected(count: number): void;
    /** Their items as the modder drags them by their handles. */
    moved(phase: HandleEvent["phase"], mode: HandleMode, items: HandledItem[]): void;
    /** The meshes their items draw that are not here: each comes back as sectorToolMesh. */
    meshes(meshes: string[]): void;
    shown(overlay: string, on: boolean): void;
    answer(ask: number, value: unknown, error?: string): void;
  };
  /** The Properties tab: what the selected node data entries, and the nodes they name, share. */
  props?(entries: number[]): Promise<PropsInfo>;
  /** Sets one property on every selected entry or node; the host asks first. */
  setProp?(entries: number[], target: "entry" | "node", property: string, value: unknown): Promise<unknown>;
}

/** What the host reads of a thing for the Links row (src/sectorNodes.ts, entryLinks). */
export interface LinksInfo {
  entry: number;
  type: string;
  node: number;
  nodePath: string;
  placements: number[];
  inner?: { index: number; path: string; type: string };
  files: string[];
  /** An instanced mesh's copies: the tree path of the node's transforms, and this entry's range of them. */
  copies?: { path: string; from: number; count: number };
  /** The thing is the opened sector's: its tree is this tab's. */
  opened: boolean;
  /** It is an ad screen: what it shows, in words. */
  ad?: string;
}

/** A property every selected thing has (src/sectorProps.ts). */
export interface PropRowInfo {
  name: string;
  type: string;
  value: unknown;
  mixed: boolean;
  enumValues?: string[];
}

export interface PropsInfo {
  entries: number;
  nodes: number;
  entryType: string;
  nodeTypes: string[];
  entryProps: PropRowInfo[];
  nodeProps: PropRowInfo[];
  game: boolean;
}

/** Things to select by node data entry; with flyTo, the camera goes to the first of them, not back to show them all. */
export type SectorPick = number | (number | string)[] | string | { entries: (number | string)[]; flyTo: true };

export interface SectorView {
  receive(m: SectorMessage): void;
  /**
   * Selects a node data entry of this sector, or several, and frames them. Quiet: the pick is not sent back as
   * a selection, for a tree elsewhere that chose it and stays on its own deeper path (the tree in its own tab).
   */
  selectEntry(entry: SectorPick, options?: { quiet?: boolean }): void;
  /** An undo or redo of the document: a script's "changed here" line no longer holds. */
  undone?(): void;
  /** The document changed (an undo, a redo, another page's edit): the Properties tab reads it again when shown. */
  refreshProps?(): void;
  dispose(): void;
  /** EDGEmat changed a material: the picked thing is drawn again when it shows that mesh (or when no mesh is named). */
  refreshMaterials(change?: { mesh?: string; uniforms?: Record<string, Record<string, number | number[]>> }): void;
}


/** Where a sector view stands: what its tab goes back to after a window reload. */
export interface SectorPlace {
  position: number[];
  target: number[];
  /** The selected things' ids, and the current one. */
  ids: string[];
  current: string | null;
  materials: boolean;
}

/** More things than this selected are not kept: the state is written with every change. */
const KeptIds = 500;

export interface RenderedThing {
  data: string;
  appearance?: string;
  chunkMaterials: string[];
  edgemat: boolean;
  /** Drawn from the mesh's copy on EDGEmat's Desk (M2). */
  desk?: boolean;
  maps?: Record<string, RenderedMaps>;
  mapsError?: string;
}

const b64 = (s: string) => {
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
};

const seconds = (ms: number) => (ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60000)} min`);

/** When the sector view last took Ctrl+A: the page's text selected just after it is VS Code's Select All, undone. */
let selectAllAt = -Infinity;
document.addEventListener("selectionchange", () => {
  if (performance.now() - selectAllAt < 1000 && !document.getSelection()?.isCollapsed) document.getSelection()?.removeAllRanges();
});

export async function mountSector(container: HTMLElement, source: SectorSource): Promise<SectorView> {
  container.replaceChildren();
  container.classList.add("meshview");
  const bar = el("div", "toolbar");
  const stage = el("div", "meshstage");
  const canvas = el("canvas", "sectorcanvas");
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.display = "block";
  stage.appendChild(canvas);
  // A thin bar over the top of the view while anything loads: moving while sectors are read, filling while meshes export.
  const loadBar = el("div", "loadbar");
  const loadFill = el("div", "fill");
  loadBar.appendChild(loadFill);
  loadBar.hidden = true;
  stage.appendChild(loadBar);
  // What a drag does, and what a tool waits for, over the view: in the row under it, its length would move the view.
  const over = el("div", "stagehint");
  over.hidden = true;
  stage.appendChild(over);
  let overTimer: ReturnType<typeof setTimeout> | undefined;
  const sayOver = (text: string, ms?: number) => {
    clearTimeout(overTimer);
    over.textContent = text;
    over.hidden = !text;
    if (text && ms) overTimer = setTimeout(() => sayOver(""), ms);
  };
  const info = el("div", "toolbar sectorinfo");
  const camBar = el("div", "toolbar camerabar");
  const camHelp = el("div", "toolbar camerahelp dim");
  camHelp.hidden = true;
  // The selected list on the right, always there (showing it only when something is selected would move the view under the cursor).
  const side = el("div", "meshside sectorside");
  const body = el("div", "meshbody");
  body.append(stage, side);
  const drawer = sideSplitter(body, side, { view: "sector", name: "Selections", width: source.sideWidth, onWidth: source.onSideWidth });
  container.append(bar, camBar, camHelp, body, info);

  const view: WorldView = createWorldView(canvas, {
    background: cssColour("--vscode-editor-background", "#0d1017"),
    accent: cssColour("--vscode-textLink-foreground", "#19f3ff"),
    // A file viewer shows the whole file at first; Streamed shows what the game would draw from the camera.
    culling: "none",
    light: source.light,
  });
  watchShaderErrors(view.renderer, source.log ?? ((line) => console.warn(line)));

  // ---- the toolbar ----
  const button = (label: string, title: string, on?: boolean) => {
    const b = el("button", on ? "on" : "", label);
    b.title = title;
    return b;
  };
  const fit = button("Frame", "Fit the view to the sector, or to the thing picked");
  const coarser = button("Coarser levels", "Also draw the coarser sectors over this one: from above, they hold what is far. Level 0 is only the near layer");
  const culling = button("Streamed", "Show each thing only where the game would from the camera: within its streaming distance, and by its hide distances (a stand-in mesh for distance goes when the camera is close); off, everything shows");
  const colour = el("select");
  colour.title = "Colour each mesh, or each material name";
  for (const [v, l] of [["mesh", "By mesh"], ["material", "By material"]]) {
    const o = el("option", "", l);
    o.value = v;
    colour.appendChild(o);
  }
  const markerButton = button("Markers", "Show the opened sector's things that have no mesh: entities, decals, lights, collision, sound and AI spots", true);
  // The far view's stand-in meshes (docs/design/sector-overlaps.md, O3); not there in a sector without any.
  const proxies = el("select");
  proxies.title = "The stand-in meshes the game draws from far away, in place of the detail: show them, show them see-through (a click goes through them to what is inside), or leave them out";
  const proxyOptions = new Map((["shown", "ghost", "hidden"] as const).map((v) => [v, el("option")]));
  for (const [v, o] of proxyOptions) {
    o.value = v;
    proxies.appendChild(o);
  }
  proxies.hidden = true;
  const realButton = button("Materials", "Draw the picked thing with its materials, rendered by EDGEmat when it is installed, else by REDcode with EDGEmat's renderer");
  realButton.hidden = !source.render;
  const volumeButton = button("Volume", "Select with a box in the world: drag on the ground for its base, move the mouse for its height, and click. Its handles resize it, the round one above moves it; again to take it away");
  const touchingButton = button("Touching", "Boxes also take what only touches them, such as roads and walls whose middle is far off; off, a thing's middle must be inside");
  const scriptsButton = button("Scripts", "Run a script on every node or on the selection: find nodes, select them, change values. New Script, Edit, Debug");
  scriptsButton.hidden = !source.scripts;
  /** Other tools' buttons (docs/design/sector-plugins.md, P4). */
  const toolBar = el("span", "toolbarbuttons");
  const stats = el("span", "dim mono", "");
  bar.append(fit, coarser, culling, proxies, markerButton, colour, realButton, volumeButton, touchingButton, scriptsButton, toolBar, ...lightControls(view.lighting, source.onLight), stats);
  const progress = el("span", "dim", "Reading the sector…");
  const pickedLine = el("span", "mono", "");
  const pickedMeta = el("span", "dim mono", "");
  const pickedPart = el("span", "dim mono", "");
  const realNote = el("span", "dim", "");
  const hint = el("span", "dim", "");
  const scriptLine = el("span", "dim", "");
  const toTree = button("Show in Tree", "Go to this node data entry in the tree");
  toTree.hidden = true;
  const toGame = button("Show in Game", "Fly EDGEbuilder's camera to this thing in the running game, with Edit on. Needs REDnode and EDGEbuilder in the game");
  toGame.hidden = true;
  // The Links row (docs/design/sector-layers.md, part 3): what the picked thing is made of and where else it stands.
  const linksRow = el("div", "sectorlinks");
  linksRow.hidden = true;
  /** Other tools' buttons for the picked thing. */
  const toolPicked = el("div", "sectorlinks");
  toolPicked.hidden = true;
  const openMesh = button("View in 3D", "Open this thing's mesh on its own in the 3D view, on the appearance it has here");
  const toEdgemat = button("Open in EDGEmat", "Put the mesh on EDGEmat's Desk at this node's appearance, to choose or make another material");
  const addMesh = button("Add Mesh to Project", "Copy the mesh into the project. A change to it shows everywhere the game uses this mesh, not only here");
  const everyCopy = button("Find Every Copy", "List every sector of the game that places this mesh, nearest first, from the world index");
  const meshButtons = [openMesh, toEdgemat, addMesh, ...(source.findCopies ? [everyCopy] : [])];
  for (const b of meshButtons) b.hidden = true;
  // A tool's item that can be moved here: what its handles do (docs/design/sector-plugins.md, P3).
  const handleRow = el("span", "camgroup");
  handleRow.hidden = true;
  const handleButtons = new Map<HandleMode, HTMLButtonElement>(
    ([["move", "Move", "Handles to move it along the world's axes: blue is up"], ["turn", "Turn", "Handles to turn it"], ["scale", "Scale", "Handles to make it larger or smaller"]] as const).map(([mode, label, title]) => [mode, button(label, `${title}. Ctrl: in steps. Esc: back to where it was. Again to put the handles away`)]),
  );
  handleRow.append(...handleButtons.values());
  info.append(progress, hint, scriptLine, pickedLine, pickedMeta, pickedPart, handleRow, toTree, toGame, ...meshButtons, realNote, toolPicked, linksRow);

  // ---- the camera's row: each move while its button is held (Shift faster, Ctrl slower), as the keys do ----
  const group = (label: string, ...items: HTMLElement[]) => {
    const g = el("span", "camgroup");
    g.append(el("span", "dim", label), ...items);
    return g;
  };
  const moveButton = (label: string, title: string, move: CameraMove) => {
    const b = button(label, title);
    b.classList.add("cam");
    const stop = () => view.hold(move, false);
    b.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      view.hold(move, true, { fast: e.shiftKey, slow: e.ctrlKey });
      try {
        b.setPointerCapture(e.pointerId);
      } catch {
        // No such pointer (a pen gone, a scripted event): pointerup still ends the move.
      }
    });
    b.addEventListener("pointerup", stop);
    b.addEventListener("pointercancel", stop);
    b.addEventListener("lostpointercapture", stop);
    return b;
  };
  const speedValue = el("span", "mono", "×1.0");
  const showSpeed = (s: number) => (speedValue.textContent = `×${s < 1 ? s.toFixed(2) : s.toFixed(1)}`);
  view.onFlySpeed(showSpeed);
  const slower = button("−", "Fly slower (or the wheel, with the right button held)");
  const faster = button("+", "Fly faster (or the wheel, with the right button held)");
  slower.addEventListener("click", () => (view.flySpeed = view.flySpeed * 0.8));
  faster.addEventListener("click", () => (view.flySpeed = view.flySpeed * 1.25));
  const topView = button("Top", "Look down on the sector, or on the thing picked, from above");
  const resetView = button("Reset", "Back to the view the sector opened with");
  const helpButton = button("?", "The mouse and keys");
  topView.addEventListener("click", () => view.flyTo(picked ? [picked] : undefined, "top"));
  resetView.addEventListener("click", () => view.flyTo(undefined, "start"));
  helpButton.addEventListener("click", () => {
    camHelp.hidden = !camHelp.hidden;
    helpButton.classList.toggle("on", !camHelp.hidden);
  });
  camHelp.textContent =
    "Left drag: orbit. Right drag: look round, and fly with W A S D, Q down, E up. Middle drag, or Ctrl with the left: pan. " +
    "Wheel: closer to the cursor; with the right button held, the fly speed. Shift: faster, Ctrl: slower. F: frame the picked thing. Double-click: fly to a thing. " +
    "Click: select one. Ctrl+click: add or take out. Shift+drag: select in a box on the screen. Volume: a box in the world. Esc: select nothing. Ctrl+A: select all (click in the view first).";
  camBar.append(
    group("Zoom", moveButton("+", "Closer to what the camera orbits", "zoomIn"), moveButton("−", "Further from what the camera orbits", "zoomOut")),
    group(
      "Move",
      moveButton("Forward", "Fly where the camera looks (W)", "forward"),
      moveButton("Back", "Fly back (S)", "back"),
      moveButton("◀", "Strafe left (A)", "left"),
      moveButton("▶", "Strafe right (D)", "right"),
    ),
    group("Pan", moveButton("▲", "Pan up the screen", "panUp"), moveButton("▼", "Pan down the screen", "panDown")),
    group("Height", moveButton("Up", "Straight up (E)", "up"), moveButton("Down", "Straight down (Q)", "down")),
    group("Orbit", moveButton("⟲", "Turn round what the camera orbits", "orbitLeft"), moveButton("⟳", "Turn round the other way", "orbitRight")),
    group("Speed", slower, speedValue, faster),
    topView,
    resetView,
    helpButton,
  );

  let picked: string | null = null;
  /** What each placement draws, from the host's meshes: for the picked panel and its buttons. */
  const drawnAs = new Map<string, { mesh: string; appearance?: string; hide?: { near?: number; far?: number }; class?: string }>();
  /** When the game shows a thing, from its hide distances: " · hidden closer than 54 m, farther than 320 m". */
  const hideText = (hide?: { near?: number; far?: number }) => {
    const parts = [hide?.near !== undefined ? `closer than ${Math.round(hide.near)} m` : "", hide?.far !== undefined ? `farther than ${Math.round(hide.far)} m` : ""].filter((x) => x);
    return parts.length ? ` · hidden ${parts.join(", ")}` : "";
  };
  const markerOf = new Map<string, PageMarker>();
  /** The meshes drawn so far, by game path in lower case, for By material. */
  const drawnMeshes = new Map<string, string>();
  const infos = new Map<string, Promise<PageAppearance[]>>();
  /** The ones read already. */
  const infoNow = new Map<string, PageAppearance[]>();
  /** The part of the picked mesh that was clicked; nothing for a thing chosen in a list. */
  let clicked: { id: string; part: number } | null = null;
  const meshInfo = (mesh: string) => {
    const key = mesh.toLowerCase();
    let p = infos.get(key);
    if (!p && source.meshInfo) {
      p = source.meshInfo(mesh);
      infos.set(key, p);
      p.then((list) => infoNow.set(key, list), () => infos.delete(key));
    }
    return p ?? Promise.resolve([] as PageAppearance[]);
  };
  const lookOf = (list: PageAppearance[], name?: string) => list.find((a) => a.name.toLowerCase() === (name ?? "").toLowerCase()) ?? list[0];
  const showStats = () => {
    const s = view.stats();
    stats.textContent = `${s.meshes.toLocaleString()} meshes, ${s.shown.toLocaleString()} of ${s.placements.toLocaleString()} copies shown, ${s.markers.toLocaleString()} markers`;
    proxies.hidden = !s.proxies;
    const off = proxies.value === "hidden" ? `${s.proxiesHidden.toLocaleString()} off` : "off";
    for (const [v, text] of [["shown", "Proxies: shown"], ["ghost", "Proxies: ghost"], ["hidden", `Proxies: ${off}`]] as const) {
      const o = proxyOptions.get(v)!;
      if (o.textContent !== text) o.textContent = text;
    }
  };
  const statsTimer = setInterval(showStats, 1000);
  // Each sector's own counts, worked out when the pointer comes over the bar: with Coarser levels on, whether
  // one sector is drawn whole cannot be told from the totals (Sector overlaps O2-9).
  stats.addEventListener("mouseenter", () => {
    const lines = view.sectors().map((s) => {
      const c = view.stats(s);
      return `${s.split("\\").pop()}: ${c.meshes.toLocaleString()} meshes, ${c.shown.toLocaleString()} of ${c.placements.toLocaleString()} copies shown, ${c.markers.toLocaleString()} markers`;
    });
    stats.title = lines.length ? `By sector:\n${lines.join("\n")}` : "";
  });

  /** A sector item's id as a tree path in this sector, or null when it is another sector's. */
  const pathOf = (id: string): string | null => {
    const cut = id.lastIndexOf("#");
    if (cut < 0 || id.slice(0, cut).toLowerCase() !== source.sector.toLowerCase()) return null;
    const entry = id.slice(cut + 1).split(".")[0];
    return /^\d+$/.test(entry) ? `nodeData.Data.${entry}` : null;
  };

  /** Which copy of an instanced mesh an id is (#<entry>.<copy>); undefined for anything else. */
  const copyOf = (id: string): number | undefined => {
    const m = /#\d+\.(\d+)$/.exec(id);
    return m ? Number(m[1]) : undefined;
  };

  /** A thing's sector and node data entry, from its id (<sector>#<entry>, or #<entry>.<copy> for an instanced copy). */
  const gameEntryOf = (id: string): { sector: string; entry: number } | null => {
    if (overlayItemOf(id)) return null;
    const cut = id.lastIndexOf("#");
    const entry = cut < 0 ? "" : id.slice(cut + 1).split(".")[0];
    return /^\d+$/.test(entry) && /\.streamingsector$/i.test(id.slice(0, cut)) ? { sector: id.slice(0, cut), entry: Number(entry) } : null;
  };
  const showInGame = (id: string) => {
    const at = gameEntryOf(id);
    if (at) source.showInGame?.(at.sector, at.entry, "focus").catch((e) => source.say?.(e instanceof Error ? e.message : String(e)));
  };
  /** The Links row for the picked thing, read by the host a moment after the pick settles. */
  let linksTimer: ReturnType<typeof setTimeout> | undefined;
  let linksAsked = 0;
  const linkButton = (text: string, title: string, run: () => void) => {
    const b = el("button", "linkbtn", text);
    b.title = title;
    b.addEventListener("click", run);
    return b;
  };
  const showLinks = (id: string | null) => {
    clearTimeout(linksTimer);
    const mine = ++linksAsked;
    const at = id ? gameEntryOf(id) : null;
    if (!at || !source.links) {
      linksRow.hidden = true;
      return;
    }
    linksTimer = setTimeout(() => {
      source.links!(at.sector, at.entry).then(
        (l) => {
          if (mine !== linksAsked) return;
          linksRow.replaceChildren(el("span", "dim", "Links"));
          const copy = /#\d+\.(\d+)$/.exec(id!)?.[1];
          const openThere = () => void source.openAt?.(at.sector, at.entry, copy === undefined ? undefined : Number(copy));
          const own = (path: string) => () => (l.opened ? source.showInTree(path) : openThere());
          linksRow.append(
            linkButton(`Node ${l.node}`, l.opened ? `Its definition, nodes[${l.node}] (${l.type}), in the tree` : `Its definition is nodes[${l.node}] (${l.type}) of its own sector: open it there`, own(l.nodePath)),
          );
          if (l.placements.length > 1) {
            linksRow.append(
              linkButton(`${l.placements.length} placements`, `Every node data entry that places ${l.inner ? `inner record ${l.inner.index} of nodes[${l.node}]` : `nodes[${l.node}]`}: select them all`, () => {
                const ids = l.placements.flatMap((e) => idsOfId(`${at.sector}#${e}`));
                select(ids, ids.find((x) => x.startsWith(`${at.sector}#${at.entry}`)) ?? ids[0] ?? null);
              }),
            );
          }
          if (l.inner) linksRow.append(linkButton(`Inner ${l.inner.index}`, `The ${l.inner.type} this entry places, in the tree`, own(l.inner.path)));
          // One copy of an instanced mesh: where this copy stands is its own transform, not the entry's.
          if (l.copies && copy !== undefined && Number(copy) < l.copies.count) {
            const t = l.copies.from + Number(copy);
            linksRow.append(linkButton(`Transform ${t}`, `Copy ${copy} of ${l.copies.count}: its place is transform ${t} of nodes[${l.node}], in the tree`, own(`${l.copies.path}.${t}`)));
          }
          if (l.ad !== undefined && source.showAd) linksRow.append(linkButton("Show My Ad", `An ad screen. ${l.ad}\nGive this one screen an ad of your own, made in the Ad Editor`, () => source.showAd!(at.sector, at.entry).catch((e) => source.say?.(e instanceof Error ? e.message : String(e)))));
          if (!l.opened && source.openAt) linksRow.append(linkButton("Open Its Sector", `${at.sector}\nOpens in its own tab with this thing picked`, openThere));
          for (const f of l.files) {
            const b = linkButton(f.slice(f.lastIndexOf("\\") + 1), `${f}\nOpen it in REDcode`, () => source.openFile?.(f).catch((e) => source.say?.(e instanceof Error ? e.message : String(e))));
            b.hidden = !source.openFile;
            linksRow.append(b);
          }
          linksRow.hidden = false;
        },
        () => {
          if (mine === linksAsked) linksRow.hidden = true;
        },
      );
    }, 250);
  };

  /** Each pick goes along to EDGEbuilder in the game, a moment after it settles. */
  let sendTimer: ReturnType<typeof setTimeout> | undefined;
  const sendPick = (id: string | null) => {
    clearTimeout(sendTimer);
    const at = id ? gameEntryOf(id) : null;
    if (!at || !source.showInGame) return;
    sendTimer = setTimeout(() => void source.showInGame?.(at.sector, at.entry, "select").catch(() => undefined), 400);
  };

  /** The material a part wears in the mesh file, once its names are read. */
  const partMaterial = (what: { mesh: string; appearance?: string }, part: number): string | undefined => {
    const list = infoNow.get(what.mesh.toLowerCase());
    return (list && lookOf(list, what.appearance)?.chunkMaterials[part]) || undefined;
  };
  const showPart = () => {
    const what = picked ? drawnAs.get(picked) : undefined;
    const part = clicked && clicked.id === picked ? clicked.part : undefined;
    pickedPart.textContent = what && part !== undefined ? `Part ${part}${partMaterial(what, part) ? `: ${partMaterial(what, part)}` : ""}` : "";
    pickedPart.title = pickedPart.textContent ? "The part that was clicked (its submesh), and the material it wears in the mesh" : "";
  };
  /** The panel under the view, Show in Tree, the Properties view and Materials: all on the current thing. */
  const showCurrent = () => {
    const id = picked;
    const path = id ? pathOf(id) : null;
    toTree.hidden = !path;
    toGame.hidden = !id || !source.showInGame || !gameEntryOf(id);
    sendPick(id);
    showLinks(id);
    const tools = id ? toolItem(id) : null;
    pickedLine.textContent = tools ? tools.name : id ? `${id.slice(id.lastIndexOf("\\") + 1)}${path ? "" : layerOf(id.slice(0, id.lastIndexOf("#"))) ? "  (a layer's)" : "  (a coarser sector's)"}` : "";
    pickedLine.title = tools ? tools.about : (id ?? "");
    const what = id ? drawnAs.get(id) : undefined;
    for (const b of meshButtons) b.hidden = !what || !source.action;
    pickedMeta.textContent = "";
    pickedMeta.title = "";
    if (what) {
      const name = what.mesh.slice(what.mesh.lastIndexOf("\\") + 1);
      const hides = hideText(what.hide);
      const hideTitle = what.hide ? `\nThe game hides it ${hides.slice(" · hidden ".length)}${what.hide.near !== undefined ? " (a stand-in for distance: up close the game draws the detail in its place)" : ""}. Streamed goes by this.` : "";
      // A tool's mesh says whose it is and where it stands too.
      const whose = tools ? ` · ${tools.of.overlay.title} · ${tools.of.name} · ${tools.place}` : "";
      pickedMeta.textContent = `${name} · ${what.appearance || "default"}${hides}${whose}`;
      pickedMeta.title = `${what.mesh}${hideTitle}`;
      void meshInfo(what.mesh).then(
        (list) => {
          if (picked !== id) return;
          const look = lookOf(list, what.appearance);
          const mats = [...new Set(look?.chunkMaterials ?? [])].filter((x) => x);
          pickedMeta.textContent = `${name} · ${look?.name ?? what.appearance ?? "default"}${mats.length ? ` · ${mats.length} material${mats.length === 1 ? "" : "s"}: ${mats.join(", ")}` : ""}${hides}${whose}`;
          const differs = what.appearance && look && look.name.toLowerCase() !== what.appearance.toLowerCase();
          pickedMeta.title = `${what.mesh}\nAppearance: ${look?.name ?? "(none)"}${differs ? ` (the node names ${what.appearance})` : ""}\nPer submesh: ${(look?.chunkMaterials ?? []).map((x, i) => `${i}: ${x}`).join(", ")}${hideTitle}`;
        },
        () => undefined,
      ).then(() => picked === id && showPart());
    } else if (id && markerOf.has(id)) {
      const mk = markerOf.get(id)!;
      pickedMeta.textContent = `${mk.class}${mk.resource ? ` · ${mk.resource.slice(mk.resource.lastIndexOf("\\") + 1)}` : ""}`;
      pickedMeta.title = mk.resource ?? "";
    } else if (tools) {
      pickedMeta.textContent = `${tools.item.kind} · ${tools.of.overlay.title} · ${tools.of.name} · ${tools.place}`;
      pickedMeta.title = tools.about;
    }
    showPart();
    toolPanel.pick(id ? pickedNow(id) : null);
    void showMaterials();
    if (!quietPick) source.picked(path);
    tellTools();
  };
  // ---- other tools' things (docs/design/sector-plugins.md, P1): drawn over the sector, listed in the Tools tab ----
  const toolOverlays = new Map<string, ToolOverlay>();
  /** An id's item, its overlay, and the words for it; null for a sector's thing. */
  const toolItem = (id: string) => {
    const at = overlayItemOf(id);
    const of = at ? toolOverlays.get(at.overlay) : undefined;
    const item = view.overlayItem(id);
    if (!at || !of || !item) return null;
    const p = item.kind === "volume" ? item.outline[0] : item.position;
    const place = [p.x, p.y, p.z].map((n) => (Math.round(n * 100) / 100).toString()).join(", ");
    return { at, of, item, place, name: item.label ?? item.id, about: `${item.label ? `${item.label}\n` : ""}${item.id}, in ${of.overlay.title}, drawn by ${of.name}\nAt ${place}` };
  };
  /** Set while a pick is not the modder's: a tool's own show, or the view going back to what it had. */
  let toolPick = false;
  const toolThing = (id: string): ToolThing | null => {
    const item = overlayItemOf(id);
    if (item) return { kind: "item", ...item };
    const at = gameEntryOf(id);
    if (!at) return null;
    const what = drawnAs.get(id);
    const copy = copyOf(id);
    const cls = markerOf.get(id)?.class ?? what?.class;
    const part = clicked && clicked.id === id && what ? { part: clicked.part, ...(partMaterial(what, clicked.part) ? { material: partMaterial(what, clicked.part) } : {}) } : {};
    return { kind: "node", ...at, ...(copy !== undefined ? { copy } : {}), ...(what ? { mesh: what.mesh, ...(what.appearance ? { appearance: what.appearance } : {}) } : {}), ...(cls ? { class: cls } : {}), ...part };
  };
  /** A thing with its clicked part's material, which is read from the mesh the first time: waited for, but not for long. */
  const wholeThing = async (id: string, ms: number): Promise<ToolThing | null> => {
    const thing = toolThing(id);
    if (thing?.kind !== "node" || thing.part === undefined || thing.material || !thing.mesh) return thing;
    await Promise.race([meshInfo(thing.mesh).catch(() => undefined), new Promise((r) => setTimeout(r, ms))]);
    const material = partMaterial({ mesh: thing.mesh, appearance: thing.appearance }, thing.part);
    return { ...thing, ...(material ? { material } : {}) };
  };
  /** Picks go to the tools in the order they were made, one that waits for a name holding back those after it. */
  let telling: Promise<void> | null = null;
  const tellTools = () => {
    if (toolPick || !source.tools) return;
    const id = picked;
    const thing = id ? toolThing(id) : null;
    if (!thing && id) return;
    const waits = thing?.kind === "node" && thing.part !== undefined && !thing.material;
    if (!telling && !waits) return source.tools.picked(thing);
    const whole = waits ? wholeThing(id!, 1500) : Promise.resolve(thing);
    const mine: Promise<void> = (telling ?? Promise.resolve()).then(async () => {
      source.tools!.picked(await whole);
      if (telling === mine) telling = null;
    });
    telling = mine;
  };
  /** The selection changed: said once it settles, as a volume dragged changes it ten times a second. */
  let selectedTimer: ReturnType<typeof setTimeout> | undefined;
  let selectedSaid = "";
  let selectedLoud = false;
  const tellSelection = () => {
    if (!source.tools) return;
    clearTimeout(selectedTimer);
    // A tool's own select is not told back; a change of the modder's just before it still is.
    selectedLoud ||= !toolPick;
    selectedTimer = setTimeout(() => {
      const now = selection.join("\n");
      const loud = selectedLoud;
      selectedLoud = false;
      if (now === selectedSaid) return;
      selectedSaid = now;
      if (loud) source.tools!.selected(selection.length);
    }, 150);
  };
  /** Set while a quiet selectEntry runs: the tree that asked already shows it. */
  let quietPick = false;

  // ---- the selection (docs/design/sector-selection.md): many things, one of them current ----
  let selection: string[] = [];
  let shownCurrent: string | null | undefined;
  /** Isolate on: the things ghosted, everything shown but the selection. It follows the selection, and ends with it. */
  let isolated: string[] | null = null;
  const endIsolate = () => {
    if (!isolated) return;
    view.setHidden(isolated, "shown");
    isolated = null;
    isolate.classList.remove("on");
  };
  const applyIsolate = () => {
    if (isolated) view.setHidden(isolated, "shown");
    const keep = new Set(selection);
    isolated = view.idsShown().filter((id) => !keep.has(id));
    view.setHidden(isolated, "ghost");
    isolate.classList.add("on");
  };
  /**
   * The selection drawn. One copy of an instanced mesh alone: the entry's other copies paler round it, so the
   * whole entry shows (a modder's ask, 2026-11-29); they are not selected, only drawn.
   */
  const paint = () => {
    const only = selection.length === 1 ? selection[0] : null;
    const entry = only ? /^(.*#\d+)\.\d+$/.exec(only)?.[1] : undefined;
    const copies = entry ? idsOfId(entry) : [];
    if (only && copies.length > 1) view.highlight(copies, only);
    else view.highlight(selection, picked);
  };
  const select = (ids: string[], current?: string | null) => {
    selection = [...new Set(ids)];
    tellSelection();
    const now = current && selection.includes(current) ? current : (selection[0] ?? null);
    picked = now;
    if (clicked && clicked.id !== now) clicked = null;
    if (!travelling) remember(selection, now);
    paint();
    if (isolated) {
      if (selection.length) applyIsolate();
      else endIsolate();
    }
    // A volume being dragged selects many times a second: the panel and Materials only when the current one changes.
    if (shownCurrent !== now) {
      shownCurrent = now;
      showCurrent();
    } else toolPanel.selectionChanged();
    renderList();
    showHandles();
  };
  const choose = (id: string | null) => select(id ? [id] : [], id);

  // ---- the selection's history: Back and Forward ----
  type Step = { ids: string[]; current: string | null };
  const MaxSteps = 100;
  let steps: Step[] = [{ ids: [], current: null }];
  let at = 0;
  let travelling = false;
  /** Changes this close together are one step: a volume dragged, a box redrawn. */
  let joining: ReturnType<typeof setTimeout> | undefined;
  const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
  function remember(ids: string[], current: string | null) {
    if (sameIds(ids, steps[at].ids)) {
      steps[at].current = current;
      return;
    }
    if (joining && at > 0) steps[at] = { ids, current };
    else {
      steps = steps.slice(0, at + 1);
      steps.push({ ids, current });
      if (steps.length > MaxSteps) steps.shift();
      at = steps.length - 1;
    }
    clearTimeout(joining);
    joining = setTimeout(() => (joining = undefined), 400);
  }
  const travel = (by: number) => {
    const to = at + by;
    if (to < 0 || to >= steps.length) return;
    clearTimeout(joining);
    joining = undefined;
    at = to;
    travelling = true;
    try {
      select(steps[at].ids, steps[at].current);
    } finally {
      travelling = false;
    }
  };
  const setCurrent = (id: string) => {
    picked = id;
    if (clicked && clicked.id !== id) clicked = null;
    paint();
    shownCurrent = id;
    showCurrent();
    showHandles();
    for (const r of rows.children) (r as HTMLElement).classList.toggle("current", (r as HTMLElement).dataset.id === id);
  };
  /** Ctrl+click: in, or out. */
  const toggle = (id: string) => {
    if (selection.includes(id)) {
      const rest = selection.filter((x) => x !== id);
      select(rest, picked === id ? rest[rest.length - 1] : picked);
    } else select([...selection, id], id);
  };

  // ---- the selected list ----
  const head = el("div", "selhead");
  const count = el("span", "selcount", "");
  const back = iconButton(Icons.back, "Back: the selection before this one");
  const forward = iconButton(Icons.forward, "Forward: the selection after this one");
  const frameAll = iconButton(Icons.frame, "Frame All: fly to all of them");
  const isolate = iconButton(Icons.isolate, "Isolate: ghost everything else, to see these alone; again to show it all");
  const addAll = iconButton(Icons.add, "Add Meshes to Project: copy each of their meshes into the project once. A change to one shows everywhere the game uses it");
  const copyAll = iconButton(Icons.copy, "Copy: their ids and meshes, one per line, for an issue or an assistant");
  const clearAll = iconButton(Icons.clear, "Clear: select nothing (Esc). Back brings it back");
  head.append(back, forward, count, frameAll, isolate, addAll, copyAll, clearAll);
  back.addEventListener("click", () => travel(-1));
  forward.addEventListener("click", () => travel(1));
  const rows = el("div", "selrows");
  const empty = el("div", "dim selempty", "Nothing selected. Click a thing to select it, Ctrl+click to add or take out, Shift+drag for a box on the screen, or Volume for a box in the world.");
  // ---- the side panel's tabs: Selections and Overlaps (docs/design/sector-layers.md) ----
  const tabs = el("div", "sidetabs");
  const selTab = el("button", "sidetab on", "Selections");
  selTab.title = "The things selected in the view";
  const ovTab = el("button", "sidetab", "Overlaps");
  ovTab.title = "Overlaps: the sectors whose things reach into this one, as layers to show beside it";
  const propTab = el("button", "sidetab", "Properties");
  propTab.title = "Properties: what every selected thing shares, changed on all of them at once";
  const toolTab = el("button", "sidetab", "Tools");
  toolTab.title = "Tools: what other tools draw over this sector, to show and hide. None of it is in the sector's file";
  toolTab.hidden = true;
  tabs.append(selTab, ovTab, propTab, toolTab);
  const selPane = el("div", "sidepane");
  selPane.append(head, rows, empty);
  const ovPane = el("div", "sidepane");
  ovPane.hidden = true;
  const propPane = el("div", "sidepane proppane");
  propPane.hidden = true;
  const toolPane = el("div", "sidepane");
  toolPane.hidden = true;
  const toolRows = el("div", "selrows toolrows");
  toolPane.append(toolRows);
  side.append(tabs, selPane, ovPane, propPane, toolPane);
  const showTab = (which: "selections" | "overlaps" | "properties" | "tools") => {
    toolTab.classList.toggle("on", which === "tools");
    toolPane.hidden = which !== "tools";
    selTab.classList.toggle("on", which === "selections");
    ovTab.classList.toggle("on", which === "overlaps");
    propTab.classList.toggle("on", which === "properties");
    selPane.hidden = which !== "selections";
    ovPane.hidden = which !== "overlaps";
    propPane.hidden = which !== "properties";
    if (which === "overlaps") startOverlaps();
    if (which === "properties") refreshProps();
  };
  selTab.addEventListener("click", () => showTab("selections"));
  ovTab.addEventListener("click", () => showTab("overlaps"));
  propTab.addEventListener("click", () => showTab("properties"));
  propTab.hidden = !source.props;
  toolTab.addEventListener("click", () => showTab("tools"));

  // ---- what tools' overlays draw as meshes: asked of the host, once each while it is not here ----
  const askedMeshes = new Set<string>();
  /** What a tool's buttons go by. */
  const pickedNow = (id: string): PickedNow => {
    const what = drawnAs.get(id);
    const copy = copyOf(id);
    const copies = copy !== undefined && (copy > 0 || drawnAs.has(id.replace(/\.0$/, ".1")));
    const cls = markerOf.get(id)?.class ?? what?.class;
    return { id, ...(gameEntryOf(id) ?? {}), copy, ...(what ? { mesh: what.mesh, appearance: what.appearance } : {}), ...(cls ? { class: cls } : {}), ...(copies ? { copies } : {}) };
  };
  /** The sector's own things that each overlay gives a look, as "<sector>#<entry>" or with ".<copy>"; made when asked for. */
  const marksOf = new Map<string, Set<string>>();
  const isMarked = (tool: string, p: PickedNow): boolean => {
    const own = `${p.sector}#${p.entry}`.toLowerCase();
    for (const o of toolOverlays.values()) {
      if (o.tool !== tool || !o.overlay.nodes?.length) continue;
      let marks = marksOf.get(o.id);
      if (!marks) marksOf.set(o.id, (marks = new Set(o.overlay.nodes.map((n) => `${n.sector}#${n.entry}${n.copy === undefined ? "" : `.${n.copy}`}`.toLowerCase()))));
      if (marks.has(own) || (p.copy !== undefined && marks.has(`${own}.${p.copy}`))) return true;
    }
    return false;
  };
  const marksChanged = (overlay: string) => {
    marksOf.delete(overlay);
    toolPanel.marksChanged();
  };
  const toolPanel = createToolPanel({
    marked: isMarked,
    *selected() {
      for (const id of selection) yield pickedNow(id);
    },
    bar: toolBar,
    picked: toolPicked,
    act(tool, action, where) {
      if (!source.tools || (where === "picked" && !picked)) return;
      if (where !== "picked") return source.tools.act(tool, action, null, [], []);
      const all: string[] = [];
      const left: string[] = [];
      for (const x of selection) {
        const p = pickedNow(x);
        if (toolPanel.fits(tool, action, p)) all.push(x);
        else if (toolPanel.keptOut(tool, action, p)) left.push(x);
      }
      // The picked one may be what the tool cannot do, with others selected that it can.
      const id = all.length && !all.includes(picked!) ? all[all.length - 1] : picked!;
      const named = (x: string) => toolThing(x);
      void wholeThing(id, 10000).then((thing) => source.tools!.act(tool, action, thing, all.map((x) => (x === id ? thing : named(x))).filter((x): x is ToolThing => !!x), left.map(named).filter((x): x is ToolThing => !!x)));
    },
    use: (tool, row, press) => source.tools?.use(tool, row, press),
    select(thing) {
      const ids = idsForTool([thing]);
      showOverlaysOf(ids);
      if (ids.length) select(ids, ids[0]);
    },
    fly(thing) {
      const ids = idsForTool([thing]);
      if (ids.length) view.flyTo(ids);
    },
  });
  /** The appearances each mesh's copies have here, by its path in lower case; worked out once until copies come or go. */
  let appearancesHere: Map<string, Map<string, string>> | null = null;
  /** Tools' materials on every copy of a mesh (meshLooks.ts). */
  const meshLooks = createMeshLooks({
    view,
    render: (mesh, appearance, file) => (source.tools ? source.tools.look(mesh, appearance, file) : Promise.reject(new Error("Nothing renders materials here"))),
    appearances: (mesh) => {
      if (!appearancesHere) {
        appearancesHere = new Map();
        for (const d of drawnAs.values()) {
          const key = d.mesh.toLowerCase();
          const seen = appearancesHere.get(key) ?? new Map<string, string>();
          seen.set((d.appearance ?? "").toLowerCase(), d.appearance ?? "");
          appearancesHere.set(key, seen);
        }
      }
      return [...(appearancesHere.get(mesh)?.values() ?? [])];
    },
    changed: () => {
      renderTools();
      // The picked one wears a tool's now: Materials does not draw the game's over it.
      if (picked && realButton.classList.contains("on") && view.isDressed(picked)) void showMaterials();
    },
  });
  let copiesTimer: ReturnType<typeof setTimeout> | undefined;
  /** Copies came or went: a mesh with a tool's materials may be there in another appearance. */
  const copiesChanged = () => {
    appearancesHere = null;
    clearTimeout(copiesTimer);
    copiesTimer = setTimeout(() => {
      meshLooks.copies();
      renderTools();
    }, 300);
  };
  /** Why a mesh is not drawn, by its path in lower case. */
  const failedMeshes = new Map<string, string>();
  const askMeshes = () => {
    const list = view.meshesWanted().filter((m) => !askedMeshes.has(m.toLowerCase()) && !failedMeshes.has(m.toLowerCase()));
    if (!list.length || !source.tools) return;
    for (const m of list) askedMeshes.add(m.toLowerCase());
    source.tools.meshes(list);
  };
  const toolMesh = (m: { mesh: string; data?: string; error?: string }) => {
    const key = m.mesh.toLowerCase();
    const failedWith = (why: string) => {
      failedMeshes.set(key, why);
      askedMeshes.delete(key);
      renderTools();
    };
    if (!m.data) return failedWith(m.error ?? "No mesh came");
    view.addMesh(m.mesh, b64(m.data), []).then(
      () => {
        askedMeshes.delete(key);
        drawnMeshes.set(key, m.mesh);
        if (colour.value === "material") {
          if (named.has(key)) void meshInfo(m.mesh).then((l) => view.setMaterials(m.mesh, l), () => undefined);
          else void nameMeshes();
        }
        renderTools();
        // One that was selected before it was drawn is drawn selected.
        if (selection.some((id) => overlayItemOf(id))) paint();
      },
      (e) => failedWith(e instanceof Error ? e.message : String(e)),
    );
  };
  /** Its items with a game mesh, among what is drawn: the picked panel's buttons, Materials and All Copies take them. */
  const noteMeshes = (overlay: string, items: readonly OverlayItem[], gone: readonly string[] = []) => {
    appearancesHere = null;
    for (const x of gone) drawnAs.delete(overlayItemId(overlay, x));
    for (const x of items) {
      const id = overlayItemId(overlay, x.id);
      if (x.kind === "mesh" && !isMeshFile(x.mesh)) drawnAs.set(id, { mesh: x.mesh, ...(x.appearance ? { appearance: x.appearance } : {}) });
      else drawnAs.delete(id);
    }
  };
  /** What an overlay's row says beside its count: meshes on their way or not to be had, things of the sector's not found. */
  const toolNotes = (o: ToolOverlay): { waiting: boolean; short: string; long: string; problems: string[] } => {
    const meshes = new Map(o.overlay.items.flatMap((x) => (x.kind === "mesh" ? [[x.mesh.toLowerCase(), x.mesh] as const] : [])));
    const bad = [...meshes].filter(([m]) => failedMeshes.has(m));
    const worn = meshLooks.notes(o.id, loaded);
    const nodes = o.overlay.nodes ?? [];
    // Only of sectors that are drawn: the opened one, once it is loaded, and what else is on.
    const here = new Set(loaded && nodes.length ? view.sectors().map((s) => s.toLowerCase()) : []);
    const lost = here.size ? view.overlayNodesMissing(o.id).filter((n) => here.has(n.sector.toLowerCase()) && !(layerOf(n.sector) && !fullLayers.has(n.sector.toLowerCase()))) : [];
    const said = (n: { sector: string; entry: number; copy?: number }) => `#${n.entry}${n.copy === undefined ? "" : `.${n.copy}`}${n.sector.toLowerCase() === source.sector.toLowerCase() ? "" : ` of ${shortSector(n.sector)}`}`;
    const words = { ghost: "ghosted", hide: "hidden", highlight: "highlighted" };
    // Only the things that were found: one that is not there is not hidden either.
    const gone = new Set(lost.map(said));
    const looks = (["ghost", "hide", "highlight"] as const).map((k) => [nodes.filter((n) => n.look === k && !gone.has(said(n))).length, words[k]] as const).filter(([n]) => n);
    const undrawn = bad.map(([m, name]) => `Not drawn: ${name}: ${failedMeshes.get(m)}`);
    const unfound = lost.length ? [`Not found in the sector as it is now (another game version, or another thing by that number): ${lost.slice(0, 20).map(said).join(", ")}${lost.length > 20 ? ` and ${lost.length - 20} more` : ""}`] : [];
    return {
      waiting: [...meshes.keys()].some((m) => askedMeshes.has(m)) || worn.waiting,
      problems: [...worn.lines, ...undrawn, ...unfound],
      short: [bad.length || worn.lines.length ? `${bad.length + worn.lines.length} not drawn` : "", lost.length ? `${lost.length} not found` : ""].filter((x) => x).join(", "),
      long: [
        ...(looks.length ? [`Of the sector's own things: ${looks.map(([n, w]) => `${n.toLocaleString()} ${w}`).join(", ")}. Only here in the view: the sector's file stays as it is`] : []),
        ...(o.overlay.meshes?.length ? [`Materials on every copy of ${o.overlay.meshes.length === 1 ? fileName(o.overlay.meshes[0].mesh) : `${o.overlay.meshes.length} meshes`}. Only here in the view`] : []),
        ...worn.lines.slice(0, 10),
        ...undrawn.slice(0, 10),
        ...unfound,
      ].join("\n"),
    };
  };

  /** Questions about what did not come into the view, each open until its overlay has all it can have. */
  const problemAsks = new Map<number, string>();
  const answerProblems = () => {
    for (const [ask, id] of problemAsks) {
      const o = toolOverlays.get(id);
      const notes = o && toolNotes(o);
      if (notes && (!loaded || notes.waiting)) continue;
      problemAsks.delete(ask);
      source.tools?.answer(ask, notes?.problems ?? []);
    }
  };
  // ---- the Tools tab: each tool's overlays, with a checkbox, a count and Fly To ----
  const renderTools = () => {
    answerProblems();
    const sections = toolPanel.sections();
    // The sections are drawn on their own, when they change: here they only keep their place.
    const held = document.activeElement instanceof HTMLElement && sections.some((s) => s.box.contains(document.activeElement)) ? document.activeElement : null;
    const list: { tool: string; name: string; o?: ToolOverlay; section?: HTMLElement }[] = [...toolOverlays.values()].map((o) => ({ tool: o.tool, name: o.name, o }));
    for (const s of sections) list.push({ tool: s.tool, name: s.name, section: s.box });
    list.sort((a, b) => a.name.localeCompare(b.name) || a.tool.localeCompare(b.tool) || Number(!!a.section) - Number(!!b.section));
    toolTab.hidden = !list.length;
    if (!list.length && toolTab.classList.contains("on")) showTab("selections");
    toolRows.replaceChildren();
    let last = "";
    for (const { tool, name, o, section } of list) {
      if (tool !== last) {
        last = tool;
        const h = el("div", "ovgroup toolhead");
        h.title = `${name} (${tool}) draws these over the sector. None of it is in the sector's file`;
        h.append(el("span", "ovgname", name));
        toolRows.append(h);
      }
      if (section) toolRows.append(section);
      if (!o) continue;
      const on = o.overlay.visible !== false;
      const n = o.overlay.items.length + (o.overlay.nodes?.length ?? 0) + (o.overlay.meshes?.length ?? 0);
      const notes = toolNotes(o);
      const row = el("div", `ovrow toolrow${on ? "" : " off"}`);
      row.dataset.overlay = o.id;
      row.title = `${o.overlay.title}: ${n.toLocaleString()} thing${n === 1 ? "" : "s"}${o.overlay.unsaved ? `\nNot saved in ${o.name} yet` : ""}${notes.long ? `\n${notes.long}` : ""}\nClick: fly to it`;
      const box = el("input");
      box.type = "checkbox";
      box.checked = on;
      box.title = "Show or hide";
      box.addEventListener("click", (e) => e.stopPropagation());
      box.addEventListener("change", () => {
        changeTool(o.id, { visible: box.checked });
        source.tools?.shown(o.id, box.checked);
      });
      const swatch = el("span", "toolswatch");
      swatch.style.background = o.overlay.colour ?? overlayColour(o.id);
      const fly = iconButton(Icons.flyTo, "Fly To: the camera to all of it");
      const go = () => {
        if (o.overlay.visible === false) {
          changeTool(o.id, { visible: true });
          source.tools?.shown(o.id, true);
        }
        if (!view.flyToOverlay(o.id) && o.overlay.meshes?.length) {
          const ids = idsForTool(o.overlay.meshes.map((m) => ({ mesh: m.mesh, ...(m.appearance !== undefined ? { appearance: m.appearance } : {}) })));
          if (ids.length) view.flyTo(ids);
        }
      };
      fly.addEventListener("click", (e) => {
        e.stopPropagation();
        go();
      });
      row.addEventListener("click", go);
      row.append(box, swatch, el("span", "selname", o.overlay.title));
      if (o.overlay.unsaved) {
        const dot = el("span", "toolunsaved", "●");
        dot.title = `Not saved in ${o.name} yet`;
        row.append(dot);
      }
      if (notes.waiting) row.append(el("span", "makespin"));
      if (notes.short) row.append(el("span", "toolwarn", notes.short));
      const acts = el("span", "ovacts");
      acts.append(el("span", "dim mono", n.toLocaleString()), fly);
      row.append(acts);
      toolRows.append(row);
    }
    held?.focus({ preventScroll: true });
  };
  /** Items taken out or hidden leave the selection; one that changed under the panel is told again there. */
  const dropGoneItems = () => {
    const there = (id: string) => {
      const at = overlayItemOf(id);
      return !at || (!!view.overlayItem(id) && toolOverlays.get(at.overlay)?.overlay.visible !== false);
    };
    if (selection.every(there)) {
      if (picked && overlayItemOf(picked)) {
        const t = toolItem(picked);
        if (t) {
          pickedLine.textContent = t.name;
          pickedLine.title = t.about;
          const mesh = drawnAs.get(picked);
          pickedMeta.title = mesh?.mesh ?? t.about;
          pickedMeta.textContent = `${mesh ? `${fileName(mesh.mesh)} · ${mesh.appearance || "default"}` : t.item.kind} · ${t.of.overlay.title} · ${t.of.name} · ${t.place}`;
        }
        renderList();
      }
      showHandles();
      return;
    }
    const kept = selection.filter(there);
    select(kept, picked && kept.includes(picked) ? picked : null);
  };
  const setTool = (o: ToolOverlay) => {
    const old = toolOverlays.get(o.id);
    toolOverlays.set(o.id, o);
    // Drawn anew: a mesh that could not be had is tried again.
    for (const x of o.overlay.items) if (x.kind === "mesh") failedMeshes.delete(x.mesh.toLowerCase());
    noteMeshes(o.id, o.overlay.items, old?.overlay.items.map((x) => x.id));
    view.setOverlay(o.id, o.overlay);
    marksChanged(o.id);
    meshLooks.set(o.id, o.overlay.meshes ?? [], o.overlay.visible !== false);
    askMeshes();
    renderTools();
    dropGoneItems();
  };
  const changeTool = (id: string, change: OverlayChange & { unsaved?: boolean }) => {
    const o = toolOverlays.get(id);
    if (!o) return;
    const { set, remove, ...rest } = change;
    Object.assign(o.overlay, rest);
    if (rest.nodes) marksChanged(id);
    if (set || remove) {
      const items = new Map(o.overlay.items.map((x) => [x.id, x]));
      for (const x of remove ?? []) items.delete(x);
      for (const x of set ?? []) items.set(x.id, x);
      o.overlay.items = [...items.values()];
      noteMeshes(id, set ?? [], remove);
    }
    view.changeOverlay(id, change);
    if (change.meshes) meshLooks.set(id, change.meshes, o.overlay.visible !== false);
    else if (change.visible !== undefined) meshLooks.show(id, change.visible);
    if (change.meshes || (change.visible !== undefined && o.overlay.meshes?.length)) void showMaterials();
    askMeshes();
    renderTools();
    dropGoneItems();
  };
  const dropTool = (id: string) => {
    noteMeshes(id, [], toolOverlays.get(id)?.overlay.items.map((x) => x.id));
    const dressed = !!toolOverlays.get(id)?.overlay.meshes?.length;
    toolOverlays.delete(id);
    marksChanged(id);
    view.removeOverlay(id);
    meshLooks.set(id, [], false);
    if (dressed) void showMaterials();
    renderTools();
    dropGoneItems();
  };
  // ---- the handles on a tool's items, and a place clicked for a tool (docs/design/sector-plugins.md, P3) ----
  /** What the handles do; null while the modder has put them away. */
  let handleMode: HandleMode | null = "move";
  function showHandles() {
    const has = (picked && overlayItemOf(picked) && view.overlayItem(picked)?.handles) || [];
    const mode = handleMode && has.length ? (has.includes(handleMode) ? handleMode : has[0]) : null;
    handleRow.hidden = !has.length;
    for (const [m, b] of handleButtons) {
      b.hidden = !has.includes(m);
      b.classList.toggle("on", m === mode);
    }
    view.handles.show(mode ? picked : null, mode ?? "move", selection.filter((id) => id !== picked && overlayItemOf(id)));
  }
  for (const [m, b] of handleButtons) {
    b.addEventListener("click", () => {
      handleMode = b.classList.contains("on") ? null : m;
      showHandles();
    });
  }
  const metres = (n: number) => (Math.round(n * 100) / 100).toString();
  const placeWords = (p: GamePoint) => [p.x, p.y, p.z].map(metres).join(", ");
  let stepTimer: ReturnType<typeof setTimeout> | undefined;
  let stepSend: (() => void) | null = null;
  view.handles.onChange((e) => {
    const tell = () => source.tools?.moved(e.phase, e.mode, e.items);
    const first = e.items.find((x) => overlayItemId(x.overlay, x.item.id) === picked) ?? e.items[0];
    if (!first) return;
    const name = first.item.label ?? first.item.id;
    const what = e.items.length > 1 ? `${name} and ${e.items.length - 1} more` : name;
    if (e.phase === "step") {
      const { from, to, scale } = e.drag;
      const far = Math.hypot(to.position.x - from.position.x, to.position.y - from.position.y, to.position.z - from.position.z);
      const dot = Math.abs(to.turn.i * from.turn.i + to.turn.j * from.turn.j + to.turn.k * from.turn.k + to.turn.r * from.turn.r);
      const now =
        e.mode === "move" ? `${placeWords(to.position)}, ${metres(far)} m from where it was` : e.mode === "turn" ? `turned ${Math.round((2 * Math.acos(Math.min(1, dot)) * 1800) / Math.PI) / 10}°` : `×${[...new Set([scale.x, scale.y, scale.z].map(metres))].join(", ")}`;
      sayOver(`${what}: ${now}. Ctrl: in steps. Esc: back`);
      // To the tool ten times a second at most, the last of them always before the end.
      stepSend = tell;
      stepTimer ??= setTimeout(() => {
        stepTimer = undefined;
        stepSend?.();
        stepSend = null;
      }, 100);
      return;
    }
    clearTimeout(stepTimer);
    stepTimer = undefined;
    stepSend = null;
    tell();
    if (e.phase === "start") return;
    for (const overlay of new Set(e.items.map((x) => x.overlay))) {
      const o = toolOverlays.get(overlay);
      if (!o) continue;
      const now = new Map(e.items.filter((x) => x.overlay === overlay).map((x) => [x.item.id, x.item]));
      o.overlay.items = o.overlay.items.map((x) => now.get(x.id) ?? x);
    }
    const names = [...new Set(e.items.map((x) => toolOverlays.get(x.overlay)?.name).filter((x) => x))].join(" and ");
    sayOver(e.phase === "cancel" ? "" : `${e.mode === "move" ? "Moved" : e.mode === "turn" ? "Turned" : "Scaled"} ${what}. To undo it, use ${names}: Ctrl+Z here is the sector's`, 8000);
    dropGoneItems();
  });

  /** The place a tool waits for. */
  let placeAsked: { ask: number; stop: () => void } | null = null;
  const placeForTool = (ask: number, m: NonNullable<ToolAsk["place"]>) => {
    placeAsked?.stop();
    if (view.volume.drawing) view.volume.clear();
    const words = `${m.name}: ${(m.hint ?? "Click a place").replace(/[.\s]+$/, "")}. Esc stops.`;
    sayOver(words);
    const stop = view.pickGround(
      (at) => {
        placeAsked = null;
        sayOver("");
        source.tools?.answer(ask, at && { position: at.position, normal: at.normal, thing: at.id ? toolThing(at.id) : null });
      },
      (at) => {
        sayOver(`${words} ${at ? `${placeWords(at.position)}${at.id ? "" : ", where nothing is drawn: level with what the camera turns round"}` : "Nothing is under the cursor"}`);
      },
    );
    placeAsked = { ask, stop };
    canvas.focus({ preventScroll: true });
  };

  /** A tool moved the camera while the sector was still loading: the end of the load leaves it there. */
  let toolShow: { again: () => void; at: number } | null = null;
  const showForTool = (t: ToolTarget): boolean => {
    const pick = (id: string) => {
      toolPick = true;
      try {
        choose(id);
      } finally {
        toolPick = false;
      }
    };
    let go: () => void;
    if ("camera" in t) go = () => view.setGameCamera(t.camera);
    else if ("overlay" in t) {
      const o = toolOverlays.get(t.overlay);
      if (!o || !(o.overlay.items.length || o.overlay.nodes?.length || o.overlay.meshes?.length)) return false;
      if (o.overlay.visible === false) {
        changeTool(o.id, { visible: true });
        source.tools?.shown(o.id, true);
      }
      if (t.item === undefined) {
        const worn = idsForTool((o.overlay.meshes ?? []).map((m) => ({ mesh: m.mesh, ...(m.appearance !== undefined ? { appearance: m.appearance } : {}) })));
        go = () => void (view.flyToOverlay(o.id) || (worn.length && view.flyTo(worn)));
      }
      else {
        const id = overlayItemId(t.overlay, t.item);
        if (!view.overlayItem(id)) return false;
        if (t.select) pick(id);
        go = () => view.flyTo([id]);
      }
    } else if ("entry" in t) {
      const ids = idsOfEntry(t.entry);
      const drawn = drawnAs.has(ids[0]) || markerOf.has(ids[0]);
      if (!drawn && !t.position) return false;
      if (t.select && drawn) pick(ids[0]);
      go = () => (drawn ? view.flyTo(ids) : view.flyToPlace(t.position!));
    } else go = () => view.flyToPlace(t.position, t.radius);
    if (!loaded) toolShow = { again: go, at: Date.now() };
    go();
    return true;
  };
  /** A tool's things as the ids they are drawn by, those that are there: an instanced mesh with no copy named is all of them. */
  const idsForTool = (things: NonNullable<ToolAsk["select"]>["things"]): string[] => {
    const sectors = new Map(view.sectors().map((s) => [s.toLowerCase(), s]));
    /** Each instanced entry's copies, read once for the whole list. */
    let copies: Map<string, string[]> | undefined;
    const copiesOf = (own: string) => {
      if (!copies) {
        copies = new Map();
        for (const id of drawnAs.keys()) {
          const entry = /^(.*#\d+)\.\d+$/.exec(id)?.[1];
          if (entry) copies.set(entry, [...(copies.get(entry) ?? []), id]);
        }
      }
      return copies.get(own) ?? [];
    };
    return things.flatMap((t) => {
      if ("overlay" in t) {
        const id = overlayItemId(t.overlay, t.item);
        return view.overlayItem(id) ? [id] : [];
      }
      if ("mesh" in t) {
        const [mesh, look] = [t.mesh.toLowerCase(), t.appearance?.toLowerCase()];
        return [...drawnAs].filter(([id, d]) => !overlayItemOf(id) && d.mesh.toLowerCase() === mesh && (look === undefined || (d.appearance ?? "").toLowerCase() === look)).map(([id]) => id);
      }
      const own = `${sectors.get(t.sector.toLowerCase()) ?? t.sector}#${t.entry}`;
      if (t.copy !== undefined) return drawnAs.has(`${own}.${t.copy}`) ? [`${own}.${t.copy}`] : [];
      return drawnAs.has(own) || markerOf.has(own) ? [own] : copiesOf(own);
    });
  };
  /** Things of an overlay that is off are drawn first, as show does. */
  const showOverlaysOf = (ids: string[]) => {
    for (const o of new Set(ids.map((id) => overlayItemOf(id)?.overlay))) {
      if (o === undefined || toolOverlays.get(o)?.overlay.visible !== false) continue;
      changeTool(o, { visible: true });
      source.tools?.shown(o, true);
    }
  };
  const selectForTool = (m: NonNullable<ToolAsk["select"]>): number => {
    const ids = idsForTool(m.things);
    showOverlaysOf(ids);
    toolPick = true;
    try {
      select(m.add ? [...selection, ...ids] : ids, m.add ? picked : null);
    } finally {
      toolPick = false;
    }
    return ids.length;
  };
  /** The sectors in a box, asked for by a tool: the Overlaps tab's Area on that box, its layers turned on when it ends. */
  let sectorsAsked: { ask: number; state: LayerState } | null = null;
  const sectorsForTool = (ask: number, m: NonNullable<ToolAsk["sectors"]>) => {
    if (!source.overlaps) throw new Error("This view cannot look for other sectors");
    if (sectorsAsked) source.tools?.answer(sectorsAsked.ask, null, "Another search took its place");
    sectorsAsked = { ask, state: m.ghost ? "ghost" : "shown" };
    toolArea = m.box;
    setScope("area", true);
  };
  const answerTool = (m: { ask: number } & ToolAsk) => {
    try {
      if (m.sectors) return sectorsForTool(m.ask, m.sectors);
      if (m.place) return placeForTool(m.ask, m.place);
      if (m.problems) {
        problemAsks.set(m.ask, m.problems.overlay);
        // A mesh just handed over is asked for before this is.
        return answerProblems();
      }
      if (m.selection) return source.tools?.answer(m.ask, selection.map(toolThing).filter((x) => x));
      if (m.select) return source.tools?.answer(m.ask, selectForTool(m.select));
      const camera: GameCamera | undefined = m.camera ? view.gameCamera() : undefined;
      source.tools?.answer(m.ask, camera ?? (m.show ? showForTool(m.show) : null));
    } catch (e) {
      source.tools?.answer(m.ask, null, e instanceof Error ? e.message : String(e));
    }
  };

  // ---- the Properties tab (a modder's request, 2026-11-24) ----------------------------------------
  // What every selected node data entry shares, and what every node they name shares, edited on all of them: an edit
  // goes to the host, which says how many values change and asks, as a sector script's changes do.
  let propsAsked = 0;
  let propsTimer: ReturnType<typeof setTimeout> | undefined;
  const plainOf = (v: unknown) => (v && typeof v === "object" && "$value" in (v as Record<string, unknown>) ? (v as Record<string, unknown>).$value : v);
  const IntTypes = /^(Int|Uint)(8|16|32|64)$/;
  const propEditor = (row: PropRowInfo, commit: (value: unknown) => void): HTMLElement => {
    const shown = plainOf(row.value);
    const wrap = (v: unknown) => (row.value && typeof row.value === "object" && "$value" in (row.value as Record<string, unknown>) ? { ...(row.value as Record<string, unknown>), $value: v } : v);
    if (row.enumValues?.length) {
      const s = el("select");
      if (row.mixed) {
        const o = el("option", "", "(mixed)");
        o.value = "";
        s.append(o);
      }
      for (const v of row.enumValues) {
        const o = el("option", "", v);
        o.value = v;
        s.append(o);
      }
      s.value = row.mixed ? "" : String(shown);
      s.addEventListener("change", () => s.value && commit(wrap(s.value)));
      return s;
    }
    if (row.type === "Bool") {
      const c = el("input");
      c.type = "checkbox";
      c.checked = !row.mixed && (shown === 1 || shown === true);
      c.indeterminate = row.mixed;
      c.addEventListener("change", () => commit(c.checked ? 1 : 0));
      return c;
    }
    const numeric = row.type === "Float" || row.type === "Double" || IntTypes.test(row.type);
    const i = el("input");
    i.type = "text";
    i.className = numeric ? "num" : "";
    i.value = row.mixed ? "" : shown === null || shown === undefined ? "" : String(shown);
    i.placeholder = row.mixed ? "mixed" : "";
    const done = () => {
      if (row.mixed && i.value === "") return;
      if (!row.mixed && i.value === String(shown ?? "")) return;
      if (numeric) {
        const n = Number(i.value);
        if (i.value.trim() === "" || Number.isNaN(n)) {
          i.classList.add("bad");
          return;
        }
        i.classList.remove("bad");
        const big = /64$/.test(row.type) && typeof shown === "string";
        commit(wrap(row.type === "Float" ? Math.fround(n) : IntTypes.test(row.type) ? (big ? String(Math.trunc(n)) : Math.trunc(n)) : n));
      } else commit(wrap(i.value));
    };
    // One commit a value: Enter leaves the box and its change event commits (EDGEweb's scripted run: Enter and then
    // the box losing focus to the question committed twice, and the question came twice).
    i.addEventListener("change", done);
    i.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        i.blur();
      }
      if (e.key === "Escape") i.value = row.mixed ? "" : String(shown ?? "");
    });
    return i;
  };
  const propSection = (title: string, tip: string, rows: PropRowInfo[], target: "entry" | "node", entries: number[]) => {
    const box = el("div", "propsection");
    const head = el("div", "prophead", title);
    head.title = tip;
    box.append(head);
    if (!rows.length) box.append(el("div", "dim propnone", "Nothing all of them share that can be set here."));
    for (const r of rows) {
      const line = el("div", "proprow");
      const name = el("span", "propname", r.name);
      name.title = `${r.name} (${r.type})${r.mixed ? "\nNot the same on all of them" : ""}`;
      const cell = el("span", "propvalue");
      cell.append(
        propEditor(r, (value) => {
          source.setProp!(entries, target, r.name, value).then(
            () => refreshProps(),
            (e) => source.say?.(e instanceof Error ? e.message : String(e)),
          );
        }),
      );
      line.append(name, el("span", "dim proptype", r.type), cell);
      box.append(line);
    }
    return box;
  };
  /** Reads what the selection shares again, when the tab shows (after the selection settles). */
  const refreshProps = () => {
    if (!source.props || propPane.hidden) return;
    clearTimeout(propsTimer);
    propsTimer = setTimeout(() => {
      const entries = selectedEntries();
      const mine = ++propsAsked;
      if (!entries.length) {
        propPane.replaceChildren(el("div", "dim propnone", selection.length ? "The selection holds nothing of this sector's own (a layer's things are changed in their own sector)." : "Select things in the view, or with a script, to see what they share and change it on all of them."));
        return;
      }
      propPane.replaceChildren(el("div", "dim propnone", `Reading ${entries.length.toLocaleString()} node data entr${entries.length === 1 ? "y" : "ies"}…`));
      source.props!(entries).then(
        (p) => {
          if (mine !== propsAsked) return;
          const kinds = p.nodeTypes.length === 1 ? p.nodeTypes[0] : `${p.nodeTypes.length} kinds`;
          const head = el("div", "dim propsummary", `${p.entries.toLocaleString()} node data entr${p.entries === 1 ? "y" : "ies"}, naming ${p.nodes.toLocaleString()} node${p.nodes === 1 ? "" : "s"} (${kinds}).${p.game ? " The game's copy: a change asks to add the sector to the project." : " A change asks first, with how many values it changes."}`);
          propPane.replaceChildren(
            head,
            propSection(`Node data · ${p.entryType}`, "Each selected thing's node data entry: where it streams, its flags and priority", p.entryProps, "entry", entries),
            propSection(`Node · ${kinds}`, "The nodes the entries name: what they draw and how. Several entries can name one node, such as an instanced mesh's copies", p.nodeProps, "node", entries),
          );
        },
        (e) => {
          if (mine === propsAsked) propPane.replaceChildren(el("div", "error", e instanceof Error ? e.message : String(e)));
        },
      );
    }, 250);
  };

  type LayerState = "off" | "ghost" | "shown";
  const GroupInfo: Record<OverlapLayer["group"], { name: string; tip: string; colour: number }> = {
    neighbours: { name: "Neighbours", tip: "Sectors of the same kind and level beside this one", colour: 0x4fc3f7 },
    levels: { name: "Other levels", tip: "Sectors of the same kind at other levels: coarser ones hold big things and what is seen from far", colour: 0xb39ddb },
    interiors: { name: "Interiors", tip: "Interior sectors: the insides of buildings", colour: 0xffb74d },
    exteriors: { name: "Exteriors", tip: "Exterior sectors", colour: 0x81c784 },
    other: { name: "Other", tip: "Navigation and other kinds", colour: 0x90a4ae },
    global: { name: "Global", tip: "Quest and always-loaded sectors. Many quest sectors load only while their quest runs, so their things may never show at the same time as the rest", colour: 0xf06292 },
  };
  const GroupOrder = Object.keys(GroupInfo) as OverlapLayer["group"][];
  const LayerOpacity = 0.3;
  /** Every ghosted layer's tint: a dark red by default, which the opened sector's pastel colours never are; the
   *  modder can choose another with the swatch in the tab's header, a matter of taste (the owner, 2026-12-02). */
  const DefaultGhostColour = 0xb71c1c;
  const hexOf = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
  const colourOf = (hex: string | undefined) => (hex && /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : undefined);
  let ghostColour = colourOf(source.ghostTint) ?? DefaultGhostColour;
  /** Area's box as a tool asked for it, in place of the Volume's; the modder's own Volume, numbers or scope take over from it. */
  let toolArea: GameBox | null = null;
  const layers: OverlapLayer[] = [];
  const layerState = new Map<string, LayerState>();
  /** Layers drawn whole (Full), by path in lower case; the others draw only their matching things. */
  const fullLayers = new Set<string>();
  const loadingLayers = new Set<string>();
  const collapsed = new Set<string>(["global"]);
  let overlapsStarted = false;
  let overlapRun: { done: number; total: number; finished: boolean; error?: string } = { done: 0, total: 0, finished: false };
  /** The search as the host ran it, for Copy Diagnostics. */
  let overlapQuery: OverlapQuery | null = null;
  /** The tab's settings (docs/design/sector-overlaps.md, O1): helpers and proxies out, the strict test, the whole sector. */
  const ovSettings = { scope: "sector" as "sector" | "area", margin: 0, helpers: false, proxies: false };
  /** Layers whose Why list is open. */
  const whyOpen = new Set<string>();
  /** A Why line clicked on a layer that was off: what to select once the layer is drawn. */
  let pendingWhy: { sector: string; entry: number }[] | null = null;
  const stateOf = (p: string): LayerState => layerState.get(p.toLowerCase()) ?? "off";
  const layerOf = (sector: string) => layers.find((l) => l.path.toLowerCase() === sector.toLowerCase());
  const shortSector = (p: string) => p.slice(p.lastIndexOf("\\") + 1).replace(/\.streamingsector$/i, "");

  const ovHead = el("div", "selhead ovhead");
  const ovStatus = el("span", "selcount ovstatus", "");
  const ovCopy = iconButton(Icons.copy, "Copy Diagnostics: the search, its counts, what was left out and each layer's matches, as text");
  const ovAllOff = iconButton(Icons.clear, "All Off: turn every layer off");
  const ovAgain = iconButton(Icons.again, "Search Again: the same search, on the files as they are now");
  ovAgain.addEventListener("click", () => runOverlaps());
  // The ghost tint: a swatch that opens the colour picker; the layers follow as it moves, and it is kept once chosen.
  const tintBox = el("label", "ovtint");
  tintBox.title = "Ghost tint: the colour ghosted layers are drawn in. Click to choose another";
  const tint = el("input");
  tint.type = "color";
  tint.value = hexOf(ghostColour);
  tintBox.append(tint);
  const tintReset = iconButton(Icons.back, `Default Tint: back to dark red (${hexOf(DefaultGhostColour)})`);
  tintReset.hidden = ghostColour === DefaultGhostColour;
  const setGhostColour = (c: number, keep: boolean) => {
    ghostColour = c;
    tint.value = hexOf(c);
    tintReset.hidden = c === DefaultGhostColour;
    for (const l of layers) if (stateOf(l.path) === "ghost") view.setSectorLook(l.path, { colour: c, opacity: LayerOpacity });
    if (keep) source.onGhostTint?.(c === DefaultGhostColour ? null : hexOf(c));
  };
  tint.addEventListener("input", () => setGhostColour(colourOf(tint.value) ?? ghostColour, false));
  tint.addEventListener("change", () => setGhostColour(colourOf(tint.value) ?? ghostColour, true));
  tintReset.addEventListener("click", () => setGhostColour(DefaultGhostColour, true));
  ovHead.append(ovStatus, ovAgain, tintBox, tintReset, ovCopy, ovAllOff);
  // The search's settings: Sector or Area, Nearby, Helpers, Proxies.
  const ovControls = el("div", "ovcontrols");
  const scopeSector = button("Sector", "Sector: the sectors whose things meet this sector's own things, each by its own box", true);
  const scopeArea = button("Area", "Area: the sectors whose things are in a box: the Volume, numbers typed below, or a box around the camera");
  const checkBox = (label: string, title: string) => {
    const box = el("label", "ovcheck");
    box.title = title;
    const input = el("input");
    input.type = "checkbox";
    box.append(input, document.createTextNode(label));
    return { box, input };
  };
  const nearbyBox = el("label", "ovcheck");
  nearbyBox.title = "Nearby: metres every box grows by before the test. 0 finds only things that touch";
  const nearby = el("input");
  nearby.type = "number";
  nearby.min = "0";
  nearby.step = "1";
  nearby.value = "0";
  nearby.className = "num ovnum";
  nearbyBox.append(document.createTextNode("Nearby"), nearby, document.createTextNode("m"));
  const helpersCheck = checkBox("Helpers", "Helpers: occluders, collision, sound, navigation, crowds, areas and light volumes take part. Off: only what the game draws");
  const proxiesCheck = checkBox("Proxies", "Proxies: the stand-in meshes the game draws from far take part. A proxy mesh the game never hides up close counts as detail and always takes part");
  ovControls.append(scopeSector, scopeArea, nearbyBox, helpersCheck.box, proxiesCheck.box);
  // Area: the Volume's box in the game's axes, typed or set around the camera; the same box the Volume tool draws.
  const ovArea = el("div", "ovarea");
  ovArea.hidden = true;
  const areaInputs = ["min X", "min Y", "min Z", "max X", "max Y", "max Z"].map((name) => {
    const i = el("input");
    i.type = "number";
    i.step = "1";
    i.className = "num ovnum";
    i.placeholder = name;
    i.title = `The area's ${name}, in the game's metres (Z up)`;
    return i;
  });
  const camButton = button("Camera", "Camera: the area as a box around what the camera looks at (the point it orbits), the radius each way");
  const radiusBox = el("label", "ovcheck");
  radiusBox.title = "The box around the camera: metres each way";
  const radius = el("input");
  radius.type = "number";
  radius.min = "1";
  radius.value = "50";
  radius.className = "num ovnum";
  radiusBox.append(radius, document.createTextNode("m"));
  // Min and Max each keep their three boxes on one line, however narrow the panel is.
  const corner = (name: string, inputs: HTMLElement[]) => {
    const line = el("div", "ovcorner");
    line.append(el("span", "dim", name), ...inputs);
    return line;
  };
  const camera = el("span", "ovcamera");
  camera.append(camButton, radiusBox);
  ovArea.append(corner("Min", areaInputs.slice(0, 3)), corner("Max", areaInputs.slice(3)), camera);
  // Shown while a search reads each sector, not when the world index answers it. Its button stays here, where VS Code's
  // own question goes away after some seconds (EDGEweb's WQ3, 2026-12-15).
  const ovNote = el("div", "dim ovnote");
  const ovBuild = el("button", "", "Build World Index");
  ovBuild.title = "Read every sector of the game once (about half an hour, about 900 MB on disk). A search then takes seconds, and finds things past their own sector's box too";
  ovBuild.hidden = !source.buildWorldIndex;
  ovBuild.addEventListener("click", () => {
    ovBuild.disabled = true;
    void source.buildWorldIndex?.().finally(() => (ovBuild.disabled = false));
  });
  ovNote.append(el("span", "", "Without the world index, each nearby sector is read, and a thing past its own sector's box is not seen."), ovBuild);
  ovNote.hidden = true;
  const ovList = el("div", "selrows ovlist");
  const ovEmpty = el("div", "dim selempty", "");
  ovPane.append(ovHead, ovControls, ovArea, ovNote, ovList, ovEmpty);

  /** The volume (glTF axes, Y up) as a box in the game's axes (Z up), and back. */
  const gameBoxOf = (b: THREE.Box3): GameBox => ({ min: [b.min.x, -b.max.z, b.min.y], max: [b.max.x, -b.min.z, b.max.y] });
  const gltfBoxOf = (g: GameBox) => new THREE.Box3(new THREE.Vector3(g.min[0], g.min[2], -g.max[1]), new THREE.Vector3(g.max[0], g.max[2], -g.min[1]));
  const fillArea = () => {
    const b = view.volume.box;
    const g = toolArea ?? (b ? gameBoxOf(b) : null);
    areaInputs.forEach((i, k) => {
      if (document.activeElement !== i) i.value = g ? String(Math.round((k < 3 ? g.min[k] : g.max[k - 3]) * 10) / 10) : "";
    });
  };
  let runTimer: ReturnType<typeof setTimeout> | undefined;
  const scheduleRun = (ms = 400) => {
    clearTimeout(runTimer);
    runTimer = setTimeout(() => runOverlaps(), ms);
  };
  const setScope = (scope: "sector" | "area", tool = false) => {
    if (!tool) toolArea = null;
    ovSettings.scope = scope;
    scopeSector.classList.toggle("on", scope === "sector");
    scopeArea.classList.toggle("on", scope === "area");
    ovArea.hidden = scope !== "area";
    fillArea();
    scheduleRun(0);
  };
  scopeSector.addEventListener("click", () => setScope("sector"));
  scopeArea.addEventListener("click", () => setScope("area"));
  nearby.addEventListener("change", () => {
    const n = Number(nearby.value);
    ovSettings.margin = Number.isFinite(n) && n > 0 ? n : 0;
    nearby.value = String(ovSettings.margin);
    scheduleRun(0);
  });
  helpersCheck.input.addEventListener("change", () => {
    ovSettings.helpers = helpersCheck.input.checked;
    scheduleRun(0);
  });
  proxiesCheck.input.addEventListener("change", () => {
    ovSettings.proxies = proxiesCheck.input.checked;
    scheduleRun(0);
  });
  for (const i of areaInputs)
    i.addEventListener("change", () => {
      const v = areaInputs.map((x) => Number(x.value));
      if (areaInputs.some((x) => x.value.trim() === "") || !v.every(Number.isFinite)) return;
      const g = { min: v.slice(0, 3).map((x, k) => Math.min(x, v[k + 3])), max: v.slice(0, 3).map((x, k) => Math.max(x, v[k + 3])) };
      view.volume.set(gltfBoxOf(g));
    });
  camButton.addEventListener("click", () => {
    const r = Math.max(1, Number(radius.value) || 50);
    // The point it orbits: a framed view's camera stands far off, often in the air.
    const [x, y, z] = view.camera.pose.target;
    view.volume.set(new THREE.Box3(new THREE.Vector3(x - r, y - r, z - r), new THREE.Vector3(x + r, y + r, z + r)));
  });
  // The volume drawn, moved or typed: the numbers follow, and Area searches again once it settles.
  view.volume.onChange(() => {
    toolArea = null;
    fillArea();
    if (ovSettings.scope === "area" && overlapsStarted) scheduleRun(800);
  });

  const sendLayers = () => {
    const on = layers.filter((l) => stateOf(l.path) !== "off").map((l) => l.path);
    source.layers?.(on, on.filter((p) => fullLayers.has(p.toLowerCase()))).catch((e) => source.say?.(e instanceof Error ? e.message : String(e)));
  };
  const setLayers = (list: OverlapLayer[], state: LayerState) => {
    let load = false;
    for (const l of list) {
      const was = stateOf(l.path);
      if (was === state) continue;
      layerState.set(l.path.toLowerCase(), state);
      view.setSectorLook(l.path, state === "ghost" ? { colour: ghostColour, opacity: LayerOpacity } : null);
      if ((was === "off") !== (state === "off")) load = true;
      if (was === "off" && state !== "off") loadingLayers.add(l.path.toLowerCase());
      if (state === "off") loadingLayers.delete(l.path.toLowerCase());
    }
    if (load) sendLayers();
    renderOverlaps();
  };
  ovAllOff.addEventListener("click", () => setLayers(layers, "off"));

  /** Off, Ghost, Shown: three buttons, the one on lit; none lit when a group is mixed. */
  const stateSwitch = (current: LayerState | null, tip: string, set: (s: LayerState) => void) => {
    const box = el("span", "laystate");
    for (const [state, label, what] of [
      ["off", "Off", "not drawn"],
      ["ghost", "Ghost", "drawn see-through in the ghost tint (the swatch above, dark red unless you chose another): the things that matched, or all of it with Full"],
      ["shown", "Shown", "drawn as this sector's things are: the things that matched, or all of it with Full"],
    ] as [LayerState, string, string][]) {
      const b = button(label, `${label}: ${tip} ${what}`, current === state);
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        set(state);
      });
      box.appendChild(b);
    }
    return box;
  };

  const renderOverlaps = () => {
    const n = layers.length;
    ovTab.textContent = n ? `Overlaps (${n.toLocaleString()})` : "Overlaps";
    if (!overlapRun.finished) {
      ovStatus.replaceChildren(el("span", "makespin"), document.createTextNode(overlapRun.total ? ` Checking ${overlapRun.done.toLocaleString()} of ${overlapRun.total.toLocaleString()}…` : " Finding the sectors…"));
      ovStatus.title = "Each sector is read once and kept, so this place is quicker next time";
    } else {
      const area = ovSettings.scope === "area";
      ovStatus.textContent = overlapRun.error ? `Could not finish: ${overlapRun.error}` : area && !overlapQuery ? "Area: no box yet" : `${n.toLocaleString()} sector${n === 1 ? "" : "s"} ${area ? "in the area" : "reach in"}`;
      const q = overlapQuery;
      ovStatus.title = q
        ? `${q.scope === "area" ? "The area" : `${q.footprint.toLocaleString()} of this sector's things`} tested against ${q.candidates.toLocaleString()} sectors${q.via === "index" ? ", from the world index" : ", each read as it goes (Build World Index answers in seconds)"}.${q.things.leftOut ? ` ${q.things.leftOut} of this sector's things left out (Copy Diagnostics names them).` : ""}`
        : "";
    }
    ovNote.hidden = overlapQuery?.via !== "streaming";
    ovAgain.hidden = !overlapRun.finished;
    ovCopy.hidden = !overlapQuery || !overlapRun.finished || !source.copy;
    ovAllOff.hidden = !layers.some((l) => stateOf(l.path) !== "off");
    ovEmpty.hidden = n > 0 || !overlapRun.finished;
    ovEmpty.textContent = overlapRun.error
      ? ""
      : ovSettings.scope === "area"
        ? overlapQuery
          ? "No other sector's things are in the area."
          : "Draw a Volume, type a box above, or click Camera."
        : "No other sector's things reach into this one.";
    const out: HTMLElement[] = [];
    for (const g of GroupOrder) {
      const list = layers.filter((l) => l.group === g);
      if (!list.length) continue;
      const info = GroupInfo[g];
      const states = new Set(list.map((l) => stateOf(l.path)));
      const gh = el("div", "ovgroup");
      gh.title = info.tip;
      const caret = el("span", "ovcaret", collapsed.has(g) ? "▸" : "▾");
      const swatch = el("span", "ovswatch");
      swatch.style.background = `#${info.colour.toString(16).padStart(6, "0")}`;
      gh.append(caret, swatch, el("span", "ovgname", `${info.name} (${list.length.toLocaleString()})`), stateSwitch(states.size === 1 ? [...states][0] : null, "every sector in the group", (st) => setLayers(list, st)));
      gh.addEventListener("click", () => {
        if (collapsed.has(g)) collapsed.delete(g);
        else collapsed.add(g);
        renderOverlaps();
      });
      out.push(gh);
      if (collapsed.has(g)) continue;
      for (const l of list) {
        const row = el("div", "ovrow");
        const state = stateOf(l.path);
        const open = whyOpen.has(l.path.toLowerCase());
        const where = ovSettings.scope === "area" ? "are in the area" : "meet this sector's things";
        row.title = `${l.path}\nLevel ${l.level}, ${l.kind}. ${l.reach.toLocaleString()} of its things ${where}${l.byPosition ? ` (${l.byPosition.toLocaleString()} have no box and count by where they stand)` : ""}.${l.leftOut ? `\n${l.leftOut.toLocaleString()} of its things have a box that is wrong and were left out.` : ""}${l.variants ? `\n${l.variants} named variant(s): node ranges a quest switches on or off.` : ""}${l.replaces ? "\nPhantom Liberty's copy, which the game streams in place of the base game's." : ""}${l.project ? "\nThe project's own copy is the one drawn." : ""}\nClick for why it is listed.`;
        row.addEventListener("click", () => {
          const key = l.path.toLowerCase();
          if (whyOpen.has(key)) whyOpen.delete(key);
          else whyOpen.add(key);
          renderOverlaps();
        });
        row.appendChild(el("span", "ovcaret", open ? "▾" : "▸"));
        const name = el("span", "selname", shortSector(l.path));
        const meta = el("span", "dim ovmeta", `${l.reach.toLocaleString()}`);
        meta.title = "Things that reach in";
        row.append(name, meta);
        if (l.project) row.appendChild(el("span", "ovtag", "project"));
        if (l.replaces) row.appendChild(el("span", "ovtag", "PL"));
        if (loadingLayers.has(l.path.toLowerCase())) row.appendChild(el("span", "makespin"));
        // Its controls stay together: a narrow panel puts them on a second line, and the name keeps its room.
        const acts = el("span", "ovacts");
        // Full: the whole sector, not only the things that matched; for this row, and only while it is on.
        if (state !== "off") {
          const key = l.path.toLowerCase();
          const full = el("label", "ovfull");
          full.title = `Full: draw the whole sector. Off, only its ${l.reach.toLocaleString()} thing${l.reach === 1 ? "" : "s"} that ${ovSettings.scope === "area" ? "are in the area" : "meet this sector's"} are drawn`;
          const box = document.createElement("input");
          box.type = "checkbox";
          box.checked = fullLayers.has(key);
          full.addEventListener("click", (e) => e.stopPropagation());
          box.addEventListener("change", () => {
            if (box.checked) fullLayers.add(key);
            else fullLayers.delete(key);
            loadingLayers.add(key);
            sendLayers();
            renderOverlaps();
          });
          full.append(box, document.createTextNode("Full"));
          acts.appendChild(full);
        }
        acts.appendChild(stateSwitch(state, "this sector", (st) => setLayers([l], st)));
        if (source.openSector) {
          const open = iconButton(Icons.open, "Open: this sector in its own tab");
          open.addEventListener("click", (e) => {
            e.stopPropagation();
            source.openSector!(l.path).catch((err) => source.say?.(err instanceof Error ? err.message : String(err)));
          });
          acts.appendChild(open);
        }
        row.appendChild(acts);
        out.push(row);
        if (open) out.push(...whyLines(l));
      }
    }
    ovList.replaceChildren(...out);
  };

  // ---- Why: each layer's matches, a click selecting both things (sector-overlaps.md, O1) ----
  const fmtBox = (b: GameBox) => `${b.min.map((v) => Math.round(v * 10) / 10).join(", ")} .. ${b.max.map((v) => Math.round(v * 10) / 10).join(", ")}`;
  const thingName = (t: OverlapThing) => (t.resource ? fileName(t.resource) : t.class.replace(/^world/, ""));
  const thingTip = (t: OverlapThing, sector: string) =>
    `${shortSector(sector)} #${t.entry}: ${t.class} (${t.role})${t.resource ? `\n${t.resource}` : ""}\n${t.byPosition ? `stands at ${t.box.min.map((v) => Math.round(v * 10) / 10).join(", ")} (no box: its position counts)` : `box ${fmtBox(t.box)}`}${t.group ? "\nAn instanced mesh: its box covers all its copies" : ""}`;
  const whyLines = (l: OverlapLayer): HTMLElement[] => {
    const lines: HTMLElement[] = [];
    for (const m of l.matches) {
      const line = el("div", "ovwhy");
      line.append(el("span", "", `#${m.thing.entry} ${thingName(m.thing)}${m.thing.byPosition ? " (position)" : ""}${m.thing.group ? " (group)" : ""}`), el("span", "ovmeets", "↔"), el("span", "", m.meets ? `#${m.meets.entry} ${thingName(m.meets)}` : "the area"));
      line.title = `${thingTip(m.thing, l.path)}\n\nmeets ${m.meets ? thingTip(m.meets, source.sector) : `the area ${overlapQuery?.area ? fmtBox(overlapQuery.area) : ""}`}${overlapQuery?.margin ? `\n(each box grown by ${overlapQuery.margin} m: Nearby)` : ""}\n\nClick to select ${m.meets ? "both" : "it"}${stateOf(l.path) === "off" ? "; the layer is turned on first" : ""}.`;
      line.addEventListener("click", () => whyPick(l, m));
      lines.push(line);
    }
    if (l.reach > l.matches.length) lines.push(el("div", "dim ovwhy", `and ${(l.reach - l.matches.length).toLocaleString()} more`));
    return lines;
  };
  /** A sector's node data entry as the id it is drawn with: an instanced mesh by its first copy. */
  const idIn = (sector: string, entry: number) => {
    const own = `${sector}#${entry}`;
    return drawnAs.has(own) || markerOf.has(own) || !drawnAs.has(`${own}.0`) ? own : `${own}.0`;
  };
  const selectThings = (things: { sector: string; entry: number }[]) => {
    const ids = things.map((t) => idIn(t.sector, t.entry));
    select(ids, ids[0]);
    view.frame(ids);
  };
  const whyPick = (l: OverlapLayer, m: OverlapLayer["matches"][number]) => {
    const things = [...(m.meets ? [{ sector: source.sector, entry: m.meets.entry }] : []), { sector: l.path, entry: m.thing.entry }];
    if (stateOf(l.path) === "off") {
      // Drawn first: the selection waits for the layer to load.
      pendingWhy = things;
      setLayers([l], "shown");
      return;
    }
    selectThings(things);
  };

  ovCopy.addEventListener("click", () => {
    const q = overlapQuery;
    if (!q || !source.copy) return;
    const lines = [
      `Overlaps of ${q.sector}`,
      `Scope: ${q.scope === "area" && q.area ? `area ${fmtBox(q.area)}` : "the whole sector"}; Nearby ${q.margin} m; Helpers ${q.helpers ? "on" : "off"}; Proxies ${q.proxies ? "on" : "off"}`,
      `This sector: ${q.things.total} things, ${q.things.boxes} with a box, ${q.things.byPosition} by position only, ${q.things.leftOut} left out; the footprint ${q.footprint} things${q.box ? `, extent ${fmtBox(q.box)}` : ""}`,
      q.via === "index"
        ? `Candidates: ${q.candidates} sectors with a thing in that extent (from the world index: a thing past its own sector's streaming box is seen too)`
        : `Candidates: ${q.candidates} sectors whose streaming box meets that extent (found by streaming boxes: a thing past its own sector's box is not seen)`,
      ...(q.leftOut.length ? ["Left out in this sector:", ...q.leftOut.map((t) => `  #${t.entry} ${t.class}${t.resource ? ` ${t.resource}` : ""}: ${t.why}`)] : []),
      `Layers: ${layers.length}`,
    ];
    for (const g of GroupOrder)
      for (const l of layers.filter((x) => x.group === g)) {
        lines.push(`${GroupInfo[g].name}: ${l.path} (level ${l.level}, ${l.kind}): ${l.reach} things${l.byPosition ? `, ${l.byPosition} by position` : ""}${l.leftOut ? `, ${l.leftOut} left out there` : ""}`);
        for (const m of l.matches) lines.push(`  #${m.thing.entry} ${m.thing.class}${m.thing.resource ? ` ${m.thing.resource}` : ""} [${fmtBox(m.thing.box)}]${m.thing.byPosition ? " by position" : ""}${m.thing.group ? " group box" : ""} meets ${m.meets ? `#${m.meets.entry} ${m.meets.class}${m.meets.resource ? ` ${m.meets.resource}` : ""} [${fmtBox(m.meets.box)}]` : "the area"}`);
        if (l.reach > l.matches.length) lines.push(`  and ${l.reach - l.matches.length} more`);
      }
    source.copy(lines.join("\n")).catch((e) => source.say?.(e instanceof Error ? e.message : String(e)));
  });

  /** A search with the tab's settings; a new one stops the last. Layers still found keep their state, the rest go off when it ends. */
  const runOverlaps = () => {
    if (!source.overlaps) return;
    overlapsStarted = true;
    const box = view.volume.box;
    const area = ovSettings.scope === "area" ? (toolArea ?? (box ? gameBoxOf(box) : null)) : null;
    layers.length = 0;
    overlapQuery = null;
    whyOpen.clear();
    if (ovSettings.scope === "area" && !area) {
      overlapRun = { done: 0, total: 0, finished: true };
      dropGoneLayers();
      renderOverlaps();
      return;
    }
    overlapRun = { done: 0, total: 0, finished: false };
    renderOverlaps();
    source.overlaps({ margin: ovSettings.margin, helpers: ovSettings.helpers, proxies: ovSettings.proxies, area }).catch((e) => {
      overlapRun = { ...overlapRun, finished: true, error: e instanceof Error ? e.message : String(e) };
      endOverlaps(overlapRun.error);
      renderOverlaps();
    });
  };
  /** A search ended, or failed: a tool that asked for it gets its sectors drawn, and its answer. */
  const endOverlaps = (error?: string) => {
    dropGoneLayers();
    const asked = sectorsAsked;
    sectorsAsked = null;
    if (!asked) return;
    if (error) return source.tools?.answer(asked.ask, null, error);
    setLayers([...layers], asked.state);
    source.tools?.answer(asked.ask, layers.map((l) => ({ sector: l.path, things: l.reach })));
  };
  /** After a search: a layer turned on that it no longer lists is turned off and unloaded. */
  const dropGoneLayers = () => {
    let gone = false;
    for (const [key, state] of layerState) {
      if (state === "off" || layerOf(key)) continue;
      layerState.set(key, "off");
      view.setSectorLook(key, null);
      loadingLayers.delete(key);
      gone = true;
    }
    if (gone) sendLayers();
  };
  const startOverlaps = () => {
    if (overlapsStarted || !source.overlaps) return;
    runOverlaps();
  };
  ovTab.hidden = !source.overlaps;
  const MaxRows = 500;
  const fileName = (p: string) => p.slice(p.lastIndexOf("\\") + 1);
  const labelOf = (id: string) => {
    const tool = overlayItemOf(id) ? toolItem(id) : null;
    if (tool) return { kind: tool.item.kind, name: tool.name };
    const w = drawnAs.get(id);
    if (w) return { kind: "mesh", name: fileName(w.mesh) };
    const mk = markerOf.get(id);
    return { kind: mk?.kind ?? "thing", name: mk?.class ?? "" };
  };
  /** "#12", "exterior_-20_7_-1_0#12" for another sector's thing, or the tool's name for a tool's. */
  const entryOf = (id: string) => {
    if (overlayItemOf(id)) return toolItem(id)?.of.name ?? "";
    const cut = id.lastIndexOf("#");
    const sector = id.slice(0, cut);
    return sector.toLowerCase() === source.sector.toLowerCase() ? id.slice(cut) : `${sector.slice(sector.lastIndexOf("\\") + 1).replace(/\.streamingsector$/i, "")}${id.slice(cut)}`;
  };
  const runAction = (action: "openInEdgemat" | "openMesh" | "addMesh", what: { mesh: string; appearance?: string }) => {
    source.action?.(action, what.mesh, what.appearance).catch((e) => source.say?.(e instanceof Error ? e.message : String(e)));
  };
  const rowFor = (id: string) => {
    const { kind, name } = labelOf(id);
    const what = drawnAs.get(id);
    const row = el("div", `selrow${id === picked ? " current" : ""}`);
    row.dataset.id = id;
    row.title = `${toolItem(id)?.about ?? id}${what ? `\n${what.mesh}${what.appearance ? ` · ${what.appearance}` : ""}` : ""}\nClick: fly to it. Ctrl+click: take it out`;
    row.append(el("span", "dim selkind", kind), el("span", "selname", name), el("span", "dim mono selentry", entryOf(id)));
    const acts = el("span", "selacts");
    const rowButton = (icon: string, title: string, run: () => void) => {
      const b = iconButton(icon, title);
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        run();
      });
      acts.appendChild(b);
    };
    rowButton(Icons.flyTo, "Fly To: the camera to it", () => {
      setCurrent(id);
      view.flyTo([id]);
    });
    const path = pathOf(id);
    if (path)
      rowButton(Icons.tree, "Show in Tree: its node data entry", () => {
        setCurrent(id);
        source.showInTree(path, copyOf(id));
      });
    if (source.showInGame && gameEntryOf(id))
      rowButton(Icons.game, "Show in Game: EDGEbuilder's camera to it in the running game", () => {
        setCurrent(id);
        showInGame(id);
      });
    rowButton(Icons.only, what ? "Only: keep only the selected things that draw this mesh" : "Only: keep only this one in the selection", () => {
      const keep = what ? selection.filter((x) => drawnAs.get(x)?.mesh.toLowerCase() === what.mesh.toLowerCase()) : [id];
      select(keep, id);
    });
    if (what)
      rowButton(Icons.copies, "All Copies: select everything drawn here with this mesh too", () => {
        const mesh = what.mesh.toLowerCase();
        // Added to what is selected, so nothing is lost; Only leaves this mesh alone.
        select([...new Set([...selection, ...[...drawnAs].filter(([, d]) => d.mesh.toLowerCase() === mesh).map(([x]) => x)])], id);
      });
    if (what && source.action) {
      rowButton(Icons.mesh, "View in 3D: its mesh on its own, on the appearance it has here", () => runAction("openMesh", what));
      rowButton(Icons.material, "Open in EDGEmat: the mesh on EDGEmat's Desk at this node's appearance", () => runAction("openInEdgemat", what));
      rowButton(Icons.add, "Add Mesh to Project: a change to it shows everywhere the game uses this mesh", () => runAction("addMesh", what));
    }
    rowButton(Icons.clear, "Take Out: of the selection", () => toggle(id));
    row.appendChild(acts);
    row.addEventListener("click", (e) => {
      if (e.ctrlKey || e.metaKey) return toggle(id);
      setCurrent(id);
      view.flyTo([id]);
    });
    return row;
  };
  const renderList = () => {
    refreshProps();
    const any = selection.length > 0;
    back.disabled = at <= 0;
    forward.disabled = at >= steps.length - 1;
    head.hidden = !any && back.disabled && forward.disabled;
    for (const b of [frameAll, isolate, copyAll, clearAll]) b.hidden = !any;
    empty.hidden = any;
    count.textContent = any ? `${selection.length.toLocaleString()} selected` : "";
    selTab.textContent = any ? `Selections (${selection.length.toLocaleString()})` : "Selections";
    if (!any) {
      addAll.hidden = true;
      rows.replaceChildren();
      return;
    }
    const sorted = [...selection].sort((a, b) => labelOf(a).name.localeCompare(labelOf(b).name) || a.localeCompare(b, undefined, { numeric: true }));
    const more = sorted.length - MaxRows;
    rows.replaceChildren(...sorted.slice(0, MaxRows).map(rowFor), ...(more > 0 ? [el("div", "dim selmore", `and ${more.toLocaleString()} more`)] : []));
    addAll.hidden = !source.addMeshes || !selection.some((id) => drawnAs.has(id));
    copyAll.hidden = !source.copy;
  };
  frameAll.addEventListener("click", () => view.flyTo(selection));
  clearAll.addEventListener("click", () => choose(null));
  isolate.addEventListener("click", () => {
    if (isolated) endIsolate();
    else if (selection.length) applyIsolate();
  });
  addAll.addEventListener("click", () => {
    const meshes = selection.map((id) => drawnAs.get(id)?.mesh).filter((x): x is string => !!x);
    source.addMeshes?.(meshes).catch((e) => source.say?.(e instanceof Error ? e.message : String(e)));
  });
  copyAll.addEventListener("click", () => {
    const text = selection
      .map((id) => {
        const t = toolItem(id);
        return t ? `${t.of.name}: ${t.of.overlay.title}: ${t.item.id}\t${t.name} at ${t.place}` : `${id}\t${drawnAs.get(id)?.mesh ?? markerOf.get(id)?.class ?? ""}`;
      })
      .join("\n");
    source.copy?.(text).catch((e) => source.say?.(e instanceof Error ? e.message : String(e)));
  });

  renderList();

  // ---- boxes: Shift+drag on the screen, and the volume in the world ----
  const touching = () => touchingButton.classList.contains("on");
  view.onBoxSelect((r, e) => {
    const ids = view.idsInRect(r.x0, r.y0, r.x1, r.y1, { touching: touching() });
    select(e.ctrlKey || e.metaKey ? [...selection, ...ids] : ids, picked);
  });
  let volumeTimer: ReturnType<typeof setTimeout> | undefined;
  const volumeSelect = () => {
    const b = view.volume.box;
    if (b) select(view.idsInBox(b, { touching: touching() }), picked);
  };
  view.volume.onChange((b) => {
    if (!b) {
      volumeButton.classList.remove("on");
      hint.textContent = "";
      return;
    }
    if (!view.volume.drawing) hint.textContent = "";
    // At most ten selections a second while it is dragged.
    volumeTimer ??= setTimeout(() => {
      volumeTimer = undefined;
      volumeSelect();
    }, 100);
  });
  volumeButton.addEventListener("click", () => {
    if (volumeButton.classList.contains("on")) {
      view.volume.clear();
      return;
    }
    placeAsked?.stop();
    view.volume.start();
    volumeButton.classList.add("on");
    hint.textContent = "Drag on the ground for the volume's base, move the mouse for its height, and click. Esc stops.";
    canvas.focus();
  });
  touchingButton.addEventListener("click", () => {
    touchingButton.classList.toggle("on");
    volumeSelect();
  });

  // ---- the picked thing with its materials ----
  /** The placement drawn with its materials now, and what was made for it. */
  let shownReal: string | null = null;
  let realMade: { dispose(): void }[] = [];
  /** The picked thing's rendered materials by name, for a live material's numbers set in place (REDcode #43). */
  const realByName = new Map<string, THREE.Material>();
  let renderToken = 0;
  const putBack = () => {
    if (shownReal) view.restoreMesh(shownReal);
    shownReal = null;
    for (const x of realMade) x.dispose();
    realMade = [];
    realByName.clear();
  };
  /**
   * EDGEmat's maps on each part, by the material the appearance names for its submesh. A part with none (a material
   * the renderer cannot draw, such as a glow or glass without EDGEmat) is drawn plain lit grey: the plain export's own
   * material drew those parts black (EDGEweb's G6, 2026-12-03, the neon sign's tubes and clips).
   */
  const applyMaps = async (scene: THREE.Object3D, r: RenderedThing) => {
    const meshes: THREE.Mesh[] = [];
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
    });
    const made = new Map<string, THREE.Material>();
    let plain: THREE.Material | undefined;
    for (const mesh of meshes) {
      const sub = /submesh_(\d+)/i.exec(mesh.name || mesh.parent?.name || "");
      const own = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const extras = (mesh.userData ?? {}) as { materialNames?: string[] };
      const name = (sub && r.chunkMaterials[Number(sub[1])]) || extras.materialNames?.[0] || own?.name || "";
      const maps = r.maps?.[name];
      if (!maps) {
        if (!plain) {
          plain = plainPart();
          realMade.push(plain);
        }
        mesh.material = plain;
        continue;
      }
      let m = made.get(name);
      if (!m) {
        const rm = await renderedMaterial(maps, texturesInto(realMade));
        m = rm;
        made.set(name, rm);
        realByName.set(name, rm);
        realMade.push({ dispose: () => disposeLive(rm) }, rm);
      }
      mesh.material = m;
    }
  };
  const showMaterials = async () => {
    const token = ++renderToken;
    const on = realButton.classList.contains("on");
    const what = picked ? drawnAs.get(picked) : undefined;
    if (shownReal !== picked || !on) putBack();
    realNote.textContent = "";
    if (!on || !what || !picked || !source.render) return;
    // A tool's materials are on it: those are what the modder wants to see.
    if (view.isDressed(picked)) {
      putBack();
      const whose = [...toolOverlays.values()].filter((o) => o.overlay.visible !== false && o.overlay.meshes?.some((m) => m.mesh.toLowerCase() === what.mesh.toLowerCase()));
      realNote.textContent = `Materials by ${[...new Set(whose.map((o) => o.name))].join(", ")}`;
      realNote.title = "Another tool's materials, on every copy of this mesh. Its checkbox in the Tools tab takes them off";
      return;
    }
    realNote.title = "";
    const id = picked;
    realNote.textContent = "Exporting its materials…";
    try {
      const r = await source.render(what.mesh, what.appearance);
      if (token !== renderToken) return;
      // Drawn again (EDGEmat changed it): what was made for the last drawing goes.
      putBack();
      await view.replaceMesh(id, b64(r.data), (scene) => applyMaps(scene, r));
      if (token !== renderToken) {
        if (picked !== id) view.restoreMesh(id);
        return;
      }
      shownReal = id;
      const rendered = Object.keys(r.maps ?? {});
      const approximate = Object.values(r.maps ?? {}).some((x) => x.fidelity !== "checked");
      const wanted = [...new Set(r.chunkMaterials.filter((x) => x))];
      const missing = wanted.filter((x) => !rendered.includes(x));
      const who = r.desk ? "EDGEmat, from its Desk" : r.edgemat ? "EDGEmat" : "REDcode (EDGEmat's renderer)";
      realNote.textContent = rendered.length
        ? `Materials by ${who}${approximate ? ", approximate" : ""}${missing.length ? `; ${missing.length} not rendered` : ""}`
        : `No materials rendered${r.mapsError ? `: ${r.mapsError}` : ""}`;
      realNote.title = [
        r.desk ? "This mesh is on EDGEmat's Desk: its copy there is drawn, and redrawn as you change it. Only this picked thing shows it; take the entry off the Desk to see the game's again" : "",
        missing.length ? `Not rendered (nothing to show, or not readable): ${missing.join(", ")}` : "",
      ]
        .filter((x) => x)
        .join("\n");
    } catch (e) {
      if (token === renderToken) realNote.textContent = `Could not draw its materials: ${e instanceof Error ? e.message : String(e)}`;
    }
  };
  realButton.addEventListener("click", () => {
    realButton.classList.toggle("on");
    void showMaterials();
  });
  const act = (action: "openInEdgemat" | "openMesh" | "addMesh") => {
    const what = picked ? drawnAs.get(picked) : undefined;
    if (what) runAction(action, what);
  };
  openMesh.addEventListener("click", () => act("openMesh"));
  toEdgemat.addEventListener("click", () => act("openInEdgemat"));
  addMesh.addEventListener("click", () => act("addMesh"));
  everyCopy.addEventListener("click", () => {
    const what = picked ? drawnAs.get(picked) : undefined;
    const at = picked ? gameEntryOf(picked) : null;
    if (what) source.findCopies?.(what.mesh, at?.sector, at?.entry, picked ? copyOf(picked) : undefined).catch((e) => source.say?.(e instanceof Error ? e.message : String(e)));
  });

  // ---- By material: each mesh's material names, read once each while it is on ----
  const named = new Set<string>();
  let naming = false;
  const nameMeshes = async () => {
    if (naming || !source.meshInfo) return;
    naming = true;
    try {
      for (;;) {
        const todo = [...drawnMeshes].filter(([key]) => !named.has(key));
        if (!todo.length || colour.value !== "material") break;
        let i = 0;
        for (const [key, mesh] of todo) {
          if (colour.value !== "material") break;
          named.add(key);
          realNote.textContent = `Reading material names: ${++i} of ${todo.length}`;
          try {
            view.setMaterials(mesh, await meshInfo(mesh));
          } catch {
            // Drawn in its mesh's colour.
          }
        }
      }
    } finally {
      naming = false;
      if (realNote.textContent?.startsWith("Reading material names")) realNote.textContent = "";
    }
  };
  view.onPick((p, e) => {
    const part = p && drawnAs.has(p.id) ? view.partAt(p.id, e.clientX, e.clientY) : null;
    clicked = p && part !== null ? { id: p.id, part } : null;
    if (e.ctrlKey || e.metaKey) {
      if (p) toggle(p.id);
      return;
    }
    // A click on the thing picked already is a pick for a tool too: it may have asked for one since.
    const again = !!p && p.id === picked && selection.length === 1;
    choose(p?.id ?? null);
    if (again) {
      showPart();
      tellTools();
    }
  });
  toTree.addEventListener("click", () => {
    const path = picked ? pathOf(picked) : null;
    if (path) source.showInTree(path, copyOf(picked!));
  });
  toGame.addEventListener("click", () => {
    if (picked) showInGame(picked);
  });
  fit.addEventListener("click", () => view.flyTo(picked ? [picked] : undefined));
  // The view's keys work wherever the view has the keyboard: the 3D view, the list, its buttons, the line under
  // it. A click anywhere in it gives it the keyboard; a text box keeps its own keys (Ctrl+A selects its text).
  container.tabIndex = -1;
  container.addEventListener("pointerdown", (e) => {
    const t = e.target as HTMLElement | null;
    if (t && !t.closest("input, textarea, select, button, [contenteditable]") && !container.contains(document.activeElement)) container.focus({ preventScroll: true });
  });
  container.addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement | null;
    if (t?.closest("input, textarea, select, [contenteditable]")) return;
    const k = e.key.toLowerCase();
    if (k === "f" && !e.ctrlKey && !e.altKey && !e.metaKey) view.flyTo(picked ? [picked] : undefined);
    if (k === "escape") {
      // A place a tool waits for, then a drag of the handles, then the rest.
      if (placeAsked) {
        e.stopPropagation();
        placeAsked.stop();
        return;
      }
      if (view.handles.cancel()) {
        e.stopPropagation();
        return;
      }
      view.volume.clear();
      choose(null);
      endIsolate();
    }
    if (k === "a" && (e.ctrlKey || e.metaKey)) {
      // VS Code's webview hands every key to the workbench from the page's window, and its Select All then runs
      // execCommand("selectAll") in the page: stopped here, before the key reaches the window. The selection
      // guard is for a VS Code that listens earlier.
      e.preventDefault();
      e.stopPropagation();
      selectAllAt = performance.now();
      view.volume.clear();
      select(view.idsShown(), picked);
    }
  });
  // Double-click: pick the thing and fly close to it (the clicks before it picked it already).
  canvas.addEventListener("dblclick", (e) => {
    if (view.placing) return;
    const p = view.pick(e.clientX, e.clientY);
    if (!p) return;
    if (selection.includes(p.id)) setCurrent(p.id);
    else choose(p.id);
    view.flyTo([p.id]);
  });

  let loaded = false;
  let framed = false;
  /** Meshes the page could not draw (the host exported them, three.js could not read them). */
  const failed: { id: string; why: string }[] = [];
  /** Shows the bar: undefined for a moving one (how long is not known yet), else how far, 0 to 1. */
  const busy = (part?: number) => {
    loadBar.hidden = false;
    loadBar.classList.toggle("busy", part === undefined);
    loadFill.style.width = part === undefined ? "" : `${Math.round(Math.max(0, Math.min(1, part)) * 100)}%`;
  };
  const idle = () => {
    loadBar.hidden = true;
    coarser.disabled = false;
    coarser.textContent = "Coarser levels";
    coarser.title = "Also draw the coarser sectors over this one: from above, they hold what is far. Level 0 is only the near layer";
  };
  const load = async (withCoarser: boolean) => {
    progress.textContent = withCoarser ? "Finding the coarser sectors over this one…" : "Reading the sector…";
    busy();
    if (withCoarser) {
      // Left clickable: a click stops it, as the host's newer load cancels the older one's exports and unloads
      // the coarser sectors (EDGEweb's O1 step 12: 26 minutes to go, and no way to turn it off).
      coarser.textContent = "Loading coarser levels…";
      coarser.title = "Click to stop: the coarser sectors loaded so far go, and the exports left are not made";
    }
    try {
      await source.load(withCoarser);
    } catch (e) {
      progress.textContent = `Could not load it: ${e instanceof Error ? e.message : String(e)}`;
      idle();
    }
  };
  coarser.addEventListener("click", () => {
    const on = !coarser.classList.contains("on");
    coarser.classList.toggle("on", on);
    void load(on);
  });
  culling.addEventListener("click", () => {
    const on = !culling.classList.contains("on");
    culling.classList.toggle("on", on);
    view.setOptions({ culling: on ? "streaming" : "none" });
  });
  proxies.addEventListener("change", () => {
    view.setOptions({ proxies: proxies.value as "shown" | "ghost" | "hidden" });
    showStats();
  });
  markerButton.addEventListener("click", () => {
    const on = !markerButton.classList.contains("on");
    markerButton.classList.toggle("on", on);
    view.setOptions({ markers: on });
  });
  colour.addEventListener("change", () => {
    view.setOptions({ colourBy: colour.value as "mesh" | "material" });
    if (colour.value === "material") void nameMeshes();
  });

  // ---- scripts: the host's menu; while one runs, the button stops it ----
  let scriptRunning = false;
  /** The selection's node data entries in this sector, each once. */
  const selectedEntries = () => [
    ...new Set(
      selection
        .map((id) => pathOf(id))
        .filter((p): p is string => !!p)
        .map((p) => Number(p.slice("nodeData.Data.".length))),
    ),
  ];
  /** A node data entry's ids as drawn, by its id in any sector: itself, or each copy of an instanced mesh. */
  const idsOfId = (own: string) => {
    if (drawnAs.has(own) || markerOf.has(own)) return [own];
    const copies = [...drawnAs.keys()].filter((id) => id.startsWith(`${own}.`));
    return copies.length ? copies : [own];
  };
  const idsOfEntry = (n: number) => idsOfId(`${source.sector}#${n}`);
  /** The selection as node data entries by id, each once (an instanced mesh's copies are one entry). */
  const selectedIdsOfEntries = () => [...new Set(selection.filter((id) => !overlayItemOf(id)).map((id) => id.replace(/(#\d+)\.\d+$/, "$1")))];
  const showScript = (m: Extract<SectorMessage, { type: "sectorScript" }>) => {
    scriptRunning = m.state === "running";
    scriptsButton.classList.toggle("on", scriptRunning);
    if (scriptRunning) {
      const spin = el("span", "makespin");
      const count = m.total ? ` ${(m.done ?? 0).toLocaleString()} of ${m.total.toLocaleString()}` : "";
      scriptsButton.replaceChildren(spin, document.createTextNode(` Stop${count}`));
      scriptsButton.title = `Stop "${m.name}"`;
      scriptLine.textContent = m.note ?? `${m.name}…`;
      return;
    }
    scriptsButton.replaceChildren(document.createTextNode("Scripts"));
    scriptsButton.title = "Run a script on every node or on the selection: find nodes, select them, change values. New Script, Edit, Debug";
    scriptLine.textContent = m.line ?? "";
    scriptLine.title = m.line ?? "";
    if (m.state === "done" && m.selected) {
      const before = selection.length;
      const ids = m.selectedIds ? m.selectedIds.flatMap(idsOfId) : m.selected.flatMap(idsOfEntry);
      select(ids, ids[0] ?? null);
      // How the list changed, in rows (an instanced node is a row per copy it draws): a run that adds copies to a
      // selection already holding many could not be told apart from one that did nothing (the owner, 2026-11-24).
      const change = `selection ${before.toLocaleString()} → ${ids.length.toLocaleString()}`;
      scriptLine.textContent = `${m.line ?? ""} · ${change}`;
      scriptLine.title = scriptLine.textContent;
    }
  };
  scriptsButton.addEventListener("click", () => {
    if (scriptRunning) {
      source.stopScript?.().catch((e) => source.say?.(e instanceof Error ? e.message : String(e)));
      return;
    }
    source.scripts?.(selectedEntries(), selectedIdsOfEntries()).catch((e) => source.say?.(e instanceof Error ? e.message : String(e)));
  });

  const pendingSelect = source.select;
  const selectEntry = (pick: SectorPick, options?: { quiet?: boolean }) => {
    const flyTo = typeof pick === "object" && !Array.isArray(pick);
    const entry = flyTo ? pick.entries : pick;
    // An instanced mesh's node is drawn as its copies: its first copy stands for it, unless one is named.
    const ids = (Array.isArray(entry) ? entry : [entry]).map((n) => {
      const own = `${source.sector}#${n}`;
      if (typeof n === "string") return drawnAs.has(own) || markerOf.has(own) ? own : `${source.sector}#${n.split(".")[0]}`;
      return !drawnAs.has(own) && drawnAs.has(`${own}.0`) ? `${own}.0` : own;
    });
    quietPick = !!options?.quiet;
    try {
      select(ids, ids[0]);
    } finally {
      quietPick = false;
    }
    view.frame(flyTo ? ids.slice(0, 1) : ids);
  };

  // Where the tab was left (the owner, 2026-12-16: a window reload lost the place and the selection).
  const leftAt = pendingSelect === undefined && source.restore?.position?.length === 3 && source.restore.target?.length === 3 ? source.restore : undefined;
  /** The first view: where the tab was left, else the whole sector. frame first, for the camera's near and far. */
  const firstView = () => {
    view.frame();
    if (leftAt) view.camera.setPose({ position: leftAt.position, target: leftAt.target });
    toolShow?.again();
  };
  /** The selection it was left with, once everything is drawn; the camera stays where it is now. */
  const selectBack = (place: SectorPlace) => {
    const ids = (place.ids ?? []).filter((id) => drawnAs.has(id) || markerOf.has(id) || view.overlayItem(id));
    if (!ids.length) return;
    const now = view.camera.pose;
    toolPick = true;
    try {
      select(ids, place.current);
    } finally {
      toolPick = false;
    }
    view.frame(ids);
    view.camera.setPose(now);
    if (place.materials && source.render && !realButton.classList.contains("on")) realButton.click();
  };
  let kept = "";
  const keepPlace = () => {
    if (!loaded || !source.onPlace) return;
    const round = (v: readonly number[]) => v.map((x) => Math.round(x * 1000) / 1000);
    const pose = view.camera.pose;
    const place: SectorPlace = {
      position: round(pose.position),
      target: round(pose.target),
      ids: selection.length <= KeptIds ? selection : [],
      current: picked,
      materials: realButton.classList.contains("on"),
    };
    const text = JSON.stringify(place);
    if (text === kept) return;
    kept = text;
    source.onPlace(place);
  };
  const placeTimer = setInterval(keepPlace, 1000);

  for (const o of source.tools?.overlays ?? []) setTool(o);
  for (const p of source.tools?.panels ?? []) {
    if (p.type === "sectorToolActions") toolPanel.actions(p);
    else toolPanel.section(p);
  }
  if (source.tools?.panels.length) renderTools();
  void load(false);

  return {
    refreshProps,
    receive(m) {
      switch (m.type) {
        case "sectorMesh":
          for (const p of m.placements) drawnAs.set(p.id, { mesh: m.mesh, ...(p.appearance ? { appearance: p.appearance } : {}), ...(p.hide ? { hide: p.hide } : {}), ...(p.class ? { class: p.class } : {}) });
          copiesChanged();
          view.addMesh(m.mesh, b64(m.data), m.placements).then(
            () => {
              drawnMeshes.set(m.mesh.toLowerCase(), m.mesh);
              if (colour.value === "material") {
                // Names already read come at once; the rest join the reading.
                if (named.has(m.mesh.toLowerCase())) void meshInfo(m.mesh).then((list) => view.setMaterials(m.mesh, list), () => undefined);
                else void nameMeshes();
              }
              // The first meshes frame the view once, so it does not jump while the rest arrive.
              if (!framed) {
                framed = true;
                firstView();
              }
            },
            (e) => failed.push({ id: m.mesh, why: e instanceof Error ? e.message : String(e) }),
          );
          return;
        case "sectorMarkers":
          // The opened sector's only: the coarser ones hold tens of thousands, far apart.
          if (m.sector.toLowerCase() !== source.sector.toLowerCase()) return;
          for (const mk of m.markers) markerOf.set(mk.id, mk);
          view.addMarkers(m.markers);
          if (!framed && m.markers.length) {
            framed = true;
            firstView();
          }
          return;
        case "sectorUnload": {
          view.unloadSector(m.sector);
          const prefix = `${m.sector.toLowerCase()}#`;
          for (const id of [...drawnAs.keys()]) if (id.toLowerCase().startsWith(prefix)) drawnAs.delete(id);
          for (const id of [...markerOf.keys()]) if (id.toLowerCase().startsWith(prefix)) markerOf.delete(id);
          copiesChanged();
          if (selection.some((id) => id.toLowerCase().startsWith(prefix))) select(selection.filter((id) => !id.toLowerCase().startsWith(prefix)), picked);
          if (shownReal?.toLowerCase().startsWith(prefix)) {
            shownReal = null;
            for (const x of realMade) x.dispose();
            realMade = [];
          }
          return;
        }
        case "sectorProgress":
          if (m.phase === "reading") {
            progress.textContent = `Reading sectors: ${m.done.toLocaleString()} of ${m.total.toLocaleString()}`;
            busy(m.total ? m.done / m.total : undefined);
          } else if (m.done < m.total) {
            progress.textContent = m.cached
              ? `Drawing meshes from the cache: ${m.done.toLocaleString()} of ${m.total.toLocaleString()}`
              : `Exporting meshes: ${m.done.toLocaleString()} of ${m.total.toLocaleString()}${m.etaMs ? `, about ${seconds(m.etaMs)} left` : ""}`;
            busy(m.done / m.total);
          } else progress.textContent = "";
          progress.title = m.current ?? "";
          return;
        case "sectorToolMesh":
          toolMesh(m);
          return;
        case "sectorOverlay":
          setTool(m);
          return;
        case "sectorOverlayChange":
          changeTool(m.id, m.change);
          return;
        case "sectorOverlayGone":
          dropTool(m.id);
          return;
        case "sectorToolActions":
          toolPanel.actions(m);
          return;
        case "sectorToolSection":
          toolPanel.section(m);
          renderTools();
          if (m.show && m.section) {
            drawer.open();
            showTab("tools");
          }
          return;
        case "sectorAsk":
          answerTool(m);
          return;
        case "sectorAskEnd":
          problemAsks.delete(m.ask);
          if (placeAsked?.ask === m.ask) placeAsked.stop();
          return;
        case "sectorScript":
          showScript(m);
          return;
        case "sectorOverlapQuery":
          overlapQuery = m.query;
          renderOverlaps();
          return;
        case "sectorOverlapLayer":
          if (!layerOf(m.layer.path)) layers.push(m.layer);
          renderOverlaps();
          return;
        case "sectorOverlapProgress":
          overlapRun = { ...overlapRun, done: m.done, total: m.total };
          renderOverlaps();
          return;
        case "sectorOverlapDone":
          overlapRun = { ...overlapRun, finished: true, error: m.error };
          endOverlaps(m.error);
          renderOverlaps();
          return;
        case "sectorDone":
          idle();
          if (loadingLayers.size) {
            loadingLayers.clear();
            renderOverlaps();
          }
          // A Why line clicked while its layer was off: once a load that drew the layer ends.
          if (pendingWhy && m.sectors.some((s) => pendingWhy!.some((t) => t.sector.toLowerCase() === s.toLowerCase() && t.sector.toLowerCase() !== source.sector.toLowerCase()))) {
            const things = pendingWhy;
            pendingWhy = null;
            selectThings(things);
          }
          {
            // Occluders and the like are never drawn in the game: nothing is missing without them.
            const all = [...m.skipped.filter((s) => !s.helper), ...failed];
            progress.textContent = all.length ? `${all.length.toLocaleString()} thing(s) could not be drawn` : "";
            progress.title = all.slice(0, 20).map((s) => `${s.id}: ${s.why}`).join("\n");
          }
          if (!loaded) {
            loaded = true;
            if (pendingSelect !== undefined) selectEntry(pendingSelect);
            else if (leftAt) selectBack(leftAt);
            else if (toolShow) {
              // frame() for the camera's near and far; the camera stays where the tool, or the modder since, put it,
              // or goes on to where it was going: the last meshes can come while it is on its way.
              const now = view.camera.goal;
              view.frame();
              view.camera.setPose(now);
              if (Date.now() - toolShow.at < 2000) toolShow.again();
            } else view.frame();
            toolShow = null;
          }
          // What a tool's looks did not find shows once everything is drawn.
          if (toolOverlays.size) renderTools();
          showStats();
          return;
      }
    },
    selectEntry,
    undone() {
      if (/Ctrl\+Z/.test(scriptLine.textContent ?? "")) {
        scriptLine.textContent = "";
        scriptLine.title = "";
      }
    },
    dispose() {
      clearInterval(statsTimer);
      // The place as it was a moment ago, for the view made in this one's stead (a save, a revert).
      keepPlace();
      clearInterval(placeTimer);
      if (volumeTimer) clearTimeout(volumeTimer);
      clearTimeout(stepTimer);
      clearTimeout(overTimer);
      clearTimeout(copiesTimer);
      renderToken++;
      toolPanel.dispose();
      meshLooks.dispose();
      for (const x of realMade) x.dispose();
      view.dispose();
    },
    refreshMaterials(change) {
      meshLooks.refresh(change);
      if (toolOverlays.size) renderTools();
      const what = picked ? drawnAs.get(picked) : undefined;
      if (!what || !realButton.classList.contains("on")) return;
      const changed = change?.mesh?.toLowerCase();
      const mesh = what.mesh.toLowerCase();
      if (!(!changed || changed === mesh || changed.endsWith(`\\${mesh}`))) return;
      // Only a live material's numbers changed: set them, no new render (REDcode #43).
      const live = change?.uniforms ? Object.entries(change.uniforms) : [];
      if (live.length && live.every(([name]) => realByName.has(name)) && live.every(([name, values]) => setLiveUniforms(realByName.get(name)!, values))) return;
      void showMaterials();
    },
  };
}
