// REDcode's API for other extensions, returned from activate() (REDcode request #4, for EDGEwave).
// Another extension finds it without importing REDcode's code:
//
//   const ext = vscode.extensions.getExtension<REDcodeApi>("edgemodders.redcode-cyberpunk");
//   const api = ext?.isActive ? ext.exports : await ext?.activate();
//   if (api?.apiVersion === 1) { ... }
//
// List "edgemodders.redcode-cyberpunk" in extensionDependencies to have it activated first. The
// interfaces below are the contract; copy them, as REDcode copies EDGEdeck's in src/edgedeck.ts. New
// members may be added within version 1; a change that breaks callers raises apiVersion.
// See docs/api.md.

import type { GameTabApi } from "./gameView";
import type { KeysApi } from "./keysView";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { audioFormat, gameSoundIndex, opusSound, opusToWav, wemOggFor, GameSoundIndex } from "./audio";
import type { BridgeClient } from "./bridgeClient";
import type { MeshImport, TextureSetup } from "./types";
import { sourceFile } from "./exportCache";
import { gamePathOfUri } from "./gameFs";
import { ProjectFolders, type ProjectInfo } from "./project";
import type { GenerateAnimationOptions } from "./animCommands";
import type { MakeLineOptions } from "./lipsync";
import type { SharedFile } from "./pack";
import type { WrittenLine } from "../../../packages/lipsync-core/src/index";
import type { PartAction, PartActionEvent } from "./partActions";
import type { ModelMotion, ModelMotions } from "./modelMotions";
import type { ModelButton, ModelEvent, ModelPicture, ModelRestoredEvent, ModelRow, ModelSection, RowState } from "./modelSection";
import type { RenderedMaterial } from "./edgemat";
import type { SectorTool, SectorViewApi } from "./sectorTools";

/**
 * A sound, as REDcode's player and sound list know it and as EDGEwave's edgewave.openSound takes it:
 * one of a game file by path, a sound effect by hash, or a file by URI.
 */
export interface SoundRef {
  /** A game file, such as a voice line: base\localization\en-us\vo\....wem. */
  path?: string;
  /** A sound effect in the game's sfx_container.opusinfo, by its hash. */
  soundHash?: number;
  /** The event the sound effect belongs to, when known. */
  eventHash?: number;
  /** A file on disk or a redcode-game: URI, as a URI string. */
  uri?: string;
}

/** A sound as audio a webview can decode: WAV for anything that was Opus, Ogg Vorbis for a .wem. */
export interface SoundAudio {
  data: Uint8Array;
  /** audio/wav, audio/ogg, audio/mpeg or audio/flac. */
  mime: string;
  /** Of the data: PCM, Vorbis, MP3, FLAC. */
  codec: string;
  channels?: number;
  sampleRate?: number;
  /** A file name for the data, such as 832549876.wav or a voice line's name with .ogg. */
  name: string;
}

/** A sound event of the game's sound effect index, with the hashes of its sounds (its variations). */
export interface SoundEventInfo {
  hash: number;
  /** From WolvenKit's event list (game 1.6, through REDbridge 0.7.2's sound.events); null when unknown. */
  name: string | null;
  tags: string[];
  sounds: number[];
}

/** The open WolvenKit project. */
export interface ProjectRef {
  name: string;
  modName: string;
  /** The .cpmodproj file. */
  file: string;
  dir: string;
  archive: string;
  raw: string;
  resources: string;
  packed: string;
}

