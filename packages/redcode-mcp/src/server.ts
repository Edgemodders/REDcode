// REDbridge as an MCP server. Spawns the bridge and exposes its JSON-RPC methods as tools over stdio,
// so an assistant can browse the archives, convert files, and edit CR2W files through document sessions.
//
//   redcode-mcp [--bridge <REDbridge.exe or its folder>] [--game <Cyberpunk 2077 folder>] [--dotnet-root <dir>]
//
// Each option also reads an environment variable (REDBRIDGE_EXE, REDCODE_GAME_PATH, DOTNET_ROOT) and,
// failing both, the VS Code settings redcode.bridgePath and redcode.gamePath, so on a machine where
// REDcode is set up the server needs no configuration. stdout is the MCP channel; logs go to stderr.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { McpServer, type ToolCallback } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { CallToolResult, ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";
import { z, type ZodRawShape } from "zod";
import { audioFormat, GameSoundIndex, opusSound, parseOpusInfo, wwiseHash, type OpusIndex } from "../../../extensions/redcode/src/audio";
import { BridgeClient, KeyAccess } from "../../../extensions/redcode/src/bridgeClient";
import { answerFree } from "../../../extensions/redcode/src/bridgeRest";
import { askClear, askOverlay, readOverlayAsk } from "../../../extensions/redcode/src/sectorAsk";
import * as anim from "../../anim-core/src/index";
import * as lipsync from "../../lipsync-core/src/index";
import * as world from "../../world-view/src/host";
import { gameVersionOf, isInside, libraryFolders, madeClipOf, planAsset, readLibraryRoot, suggestedLibraryRoot, writeAnimAsset, writeAsset, writeLibraryRoot, type AssetSource } from "../../../extensions/redcode/src/library";
import { gameStatus, startGame, stopGame } from "../../../extensions/redcode/src/gameRun";
import { findProject, gamePathOf } from "../../../extensions/redcode/src/project";
import type { PatchOp } from "../../../extensions/redcode/src/types";
import { projectStateFile } from "../../../extensions/redcode/src/rednodeService";
import { changeToOp, describeChange, sectorNodes, type NodeChange, type SectorNode } from "../../../extensions/redcode/src/sectorNodes";
import { listScripts, myScriptsDir, projectScriptsDir, runScript, ScriptApi, writeScript, type ScriptInfo, type ScriptPlace } from "../../../extensions/redcode/src/sectorScripts";
import { droppedByOlder, olderThan, SectorBuildVersion } from "./sectorBuild";

// The package version, set by esbuild from package.json.
declare const __VERSION__: string;
const Version = __VERSION__;

// ---- configuration ---------------------------------------------------------------------------

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] || undefined : undefined;
}

/** An environment variable; empty counts as unset, since a plugin passes an unset option as an empty variable. */
function env(name: string): string | undefined {
  return process.env[name]?.trim() || undefined;
}

/** A value from VS Code's user settings, read tolerantly (the file may hold comments and trailing commas). */
function vscodeSetting(key: string): string | undefined {
  const base = process.platform === "win32" ? process.env.APPDATA : process.platform === "darwin" ? path.join(process.env.HOME ?? "", "Library/Application Support") : path.join(process.env.HOME ?? "", ".config");
  if (!base) return undefined;
  const file = path.join(base, "Code", "User", "settings.json");
  try {
    const text = fs.readFileSync(file, "utf8");
    const match = text.match(new RegExp(`"${key.replace(/\./g, "\\.")}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`));
    return match ? JSON.parse(`"${match[1]}"`) || undefined : undefined;
  } catch {
    return undefined;
  }
}

function resolveBridgeExe(): string {
  let exe = arg("--bridge") ?? env("REDBRIDGE_EXE") ?? vscodeSetting("redcode.bridgePath") ?? "REDbridge.exe";
  if (exe && fs.existsSync(exe) && fs.statSync(exe).isDirectory()) {
    exe = path.join(exe, "REDbridge.exe");
  }
  return exe;
}

const config = {
  exe: resolveBridgeExe(),
  gamePath: arg("--game") ?? env("REDCODE_GAME_PATH") ?? vscodeSetting("redcode.gamePath"),
  dotnetRoot: arg("--dotnet-root") ?? env("DOTNET_ROOT") ?? vscodeSetting("redcode.dotnetRoot") ?? undefined,
};

const log = (line: string) => process.stderr.write(`[redcode-mcp] ${line}\n`);

// ---- the bridge, started on first use ----------------------------------------------------------

let bridge: BridgeClient | undefined;
let starting: Promise<BridgeClient> | undefined;
let freeing: { dispose(): void } | undefined;

async function getBridge(): Promise<BridgeClient> {
  if (bridge?.running) return bridge;
  if (starting) return starting;
  // Stop REDbridge in a REDcode window ends this one too while no tool uses it.
  freeing ??= answerFree(() => bridge, () => "assistant");
  starting = (async () => {
    // --keys: the anim_* tools read the Uthana key from the shared store when the environment has none (REDcode's
    // docs/design/keys.md: MCP servers read the store through REDbridge). request() still refuses keys.*.
    const b = new BridgeClient({ exe: config.exe, gamePath: config.gamePath, dotnetRoot: config.dotnetRoot, keys: true, idleMs: 15 * 60_000 });
    b.on("log", (line) => log(`bridge | ${line}`));
    b.on("exit", (code) => {
      log(`bridge exited with ${code}; it restarts on the next call, and open document sessions are gone`);
      bridge = undefined;
    });
    b.on("error", (e) => log(`bridge error: ${e.message}`));
    log(`starting ${config.exe}${config.gamePath ? ` with game ${config.gamePath}` : ""}`);
    b.start();
    const info = await b.info();
    if (!info.gameLoaded) {
      log("no game loaded: set --game, REDCODE_GAME_PATH or the VS Code setting redcode.gamePath");
    }
    bridge = b;
    return b;
  })().finally(() => {
    starting = undefined;
  });
  return starting;
}

// ---- tools -------------------------------------------------------------------------------------

const server = new McpServer({ name: "redcode", version: Version });

/**
 * Tools that change the player's game, not only files: Claude Code asks the player before every call, in every
 * permission mode, as REDnode's and edgedeck-mcp's do (REDcode #44). A description alone is advice.
 */
const AskFirst = new Set(["game_start", "game_stop"]);

/**
 * MCP tool annotations (REDcode #49), which clients other than Claude Code (Codex) go by to decide whether to ask
 * first: a read runs without asking, and so does a write that is neither destructive nor open world. Every tool not
 * listed here writes only where the modder points it (a project, a folder, a file they name), so it is
 * { readOnlyHint: false, destructiveHint: false, openWorldHint: false }. cr2w_close is one: it drops a session's unsaved
 * patches. cr2w_create_instance is a read: it only answers a default value.
 */
const ReadOnly = new Set([
  "bridge_info", "game_status", "archive_search", "archive_list", "archive_tree", "archive_open_mod",
  "cr2w_open", "cr2w_get_node", "cr2w_get_nodes", "cr2w_search", "cr2w_documents", "cr2w_describe_type", "cr2w_create_instance", "cr2w_read",
  "hash_fnv1a64", "hash_resolve", "tweakdb_types", "tweakdb_records", "tweakdb_record", "tweakdb_flat", "tweakdb_search", "tweakdb_names",
  "mesh_items", "loc_languages", "loc_search", "loc_get", "sound_events", "lipsync_lines", "lipsync_line",
  "anim_made_clips", "anim_edit_info", "sector_nodes", "sector_node", "sector_find", "sector_entries", "world_index_status", "world_things", "world_copies", "sector_overlaps", "script_list", "script_read", "request_get",
]);
/** They change the running game, not files: always asked (with #44's _meta for Claude Code). */
const Destructive = new Set(["game_start", "game_stop"]);
/**
 * They reach past REDcode and the project: anim_generate calls an outside AI service with the modder's key (it costs
 * credits); script_run runs the modder's own script, which is code and can reach anything.
 */
const OpenWorld = new Set(["anim_generate", "script_run"]);
/** They talk to a REDcode window, whose own REDbridge does the work: this server's stays asleep. */
const NoBridge = new Set(["sector_overlay_set", "sector_overlay_clear"]);

