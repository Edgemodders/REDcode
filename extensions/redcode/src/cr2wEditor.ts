// The CR2W editor: a custom editor over a bridge document session. See docs/design/cr2w-editor.md.
//
// The bridge keeps the parsed file; the page reads one node at a time and sends edits as patches. The
// document keeps the forward operations since the last save, so a backup is that log and a bridge
// restart is survived by reopening the file and replaying it.

import { buttonLinks } from "./buttons";
import { readNode, takeBack, type Cr2wNode } from "./cr2wValues";
import { nodeIndexOf, propChanges, sharedProps, type PropsNode } from "./sectorProps";
import { adWords } from "./adScreens";
import { entryLinks, placementsOf } from "./sectorNodes";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import type { BridgeClient } from "./bridgeClient";
import { gameUri, gamePathOfUri } from "./gameFs";
import { gameFieldOfView } from "./gameDisplay";
import { OneOpening } from "./oneOpening";
import { meshGlbFor, meshPayload } from "./meshExport";
import { animsClip, animsGlbFor, animsList, animsSkeleton, baseBodyFor, baseBodyGlb, bodyPayload, entityBodyGlb, readAnimsGlb, type AnimsGlb, type BodyGlb } from "./animsGlb";
import { deformGraphFor, type DeformGraphData } from "./deformGraphData";
import { listSet, memberGlb, newSetSession, placeSet, toMatrix, type SetMember } from "./animsSet";
import { Rigs as AnimRigs, type GamePiece } from "../../../packages/anim-core/src/index";
import { buildWorkspotIndex, listWorkspots, loadWorkspot, loadWorkspotIndex, parseWorkspot, playThrough, searchWorkspots, workspotBodies, type WorkspotBody, type WorkspotIndex, type WorkspotInfo, type WorkspotPlay } from "./workspot";
import { SectorScriptsUi, type ScriptHost } from "./sectorScriptsUi";
import { appearanceOf, cachedGlb, createSectorLoader, findOverlaps, meshMaterials, openWorldIndex, plainGlb, sectorsOver, texturedGlb, worldIndexStatus, type SectorLoader, type SectorRef, type WorldIndex } from "../../../packages/world-view/src/host";
import { sameNodeRef, type SectorPage, type SectorTools } from "./sectorTools";
import { offerWorldIndex } from "./worldIndexCommand";
import { bridgeOver, renderMaterials } from "@edgemodders/edgemat-core";
import { cachedExport, gameCacheReady, glbShape, stampFolder } from "./exportCache";
import { openTab } from "./openTab";
import { itemMesh } from "./itemMesh";
import { pickItem } from "./itemPick";
import { buildClipIndex, loadClipIndex, searchClips, type ClipIndex } from "./clipIndex";
import { deskCopyGamePath, findEdgemat, mapsForWebview, openInEdgemat, type RenderedMaterial } from "./edgemat";
import type { LipSync } from "./lipsync";
import type { PartActionRegistry } from "./partActions";
import { ProjectFolders } from "./project";
import type { TextureViewer } from "./textureViewer";
import type { DocumentInfo, MeshItem, PatchOp, PatchResult } from "./types";

export const Cr2wViewType = "redcode.cr2w";
/**
 * The same editor under a second view type, offered under Open With for .xbm, .json and .csv. VS Code
 * keeps one manifest entry per view type, so a default and an option registration need two names.
 */
export const Cr2wOptionViewType = "redcode.cr2wOption";
/** The tree in its own tab (To Tab). */
export const Cr2wTreeTabType = "redcode.cr2wTree";

/** Which page the editor's markup makes: the editor, the Properties view's grid, or the tree on its own. */
type PageMode = "editor" | "sidebar" | "tree";

/** The view type to open a file with: the default one for the editor's own types, else the option one. */
export function cr2wViewTypeFor(file: string): string {
  return Cr2wExtensions.has(path.extname(file).toLowerCase()) ? Cr2wViewType : Cr2wOptionViewType;
}

/** File types the CR2W editor opens by default. Others get it through Open With. */
export const Cr2wExtensions = new Set([
  ".ent", ".app", ".mesh", ".inkatlas", ".mi", ".mt", ".mlsetup", ".mltemplate", ".mlmask", ".anims", ".animgraph", ".rig",
  ".morphtarget", ".inkwidget", ".inkmenu", ".inkstyle", ".scene", ".quest", ".questphase", ".journal", ".streamingsector", ".streamingblock",
  ".physicalscene", ".workspot", ".cubemap", ".texarray", ".envprobe", ".es", ".gamedef", ".lipmap", ".fp", ".cminimap", ".csv",
  ".inkanim", ".inkfontfamily", ".inkcharcustomization", ".garmentlayerparams", ".behavior", ".effect", ".particle", ".w2mesh",
]);

/**
 * True for the file types the editor owns, and for a .json or .csv that is a CR2W file inside (the
 * localization and C2dArray resources), which the first four bytes tell apart from plain text.
 */
export function opensInCr2wEditor(file: string): boolean {
  const ext = path.extname(file).toLowerCase();
  if (Cr2wExtensions.has(ext)) {
    return true;
  }
  if (ext === ".json" || ext === ".csv") {
    try {
      const fd = fs.openSync(file, "r");
      try {
        const head = Buffer.alloc(4);
        return fs.readSync(fd, head, 0, 4, 0) === 4 && head.toString("latin1") === "CR2W";
      } finally {
        fs.closeSync(fd);
      }
    } catch {
      return false;
    }
  }
  return false;
}

interface Backup {
  ops: PatchOp[];
}

/** The project folder a file under source/archive belongs to, or undefined. */
function projectDirOf(file: string): string | undefined {
  const marker = `${path.sep}${ProjectFolders.archive.toLowerCase()}${path.sep}`;
  const at = file.toLowerCase().indexOf(marker);
  return at >= 0 ? file.slice(0, at) : undefined;
}

/** The source/archive folder of the project a file belongs to, or undefined. */
function archiveRootOf(file: string): string | undefined {
  const dir = projectDirOf(file);
  return dir === undefined ? undefined : path.join(dir, ProjectFolders.archive);
}

/** What the sector view selects (webview/sectorViewer.ts, SectorPick); with flyTo, the camera goes to the first. */
type SectorPick = number | (number | string)[] | string | { entries: (number | string)[]; flyTo: true };

/** EDGEanim, with the command that takes a game clip to its Desk. */
const edgeanimHere = () => (vscode.extensions.getExtension("edgemodders.edgeanim")?.packageJSON as { contributes?: { commands?: { command: string }[] } } | undefined)?.contributes?.commands?.some((c) => c.command === "edgeanim.copyGameClip") ?? false;

/** The game path of a file under a project's source/archive (base\...), or undefined. */
function archiveGamePathOf(file: string): string | undefined {
  const dir = projectDirOf(file);
  return dir === undefined ? undefined : file.slice(dir.length + ProjectFolders.archive.length + 2).split(path.sep).join("\\");
}

/** Per document, the values REDbridge answers whole (src/cr2wValues.ts), by path; cleared when the document changes. */
const valueCaches = new WeakMap<Cr2wDocument, Map<string, { value: unknown; type: string }>>();
function valueCacheOf(document: Cr2wDocument): Map<string, { value: unknown; type: string }> {
  let cache = valueCaches.get(document);
  if (!cache) {
    const made = new Map<string, { value: unknown; type: string }>();
    cache = made;
    valueCaches.set(document, made);
    document.onDidChange(() => made.clear());
    document.onDidReload(() => made.clear());
  }
  return cache;
}

export class Cr2wDocument implements vscode.CustomDocument {
  private readonly changed = new vscode.EventEmitter<vscode.CustomDocumentEditEvent<Cr2wDocument>>();
  readonly onDidChange = this.changed.event;
  private readonly reloaded = new vscode.EventEmitter<string>();
  /** Fired when the pages must refetch what they show: after undo, redo, revert, save or a reopen. */
  readonly onDidReload = this.reloaded.event;
  private readonly disposed = new vscode.EventEmitter<void>();
  /** Fired when VS Code closes the document, so the Properties view can let go of it. */
  readonly onDidDispose = this.disposed.event;

  info: DocumentInfo | undefined;
  /** The forward operations since the last save. Replayed from a backup or after the bridge restarts. */
  log: PatchOp[] = [];
  private openedOn: BridgeClient | undefined;
  private readonly opening = new OneOpening<BridgeClient, DocumentInfo>();
  /** The file's size and time when this document last read or wrote it, to tell another program's change (#59). */
  private diskStamp: string | undefined;
  /** Raised when the file is read again after another program changed it, or it was rebuilt (a clip's Apply): an undo from before no longer fits it. */
  private diskReads = 0;
  /** Edits, saves and reverts run one after another, so a save never overlaps an edit on the bridge. */
  private chain: Promise<unknown> = Promise.resolve();

  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const next = this.chain.then(work, work);
    this.chain = next.catch(() => undefined);
    return next;
  }

  /** Set when the document is a game file opened through the redcode-game scheme: read-only, straight from the archives. */
  readonly gamePath: string | undefined;

  constructor(
    readonly uri: vscode.Uri,
    private readonly logChannel: vscode.OutputChannel,
  ) {
    this.gamePath = gamePathOfUri(uri);
  }

  /** The name shown in the header and the tab. */
  get name(): string {
    return path.basename(this.gamePath ?? this.uri.fsPath);
  }

  get doc(): string {
    if (!this.info) {
      throw new Error("The document is not open on the bridge.");
    }
    return this.info.doc;
  }

  /** Opens the file on this bridge if it is not open there yet, replaying the log after a restart. */
  async ensureOpen(bridge: BridgeClient): Promise<DocumentInfo> {
    // The page and its tab may both ask at the start: they share one opening, its replay included.
    const under = this.opening.under(bridge);
    if (under) return under;
    if (this.info && this.openedOn === bridge) {
      return this.info;
    }
    const stamp = this.stampNow();
    return this.opening.run(
      bridge,
      () => bridge.openDocument(this.gamePath ? { path: this.gamePath } : { file: this.uri.fsPath }),
      async (info) => {
        this.info = info;
        this.openedOn = bridge;
        this.diskStamp = stamp;
        if (this.log.length > 0) {
          await bridge.patch(info.doc, this.log);
          this.logChannel.appendLine(`cr2w editor: replayed ${this.log.length} operation(s) on ${path.basename(this.uri.fsPath)}`);
        }
      },
    );
  }

  private stampNow(): string | undefined {
    if (this.gamePath || this.uri.scheme !== "file") return undefined;
    try {
      const s = fs.statSync(this.uri.fsPath);
      return `${s.size}:${s.mtimeMs}`;
    } catch {
      return undefined;
    }
  }

  /**
   * Reads the file again when another program changed it on disk and nothing is unsaved here (REDcode issue #59).
   * The new file opens beside the old one first, so a file caught half written leaves the old one standing (it
   * throws; try again). Answers whether it read it. The pages hear "disk".
   */
  readAgain(bridge: BridgeClient): Promise<boolean> {
    return this.enqueue(async () => {
      if (!this.info || this.openedOn !== bridge || this.log.length > 0) return false;
      const stamp = this.stampNow();
      if (!stamp || stamp === this.diskStamp) return false;
      const next = await this.opening.kept(bridge, await bridge.openDocument({ file: this.uri.fsPath }));
      const old = this.info.doc;
      this.info = next;
      this.diskStamp = stamp;
      this.diskReads++;
      await bridge.closeDocument(old).catch(() => undefined);
      this.logChannel.appendLine(`cr2w editor: ${path.basename(this.uri.fsPath)} changed on disk, read again`);
      this.reloaded.fire("disk");
      return true;
    });
  }

  /** Set while a save only tells VS Code that nothing is unsaved here: nothing is written. */
  settling = false;
  /**
   * VS Code counts a refused undo as a change of the file, so its tab read as unsaved (EDGEweb, 2026-12-28). With
   * nothing unsaved here, a save that writes nothing puts that right (VS Code 1.86 or later).
   */
  private settle(): void {
    const save = (vscode.workspace as { save?: (uri: vscode.Uri) => Thenable<unknown> }).save;
    if (!save || this.log.length) return;
    setTimeout(() => {
      if (this.log.length) return;
      this.settling = true;
      const done = () => (this.settling = false);
      save(this.uri).then(done, done);
    });
  }

  /** False for an undo or redo of an edit made before the file was read again from disk or rebuilt: its paths may mean other things now. */
  private stillFits(reads: number): boolean {
    if (reads === this.diskReads) return true;
    void vscode.window.showWarningMessage(`REDcode: ${this.name} was rebuilt, or changed on disk by another program, since that edit, so the edit can't be undone or redone.`);
    this.settle();
    return false;
  }

  edit(bridge: BridgeClient, ops: PatchOp[], label: string): Promise<PatchResult> {
    return this.enqueue(async () => {
      await this.ensureOpen(bridge);
      const result = await bridge.patch(this.doc, ops);
      this.log.push(...ops);
      const reads = this.diskReads;
      this.changed.fire({
        document: this,
        label,
        undo: () =>
          this.enqueue(async () => {
            if (!this.stillFits(reads)) return;
            await this.ensureOpen(bridge);
            await bridge.patch(this.doc, result.inverse);
            takeBack(this.log, ops, result.inverse);
            this.reloaded.fire("undo");
          }),
        redo: () =>
          this.enqueue(async () => {
            if (!this.stillFits(reads)) return;
            await this.ensureOpen(bridge);
            await bridge.patch(this.doc, ops);
            takeBack(this.log, result.inverse, ops);
            this.reloaded.fire("redo");
          }),
      });
      return result;
    });
  }

  save(bridge: BridgeClient, outFile?: string): Promise<void> {
    return this.enqueue(async () => {
      if (this.gamePath && !outFile) {
        throw new Error("This is the game's copy and is read-only. Add it to the project to edit and save it.");
      }
      await this.ensureOpen(bridge);
      const result = await bridge.saveDocument(this.doc, outFile);
      this.logChannel.appendLine(`cr2w.save ${this.doc} -> ${result.file} (${result.bytes.toLocaleString()} bytes)`);
      this.log = [];
      if (!outFile) {
        this.diskStamp = this.stampNow();
        if (this.info) this.info = { ...this.info, bytes: result.bytes };
      }
      this.reloaded.fire("save");
    });
  }

  /**
   * The document as it is now, unsaved edits included, as CR2W JSON in outJson (sector scripts). Edits are
   * replayed on a second session, saved to scratch and converted, so this session keeps its own file.
   */
  snapshotJson(bridge: BridgeClient, outJson: string, scratch: string): Promise<void> {
    return this.enqueue(async () => {
      if (!this.log.length) {
        if (this.gamePath) await bridge.toJson(this.gamePath, outJson);
        else await bridge.fileToJson(this.uri.fsPath, outJson);
        return;
      }
      const copy = await bridge.openDocument(this.gamePath ? { path: this.gamePath } : { file: this.uri.fsPath });
      try {
        await bridge.patch(copy.doc, this.log);
        await bridge.saveDocument(copy.doc, scratch);
      } finally {
        await bridge.closeDocument(copy.doc).catch(() => undefined);
      }
      await bridge.fileToJson(scratch, outJson);
    });
  }

  /** Reads the file again from disk. reason: "revert", or "edit" when the file was rebuilt beside the editor (AE2). */
  revert(bridge: BridgeClient, reason = "revert"): Promise<void> {
    return this.enqueue(async () => {
      if (this.info && this.openedOn === bridge) {
        await bridge.closeDocument(this.doc).catch(() => undefined);
      }
      this.info = undefined;
      this.openedOn = undefined;
      this.log = [];
      if (reason === "edit") this.diskReads++;
      await this.ensureOpen(bridge);
      this.reloaded.fire(reason);
    });
  }

  /**
   * Closes the file on REDbridge while the document stays: for one whose tab is gone though VS Code never said so (a tab
   * closed while its file was still opening). Whoever asks next opens it again, unsaved edits included.
   */
  rest(): Promise<void> {
    return this.enqueue(async () => {
      const { info, openedOn } = this;
      if (!info || !openedOn) return;
      this.info = undefined;
      this.openedOn = undefined;
      if (openedOn.running) await openedOn.closeDocument(info.doc).catch(() => undefined);
      this.logChannel.appendLine(`cr2w editor: ${this.name} has no tab any more, closed on REDbridge`);
      this.rested.fire();
    });
  }
  private readonly rested = new vscode.EventEmitter<void>();
  readonly onDidRest = this.rested.event;

  dispose(): void {
    this.opening.close();
    if (this.info && this.openedOn?.running) {
      void this.openedOn.closeDocument(this.info.doc).catch(() => undefined);
    }
    this.info = undefined;
    this.disposed.fire();
    this.changed.dispose();
    this.reloaded.dispose();
    this.disposed.dispose();
    this.rested.dispose();
  }
}