export interface REDcodeApi {
  readonly apiVersion: 1;
  /** REDcode's version, such as 0.9.0. */
  readonly version: string;
  /** The running REDbridge client, or undefined when it is not running. Its methods mirror REDbridge's JSON-RPC methods; request(method, params) calls any of them by name, but keys.* (issue #69). */
  bridge(): BridgeClient | undefined;
  /** The game folder REDcode reads (redcode.gamePath), or undefined when it is not the game. */
  gamePath(): string | undefined;
  /** The open project, or undefined. */
  project(): ProjectRef | undefined;
  readonly onDidChangeProject: vscode.Event<ProjectRef | undefined>;
  /** The game's sound effect events with their sounds. Loaded once per bridge process. */
  soundIndex(): Promise<{ count: number; events: SoundEventInfo[] }>;
  /** A sound's audio. Throws when the sound is not found or the bridge is not running. */
  sound(ref: SoundRef): Promise<SoundAudio>;
  /**
   * Imports a file under the project's source/raw back into source/archive, as Import from Raw does.
   * A GLB with no .mesh at its path needs options.template, a game path or .mesh to start from; a mesh
   * import also returns what the mesh ended up with. A <hash>.wav replaces that game sound effect.
   * options.texture sets up the .xbm an image import writes: a preset ("color", "normal", "grayscale"), a
   * texture group name (TEXG_Generic_UI), or a TextureSetup, every field optional and the rest from the
   * group's defaults. It wins over the existing texture's setup. The answer's texture is the setup read back
   * from the written .xbm, null when no .xbm was written. Since 0.10.8 (REDcode issue #25): an answer
   * without texture comes from an older REDcode.
   */
  importFile(file: string, options?: { template?: string; texture?: string | TextureSetup }): Promise<ImportResult>;
  /**
   * Packs the open project, as REDcode: Pack does; with options, any project, with other projects' files added, into a
   * folder of the caller's (REDcode issue #67). No project's source is written to, and with `into` no packed folder
   * either. A pack asked for while another runs waits for it. Options, `shared` and `warnings` since 0.10.21: check
   * packsAnyProject first, since an older REDcode ignores the options and packs the open project.
   */
  pack(options?: PackApiOptions): Promise<PackApiResult>;
  /**
   * Packs and gets the project into the game as fast as it allows (REDcode: Pack and Play): swapped into
   * the running game by REDnode's archives_reload, through REDswap, when REDnode runs with its MCP server on
   * ("rednode"); otherwise installed, through EDGEdeck when it is there, for the next game start ("installed").
   * undefined when the pack failed, REDnode refused or swapped nothing, the install was cancelled, or when it
   * would break the mod (a missing REDmod custom sound) and the user cancelled. "hot" (Red Hot Tools' hot
   * folder) is not returned since 0.10.8, and stays in the type so callers that check for it still compile.
   */
  packAndPlay(): Promise<"rednode" | "hot" | "installed" | undefined>;
  /** Pack and Play's old name, the same function (REDcode issue #14). */
  packAndTry(): Promise<"rednode" | "hot" | "installed" | undefined>;
  /** Opens a project .glb, .gltf or .mesh in Blender; each save there is imported back (REDcode: Edit in Blender). */
  editInBlender(file: string): Promise<void>;
  /**
   * The AI service keys every EDGE tool shares (REDcode issue #33): get asks the modder before a tool first
   * reads a key, ask asks for one and saves it for every tool, status tells no key from the modder's no
   * without asking, onDidChange follows the store. Needs REDbridge
   * 0.18.0. Since 0.10.16; an older REDcode has no keys.
   */
  readonly keys: KeysApi;
  /**
   * The game in an editor tab (REDcode: Run Game in Tab, REDcode issue #58): available says whether it can work here
   * now, open opens the tab, or brings the open one forward. Since 0.10.20; absent in an older REDcode.
   */
  readonly gameTab?: GameTabApi;
  /**
   * Opens a file in REDcode's CR2W editor: a game path (base\journal\cooked_journal.journal, read-only), a file
   * on disk, or a file: or redcode-game: URI string. With node, the tree opens expanded to that path, as
   * paths are in the JSON (graph.Data.nodes.12), and the grid shows it.
   */
  openFile(target: string, node?: string): Promise<void>;
  /**
   * Opens an .anims file on its animations, playing them on the rig the file names. path is what openFile
   * takes. With animationName, it opens at that animation. Since 0.10.7 (REDcode issue #21): check that the
   * member is there before calling it. A man's or woman's base rig plays on the base body. Since 0.10.12, with
   * options.entity (a game path or a .ent on disk), it plays on that character's or vehicle's meshes in
   * options.appearance (the first when not given) instead.
   */
  openAnimation(path: string, animationName?: string, options?: AnimationOptions): Promise<void>;
  /**
   * Selects a file or folder of the open project in the Project view, unfolding its folders, and shows and
   * focuses the view. file is a path on disk, such as one under the project's source\archive. Resolves false
   * when it is not in the open project or does not exist. Since 0.10.10 (REDcode issue #27): check that the
   * member is there before calling it.
   */
  revealInProject(file: string): Promise<boolean>;
  /**
   * Opens a .glb or .gltf on disk in REDcode's 3D view, in a tab titled options.title (the file's name
   * without one): for files that share one name, such as EDGEfab's props, each a view.glb. The same file
   * again shows its open tab, with the new title. The view redraws when the file changes. A .mesh opens in
   * the CR2W editor's 3D view instead, whose tab VS Code names after the file. Since 0.10.15 (REDcode issue
   * #29): check that the member is there before calling it.
   *
   * With options.partActions (REDcode issue #57, after 0.10.20), a right-click on a part of the model opens a menu
   * of those actions at the cursor, the part's material name on top; the one picked fires onPartAction for the
   * extension that called openModel. Each file keeps its own list: openModel on the same file again with
   * partActions replaces it ([] takes it away), without leaves it as it is. Closing the tab, or closeModel, drops it.
   * An older REDcode ignores partActions: check that onPartAction is there first.
   *
   * With options.reveal false (REDcode issue #66, after 0.10.20) a tab that is open already stays where it is, in the
   * background too, and nothing takes the focus: for giving a tab its actions again after onModelRestored.
   */
  openModel(file: string, options?: ModelOptions): Promise<void>;
  /**
   * Closes the tabs openModel opened for a file, or for every file under a folder (before the folder moves):
   * they have no file URI to find them by. Answers how many closed. Since 0.10.15. After 0.10.20 it also drops the
   * part actions given for those files, a .mesh's too, and the sections, materials and motions tools set on them (#62, #68).
   */
  closeModel(fileOrFolder: string): number;
  /**
   * A tab openModel opened for the calling extension (a .glb or .gltf) came back after a window reload (REDcode issue
   * #66), with its title, camera, level of detail and hidden parts. VS Code brings a tab in the background back only
   * when it is first shown, so this can come long after the start. REDcode starts the extension first when it is not
   * running. Part actions, the section, set materials and motions are not kept: give them again with openModel and
   * reveal: false, setModelSection, setModelMaterials and setModelMotions. After 0.10.20; absent in an older REDcode.
   */
  readonly onModelRestored: vscode.Event<ModelRestoredEvent>;
  /**
   * The models the calling extension has open in openModel's tabs (a .glb or .gltf), such as one that came back before
   * the extension listened (REDcode issue #66). A tab not shown since a window reload is not in it yet. After 0.10.20.
   */
  openModels(): string[];
  /**
   * An action picked on a part of a model the calling extension opened with openModel's partActions (REDcode issue
   * #57): which file, which action, the part's material, submesh and level of detail, and where the click met it,
   * in the model's own space (for a GLB its scene's, after each node's transform, not a node's local space). Only
   * the extension that opened that file with those actions hears it. After 0.10.20; absent in an older REDcode.
   */
  readonly onPartAction: vscode.Event<PartActionEvent>;
  /**
   * Sets materials on a model the calling extension opened with openModel (a .glb or .gltf), in place: only the named
   * materials change, and the camera, light, hidden parts, level of detail and selection stay (REDcode issue #62). Names
   * are the GLB's material names, as the part menu shows them. null puts the GLB's own material back. A material is
   * what EDGEmat's renderMaterials answers for one name, or the same with its images as base64 PNG strings or data:
   * URIs. Rejects when the file is not open in openModel's tab, or another extension opened it. After 0.10.20; absent
   * in an older REDcode: check that it is a function first.
   */
  setModelMaterials(file: string, materials: Record<string, ModelMaterial | null>): Promise<void>;
  /**
   * Plays simple motions on a model the calling extension opened with openModel (a .glb or .gltf): its parts, by the
   * GLB's material names, or the whole of it spin, swing, bob or slide in a loop, with a Play and Pause button in the
   * view (REDcode issue #68, for EDGEfab's Add Motion). Replaces the motions given before, in place: the camera stays,
   * and a motion of the same kind in the same place goes on from where it was. null stops everything and puts each
   * piece back at rest. Rejects a motion that is not one, with what is wrong. After 0.10.20; absent in an older
   * REDcode: check that it is a function first.
   */
  setModelMotions(file: string, motions: ModelMotions | null): Promise<void>;
  /**
   * Shows the calling extension's own section in the side list of a model it opened with openModel (a .glb or .gltf):
   * a title, a line of text, a bar for the whole work, buttons and rows (REDcode issue #62). null takes it away.
   * Replaces the section given before. Rejects a section that is not one, with what is wrong. After 0.10.20.
   */
  setModelSection(file: string, section: ModelSection | null): Promise<void>;
  /** Changes one row of the section by its id, or adds it at the end, without sending the whole section (#62). After 0.10.20. */
  updateModelRow(file: string, row: ModelRow): Promise<void>;
  /**
   * A button pressed in the section (no row) or on a row of a model the calling extension opened (#62). Only the
   * extension that opened the file hears it, as for onPartAction. After 0.10.20; absent in an older REDcode.
   */
  readonly onModelEvent: vscode.Event<ModelEvent>;
  /**
   * Opens a .streamingsector in REDcode's 3D sector view, read-only, with the tree one click away. path is
   * what openFile takes. With options.select, a node data entry (the <entry> in "<sector>#<entry>"), or a list of
   * them (since 0.10.16, docs/design/sector-selection.md), is picked
   * and framed. Since 0.10.15 (docs/design/sector-view.md): check that the member is there before calling it.
   */
  openSector(path: string, options?: { select?: number | number[] }): Promise<void>;
  /**
   * Other tools in the sector view (REDcode issue #35, docs/design/sector-plugins.md, P1). register gives the calling
   * extension a handle for each open sector view, to draw overlays in it (points, boxes, volumes and frustums, as
   * data, in the game's metres), to hear what the modder picks, and to read and move the camera. The overlays are
   * listed in the view's Tools tab with a checkbox each; nothing of them is written to the sector. See docs/api.md.
   * After 0.10.20; absent in an older REDcode: check that it is there first.
   */
  readonly sectorView: SectorViewApi;
  /**
   * Opens a .mesh in REDcode's 3D view, on options.appearance (matched without case; the first when not given or
   * not in the mesh). path is what openFile takes: a game path, a file on disk, or a file: or redcode-game: URI
   * string. When the mesh's tab is open, it comes to the front and switches to that appearance. Since 0.10.18
   * (REDcode issue #38, for EDGEmat's View in 3D): check that the member is there before calling it.
   */
  openMesh(path: string, options?: { appearance?: string }): Promise<void>;
  /**
   * Makes an animation from words with Uthana onto the base man's or woman's rig, as a new clip in the open project
   * (its own set, with the record EDGEdirector reads, as EDGEfab #7 agreed) or in place of a game clip, and opens it in
   * REDcode's animation view unless options.open is false. It spends the modder's Uthana credit with their key:
   * caller names your tool, and the modder is asked once whether it may use the key, as keys.get asks.
   * Since 0.10.16 (docs/design/animation-tools.md, AT2): check that the member is there before calling it.
   */
  generateAnimation(options: GenerateAnimationOptions, caller: string): Promise<MadeAnimation>;
  /**
   * Opens REDcode's Lip Sync editor: a character's lip synced lines by scene, each played on its head with its
   * curves. character is a voice tag's name or id (judy, panam, angelica_whelan); without one the modder picks.
   * clip is one of their lines by its clip's name (f_2CE9C077837E0000), opened when the game has it.
   * Since 0.10.17 (docs/design/lipsync.md, L1): check that the member is there before calling it.
   */
  openLipSync(character?: string, clip?: string): Promise<void>;
  /**
   * Writes a spoken line into a project as the game's own lip sync, so a person in the game speaks it with moving
   * lips (docs/design/made-lines.md). Give a take (an EDGEwave `.timings.json` with its `.wav`) or text, which
   * EDGEwave speaks in the speaker's voice (its key, its consent, its credits). The clip `f_<hex>` goes into
   * `<mod>\lipsync\<language>\<speaker>.anims` in REDcode's open project (or options.project), with a record beside
   * the set's .glb. With your own stringId your tool registers the line (subtitle, voice-over map); without one
   * REDcode makes the id and registers the line in the project's own files. The answer has what REDnode's play
   * call and EDGEdirector need. Since 0.10.19 (W1): check that the member is there before calling it.
   */
  makeLine(options: MakeLineOptions): Promise<WrittenLine>;
  /**
   * The animation editor edits a made clip in any project folder (a .cpmodproj with source/raw and source/archive under
   * it), not only in the open project, so a tool can keep clips on a Desk of its own: openAnimation opens one with its
   * timeline. Since 0.10.20; not there in an older REDcode, where such a clip only plays.
   */
  readonly editsAnyClip: true;
  /**
   * An open .mesh with no unsaved edits is read again when another program changes the file: its 3D view shows the new
   * appearances with the camera and light where they were (REDcode issue #59), so a tool need not close the tab and open
   * it again. Since 0.10.21; not there in an older REDcode, which shows the mesh as it was when its tab opened.
   */
  readonly readsMeshAgain: true;
  /** pack takes options: any project, others added, a folder for the result (REDcode issue #67). Since 0.10.21. */
  readonly packsAnyProject: true;
}