/** A tool's annotations, by its name (REDcode #49). */
export function annotationsOf(name: string): ToolAnnotations {
  if (ReadOnly.has(name)) return { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
  return { readOnlyHint: false, destructiveHint: Destructive.has(name), openWorldHint: OpenWorld.has(name) };
}

/** Registers a tool whose handler returns JSON; errors come back as isError results with the bridge's message. */
function tool<T extends ZodRawShape>(name: string, description: string, shape: T, run: (args: z.infer<z.ZodObject<T>>, b: BridgeClient) => Promise<unknown>): void {
  const callback = async (args: z.infer<z.ZodObject<T>>): Promise<CallToolResult> => {
    try {
      const result = await run(args, NoBridge.has(name) ? (undefined as unknown as BridgeClient) : await getBridge());
      return { content: [{ type: "text", text: typeof result === "string" ? result : JSON.stringify(result, null, 2) }] };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      log(`${name}: ${message}`);
      return { isError: true, content: [{ type: "text", text: message }] };
    }
  };
  // The SDK types the callback through a conditional on the shape, which stays unresolved for a
  // generic T; the runtime contract is the same, so the cast only settles the types.
  const config = { description, inputSchema: shape, annotations: annotationsOf(name), ...(AskFirst.has(name) ? { _meta: { "anthropic/requiresUserInteraction": true } } : {}) };
  server.registerTool(name, config, callback as unknown as ToolCallback<T>);
}

const PathRules = `Paths are dotted from the root chunk and match WolvenKit's JSON: property names, array indices, "Data" under a handle or a buffer, "Chunks" under a package (for example components.3.name, compiledData.Data.Chunks.1.radius, root.Data.entries.41023.femaleVariant).`;
const FormatRules = `Three rules of the file format: numbers are 32-bit floats (0.22 is stored as 0.219999999); in .ent and .app files compiledData is rebuilt from components when the file is saved, so edit components, never compiledData; properties at their default value are not stored. Values are in WolvenKit JSON form, the same as cr2w_to_json shows; a CName may be given as a plain string.`;

const PatchOpSchema = z.object({
  op: z.enum(["replace", "add", "remove", "move"]),
  path: z.string().describe("Dotted path. For add on an array, end with .- to append or .N to insert at N."),
  value: z.unknown().optional().describe("For replace and add: the value in WolvenKit JSON form."),
  from: z.string().optional().describe("For move: the path of the array item to move."),
});

// archives
tool("bridge_info", "Bridge and game status: versions, game folder, archive and file counts.", {}, (_a, b) => b.info());

tool("archive_search", "Search the game archives by file name or path substring. Returns matching game paths with sizes and the archive they live in. total counts every match: when it is more than the items returned, the list is cut short, so narrow the query, or page through archive_list for a whole folder.", {
  query: z.string().describe("A substring of the game path, for example 'nokota' or 'base\\\\characters\\\\garment'."),
  limit: z.number().int().min(1).max(2000).default(200),
}, (a, b) => b.search(a.query, a.limit));

tool("archive_list", "List game files, optionally under a path prefix or inside one archive, with paging.", {
  archive: z.string().optional().describe("Archive name, for example basegame_4_gamedata.archive."),
  prefix: z.string().optional().describe("Game path prefix, for example base\\\\localization."),
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(5000).default(500),
}, (a, b) => b.list(a));

tool("archive_tree", "One level of the archive folder tree: the folders and files directly under a game path. Empty path is the root (base, dlc, engine, ep1).", {
  path: z.string().default("").describe("A folder game path such as base\\\\characters, or empty for the root."),
}, (a, b) => b.tree(a.path));

tool("archive_extract", "Extract one game file to disk as-is (the raw CR2W or other format).", {
  path: z.string().describe("The game path."),
  outFile: z.string().describe("Where to write it on disk, for example a project's source/archive/<game path>."),
}, (a, b) => b.extract(a.path, a.outFile));

tool("archive_extract_many", "Extract many game files to disk in one call.", {
  items: z.array(z.object({ path: z.string(), outFile: z.string() })).min(1).max(5000),
}, (a, b) => b.extractMany(a.items));

// conversion
tool("cr2w_to_json", "Convert a game file (by game path) to WolvenKit JSON. Large files (a localization file is 21 MB) should go to outFile; without outFile the JSON comes back inline, cut at maxChars.", {
  path: z.string().describe("The game path."),
  outFile: z.string().optional().describe("Write the JSON here instead of returning it."),
  maxChars: z.number().int().min(1000).max(5_000_000).default(200_000),
}, async (a, b) => {
  const r = await b.toJson(a.path, a.outFile);
  if (r.json && r.json.length > a.maxChars) {
    return { path: r.path, hash: r.hash, bytes: r.bytes, truncated: true, note: `JSON is ${r.json.length.toLocaleString()} chars; pass outFile or raise maxChars. First ${a.maxChars.toLocaleString()} chars follow.`, json: r.json.slice(0, a.maxChars) };
  }
  return r;
});

tool("cr2w_file_to_json", "Convert a CR2W file on disk (for example one in a mod project) to WolvenKit JSON.", {
  file: z.string().describe("The file on disk."),
  outFile: z.string().optional().describe("Write the JSON here instead of returning it."),
  maxChars: z.number().int().min(1000).max(5_000_000).default(200_000),
}, async (a, b) => {
  const r = await b.fileToJson(a.file, a.outFile);
  if (r.json && r.json.length > a.maxChars) {
    return { path: r.path, bytes: r.bytes, truncated: true, note: `JSON is ${r.json.length.toLocaleString()} chars; pass outFile or raise maxChars. First ${a.maxChars.toLocaleString()} chars follow.`, json: r.json.slice(0, a.maxChars) };
  }
  return r;
});

tool("cr2w_from_json", `Write a CR2W file from WolvenKit JSON, given inline or as a file. ${FormatRules}`, {
  outFile: z.string().describe("The CR2W file to write."),
  json: z.string().optional().describe("The JSON text."),
  jsonFile: z.string().optional().describe("Or a file holding the JSON."),
}, (a, b) => {
  if (!a.json && !a.jsonFile) throw new Error("json or jsonFile is required");
  return b.fromJson(a.outFile, a.json ? { json: a.json } : { jsonFile: a.jsonFile! });
});

tool("texture_to_png", "Decode a texture (.xbm) from the archives to a PNG on disk.", {
  path: z.string().describe("The game path of the .xbm."),
  outFile: z.string().describe("The PNG to write."),
}, (a, b) => b.toPng(a.path, a.outFile));

tool("texture_file_to_png", "Decode a texture file on disk to a PNG.", {
  file: z.string(),
  outFile: z.string(),
}, (a, b) => b.fileToPng(a.file, a.outFile));

tool("project_export", "Export a game file under a project's source/archive to the same relative path under source/raw through WolvenKit's exporter: glTF for meshes (with material textures), an image for textures, WAV for sounds, and so on. Returns ok and the files written, relative to rawDir. Types WolvenKit cannot export are refused; use cr2w_to_json for those. Bridge 0.7.0.", {
  file: z.string().describe("The game file, under archiveDir."),
  archiveDir: z.string().describe("The project's source/archive folder."),
  rawDir: z.string().describe("The project's source/raw folder."),
  textureFormat: z.enum(["png", "tga", "dds", "bmp", "jpg", "tiff"]).optional().describe("Image format for textures; default png."),
  meshBinary: z.boolean().optional().describe("Meshes as .glb (true, default) or .gltf."),
  meshMaterials: z.boolean().optional().describe("Export a mesh's materials and textures too; default true."),
  meshLods: z.boolean().optional().describe("Export every LOD of a mesh; default false, only the most detailed one (WolvenKit's LOD filter)."),
}, (a, b) => b.exportFile(a.file, a.archiveDir, a.rawDir, { textureFormat: a.textureFormat, meshBinary: a.meshBinary, meshMaterials: a.meshMaterials, ...(a.meshLods === undefined ? {} : { meshLodFilter: !a.meshLods }) }));

tool("project_import", "Import a raw file under a project's source/raw back into source/archive through WolvenKit's importer (images to .xbm, glTF or GLB to .mesh, CSV and so on; sound effects go through sound_import). With keep (default), the file it replaces keeps its settings: a texture its group, format, compression and flags. A GLB imports only over an existing .mesh at the same path: for a new asset, pass template (a game path or .mesh to start from, bridge 0.9.0). A mesh import also returns mesh: submesh count, the GLB's material names per submesh, the mesh's material entries, appearances, and how appearances were sized to the new submeshes. Returns ok and the files written, relative to archiveDir. Bridge 0.7.0.", {
  file: z.string().describe("The raw file, under rawDir."),
  rawDir: z.string().describe("The project's source/raw folder."),
  archiveDir: z.string().describe("The project's source/archive folder."),
  keep: z.boolean().optional().describe("Keep the replaced file's settings; default true."),
  template: z.string().optional().describe("For a GLB with no mesh to import over: a game path (base\\...mesh) or a .mesh file to start the new mesh from."),
  texture: z.union([
    z.string(),
    z.object({
      group: z.string().optional(),
      compression: z.string().optional(),
      rawFormat: z.string().optional(),
      isGamma: z.boolean().optional(),
      hasMipchain: z.boolean().optional(),
      isStreamable: z.boolean().optional(),
    }),
  ]).optional().describe("For an image import: the .xbm's setup. A preset (color, normal, grayscale), a texture group name (TEXG_Generic_UI), or { group, compression, rawFormat, isGamma, hasMipchain, isStreamable } with the game's enum names, the rest from the group's defaults. Wins over the existing texture's setup; the answer's texture is the setup read back. Bridge 0.12.0."),
}, (a, b) => b.importFile(a.file, a.rawDir, a.archiveDir, a.keep ?? true, a.template, a.texture));

tool("library_add", "Add a game file or a project's file to the EDGE Library, the modder's store shared by every EDGE tool, as one asset item: <name>.<kind>.asset with asset.json and source/archive holding the file and the files it needs (a mesh's materials and textures; an entity's appearances and meshes), at their game paths. Game-wide files (base materials, templates, surfaces, effects, rigs) stay in the game and are referred to. Returns the item's folder, id, version, the files copied, those that stay, and those it names that are not in the game (the game's own files name some such). Writes outside the game, in the modder's Library only. With no Library yet, it answers where one would go: ask the modder, then call again with root. With no folder, it answers the modder's folders: ask which, or pass the folder, since the folders are theirs and tools never pick one on their own.", {
  path: z.string().describe("A game path (base\\...\\comfy_rocker.mesh), or the full path of a file under a WolvenKit project's source/archive, whose project copies then win over the game's. A made animation clip's record, .glb or .anims (under source/raw or source/archive at <mod>/anims/<name>/) makes one <name>.anim.asset item instead, with the record's id and anim facts, as EDGEdirector reads it; the same clip again is found by its id and updated where it is when ifExists is replace."),
  folder: z.string().optional().describe("A folder under the Library's root, with /, for example Production/Meshes; made if missing. An empty string is the root itself."),
  gamePathFolders: z.boolean().optional().describe("Puts the item in its game path's folders under the folder, each made if missing: <folder>/base/.../comfy_rocker.mesh.asset, so the Library browses like the game's files. The modder's choice."),
  root: z.string().optional().describe("Only when there is no Library yet: where to make it, written to %APPDATA%\\EDGE\\library.json for every EDGE tool. Ask the modder first."),
  ifExists: z.enum(["stop", "replace", "another"]).optional().describe("When the item is there already: stop (default), another (a second item beside it), or replace (a new copy, version raised, id kept; anything changed in the item since is lost, so ask the modder first)."),
  allowLarge: z.boolean().optional().describe("Copy more than 500 files. An entity's walk can reach that; check with the modder first."),
}, async (a, b) => {
  const known = readLibraryRoot();
  if (a.root && known) throw new Error(`The EDGE Library is already at ${known}. Leave root out; moving it is Relocate, in EDGEbuilder.`);
  if (!a.root && !known) return { needsRoot: true, suggested: suggestedLibraryRoot(), note: "No EDGE Library yet. Ask the modder where it should go, then call again with root." };
  const info = await b.info();
  if (a.root && info.gameDir && isInside(path.resolve(a.root), info.gameDir)) throw new Error("The EDGE Library cannot be inside the game's folder.");
  const root = known ?? writeLibraryRoot(a.root as string);
  if (a.folder === undefined) return { needsFolder: true, root, folders: libraryFolders(root), note: "Ask the modder which folder, or for a new one, then call again with folder (an empty string is the root)." };

  const source: AssetSource = { path: a.path };
  // A made clip (its record, .glb or .anims): one anim item with the record's id (REDcode #39, EDGEfab #7's shape).
  const inProject = path.isAbsolute(a.path) ? /^(.*?)[\\/]source[\\/](?:archive|raw)[\\/]/i.exec(a.path) : null;
  const clipProject = inProject ? findProject(inProject[1]) : undefined;
  const clip = clipProject && madeClipOf(clipProject.dir, path.normalize(a.path));
  if (clipProject && clip) return writeAnimAsset(clip, { name: clipProject.name, dir: clipProject.dir }, { root, folder: a.folder, gamePathFolders: a.gamePathFolders, ifExists: a.ifExists, tool: `redcode-mcp ${Version}`, gameDir: info.gameDir });
  if (path.isAbsolute(a.path)) {
    const m = /^(.*?)[\\/]source[\\/]archive[\\/]/i.exec(a.path);
    const project = m ? findProject(m[1]) : undefined;
    const gamePath = project && gamePathOf(project, path.normalize(a.path));
    if (!project || !gamePath) throw new Error(`${a.path} is not under a WolvenKit project's source/archive.`);
    source.path = gamePath;
    source.project = { name: project.name, dir: project.dir };
  }
  const plan = await planAsset(b, source);
  if (plan.take.length > 500 && !a.allowLarge) throw new Error(`${plan.main} needs ${plan.take.length} files. Check with the modder, then pass allowLarge.`);
  return writeAsset(b, source, plan, { root, folder: a.folder, gamePathFolders: a.gamePathFolders, ifExists: a.ifExists, tool: `redcode-mcp ${Version}`, gameVersion: await gameVersionOf(info.gameDir), gameDir: info.gameDir });
});

// ---- the game itself, for a test an assistant runs (REDcode's docs/design/game-testing.md) ----
// Held back until their hand test (T1 to T5) passed with the game (the owner, 2026-11-29); offered since.

tool("game_status", "Whether Cyberpunk 2077 is running, and whether REDnode in it answers yet (through REDcode's redcode package, 0.3.0 or later), with the game's window mode and resolution. Use it to wait after game_start: REDnode's own tools (game_state, game_image, api_read, logs) work once rednode is true, and game_state says whether a save is loaded. When the game has ended after a game_start, this also puts the player's own window mode and resolution back in the game's settings file. Changes nothing else.", {}, async () => gameStatus());

tool("game_start", "Start Cyberpunk 2077 for a test, so it does not take over the player's monitor: windowed at a small size, or inside REDcode's game tab in VS Code when a REDcode window offers one (then at a size that fits the tab). The game's exe is started directly. It changes the window mode and resolution in the game's settings file and keeps the player's own values, which go back when the game has ended (game_stop, or game_status after it closed). It answers at once: ask game_status until rednode is true, about a minute. The game opens on its main menu; loading a save is the player's step until REDnode has a call for it. Ask the player before starting the game unless they asked for exactly that.", {
  resolution: z.string().regex(/^\d{3,5}x\d{3,5}$/).optional().describe("The game's size when it is not in a tab, one of the sizes the game lists for the monitor. Default 1920x1080; 1280x720 is lighter."),
  tab: z.boolean().optional().describe("False starts the game as a window of its own even when REDcode offers its tab. Default true."),
  redmod: z.boolean().optional().describe("Start with REDmod mods (-modded). Default false."),
}, async (a, b) => {
  const info = await b.info();
  if (!info.gameDir) throw new Error("REDbridge has no game folder: set REDCODE_GAME_PATH or start it with --game.");
  return startGame(info.gameDir, { resolution: a.resolution, tab: a.tab, redmod: a.redmod });
});

tool("game_stop", "Close Cyberpunk 2077: asks its window to close and, when it has not gone after 15 seconds, ends its process. Progress since the last save is lost, so ask the player first unless this session started the game for a test. Afterwards the player's own window mode and resolution are back in the game's settings file, when game_start changed them.", {}, async () => stopGame());

// ---- made animations (REDcode's docs/design/animation-tools.md, AT2), over @edgemodders/anim-core ----

const animCache = path.join(process.env.LOCALAPPDATA ?? os.tmpdir(), "REDcode", "mcp-cache", "anim");
const RigSchema = z
  .enum(["man_base", "woman_base", "man_big", "player_man", "player_woman"])
  .optional()
  .describe(
    "Who the clip is for: man_base (default), woman_base or man_big, the average man's, the average woman's and the big man's rigs the game's NPC clips use, or player_man or player_woman, V's skeletons. NPC clips do not play on V: a V clip is made on the NPC rig of the same body (no second Uthana upload) and given V's control bones (IK targets, the first person camera's aim) from its body.",
  );
const ProjectSchema = z.string().describe("The WolvenKit project's folder (the one with the .cpmodproj).");

/** The project at a folder, which must hold a .cpmodproj. */
function animProject(dir: string): anim.Project {
  if (!fs.existsSync(dir) || !fs.readdirSync(dir).some((f) => f.toLowerCase().endsWith(".cpmodproj"))) throw new Error(`${dir} has no .cpmodproj: give the project's folder`);
  return anim.projectAt(dir);
}

/** The Uthana key: UTHANA_API_KEY, or the shared key store through REDbridge (service uthana). */
async function uthanaKey(b: BridgeClient): Promise<string> {
  const fromEnv = env("UTHANA_API_KEY");
  if (fromEnv) return fromEnv;
  const r = await b[KeyAccess]<{ key: string | null }>("keys.get", { service: "uthana", tool: `redcode-mcp ${Version}` }).catch((e: Error) => {
    throw new Error(`Could not read the Uthana key from the shared store (${e.message}); set it in REDcode's Keys view, or UTHANA_API_KEY`);
  });
  if (!r.key) throw new Error("No Uthana key: the modder sets it in REDcode's Keys view (service uthana), or UTHANA_API_KEY");
  return r.key;
}

/** A clip name not yet a made clip, or the error when it is and again was not given. */
function animName(project: anim.Project, name: string, again: boolean | "edited" | undefined): { name: string } {
  const old = anim.recordOf(project, name);
  if (!old) return { name };
  if (!again) throw new Error(`The project already has a made clip named ${name}. Ask the modder: pass again: true to make it again (it keeps its id, so EDGEdirector's scenes using it get the new take), or another name.`);
  if (anim.hasEdits(old) && again !== "edited") throw new Error(`${name} has changes of its own (its steps, or saved in its tree), which making it again would lose. Ask the modder; pass again: "edited" to make it again anyway.`);
  return { name };
}

const madeOut = (r: anim.ImportResult & { record?: anim.AnimRecord }, project: anim.Project, extra: Record<string, unknown> = {}) => ({
  set: r.set,
  file: path.join(project.archiveDir, ...r.set.split("\\")),
  clip: r.clip,
  id: r.record?.id,
  record: r.record,
  notes: r.notes,
  ...extra,
  next: "Pack the project (project_pack) and swap it into the running game (rednode's archives_reload), then play it on a spawned NPC with a written workspot (rednode's world tools).",
});

tool("anim_generate", "Make an animation from words with Uthana's text to motion, onto the game's own skeleton (the base man's or woman's rig), as a new clip in a WolvenKit project: its own set at <mod>\\anims\\<name>\\<name>.anims with the record EDGEdirector and EDGEfab read (<name>.edgefab.json). It costs the modder money on their Uthana account: $0.10 a second with text-to-motion-3.0 or its Lite, $0.075 with Mini, charged only when the job finishes. Tell the modder the cost and get their yes before calling. Takes a minute or two. The key comes from UTHANA_API_KEY or the shared key store.", {
  project: ProjectSchema,
  prompt: z.string().describe("What the animation shows, such as 'a man stands relaxed, raises his right hand and waves hello, then lowers it'. One person, whole body."),
  rig: RigSchema,
  length: z.number().optional().describe("Seconds: 4 to 10 for text-to-motion-3.0, 5 to 10 for Lite and Mini. Default 5."),
  model: z.enum(["text-to-motion-3.0", "text-to-motion-3.0-lite", "text-to-motion-3.0-mini"]).optional(),
  inPlace: z.boolean().optional().describe("No travel across the floor (default true): the game's workspots apply no root motion."),
  asWritten: z.boolean().optional().describe("Send the prompt as written; otherwise Uthana rewrites it first."),
  upperBodyOnly: z.boolean().optional().describe("Hold the legs still (Uthana's torso_only), for arm and upper body motions. Off (default), the whole body moves; REDcode adds a rule to the prompt for feet that respect the ground: lifting a leg, stepping, running and jumping are fine; floating, sliding and shuffling are not."),
  name: z.string().optional().describe("The clip's name (lowercase letters, digits, _); from the prompt when left out."),
  again: z.union([z.boolean(), z.literal("edited")]).optional().describe("When a made clip has the name: true makes it again (keeping its id); 'edited' also when EDGEfab has edited it. Ask the modder first."),
}, async (a, b) => {
  const project = animProject(a.project);
  const rig = anim.Rigs[a.rig ?? "man_base"];
  const asked = anim.slug(a.name ?? anim.clipNameFor(a.prompt));
  const { name } = animName(project, asked, a.again);
  const key = await uthanaKey(b);
  const stages: string[] = [];
  const r = await anim.generate({
    bridge: anim.asBridge(b), uthana: anim.uthana(key), key, rig, project, cacheDir: animCache,
    prompt: a.prompt, length: a.length, model: a.model, inPlace: a.inPlace, upperBodyOnly: a.upperBodyOnly, rewritePrompt: a.asWritten ? false : undefined,
    name, overwriteEdited: a.again === "edited", onStage: (s) => stages.push(s),
  });
  return madeOut(r, project, { cost: r.cost, motionId: r.motionId, fit: r.report });
});

tool("anim_add_clip", "Add a clip from a .glb already on the game's rig (bone names as the game's: Hips, Spine, LeftArm…; from Blender, say) to a WolvenKit project as a made animation, through the same fit as anim_generate (every channel the game needs, the feet grounded, WolvenKit's clip data): its own set at <mod>\\anims\\<name>\\<name>.anims with the record EDGEdirector and EDGEfab read. Free. A .glb on another skeleton needs retargeting first (EDGEfab's).", {
  project: ProjectSchema,
  file: z.string().describe("The .glb on disk; its first animation is taken."),
  rig: RigSchema,
  name: z.string().optional().describe("The clip's name; from the file's name when left out."),
  again: z.union([z.boolean(), z.literal("edited")]).optional().describe("As anim_generate's again."),
}, async (a, b) => {
  const project = animProject(a.project);
  const rig = anim.Rigs[a.rig ?? "man_base"];
  const { name } = animName(project, anim.slug(a.name ?? path.basename(a.file).replace(/\.(anims\.)?glb$/i, "")), a.again);
  const bridge = anim.asBridge(b);
  const motion = fs.readFileSync(a.file);
  const { glb, report } = await anim.fitFor(bridge, animCache, rig, anim.readGlb(motion), name);
  const r = await anim.addClip(bridge, project, rig, name, glb, { seconds: report.duration, overwriteEdited: a.again === "edited", license: { source: "own", note: `From ${path.basename(a.file)}, imported through redcode-mcp` } }, { motion, record: { source: "glb", file: path.basename(a.file) } });
  return madeOut(r, project, { fit: report });
});

tool("anim_replace_clip", "Replace one of the game's own clips with a made one, in a copy of its .anims set at the game's path in a WolvenKit project (every other clip of the set kept), so whatever plays that clip in the game plays the new one. From words with Uthana (prompt: costs money as anim_generate; ask the modder first) or from a .glb on the game's rig (file: free). The whole set is replaced in the game, so another mod replacing a clip of the same set conflicts with it.", {
  project: ProjectSchema,
  set: z.string().describe("The game's .anims set, by game path, such as base\\animations\\npc\\generic_characters\\male_average\\interactive_scene\\generic_male_average__stand__2h_on_sides__01.anims."),
  clip: z.string().describe("The clip in it to replace, by name."),
  prompt: z.string().optional().describe("Make the new clip from these words with Uthana."),
  file: z.string().optional().describe("Or from this .glb on the game's rig."),
  length: z.number().optional(),
  model: z.enum(["text-to-motion-3.0", "text-to-motion-3.0-lite", "text-to-motion-3.0-mini"]).optional(),
  inPlace: z.boolean().optional(),
}, async (a, b) => {
  if (!a.prompt === !a.file) throw new Error("Give prompt or file, not both");
  const project = animProject(a.project);
  const bridge = anim.asBridge(b);
  const info = await bridge.request<{ items: { rig?: string | null; error?: string }[] }>("anims.info", { files: [a.set] });
  const rigPath = info.items?.[0]?.rig;
  if (!rigPath) throw new Error(`${a.set}: ${info.items?.[0]?.error ?? "not an animation set in the game"}`);
  const rig = anim.rigFor(rigPath);
  if (!rig) throw new Error(`${a.set} is on ${rigPath}; made clips go on man_base, woman_base, man_big or V's skeletons for now`);
  if (a.prompt) {
    const key = await uthanaKey(b);
    const r = await anim.generate({ bridge, uthana: anim.uthana(key), key, rig, project, cacheDir: animCache, prompt: a.prompt, length: a.length, model: a.model, inPlace: a.inPlace, replace: { set: a.set, clip: a.clip } });
    return madeOut(r, project, { cost: r.cost, motionId: r.motionId, fit: r.report });
  }
  const motion = fs.readFileSync(a.file!);
  const { glb, report } = await anim.fitFor(bridge, animCache, rig, anim.readGlb(motion), a.clip);
  const r = await anim.replaceClip(bridge, project, a.set, a.clip, glb, { motion, record: { source: "glb", file: path.basename(a.file!) } });
  return madeOut(r, project, { fit: report });
});

tool("anim_made_clips", "The made animations in a WolvenKit project, newest first, found by their records (<name>.edgefab.json, kind anim): each one's name, id, rig, length, set and how it was made (a prompt, a file).", {
  project: ProjectSchema,
}, async (a) => anim.madeClips(animProject(a.project)).map((m) => ({ name: m.name, id: m.id, rig: m.anim.rig, seconds: m.anim.seconds, set: m.set, madeBy: m.madeBy, made: m.made, source: m.source, edited: anim.hasEdits(m) })));

// ---- the Animation Editor (REDcode's docs/design/animation-editor.md, AE1): a made clip's edit steps ----

const Ease = z.enum(["linear", "in", "out", "smooth", "overshoot"]);
const EditStepSchema = z.discriminatedUnion("step", [
  z.object({ step: z.literal("trim"), from: z.number().optional().describe("Seconds; the start kept."), to: z.number().optional().describe("Seconds; the end kept.") }),
  z.object({ step: z.literal("loop"), blend: z.number().optional().describe("Seconds at the end that flow back into the first frame (0.4).") }),
  z.object({
    step: z.literal("key"),
    bone: z.string().describe("A bone by the rig's name: Head, Neck, Spine2, LeftArm, RightHand, LeftFoot…"),
    at: z.number().describe("Seconds."),
    turn: z.object({ yaw: z.number().optional(), pitch: z.number().optional(), roll: z.number().optional() }).optional().describe("Degrees about the character's up (yaw: + turns to the character's left), right (pitch) and forward (roll), on top of the motion."),
    move: z.tuple([z.number(), z.number(), z.number()]).optional().describe("On LeftFoot, RightFoot, LeftHand or RightHand only: metres along the character's right, up and forward; the leg or arm bends to reach."),
    ease: Ease.optional().describe("How the change runs into this key: linear, in, out, smooth (default), overshoot."),
    blend: z.number().optional().describe("Seconds the change fades in before the first key and out after the last (0.3)."),
  }),
  z.object({
    step: z.literal("pin"),
    bone: z.enum(["LeftFoot", "RightFoot", "LeftHand", "RightHand"]),
    from: z.number().describe("Seconds: where the foot or hand is held."),
    to: z.number().describe("Seconds: held until here."),
    blend: z.number().optional().describe("Seconds to ease in and out (0.15)."),
    keepTurn: z.boolean().optional().describe("Hold its turn too (default true): a planted foot does not twist."),
  }),
  z.object({
    step: z.literal("layer"),
    source: z.union([
      z.object({ made: z.string().describe("Another made clip in the project, by name.") }),
      z.object({ game: z.object({ set: z.string().describe("A game .anims set on the same rig, by game path."), clip: z.string() }) }),
      z.object({ file: z.string().describe("A .glb on the same rig.") }),
    ]),
    bones: z.array(z.string()).optional().describe("The bones the layer moves; or a group."),
    group: z.enum(anim.BoneGroups as [anim.BoneGroup, ...anim.BoneGroup[]]).optional(),
    at: z.number().optional().describe("Seconds in this clip where the layer's start lands (0)."),
    blendIn: z.number().optional(),
    blendOut: z.number().optional(),
    weight: z.number().min(0).max(1).optional(),
  }),
  z.object({
    step: z.literal("prop"),
    at: z.number().describe("Seconds: when the game puts the item in the slot, or takes it out."),
    equip: z.string().optional().describe("A TweakDB item to put in the slot (Items.crowd_cellphone); leave out with unequip."),
    slot: z.string().optional().describe("The slot for equip (AttachmentSlots.WeaponRight, the default; WeaponLeft for the other hand)."),
    unequip: z.string().optional().describe("A slot to empty (AttachmentSlots.WeaponRight); leave out with equip."),
    name: z.string().optional().describe("The event's name in the clip (item_on and item_off by default; the game's own are such as phone_on)."),
  }),
  z.object({
    step: z.literal("view"),
    follow: z.boolean().optional().describe("On a clip for V: the first person view follows the head, so a move on the head and neck turns it (V's own clips hold it still)."),
    keys: z
      .array(z.object({ at: z.number(), yaw: z.number().optional(), pitch: z.number().optional(), roll: z.number().optional() }))
      .optional()
      .describe("Looks on top, in degrees from where the camera points (yaw + to the left, pitch + up, roll), easing between keys; the first is held before it and the last after it."),
  }),
]);

/** A made clip's feet, for the assistant to see what to pin. */
function feetOf(glb: anim.Glb) {
  const contacts = anim.footContacts(glb);
  return {
    contacts: contacts.map((c) => ({ bone: c.bone, from: +c.from.toFixed(2), to: +c.to.toFixed(2), slideCm: +(c.slide * 100).toFixed(1) })),
    suggestedPins: anim.suggestPins(contacts),
  };
}

tool("anim_edit_info", "A made clip's edits (REDcode's Animation Editor): its length, the edit steps it has, the bone groups a layer can name, the bones a pin or a move works on, and its feet: where each rests on the ground, how far it slides there, and the pin steps that would hold the sliding ones. Free; reads only.", {
  project: ProjectSchema,
  clip: z.string().describe("The made clip, by name (anim_made_clips)."),
}, async (a) => {
  const project = animProject(a.project);
  const made = anim.madeClips(project).find((m) => m.name === a.clip);
  if (!made) throw new Error(`No made clip ${a.clip} in ${project.name}`);
  anim.checkSteps(made.name, made.edits, made.draft);
  const glb = anim.readGlb(fs.readFileSync(made.glb));
  const names = glb.json.nodes.map((n) => n.name ?? "").filter(Boolean);
  return {
    clip: made.name,
    seconds: made.anim.seconds,
    loop: made.anim.loop,
    steps: made.edits ?? [],
    ...(Array.isArray(made.draft) ? { draft: made.draft, draftNote: "Steps the modder changed in REDcode's Edit tab or timeline and has not applied yet; the clip plays steps. anim_edit asks before it replaces them." } : {}),
    edited: made.edited,
    boneGroups: Object.fromEntries(anim.BoneGroups.map((g) => [g, anim.bonesOf(g, names)])),
    pinAndMoveBones: anim.IkBones,
    feet: feetOf(glb),
  };
});

tool("anim_edit", "Edit a made clip (REDcode's Animation Editor) and import it again: set the whole list of steps, add one, or remove one by its index. The steps always run on the clip as it was made, in order (trim, loop, key, pin, layer), so any can be changed or removed later, and an empty list puts the clip as made back. " +
  "key turns a bone (yaw, pitch, roll in degrees about the character) or moves a foot or hand (metres right, up, forward) at a time, keys on one bone easing between them; pin holds a foot or hand where it is over a time range (the leg or arm bends); layer lays another clip's motion on chosen bones or a group (a fist from another clip on the right hand, say); trim cuts the ends; loop makes the end flow into the start; prop puts an item in a slot (a phone in the right hand) or empties one at a time, written into the clip as the game's item events, which fire when a workspot plays the clip, on V too; view (one per clip, for V) puts V's first person view on the head and keys looks on top of it. " +
  "Free, changes the project's files (the clip's set, .glb and record; the clip as made is kept as <name>.base.glb). Answers what each step did, the new length, and the feet after.", {
  project: ProjectSchema,
  clip: z.string().describe("The made clip, by name."),
  steps: z.array(EditStepSchema).optional().describe("The whole list, replacing the clip's steps."),
  add: EditStepSchema.optional().describe("One step added at the end of the clip's steps."),
  remove: z.number().int().min(0).optional().describe("The index of a step to take out."),
  overDraft: z.boolean().optional().describe("Edit even though the modder has unapplied steps in REDcode (anim_edit_info's draft), which this drops. Ask the modder first."),
  overTree: z.boolean().optional().describe("Edit even though changes were saved in the clip's .anims tree in REDcode, which this loses, since the set is built again from the steps. Ask the modder first."),
}, async (a, b) => {
  const project = animProject(a.project);
  const made = anim.madeClips(project).find((m) => m.name === a.clip);
  if (!made) throw new Error(`No made clip ${a.clip} in ${project.name}`);
  // Even a whole new list: it would write over steps a newer REDcode made, which this one cannot read.
  anim.checkSteps(made.name, made.edits, made.draft);
  if ([a.steps, a.add, a.remove].filter((x) => x !== undefined).length !== 1) throw new Error("Give one of steps, add or remove");
  if (Array.isArray(made.draft) && !a.overDraft) throw new Error(`${a.clip} has ${made.draft.length} step(s) the modder changed in REDcode and has not applied (anim_edit_info's draft), which this edit would drop. Ask the modder; pass overDraft: true to edit anyway.`);
  if (made.treeEdited && !a.overTree) throw new Error(`${a.clip} has changes saved in its tree in REDcode, which this edit would lose: the set is built again from the steps. Ask the modder; pass overTree: true to edit anyway.`);
  let steps = (made.edits ?? []) as anim.EditStep[];
  if (a.steps) steps = a.steps as anim.EditStep[];
  if (a.add) steps = [...steps, a.add as anim.EditStep];
  if (a.remove !== undefined) {
    if (a.remove >= steps.length) throw new Error(`${a.clip} has ${steps.length} step(s)`);
    steps = steps.filter((_, i) => i !== a.remove);
  }
  const r = await anim.editClip(anim.asBridge(b), project, a.clip, steps, { cacheDir: animCache, set: made.set, loseTree: a.overTree });
  return { clip: a.clip, id: r.record.id, seconds: r.report.seconds, steps: r.record.edits ?? [], did: r.report.steps, set: r.set, feet: feetOf(anim.readGlb(fs.readFileSync(made.glb))) };
});

// ---- lip sync (REDcode's docs/design/lipsync.md, L1), over @edgemodders/lipsync-core: the twins of the Lip Sync tab ----

lipsync.setLipsyncCacheDir(path.join(process.env.LOCALAPPDATA ?? os.tmpdir(), "REDcode", "mcp-cache", "lipsync"));

tool("lipsync_lines", "Lip sync, reading the game (REDcode's Lip Sync editor): a character's lip synced lines, scene by scene, each with its clip name (f_<HEX> or m_<HEX>, from the line's string id), words, voice file (.wem game path), length and the clip set it is in. " +
  "The game keys lip sync by voice tag (judy, panam, angelica_whelan), not by head: one clip plays on any head. Without character it lists the characters that have lip sync, most scenes first; find narrows them by name. " +
  "Scenes come a page at a time (V has hundreds): offset and limit, with total. Voice sets (gameplay barks) are scenes too. lipsync_line then reads one line's clip as curves.", {
  character: z.string().optional().describe("The voice tag's name or id; a part of a name works when only one character has it."),
  find: z.string().optional().describe("Without character: only the characters whose voice tag contains this."),
  scene: z.string().optional().describe("Only the scenes whose path contains this, such as mq306 or vset_."),
  language: z.string().default(lipsync.DefaultLanguage).describe("The voice language, as the game names it: en-us, pl-pl, jp-jp, ..."),
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(200).default(20).describe("Scenes per call (characters: this many names)."),
}, async ({ character, find, scene, language, offset, limit }, b) => {
  const call = lipsync.callOf(b);
  if (!character) {
    const all = await lipsync.lipsyncCharacters(call, { language, find });
    return { language, total: all.length, offset, characters: all.slice(offset, offset + limit) };
  }
  return lipsync.lipsyncLines(call, { character, language, scene, offset, limit });
});

tool("lipsync_line", "Lip sync, reading the game: one line's clip as curves (what REDcode's Lip Sync editor draws). Give the set and clip from lipsync_lines. Answers the clip's length and, for every track that moves, its name, group, face part, " +
  "number of keys, lowest and highest value and when it peaks. Groups: 'lipsync' (<pose>LipsyncPoseOutput, what the clip drives, 0 to about 1: the mouth, and also brows, blinks and the throat; part says which), 'override' (<pose>AnimOverrideWeight, mostly the negative of its lipsync track: " +
  "it mutes other face animation), 'control' (lipSyncEnvelope, jaliJaw, jaliLips, muzzleLips, upperFace, ...), 'pose' (eyes, head and neck riding along) and 'wrinkle'. " +
  "tracks: names to get in full, as [seconds, value] keys; every: also each of those sampled at that many frames a second (30 is the game's), for comparing clips. About a third of a second a clip.", {
  set: z.string().describe("The clip set's game path (.anims), as lipsync_lines gives it."),
  clip: z.string().describe("The clip's name in the set, such as f_2CE9C077837E0000."),
  tracks: z.array(z.string()).optional().describe("Track names to return with their keys, such as jaw_mid_openLipsyncPoseOutput; 'lipsync', 'control', 'override' or 'pose' for a whole group."),
  every: z.number().positive().max(120).optional().describe("Also sample the asked tracks at this many frames a second."),
}, async ({ set, clip, tracks, every }, b) => {
  const c = await lipsync.lipsyncClip(lipsync.callOf(b), { set, clip });
  const want = new Set((tracks ?? []).map((t) => t.toLowerCase()));
  return {
    set: c.set, clip: c.clip, rig: c.rig, seconds: c.seconds, fps: c.fps, frames: c.frames, trackCount: c.trackCount,
    moving: c.tracks.map((t) => {
      let peak = 0;
      for (let i = 0; i < t.keys.length; i += 2) if (Math.abs(t.keys[i + 1]) > Math.abs(t.keys[peak + 1] ?? 0)) peak = i;
      const full = want.has(t.name.toLowerCase()) || want.has(t.group);
      const samples = full && every ? Array.from({ length: Math.floor(c.seconds * every) + 1 }, (_, i) => +lipsync.sampleTrack(t, i / every).toFixed(4)) : undefined;
      const keys = full ? Array.from({ length: t.keys.length / 2 }, (_, i) => [t.keys[i * 2], t.keys[i * 2 + 1]]) : undefined;
      return { name: t.name, group: t.group, part: t.part, keys: t.keys.length / 2, min: t.min, max: t.max, peakAt: t.keys[peak], values: keys, samples };
    }),
    held: c.held,
  };
});

// No game is read: registered apart from tool(), which starts REDbridge first.
server.registerTool("lipsync_make", {
  description: "Lip sync, making it: a spoken line into mouth shapes and the game's lip sync tracks, from when each letter is spoken (what Add a Line does in REDcode's Lip Sync editor). " +
    "Give the timings as EDGEwave's voice_speak_line returns them (characters, starts and ends in seconds from the audio's start, and spoken, which marks letters that are not said), or timingsFile, the file it keeps beside the WAV. " +
    "Answers the shapes in time (aa, eh, ee, oh, oo, mbp, fv, th, tdn, kg, sz, sh, r) and each lip sync track's keys; out writes the whole clip as JSON, in the shape of a game clip read by lipsync_line. " +
    "No game, no network. The sounds come from spelling rules and a short word list, version 0: judge it on the head in the Lip Sync editor. Writing it into a project as an .anims comes later.",
  annotations: annotationsOf("lipsync_make"),
  inputSchema: {
    timings: z.object({ characters: z.array(z.string()), starts: z.array(z.number()), ends: z.array(z.number()), spoken: z.array(z.boolean()).optional() }).optional().describe("When each character is spoken."),
    timingsFile: z.string().optional().describe("A timings file from EDGEwave (<take>.timings.json), in place of timings."),
    seconds: z.number().positive().optional().describe("The audio's length, so the clip is as long."),
    out: z.string().optional().describe("A file to write the clip to, as JSON."),
  },
}, async ({ timings, timingsFile, seconds, out }): Promise<CallToolResult> => {
  try {
    const read = timingsFile ? (JSON.parse(fs.readFileSync(timingsFile, "utf8")) as { timings?: lipsync.LineTimings } & lipsync.LineTimings) : undefined;
    const t: lipsync.LineTimings | undefined = timings ?? read?.timings ?? read;
    if (!t || !Array.isArray(t.characters) || t.characters.length !== t.starts?.length || t.characters.length !== t.ends?.length) throw new Error("Give timings (characters, starts and ends, the same number of each) or a timingsFile.");
    const clip = lipsync.speechClip(t, { seconds });
    if (out) fs.writeFileSync(out, JSON.stringify(clip));
    const result = {
      seconds: clip.seconds,
      shapes: clip.events.map((e) => ({ shape: e.shape, start: +e.start.toFixed(3), end: +e.end.toFixed(3), letters: e.letters })),
      tracks: clip.tracks.map((k) => ({ name: k.name, keys: k.keys.length / 2, max: k.max })),
      out,
    };
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    log(`lipsync_make: ${message}`);
    return { isError: true, content: [{ type: "text", text: message }] };
  }
});

tool("lipsync_write", "Lip sync, into the game (REDcode's docs/design/made-lines.md): a spoken line written into a WolvenKit project as the game's own lip sync, so a person in the game speaks it with moving lips. " +
  "Give take, an EDGEwave take on disk (<name>.timings.json with <name>.wav beside it; EDGEwave's voice_speak_line makes one, or %LOCALAPPDATA%\\EDGEwave\\lines\\<character> keeps them), the speaker's voice tag and the project folder. No service is called and nothing is spent. " +
  "It adds the clip f_<hex> (m_<hex> with gender male, for a line male V hears in other words) to <mod>\\lipsync\\<language>\\<speaker>.anims, on the speaker's own head when the game has their lip sync (else Judy's or Jackie's), and keeps a record with the words, timings and WAV beside the set's .glb in source\\raw. " +
  "stringId: the line's id when the caller registers it (EDGEquest's lines). Without one REDcode makes one from the mod, the speaker and the words, the same each time, and registers the line itself: a subtitle file, its map and an .xl (<mod>_lines.archive.xl). " +
  "The game plays a line's lips only when its id is registered and voiced: the .wem is EDGEwave's to make. When the answer's wem has none and at, give EDGEwave's voice_take_wem the answer's wav as take, wem.at as gamePath and the same project (free, on this PC, needs the modder's Wwise), then call this again with the same values: it finds the .wem and lists it. The same line again replaces its clip; with another take, the earlier take's .wem goes. lips \"voice\" makes the lips from the take's sound instead of its letters' timing, with NVIDIA's Audio2Face on this PC (Docker Desktop and an NVIDIA RTX graphics card; it runs for the call and stops); it is set up once in REDcode's Lip Sync tab (Voice), never here. edits change those lips by hand, as the tab's Edit does; without edits, the same take on the same lips keeps the line's own. Answers set, setFile, clip, seconds, stringId, hex, text (the subtitle), wav, wem, record, rig, registered, registration. Pack the project to try it.", {
  take: z.string().describe("The take's .timings.json, with its .wav beside it."),
  speaker: z.string().describe("The voice tag, such as judy or panam: the set is named after it, and its head is used when the game has its lip sync."),
  project: z.string().describe("The project folder (with source\\archive)."),
  gender: z.enum(["female", "male"]).default("female").describe("Which V hears it: female writes f_<hex>, which the game plays when a line has one variant."),
  stringId: z.string().optional().describe("The line's string id, when the caller registers the line: decimal, or hex starting 0x."),
  language: z.string().default(lipsync.DefaultLanguage),
  mod: z.string().optional().describe("The mod's folder in game paths; the project's name in lowercase by default."),
  template: z.object({ set: z.string(), clip: z.string() }).optional().describe("A game lip sync clip on the speaker's head to build on, as lipsync_lines gives them."),
  register: z.boolean().optional().describe("Register the line in the project's own files; default when REDcode made the id."),
  set: z.string().optional().describe("A set's game path another tool names, in place of <mod>\\lipsync\\<language>\\<speaker>.anims, such as REDnode's try sets (mod\\rednode\\try\\try_1.anims, with its try id as stringId and register false)."),
  fresh: z.boolean().optional().describe("Start the set afresh, holding only this line on this speaker's head (for a one-line set such as a try set)."),
  lips: z.enum(["letters", "voice"]).default("letters").describe("What the lips are made from: when each letter is spoken, or the sound itself."),
  edits: z.array(z.object({
    kind: z.enum(["strength", "time", "smooth", "pull"]).describe("strength: times amount (0 to 3). time: amount seconds later, negative for earlier (up to 0.3). smooth: over amount seconds (up to 0.2). pull: amount added at the moment `at` (-1 to 1), falling to nothing at from and to."),
    on: z.array(z.string()).describe("Lanes (jaw, lips, tongue, brow, eye, rest) or poses by name, such as jaw_mid_open."),
    from: z.number().describe("Seconds."), to: z.number(), amount: z.number(), at: z.number().optional(),
  })).optional().describe("Changes over the lips, in order; the letters' starts and ends in the take say when each word is. An empty list takes the line's own off."),
}, async ({ lips, ...a }, b) => lipsync.writeLine(lipsync.callOf(b), { ...a, lips: lips === "voice" ? await lipsync.lipsOfTake(a.take, log) : undefined }));

tool("project_pack", "Pack a folder (a project's source/archive) into <modName>.archive in outDir through WolvenKit's packer. Returns the archive path, size, file count and warnings for paths with capital letters or spaces. Bridge 0.6.1.", {
  dir: z.string().describe("The folder to pack, laid out as game paths (base/..., ep1/...)."),
  outDir: z.string().describe("Where the archive goes, usually packed/archive/pc/mod."),
  modName: z.string().describe("The archive name without extension."),
}, (a, b) => b.pack(a.dir, a.outDir, a.modName));

tool("archive_open_mod", "List the resources inside a mod .archive on disk. No game needed.", {
  path: z.string().describe("The .archive file."),
}, (a, b) => b.openMod(a.path));

tool("archive_extract_from_mod", "Extract resources from a mod .archive on disk, by game path or hash, to files of your choosing; for a project, outFile is source/archive/<game path>. Missing or failing resources are listed, the rest are written. No game needed. Bridge 0.7.1.", {
  archivePath: z.string().describe("The .archive file."),
  items: z.array(z.object({ path: z.string().describe("Game path (base\\...) or decimal hash."), outFile: z.string() })),
}, (a, b) => b.extractFromMod(a.archivePath, a.items));

tool("hash_fnv1a64", "The FNV1a64 hash of a string, as the game uses for paths and names.", { value: z.string() }, (a, b) => b.fnv1a64(a.value));
tool("hash_resolve", "The game path for a known hash, if the hash list knows it.", { hash: z.string().describe("Decimal hash string.") }, (a, b) => b.resolve(a.hash));

// TweakDB, offline: the game's tweakdb_ep1.bin as shipped, without mods. The running game, with every
// mod's changes, is REDnode's tweakdb module.
const TweakRules = "TweakDB as the game ships it, read offline from r6/cache/tweakdb_ep1.bin (no mods; REDnode reads the live one). The first TweakDB call loads it, about 12 s; later calls take milliseconds. Paths look like Items.money; ids are 0x hex hashes (path null when WolvenKit's names list does not know one). Flat values are plain JSON: record links as paths (0x id when unknown), LocKeys as { key, text } (text with resolveLocKeys), resource references as paths. Bridge 0.8.0.";

tool("tweakdb_types", `The TweakDB record types with their record counts, most first. ${TweakRules}`, {}, (_a, b) => b.tweakTypes());

tool("tweakdb_records", `TweakDB records by type (gamedataClothing_Record or the short form Clothing; subtypes included, so Item covers clothing and weapons) and/or path prefix, paged, each with only the flats asked for. ${TweakRules}`, {
  type: z.string().optional().describe("Record type, such as Clothing, WeaponItem, Vehicle or gamedataCharacter_Record."),
  prefix: z.string().optional().describe("Path prefix, such as Items. or Vehicle.v_sport2."),
  flats: z.array(z.string()).optional().describe('Flat names to include, such as ["entityName", "appearanceName", "displayName"]; ["*"] for all.'),
  offset: z.number().optional(),
  limit: z.number().optional().describe("Default 200, at most 20000."),
  resolveLocKeys: z.boolean().optional().describe("Fill LocKey text, such as an item's displayName."),
  language: z.string().optional().describe("Localization folder for the text, default en-us."),
}, (a, b) => b.tweakRecords(a));

tool("tweakdb_record", `One TweakDB record, by path or id, with every flat: name, RED type and value. ${TweakRules}`, {
  path: z.string().describe("Record path (Items.money) or id (0x0000000BF5E188EC)."),
  resolveLocKeys: z.boolean().optional(),
  language: z.string().optional(),
}, (a, b) => b.tweakRecord(a.path, a.resolveLocKeys ?? false, a.language ?? "en-us"));

tool("tweakdb_flat", `One TweakDB flat by its full path (Record.flat, such as Items.money.quality) or id. ${TweakRules}`, {
  path: z.string(),
  resolveLocKeys: z.boolean().optional(),
}, (a, b) => b.tweakFlat(a.path, a.resolveLocKeys ?? false));

tool("tweakdb_search", `TweakDB records whose path contains every word, any case, optionally of one type. ${TweakRules}`, {
  text: z.string().describe("Words, such as 'jacket' or 'quadra type66'."),
  type: z.string().optional(),
  limit: z.number().optional(),
}, (a, b) => b.tweakSearch(a.text, a.type, a.limit ?? 200));

tool("tweakdb_names", "Paths for TweakDB ids (0x hex or decimal) from WolvenKit's names list, null when unknown. Only the low 40 bits count, so ids with a flat-buffer offset match. Needs no TweakDB load. Bridge 0.8.0.", {
  ids: z.array(z.string()),
}, (a, b) => b.tweakNames(a.ids));

tool("mesh_items", "The TweakDB item records whose look shows a mesh: the reverse of record > factory .csv > root .ent > .app look > mesh. Each item has record, type, displayName ({ key, text }), appearanceName, meshAppearance (the mesh appearance its look shows), app and look, and entity with entityAppearances (one per body and camera, such as s1_casual_01_basic_01_&Male). looks lists every .app look that shows the mesh, also those no item reaches (NPC appearances). Covers items that pick their look by appearanceName, such as clothing; not weapons, nor a mesh only a part entity holds. Loads TweakDB on the first call (about 10 s); the index after it takes under a second. Bridge 0.11.0.", {
  path: z.string().describe("The mesh's game path, such as base\\characters\\garment\\player_equipment\\feet\\s1_055_shoe__converse\\s1_055_pma_shoe__converse.mesh."),
  appearance: z.string().optional().describe("Only the looks that show this mesh appearance, such as red_yellow_graphic."),
  language: z.string().optional().describe("Localization folder for display names, default en-us."),
}, (a, b) => b.meshItems(a.path, a.appearance, a.language ?? "en-us"));

// on-screen texts (LocKeys): the base game's and Phantom Liberty's onscreens.json per language,
// with a project's own onscreens files (named in its .xl files) over them.
const LocRules = "Languages are folder names such as en-us or de-de (default en-us). With projectDir, the project's onscreens entries replace the game's ones with the same key. The first call per language loads it, about 1 s. Bridge 0.10.0.";

tool("loc_languages", "The languages the game has on-screen texts for, and whether Phantom Liberty has them too. Bridge 0.10.0.", {}, (_a, b) => b.locLanguages());

tool("loc_search", `Find on-screen texts: 'LocKey#123' or a number finds that LocKey, otherwise every word must appear, any case, in the secondary key or the female or male text. Each result has key (the LocKey number as text), secondaryKey, female, male, source (base, ep1 or project), and file and index: its onscreens file (a game path, or relative to projectDir for a project entry) and its row there, for cr2w_open and cr2w_get_node. ${LocRules}`, {
  query: z.string().describe("LocKey#123, a secondary key, or words such as 'militech pistol'."),
  language: z.string().optional(),
  limit: z.number().optional().describe("Most results to return (default 200)."),
  projectDir: z.string().optional().describe("A REDcode or WolvenKit project folder whose own texts should count."),
}, (a, b) => b.locSearch(a.query, a.language ?? "en-us", a.limit ?? 200, a.projectDir));

tool("loc_get", `The texts for LocKeys, by number or secondary key, with or without 'LocKey#'; null where there is none. ${LocRules}`, {
  keys: z.array(z.string()).describe("Such as ['LocKey#12345', 'Gameplay-Devices-Computers-Common-NewsFeed']."),
  language: z.string().optional(),
  projectDir: z.string().optional(),
}, (a, b) => b.locGet(a.keys, a.language ?? "en-us", a.projectDir));

// sounds: voice lines are .wem files (project_export makes them Ogg); sound effects sit in .opuspak
// files indexed by sfx_container.opusinfo, grouped under Wwise events.
const soundCache = path.join(os.tmpdir(), "redcode-mcp", "sounds");
let soundIndex: OpusIndex | undefined;
async function gameSounds(b: BridgeClient): Promise<OpusIndex> {
  if (!soundIndex) {
    const file = path.join(soundCache, "sfx_container.opusinfo");
    if (!fs.existsSync(file)) await b.extract(GameSoundIndex, file);
    soundIndex = parseOpusInfo(fs.readFileSync(file));
  }
  return soundIndex;
}

tool("sound_events", "Find the game's sound effect events by name or tag (words must all match), with the hashes of each event's sounds (its variations). Names come from WolvenKit's event list (game 1.6), so a newer event may be missing. Bridge 0.7.2.", {
  query: z.string().optional().describe("Words to match in the event name or tags, such as 'revol reload'. Empty lists all."),
  limit: z.number().optional().describe("Most events to return (default 100)."),
}, async (a, b) => {
  const [events, index] = [await b.soundEvents(), await gameSounds(b)];
  const groups = new Map(index.groups.filter((g) => g.sounds.length > 0).map((g) => [g.hash, g.sounds]));
  const words = (a.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const hits = events.events.filter((e) => groups.has(e.hash) && words.every((w) => `${e.name} ${e.tags.join(" ")}`.toLowerCase().includes(w)));
  return { total: hits.length, events: hits.slice(0, a.limit ?? 100).map((e) => ({ ...e, sounds: groups.get(e.hash)!.map((i) => index.hashes[i]) })) };
});

tool("sound_import", "Override game sound effects in a WolvenKit project from WAV files, each named after the sound's hash (832549876.wav; sound_events gives the hashes). Writes the changed .opuspak files and a new sfx_container.opusinfo under the project's source/archive; earlier overrides there stay. Any rate and 16-bit, 24-bit or float WAV; encoded at 48 kHz Opus. Bridge 0.9.0.", {
  wavFiles: z.array(z.string()).describe("Absolute paths of <hash>.wav files."),
  archiveDir: z.string().describe("The project's source/archive folder."),
}, (a, b) => b.importWavs(a.wavFiles, a.archiveDir));

tool("sound_extract", "Write game sound effects as .opus files (Ogg Opus, 48 kHz) named by sound hash: every variation of an event, by name or hash, or single sounds by hash. Voice lines are .wem files instead: use project_export.", {
  event: z.string().optional().describe("An event name, such as w_gun_npc_nova_reload, or its decimal hash."),
  sounds: z.array(z.number()).optional().describe("Or sound hashes."),
  outDir: z.string().describe("The folder to write into."),
}, async (a, b) => {
  const index = await gameSounds(b);
  let picks: number[];
  if (a.event) {
    const hash = /^\d+$/.test(a.event) ? Number(a.event) : wwiseHash(a.event);
    const group = index.groups.find((g) => g.hash === hash && g.sounds.length > 0);
    if (!group) throw new Error(`No event ${a.event} (hash ${hash}) in the sound index`);
    picks = group.sounds;
  } else if (a.sounds?.length) {
    const at = new Map(Array.from(index.hashes, (h, i) => [h, i]));
    picks = a.sounds.map((h) => {
      const i = at.get(h);
      if (i === undefined) throw new Error(`No sound ${h} in the sound index`);
      return i;
    });
  } else {
    throw new Error("event or sounds is required");
  }
  fs.mkdirSync(a.outDir, { recursive: true });
  const written = [];
  for (const i of picks) {
    const bytes = await opusSound(b, soundCache, { gamePath: GameSoundIndex }, index, i);
    const file = path.join(a.outDir, `${index.hashes[i]}.opus`);
    fs.writeFileSync(file, bytes);
    const f = audioFormat(bytes);
    written.push({ file, bytes: bytes.length, channels: f.channels });
  }
  return { written };
});

// document sessions
tool("cr2w_open", `Open a CR2W file as a document session for node-by-node reading and patching. A file on disk is editable; a game path opens read-only (save it with cr2w_save and outFile to get an editable copy). Returns the session id to pass to the other cr2w_* tools. ${PathRules}`, {
  file: z.string().optional().describe("A CR2W file on disk."),
  path: z.string().optional().describe("Or a game path in the archives."),
}, (a, b) => {
  if (!a.file && !a.path) throw new Error("file or path is required");
  return b.openDocument(a.file ? { file: a.file } : { path: a.path! });
});

tool("cr2w_get_node", `Read one node of an open document: its kind (class, array, handle, buffer, package, value), type, value for leaves and small structs, and one line per child. Arrays page from offset, limit items at a time. ${PathRules}`, {
  doc: z.string().describe("The session id from cr2w_open."),
  path: z.string().default("").describe("Dotted path; empty for the root chunk."),
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(5000).default(200),
}, (a, b) => b.getNode(a.doc, a.path, a.offset, a.limit));

tool("cr2w_patch", `Apply JSON Patch operations (replace, add, remove, move) to an open document, all or none. Returns the inverse operations for undo. Nothing is written until cr2w_save. ${PathRules} ${FormatRules}`, {
  doc: z.string(),
  ops: z.array(PatchOpSchema).min(1),
}, (a, b) => b.patch(a.doc, a.ops as PatchOp[]));

tool("cr2w_get_nodes", "Several nodes of an open document in one call. A path that fails gives a node of kind 'error' with the message as its type, instead of failing the call.", {
  doc: z.string(),
  paths: z.array(z.string()).min(1).max(500),
  limit: z.number().int().min(1).max(5000).default(200).describe("Array window size for array nodes."),
}, (a, b) => b.getNodes(a.doc, a.paths, a.limit));

tool("cr2w_search", `Find leaves in an open document whose text or property name contains the query (case-insensitive), below a path. Returns paths with previews; total counts every match. Use it to locate a value before patching, or to filter rows of a localization file (path root.Data.entries). ${PathRules}`, {
  doc: z.string(),
  query: z.string().min(1),
  path: z.string().default("").describe("Start path; empty for the whole file."),
  limit: z.number().int().min(1).max(5000).default(200),
}, (a, b) => b.searchDocument(a.doc, a.query, a.path, a.limit));

tool("cr2w_save", "Write an open document through WolvenKit's writer, to its own file or to outFile. compiledData is rebuilt from components during the write.", {
  doc: z.string(),
  outFile: z.string().optional(),
}, (a, b) => b.saveDocument(a.doc, a.outFile));

tool("cr2w_close", "Close a document session.", { doc: z.string() }, (a, b) => b.closeDocument(a.doc).then(() => ({ closed: a.doc })));
tool("cr2w_documents", "List the open document sessions.", {}, (_a, b) => b.documents());

tool("cr2w_describe_type", "What a RED type is made of: a class's properties with types, kinds and defaults; an enum's values; an array's or handle's element type. Use it to know which properties exist and what values they take before patching.", {
  type: z.string().describe("A RED type name such as entMeshComponent, ELightType or array:CName."),
}, (a, b) => b.describeType(a.type));

tool("cr2w_create_instance", "A default instance of a RED type in WolvenKit JSON form, to use as the value of an add operation or to fill a handle.", {
  type: z.string(),
}, (a, b) => b.createInstance(a.type));

// one-call editing
tool("cr2w_edit_file", `Edit a CR2W file in one call: open it, apply the operations, save, close. Give file for a file on disk (saved in place unless outFile is set) or path for a game file (outFile is then required, and the result is a modified copy; the archives are never changed). Returns what was written and the inverse operations. ${PathRules} ${FormatRules}`, {
  file: z.string().optional().describe("A CR2W file on disk to modify."),
  path: z.string().optional().describe("Or a game path to copy and modify."),
  outFile: z.string().optional().describe("Where to write the result. Required with path."),
  ops: z.array(PatchOpSchema).min(1),
}, async (a, b) => {
  if (!a.file && !a.path) throw new Error("file or path is required");
  if (a.path && !a.outFile) throw new Error("outFile is required when editing a game file, so the archives stay untouched");
  const d = await b.openDocument(a.file ? { file: a.file } : { path: a.path! });
  try {
    if (a.path) {
      await b.saveDocument(d.doc, a.outFile);
    }
    const r = await b.patch(d.doc, a.ops as PatchOp[]);
    const w = await b.saveDocument(d.doc, a.outFile);
    return { file: w.file, bytes: w.bytes, applied: r.applied, inverse: r.inverse, type: d.type };
  } finally {
    await b.closeDocument(d.doc).catch(() => undefined);
  }
});

tool("cr2w_read", `Read values from a CR2W file in one call, without keeping a session: opens the file, reads each path, closes. Use it to look before editing. ${PathRules}`, {
  file: z.string().optional().describe("A CR2W file on disk."),
  path: z.string().optional().describe("Or a game path."),
  paths: z.array(z.string()).min(1).max(100).describe("Node paths to read; empty string is the root."),
}, async (a, b) => {
  if (!a.file && !a.path) throw new Error("file or path is required");
  const d = await b.openDocument(a.file ? { file: a.file } : { path: a.path! });
  try {
    const out: Record<string, unknown> = {};
    for (const p of a.paths) {
      out[p] = await b.getNode(d.doc, p).catch((e: Error) => ({ error: e.message }));
    }
    return { type: d.type, nodes: out };
  } finally {
    await b.closeDocument(d.doc).catch(() => undefined);
  }
});

// ---- sectors, sector scripts and their requests (REDcode's docs/design/sector-scripts.md) ----------

/** The project REDcode has open (the window focused last), or undefined. */
function currentProjectDir(): string | undefined {
  try {
    const state = JSON.parse(fs.readFileSync(projectStateFile(), "utf8")) as { project?: { dir?: string } | null };
    return state.project?.dir || undefined;
  } catch {
    return undefined;
  }
}

const SectorSourceShape = {
  file: z.string().optional().describe("A .streamingsector on disk, such as a project's copy under source\\archive."),
  path: z.string().optional().describe("Or the sector's game path; the project's copy under source\\archive wins when there is one."),
  project: z.string().optional().describe("The WolvenKit project's folder; by default the one REDcode has open."),
};

interface SectorRead {
  sector: string;
  /** The file read, or null for the game's copy. */
  file: string | null;
  nodes: SectorNode[];
  changes: Map<string, NodeChange>;
  json: string;
}

/** Where a sector is: a file on disk (a project's copy), or the game's. */
function locateSector(a: { file?: string; path?: string; project?: string }): { sector: string; file: string | null } {
  if (a.file) {
    const file = path.resolve(a.file);
    const m = /^(.*?)[\\/]source[\\/]archive[\\/]/i.exec(file);
    const project = m ? findProject(m[1]) : undefined;
    return { sector: (project && gamePathOf(project, path.normalize(file))) || path.basename(file), file };
  }
  if (!a.path) throw new Error("file or path is required");
  const dir = a.project ?? currentProjectDir();
  const own = dir ? path.join(dir, "source", "archive", ...a.path.split(/[\\/]/)) : undefined;
  return { sector: a.path, file: own && fs.existsSync(own) ? own : null };
}

let lastSector: { key: string; json: string; text: string } | undefined;
/** A sector's nodes as a script sees them, from its CR2W JSON (the last one read is kept while its file is unchanged). */
async function readSector(b: BridgeClient, a: { file?: string; path?: string; project?: string }): Promise<SectorRead> {
  const { sector, file } = locateSector(a);
  const key = file ? `${file}|${fs.statSync(file).mtimeMs}` : `game|${sector.toLowerCase()}`;
  if (lastSector?.key !== key) {
    const dir = path.join(os.tmpdir(), "redcode-mcp");
    fs.mkdirSync(dir, { recursive: true });
    const json = path.join(dir, "sector.json");
    if (file) await b.fileToJson(file, json);
    else await b.toJson(sector, json);
    lastSector = { key, json, text: fs.readFileSync(json, "utf8") };
  }
  const changes = new Map<string, NodeChange>();
  return { sector, file, nodes: sectorNodes(sector, JSON.parse(lastSector.text), changes), changes, json: lastSector.json };
}

/** Writes changes into a project's copy of a sector through a document session, saved. */
async function applyToSector(b: BridgeClient, read: SectorRead, changes: NodeChange[]): Promise<number> {
  if (!read.file) throw new Error(`${read.sector} is the game's copy, which is read-only. Add it to the project first (archive_extract with outFile under the project's source\\archive, at the same game path), then change the copy.`);
  if (!changes.length) return 0;
  const d = await b.openDocument({ file: read.file });
  try {
    await b.patch(d.doc, changes.map(changeToOp));
    await b.saveDocument(d.doc);
  } finally {
    await b.closeDocument(d.doc).catch(() => undefined);
  }
  lastSector = undefined;
  return changes.length;
}

const NodeFacts = "Each node is one node data entry: id (<sector>#<entry>, as REDcode's sector view, ArchiveXL and REDnode name it), entry, type (the node's class), debugName, mesh, resource, appearance, position [x, y, z] in game axes (Z up), streamingDistance.";
const PropertyPaths = `A property's path is dotted, as in WolvenKit's JSON, with "Data" under handles stepped into by itself; "entry.<path>" or "node.<path>" says which side, otherwise the node's own property is taken, then the entry's (streamingDistance, transform and the placing values are the entry's). Names and resource paths read and set as plain text.`;

const compare = (v: unknown, op: string, want: unknown): boolean => {
  if (op === "contains") return String(v ?? "").toLowerCase().includes(String(want).toLowerCase());
  const [x, y] = typeof want === "number" ? [Number(v), want] : [String(v ?? ""), String(want)];
  switch (op) {
    case "<": return x < y;
    case "<=": return x <= y;
    case ">": return x > y;
    case ">=": return x >= y;
    case "!=": return x !== y;
    default: return x === y;
  }
};

tool("sector_nodes", `A .streamingsector's nodes, filtered, a page at a time. ${NodeFacts} Filters add up: type and mesh match a part of the text, where compares properties, box keeps what stands inside it. ${PropertyPaths}`, {
  ...SectorSourceShape,
  type: z.string().optional().describe("A part of the node's class, such as MeshNode."),
  mesh: z.string().optional().describe("A part of the mesh's or resource's path."),
  where: z.array(z.object({ path: z.string(), op: z.enum(["<", "<=", ">", ">=", "==", "!=", "contains"]), value: z.union([z.number(), z.string()]) })).optional().describe('Property tests, such as { path: "streamingDistance", op: "<", value: 45 }.'),
  box: z.object({ min: z.array(z.number()).length(3), max: z.array(z.number()).length(3) }).optional().describe("A box in game axes: nodes whose position is inside."),
  entries: z.array(z.number().int()).optional().describe("Only these node data entries."),
  properties: z.array(z.string()).optional().describe("Property paths to read for each node, returned under properties."),
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(2000).default(200),
}, async (a, b) => {
  const read = await readSector(b, a);
  const only = a.entries ? new Set(a.entries) : undefined;
  const matched = read.nodes.filter((n) => {
    if (only && !only.has(n.entry)) return false;
    if (a.type && !n.type.toLowerCase().includes(a.type.toLowerCase())) return false;
    if (a.mesh && !(n.resource ?? "").toLowerCase().includes(a.mesh.toLowerCase())) return false;
    if (a.box) {
      const p = n.position;
      for (let i = 0; i < 3; i++) if (p[i] < a.box.min[i] || p[i] > a.box.max[i]) return false;
    }
    return (a.where ?? []).every((w) => compare(n.get(w.path), w.op, w.value));
  });
  const page = matched.slice(a.offset, a.offset + a.limit);
  return {
    sector: read.sector,
    file: read.file,
    total: read.nodes.length,
    matched: matched.length,
    offset: a.offset,
    nodes: page.map((n) => ({ ...(n.toJSON() as object), entry: n.entry, debugName: n.debugName, ...(a.properties?.length ? { properties: Object.fromEntries(a.properties.map((p) => [p, n.get(p)])) } : {}) })),
  };
});

tool("sector_node", `One node of a .streamingsector in full: its node and its node data entry as WolvenKit JSON. ${NodeFacts} A collision or proxy node can be very large: read single values with sector_nodes' properties instead.`, {
  ...SectorSourceShape,
  entry: z.number().int().min(0).describe("The node data entry."),
}, async (a, b) => {
  const read = await readSector(b, a);
  const n = read.nodes[a.entry];
  if (!n) throw new Error(`${read.sector} has ${read.nodes.length} node data entries; there is no ${a.entry}`);
  const out = { ...(n.toJSON() as object), entry: n.entry, debugName: n.debugName, nodeIndex: n.nodeIndex, json: n.json };
  const text = JSON.stringify(out, null, 2);
  if (text.length > 400_000) throw new Error(`Node ${a.entry} is ${(text.length / 1e6).toFixed(1)} MB as JSON (a ${n.type}). Read the values needed with sector_nodes' properties.`);
  return text;
});

tool("sector_patch", `Changes values of nodes in a project's copy of a .streamingsector and saves it. Refuses the game's copy: add the sector to the project first. ${PropertyPaths} The project's sector then replaces the game's whole sector, which undoes what other mods change in it, such as EDGEbuilder's ArchiveXL deletions: tell the modder. If the sector is open in REDcode, ask the modder to save or close it there first: REDcode does not reload a file changed outside it.`, {
  ...SectorSourceShape,
  changes: z.array(z.object({ entry: z.number().int().min(0), property: z.string(), value: z.unknown() })).min(1).max(20000),
}, async (a, b) => {
  const read = await readSector(b, a);
  for (const c of a.changes) {
    const n = read.nodes[c.entry];
    if (!n) throw new Error(`No node data entry ${c.entry}`);
    n.set(c.property, c.value);
  }
  const changes = [...read.changes.values()];
  const applied = await applyToSector(b, read, changes);
  return { file: read.file, applied, changes: changes.slice(0, 500).map((c) => describeChange(c)) };
});

// World building through REDbridge's sector.build (REDcode #53): a scene baked into a project, copies of the game's own
// things, and edits of the game's own sectors written for ArchiveXL. sector_find and sector_entries name the game's
// entries the way removals, changes and copies take them (sector.nodes' index, kind and hash).
const GamePlaces = "Places are world places in the game's axes (Z up), in metres; rotations are quaternions [x, y, z, w].";
const EntryRef = "An entry is named by its sector's game path, its index, its kind (the class of the node it places) and, when it has one, its hash, all as sector_entries gives them.";
const Shape = z.object({}).passthrough();

tool("sector_find", `The game's streaming sectors whose box comes within distance of a place, or meets a box, with their level and kind. ${GamePlaces} Bridge 0.12.0.`, {
  point: z.array(z.number()).length(3).optional().describe("A world place [x, y, z]; with distance."),
  distance: z.number().optional().describe("Metres around point (default 50)."),
  box: z.object({ min: z.array(z.number()).length(3), max: z.array(z.number()).length(3) }).optional().describe("A world box, in place of point and distance."),
  levels: z.array(z.number()).optional().describe("Only these levels (0 is the most detailed)."),
  kinds: z.array(z.string()).optional().describe("Only these kinds, such as exterior, interior or quest."),
  limit: z.number().optional().describe("At most this many (default 200)."),
}, async (a, b) => {
  const d = a.distance ?? 50;
  const box = a.box ?? (a.point ? { min: a.point.map((v) => v - d), max: a.point.map((v) => v + d) } : undefined);
  if (!box) throw new Error("Give point (with distance) or box.");
  const r = await b.request<{ sectors: unknown[] }>("sector.find", { box, ...(a.levels ? { levels: a.levels } : {}), ...(a.kinds ? { kinds: a.kinds } : {}) });
  const sectors = r.sectors ?? [];
  const limit = a.limit ?? 200;
  return { total: sectors.length, sectors: sectors.slice(0, limit) };
});

tool("sector_entries", `A streaming sector's node data entries as REDbridge numbers them: index, kind, hash, resource, appearance, transform, the copies of an instanced mesh (instances), a collision node's actors (REDbridge 0.25.0), streaming and hide distances, and the box with bounds. ${EntryRef} These are the numbers sector_build's removals, changes and copies take. ${GamePlaces} Filters add up; a page at a time. Bridge 0.12.0 (actors 0.25.0).`, {
  path: z.string().describe("The sector's game path (base\\worlds\\...\\exterior_-3_-14_2_0.streamingsector), or a project's copy with archive or root."),
  archive: z.string().optional().describe("A mod's .archive to read the sector from."),
  root: z.string().optional().describe("A folder of loose files laid out as game paths (a project's source\\archive) to read it from."),
  kind: z.string().optional().describe("Only entries whose kind contains this, any case (light, instancedMesh, collision, entity...)."),
  resource: z.string().optional().describe("Only entries whose resource contains this, any case."),
  near: z.array(z.number()).length(3).optional().describe("Only entries within within metres of this world place, nearest first."),
  within: z.number().optional().describe("Metres around near (default 10)."),
  indexes: z.array(z.number()).optional().describe("Only these entries."),
  bounds: z.boolean().optional().describe("Each entry's world box too (slower)."),
  offset: z.number().optional(),
  limit: z.number().optional().describe("At most this many (default 100)."),
}, async (a, b) => {
  type Item = { index: number; kind: string; resource?: string | null; transform?: { position?: number[] } };
  const r = await b.request<{ items: Item[]; warnings?: string[] }>("sector.nodes", {
    path: a.path,
    ...(a.bounds ? { bounds: true } : {}),
    ...(a.archive ? { archive: a.archive } : {}),
    ...(a.root ? { root: a.root } : {}),
  });
  let items = r.items ?? [];
  const has = (v: string | null | undefined, part?: string) => !part || (v ?? "").toLowerCase().includes(part.toLowerCase());
  if (a.indexes) {
    const want = new Set(a.indexes);
    items = items.filter((i) => want.has(i.index));
  }
  items = items.filter((i) => has(i.kind, a.kind) && has(i.resource, a.resource));
  if (a.near) {
    const within = a.within ?? 10;
    const at = (i: Item) => {
      const p = i.transform?.position;
      return p ? Math.hypot(p[0] - a.near![0], p[1] - a.near![1], p[2] - a.near![2]) : Infinity;
    };
    items = items.filter((i) => at(i) <= within).sort((x, y) => at(x) - at(y));
  }
  const offset = a.offset ?? 0;
  const limit = a.limit ?? 100;
  return { total: items.length, offset, items: items.slice(offset, offset + limit), ...(r.warnings?.length ? { warnings: r.warnings } : {}) };
});

tool("sector_build", `Bakes an EDGEbuilder scene (format 1) into a REDcode project as a new streaming sector, its block and <name>.archive.xl for ArchiveXL, and writes edits of the game's own sectors into the same .xl. Scene objects have a kind: mesh, entity, light, particle, effect, decal, occluder, collision (props.shapes: boxes, spheres, capsules, under props.preset) or copy (from: { sector, index, kind, hash?, instance? }, a copy of a game entry at the object's transform). A mesh or entity with props.collision "box" gets a collision box fitted to it. removals take a game entry out (an entity with its proxy meshes), or only some copies of an instanced mesh (instances) or actors of a collision node (actors). changes move, turn or scale a game entry, give it another resource, appearance or record, or move single copies or actors. ${EntryRef} ${GamePlaces} Writes only into the project and never the game; the game changes once the project is packed and installed, and then a removal or change applies to every player who installs the mod. Nothing is written when the scene does not validate (the error lists every problem). Answers name, sector, block, xl, nodes, streamingBox, warnings, removed, refused, changed and refusedChanges. Each kind's props and defaults: https://github.com/Edgemodders/REDbridge#scene-kinds. Needs REDbridge 0.25.0 for copies, collision, the new kinds and changes (whole removals: 0.16.0); with an older one a call that uses them is refused and nothing is written.`, {
  project: z.string().describe("The REDcode project's folder (the one with the .cpmodproj)."),
  scene: Shape.optional().describe("The scene inline: { format: 1, name, objects: [{ id, kind, resource?, from?, transform: { position, rotation, scale }, props? }] }."),
  sceneFile: z.string().optional().describe("Or a scene file (.json) on disk."),
  name: z.string().optional().describe("The bake's name (the sector's and the .xl's), default from the scene's name."),
  margin: z.number().optional().describe("Metres added round the streaming box."),
  archive: z.string().optional().describe("A mod's .archive to find resources the game does not have."),
  root: z.string().optional().describe("A folder of loose files laid out as game paths to find resources in."),
  removals: z.array(Shape).optional().describe("[{ sector, index, kind, hash?, proxies?, instances?, actors? }]"),
  changes: z.array(Shape).optional().describe("[{ sector, index, kind, hash?, position?, orientation?, scale?, resource?, appearance?, record?, instances?, actors?, proxies? }]; instances and actors take [{ index, position?, orientation?, scale? }]."),
}, async (a, b) => {
  if (!a.scene && !a.sceneFile && !a.removals?.length && !a.changes?.length) throw new Error("Give a scene (inline or sceneFile), removals or changes.");
  const newer = droppedByOlder(a);
  if (newer.length) {
    const { version } = await b.info();
    if (olderThan(version, SectorBuildVersion)) {
      throw new Error(`Nothing was written: this needs REDbridge ${SectorBuildVersion} or later, and this one is ${version}, which would drop without an error: ${newer.join("; ")}. Update REDbridge (REDcode: Update REDbridge), or leave these out.`);
    }
  }
  const params: Record<string, unknown> = { project: a.project };
  for (const k of ["scene", "sceneFile", "name", "margin", "archive", "root", "removals", "changes"] as const) if (a[k] !== undefined) params[k] = a[k];
  return b.request("sector.build", params);
});

// The world index (REDcode's docs/design/sector-overlaps.md, W2): one SQLite file per game build in
// %LOCALAPPDATA%\Edgemodders\world-index, built by REDcode's Build World Index and shared by every EDGE tool.
const IndexFacts = "The world index is built once per game build by REDcode's command Build World Index (about half an hour) and shared by every EDGE tool; this server only reads it.";
const overlapCache = path.join(process.env.LOCALAPPDATA ?? os.tmpdir(), "REDcode", "mcp-cache", "overlaps");
const gameDirOf = async (b: BridgeClient) => {
  const dir = (await b.info()).gameDir;
  if (!dir) throw new Error("REDbridge has no game folder: set REDCODE_GAME_PATH or REDcode's game folder.");
  return dir;
};
const boxOf = (a: { box?: { min: number[]; max: number[] }; point?: number[]; distance?: number }) => {
  const d = a.distance ?? 25;
  const box = a.box ?? (a.point ? { min: a.point.map((v) => v - d), max: a.point.map((v) => v + d) } : undefined);
  if (!box) throw new Error("Give point (with distance) or box.");
  return box;
};

tool("world_index_status", `Whether this game's world index is there: none, partial (how many sectors read), stale (built for another game build) or complete, with its sectors, things, size and file, and whether a build is running. ${IndexFacts}`, {}, async (_a, b) => {
  const s = world.worldIndexStatus(await gameDirOf(b));
  return { state: s.state, sectors: s.sectors, read: s.read, failed: s.failed, things: s.things, mb: Math.round(s.bytes / 1048576), file: s.file, ...(s.completed ? { completed: s.completed } : {}), ...(s.building ? { building: s.building } : {}), ...(s.staleBecause ? { staleBecause: s.staleBecause } : {}) };
});

tool("world_things", `The game's placed things whose box (or, for an entity, decal, light, particle or device with none, its position) meets a box, across every sector, from the world index: id (<sector>#<entry>), sector, entry, class, role (detail, proxy, helper, unknown), resource and box. ${GamePlaces} ${IndexFacts} A partial or stale index answers only what it holds, and says so.`, {
  point: z.array(z.number()).length(3).optional().describe("A world place [x, y, z]; with distance."),
  distance: z.number().optional().describe("Metres around point (default 25)."),
  box: z.object({ min: z.array(z.number()).length(3), max: z.array(z.number()).length(3) }).optional().describe("A world box, in place of point and distance."),
  roles: z.array(z.enum(["detail", "proxy", "helper", "unknown"])).optional().describe("Only these roles."),
  resource: z.string().optional().describe("Only things whose resource contains this, any case."),
  limit: z.number().optional().describe("At most this many (default 500)."),
}, async (a, b) => {
  const index = world.openWorldIndex(await gameDirOf(b));
  if (!index) throw new Error("This game has no world index yet: run REDcode's Build World Index.");
  try {
    const limit = a.limit ?? 500;
    const cap = 200_000;
    let things = index.findThings({ box: boxOf(a), ...(a.roles ? { roles: a.roles } : {}), limit: cap });
    const capped = things.length >= cap;
    if (a.resource) things = things.filter((t) => (t.resource ?? "").toLowerCase().includes(a.resource!.toLowerCase()));
    const sectors = new Map<string, number>();
    for (const t of things) sectors.set(t.sector, (sectors.get(t.sector) ?? 0) + 1);
    return {
      index: index.status.state,
      ...(index.status.state !== "complete" ? { note: `The index is ${index.status.state}: things in sectors it has not read are missing.` } : {}),
      ...(capped ? { capped: `The box holds more than ${cap.toLocaleString("en-GB")} things: the counts are of the first ${cap.toLocaleString("en-GB")}. Search a smaller box.` } : {}),
      total: things.length,
      shown: Math.min(limit, things.length),
      sectors: [...sectors.entries()].map(([sector, n]) => ({ sector, things: n })),
      things: things.slice(0, limit),
    };
  } finally {
    index.close();
  }
});

tool("world_copies", `Every place a mesh (or another file sectors place: an .ent, a decal's .mi, a particle) stands in the whole game, from the world index: the sectors, each with its copies, its node data entries and their places. Nearest first with point or from, else most copies first. The project's own sectors stand in place of the game's. A mesh inside an entity (a door, a character) is not a sector's and is not listed. ${GamePlaces} ${IndexFacts} A partial or stale index answers only what it holds, and says so.`, {
  resource: z.string().describe("The file's game path, such as base\\environment\\...\\name.mesh."),
  point: z.array(z.number()).length(3).optional().describe("A world place [x, y, z]: nearest first from it."),
  from: z.object({ sector: z.string(), entry: z.number(), copy: z.number().optional() }).optional().describe("Or one of its copies, by its sector and node data entry (and copy of an instanced mesh)."),
  project: z.string().optional().describe("The WolvenKit project's folder; by default the one REDcode has open."),
  limit: z.number().optional().describe("At most this many sectors (default 50)."),
  places: z.number().optional().describe("At most this many places for each sector (default 20)."),
}, async (a, b) => {
  const gameDir = await gameDirOf(b);
  const status = world.worldIndexStatus(gameDir);
  await world.prepareCopies(status);
  const index = world.openWorldIndex(gameDir, undefined, status);
  if (!index) throw new Error("This game has no world index yet: run REDcode's Build World Index.");
  try {
    const dir = a.project ?? currentProjectDir();
    const root = dir ? path.join(dir, "source", "archive") : undefined;
    const own = root && fs.existsSync(root) ? (fs.readdirSync(root, { recursive: true }) as string[]).filter((f) => /\.streamingsector$/i.test(f)).map((f) => ({ path: f.split(/[\\/]/).join("\\").toLowerCase(), root })) : [];
    const found = await world.findCopies(b, { resource: a.resource, index, own, ...(a.point ? { near: a.point } : {}), ...(a.from ? { from: a.from } : {}) });
    const limit = a.limit ?? 50;
    const most = a.places ?? 20;
    return {
      index: status.state,
      ...(status.state !== "complete" ? { note: `The index is ${status.state}${status.staleBecause ? ` (${status.staleBecause})` : ""}: copies in sectors it has not read are missing.` } : {}),
      resource: found.resource,
      copies: found.count,
      roles: found.roles,
      sectorsWithIt: found.sectors.length,
      shown: Math.min(limit, found.sectors.length),
      ...(found.failed.length ? { projectSectorsNotRead: found.failed } : {}),
      sectors: found.sectors.slice(0, limit).map((s) => {
        const all = s.things.flatMap((t) => t.places.map((at, i) => ({ entry: t.entry, ...(t.group ? { copy: i } : {}), class: t.class, ...(t.role !== "detail" ? { role: t.role } : {}), at })));
        return { sector: s.sector, ...(s.kind ? { kind: s.kind, level: s.level } : {}), ...(s.own ? { projects: true } : {}), copies: s.count, ...(s.distance !== undefined ? { metres: Math.round(s.distance * 10) / 10 } : {}), places: all.slice(0, most), ...(all.length > most ? { more: all.length - most } : {}) };
      }),
    };
  } finally {
    index.close();
  }
});

tool("sector_overlaps", `The sectors whose things reach into a sector (or a box), as REDcode's Overlaps tab finds them: each with its group (neighbours, levels, interiors, exteriors, other, global), how many of its things meet the sector's things, and the first matches (Why). From the world index when it is complete (${IndexFacts}); otherwise each nearby sector is read as it goes, which takes a minute or more the first time. ${GamePlaces}`, {
  sector: z.string().describe("The sector's game path (base\\worlds\\...\\exterior_-22_7_0_0.streamingsector)."),
  margin: z.number().optional().describe("Metres each footprint box grows by (Nearby). 0 by default."),
  helpers: z.boolean().optional().describe("Helpers (occluders, collision, areas) take part. Off by default."),
  proxies: z.boolean().optional().describe("Proxies take part. Off by default."),
  area: z.object({ min: z.array(z.number()).length(3), max: z.array(z.number()).length(3) }).optional().describe("Search this world box instead of the sector's footprint (Area)."),
  matches: z.number().optional().describe("How many matches each sector lists (default 5)."),
}, async (a, b) => {
  const gameDir = await gameDirOf(b);
  const status = world.worldIndexStatus(gameDir);
  const index = status.state === "complete" ? world.openWorldIndex(gameDir) : undefined;
  let query: unknown;
  try {
    const layers = await world.findOverlaps(b, a.sector, {
      cacheDir: overlapCache,
      ...(index ? { index } : {}),
      margin: a.margin ?? 0,
      helpers: !!a.helpers,
      proxies: !!a.proxies,
      area: a.area ?? null,
      matchLimit: a.matches ?? 5,
      onQuery: (q) => (query = q),
    });
    return {
      via: index ? "the world index" : `reading each sector (the index is ${status.state})`,
      query,
      layers: layers.map(({ entries, ...l }) => ({ ...l, entries: entries.length })),
    };
  } finally {
    index?.close();
  }
});

/** The examples shipped beside the server (dist/scripts), and the modder's and the project's own. */
function scriptPlaces(project?: string): { place: ScriptPlace; dir: string }[] {
  const dir = project ?? currentProjectDir();
  return [...(dir ? [{ place: "project" as const, dir: projectScriptsDir(dir) }] : []), { place: "mine", dir: myScriptsDir() }, { place: "example", dir: path.join(__dirname, "scripts") }];
}

tool("script_list", "The modder's sector scripts, as REDcode's Scripts menu lists them: the project's own (.redcode\\scripts), the modder's own (%APPDATA%\\Edgemodders\\redcode\\scripts) and REDcode's examples. Each is an .mjs file whose default export has a name and visit(node, ctx) or run(ctx).", {
  project: z.string().optional().describe("The WolvenKit project's folder; by default the one REDcode has open."),
}, async (a) => listScripts(scriptPlaces(a.project)).map((s) => ({ name: s.name, description: s.description, place: s.place, file: s.file })));

/** A listed script by its name or its file. */
const findScript = (list: ScriptInfo[], script: string) =>
  list.find((x) => x.file.toLowerCase() === path.resolve(script).toLowerCase()) ?? list.find((x) => x.name.toLowerCase() === script.toLowerCase());

tool("script_read", "The text of one of the modder's sector scripts (script_list), to learn from an example or to change a script: write the changed text back with script_write.", {
  script: z.string().describe("The script's name, as script_list gives it, or its .mjs file."),
  project: z.string().optional().describe("The WolvenKit project's folder; by default the one REDcode has open."),
}, async (a) => {
  const list = listScripts(scriptPlaces(a.project));
  const s = findScript(list, a.script);
  if (!s) throw new Error(`No script ${a.script}. script_list names them: ${list.map((x) => x.name).join(", ")}`);
  return fs.readFileSync(s.file, "utf8");
});

tool("script_write", `Writes a new sector script, or replaces one, where REDcode's Scripts menu lists it at once (the Scripts button in a sector's 3D view) and script_run runs it. ${ScriptApi} The text is parsed, not run: try it with script_run without apply. The file is named after the script's name. In REDcode the modder is shown a script that has not run there before and asked before its first run. script_read on an example shows a whole script.`, {
  source: z.string().describe("The script's whole text."),
  place: z.enum(["project", "mine"]).optional().describe("project: the project's .redcode\\scripts, which travels with the project and is never packed. mine: the modder's own scripts, offered in every project. By default the project's when there is one."),
  overwrite: z.boolean().default(false).describe("Replace a script of the same name in that place."),
  project: z.string().optional().describe("The WolvenKit project's folder; by default the one REDcode has open."),
}, async (a) => {
  const project = a.project ?? currentProjectDir();
  const place = a.place ?? (project ? "project" : "mine");
  if (place === "project" && !project) throw new Error("No project: pass project, open one in REDcode, or use place: mine");
  const s = writeScript(place === "project" ? projectScriptsDir(project!) : myScriptsDir(), place, a.source, a.overwrite);
  return { name: s.name, description: s.description, place: s.place, file: s.file, replaced: s.replaced };
});

tool("script_run", `Runs one of the modder's sector scripts (script_list) on a .streamingsector, in its own process, and returns what it selected and the changes it would make. Changes are written only with apply: true, and only to a project's copy, as sector_patch does. game.read works; tools.call and agent.request work only in REDcode. A script runs as the modder: run only scripts the modder knows, or one written with script_write for what the modder asked.`, {
  ...SectorSourceShape,
  script: z.string().describe("The script's name, as script_list gives it, or its .mjs file."),
  entries: z.array(z.number().int()).optional().describe("Run on these node data entries only, as Run on Selection does."),
  apply: z.boolean().default(false).describe("Write its changes to the project's copy and save it."),
}, async (a, b) => {
  const list = listScripts(scriptPlaces(a.project));
  const s = findScript(list, a.script);
  if (!s && !(path.isAbsolute(a.script) && fs.existsSync(a.script))) throw new Error(`No script ${a.script}. script_list names them: ${list.map((x) => x.name).join(", ")}`);
  const file = s?.file ?? a.script;
  const read = await readSector(b, a);
  const logs: string[] = [];
  const result = await runScript({
    runner: path.join(__dirname, "scriptRunner.cjs"),
    script: file,
    sector: read.sector,
    json: read.json,
    only: a.entries,
    onLog: (line) => logs.push(line),
    onCall: async (method, params) => {
      if (method !== "read") throw new Error(`${method} works only when the script runs in REDcode`);
      const p = String((params as { path?: string }).path ?? "");
      const own = locateSector({ path: p, project: a.project });
      const r = own.file ? await b.fileToJson(own.file) : await b.toJson(p);
      return r.json;
    },
  }).result;
  const applied = a.apply ? await applyToSector(b, read, result.changes) : 0;
  return {
    script: s?.name ?? path.basename(file),
    sector: read.sector,
    file: read.file,
    visited: result.visited,
    total: result.total,
    selected: result.selected,
    changes: result.changes.length,
    changeList: result.changes.slice(0, 500).map((c) => describeChange(c)),
    applied,
    log: logs.slice(0, 200),
    ms: result.ms,
  };
});

// ---- an assistant draws in the sector view (REDcode #35, P5) ----

const Spot = z.union([z.array(z.number()).length(3), z.object({ x: z.number(), y: z.number(), z: z.number() })]);
const OverlayItemSchema = z.object({
  kind: z.enum(["point", "box", "volume", "frustum", "mesh"]),
  id: z.string().optional().describe("Unique in the overlay; its number in the list when not given."),
  label: z.string().optional().describe("Drawn beside it, at the same size from any distance."),
  colour: z.string().optional().describe("#rrggbb; the overlay's when not given."),
  position: Spot.optional().describe("Where a point, a camera or a mesh stands, or a box's middle. All but a volume have one."),
  yaw: z.number().optional().describe("Degrees: 0 looks along +Y and it grows counterclockwise from above. A point then has an arrow; a frustum needs one."),
  rotation: z.array(z.number()).length(4).optional().describe("For a box or a mesh, a full turn [x, y, z, w] in place of yaw, as sector_entries gives it."),
  shape: z.enum(["pin", "ring"]).optional().describe("A point: a pin, or a ring on the ground. A pin when not given."),
  size: Spot.optional().describe("A box: its whole length along its own X, Y and Z."),
  outline: z.array(Spot).optional().describe("A volume: its floor, corner by corner, 3 to 256, not closed."),
  height: z.number().optional().describe("A volume: how far up it goes."),
  pitch: z.number().optional().describe("A frustum: degrees, up is positive."),
  roll: z.number().optional(),
  fov: z.number().optional().describe("A frustum: degrees from the top to the bottom of the picture."),
  aspect: z.number().optional(),
  length: z.number().optional().describe("A frustum: how far it is drawn, in metres."),
  mesh: z.string().optional().describe("A mesh: its game path, or a .mesh or .glb on disk."),
  appearance: z.string().optional(),
  scale: z.union([z.number(), Spot]).optional(),
});

tool("sector_overlay_set", `Draws over a sector in REDcode's 3D sector view, for the modder to see: places, boxes, areas with walls, what a camera sees and whole meshes (items), the sector's own things ghosted, hidden or highlighted (nodes), and other materials on every copy of a mesh (meshes). Use it to show where something is or would stand before anything is written, or which things you mean. It is a look only: no file and no sector changes. It needs REDcode running in VS Code; the sector's tab opens, or comes forward, and the camera goes to the overlay. The modder sees it under Assistant in the view's Tools tab, where they can hide it or take it away; it is gone when the tab is closed. The same id again draws it anew. The answer's problems say what could not be drawn or found, and are left out while the sector is still loading. ${GamePlaces} Needs a REDcode later than 0.10.20.`, {
  title: z.string().describe("Its line in the Tools tab, in the modder's words, such as Where the lamps would stand."),
  id: z.string().optional().describe("The overlay's id; its title when not given."),
  sector: z.string().optional().describe("The sector to draw over: its game path, or a project's copy on disk. Left out, the sector with the most things round position, or round the overlay's own first place."),
  position: Spot.optional().describe("In place of sector: a world place."),
  colour: z.string().optional().describe("#rrggbb for what names none of its own."),
  items: z.array(OverlayItemSchema).max(20000).optional(),
  nodes: z.array(z.object({
    entry: z.number().int().min(0).describe("The node data entry: index in sector_entries, entry in sector_nodes."),
    look: z.enum(["highlight", "ghost", "hide"]),
    copy: z.number().int().min(0).optional().describe("One copy of an instanced mesh; all of them when not given."),
    sector: z.string().optional().describe("Its sector's game path, when it is not the one opened."),
    colour: z.string().optional(),
    mesh: z.string().optional().describe("Only while the entry still draws this mesh: its number can name another thing in another version of the sector."),
  })).max(20000).optional(),
  meshes: z.array(z.object({
    mesh: z.string().describe("The mesh's game path."),
    appearance: z.string().optional().describe("Only the copies in this appearance."),
    file: z.string().optional().describe("A changed copy on disk, at its game path in a project: every copy in the view wears its materials."),
    wears: z.string().optional().describe("The appearance they all wear."),
  })).max(64).optional(),
  show: z.boolean().optional().describe("False draws without moving the modder's camera, when the sector is open already. Default true."),
}, async (a) => askOverlay(readOverlayAsk(a)));

tool("sector_overlay_clear", "Takes away what sector_overlay_set drew, in every REDcode window: one overlay by its id, or all of them. Only an assistant's own overlays, never the modder's work or another tool's. Do it when what was shown is settled. Answers which went.", {
  id: z.string().optional().describe("The overlay's id; all of them when not given."),
  sector: z.string().optional().describe("Only in this sector's view: its game path, or its file."),
}, async (a) => ({ cleared: await askClear(a) }));

const requestsDir = (project?: string) => {
  const dir = project ?? currentProjectDir();
  if (!dir) throw new Error("No project: pass project, or open one in REDcode");
  return path.join(dir, ".redcode", "requests");
};

tool("request_get", "The requests a sector script made for an assistant (agent.request in REDcode): without id, the list; with id, the request in full, with its text, the sector and the nodes it names. Do the work it asks with the sector_* tools, then call request_done.", {
  id: z.number().int().min(1).optional(),
  project: z.string().optional().describe("The WolvenKit project's folder; by default the one REDcode has open."),
}, async (a) => {
  const dir = requestsDir(a.project);
  if (a.id !== undefined) {
    const file = path.join(dir, `${a.id}.json`);
    if (!fs.existsSync(file)) throw new Error(`No request ${a.id} in ${dir}`);
    return fs.readFileSync(file, "utf8");
  }
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => /^\d+\.json$/.test(n)) : [];
  return files
    .map((n) => JSON.parse(fs.readFileSync(path.join(dir, n), "utf8")) as { id: number; state: string; text: string; sector: string; created: string; nodes?: unknown[] })
    .sort((x, y) => y.id - x.id)
    .map((r) => ({ id: r.id, state: r.state, text: r.text, sector: r.sector, created: r.created, nodes: r.nodes?.length ?? 0 }));
});

tool("request_done", "Marks a sector script's request as done, with a short note of what was done, which REDcode's modder reads.", {
  id: z.number().int().min(1),
  note: z.string().optional(),
  project: z.string().optional(),
}, async (a) => {
  const file = path.join(requestsDir(a.project), `${a.id}.json`);
  if (!fs.existsSync(file)) throw new Error(`No request ${a.id}`);
  const r = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
  Object.assign(r, { state: "done", done: new Date().toISOString(), ...(a.note ? { note: a.note } : {}) });
  fs.writeFileSync(file, JSON.stringify(r, null, 2) + "\n");
  return { id: a.id, state: "done" };
});

// ---- start ------------------------------------------------------------------------------------

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  log(`redcode-mcp ${Version} ready (bridge ${config.exe})`);
  const stop = () => {
    bridge?.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  process.stdin.on("close", stop);
}

main().catch((e) => {
  log(`fatal: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