interface Request {
  type: string;
  id?: number;
  /** workspotBody: the body a workspot plays on next, by its id from the payload's bodies. */
  body?: string;
  /** animsItemMesh: a TweakDB item (Items.crowd_cellphone); animsItemPick: the one the search starts from. */
  item?: string;
  /** clipSearch: the rig of the page's own file, which ranks the clips that fit it first. */
  rig?: string;
  /** openGameClip: the game .anims set of a found clip (its name is clip). */
  set?: string;
  /** sectorScripts: the sector view's selected node data entries. */
  entries?: number[];
  /** sectorMoved: a tool's items as a drag of their handles has them. */
  phase?: string;
  items?: unknown;
  /** sectorSelected: how many things are selected. */
  count?: number;
  /** sectorToolAct, sectorToolUse: a tool's button or row (src/sectorTools.ts). */
  tool?: string;
  button?: string;
  row?: string;
  things?: unknown;
  /** sectorRender: a changed copy of the mesh, whose materials to render. */
  file?: string;
  /** sectorRender: only the materials, without the .glb. */
  look?: boolean;
  /** sectorPicked, sectorSelected, sectorMoved, sectorOverlayShown, sectorAnswer: for the tools in the sector view (src/sectorTools.ts, which checks them). */
  thing?: unknown;
  overlay?: string;
  on?: boolean;
  ask?: number;
  error?: string;
  /** partAction: the part and the action picked in the 3D view (REDcode issue #57), checked by partEvent. */
  pick?: unknown;
  /** sectorScripts: the whole selection by id (`<sector>#<entry>`), the layers' things too (docs/design/sector-layers.md, L2). */
  ids?: string[];
  path?: string;
  paths?: string[];
  /** An animation by its place in the file, for animClip. */
  index?: number;
  /** animClip: the keys with the root motion on (REDbridge 0.13.0). */
  rootMotion?: boolean;
  /** animsSet: the opened animation's name. */
  clip?: string;
  /** animsSetPlace: the set's members to place, by their place in animsSet's list. */
  include?: number[];
  /** sectorLoad: the coarser sectors over the opened one too. */
  coarser?: boolean;
  /** sectorProps and sectorPropsSet: the selected node data entries, which property, on what, and its new value. */
  propTarget?: "entry" | "node";
  property?: string;
  /** sectorPropsSet: the new value, as WolvenKit's JSON has it. */
  value?: unknown;
  /** sectorLayers: the layers to draw beside the opened sector (docs/design/sector-layers.md). */
  layers?: string[];
  /** sectorLayers: of those, the ones drawn whole; the rest draw only their matching things (sector-overlaps.md, O2). */
  full?: string[];
  /** sectorOverlaps: the Overlaps tab's settings (docs/design/sector-overlaps.md, O1). */
  options?: { margin?: number; helpers?: boolean; proxies?: boolean; area?: { min: number[]; max: number[] } | null };
  /** sectorGame: Show in Game (focus) or the pick sent along (select), for a sector's node data entry. */
  sector?: string;
  entry?: number;
  copy?: number;
  /** sectorShow3d: the things to select in the editor's 3D view: entries, or an instanced entry's copies as "entry.copy". */
  target?: number | string | Array<number | string>;
  how?: "focus" | "select";
  /** light: the 3D views' light settings to keep for the window. */
  settings?: unknown;
  /** sideWidth: the side list's width in pixels, or none for the default. */
  width?: number;
  /** ghostTint: the sector view's ghost tint as #rrggbb, or null for the default. */
  hex?: string | null;
  offset?: number;
  limit?: number;
  name?: string;
  query?: string;
  ops?: PatchOp[];
  label?: string;
  /** texture: the depot path of a texture the page wants to show. */
  depot?: string;
  /** ready: true from the Properties view, which gets no pending rows or nodes. */
  sidebar?: boolean;
  /** textureData: the PNG the page could not load through its resource URI. */
  png?: string;
  /** renderMaterials: the appearance shown and the material names it uses. */
  appearance?: string;
  materials?: string[];
  /** columns: the localization table's column widths in pixels, by column name. */
  widths?: Record<string, number>;
  /** sectorMeshInfo, sectorRender, sectorAction, findCopies: a mesh the sector view draws, by game path. */
  mesh?: string;
  /** sectorAction: openInEdgemat, openMesh, addMesh, addMeshes or copy. */
  action?: string;
  /** sectorAction addMeshes: the selection's meshes (docs/design/sector-selection.md). */
  meshes?: string[];
  /** sectorAction copy: the text for the clipboard. */
  text?: string;
  /** animsEditClip: an animation block's clip, or none for the clip as made (docs/design/animation-timeline.md, TL2). */
  source?: import("../../../packages/anim-core/src/index").LayerSource | null;
  /** animsCopy: what Ctrl+C took in an animation tab (webview/animViewer.ts AnimCopy). */
  animCopy?: unknown;
  /** animsPaste: "place" for the copied position, else what Ctrl+C took. */
  what?: string;
  /** animsHandPose: the pose's id (fist, relaxed, open, phone) and the hand. */
  pose?: string;
  side?: string;
  /** animsPair: what to do (info, add, person, change, lead, open, body, match, game, remove), and what it needs. */
  act?: string;
  change?: import("./animPairs").PairShape;
  /** animsPair body: the pair that has this move on the body asked for; without it, a new body is asked for. */
  pair?: string;
  state?: AnimationState;
  withBody?: boolean;
  /** animsEdit: a made clip's whole list of edit steps (docs/design/animation-editor.md, AE2). */
  steps?: import("../../../packages/anim-core/src/index").EditStep[];
  /** animsMake: what to make (docs/design/animation-tools.md, AT2); replace is the clip the view shows, by name. */
  make?: { action: "generate" | "glb"; prompt?: string; length?: number; model?: string; inPlace?: boolean; upperBodyOnly?: boolean; asWritten?: boolean; name?: string; replace?: string; for?: string };
}

/** Where an animation view stands (webview/animViewer.ts AnimsViewState): handed to the tab of a pair's other person. */
export interface AnimationState {
  clip?: string;
  time: number;
  speed: number;
  camera: number[];
  target: number[];
  view?: "orbit" | "eyes" | "shot";
  fov?: number;
}

/** Making clips in the animation view: the extension's side (src/animMake.ts), set by extension.ts. */
export interface AnimMaker {
  /** The pair mode (docs/design/pair-mode.md, PM1): a second person for a made clip. */
  pair: import("./animPairs").PairApi;
  /** Why making is not offered for a file on this rig, or undefined when it is. A made clip's file makes beside it. */
  why(rig: string, file?: string): string | undefined;
  /** Who a new clip can be for (anim-core's rigs, the NPCs' and V's), by id and label, and a rig's id or game path. */
  rigs(): { id: string; label: string; rig: string }[];
  /** Makes the clip, reports each stage, and opens the result: in the open project, or beside the made clip of a file given. */
  run(req: import("./animMake").MakeRequest, onStage: (stage: string, detail?: string) => void, file?: string): Promise<import("./animMake").MakeResult>;
  /** The clip names of the project's made clip whose own set this file is, or undefined (then a replace makes it again). */
  madeClipOf(file: string): string | undefined;
  /** Throws anim-core's ClipTooNewError when that made clip has steps a newer REDcode wrote. */
  checkMade(file: string): void;
  /** How that made clip was made, from its record's source (the words, model and length for Uthana; the file for a .glb). */
  madeFromOf(file: string): Record<string, unknown> | undefined;
  /** AE2: a made clip's edits, or undefined when this file is not a made clip's own set. */
  editInfo(file: string): Promise<import("./animCommands").EditInfo | undefined>;
  /** The Animation Timeline (TL2): the clip as made (no source) or an animation block's clip, as a one-clip .glb in base64. */
  clipBytes(file: string, source?: import("../../../packages/anim-core/src/index").LayerSource): Promise<string>;
  /** Unapplied steps kept in the clip's record as they change (null: none, the applied ones stand). */
  draft(file: string, steps: import("../../../packages/anim-core/src/index").EditStep[] | null): void;
  /** AE2: the clip rebuilt from these steps; its tab opens again on the new set. */
  edit(file: string, steps: import("../../../packages/anim-core/src/index").EditStep[]): Promise<unknown>;
  /** A save (Ctrl+S): the timeline's and the Edit tab's changes not applied yet are applied, as the Apply button does. */
  applyWaiting(file: string): Promise<"none" | "running" | "applied" | "kept">;
  /** Changes made in this file's tree were saved: a made clip's record says so, since a rebuild would lose them. */
  treeSaved(file: string): void;
  /** AE2: the steps before the last edit, put back. */
  undo(file: string): Promise<unknown>;
  /** The last Undo taken back. */
  redo(file: string): Promise<unknown>;
  /** AE5: the clip as it plays now opens in Blender; each save becomes its new starting point. False when Blender was not found. */
  blender(file: string): Promise<boolean>;
  /** TL10: a hand pose from the game's own clips for this made clip's body: each hand bone's local turn, the wrist's included. */
  handPose(file: string, pose: string, side: "Left" | "Right"): Promise<{ clip: string; bones: Record<string, number[]> }>;
  /** The phone scene's end: the clip as applied played backwards, a new made clip <clip>_out, opened in its own tab; null when cancelled. */
  exit(file: string): Promise<{ clip: string } | null>;
}

/** Where the localization table's column widths are kept, for every file. */
const TableColumnsKey = "cr2w.tableColumns";
/** The 3D views' light (REDcode issue #31), kept per window: brightness and mode. */
export const LightKey = "redcode.light";
/** The sector view's ghost tint (#rrggbb), the modder's own, in global state. */
const GhostTintKey = "redcode.ghostTint";
/** The width of the 3D views' side list (animations, submeshes), kept per window. */
export const SideWidthKey = "redcode.sideWidth";
/** Whether the animation view plays root motion, for every file. Off at first: clips play in place. */
const RootMotionKey = "cr2w.animsRootMotion";

/** An entity whose meshes an .anims plays on, instead of the base body: REDcodeApi.openAnimation's entity. */
export interface AnimationBody {
  /** A game path or a file on disk. */
  entity: string;
  /** Its appearance; the first when not given. */
  appearance?: string;
}

export class Cr2wEditorProvider implements vscode.CustomEditorProvider<Cr2wDocument> {
  private readonly changed = new vscode.EventEmitter<vscode.CustomDocumentEditEvent<Cr2wDocument>>();
  readonly onDidChangeCustomDocument = this.changed.event;
  /** The open pages per document (editor panels and the Properties view), so a save can ask them to commit any input still being edited. */
  private readonly pages = new Map<Cr2wDocument, Set<vscode.Webview>>();
  /**
   * Use in Timeline (docs/design/animation-timeline.md, Finding and using game clips): the animation pages that have a
   * timeline (a made clip's), and each editor panel by its page, most recently active first, so a clip from another
   * tab goes to the timeline last worked on.
   */
  private readonly timelinePages = new Map<vscode.Webview, Cr2wDocument>();
  /** TL10: the last Ctrl+C in any animation tab (a block, a pose, a motion), for Ctrl+V in another. For this window only. */
  /** Copy Position's own: a bone's place in the animation's space (webview/animViewer.ts CopiedPlace). */
  private animPlace: unknown = null;
  private animCopy: { kind: string; clip?: string; source?: unknown } | null = null;
  private readonly panelOf = new Map<vscode.Webview, vscode.WebviewPanel>();
  private recentPages: vscode.Webview[] = [];
  /** The clip index (src/clipIndex.ts), with the game stamp it was read for; one build at a time for every page. */
  private clipIndex: { stamp: string; index: ClipIndex } | undefined;
  private clipIndexBuild: Promise<ClipIndex | undefined> | undefined;
  /** The last selected path per document, which a page attaching later (the Properties view) starts on. */
  private readonly selection = new Map<Cr2wDocument, string>();
  private readonly documents = new Map<string, Cr2wDocument>();
  private readonly flushes = new Map<number, () => void>();
  private nextFlush = 1;
  /** Table rows and nodes to show once the editor page of the document is ready, by URI. */
  private readonly pendingRows = new Map<string, number>();
  private readonly pendingNodes = new Map<string, string>();
  private readonly pendingAnimations = new Map<string, string>();
  /** Where the animation view opens, by URI: a pair's other person, seen from the same place. */
  private readonly pendingStates = new Map<string, AnimationState>();
  /** Edit a Copy on a clip of the game's: what it does here, or why it cannot. */
  private copyOffer(rig: string): { why?: string; title: string } {
    const title = edgeanimHere() ? "Edit a Copy: puts a copy of this animation on EDGEanim's Desk, with a timeline, and opens it" : "Edit a Copy: makes a copy of this animation in your project, with a timeline, and opens it";
    return Object.values(AnimRigs).some((r) => r.rig.toLowerCase() === rig.toLowerCase()) ? { title } : { title, why: `This animation is view-only, and no copy can be made of it: it is for ${rig.split("\\").pop() || "a body of its own"}. Copies are for an average man or woman, a big man, or V` };
  }
  /** The entity each .anims plays on, by URI, once REDcodeApi.openAnimation gave one: kept while REDcode runs. */
  private readonly animationBodies = new Map<string, AnimationBody>();
  /** The entities a synced set's members play on, by URI and then role (REDcodeApi.openAnimation's entities). */
  private readonly setBodies = new Map<string, Record<string, AnimationBody>>();
  /** A set to play once the editor page of the document is ready, by URI. */
  private readonly pendingSets = new Set<string>();
  /** A sector's node data entry to select once the editor page is ready, by URI (REDcodeApi.openSector). */
  private readonly pendingSectorEntries = new Map<string, SectorPick>();
  /** A mesh's appearance to show once the editor page is ready, by URI (REDcodeApi.openMesh, REDcode issue #38). */
  private readonly pendingAppearances = new Map<string, string>();
  /** A sector script's line to show under the view once the editor page is ready, by URI (a run applied to a project's copy). */
  private readonly pendingScriptLines = new Map<string, { name: string; line: string }>();
  /** Sector scripts (docs/design/sector-scripts.md), made when the Scripts button is first used. */
  private scriptsUi: SectorScriptsUi | undefined;
  private get scripts(): SectorScriptsUi {
    return (this.scriptsUi ??= new SectorScriptsUi(this.context, this.log, (file, ops, label, entries, line) => this.applyToCopy(file, ops, label, entries, line)));
  }
  private readonly saved = new vscode.EventEmitter<Cr2wDocument>();
  /** Generate, Add and Replace Clip in the animation view, when extension.ts gives them. */
  animMaker?: AnimMaker;
  /** anim-core's export cache (fitFor's reference clips and V's control rigs), set by extension.ts. */
  animCacheDir?: string;
  /** The body each open workspot plays on (PS0), by document: a rig's game path, or player_woman or player_man for V. */
  private readonly workspotBody = new Map<string, string>();
  /** The sector view and the game (src/sectorGame.ts), set by extension.ts. */
  sectorGame?: import("./sectorGame").SectorGame;
  /** Other tools in the sector view (src/sectorTools.ts, REDcode issue #35), set by extension.ts. */
  sectorTools?: SectorTools;
  /** The Lip Sync editor (docs/design/lipsync.md): a lip sync set's animation view gets Open in Lip Sync. */
  lipSync?: LipSync;
  /** Actions on a clicked part, by file (REDcodeApi.openModel on a .mesh, REDcode issue #57), set by extension.ts. */
  partActions?: PartActionRegistry;
  /** Fired after a document is saved, for views that read the file (the LocKeys view). */
  readonly onDidSave = this.saved.event;

  /**
   * Shows a row of a localization table: the open pages of the document go to it, or the first page
   * to open does. For the LocKeys view's Add to Project Onscreens.
   */
  showRow(uri: vscode.Uri, index: number): void {
    const document = this.documents.get(uri.toString());
    const pages = document ? [...(this.pages.get(document) ?? [])] : [];
    if (pages.length === 0) {
      this.pendingRows.set(uri.toString(), index);
      return;
    }
    for (const w of pages) void w.postMessage({ type: "showRow", index });
  }

  /**
   * Opens the tree at a node path (as in the JSON, such as graph.Data.nodes.12): the open pages of the
   * document go to it, or the editor page does when it opens. For REDcodeApi.openFile.
   */
  revealNode(uri: vscode.Uri, nodePath: string): void {
    const document = this.documents.get(uri.toString());
    const pages = document ? [...(this.pages.get(document) ?? [])] : [];
    if (pages.length === 0) {
      this.pendingNodes.set(uri.toString(), nodePath);
      return;
    }
    for (const w of pages) void w.postMessage({ type: "reveal", path: nodePath });
  }

  private workspotIndex: { stamp: string; index: WorkspotIndex } | undefined;
  private workspotIndexBuild: Promise<WorkspotIndex | undefined> | undefined;
  private workspotPaths: { stamp: string; paths: string[] } | undefined;

  /**
   * Find Workspots (the phone scene's PS0): a quick pick that searches the game's workspots by the words in their
   * paths, and in the clips they play once their names are read (Read Clip Names, about 3 minutes once per game
   * build). A pick opens the workspot on the animation view.
   */
  async findWorkspots(initial = ""): Promise<void> {
    const bridge = this.requireBridge();
    const cache = path.join(this.textures.root.fsPath, "mesh");
    const stamp = await gameCacheReady(bridge, cache);
    if (!stamp) throw new Error("No game is loaded: Set Game Folder first");
    if (this.workspotIndex?.stamp !== stamp) {
      const index = loadWorkspotIndex(cache);
      this.workspotIndex = index ? { stamp, index } : undefined;
    }
    const index = this.workspotIndex?.index;
    if (!index && this.workspotPaths?.stamp !== stamp) this.workspotPaths = { stamp, paths: await listWorkspots(bridge) };
    const source = index ?? this.workspotPaths!.paths;
    type Item = vscode.QuickPickItem & { path?: string; build?: boolean };
    const qp = vscode.window.createQuickPick<Item>();
    qp.placeholder = index ? "Words in a workspot's path or in the animations it plays: cellphone, smoke, lean" : "Words in a workspot's path: cellphone, smoke, lean";
    qp.value = initial;
    const readItem: Item = { label: "$(database) Read Animation Names", description: "search the animations each workspot plays too: about 3 minutes, once per game build", build: true, alwaysShow: true };
    const update = () => {
      const r = searchWorkspots(source, qp.value);
      qp.title = `Find Workspots: ${r.total.toLocaleString()} of ${(Array.isArray(source) ? source.length : source.items.length).toLocaleString()}`;
      const items: Item[] = r.hits.map((h) => {
        const cut = h.path.lastIndexOf("\\");
        return {
          label: h.path.slice(cut + 1).replace(/\.workspot$/i, ""),
          description: h.path.slice(0, cut),
          detail: h.clips.length ? `plays ${h.clips.join(", ")}` : h.count ? `${h.count} ${h.count === 1 ? "clip" : "clips"}` : undefined,
          path: h.path,
          alwaysShow: true,
        };
      });
      qp.items = index ? items : [readItem, ...items];
    };
    qp.onDidChangeValue(update);
    qp.onDidAccept(() => {
      const item = qp.selectedItems[0];
      const value = qp.value;
      qp.hide();
      if (item?.build) {
        void this.buildWorkspotIndex().then((built) => (built ? this.findWorkspots(value) : undefined), (e) => void vscode.window.showErrorMessage(`REDcode: ${e instanceof Error ? e.message : String(e)}`));
      } else if (item?.path) {
        void openTab(gameUri(item.path), cr2wViewTypeFor(item.path));
      }
    });
    qp.onDidHide(() => qp.dispose());
    update();
    qp.show();
  }