/** What REDcodeApi.pack packs, and where to. */
export interface PackApiOptions {
  /** A project's folder or its .cpmodproj. The open project when not given. */
  project?: string;
  /** Other projects (folders or .cpmodproj files) whose files go into the same mod: a later one wins over an earlier one, and `project` over all. */
  add?: string[];
  /** An empty folder, or one that is not there yet, for the result. The project's own packed folder when not given. */
  into?: string;
  /** Lay the mod out as a REDmod. The setting redcode.pack.redmod when not given. */
  redmod?: boolean;
}

export interface PackApiResult {
  packedDir: string;
  archive?: string;
  archiveFiles: number;
  /** Files more than one of the projects has: the game path or the path under resources, and those projects' mod names, the one whose file is used last. */
  shared?: SharedFile[];
  /** What Pack warns of, in words. */
  warnings?: string[];
}

export type { MakeLineOptions, WrittenLine };
export type { PartAction, PartActionEvent };
export type { ModelMotion, ModelMotions };
export type { ModelButton, ModelEvent, ModelPicture, ModelRestoredEvent, ModelRow, ModelSection, RowState };

/** An image setModelMaterials takes: PNG bytes, or a base64 PNG string or data: URI. */
type ModelImage = Uint8Array | string;

/**
 * A material for setModelMaterials (REDcode issue #62): what EDGEmat's renderMaterials answers for one name, so a tool
 * can pass that on as it is, with each image also allowed as a base64 PNG string or a data: URI. Every field is
 * optional; one with only baseColor is a plain coloured material.
 */