  /** Reads every workspot's clip names into the index, once per game build, with a cancellable notification. */
  private buildWorkspotIndex(): Promise<WorkspotIndex | undefined> {
    this.workspotIndexBuild ??= (async () => {
      const bridge = this.requireBridge();
      const cache = path.join(this.textures.root.fsPath, "mesh");
      const stamp = await gameCacheReady(bridge, cache);
      if (!stamp) throw new Error("No game is loaded: Set Game Folder first");
      const t0 = Date.now();
      const index = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: "Reading the game's workspots", cancellable: true },
        async (progress, token) => {
          let last = 0;
          const build = buildWorkspotIndex(bridge, cache, (done, total) => {
            progress.report({ message: `${done} of ${total}`, increment: ((done - last) / total) * 100 });
            last = done;
          }, () => token.isCancellationRequested);
          const cancelled = new Promise<undefined>((resolve) => token.onCancellationRequested(() => resolve(undefined)));
          return Promise.race([build, cancelled]);
        },
      );
      if (index) {
        this.workspotIndex = { stamp, index };
        this.log.appendLine(`workspot index: ${index.items.length} workspots read in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
      }
      return index;
    })().finally(() => (this.workspotIndexBuild = undefined));
    return this.workspotIndexBuild;
  }

  /** The clip index for the loaded game, from memory or the game cache; undefined when it was never built for this game. */
  private async loadedClipIndex(): Promise<ClipIndex | undefined> {
    const cache = path.join(this.textures.root.fsPath, "mesh");
    const stamp = await gameCacheReady(this.requireBridge(), cache);
    if (!stamp) throw new Error("No game is loaded: Set Game Folder first");
    if (this.clipIndex?.stamp !== stamp) {
      const index = loadClipIndex(cache);
      this.clipIndex = index ? { stamp, index } : undefined;
    }
    return this.clipIndex?.index;
  }

  /**
   * Reads every game clip's name, rig and length into the index, once per game build (about two minutes for
   * 14,016 files, measured 2026-11-26), with a cancellable notification. A page's Build Index button is the ask.
   */
  private buildClipIndex(): Promise<ClipIndex | undefined> {
    this.clipIndexBuild ??= (async () => {
      const bridge = this.requireBridge();
      const cache = path.join(this.textures.root.fsPath, "mesh");
      const stamp = await gameCacheReady(bridge, cache);
      if (!stamp) throw new Error("No game is loaded: Set Game Folder first");
      const t0 = Date.now();
      const index = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: "Reading the game's animations", cancellable: true },
        async (progress, token) => {
          let last = 0;
          const build = buildClipIndex(bridge, cache, (done, total) => {
            progress.report({ message: `${done} of ${total} files`, increment: ((done - last) / total) * 100 });
            last = done;
          }, () => token.isCancellationRequested);
          // Cancel answers the pages at once; the read itself stops after the bridge call it is in (EDGEweb's S8:
          // the form said Reading… for 8 s after Cancel). It writes nothing either way.
          const cancelled = new Promise<undefined>((resolve) => token.onCancellationRequested(() => resolve(undefined)));
          return Promise.race([build, cancelled]);
        },
      );
      if (index) {
        this.clipIndex = { stamp, index };
        this.log.appendLine(`clip index: ${index.files.length} files read in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
      }
      return index;
    })().finally(() => (this.clipIndexBuild = undefined));
    return this.clipIndexBuild;
  }

  /**
   * Goes to an animation of an .anims file, by name, and plays it on an entity when body is given: the
   * open pages of the document do, or the editor page does when it opens. For REDcodeApi.openAnimation.
   */
  showAnimation(uri: vscode.Uri, name?: string, body?: AnimationBody, set?: { entities?: Record<string, AnimationBody> }, state?: AnimationState): void {
    const key = uri.toString();
    const old = this.animationBodies.get(key);
    const rebody = !!body && (old?.entity !== body.entity || old?.appearance !== body.appearance);
    if (body) this.animationBodies.set(key, body);
    if (set?.entities) this.setBodies.set(key, Object.fromEntries(Object.entries(set.entities).map(([role, b]) => [role.toLowerCase(), b])));
    const document = this.documents.get(key);
    const pages = document ? [...(this.pages.get(document) ?? [])] : [];
    if (pages.length === 0) {
      if (name) this.pendingAnimations.set(key, name);
      if (set) this.pendingSets.add(key);
      if (state) this.pendingStates.set(key, state);
      return;
    }
    for (const w of pages) void w.postMessage({ type: "showAnimation", name, rebody, playSet: !!set, state });
  }

  /** The pair of the clip in this file changed (its place, or the other person's clip): its open view reads it again. */
  pairChanged(uri: vscode.Uri): void {
    const document = this.documents.get(uri.toString());
    for (const w of document ? (this.pages.get(document) ?? []) : []) void w.postMessage({ type: "animsPairChanged" });
  }

  /**
   * Opens a .streamingsector's 3D view at a node data entry: the open pages of the document go to it, or the
   * editor page does when it opens. For REDcodeApi.openSector.
   */
  showSectorEntry(uri: vscode.Uri, entry: SectorPick): void {
    const key = uri.toString();
    const document = this.documents.get(key);
    const pages = document ? [...(this.pages.get(document) ?? [])] : [];
    if (pages.length === 0) {
      this.pendingSectorEntries.set(key, entry);
      return;
    }
    for (const w of pages) void w.postMessage({ type: "showSectorEntry", entry });
  }

  /**
   * Shows a .mesh's 3D view on an appearance: the open pages of the document switch to it, or the editor page
   * starts on it when it opens. One the mesh does not have leaves the view as it is. For REDcodeApi.openMesh.
   */
  showMeshAppearance(uri: vscode.Uri, name: string): void {
    const key = uri.toString();
    const document = this.documents.get(key);
    const pages = document ? [...(this.pages.get(document) ?? [])] : [];
    if (pages.length === 0) {
      this.pendingAppearances.set(key, name);
      return;
    }
    for (const w of pages) void w.postMessage({ type: "showAppearance", name });
  }

  /**
   * A sector script run on the game's copy, applied to the project's copy (docs/design/sector-scripts.md, the
   * owner, 2026-11-24): the copy opens in its editor (or comes to the front), its changed entries selected, and
   * the changes go in as one edit, unsaved, that one Undo takes back; the line under its view says so.
   */
  async applyToCopy(file: string, ops: PatchOp[], label: string, entries: number[], line: { name: string; line: string }): Promise<void> {
    const uri = vscode.Uri.file(file);
    const key = uri.toString();
    const wasOpen = this.documents.get(key);
    const ready = wasOpen && (this.pages.get(wasOpen)?.size ?? 0) > 0;
    if (!ready) this.pendingScriptLines.set(key, line);
    if (entries.length) this.showSectorEntry(uri, entries);
    await openTab(uri, cr2wViewTypeFor(file));
    // The editor opens its document first, then its page: wait for both (a large sector takes a few seconds).
    let document: Cr2wDocument | undefined;
    for (let i = 0; i < 600; i++) {
      document = this.documents.get(key);
      if (document && (this.pages.get(document)?.size ?? 0) > 0) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    if (!document) throw new Error(`${path.basename(file)} did not open`);
    await document.edit(this.requireBridge(), ops, label);
    for (const w of this.pages.get(document) ?? []) {
      void w.postMessage({ type: "changed", path: "" });
      if (ready) void w.postMessage({ type: "sectorScript", state: "applied", ...line });
    }
  }

  /** Reads an open document again from disk (a file rebuilt beside the editor), its pages rebuilt in place. */
  async reloadFromDisk(uri: vscode.Uri): Promise<void> {
    const document = this.documents.get(uri.toString());
    if (document) await document.revert(this.requireBridge(), "edit");
  }

  /** An open document with changes in its tree not saved yet. */
  hasUnsaved(uri: vscode.Uri): boolean {
    return !!this.documents.get(uri.toString())?.log.length;
  }

  /** The open document for an editor tab's URI, for the Properties view. */
  documentFor(uri: vscode.Uri): Cr2wDocument | undefined {
    return this.documents.get(uri.toString());
  }

  get media(): vscode.Uri {
    return vscode.Uri.joinPath(this.context.extensionUri, "media", "cr2w");
  }

  /** What a page may load: the editor's media and the converted PNGs. */
  get resourceRoots(): vscode.Uri[] {
    return [vscode.Uri.joinPath(this.context.extensionUri, "media"), this.textures.root];
  }

  /**
   * Asks every page of the document to commit the input that has focus and to let its in-flight
   * patches land, then returns. Ctrl+S with the cursor still in an input would otherwise commit the
   * edit as the save starts, and the file would be written without it.
   */
  private async flush(document: Cr2wDocument): Promise<void> {
    const pages = [...(this.pages.get(document) ?? [])];
    await Promise.all(
      pages.map(
        (webview) =>
          new Promise<void>((resolve) => {
            const id = this.nextFlush++;
            const timer = setTimeout(() => {
              this.flushes.delete(id);
              resolve();
            }, 1500);
            this.flushes.set(id, () => {
              clearTimeout(timer);
              resolve();
            });
            void webview.postMessage({ type: "flush", id });
          }),
      ),
    );
  }

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly getBridge: () => BridgeClient | undefined,
    private readonly log: vscode.OutputChannel,
    /** Converts textures to PNG and knows where they go, for the atlas view. */
    private readonly textures: TextureViewer,
    private readonly openAsJson: (file: string) => void,
    private readonly openGameAsJson: (gamePath: string) => void,
  ) {}

  /**
   * The PNG for a texture an atlas refers to by depot path. The project's own copy under
   * source/archive wins when it exists, since that is the texture a mod ships; otherwise the game's.
   * A game document has no project, so it always gets the game's texture.
   */
  private async texturePng(bridge: BridgeClient, documentFile: string | undefined, depot: string): Promise<string> {
    const lower = (documentFile ?? "").toLowerCase();
    const marker = `${path.sep}${ProjectFolders.archive.toLowerCase()}${path.sep}`;
    const at = documentFile ? lower.indexOf(marker) : -1;
    if (documentFile && at >= 0) {
      const own = path.join(documentFile.slice(0, at), ProjectFolders.archive, ...depot.split("\\"));
      if (fs.existsSync(own)) {
        const png = this.textures.pngForFile(own);
        await bridge.fileToPng(own, png);
        this.log.appendLine(`cr2w editor: atlas texture from the project, ${own}`);
        return png;
      }
    }
    const png = this.textures.pngForGamePath(depot);
    await bridge.toPng(depot, png);
    return png;
  }

  register(): vscode.Disposable {
    const options = { webviewOptions: { retainContextWhenHidden: true }, supportsMultipleEditorsPerDocument: false };
    return vscode.Disposable.from(
      vscode.window.registerCustomEditorProvider(Cr2wViewType, this, options),
      vscode.window.registerCustomEditorProvider(Cr2wOptionViewType, this, options),
      // To Tab's tree comes back after a window reload, on its file.
      vscode.window.registerWebviewPanelSerializer(Cr2wTreeTabType, { deserializeWebviewPanel: (panel, state) => this.restoreTreeTab(panel, state) }),
    );
  }

  private requireBridge(): BridgeClient {
    const bridge = this.getBridge();
    if (!bridge?.running) {
      throw new Error("The REDbridge process is not running. Run REDcode: Restart REDbridge, then reopen the file.");
    }
    return bridge;
  }

  /** Every document VS Code asked for and has not let go of, and the editor pages that have shown themselves. */
  private readonly held = new Set<Cr2wDocument>();
  private readonly shown = new WeakSet<vscode.Webview>();
  private unseen: NodeJS.Timeout | undefined;
  /**
   * A tab closed while its file is still opening leaves a document VS Code never lets go of, and with it a file open on
   * REDbridge, which then never rests (EDGEweb's run of SB-3, 2026-12-31). So a moment after a file opened or a tab went,
   * each document with no tab and no page of its own closes its file there.
   */
  private restUnseen(): void {
    clearTimeout(this.unseen);
    this.unseen = setTimeout(() => {
      const tabs = new Set(vscode.window.tabGroups.all.flatMap((g) => g.tabs).flatMap((t) => (t.input instanceof vscode.TabInputCustom ? [t.input.uri.toString()] : [])));
      for (const d of this.held) if (d.info && !tabs.has(d.uri.toString()) && ![...(this.pages.get(d) ?? [])].some((w) => this.shown.has(w))) void d.rest();
    }, 5000);
  }

  async openCustomDocument(uri: vscode.Uri, openContext: vscode.CustomDocumentOpenContext): Promise<Cr2wDocument> {
    const document = new Cr2wDocument(uri, this.log);
    this.held.add(document);
    document.onDidChange((e) => this.changed.fire(e));
    this.documents.set(uri.toString(), document);
    // The Tree view in the panel shows while a file is open in the editor (its "when").
    void vscode.commands.executeCommand("setContext", "redcode.cr2wOpen", true);
    document.onDidDispose(() => {
      this.held.delete(document);
      if (this.documents.get(uri.toString()) === document) this.documents.delete(uri.toString());
      // The tab closed: the part actions a tool gave this mesh through openModel go with it (#57).
      if (uri.scheme === "file") this.partActions?.drop(uri.fsPath);
      this.pages.delete(document);
      this.selection.delete(document);
      if (this.documents.size === 0) void vscode.commands.executeCommand("setContext", "redcode.cr2wOpen", false);
    });
    this.watchMesh(document);
    if (openContext.backupId) {
      try {
        const backup = JSON.parse(fs.readFileSync(vscode.Uri.parse(openContext.backupId).fsPath, "utf8")) as Backup;
        document.log = backup.ops ?? [];
        this.log.appendLine(`cr2w editor: restoring ${document.log.length} unsaved operation(s) for ${path.basename(uri.fsPath)}`);
      } catch (e) {
        this.log.appendLine(`cr2w editor: could not read the backup for ${uri.fsPath}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    const bridge = this.getBridge();
    if (bridge?.running) {
      try {
        await document.ensureOpen(bridge);
      } catch (e) {
        this.held.delete(document);
        throw e;
      }
      this.restUnseen();
    }
    return document;
  }

  /**
   * A mesh on disk that another tool writes while its tab is open, such as EDGEmat adding a look (REDcode issue #59):
   * read again a moment after the last write, when nothing is unsaved in the tab. REDcode's own saves do not count.
   */
  private watchMesh(document: Cr2wDocument): void {
    if (document.gamePath || document.uri.scheme !== "file" || !/\.mesh$/i.test(document.uri.fsPath)) return;
    const file = document.uri.fsPath;
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(path.dirname(file)), path.basename(file)));
    let timer: NodeJS.Timeout | undefined;
    const read = async (tries: number): Promise<void> => {
      const bridge = this.getBridge();
      if (!bridge?.running || this.documents.get(document.uri.toString()) !== document) return;
      try {
        // A value being typed becomes an edit first, and an edited mesh is left as it is.
        await this.flush(document);
        await document.readAgain(bridge);
      } catch (e) {
        if (tries > 0) later(tries - 1, 700);
        else this.log.appendLine(`cr2w editor: could not read ${file} again after it changed: ${e instanceof Error ? e.message : String(e)}`);
      }
    };
    const later = (tries: number, ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => void read(tries), ms);
    };
    watcher.onDidChange(() => later(3, 300));
    watcher.onDidCreate(() => later(3, 300));
    document.onDidDispose(() => {
      clearTimeout(timer);
      watcher.dispose();
    });
  }

  private readonly opened = new vscode.EventEmitter<Cr2wDocument>();
  /** Fired when an editor panel for the document resolves or becomes active, which the Properties view follows. */
  readonly onDidShowEditor = this.opened.event;

  async resolveCustomEditor(document: Cr2wDocument, panel: vscode.WebviewPanel): Promise<void> {
    // Kept here: once the panel is disposed, panel.webview throws "Webview is disposed", so the clean-up
    // below must not read it (it did, and a closed tab stayed a timeline for Use in Timeline: EDGEweb's U5).
    const webview = panel.webview;
    webview.options = { enableScripts: true, localResourceRoots: this.resourceRoots };
    webview.html = this.html(webview, "editor");
    const page = this.attachPage(document, webview);
    this.panelOf.set(webview, panel);
    this.recentPages = [webview, ...this.recentPages.filter((w) => w !== webview)];
    const state = panel.onDidChangeViewState((e) => {
      if (e.webviewPanel.active) {
        this.opened.fire(document);
        this.recentPages = [webview, ...this.recentPages.filter((w) => w !== webview)];
      }
    });
    panel.onDidDispose(() => {
      page.dispose();
      this.restUnseen();
      state.dispose();
      this.panelOf.delete(webview);
      this.timelinePages.delete(webview);
      this.recentPages = this.recentPages.filter((w) => w !== webview);
    });
    this.opened.fire(document);
  }

  /** The tree tabs opened by To Tab, one per document: To Tab again shows the one there is. */
  private readonly treeTabs = new Map<Cr2wDocument, vscode.WebviewPanel>();

  /**
   * To Tab: the document's tree in an editor tab of its own, beside the editor, which the modder can move to
   * another group or its own window. It is one more page on the document: edits and the selection go both ways.
   */
  openTreeTab(document: Cr2wDocument): void {
    const open = this.treeTabs.get(document);
    if (open) {
      open.reveal();
      return;
    }
    const panel = vscode.window.createWebviewPanel(Cr2wTreeTabType, `${document.name} · Tree`, { viewColumn: vscode.ViewColumn.Beside, preserveFocus: false }, {
      enableScripts: true,
      localResourceRoots: this.resourceRoots,
      retainContextWhenHidden: true,
    });
    this.adoptTreeTab(document, panel);
  }

  /**
   * A tree tab after a window reload (the owner, 2026-12-04: it came back empty): back on its file once the
   * editor has it open. The page keeps its file's URI in its state. VS Code opens a file whose tab is not shown
   * only when it is shown, so after a moment the file is opened in its own tab's group, keeping the focus here.
   */
  async restoreTreeTab(panel: vscode.WebviewPanel, state: unknown): Promise<void> {
    const key = state && typeof state === "object" && typeof (state as { uri?: unknown }).uri === "string" ? (state as { uri: string }).uri : undefined;
    if (!key) return panel.dispose();
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    // After a reload the tab can come back before REDbridge has started: give it half a minute.
    for (let i = 0; i < 60 && !this.getBridge()?.running; i++) await sleep(500);
    let document = this.documents.get(key);
    for (let i = 0; !document && i < 12; i++) {
      await sleep(250);
      document = this.documents.get(key);
    }
    if (!document) {
      const uri = vscode.Uri.parse(key);
      const tab = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((t) => t.input instanceof vscode.TabInputCustom && t.input.uri.toString() === key);
      const viewType = tab?.input instanceof vscode.TabInputCustom ? tab.input.viewType : cr2wViewTypeFor(uri.path);
      try {
        await vscode.commands.executeCommand("vscode.openWith", uri, viewType, { viewColumn: tab?.group.viewColumn, preserveFocus: true, preview: false });
      } catch (e) {
        this.log.appendLine(`cr2w editor: the tree tab of ${key} did not come back: ${e instanceof Error ? e.message : String(e)}`);
      }
      for (let i = 0; !document && i < 300; i++) {
        await sleep(100);
        document = this.documents.get(key);
      }
    }
    if (!document || this.treeTabs.has(document)) return panel.dispose();
    panel.webview.options = { enableScripts: true, localResourceRoots: this.resourceRoots };
    this.adoptTreeTab(document, panel);
  }

  /** A tree tab's page on its document: one more page, closed with the file. */
  private adoptTreeTab(document: Cr2wDocument, panel: vscode.WebviewPanel): void {
    panel.title = `${document.name} · Tree`;
    panel.iconPath = vscode.Uri.joinPath(this.context.extensionUri, "images", "activity.svg");
    panel.webview.html = this.html(panel.webview, "tree");
    this.treeTabs.set(document, panel);
    const page = this.attachPage(document, panel.webview);
    // The file closed in the editor: its tree goes with it.
    const closed = document.onDidDispose(() => panel.dispose());
    panel.onDidDispose(() => {
      page.dispose();
      closed.dispose();
      if (this.treeTabs.get(document) === panel) this.treeTabs.delete(document);
    });
  }

  /**
   * Wires a page (an editor panel, or the Properties view) to a document: answers its requests,
   * forwards reloads, and tells the document's other pages when it edits or selects something.
   * Returns the detach.
   */
  attachPage(document: Cr2wDocument, webview: vscode.Webview): vscode.Disposable {
    const post = (message: unknown) => void webview.postMessage(message);
    const reply = (id: number | undefined, value: unknown) => post({ type: "reply", id, ok: true, value });
    const fail = (id: number | undefined, e: unknown) => {
      const message = e instanceof Error ? e.message : String(e);
      this.log.appendLine(`cr2w editor: ${message}`);
      // A request carries an id and gets a reply; a notification such as "ready" gets a page-level error.
      post(id === undefined ? { type: "error", error: message } : { type: "reply", id, ok: false, error: message });
    };
    const others = (message: unknown) => {
      for (const w of this.pages.get(document) ?? []) {
        if (w !== webview) void w.postMessage(message);
      }
    };

    if (!this.pages.has(document)) {
      this.pages.set(document, new Set());
    }
    this.pages.get(document)!.add(webview);

    const reload = document.onDidReload((reason) => post({ type: "reload", reason, bytes: document.info?.bytes }));
    // A .mesh on disk opened by openModel with part actions (#57): the 3D view follows the tool's list.
    const partFile = document.gamePath || document.uri.scheme !== "file" ? undefined : document.uri.fsPath;
    const partWatch = partFile && this.partActions ? this.partActions.watch(partFile, (actions) => post({ type: "partActions", actions })) : undefined;
    // The mesh as EDGEmat knows it: its game path, or the file on disk.
    const meshRef = () => document.gamePath ?? document.uri.fsPath;
    /** The shape the page's mesh view draws (glbShape), to tell a mesh whose looks alone changed on disk (#59). */
    let meshShape: string | undefined;
    /** This page's exported .anims, read when its animations mode asks: the JSON can be large. */
    let anims: AnimsGlb | undefined;
    /** The same with root motion on, exported when the page first asks for it. */
    let animsMoving: AnimsGlb | undefined;
    const animsSource = () => (document.gamePath ? { gamePath: document.gamePath } : { file: document.uri.fsPath });
    /** A workspot (PS0) plays in the animation view: its clips from its sets on the body picked, on V fitted. */
    const isWorkspot = /\.workspot$/i.test(document.gamePath ?? document.uri.fsPath);
    let workspotPlay: WorkspotPlay | undefined;
    /** The workspot as read, and who it plays on now: Make for V takes its walk and V's body from them. */
    let workspotShown: { info: WorkspotInfo; body: WorkspotBody } | undefined;
    /** The mesh's game path, which the game's appearance files name: a game file's own, or a project file's under source/archive. */
    const meshGamePath = () => document.gamePath ?? archiveGamePathOf(document.uri.fsPath);
    /** A synced set (animations A3): its members as last listed, and each file's export and sync tracks. */
    let setList: SetMember[] = [];
    let setSession = newSetSession();
    // The opened clip plays from the document's own file (a project's copy); the others from the game's.
    const setSource = (x: SetMember) => (x.self ? animsSource() : { gamePath: x.file });
    /** The sector view's loader (docs/design/sector-view.md), made when its 3D mode first loads. */
    let sectorLoader: SectorLoader | undefined;
    let viewGone = false;
    /** This sector view as the other tools have it. */
    let sectorPage: SectorPage | undefined;
    // What the loader draws: the opened sector, the coarser ones over it when asked, and the layers turned on.
    let coarserOn = false;
    /**
     * Counts the loader's sets: only the newest says sectorDone. An older one, ended early by the newer, said it
     * too, and the page took the newer load for finished (EDGEweb's O1-R1: "Loading coarser levels…" gone at once).
     */
    let drawSeq = 0;
    const postDone = (seq: number, message: Record<string, unknown>) => {
      if (seq === drawSeq) post(message);
    };
    let coarserList: string[] | null = null;
    let layersOn: string[] = [];
    /** Of the layers on, the ones drawn whole (Full), by path in lower case. */
    let layersFull = new Set<string>();
    /** Each listed layer's matching node data entries from the last search, by path in lower case (sector-overlaps.md, O2). */
    const layerEntries = new Map<string, number[]>();
    let overlapsRun: { stopped: boolean } | null = null;
    /** A sector to load: the project's own copy when the opened sector is a project's and it has one. */
    const layerRef = (gamePath: string): SectorRef => {
      const root = document.gamePath ? null : archiveRootOf(document.uri.fsPath);
      return root && fs.existsSync(path.join(root, gamePath)) ? { path: gamePath, root } : { path: gamePath };
    };
    /** What a layer draws: its matching things, or its whole sector with Full (undefined). */
    const layerOnly = (gamePath: string): number[] | undefined => (layersFull.has(gamePath.toLowerCase()) ? undefined : layerEntries.get(gamePath.toLowerCase()));
    /** A layer to draw: only what matched, unless it is Full or the search knows no matches for it. */
    const layerDrawn = (gamePath: string): SectorRef => {
      const only = layerOnly(gamePath);
      return only ? { ...layerRef(gamePath), only } : layerRef(gamePath);
    };
    /** Everything the loader draws now: the opened sector, the coarser ones over it when on, the layers on. */
    const sectorsToDraw = async (sector: string): Promise<(SectorRef | string)[]> => {
      const sectors: (SectorRef | string)[] = [sectorRef(sector)];
      if (coarserOn) {
        coarserList ??= await sectorsOver(this.requireBridge(), sector).catch(() => [sector]);
        sectors.push(...coarserList.filter((x) => x.toLowerCase() !== sector.toLowerCase()));
      }
      // A coarser sector that is also a layer is drawn whole, as Coarser levels asks.
      for (const l of layersOn) if (!sectors.some((x) => (typeof x === "string" ? x : x.path).toLowerCase() === l.toLowerCase())) sectors.push(layerDrawn(l));
      return sectors;
    };
    /**
     * A sector's CR2W JSON written to a file (docs/design/sector-layers.md, L2 and L3): the opened sector with its
     * unsaved edits; another, the project's copy (an open tab's, with its unsaved edits) or else the game's.
     */
    const sectorJsonTo = async (sector: string, file: string): Promise<void> => {
      const bridge = this.requireBridge();
      if (sector.toLowerCase() === (meshGamePath() ?? "").toLowerCase()) return document.snapshotJson(bridge, file, file.replace(/\.json$/i, ".streamingsector"));
      const own = layerRef(sector);
      if (own.root) {
        const full = path.join(own.root, sector);
        const open = this.documents.get(vscode.Uri.file(full).toString());
        if (open) return open.snapshotJson(bridge, file, file.replace(/\.json$/i, ".streamingsector"));
        await bridge.fileToJson(full, file);
        return;
      }
      await bridge.toJson(sector, file);
    };
    /** Parsed sectors for the picked panel's Links, kept while the document does not change. */
    const linkJson = new Map<string, unknown>();
    // A save or a revert reads the file again: so do the links.
    document.onDidReload(() => linkJson.clear());
    const sectorJson = async (sector: string): Promise<unknown> => {
      const key = sector.toLowerCase();
      // The opened sector with unsaved edits is read each time: an Undo can bring back the same number of edits.
      const live = key === (meshGamePath() ?? "").toLowerCase() && document.log.length > 0;
      if (!live && linkJson.has(key)) return linkJson.get(key);
      const dir = path.join(this.context.globalStorageUri.fsPath, "links");
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `${process.pid}-${Date.now()}.json`);
      try {
        await sectorJsonTo(sector, file);
        const json = JSON.parse(fs.readFileSync(file, "utf8"));
        if (!live) linkJson.set(key, json);
        return json;
      } finally {
        fs.rmSync(file, { force: true });
        fs.rmSync(file.replace(/\.json$/i, ".streamingsector"), { force: true });
      }
    };
    /** The opened sector as the drawing package reads it: a project's copy from the project's loose files. */
    const sectorRef = (sector: string): SectorRef => (document.gamePath ? { path: sector } : { path: sector, root: archiveRootOf(document.uri.fsPath) ?? undefined });
    /** The sector view's cache: one per game version, in a folder named by the stamp's hash. */
    const worldCacheDir = async () => {
      const stamp = (await gameCacheReady(this.requireBridge(), path.join(this.textures.root.fsPath, "mesh"))) ?? "nogame";
      return path.join(this.textures.root.fsPath, "mesh", "world", stampFolder(stamp));
    };
    let materialWatch: vscode.Disposable | undefined;
    /**
     * Sector materials M2: a game mesh's copy on EDGEmat's Desk, by the mesh's game path in lower case. Known from
     * Open in EDGEmat's answer and from EDGEmat's changes while this tab is open; the picked thing is then drawn
     * from the copy, so the Desk's edits show in the sector.
     */
    const deskCopies = new Map<string, string>();
    const noteDeskCopy = (file: string | undefined) => {
      const game = file ? deskCopyGamePath(file) : undefined;
      if (game && file) deskCopies.set(game, file);
    };
    const messages = webview.onDidReceiveMessage(async (m: Request) => {
      try {
        switch (m.type) {
          case "flushed": {
            const done = m.id === undefined ? undefined : this.flushes.get(m.id);
            if (done && m.id !== undefined) {
              this.flushes.delete(m.id);
              done();
            }
            return;
          }
          case "ready": {
            const info = await document.ensureOpen(this.requireBridge());
            post({ type: "document", info, file: document.name, uri: document.uri.toString(), game: document.gamePath !== undefined, dirty: document.log.length > 0, selected: this.selection.get(document) ?? "", columns: this.context.globalState.get(TableColumnsKey, {}) });
            // The Properties view also says ready, often first; what waits is for the editor page.
            if (m.sidebar) return this.restUnseen();
            this.shown.add(webview);
            const key = document.uri.toString();
            const row = this.pendingRows.get(key);
            if (row !== undefined) {
              this.pendingRows.delete(key);
              post({ type: "showRow", index: row });
            }
            const node = this.pendingNodes.get(key);
            if (node !== undefined) {
              this.pendingNodes.delete(key);
              post({ type: "reveal", path: node });
            }
            const sectorEntry = this.pendingSectorEntries.get(key);
            if (sectorEntry !== undefined) {
              this.pendingSectorEntries.delete(key);
              post({ type: "showSectorEntry", entry: sectorEntry });
            }
            const look = this.pendingAppearances.get(key);
            if (look !== undefined) {
              this.pendingAppearances.delete(key);
              post({ type: "showAppearance", name: look });
            }
            const scriptLine = this.pendingScriptLines.get(key);
            if (scriptLine !== undefined) {
              this.pendingScriptLines.delete(key);
              post({ type: "sectorScript", state: "applied", ...scriptLine });
            }
            const animation = this.pendingAnimations.get(key);
            if (animation !== undefined) {
              this.pendingAnimations.delete(key);
              const playSet = this.pendingSets.delete(key);
              const state = this.pendingStates.get(key);
              this.pendingStates.delete(key);
              post({ type: "showAnimation", name: animation, playSet, state });
            }
            return;
          }
          case "getNode": {
            // Below a value REDbridge cannot walk into (a worldInstancedMeshNode's buffers), read from that value.
            const bridge = this.requireBridge();
            const fetch = (p: string, o: number, l: number) => bridge.getNode(document.doc, p, o, l) as Promise<Cr2wNode>;
            return reply(m.id, await readNode(fetch, valueCacheOf(document), m.path ?? "", m.offset ?? 0, m.limit ?? 200));
          }
          case "getNodes":
            return reply(m.id, await this.requireBridge().getNodes(document.doc, m.paths ?? [], m.limit ?? 200));
          case "search":
            return reply(m.id, await this.requireBridge().searchDocument(document.doc, m.query ?? "", m.path ?? "", m.limit ?? 200));
          case "describeType":
            return reply(m.id, await this.requireBridge().describeType(m.name ?? ""));
          case "createInstance":
            return reply(m.id, await this.requireBridge().createInstance(m.name ?? ""));
          case "patch": {
            const result = await document.edit(this.requireBridge(), m.ops ?? [], m.label ?? "Edit");
            reply(m.id, result);
            others({ type: "changed", path: m.ops?.[0]?.path ?? "" });
            return;
          }
          case "selected":
            this.selection.set(document, m.path ?? "");
            others({ type: "select", path: m.path ?? "" });
            return;
          case "toTab":
            this.openTreeTab(document);
            return;
          case "timelineHere":
            // This page shows a made clip's timeline: clips from other tabs can go to it.
            this.timelinePages.set(webview, document);
            return;
          case "animsUseInTimeline": {
            // A clip of this file onto the timeline last worked on, in its own tab, at its time marker; a workspot's by its own set.
            const set = (workspotPlay && m.clip ? workspotPlay.setOf(m.clip) : undefined) ?? document.gamePath ?? archiveGamePathOf(document.uri.fsPath);
            if (!set || !m.clip) throw new Error("This file has no game path to name the animation by");
            const target = this.recentPages.find((w) => w !== webview && this.timelinePages.has(w));
            if (!target) throw new Error("Open an animation of your project first: this one goes on its timeline");
            void target.postMessage({ type: "timelineAddGameClip", set, clip: m.clip });
            const panel = this.panelOf.get(target);
            panel?.reveal(panel.viewColumn, false);
            return reply(m.id, { to: this.timelinePages.get(target)?.name });
          }
          case "animsCopy": {
            // TL10: a copy from any animation tab. A motion copied from a game clip is named by this file's set.
            const c = m.animCopy as { kind: string; clip?: string; source?: unknown } | undefined;
            if (!c || typeof c.kind !== "string") throw new Error("Nothing to copy");
            // Copy Position keeps its own slot, so a copied clip or pose is still there to paste.
            if (c.kind === "place") {
              this.animPlace = c;
              return reply(m.id, {});
            }
            if (c.kind === "motion" && !c.source) {
              // A workspot's clip is named by its own .anims, which the workspot's sets hold.
              const set = (workspotPlay && c.clip ? workspotPlay.setOf(c.clip) : undefined) ?? document.gamePath ?? archiveGamePathOf(document.uri.fsPath);
              if (!set || !c.clip) throw new Error("This file has no game path to name the animation by");
              c.source = { game: { set, clip: c.clip } };
            }
            this.animCopy = c;
            return reply(m.id, {});
          }
          case "animsPaste":
            return reply(m.id, m.what === "place" ? this.animPlace : this.animCopy);
          case "copyText":
            // The Properties heading's copy button: the selected path, for another tree's search box.
            await vscode.env.clipboard.writeText(m.text ?? "");
            void vscode.window.setStatusBarMessage(`REDcode: copied ${m.text ?? ""}`, 3000);
            return reply(m.id, null);
          case "sectorShow3d":
            // The tree's 3D links in a tab of its own (To Tab): the editor's page goes to its 3D view on the things.
            for (const w of this.pages.get(document) ?? []) if (w !== webview) void w.postMessage({ type: "showSectorEntry", entry: m.target, show: true });
            return reply(m.id, null);
          case "clipSearch": {
            // The timeline's game clip search: words against every game clip's name and set path.
            const index = await this.loadedClipIndex();
            if (!index) return reply(m.id, { missing: true, building: !!this.clipIndexBuild });
            return reply(m.id, searchClips(index, String(m.query ?? ""), typeof m.rig === "string" ? m.rig : undefined));
          }
          case "animsItemMesh": {
            // PS3: the mesh an item shows in a slot (TweakDB, the factories, its .ent), exported plain for the view to
            // hang on the slot's bone.
            const bridge = this.requireBridge();
            const found = await itemMesh(bridge, String(m.item ?? ""));
            if ("why" in found) return reply(m.id, found);
            const cache = path.join(this.textures.root.fsPath, "mesh");
            const r = await cachedExport(bridge, cache, { gamePath: found.mesh }, ".glb", { meshMaterials: false }, "glTF");
            // Its materials, as the sector view draws a picked thing's: from EDGEmat when it is installed, else from the
            // edgemat-core REDcode bundles. Without them the item is drawn plain grey.
            let rendered: { chunkMaterials: string[]; maps: Record<string, Record<string, unknown>> } | undefined;
            try {
              const look = appearanceOf(await meshMaterials(bridge, cache, found.mesh).catch(() => []), found.meshAppearance);
              const names = [...new Set(look?.chunkMaterials ?? [])].filter((x) => x);
              const req = { mesh: found.mesh, ...(look ? { appearance: look.name } : {}), ...(names.length ? { materials: names } : {}) };
              const edgemat = await findEdgemat();
              const res: Record<string, RenderedMaterial> = edgemat
                ? await edgemat.renderMaterials(req)
                : await renderMaterials(bridgeOver((method, params) => bridge.request(method, params)), undefined, path.join(this.textures.root.fsPath, "edgemat"), req, (line) => this.log.appendLine(`animation view: item: ${line}`));
              rendered = { chunkMaterials: look?.chunkMaterials ?? [], maps: Object.fromEntries(Object.entries(res).map(([name, x]) => [name, mapsForWebview(x)])) };
            } catch (e) {
              this.log.appendLine(`animation view: could not render the materials of ${found.mesh}: ${e instanceof Error ? e.message : String(e)}`);
            }
            return reply(m.id, { ...found, data: fs.readFileSync(r.file).toString("base64"), ...(rendered ?? {}) });
          }
          case "animsItemPick": {
            // PS3: Equip's item (a TweakDB item, searched as it is typed) and its slot (the item's own first).
            const picked = await pickItem(this.requireBridge(), typeof m.item === "string" ? m.item : undefined);
            return reply(m.id, picked ?? null);
          }
          case "clipIndexBuild": {
            const index = await this.buildClipIndex();
            return reply(m.id, index ? { files: index.files.length, clips: index.files.reduce((s, f) => s + f[2].length, 0) } : null);
          }
          case "openGameClip": {
            // A found clip in its own tab, on its own rig's body, to watch before Use in Timeline or Add.
            if (typeof m.set !== "string" || !/\.anims$/i.test(m.set)) throw new Error("Not an .anims set");
            const uri = gameUri(m.set);
            this.showAnimation(uri, typeof m.clip === "string" ? m.clip : undefined);
            await vscode.commands.executeCommand("vscode.openWith", uri, cr2wViewTypeFor(m.set), { viewColumn: vscode.ViewColumn.Beside, preserveFocus: false });
            return reply(m.id, {});
          }
          case "texture": {
            const png = await this.texturePng(this.requireBridge(), document.gamePath ? undefined : document.uri.fsPath, m.depot ?? "");
            return reply(m.id, { png, src: webview.asWebviewUri(vscode.Uri.file(png)).toString() });
          }
          case "meshPayload": {
            // The open mesh, exported to a cached .glb (the saved file: unsaved edits show after a save).
            const cache = path.join(this.textures.root.fsPath, "mesh");
            const r = await meshGlbFor(this.requireBridge(), cache, document.gamePath ? { gamePath: document.gamePath } : { file: document.uri.fsPath });
            if (!r.cached) this.log.appendLine(`cr2w editor: exported ${document.name} to ${r.glb} for the 3D view`);
            meshShape = glbShape(fs.readFileSync(r.glb));
            const appearances = await this.meshAppearances(document).catch(() => []);
            // EDGEmat renders materials when it is installed (REDcode issue #6).
            const edgemat = await findEdgemat();
            if (edgemat && !materialWatch) {
              materialWatch = edgemat.onDidChangeMaterials((e) => {
                if (!e.mesh || e.mesh.toLowerCase() === meshRef().toLowerCase()) post({ type: "materialsChanged", materials: e.materials, ...(e.uniforms ? { uniforms: e.uniforms } : {}) });
              });
            }
            const partActions = partFile ? (this.partActions?.actions(partFile) ?? []) : [];
            return reply(m.id, { ...meshPayload(r.glb), path: r.glb, cached: r.cached, dirty: document.log.length > 0, appearances, materialProvider: !!edgemat, findItems: !!meshGamePath(), light: this.context.workspaceState.get(LightKey), sideWidth: this.context.workspaceState.get(SideWidthKey), partActions });
          }
          case "meshLooks":
            // The mesh changed on disk (#59): its appearances as they are now, for the view that is up.
            return reply(m.id, { appearances: await this.meshAppearances(document) });
          case "meshShape": {
            // And whether its shape changed too, so the view must be built again.
            const r = await meshGlbFor(this.requireBridge(), path.join(this.textures.root.fsPath, "mesh"), { file: document.uri.fsPath });
            return reply(m.id, { changed: glbShape(fs.readFileSync(r.glb)) !== meshShape });
          }
          case "animsPayload": {
            // A workspot (PS0): its clips from its sets, on the body picked for it.
            if (isWorkspot)
              return reply(
                m.id,
                await this.workspotPayload(
                  document,
                  (p, info, body) => {
                    workspotPlay = p;
                    workspotShown = { info, body };
                  },
                  (text) => post({ type: "waitStep", text }),
                ),
              );
            // The open .anims, exported to a cached .glb (the saved file: unsaved edits show after a save).
            // The page gets the skeleton and the list; each animation's keys come by animClip when picked.
            // A made clip whose steps a newer REDcode wrote says so, before the page tries to draw steps it cannot read.
            if (!document.gamePath) this.animMaker?.checkMade(document.uri.fsPath);
            const cache = path.join(this.textures.root.fsPath, "mesh");
            const r = await animsGlbFor(this.requireBridge(), cache, animsSource());
            anims = readAnimsGlb(r.glb);
            animsMoving = undefined;
            // A saved edit changes the opened clip's own export: the set reads it again.
            setSession = newSetSession();
            const rig = await this.animsRig(document).catch(() => "");
            const animations = animsList(anims);
            // Frames and length as the file says. The export's last key is not the length: a still channel
            // has one key, at any time (a 0.4 s idle pose exported its keys at 0 and 0.017 s).
            const timing = await this.animsTiming(document).catch(() => new Map<string, { frames?: number; duration?: number; rootMotion?: boolean }>());
            for (const a of animations) {
              const t = timing.get(a.name);
              a.rootMotion = t?.rootMotion;
              a.frames = t?.frames ?? a.frames;
              if (t?.duration && t.duration > 0) a.duration = t.duration;
            }
            const { body, deform, bodyNote } = await this.animsBody(document, rig);
            // Making clips (AT2): offered on the rigs anim-core knows, with a project open.
            const makeWhy = this.animMaker ? this.animMaker.why(rig, document.gamePath ? undefined : document.uri.fsPath) : "Making animations is not available";
            const madeClip = document.gamePath ? undefined : this.animMaker?.madeClipOf(document.uri.fsPath);
            return reply(m.id, {
              make: {
                why: makeWhy,
                game: document.gamePath !== undefined,
                made: madeClip,
                from: madeClip ? this.animMaker?.madeFromOf(document.uri.fsPath) : undefined,
                rigs: this.animMaker?.rigs().map(({ id, label }) => ({ id, label })),
                rig: this.animMaker?.rigs().find((x) => x.rig === rig.toLowerCase())?.id,
              },
              lipSync: !!this.lipSync?.isSet(this.lipSyncSetOf(document) ?? ""),
              // A clip that is not the modder's own cannot be posed here: a copy of it can.
              ...(document.gamePath ? { copy: this.copyOffer(rig) } : {}),
              // PS1: Make for V, on a game clip on the man's or woman's base rig or V's own skeleton (not a made clip's own set).
              makeForV: !madeClip && Object.values(AnimRigs).some((r) => r.madeOn && [r.rig, AnimRigs[r.madeOn].rig].some((x) => x.toLowerCase() === rig.toLowerCase())),
              skeleton: animsSkeleton(anims).toString("base64"),
              animations,
              rig,
              path: r.glb,
              cached: r.cached,
              dirty: document.log.length > 0,
              rootMotion: this.context.globalState.get(RootMotionKey, false),
              light: this.context.workspaceState.get(LightKey),
              sideWidth: this.context.workspaceState.get(SideWidthKey),
              // Eyes at the player's own Field of View setting.
              gameFov: gameFieldOfView(),
              ...(body ? { body: bodyPayload(body) } : {}),
              ...(deform ? { deform } : {}),
              ...(bodyNote ? { bodyNote } : {}),
            });
          }
          case "animClip": {
            // A workspot's clips are in place: workspots in the game apply no root motion.
            if (workspotPlay) return reply(m.id, (await workspotPlay.clip(m.index ?? -1)).toString("base64"));
            if (!anims) throw new Error("The animations are not loaded");
            const moving = !!m.rootMotion;
            if (moving !== this.context.globalState.get(RootMotionKey, false)) await this.context.globalState.update(RootMotionKey, moving);
            if (moving && !animsMoving) {
              const cache = path.join(this.textures.root.fsPath, "mesh");
              const r = await animsGlbFor(this.requireBridge(), cache, animsSource(), true);
              if (!r.cached) this.log.appendLine(`cr2w editor: exported ${document.name} with root motion to ${r.glb}`);
              animsMoving = readAnimsGlb(r.glb);
            }
            return reply(m.id, animsClip(moving ? animsMoving! : anims, m.index ?? -1).toString("base64"));
          }
          case "animsLipSync": {
            // Open in Lip Sync, on a lip sync set: the tab at this set's character and scene, on the shown clip's line.
            const set = this.lipSyncSetOf(document);
            if (!set || !this.lipSync) return reply(m.id, null);
            if (!(await this.lipSync.openSet(set, typeof m.clip === "string" ? m.clip : undefined))) void vscode.window.showInformationMessage("The game's lip sync map does not list this set, so the Lip Sync editor cannot show whose it is.");
            return reply(m.id, null);
          }
          case "animsMake": {
            // Generate with Uthana, or a clip from a .glb, as a new clip or in place of the clip shown (AT2).
            if (!this.animMaker) throw new Error("Making animations is not available");
            const want = m.make;
            if (!want) throw new Error("Nothing to make");
            const setRig = await this.animsRig(document);
            const madeClip = document.gamePath ? undefined : this.animMaker.madeClipOf(document.uri.fsPath);
            const set = meshGamePath();
            // Replacing a made clip in its own set is making it again under its name; a game clip is replaced in a copy of its set.
            const replace = want.replace && !madeClip ? (set ? { set, clip: want.replace } : undefined) : undefined;
            // A new clip is for whom the panel says (an NPC or V); a replacement stays on the set's own rig.
            const rig = (!want.replace && want.for && this.animMaker.rigs().find((x) => x.id === want.for)?.rig) || setRig;
            if (want.replace && !madeClip && !replace) throw new Error("This file is not under a project's Archive folder or in the game, so its animations cannot be replaced");
            const result = await this.animMaker.run(
              {
                action: want.action,
                rig,
                prompt: want.prompt,
                length: want.length,
                model: want.model as import("./animMake").MakeRequest["model"],
                inPlace: want.inPlace,
                upperBodyOnly: want.upperBodyOnly,
                asWritten: want.asWritten,
                name: want.replace && madeClip ? madeClip : want.name,
                replace,
              },
              (stage, detail) => post({ type: "animsMakeStage", stage, detail }),
              document.gamePath ? undefined : document.uri.fsPath,
            );
            return reply(m.id, result);
          }
          case "animsEditInfo":
            // The Edit panel (AE2): only a project's made clip, in its own set.
            if (!this.animMaker || document.gamePath) return reply(m.id, null);
            return reply(m.id, (await this.animMaker.editInfo(document.uri.fsPath)) ?? null);
          case "animsEditDraft":
            // The Edit tab's and the timeline's unapplied steps, kept in the clip's record so a closed tab loses nothing.
            if (this.animMaker && !document.gamePath) this.animMaker.draft(document.uri.fsPath, m.steps ?? null);
            return;
          case "animsPair": {
            // The Pair tab (docs/design/pair-mode.md, PM1): a second person for a project's made clip.
            const pair = this.animMaker?.pair;
            const f = document.uri.fsPath;
            if (!pair || document.gamePath || !this.animMaker?.madeClipOf(f)) {
              if (m.act === "info") return reply(m.id, null);
              throw new Error("Only a project's animation can have a second person");
            }
            switch (m.act) {
              case "info":
                return reply(m.id, pair.info(f));
              case "add":
                return reply(m.id, await pair.add(f));
              case "person": {
                const p = await pair.person(f);
                const { body, deform, bodyNote } = m.withBody ? await this.bodyFor(undefined, p.rig) : {};
                return reply(m.id, { ...p, glb: p.glb.toString("base64"), ...(body ? { body: bodyPayload(body) } : {}), ...(deform ? { deform } : {}), ...(bodyNote ? { bodyNote } : {}) });
              }
              case "change":
                if (!m.change?.place) throw new Error("No change given");
                return reply(m.id, pair.change(f, m.change));
              case "lead":
                return reply(m.id, pair.lead(f));
              case "open":
                await pair.open(f, m.state);
                return reply(m.id, {});
              case "body":
                return reply(m.id, await pair.body(f, m.pair));
              case "match":
                return reply(m.id, await pair.match(f));
              case "game":
                return reply(m.id, await pair.game(f));
              case "remove":
                return reply(m.id, await pair.remove(f));
              default:
                throw new Error(`animsPair cannot ${String(m.act)}`);
            }
          }
          case "animsEditClip":
            if (!this.animMaker || document.gamePath) throw new Error("Only a project's animation has a timeline");
            return reply(m.id, await this.animMaker.clipBytes(document.uri.fsPath, m.source ?? undefined));
          case "animsHandPose":
            // TL10: a hand pose from the game's own clips, read from the modder's game (only references ship).
            if (!this.animMaker || document.gamePath) throw new Error("Only a project's animation has a timeline");
            return reply(m.id, await this.animMaker.handPose(document.uri.fsPath, String(m.pose ?? ""), m.side === "Left" ? "Left" : "Right"));
          case "animsBlender": {
            if (!this.animMaker) throw new Error("Editing animations is not available");
            if (document.log.length > 0) throw new Error("This file has changes in its tree that are not saved: save or revert them first");
            return reply(m.id, await this.animMaker.blender(document.uri.fsPath));
          }
          case "animsExit": {
            if (!this.animMaker) throw new Error("Making animations is not available");
            if (document.log.length > 0) throw new Error("This file has changes in its tree that are not saved: save or revert them first");
            return reply(m.id, await this.animMaker.exit(document.uri.fsPath));
          }
          case "animsEdit":
          case "animsEditUndo":
          case "animsEditRedo": {
            if (!this.animMaker) throw new Error("Editing animations is not available");
            if (document.log.length > 0) throw new Error("This file has changes in its tree that are not saved: save or revert them first");
            const f = document.uri.fsPath;
            const r = m.type === "animsEdit" ? await this.animMaker.edit(f, m.steps ?? []) : m.type === "animsEditUndo" ? await this.animMaker.undo(f) : await this.animMaker.redo(f);
            reply(m.id, r);
            // The set on disk is new: the document reads it again and the view rebuilds in place, keeping its camera
            // (the owner's AE2 run: closing and opening the tab was jarring).
            await document.revert(this.requireBridge(), "edit");
            return;
          }
          case "light":
            await this.context.workspaceState.update(LightKey, m.settings);
            return;
          case "sideWidth":
            await this.context.workspaceState.update(SideWidthKey, typeof m.width === "number" ? m.width : undefined);
            return;
          case "ghostTint":
            // A matter of taste, so kept for the modder across windows and workspaces; none is the default dark red.
            await this.context.globalState.update(GhostTintKey, typeof m.hex === "string" && /^#[0-9a-f]{6}$/i.test(m.hex) ? m.hex : undefined);
            return;
          case "sectorPayload": {
            // A new 3D view (the first, or after a save or revert): a new loader, so the saved file is read again.
            if (sectorLoader) this.log.appendLine(`sector view: a new view of ${document.name}; the previous loader stops`);
            sectorLoader?.dispose();
            sectorLoader = undefined;
            // A new view starts with no layers on, as the page does.
            layersOn = [];
            if (overlapsRun) overlapsRun.stopped = true;
            const sector = meshGamePath();
            if (!sector) throw new Error("A sector is read by its game path: open the game's file, or a copy under the project's Archive folder");
            this.sectorGame?.opened();
            reply(m.id, { sector, dirty: document.log.length > 0, light: this.context.workspaceState.get(LightKey), sideWidth: this.context.workspaceState.get(SideWidthKey), ghostTint: this.context.globalState.get<string>(GhostTintKey), showInGame: !!this.sectorGame, overlays: sectorPage?.overlays() ?? [], panels: sectorPage?.panels() ?? [] });
            // After the answer: what a tool draws as it hears of the view reaches a page that is up.
            sectorPage ??= this.sectorTools?.openView({
              sector,
              uri: document.uri.toString(),
              post,
              findNode: async (nodeRef) => {
                const r = await this.requireBridge().request<{ items: { index: number; ref?: string | null; transform?: { position?: number[] }; instances?: { position?: number[] }[] | null }[] }>("sector.nodes", { ...sectorRef(sector) });
                const found = r.items?.find((i) => sameNodeRef(i.ref, nodeRef));
                const p = found?.instances?.[0]?.position ?? found?.transform?.position;
                return found && { entry: found.index, ...(p?.length === 3 ? { position: { x: p[0], y: p[1], z: p[2] } } : {}) };
              },
            });
            return;
          }
          case "sectorToolMeshes": {
            // What tools' overlays draw (docs/design/sector-plugins.md, P2): each mesh as a plain .glb, one after another.
            const sector = meshGamePath();
            const cache = await worldCacheDir();
            for (const mesh of m.meshes ?? []) {
              if (viewGone) return;
              try {
                const glb = await plainGlb(this.requireBridge(), mesh, cache, sector ? sectorRef(sector) : undefined);
                post({ type: "sectorToolMesh", mesh, data: fs.readFileSync(glb).toString("base64") });
              } catch (e) {
                this.log.appendLine(`sector view: a tool's mesh ${mesh}: ${e instanceof Error ? e.message : String(e)}`);
                post({ type: "sectorToolMesh", mesh, error: e instanceof Error ? e.message : String(e) });
              }
            }
            return;
          }
          case "sectorPicked":
          case "sectorSelected":
          case "sectorMoved":
          case "sectorOverlayShown":
          case "sectorToolAct":
          case "sectorToolUse":
          case "sectorAnswer":
            sectorPage?.receive(m);
            return;
          case "sectorGame": {
            // Show in Game, and each pick sent along to EDGEbuilder (docs/design/sector-tools.md, L1).
            if (!m.sector || !/\.streamingsector$/i.test(m.sector) || !Number.isInteger(m.entry)) throw new Error("No sector entry to show");
            const how = m.how === "select" ? "select" : "focus";
            const root = (m.sector.toLowerCase() === (meshGamePath() ?? "").toLowerCase() ? sectorRef(m.sector) : layerRef(m.sector)).root;
            if (how === "select") void this.sectorGame?.show(m.sector, m.entry!, how, root);
            else await this.sectorGame?.show(m.sector, m.entry!, how, root);
            return reply(m.id, null);
          }
          case "sectorLoad": {
            // The opened sector, from the project's loose files when it is a project's copy; the coarser
            // sectors over it from the game. Meshes, markers and progress go to the page as they come.
            const bridge = this.requireBridge();
            const sector = meshGamePath();
            if (!sector) throw new Error("No game path for this sector");
            const worldCache = await worldCacheDir();
            // What the loader sends, counted for the log: a sector that shows markers and no meshes says where it stopped.
            let sent = 0;
            let firstProgress = true;
            if (!sectorLoader) {
              sectorLoader = createSectorLoader(bridge, {
                cacheDir: worldCache,
                onMesh: (b) => {
                  sent++;
                  post({ type: "sectorMesh", mesh: b.mesh, data: fs.readFileSync(b.glb).toString("base64"), placements: b.placements });
                },
                onMarkers: (s, markers) => {
                  this.log.appendLine(`sector view: ${markers.length} markers in ${path.basename(s)}`);
                  post({ type: "sectorMarkers", sector: s, markers });
                },
                onUnload: (s) => post({ type: "sectorUnload", sector: s }),
                onProgress: (p) => {
                  if (firstProgress || p.done === p.total) this.log.appendLine(`sector view: ${p.done} of ${p.total} meshes${p.current ? `, exporting ${p.current}` : ""}`);
                  firstProgress = false;
                  post({ type: "sectorProgress", ...p });
                },
              });
            }
            this.log.appendLine(`sector view: loading ${sector}${m.coarser ? " with the coarser sectors" : ""}${layersOn.length ? ` and ${layersOn.length} layer(s)` : ""} (cache ${worldCache})`);
            coarserOn = !!m.coarser;
            const sectors = await sectorsToDraw(sector);
            // Answers at once; the meshes follow as messages, and sectorDone at the end.
            const t0 = Date.now();
            const seq = ++drawSeq;
            void sectorLoader.set(sectors).then(
              (r) => {
                this.log.appendLine(`sector view: done in ${Date.now() - t0} ms: ${sent} mesh(es) sent, ${r.skipped.length} skipped${r.skipped.length ? `, first: ${r.skipped[0].id}: ${r.skipped[0].why}` : ""}`);
                postDone(seq, { type: "sectorDone", skipped: r.skipped, sectors: sectors.map((x) => (typeof x === "string" ? x : x.path)) });
              },
              (e) => {
                this.log.appendLine(`sector view: failed: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
                postDone(seq, { type: "sectorDone", skipped: [{ id: sector, why: e instanceof Error ? e.message : String(e) }], sectors: [] });
              },
            );
            return reply(m.id, null);
          }
          case "sectorOverlaps": {
            // The sectors whose things reach into this one, found nearest first and sent as they are found.
            const bridge = this.requireBridge();
            const sector = meshGamePath();
            if (!sector) throw new Error("No game path for this sector");
            if (overlapsRun) overlapsRun.stopped = true;
            const run = { stopped: false };
            overlapsRun = run;
            const cacheDir = path.join(await worldCacheDir(), "overlaps");
            // A new search: the matches of the last no longer hold.
            layerEntries.clear();
            let lastPost = 0;
            const t0 = Date.now();
            // The tab's settings (docs/design/sector-overlaps.md, O1): Nearby, Helpers, Proxies, and an area for Area.
            const opts = (m.options ?? {}) as { margin?: number; helpers?: boolean; proxies?: boolean; area?: { min: number[]; max: number[] } | null };
            const area = opts.area && [...opts.area.min, ...opts.area.max].length === 6 && [...opts.area.min, ...opts.area.max].every(Number.isFinite) ? opts.area : null;
            // The world index (W2): opened for this search when it is complete, and closed when the search ends, so a
            // rebuild can always replace its file; otherwise the search reads as it goes and REDcode asks once.
            let index: WorldIndex | undefined;
            try {
              const gameDir = (await bridge.info()).gameDir;
              if (gameDir) {
                const status = worldIndexStatus(gameDir);
                if (status.state === "complete") index = openWorldIndex(gameDir, undefined, status);
                else void offerWorldIndex(bridge, this.log, status);
              }
            } catch (e) {
              this.log.appendLine(`sector view: world index not used: ${e instanceof Error ? e.message : String(e)}`);
            }
            void findOverlaps(bridge, sectorRef(sector), {
              index,
              cacheDir,
              stopped: () => run.stopped,
              margin: Number.isFinite(opts.margin) ? Math.max(0, Number(opts.margin)) : 0,
              helpers: !!opts.helpers,
              proxies: !!opts.proxies,
              area,
              onQuery: (query) => {
                if (!run.stopped) post({ type: "sectorOverlapQuery", query });
              },
              onLayer: (layer) => {
                if (run.stopped) return;
                const own = layerRef(layer.path);
                // The entries stay here: the page asks for a layer by path, and the loader takes them.
                const { entries, ...listed } = layer;
                layerEntries.set(layer.path.toLowerCase(), entries);
                post({ type: "sectorOverlapLayer", layer: { ...listed, project: !!own.root } });
              },
              onProgress: (done, total) => {
                const now = Date.now();
                if (run.stopped || (now - lastPost < 200 && done < total)) return;
                lastPost = now;
                post({ type: "sectorOverlapProgress", done, total });
              },
            })
              .finally(() => index?.close())
              .then(
              (found) => {
                if (run.stopped) return;
                this.log.appendLine(`sector view: ${found.length} sector(s) reach into ${path.basename(sector)}, found in ${Date.now() - t0} ms${index ? " from the world index" : ""}`);
                post({ type: "sectorOverlapDone", count: found.length });
                // Layers on while the search ran again (other settings): each draws its new matches.
                if (layersOn.some((l) => !layersFull.has(l.toLowerCase())) && sectorLoader) {
                  const seq = ++drawSeq;
                  void sectorsToDraw(sector)
                    .then((sectors) => sectorLoader!.set(sectors).then((r) => postDone(seq, { type: "sectorDone", skipped: r.skipped, sectors: sectors.map((x) => (typeof x === "string" ? x : x.path)) })))
                    .catch((e) => this.log.appendLine(`sector view: layers after a search: ${e instanceof Error ? e.message : String(e)}`));
                }
              },
              (e) => {
                this.log.appendLine(`sector view: overlaps failed: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
                post({ type: "sectorOverlapDone", count: 0, error: e instanceof Error ? e.message : String(e) });
              },
            );
            return reply(m.id, null);
          }
          case "worldIndexBuild":
            // The Overlaps tab's own Build World Index: the command, with its question, progress and Cancel.
            await vscode.commands.executeCommand("redcode.buildWorldIndex");
            return reply(m.id, null);
          case "sectorLayers": {
            // The layers turned on changed: the loader loads the new ones and unloads the rest.
            layersOn = (m.layers ?? []).filter((x) => /\.streamingsector$/i.test(x));
            layersFull = new Set((m.full ?? []).map((x) => x.toLowerCase()));
            const sector = meshGamePath();
            if (!sector || !sectorLoader) return reply(m.id, null);
            const sectors = await sectorsToDraw(sector);
            const whole = layersOn.filter((l) => !layerOnly(l)).length;
            this.log.appendLine(`sector view: ${layersOn.length} layer(s) on, ${whole} whole, the rest by their matches`);
            const seq = ++drawSeq;
            void sectorLoader.set(sectors).then(
              (r) => postDone(seq, { type: "sectorDone", skipped: r.skipped, sectors: sectors.map((x) => (typeof x === "string" ? x : x.path)) }),
              (e) => postDone(seq, { type: "sectorDone", skipped: [{ id: sector, why: e instanceof Error ? e.message : String(e) }], sectors: [] }),
            );
            return reply(m.id, null);
          }
          case "sectorOpen": {
            // A layer's sector in its own tab: the project's copy when it has one.
            if (!m.path || !/\.streamingsector$/i.test(m.path)) throw new Error("No sector to open");
            const own = layerRef(m.path);
            const uri = own.root ? vscode.Uri.file(path.join(own.root, m.path)) : gameUri(m.path);
            await openTab(uri, cr2wViewTypeFor(m.path));
            return reply(m.id, null);
          }
          case "sectorLinks": {
            // The picked panel's Links (docs/design/sector-layers.md, L3): its definition, placements, inner record and files.
            if (!m.sector || !Number.isInteger(m.entry)) throw new Error("No sector entry");
            const json = await sectorJson(m.sector), links = entryLinks(m.sector, json, m.entry!), ad = adWords(json, links.node);
            return reply(m.id, { ...links, opened: m.sector.toLowerCase() === (meshGamePath() ?? "").toLowerCase(), ...(ad !== undefined ? { ad } : {}) });
          }
          case "sectorShowAd":
            // An ad of the project's for one screen (docs/design/ad-editor.md, AD5): the Ad Editor asks which.
            if (!m.sector || !Number.isInteger(m.entry)) throw new Error("No sector entry");
            void vscode.commands.executeCommand("redcode.showAdHere", { sector: m.sector, entry: m.entry });
            return reply(m.id, null);
          case "sectorPlacements": {
            // The tree's Select Placements in 3D: the entries that place the node, or the inner record, the path is in.
            const sector = meshGamePath();
            if (!sector || !m.path) return reply(m.id, null);
            return reply(m.id, placementsOf(sector, await sectorJson(sector), m.path) ?? null);
          }
          case "sectorOpenAt": {
            // A layer's thing in its own sector's tab, picked there: the project's copy when it has one.
            if (!m.sector || !/\.streamingsector$/i.test(m.sector)) throw new Error("No sector to open");
            const own = layerRef(m.sector);
            const uri = own.root ? vscode.Uri.file(path.join(own.root, m.sector)) : gameUri(m.sector);
            // An instanced mesh's copy by its number, so the same copy is picked there.
            if (Number.isInteger(m.entry)) this.showSectorEntry(uri, Number.isInteger(m.copy) ? `${m.entry}.${m.copy}` : m.entry!);
            await openTab(uri, cr2wViewTypeFor(m.sector));
            return reply(m.id, null);
          }
          case "findCopies":
            // Every sector that places a mesh (docs/design/sector-overlaps.md, W3): the command shows its list.
            if (!m.mesh) throw new Error("No mesh");
            void vscode.commands.executeCommand("redcode.findCopies", {
              mesh: m.mesh,
              ...(m.sector && Number.isInteger(m.entry) ? { from: { sector: m.sector, entry: m.entry, ...(Number.isInteger(m.copy) ? { copy: m.copy } : {}) } } : {}),
            });
            return reply(m.id, null);
          case "sectorFile": {
            // A file a thing uses, from the Links row: the project's copy when it has one, else the game's.
            if (!m.path) throw new Error("No file");
            const root = sectorRef(meshGamePath() ?? "").root;
            const loose = root ? path.join(root, ...m.path.split(/[\\/]/)) : undefined;
            if (loose && fs.existsSync(loose)) {
              if (opensInCr2wEditor(loose)) await openTab(vscode.Uri.file(loose), cr2wViewTypeFor(loose));
              else await vscode.commands.executeCommand("vscode.open", vscode.Uri.file(loose));
            } else await this.openGameFile(m.path);
            return reply(m.id, null);
          }
          case "sectorMeshInfo": {
            // A drawn mesh's appearances and the material each names per submesh: for By material and the picked panel.
            const sector = meshGamePath();
            if (!sector || !m.mesh) throw new Error("No mesh");
            return reply(m.id, await meshMaterials(this.requireBridge(), await worldCacheDir(), m.mesh, sectorRef(sector)));
          }
          case "sectorRender": {
            // The picked thing with its materials: its plain export (the same parts and UVs) with rendered maps on
            // it, from EDGEmat when it is installed (it sees setups being edited), else from the edgemat-core
            // REDcode bundles. WolvenKit's export "with materials" puts no textures in the .glb, so it is only
            // the fallback for a mesh not in the cache.
            const sector = meshGamePath();
            if (!sector || !m.mesh) throw new Error("No mesh");
            const bridge = this.requireBridge();
            const cache = await worldCacheDir();
            const from = sectorRef(sector);
            const glb = m.look ? undefined : (cachedGlb(cache, m.mesh, from) ?? (await texturedGlb(bridge, m.mesh, cache, from)));
            // A project's own copy is rendered from its file.
            const loose = from.root ? path.join(from.root, ...m.mesh.split(/[\\/]/)) : undefined;
            const edgemat = await findEdgemat();
            // On EDGEmat's Desk (M2): its copy there, with the edits being made. A copy taken off the Desk is gone.
            // A tool's own copy (docs/design/sector-plugins.md, P4) is the one it names, and a tool that names none
            // means the mesh as it is in the game or the project.
            if (m.file && !fs.existsSync(m.file)) throw new Error(`${m.file} is not there`);
            const copy = m.look ? m.file : edgemat ? deskCopies.get(m.mesh.toLowerCase()) : undefined;
            const desk = copy && fs.existsSync(copy) ? copy : undefined;
            if (copy && !desk) deskCopies.delete(m.mesh.toLowerCase());
            // The materials each part names come from the Desk's copy too: a part can wear another material there.
            const namesFrom: SectorRef = desk ? { path: sector, root: desk.slice(0, desk.length - m.mesh.length - 1) } : from;
            const look = appearanceOf(await meshMaterials(bridge, cache, m.mesh, namesFrom).catch(() => []), m.appearance);
            const names = [...new Set(look?.chunkMaterials ?? [])].filter((x) => x);
            const req = { mesh: desk ?? (loose && fs.existsSync(loose) ? loose : m.mesh), ...(look ? { appearance: look.name } : {}), ...(names.length ? { materials: names } : {}) };
            let maps: Record<string, Record<string, unknown>> | undefined;
            let mapsError: string | undefined;
            try {
              let r: Record<string, RenderedMaterial>;
              if (edgemat) {
                if (!materialWatch)
                  materialWatch = edgemat.onDidChangeMaterials((e) => {
                    noteDeskCopy(e.mesh);
                    post({ type: "materialsChanged", mesh: e.mesh, materials: e.materials, ...(e.uniforms ? { uniforms: e.uniforms } : {}) });
                  });
                r = await edgemat.renderMaterials(req);
              } else {
                r = await renderMaterials(bridgeOver((method, params) => bridge.request(method, params)), undefined, path.join(this.textures.root.fsPath, "edgemat"), req, (line) => this.log.appendLine(`sector view: render: ${line}`));
              }
              maps = Object.fromEntries(Object.entries(r).map(([name, x]) => [name, mapsForWebview(x)]));
            } catch (e) {
              mapsError = e instanceof Error ? e.message : String(e);
              this.log.appendLine(`sector view: could not render the materials of ${m.mesh}: ${mapsError}`);
            }
            return reply(m.id, { ...(glb ? { data: fs.readFileSync(glb).toString("base64") } : {}), appearance: look?.name, chunkMaterials: look?.chunkMaterials ?? [], edgemat: !!edgemat, desk: !!desk, ...(maps ? { maps } : {}), ...(mapsError ? { mapsError } : {}) });
          }
          case "sectorScripts": {
            // The Scripts button: the menu answers at once; a run tells the page how it goes (sectorScript).
            const sector = meshGamePath();
            if (!sector) throw new Error("A sector script needs the sector's game path: open the game's file, or a copy under the project's Archive folder");
            const host: ScriptHost = {
              document,
              bridge: this.requireBridge(),
              sector,
              post,
              changed: () => {
                for (const w of this.pages.get(document) ?? []) void w.postMessage({ type: "changed", path: "" });
              },
              layers: [...layersOn],
              selectedIds: m.ids ?? [],
              layerJson: sectorJsonTo,
              layerOnly,
            };
            reply(m.id, null);
            void this.scripts.menu(host, m.entries ?? []).catch((e) => {
              this.log.appendLine(`script: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
              void vscode.window.showErrorMessage(`Sector scripts: ${e instanceof Error ? e.message : String(e)}`);
            });
            return;
          }
          case "sectorEntriesOf": {
            // The footer search on a sector's 3D view (the owner, 2026-11-25): the hits, as paths in the file, become
            // the node data entries they belong to: a hit under nodeData.Data.<k> is entry k, one under nodes.<n> every
            // entry that places node n.
            const sector = meshGamePath();
            if (!sector) throw new Error("No game path for this sector");
            const entries = new Set<number>();
            const nodesHit = new Set<number>();
            // A hit inside one inner record of a cooked node (REDbridge 0.20.0 walks those buffers) is that record's
            // entries only, not every thing the node places (EDGEweb's RC14, 2026-11-29: a mesh name inside an
            // instanced node selected its 2,258 things). A hit among its copies' transforms selects nothing.
            const innerHit = new Map<number, Set<number>>();
            for (const p of (m.paths ?? []) as string[]) {
              const e = /^nodeData\.Data\.(\d+)(?:\.|$)/.exec(p);
              if (e) entries.add(Number(e[1]));
              const n = /^nodes\.(\d+)(?:\.|$)/.exec(p);
              if (!n) continue;
              const node = Number(n[1]);
              const inner = /^nodes\.\d+\.Data\.buffer\.Data\.(?:InnerNodes|TransformRanges)\.(\d+)(?:\.|$)/.exec(p);
              if (inner) innerHit.set(node, (innerHit.get(node) ?? new Set<number>()).add(Number(inner[1])));
              else if (!/^nodes\.\d+\.Data\.cookedWorldTransformsBuffer(?:\.|$)/.test(p)) nodesHit.add(node);
            }
            for (const n of nodesHit) innerHit.delete(n);
            // With the search's words (EDGEweb's SR2, 2026-11-27): also every thing whose class, mesh or resource holds
            // them, as sector.nodes reads them. The file's values miss a cooked or instanced node's mesh (its path sits
            // in data cr2w.search does not walk) and every class name.
            const query = typeof m.query === "string" ? m.query.trim().toLowerCase() : "";
            if (nodesHit.size || innerHit.size || query) {
              const bridge = this.requireBridge();
              const r = await bridge.request<{ items: { index: number; node: number; kind?: string; ref?: string | null; resource?: string | null }[] }>("sector.nodes", { ...sectorRef(sector) });
              const ofInner: { index: number; node: number }[] = [];
              for (const i of r.items ?? []) {
                if (nodesHit.has(i.node)) entries.add(i.index);
                else if (query && [i.kind, i.ref, i.resource].some((t) => t?.toLowerCase().includes(query))) entries.add(i.index);
                else if (innerHit.has(i.node)) ofInner.push(i);
              }
              // Which inner record each of those entries places: its instanceIndex (none: the first).
              for (let at = 0; at < ofInner.length; at += 500) {
                const part = ofInner.slice(at, at + 500);
                const read = (await bridge.getNodes(document.doc, part.map((i) => `nodeData.Data.${i.index}`), 400)) as PropsNode[];
                part.forEach((i, k) => {
                  const c = read[k]?.children?.find((x) => x.name === "instanceIndex");
                  const v = c?.value && typeof c.value === "object" && "$value" in (c.value as Record<string, unknown>) ? (c.value as Record<string, unknown>).$value : c?.value;
                  const inner = Number(v);
                  if (innerHit.get(i.node)!.has(Number.isInteger(inner) && inner >= 0 && inner < 0xffffffff ? inner : 0)) entries.add(i.index);
                });
              }
            }
            return reply(m.id, [...entries].sort((a, b) => a - b));
          }
          case "sectorProps":
          case "sectorPropsSet": {
            // The Properties tab (a modder's request, 2026-11-24): what the selected things share, edited on all of them.
            const bridge = this.requireBridge();
            const sector = meshGamePath();
            if (!sector) throw new Error("No game path for this sector");
            const entries = [...new Set((m.entries ?? []).filter((e) => Number.isInteger(e) && e >= 0))].slice(0, 5000);
            const read = async (paths: string[]) => {
              const out: PropsNode[] = [];
              for (let i = 0; i < paths.length; i += 500) out.push(...((await bridge.getNodes(document.doc, paths.slice(i, i + 500), 400)) as PropsNode[]));
              return out;
            };
            const entryNodes = await read(entries.map((e) => `nodeData.Data.${e}`));
            const indices = [...new Set(entryNodes.map(nodeIndexOf).filter((x): x is number => x !== undefined))];
            const nodeList = await read(indices.map((i) => `nodes.${i}.Data`));
            const nodes = new Map(indices.map((i, k) => [i, nodeList[k]]));
            if (m.type === "sectorPropsSet") {
              const target = m.propTarget === "node" ? "node" : "entry";
              const changes = propChanges(sector, entries, entryNodes, nodes, target, m.property ?? "", m.value);
              const host: ScriptHost = {
                document,
                bridge,
                sector,
                post,
                changed: () => {
                  for (const w of this.pages.get(document) ?? []) void w.postMessage({ type: "changed", path: "" });
                },
              };
              await this.scripts.applyChanges(host, `Set ${m.property} on ${target === "node" ? `${indices.length} node(s)` : `${entries.length} node data entr${entries.length === 1 ? "y" : "ies"}`}`, changes);
              return reply(m.id, { changes: changes.length });
            }
            // Enums offer their values; describeType once a type.
            const enumsOf = new Map<string, string[] | undefined>();
            const withEnums = async (rows: ReturnType<typeof sharedProps>) => {
              for (const r of rows) {
                if (!enumsOf.has(r.type)) {
                  const d = (await bridge.describeType(r.type).catch(() => null)) as { kind?: string; enumValues?: string[] } | null;
                  enumsOf.set(r.type, d?.kind === "enum" ? d.enumValues : undefined);
                }
                const values = enumsOf.get(r.type);
                if (values) r.enumValues = values;
              }
              return rows;
            };
            const types = [...new Set(nodeList.map((n) => n.type))];
            return reply(m.id, {
              entries: entries.length,
              nodes: indices.length,
              entryType: entryNodes[0]?.type ?? "",
              nodeTypes: types,
              entryProps: await withEnums(sharedProps(entryNodes)),
              nodeProps: await withEnums(sharedProps(nodeList)),
              game: !!document.gamePath,
            });
          }
          case "sectorScriptStop":
            this.scripts.stop(document);
            return reply(m.id, null);
          case "sectorAction": {
            // The selected list's own actions (docs/design/sector-selection.md), for many things at once.
            if (m.action === "copy") {
              await vscode.env.clipboard.writeText(m.text ?? "");
              void vscode.window.setStatusBarMessage("REDcode: the selection is copied.", 3000);
              return reply(m.id, null);
            }
            if (m.action === "addMeshes") {
              const meshes = [...new Map((m.meshes ?? []).map((x) => [x.toLowerCase(), x])).values()];
              if (!meshes.length) return reply(m.id, null);
              const pick = await vscode.window.showInformationMessage(
                meshes.length === 1
                  ? `Add ${meshes[0].split("\\").pop()} to the project? A change to it then shows everywhere the game uses this mesh, not only here.`
                  : `Add ${meshes.length} meshes to the project? A change to one then shows everywhere the game uses it, not only here.`,
                "Add Them",
              );
              if (pick) await vscode.commands.executeCommand("redcode.addToProject", { kind: "file", file: { name: meshes[0] } }, { files: meshes.map((name) => ({ name })) });
              return reply(m.id, null);
            }
            const sector = meshGamePath();
            if (!sector || !m.mesh) throw new Error("No mesh");
            const mesh = m.mesh;
            const root = sectorRef(sector).root;
            const loose = root ? path.join(root, ...mesh.split(/[\\/]/)) : undefined;
            const inProject = !!loose && fs.existsSync(loose);
            switch (m.action) {
              case "openInEdgemat": {
                const opened = await openInEdgemat({ mesh: inProject ? loose! : mesh, ...(m.appearance ? { appearance: m.appearance } : {}) }, this.log);
                // Its copy on the Desk (M2): the picked thing is drawn from it from now on.
                if (opened?.mesh) {
                  noteDeskCopy(opened.mesh);
                  if (deskCopies.has(mesh.toLowerCase())) post({ type: "materialsChanged", mesh: opened.mesh, materials: [] });
                }
                break;
              }
              case "openMesh":
                // View in 3D: on the appearance the thing has in the sector, in a tab already open too.
                if (m.appearance) this.showMeshAppearance(inProject ? vscode.Uri.file(loose!) : gameUri(mesh), m.appearance);
                if (inProject) await openTab(vscode.Uri.file(loose!), cr2wViewTypeFor(mesh));
                else await this.openGameFile(mesh);
                break;
              case "addMesh": {
                // Already there: Add to Project's own question (open the project's copy, or replace it) is the one to ask.
                if (inProject) {
                  await vscode.commands.executeCommand("redcode.addToProject", { kind: "file", file: { name: mesh } });
                  break;
                }
                const pick = await vscode.window.showInformationMessage(
                  `Add ${mesh.split("\\").pop()} to the project? A change to it then shows everywhere the game uses this mesh, not only here.`,
                  "Add It",
                );
                if (pick) await vscode.commands.executeCommand("redcode.addToProject", { kind: "file", file: { name: mesh } });
                break;
              }
              default:
                throw new Error(`No sector action ${m.action}`);
            }
            return reply(m.id, null);
          }
          case "animsSet": {
            // The opened clip's synced set: its members across the .anims files of its game folder.
            const gamePath = meshGamePath();
            if (isWorkspot) return reply(m.id, { members: [] });
            if (!gamePath) return reply(m.id, { members: [], why: "A set is found by the file's game folder: open the game's file, or a copy under the project's Archive folder" });
            setList = await listSet(this.requireBridge(), gamePath, m.clip ?? "");
            return reply(m.id, { members: setList.map((x) => ({ role: x.role, file: x.file, name: x.file.split("\\").pop(), clip: x.clip, rig: x.rig, duration: x.duration, alternatives: x.alternatives, active: x.active, self: x.self, buffer: x.buffer })) });
          }
          case "animsEditCopy": {
            // The clip shown as a clip of the modder's own, on the same body: on EDGEanim's Desk when it is here, else in the project.
            if (!this.animMaker) throw new Error("Making animations is not available");
            const set = document.gamePath;
            const clip = typeof m.clip === "string" ? m.clip : undefined;
            if (!set || !clip) throw new Error("Pick an animation in the list first");
            if (edgeanimHere()) {
              await vscode.commands.executeCommand("edgeanim.copyGameClip", set, clip);
              return reply(m.id, {});
            }
            const rig = await this.animsRig(document);
            const why = this.animMaker.why(rig);
            if (why) throw new Error(why);
            const r = await this.animMaker.run({ action: "game", rig, pieces: [{ set, clip }] }, () => undefined);
            return reply(m.id, { clip: r.clip });
          }
          case "animsMakeForV": {
            // PS1, Make for V: game clips as a new clip for V in the project, each a block on its timeline, joined by blends.
            if (!this.animMaker) throw new Error("Making animations is not available");
            const clip = typeof m.clip === "string" ? m.clip : undefined;
            let vRig: "player_woman" | "player_man" | undefined;
            let pieces: GamePiece[];
            let from: Record<string, unknown> | undefined;
            if (isWorkspot) {
              if (!workspotPlay || !workspotShown) throw new Error("The workspot is not loaded yet");
              const { info, body } = workspotShown;
              // V's clips are made from the NPC rig of the same body, so the clips shown must be on V or on that rig.
              vRig = body.v ?? (Object.values(AnimRigs).find((r) => r.madeOn && AnimRigs[r.madeOn].rig.toLowerCase() === body.source.toLowerCase())?.id as "player_woman" | "player_man" | undefined);
              if (!vRig) throw new Error(`V's animations are made from the man's or woman's base rig: pick V in the body list first (it shows ${body.label})`);
              const walk = playThrough(info);
              const idles = new Set(info.rows.filter((r) => r.kind === "Sequence" && r.anim).map((r) => r.anim!.toLowerCase()));
              const choice = await vscode.window.showQuickPick(
                [
                  { label: "The walk", description: `${walk.length} animations as Play Through plays them, each idle cut to 2 s`, walk: true },
                  ...(clip ? [{ label: "This animation", description: clip, walk: false }] : []),
                ],
                { title: "Make for V", placeHolder: "What becomes the new animation: each game animation a clip on its timeline, joined by blends" },
              );
              if (!choice) return reply(m.id, null);
              const names = choice.walk ? walk : [clip!];
              pieces = names.map((n) => {
                const set = workspotPlay!.setOf(n);
                if (!set) throw new Error(`${n} is not in the workspot's sets for this body`);
                return { set, clip: n, ...(choice.walk && idles.has(n.toLowerCase()) ? { length: 2 } : {}) };
              });
              from = { workspot: document.gamePath ?? document.uri.fsPath };
            } else {
              const set = document.gamePath ?? archiveGamePathOf(document.uri.fsPath);
              if (!set || !clip) throw new Error("Make for V takes a game animation: the game's .anims, or a copy under the project's Archive folder");
              const rig = (await this.animsRig(document)).toLowerCase();
              const v = Object.values(AnimRigs).find((r) => r.madeOn && (r.rig.toLowerCase() === rig || AnimRigs[r.madeOn].rig.toLowerCase() === rig));
              if (!v) throw new Error("Make for V takes animations on the man's or woman's base rig, or on V's own skeleton");
              vRig = v.id as "player_woman" | "player_man";
              pieces = [{ set, clip }];
            }
            const rigPath = AnimRigs[vRig].rig;
            const why = this.animMaker.why(rigPath);
            if (why) throw new Error(why);
            const name = await vscode.window.showInputBox({ title: `Make for V (${AnimRigs[vRig].label})`, prompt: "The new animation's name (lowercase letters, digits and _); from the first animation's name when empty", ignoreFocusOut: true });
            if (name === undefined) return reply(m.id, null);
            const r = await this.animMaker.run({ action: "game", rig: rigPath, pieces, from, name: name || undefined }, () => undefined);
            void vscode.window.showInformationMessage([`Made ${r.clip} for V in ${r.set}, ${pieces.length} clip(s) on its timeline.`, ...r.notes].join(" "));
            return reply(m.id, { clip: r.clip });
          }
          case "workspotBody":
            // Another body for the workspot: kept for the document; the page builds its view again.
            if (typeof m.body !== "string") throw new Error("No body named");
            this.workspotBody.set(document.uri.toString(), m.body);
            workspotPlay = undefined;
            return reply(m.id, {});
          case "animsSetPlace": {
            const cache = path.join(this.textures.root.fsPath, "mesh");
            const placed = await placeSet(this.requireBridge(), cache, setSession, setList, m.include ?? [], setSource);
            const describe = (from: string) => {
              if (!from) return "";
              const [id, ...rest] = from.split(".");
              const who = setList[Number(id)]?.role ?? id;
              const what = rest.join(".");
              return what.endsWith(", reversed") ? `${who}'s ${what.replace(", reversed", "")}, the other way` : `${who}'s ${what}`;
            };
            return reply(m.id, placed.map((x) => ({ index: x.index, matrix: x.placement ? toMatrix(x.placement.placement) : null, from: describe(x.placement?.from ?? ""), spread: x.placement?.spread ?? null, ambiguous: !!x.placement?.ambiguous, problem: x.problem ?? null })));
          }
          case "animsMember": {
            const member = setList[m.index ?? -1];
            if (!member) throw new Error("No such member of the set");
            const cache = path.join(this.textures.root.fsPath, "mesh");
            const glb = await memberGlb(this.requireBridge(), cache, setSession, member, setSource);
            const index = (glb.json.animations ?? []).findIndex((a) => a.name === member.clip);
            if (index < 0) throw new Error(`${member.file} has no ${member.clip}`);
            const { body, bodyNote } = await this.bodyFor(this.setBodies.get(document.uri.toString())?.[member.role.toLowerCase()], member.rig);
            return reply(m.id, {
              skeleton: animsSkeleton(glb).toString("base64"),
              clip: animsClip(glb, index).toString("base64"),
              ...(body ? { body: bodyPayload(body) } : {}),
              ...(bodyNote ? { bodyNote } : {}),
            });
          }
          case "findItems":
            await this.findItems(meshGamePath() ?? "", m.appearance);
            return reply(m.id, null);
          case "openInEdgemat":
            await openInEdgemat({ mesh: meshRef(), ...(m.appearance ? { appearance: m.appearance } : {}) }, this.log);
            return reply(m.id, null);
          case "renderMaterials": {
            const edgemat = await findEdgemat();
            if (!edgemat) throw new Error("EDGEmat is not installed or not running");
            const maps = await edgemat.renderMaterials({ mesh: meshRef(), appearance: m.appearance, materials: m.materials });
            return reply(m.id, Object.fromEntries(Object.entries(maps).map(([name, r]) => [name, mapsForWebview(r)])));
          }
          case "documentTexture": {
            // The open file itself, for the texture view: the game's copy, or the file on disk.
            const bridge = this.requireBridge();
            let png: string;
            if (document.gamePath) {
              png = this.textures.pngForGamePath(document.gamePath);
              await bridge.toPng(document.gamePath, png);
            } else {
              png = this.textures.pngForFile(document.uri.fsPath);
              await bridge.fileToPng(document.uri.fsPath, png);
            }
            return reply(m.id, { png, src: webview.asWebviewUri(vscode.Uri.file(png)).toString() });
          }
          case "textureData": {
            // The resource URI was refused (it has been, with a 401, on one machine): send the bytes inline.
            const png = path.resolve(m.png ?? "");
            if (!png.toLowerCase().startsWith(this.textures.root.fsPath.toLowerCase())) {
              throw new Error("Only PNGs the extension converted can be sent inline.");
            }
            this.log.appendLine(`cr2w editor: the page could not load ${png}; sending it inline`);
            return reply(m.id, `data:image/png;base64,${fs.readFileSync(png).toString("base64")}`);
          }
          case "locText": {
            // The text behind a LocKey value, in the LocKeys language; the project's own entry wins.
            const key = m.query ?? "";
            const language = vscode.workspace.getConfiguration("redcode").get<string>("loc.language", "en-us") || "en-us";
            const entry = (await this.requireBridge().locGet([key], language, document.gamePath ? undefined : projectDirOf(document.uri.fsPath)))[key];
            return reply(m.id, entry ? entry.female || entry.male : null);
          }
          case "addToProject":
            // The header's Add to Project on a game file: the same as the + in Game Assets and Search game files.
            if (!document.gamePath) return reply(m.id, null);
            await vscode.commands.executeCommand("redcode.addToProject", { kind: "file", file: { name: document.gamePath } });
            return reply(m.id, null);
          case "openAsJson":
            if (document.gamePath) this.openGameAsJson(document.gamePath);
            else this.openAsJson(document.uri.fsPath);
            return;
          case "reveal":
            if (!document.gamePath) await vscode.commands.executeCommand("revealFileInOS", document.uri);
            return;
          case "log":
            this.log.appendLine(`cr2w page: ${m.label ?? ""}`);
            return;
          case "partAction":
            // An action picked on a part of the 3D view (#57): to the tool that opened the mesh with it.
            if (partFile) this.partActions?.fire(partFile, m.pick, (e) => this.log.appendLine(`onPartAction listener: ${e instanceof Error ? e.message : String(e)}`));
            return;
          case "columns": {
            // The page sends its whole map; keep the finite, positive widths.
            const widths = Object.fromEntries(Object.entries(m.widths ?? {}).filter(([, w]) => typeof w === "number" && Number.isFinite(w) && w > 0));
            await this.context.globalState.update(TableColumnsKey, widths);
            return;
          }
        }
      } catch (e) {
        fail(m.id, e);
      }
    });
    return new vscode.Disposable(() => {
      reload.dispose();
      messages.dispose();
      partWatch?.();
      materialWatch?.dispose();
      viewGone = true;
      sectorLoader?.dispose();
      sectorPage?.close();
      if (overlapsRun) overlapsRun.stopped = true;
      this.pages.get(document)?.delete(webview);
      // The last page of the document is gone: a script running on it stops.
      if (!this.pages.get(document)?.size) this.scriptsUi?.stop(document);
    });
  }

  /**
   * Find Items in the mesh viewer: the item records whose look shows the mesh, in a list with the
   * appearance shown first. Picking one opens its record page; its buttons copy the record name or
   * open the .app. Without items, the .app looks that show the mesh can be opened instead.
   */
  private async findItems(gamePath: string, appearance: string | undefined): Promise<void> {
    if (!gamePath) return;
    const language = vscode.workspace.getConfiguration("redcode").get<string>("loc.language", "en-us") || "en-us";
    let found;
    try {
      found = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: "Finding the items that use this mesh (the first time loads TweakDB)…" },
        () => this.requireBridge().meshItems(gamePath, undefined, language),
      );
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (/method not found|mesh\.items/i.test(message) || (e as { code?: number }).code === -32601) {
        void vscode.window.showWarningMessage("Find Items needs a newer REDbridge (0.11.0 or later). Run REDcode: Update REDbridge.");
      } else {
        void vscode.window.showErrorMessage(`Find Items: ${message}`);
      }
      return;
    }
    this.log.appendLine(`cr2w editor: mesh.items ${gamePath}: ${found.items.length} items, ${found.looks.length} looks`);
    const name = gamePath.split("\\").pop() ?? gamePath;
    if (found.items.length === 0) {
      if (found.looks.length === 0) {
        void vscode.window.showInformationMessage(`No item record shows ${name}. Find Items covers items that pick their look by appearanceName, such as clothing; weapons and NPC appearances are not found.`);
        return;
      }
      const look = await vscode.window.showQuickPick(
        found.looks.map((l) => ({ label: l.look, description: l.meshAppearance, detail: l.app, app: l.app })),
        { title: `No item record shows ${name}; ${found.looks.length} appearance file looks do`, placeHolder: "Open an appearance file", matchOnDetail: true },
      );
      if (look) await this.openGameFile(look.app);
      return;
    }

    // One entry per record and mesh appearance: a record often has a look per body and camera.
    type Entry = vscode.QuickPickItem & { item?: MeshItem };
    const groups = new Map<string, MeshItem[]>();
    for (const i of found.items) {
      const key = `${i.record}|${i.meshAppearance}`;
      groups.set(key, [...(groups.get(key) ?? []), i]);
    }
    const copy: vscode.QuickInputButton = { iconPath: new vscode.ThemeIcon("copy"), tooltip: "Copy the record name" };
    const openApp: vscode.QuickInputButton = { iconPath: new vscode.ThemeIcon("go-to-file"), tooltip: "Open the appearance file" };
    const entryOf = (list: MeshItem[]): Entry => {
      const i = list[0];
      return {
        label: i.record,
        description: i.displayName?.text ?? undefined,
        detail: `${i.meshAppearance}  ·  ${i.app.split("\\").pop()} ${[...new Set(list.map((x) => x.look))].join(", ")}  ·  ${i.appearanceName}`,
        buttons: [copy, openApp],
        item: i,
      };
    };
    const shown = [...groups.values()].filter((l) => appearance && l[0].meshAppearance.toLowerCase() === appearance.toLowerCase());
    const others = [...groups.values()].filter((l) => !shown.includes(l));
    const entries: Entry[] = [];
    if (shown.length > 0) entries.push({ label: `Shows ${appearance}`, kind: vscode.QuickPickItemKind.Separator }, ...shown.map(entryOf));
    if (others.length > 0) entries.push({ label: shown.length > 0 ? "Other appearances of this mesh" : "Items", kind: vscode.QuickPickItemKind.Separator }, ...others.map(entryOf));

    const pick = vscode.window.createQuickPick<Entry>();
    pick.title = `Items that show ${name}`;
    pick.placeholder = `${groups.size} items; pick one to open its record`;
    pick.matchOnDescription = true;
    pick.matchOnDetail = true;
    pick.items = entries;
    pick.onDidTriggerItemButton(async (e) => {
      if (!e.item.item) return;
      if (e.button === copy) {
        await vscode.env.clipboard.writeText(e.item.item.record);
        void vscode.window.setStatusBarMessage(`Copied ${e.item.item.record}`, 3000);
      } else {
        pick.hide();
        await this.openGameFile(e.item.item.app);
      }
    });
    pick.onDidAccept(() => {
      const record = pick.selectedItems[0]?.item?.record;
      pick.hide();
      if (record) void vscode.commands.executeCommand("redcode.openTweakRecord", record);
    });
    pick.onDidHide(() => pick.dispose());
    pick.show();
  }

  private async openGameFile(gamePath: string): Promise<void> {
    await openTab(gameUri(gamePath), cr2wViewTypeFor(gamePath));
  }

  /**
   * What an .anims plays on (docs/design/animation.md, A2): the entity REDcodeApi.openAnimation gave, or
   * the base body of a man's or woman's base rig, or nothing (the bones alone). bodyNote says why not.
   */
  /**
   * A workspot's animation view (PS0): the saved file read as JSON, its clips loaded on the body picked for it
   * (V's woman's body first when the workspot has a woman's set), its entry tree with each row's clip by index,
   * and the walk through it as the game plays it.
   */
  private async workspotPayload(document: Cr2wDocument, keep: (play: WorkspotPlay, info: WorkspotInfo, body: WorkspotBody) => void, step: (text: string) => void): Promise<Record<string, unknown>> {
    const bridge = this.requireBridge();
    const r = document.gamePath ? await bridge.toJson(document.gamePath) : await bridge.fileToJson(document.uri.fsPath);
    if (!r.json) throw new Error("REDbridge gave no JSON for the workspot");
    const info = parseWorkspot(JSON.parse(r.json));
    const bodies = workspotBodies(info);
    if (bodies.length === 0) throw new Error("The workspot names no rig to play on");
    const body = bodies.find((b) => b.id === this.workspotBody.get(document.uri.toString())) ?? bodies[0];
    const cache = path.join(this.textures.root.fsPath, "mesh");
    const t0 = Date.now();
    const play = await loadWorkspot(bridge, cache, this.animCacheDir ?? path.join(cache, "anim"), info, body, (line) => this.log.appendLine(`cr2w editor: ${line}`), step);
    this.log.appendLine(`cr2w editor: ${document.name} on ${body.label}: ${play.animations.length} clips in ${Date.now() - t0} ms${play.missing.length ? `, ${play.missing.length} not in its sets` : ""}`);
    keep(play, info, body);
    const index = new Map(play.animations.map((a, i) => [a.name.toLowerCase(), i]));
    const rows = info.rows.map((row) => {
      const at = row.anim ? index.get(row.anim.toLowerCase()) : undefined;
      const detail = [row.detail, row.move ? `from ${row.move.toLowerCase()}` : "", row.idle ? `then ${row.idle}` : "", row.anim && at === undefined ? "not in its sets" : ""].filter(Boolean).join(", ");
      return { kind: row.kind, depth: row.depth, label: row.anim ?? "", ...(at !== undefined ? { index: at } : {}), ...(detail ? { detail } : {}) };
    });
    const through = playThrough(info)
      .map((name) => index.get(name.toLowerCase()))
      .filter((i): i is number => i !== undefined);
    step("Loading the body…");
    const { body: glb, deform, bodyNote } = await this.bodyFor(undefined, play.rig);
    return {
      skeleton: play.skeleton.toString("base64"),
      animations: play.animations,
      rig: play.rig,
      path: document.gamePath ?? document.uri.fsPath,
      cached: true,
      dirty: document.log.length > 0,
      rootMotion: false,
      light: this.context.workspaceState.get(LightKey),
      sideWidth: this.context.workspaceState.get(SideWidthKey),
      gameFov: gameFieldOfView(),
      ...(glb ? { body: bodyPayload(glb) } : {}),
      ...(deform ? { deform } : {}),
      ...(bodyNote ? { bodyNote } : {}),
      workspot: { rows, bodies: bodies.map(({ id, label }) => ({ id, label })), body: body.id, through, missing: play.missing },
      // PS1: Make for V, when the workspot has clips on the man's or woman's base rig.
      makeForV: bodies.some((b) => b.v),
    };
  }

  private animsBody(document: Cr2wDocument, rig: string): Promise<{ body?: BodyGlb; deform?: DeformGraphData; bodyNote?: string }> {
    return this.bodyFor(this.animationBodies.get(document.uri.toString()), rig);
  }

  /** The body for a rig: the entity asked for, else the base body of a man's or woman's base rig (with its deformation graph), else none. */
  private async bodyFor(wanted: AnimationBody | undefined, rig: string): Promise<{ body?: BodyGlb; deform?: DeformGraphData; bodyNote?: string }> {
    const cache = path.join(this.textures.root.fsPath, "mesh");
    const bridge = this.requireBridge();
    let note: string | undefined;
    if (wanted) {
      const e = wanted.entity;
      const source = path.isAbsolute(e) ? { file: e } : { gamePath: e.split("/").join(path.win32.sep) };
      try {
        const body = await entityBodyGlb(bridge, cache, source, wanted.appearance);
        if (!body.cached) this.log.appendLine(`cr2w editor: exported ${body.label} to ${body.glb} for the animation view`);
        return { body };
      } catch (err) {
        note = `Could not put ${path.basename(e)} on the rig: ${err instanceof Error ? err.message : String(err)}`;
        this.log.appendLine(`cr2w editor: ${note}`);
      }
    }
    const base = baseBodyFor(rig);
    if (!base) return note ? { bodyNote: note } : {};
    try {
      const body = await baseBodyGlb(bridge, cache, base);
      if (!body.cached) this.log.appendLine(`cr2w editor: exported ${body.label} to ${body.glb} for the animation view`);
      // Its deformation graph, which moves its muscle and twist helpers as the game does (docs/design/bodies.md, B2).
      // Without it the body still draws, as before.
      let deform: DeformGraphData | undefined;
      const deformations = base.rigs.find((r) => /_deformations\.rig$/i.test(r));
      if (deformations) {
        try {
          const t0 = Date.now();
          deform = await deformGraphFor(bridge, cache, deformations);
          if (Date.now() - t0 > 1000) this.log.appendLine(`cr2w editor: read the deformation graph of ${path.basename(deformations)} (${deform.nodes.length} nodes) in ${Date.now() - t0} ms`);
        } catch (err) {
          this.log.appendLine(`cr2w editor: no deformation graph for ${path.basename(deformations)}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      return { body, ...(deform ? { deform } : {}), ...(note ? { bodyNote: note } : {}) };
    } catch (err) {
      const why = `Could not put the ${base.label.toLowerCase()} on the rig: ${err instanceof Error ? err.message : String(err)}`;
      this.log.appendLine(`cr2w editor: ${why}`);
      return { bodyNote: note ? `${note}; ${why}` : why };
    }
  }

  /** The game path of the rig an .anims names, read from the document. */
  private async animsRig(document: Cr2wDocument): Promise<string> {
    const bridge = this.requireBridge();
    await document.ensureOpen(bridge);
    const node = await bridge.getNode(document.doc, "rig", 0, 1);
    const rig = (node.value as { DepotPath?: { $value?: unknown } } | undefined)?.DepotPath?.$value;
    return typeof rig === "string" ? rig : "";
  }

  /** The game path of a document that may be a lip sync set: the game file's, or a project copy's place under
   *  the project's archive folder. */
  private lipSyncSetOf(document: Cr2wDocument): string | undefined {
    return document.gamePath ?? archiveGamePathOf(document.uri.fsPath);
  }

  /**
   * Each animation's frames and length by name, as the file says: the export's key counts are thinned,
   * and its last key can come well before the end. With them, whether it has root motion.
   */
  private async animsTiming(document: Cr2wDocument): Promise<Map<string, { frames?: number; duration?: number; rootMotion?: boolean }>> {
    const bridge = this.requireBridge();
    await document.ensureOpen(bridge);
    const list = await bridge.getNode(document.doc, "animations", 0, 1);
    const count = list.total ?? 0;
    const paths = Array.from({ length: count }, (_, i) => [
      `animations.${i}.Data.animation.Data.name`,
      `animations.${i}.Data.animation.Data.animBuffer.Data.numFrames`,
      `animations.${i}.Data.animation.Data.duration`,
      `animations.${i}.Data.animation.Data.motionExtraction`,
    ]).flat();
    const nodes = await bridge.getNodes(document.doc, paths, 1);
    const out = new Map<string, { frames?: number; duration?: number; rootMotion?: boolean }>();
    for (let i = 0; i < count; i++) {
      const name = nodes[i * 4]?.value as { $value?: unknown } | undefined;
      const frames = nodes[i * 4 + 1]?.value;
      const duration = nodes[i * 4 + 2]?.value;
      if (typeof name?.$value !== "string") continue;
      out.set(name.$value, {
        frames: typeof frames === "number" ? frames : undefined,
        duration: typeof duration === "number" ? duration : undefined,
        rootMotion: nodes[i * 4 + 3]?.kind === "handle",
      });
    }
    return out;
  }

  /** A .mesh's appearances and the material each names per submesh (chunkMaterials), read from the document. */
  private async meshAppearances(document: Cr2wDocument): Promise<{ name: string; chunkMaterials: string[] }[]> {
    const bridge = this.requireBridge();
    await document.ensureOpen(bridge);
    const list = await bridge.getNode(document.doc, "appearances", 0, 1000);
    const count = list.total ?? list.children?.length ?? 0;
    if (count === 0) return [];
    const paths = Array.from({ length: count }, (_, i) => [`appearances.${i}.Data.name`, `appearances.${i}.Data.chunkMaterials`]).flat();
    const nodes = await bridge.getNodes(document.doc, paths, 1000);
    const text = (v: unknown) => (v && typeof v === "object" && "$value" in v ? String((v as { $value: unknown }).$value ?? "") : String(v ?? ""));
    const out: { name: string; chunkMaterials: string[] }[] = [];
    for (let i = 0; i < count; i++) {
      const name = nodes[i * 2];
      const chunks = nodes[i * 2 + 1];
      out.push({ name: text(name?.value), chunkMaterials: (chunks?.children ?? []).map((c) => text(c.value)) });
    }
    return out;
  }

  async saveCustomDocument(document: Cr2wDocument): Promise<void> {
    if (document.settling) return;
    await this.flush(document);
    // A made animation's timeline changes wait for Apply, and the file itself has none: Ctrl+S is Apply (the owner,
    // 2026-12-24, who saved, and found the camera's track not in the animation). With changes in the tree, the file is
    // saved as ever, and the timeline's go on waiting: Apply rebuilds the file, and would lose the tree's.
    if (this.animMaker && !document.gamePath && document.log.length === 0) {
      const did = await this.animMaker.applyWaiting(document.uri.fsPath);
      if (did === "applied") await document.revert(this.requireBridge(), "edit");
      if (did !== "none") return this.saved.fire(document);
    }
    const inTree = document.log.length > 0;
    await document.save(this.requireBridge());
    if (inTree && !document.gamePath) this.animMaker?.treeSaved(document.uri.fsPath);
    this.saved.fire(document);
  }

  async saveCustomDocumentAs(document: Cr2wDocument, destination: vscode.Uri): Promise<void> {
    await this.flush(document);
    await document.save(this.requireBridge(), destination.fsPath);
    this.saved.fire(document);
  }

  async revertCustomDocument(document: Cr2wDocument): Promise<void> {
    await document.revert(this.requireBridge());
  }

  async backupCustomDocument(document: Cr2wDocument, context: vscode.CustomDocumentBackupContext): Promise<vscode.CustomDocumentBackup> {
    const backup: Backup = { ops: document.log };
    fs.mkdirSync(path.dirname(context.destination.fsPath), { recursive: true });
    fs.writeFileSync(context.destination.fsPath, JSON.stringify(backup));
    return {
      id: context.destination.toString(),
      delete: () => {
        try {
          fs.unlinkSync(context.destination.fsPath);
        } catch {
          // Already gone.
        }
      },
    };
  }

  /**
   * The page. The same markup serves the editor, the Properties view ("sidebar": the grid only) and the tree on its
   * own ("tree": To Tab and the Tree view in the panel, the tree and grid without the file's own view).
   */
  html(webview: vscode.Webview, pageMode: PageMode): string {
    const sidebar = pageMode !== "editor";
    const media = this.media;
    const nonce = Array.from({ length: 24 }, () => "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"[Math.floor(Math.random() * 62)]).join("");
    const script = webview.asWebviewUri(vscode.Uri.joinPath(media, "editor.js"));
    const style = webview.asWebviewUri(vscode.Uri.joinPath(media, "editor.css"));
    // The 3D viewer (three.js) loads first, so the mesh mode is there when the document arrives; the sidebar skips it.
    const viewer = sidebar ? "" : `<script nonce="${nonce}" src="${webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, "media", "mesh", "viewer.js"))}"></script>\n`;
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data: blob:; style-src ${webview.cspSource}; script-src 'nonce-${nonce}'; font-src ${webview.cspSource}; connect-src data: blob:;">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${style}">
${buttonLinks(webview, nonce)}
<title>CR2W</title>
</head>
<body${sidebar ? ` data-mode="${pageMode}"` : ""}>
<header id="header">
  <span class="name" id="file">Loading</span>
  <span class="meta" id="type"></span>
  <span class="meta" id="size"></span>
  <span class="spacer"></span>
  <button id="addToProject" hidden title="Copy this game file into the open project, at its game path, to edit it there">Add to Project</button>
  <button id="view" hidden title="Switch between this file's own view and the tree">Tree</button>
  <button id="toTab" hidden title="Open the tree in its own tab, which can sit beside or below this one or go to its own window; it and this view follow each other's selection">To Tab</button>
  <button id="json" title="Open this file as WolvenKit JSON in a text editor">JSON</button>
</header>
<div id="body">
  <aside id="tree"><div class="label treelabel"><span>Tree</span><span class="spacer"></span><button id="navBack" class="nav" disabled title="Back (Alt+Left)">&#x2190;</button><button id="navForward" class="nav" disabled title="Forward (Alt+Right)">&#x2192;</button></div><ul id="treeRoot" class="tree"></ul></aside>
  <aside id="parts" hidden><div class="label">Parts</div><div id="partsBar"></div><div id="partsList"></div></aside>
  <div id="splitter" title="Drag to resize the tree"></div>
  <main id="props"><div class="label proplabel"><span id="propsLabel">Properties</span><button id="copyPath" class="nav" hidden title="Copy this path, to paste into another tree's search box"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="5.5" y="5.5" width="8" height="8"/><path d="M3 10.5V3.5a1 1 0 0 1 1-1h6.5"/></svg></button></div><div id="grid"></div><div id="view3d" hidden></div></main>
</div>
<footer id="footer">
  <input id="search" type="search" placeholder="search, or a path" title="Finds values and property names anywhere in the file, or goes to a path such as nodes.179.Data.buffer.Data or nodes[179].Data. Enter to search or go, Esc to clear.">
  <span id="status"></span>
</footer>
${viewer}<script nonce="${nonce}" src="${script}"></script>
</body>
</html>`;
  }
}

/**
 * The Properties view in the REDcode activity bar: the selected node of the active CR2W editor, in
 * the same grid, editable. It follows the active editor tab and keeps the last CR2W document while
 * another kind of editor has focus, letting go only when that document closes.
 */
export class Cr2wPropertiesView implements vscode.WebviewViewProvider {
  static readonly viewType = "redcode.properties";
  /** The Tree view (in the panel, beside Output and Terminal, by default): the same follower, on the tree page. */
  static readonly treeViewType = "redcode.tree";
  private view: vscode.WebviewView | undefined;
  private attached: { document: Cr2wDocument; page: vscode.Disposable; closed: vscode.Disposable; rested: vscode.Disposable } | undefined;

  constructor(
    private readonly editor: Cr2wEditorProvider,
    private readonly viewType: string = Cr2wPropertiesView.viewType,
    private readonly pageMode: "sidebar" | "tree" = "sidebar",
  ) {}

  register(): vscode.Disposable {
    return vscode.Disposable.from(
      vscode.window.registerWebviewViewProvider(this.viewType, this, { webviewOptions: { retainContextWhenHidden: true } }),
      vscode.window.tabGroups.onDidChangeTabs(() => this.follow()),
      vscode.window.tabGroups.onDidChangeTabGroups(() => this.follow()),
      // The tab events can fire before the document is registered; the editor says when it is really showing.
      this.editor.onDidShowEditor((document) => this.follow(document)),
      new vscode.Disposable(() => this.detach()),
    );
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.options = { enableScripts: true, localResourceRoots: this.editor.resourceRoots };
    view.webview.html = this.editor.html(view.webview, this.pageMode);
    view.onDidDispose(() => {
      this.detach();
      this.view = undefined;
    });
    this.follow();
  }

  private activeDocument(): Cr2wDocument | undefined {
    const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
    return input instanceof vscode.TabInputCustom && (input.viewType === Cr2wViewType || input.viewType === Cr2wOptionViewType) ? this.editor.documentFor(input.uri) : undefined;
  }

  private follow(shown?: Cr2wDocument): void {
    if (!this.view) {
      return;
    }
    const document = shown ?? this.activeDocument();
    if (!document || document === this.attached?.document) {
      if (!this.attached) void this.view.webview.postMessage({ type: "none" });
      return;
    }
    this.detach();
    const webview = this.view.webview;
    this.attached = {
      document,
      page: this.editor.attachPage(document, webview),
      closed: document.onDidDispose(() => {
        this.detach();
        void webview.postMessage({ type: "none" });
      }),
      rested: document.onDidRest(() => {
        this.detach();
        void webview.postMessage({ type: "none" });
      }),
    };
    // The page asks for the document when it is ready; after a switch it has to ask again.
    void webview.postMessage({ type: "attach" });
  }

  private detach(): void {
    this.attached?.page.dispose();
    this.attached?.closed.dispose();
    this.attached?.rested.dispose();
    this.attached = undefined;
  }
}