export interface ModelMaterial extends Omit<Partial<RenderedMaterial>, "baseColor" | "normal" | "roughness" | "metalness" | "emissive" | "clearcoatMap" | "alphaMap"> {
  baseColor?: ModelImage;
  normal?: ModelImage;
  roughness?: ModelImage;
  metalness?: ModelImage;
  emissive?: ModelImage;
  clearcoatMap?: ModelImage;
  alphaMap?: ModelImage;
}

/** What openModel takes besides the file. */
export interface ModelOptions {
  /** The tab's title; the file's name without one. */
  title?: string;
  /**
   * Actions on a part of the model, offered when the modder right-clicks one (REDcode issue #57, after 0.10.20): at most
   * 12, each with an id (namespaced by your tool, such as "edgefab.gameMaterial") and a label for the menu
   * ("Use a Game Material..."). The picked one fires onPartAction.
   */
  partActions?: PartAction[];
  /**
   * false leaves a tab that is open already where it is, and takes no focus (REDcode issue #66, after 0.10.20). Its
   * title stays when none is given. A model not open yet still gets its tab. true when not given.
   */
  reveal?: boolean;
}

/** What generateAnimation answers. */
export interface MadeAnimation {
  /** The set's file on disk, and its path under the project's archive folder. */
  file: string;
  set: string;
  clip: string;
  replaced: boolean;
  /** US dollars. */
  cost?: number;
  /** The made clip's id, as EDGEdirector names it (a new clip only). */
  id?: string;
  notes: string[];
}

export type { GenerateAnimationOptions };

/** What importFile answers. */
export interface ImportResult {
  ok: boolean;
  written: string[];
  mesh?: MeshImport | null;
  /** Since 0.10.8: the written .xbm's setup, or null when the import wrote no .xbm. */
  texture?: TextureSetup | null;
}

export type { TextureSetup };

export interface ApiHost {
  version: string;
  keys: KeysApi;
  getBridge(): BridgeClient | undefined;
  gamePath(): string | undefined;
  gameTab: GameTabApi;
  project(): ProjectInfo | undefined;
  onDidChangeProject: vscode.Event<ProjectInfo | undefined>;
  audioCache: string;
  importFile(file: string, options?: { template?: string; texture?: string | TextureSetup }): Promise<ImportResult>;
  pack(options?: PackApiOptions): Promise<PackApiResult>;
  packAndPlay(): Promise<"rednode" | "hot" | "installed" | undefined>;
  editInBlender(file: string): Promise<void>;
  openFile(target: string, node?: string): Promise<void>;
  openAnimation(path: string, animationName?: string, options?: AnimationOptions): Promise<void>;
  revealInProject(file: string): Promise<boolean>;
  openModel(file: string, options?: ModelOptions): Promise<void>;
  closeModel(fileOrFolder: string): number;
  /** Adds an onModelRestored listener for the extension that calls; answers the function that removes it. */
  onModelRestored(listener: (e: ModelRestoredEvent) => void): () => void;
  openModels(): string[];
  /** Adds an onPartAction listener for the extension that calls; answers the function that removes it. */
  onPartAction(listener: (e: PartActionEvent) => void): () => void;
  setModelMaterials(file: string, materials: Record<string, ModelMaterial | null>): Promise<void>;
  setModelMotions(file: string, motions: ModelMotions | null): Promise<void>;
  setModelSection(file: string, section: ModelSection | null): Promise<void>;
  updateModelRow(file: string, row: ModelRow): Promise<void>;
  /** Adds an onModelEvent listener for the extension that calls; answers the function that removes it. */
  onModelEvent(listener: (e: ModelEvent) => void): () => void;
  openSector(path: string, options?: { select?: number | number[] }): Promise<void>;
  registerSectorTool(tool: { name: string }): SectorTool;
  openMesh(path: string, options?: { appearance?: string }): Promise<void>;
  generateAnimation(options: GenerateAnimationOptions, caller: string): Promise<MadeAnimation>;
  openLipSync(character?: string, clip?: string): Promise<void>;
  makeLine(options: MakeLineOptions): Promise<WrittenLine>;
}

/** What REDcodeApi.openAnimation plays an animation on (since 0.10.12). */
export interface AnimationOptions {
  /** A character or vehicle entity: a game path or a .ent on disk. */
  entity?: string;
  /** The entity's appearance; the first when not given. */
  appearance?: string;
  /** Since 0.10.15: plays the animation's synced set, every member placed and on one clock, when it is a synced clip. */
  set?: boolean;
  /** Since 0.10.15: with set, an entity for members by role (as the clip names it, such as "av" or "soldier_01"), instead of their base body or bones. */
  entities?: Record<string, { entity: string; appearance?: string }>;
}

export function projectRef(p: ProjectInfo | undefined): ProjectRef | undefined {
  if (!p) return undefined;
  return {
    name: p.name,
    modName: p.modName,
    file: p.file,
    dir: p.dir,
    archive: path.join(p.dir, ProjectFolders.archive),
    raw: path.join(p.dir, ProjectFolders.raw),
    resources: path.join(p.dir, ProjectFolders.resources),
    packed: path.join(p.dir, ProjectFolders.packed),
  };
}

export function createApi(host: ApiHost): REDcodeApi {
  const bridge = (): BridgeClient => {
    const b = host.getBridge();
    if (!b?.running) throw new Error("REDbridge is not running. Run REDcode: Restart REDbridge.");
    return b;
  };
  let events: { bridge: BridgeClient; list: Promise<{ count: number; events: SoundEventInfo[] }> } | undefined;

  /** Audio a webview decodes: Opus becomes WAV. */
  const playable = async (bytes: Buffer, name: string): Promise<SoundAudio> => {
    let data = bytes;
    let file = name;
    if (audioFormat(bytes).codec === "Opus") {
      data = await opusToWav(bytes);
      file = name.replace(/\.[^.]+$/, "") + ".wav";
    }
    const f = audioFormat(data);
    return { data, mime: f.mime, codec: f.codec, channels: f.channels, sampleRate: f.sampleRate, name: file };
  };

  /** A .wem as Ogg through the export cache, anything else as it is. */
  const fileAudio = async (source: { file?: string; gamePath?: string }): Promise<SoundAudio> => {
    const name = path.basename((source.file ?? source.gamePath ?? "").replace(/\\/g, "/"));
    if (name.toLowerCase().endsWith(".wem")) {
      const r = await wemOggFor(bridge(), host.audioCache, source);
      return playable(fs.readFileSync(r.file), name.replace(/\.wem$/i, ".ogg"));
    }
    const file = source.file ?? (await sourceFile(bridge(), host.audioCache, source)).file;
    return playable(fs.readFileSync(file), name);
  };

  return {
    apiVersion: 1,
    version: host.version,
    bridge: () => host.getBridge(),
    keys: host.keys,
    gameTab: host.gameTab,
    gamePath: host.gamePath,
    project: () => projectRef(host.project()),
    onDidChangeProject: (listener, thisArgs, disposables) => host.onDidChangeProject((p) => listener.call(thisArgs, projectRef(p)), undefined, disposables),

    soundIndex() {
      const b = bridge();
      if (events?.bridge !== b) {
        const list = (async () => {
          const index = await gameSoundIndex(b, host.audioCache);
          const names = await b.soundEvents().then(
            (r) => new Map(r.events.map((e) => [e.hash, e])),
            () => undefined,
          );
          const out = index.groups
            .filter((g) => g.sounds.length > 0)
            .map((g): SoundEventInfo => ({ hash: g.hash, name: names?.get(g.hash)?.name ?? null, tags: names?.get(g.hash)?.tags ?? [], sounds: g.sounds.map((i) => index.hashes[i]) }));
          return { count: index.count, events: out };
        })();
        list.catch(() => (events = undefined));
        events = { bridge: b, list };
      }
      return events.list;
    },

    async sound(ref) {
      if (ref.soundHash !== undefined) {
        const b = bridge();
        const index = await gameSoundIndex(b, host.audioCache);
        const i = index.hashes.indexOf(ref.soundHash >>> 0);
        if (i < 0) throw new Error(`No sound ${ref.soundHash} in the game's sound effect index`);
        return playable(await opusSound(b, host.audioCache, { gamePath: GameSoundIndex }, index, i), `${ref.soundHash}.opus`);
      }
      if (ref.path) return fileAudio({ gamePath: ref.path.replace(/\//g, "\\") });
      if (ref.uri) {
        const uri = vscode.Uri.parse(ref.uri);
        const gamePath = gamePathOfUri(uri);
        if (gamePath) return fileAudio({ gamePath });
        if (uri.scheme !== "file") throw new Error(`REDcode reads sounds from files and the game, not ${uri.scheme}: URIs`);
        return fileAudio({ file: uri.fsPath });
      }
      throw new Error("A sound reference needs path, soundHash or uri");
    },

    importFile: host.importFile,
    pack: host.pack,
    packAndPlay: host.packAndPlay,
    packAndTry: host.packAndPlay,
    editInBlender: host.editInBlender,
    openFile: host.openFile,
    openAnimation: host.openAnimation,
    revealInProject: host.revealInProject,
    openModel: host.openModel,
    closeModel: host.closeModel,
    onModelRestored: (listener, thisArgs, disposables) => {
      const remove = host.onModelRestored((e) => listener.call(thisArgs, e));
      const d = new vscode.Disposable(remove);
      disposables?.push(d);
      return d;
    },
    openModels: host.openModels,
    onPartAction: (listener, thisArgs, disposables) => {
      const remove = host.onPartAction((e) => listener.call(thisArgs, e));
      const d = new vscode.Disposable(remove);
      disposables?.push(d);
      return d;
    },
    setModelMaterials: host.setModelMaterials,
    setModelMotions: host.setModelMotions,
    setModelSection: host.setModelSection,
    updateModelRow: host.updateModelRow,
    onModelEvent: (listener, thisArgs, disposables) => {
      const remove = host.onModelEvent((e) => listener.call(thisArgs, e));
      const d = new vscode.Disposable(remove);
      disposables?.push(d);
      return d;
    },
    openSector: host.openSector,
    sectorView: { register: host.registerSectorTool },
    openMesh: host.openMesh,
    generateAnimation: host.generateAnimation,
    openLipSync: host.openLipSync,
    makeLine: host.makeLine,
    editsAnyClip: true,
    packsAnyProject: true,
    readsMeshAgain: true,
  };
}
