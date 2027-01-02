// REDcode: owns the bridge process for this VS Code window, the project, and the views.

import { spawn, type ChildProcess } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { answerFree, askFree, freeText } from "./bridgeRest";
import { answerOverlays } from "./sectorAsk";
import { AssetBrowser, type AssetNode, type AssetRow } from "./assetBrowser";
import { searchGameFiles as showGameSearch } from "./gameSearch";
import { showViewInput } from "./viewInputBox";
import { ItemIndex } from "./itemSearch";
import { newFile } from "./newFileCommand";
import { sectorCopies, type SectorCopies } from "./sectorCopiesCommand";
import { worldIndexCommand } from "./worldIndexCommand";
import { findCopiesCommand, type CopiesAsk } from "./worldCopies";
import { madeClipOf } from "./library";
import { addClipToLibrary, addToLibrary, libraryChanged, libraryRoot } from "./libraryCommand";
import { registerLibraryView, type LibraryTree } from "./libraryView";
import { BridgeClient } from "./bridgeClient";
import {
  checkDotnetRuntime,
  clearUpdateMarker,
  DotnetDownloadUrl,
  DotnetInstallCommand,
  findCheckout,
  installRelease,
  latestRelease,
  managedDir,
  processesUsing,
  stopProcesses,
  updateCheckout,
  updateInProgress,
  waitForUpdate,
  writeUpdateMarker,
} from "./bridgeUpdater";
import { registerSectorGame } from "./sectorGame";
import { connectAssistant, refreshAssistantServer, registerWithEditor } from "./connectAssistant";
import { type AnimationState, Cr2wEditorProvider, Cr2wPropertiesView, Cr2wViewType, cr2wViewTypeFor, opensInCr2wEditor } from "./cr2wEditor";
import { GameFileSystem, gamePathOfUri, gameUri } from "./gameFs";
import { compareJson, formatDifference, type JsonComparison } from "./jsonDiff";
import { askRedmod } from "./redmodAsk";
import { gameEnv, installDirect, launchTarget, planInstall, readRecord, recordSwapped, uninstallDirect, uninstallHot } from "./install";
import { pauseGameTab, registerGameView } from "./gameView";
import { openTab } from "./openTab";
import { claimsForFile, fileArg, type FileClaim } from "./opens";
import { heldBack } from "./held";
import { callArchivesReload, installedNote, looseNote, looseNotInGame, readEditorChannel, readRednodeMcp, summarize, swapThroughChannel, type ChannelMiss, type ReloadResult } from "./hotSwap";
import { isSoundWav, sourceFolderOf, targetsUnder } from "./modkit";
import { MeshViewer } from "./meshViewer";
import { AudioPlayer, AudioViewType, SoundsViewType } from "./audioPlayer";
import { GameSoundIndex } from "./audio";
import { packProject, packWarnings, projectAt, walk, type PackSummary } from "./pack";
import { findEDGEdeck, runningEDGEdeck, type DeployResult } from "./edgedeck";
import { findGames, isGameFolder, steamPath } from "./gameFinder";
import { writeBlenderAnimScript, findBlender, writeBlenderScript } from "./blender";
import { TweakClaims, TweakDb, TweakHover, TweakTree, type TweakNode } from "./tweakView";
import { AdView } from "./adView";
import { PerkTreesView } from "./perkTreesView";
import { StartupView } from "./startupView";
import { ThemeView } from "./themeView";
import { TweakRecordPanel } from "./tweakRecordPanel";
import { LocHover, LocTree, locKeyOf, locLanguage, locTextOf, type LocNode } from "./locView";
import type { LocEntry } from "./types";
import { createApi, projectRef, type AnimationOptions, type ImportResult, type ModelOptions, type PackApiOptions, type REDcodeApi } from "./api";
import { callerExtension, checkPartActions, PartActionRegistry } from "./partActions";
import { checkRow, checkSection, ModelSessions } from "./modelSection";
import { registerRemove } from "./sectorRemoveUi";
import { SectorTools } from "./sectorTools";
import { openWorldIndex, sectorAt, type WorldIndex } from "../../../packages/world-view/src/host";
import { publishProject, syncRednodePackage, withdrawProject } from "./rednodeService";
import { registerKeys, type KeysApi } from "./keysView";
import { registerWiki } from "./wiki";
import { registerAnimCommands } from "./animCommands";
import { registerLipSync, type LipSync } from "./lipsync";
import { uthanaKeyFor } from "./animMake";
import { shortType, tweakYaml, type TweakMode } from "./tweakYaml";
import { createProject, findProject, gamePathOf, ProjectFolders, projectPathFor, type ProjectInfo } from "./project";
import { ProjectExplorer, type ProjectNode, type ProjectRow } from "./projectExplorer";
import { isGameTexture, isTexture, TextureViewer, textureViewTypeFor } from "./textureViewer";
import type { BridgeInfo, GameFileInfo, MeshImport, SoundImportResult, TextureSetup } from "./types";

/**
 * The oldest REDbridge this extension works with, from redcode.minBridgeVersion in package.json. The
 * CR2W editor needs the document session methods (0.5.0), textures the right way up (0.5.1), Pack
 * needs project.pack (0.6.1), Export and Import need project.export, project.import and
 * texture.imageToPng (0.7.0), the sound list's names sound.events (0.7.2) and TweakDB tweakdb.* (0.8.0).
 * An older bridge is refused with Update REDbridge offered, and scripts/check-bridge-release.mjs stops
 * a REDcode release until a REDbridge release this new is on GitHub for Update to fetch.
 */
const MinBridgeVersion: string = (require("../package.json") as { redcode: { minBridgeVersion: string } }).redcode.minBridgeVersion;

let bridge: BridgeClient | undefined;
let project: ProjectInfo | undefined;
let status: vscode.StatusBarItem;
let log: vscode.OutputChannel;
/** Clothing items by in-game name, for Search game files (issue #28). */
const itemIndex = new ItemIndex();
/** The 3D view for .glb and .gltf files, and REDcodeApi.openModel's titled tabs (REDcode issue #29). */
let meshViewer: MeshViewer;
/** The actions tools give a model's parts through openModel, and onPartAction's listeners (REDcode issue #57). */
const partActions = new PartActionRegistry();
/** Other tools in the sector view, by REDcodeApi.sectorView (REDcode issue #35). */
let sectorTools: SectorTools;
/** Who opened each model with openModel, and the sections and materials tools set on it (REDcode issue #62). */
const modelSessions = new ModelSessions();
let storage: vscode.Uri;
let restartTimer: NodeJS.Timeout | undefined;
let assets: AssetBrowser;
let explorer: ProjectExplorer;
let projectView: vscode.TreeView<ProjectRow>;
/** The Library view (REDcode issue #23). */
let libraryTree: LibraryTree;
let assetsView: vscode.TreeView<AssetRow>;
let tweakDb: TweakDb;
let tweakTree: TweakTree;
/** The records other tools open, from their package.json (REDcode issue #22). */
let tweakClaims: TweakClaims;
let tweakPanel: TweakRecordPanel;
let locTree: LocTree;
/** The Keys view and REDcodeApi.keys (REDcode issue #33). */
let keys: { api: KeysApi; refresh: () => void } | undefined;
/** The Lip Sync editor (docs/design/lipsync.md), once activate() has registered it. */
let lipSync: LipSync | undefined;
/** The project's sectors copied from another build of the game (docs/design/sector-tools.md), once activate() has made it. */
let oldSectors: SectorCopies | undefined;
/** Fires when the open project changes, for REDcodeApi.onDidChangeProject. */
const projectChanged = new vscode.EventEmitter<ProjectInfo | undefined>();
let textures: TextureViewer;
let cr2wEditor: Cr2wEditorProvider;
let watcher: vscode.FileSystemWatcher | undefined;
/** The last bridge.info from the running bridge, for version comparisons. */
let lastInfo: BridgeInfo | undefined;
/** True while Update REDbridge owns the bridge process, so a settings change does not restart it underneath. */
let updating = false;
/** Prompts shown once per session. */
let offeredInstall = false;
/** When REDbridge was last started again by itself after it stopped: once a minute at most, then it asks. */
let lastAutoRestart = 0;
let offeredUpdate = false;
let offeredDotnet = false;
/** Set in deactivate, so work that started at activation does not prompt in a closing window. */
let deactivated = false;
/** The extension's folder, which holds the REDnode package (rednode/redcode). */
let extensionDir: string;
/** The extension's global state, for prompts a player can turn off. */
let globalStore: vscode.Memento | undefined;
/** New Project's hint about Workspace Trust is off (REDcode issue #32). */
const TrustHintKey = "redcode.newProjectTrustHintOff";

/** REDcode's API for other extensions (src/api.ts, docs/api.md); undefined when REDcode did not start. */
export function activate(context: vscode.ExtensionContext): REDcodeApi | undefined {
  log = vscode.window.createOutputChannel("REDcode");
  // REDcode was edgemodders.redcode-core until 0.6.0 and edgemodders.redcode until 0.8.1 (the
  // Marketplace refused that name, taken by another publisher). With an old one loaded beside this
  // one, it holds the view, editor and setting ids, and this one would fail halfway with "already
  // registered" errors.
  const old = [
    { id: "edgemodders.redcode-core", name: "REDcode Core" },
    { id: "edgemodders.redcode", name: "REDcode (edgemodders.redcode, before 0.8.2)" },
  ].find((o) => o.id !== context.extension.id && vscode.extensions.getExtension(o.id));
  if (old) {
    log.appendLine(`${old.name}, an old id of this extension (${old.id}), is still installed or still loaded. Uninstall it and reload the window.`);
    void vscode.window
      .showErrorMessage(`REDcode: the old ${old.name} extension is still installed or loaded, and the two cannot run together. Uninstall it, then reload the window.`, "Show It", "Reload Window")
      .then((pick) => {
        if (pick === "Show It") void vscode.commands.executeCommand("workbench.extensions.search", `@installed ${old.id}`);
        else if (pick === "Reload Window") void vscode.commands.executeCommand("workbench.action.reloadWindow");
      });
    return undefined;
  }
  status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
  status.command = "redcode.showLog";
  status.show();
  // Run Game from anywhere in the editor (the owner asked, 2026-12-14), beside the bridge's item; redcode.statusBar.runGame hides it.
  const runGameItem = vscode.window.createStatusBarItem("redcode.runGame", vscode.StatusBarAlignment.Left, 49);
  runGameItem.name = "REDcode: Run Game";
  runGameItem.text = "$(play) Run Game";
  runGameItem.tooltip = "Start Cyberpunk 2077 (REDcode: Run Game)";
  runGameItem.command = "redcode.runGame";
  const showRunGame = () => {
    if (vscode.workspace.getConfiguration("redcode").get<boolean>("statusBar.runGame", true)) runGameItem.show();
    else runGameItem.hide();
  };
  showRunGame();
  context.subscriptions.push(
    runGameItem,
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("redcode.statusBar.runGame")) showRunGame();
    }),
  );
  storage = context.globalStorageUri;
  extensionDir = context.extensionPath;
  globalStore = context.globalState;

  tweakDb = new TweakDb(() => bridge);
  tweakClaims = new TweakClaims(tweakDb, (line) => log.appendLine(line));
  assets = new AssetBrowser(() => bridge, itemIndex, (line) => log.appendLine(line), () => tweakClaims.files);
  showClaimedKinds();
  tweakTree = new TweakTree(tweakDb, tweakClaims);
  locTree = new LocTree(() => bridge, () => project?.dir);
  tweakPanel = new TweakRecordPanel(context.extensionUri, tweakDb, tweakClaims, log, (gamePath) => void openGameFileByPath(gamePath));
  const held = heldBack(context.extension.packageJSON, context.extensionMode === vscode.ExtensionMode.Development, process.env);
  const editorTab = (folder: string) => ({ extensionUri: context.extensionUri, bridge: () => bridge, project: () => project, projectChanged: projectChanged.event, cache: path.join(storage.fsPath, folder), log, held });
  const perkTrees = new PerkTreesView(editorTab("perks"));
  const startupEditor = new StartupView(editorTab("startup"));
  const themeEditor = new ThemeView(editorTab("theme"));
  const adEditor = new AdView(editorTab("ads"), (gamePath) => void openGameFileByPath(gamePath), (sector, select) => openSectorInEditor(sector, { select }));
  explorer = new ProjectExplorer(() => project, context.workspaceState);
  textures = new TextureViewer(() => bridge, storage, log);
  const cr2w = new Cr2wEditorProvider(
    context,
    () => bridge,
    log,
    textures,
    (file) => void withBridge((b) => openProjectFileAsJson(b, { kind: "file", file })),
    (gamePath) => void withBridge((b) => openJsonOf(b, gamePath)),
  );
  cr2wEditor = cr2w;
  cr2w.partActions = partActions;
  cr2w.sectorTools = sectorTools = new SectorTools(openSectorInEditor, (line) => log.appendLine(line), async ({ x, y, z }) => {
    const b = bridge;
    if (!b?.running) throw new Error("The REDbridge process is not running");
    const gameDir = (await b.info()).gameDir;
    let index: WorldIndex | undefined;
    try {
      index = gameDir ? openWorldIndex(gameDir) : undefined;
    } catch (e) {
      log.appendLine(`sector view: world index not used: ${e instanceof Error ? e.message : String(e)}`);
    }
    try {
      const found = await sectorAt(b, [x, y, z], { index });
      log.appendLine(`sector view: a tool asks for ${x}, ${y}, ${z}: ${found ? `${found.sector}, ${found.things} thing(s) there` : "no sector has anything there"}${index ? "" : " (no world index: the nearest sectors were read)"}`);
      return found?.sector;
    } finally {
      index?.close();
    }
  });
  const gameFs = new GameFileSystem(() => bridge, path.join(storage.fsPath, "cache"));
  libraryTree = registerLibraryView(
    context,
    {
      project: () => (project ? { name: project.name, dir: project.dir } : undefined),
      openFile: (file) => openFileInEditor(file),
      projectChanged: async (select) => {
        explorer.refresh();
        if (select) await revealInProject(select);
      },
      log: (line) => log.appendLine(line),
    },
    () => libraryRoot(lastInfo?.gameDir ?? null),
  );

  context.subscriptions.push(
    log,
    status,
    gameFs.register(),
    vscode.commands.registerCommand("redcode.openAssetInEditor", (node: AssetNode) => openAssetInEditor(node)),
    vscode.commands.registerCommand("redcode.openFileIn", (node?: AssetNode) => openFileIn(node)),
    (assetsView = assets.view = vscode.window.createTreeView("redcode.assets", { treeDataProvider: assets, showCollapseAll: true })),
    assets.followOpen(assetsView),
    (projectView = explorer.view = vscode.window.createTreeView("redcode.project", { treeDataProvider: explorer, showCollapseAll: true })),
    // The folders left open come back open after a reload (VS Code keeps no tree state for an extension's view).
    projectView.onDidExpandElement((e) => explorer.remember(e.element, true)),
    projectView.onDidCollapseElement((e) => explorer.remember(e.element, false)),
    textures.register(),
    cr2w.register(),
    new Cr2wPropertiesView(cr2w).register(),
    new Cr2wPropertiesView(cr2w, Cr2wPropertiesView.treeViewType, "tree").register(),
    (meshViewer = new MeshViewer(context.extensionUri, log, context.workspaceState, partActions, modelSessions, (file, opener) => void tellRestored(file, opener))).register(),
    new AudioPlayer(context.extensionUri, path.join(storage.fsPath, "cache", "audio"), () => bridge, log, () => (project ? replaceSoundWithWav : undefined), () => lipSync, (file) => (project ? gamePathOf(project, file) : undefined)).register(),
    (tweakTree.view = vscode.window.createTreeView("redcode.tweakdb", { treeDataProvider: tweakTree, showCollapseAll: true })),
    tweakTree.followOpen(tweakTree.view),
    vscode.languages.registerHoverProvider([{ language: "yaml" }, { language: "tweak" }], new TweakHover(tweakDb)),
    perkTrees.register(),
    startupEditor.register(),
    themeEditor.register(),
    adEditor.register(),
    vscode.commands.registerCommand("redcode.openStartupEditor", () => startupEditor.show()),
    vscode.commands.registerCommand("redcode.openThemeEditor", () => themeEditor.show()),
    vscode.commands.registerCommand("redcode.openAdEditor", () => adEditor.show()),
    vscode.commands.registerCommand("redcode.showAdHere", (at?: { sector: string; entry: number }) => (at ? adEditor.showOn(at) : adEditor.show())),
    vscode.commands.registerCommand("redcode.openPerkTrees", () => perkTrees.show()),
    vscode.commands.registerCommand("redcode.openTweakRecord", (arg?: string | TweakNode) => openTweakRecord(arg)),
    vscode.commands.registerCommand("redcode.openTweakRecordIn", (arg?: string | TweakNode) => openTweakRecordIn(arg)),
    // A tool installed or removed may claim records or files, or stop claiming them.
    vscode.extensions.onDidChange(() => {
      tweakClaims.reload();
      showClaimedKinds();
      tweakTree.refresh();
      assets.refresh();
    }),
    vscode.commands.registerCommand("redcode.newTweakFromRecord", (arg?: string | TweakNode) => newTweakFromRecord(arg)),
    vscode.commands.registerCommand("redcode.copyTweakPath", (node?: TweakNode) => node?.kind === "record" && copyText(node.ref.path ?? node.ref.id)),
    ...tweakTree.commands(),
    (locTree.view = vscode.window.createTreeView("redcode.lockeys", { treeDataProvider: locTree })),
    vscode.languages.registerHoverProvider(
      ["yaml", "tweak", "json", "jsonc", "lua", "redscript"].map((language) => ({ language })),
      new LocHover(() => bridge, () => project?.dir),
    ),
    vscode.commands.registerCommand("redcode.searchLocKeys", (query?: string) => withBridge(() => searchLocKeys(typeof query === "string" ? query : undefined))),
    // The filled magnifier the title bar shows while a search is on, as Game Assets has too.
    vscode.commands.registerCommand("redcode.searchLocKeysOn", () => withBridge(() => searchLocKeys())),
    vscode.commands.registerCommand("redcode.clearLocKeySearch", () => locTree.search("")),
    vscode.commands.registerCommand("redcode.clearLocKeySearchFromPalette", () => locTree.search("")),
    ...locTree.commands(),
    vscode.commands.registerCommand("redcode.locKeyLanguage", () => withBridge(pickLocLanguage)),
    vscode.commands.registerCommand("redcode.copyLocKey", (node?: LocNode) => node?.kind === "entry" && copyText(locKeyOf(node.entry))),
    vscode.commands.registerCommand("redcode.copyLocText", (node?: LocNode) => node?.kind === "entry" && copyText(locTextOf(node.entry))),
    vscode.commands.registerCommand("redcode.openLocEntry", (node?: LocNode) => node?.kind === "entry" && withBridge(() => openLocEntry(node.entry))),
    vscode.commands.registerCommand("redcode.addLocKeyToProject", (node?: LocNode) => node?.kind === "entry" && withBridge((b) => addLocKeyToProject(b, node.entry))),
    cr2w.onDidSave(() => void locTree.rerun().catch(() => undefined)),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("redcode.loc.language")) void locTree.rerun().catch(() => undefined);
    }),
    vscode.commands.registerCommand("redcode.browseSounds", () => withBridge(async () => void (await openTab(gameUri(GameSoundIndex), SoundsViewType)))),
    vscode.commands.registerCommand("redcode.openTexture", (node: AssetNode) => withBridge((b) => openTexture(b, node))),
    vscode.commands.registerCommand("redcode.openGameFileAsJson", () => withBridge(openGameFileAsJson)),
    // Search... on Game Assets; the palette's "Search Game Files..." is the same, named for the view. Other tools call this id.
    vscode.commands.registerCommand("redcode.searchGameFiles", () => withBridge(() => searchGameFiles())),
    vscode.commands.registerCommand("redcode.searchGameFilesOn", () => withBridge(() => searchGameFiles())),
    vscode.commands.registerCommand("redcode.searchGameFilesFromPalette", () => withBridge(() => searchGameFiles())),
    vscode.commands.registerCommand("redcode.connectAssistant", () => connectAssistant(context, log).catch((e: unknown) => vscode.window.showErrorMessage(`REDcode: ${e instanceof Error ? e.message : String(e)}`))),
    // The phone scene's PS0: the game's workspots by words, each opened on the animation view.
    vscode.commands.registerCommand("redcode.findWorkspots", (words?: unknown) => withBridge(() => cr2w.findWorkspots(typeof words === "string" ? words : ""))),
    vscode.commands.registerCommand("redcode.openAssetAsJson", (node: AssetNode) => withBridge((b) => openAssetAsJson(b, node))),
    vscode.commands.registerCommand("redcode.addToProject", (node: AssetNode, options?: { replace?: boolean; files?: GameFileInfo[] }) => withBridge((b) => addToProject(b, node, Array.isArray(options) ? {} : options))),
    vscode.commands.registerCommand("redcode.extractTo", (node: AssetNode) => withBridge((b) => extractTo(b, node))),
    // For REDcode's own code (a sector script applied to a project's copy): a file shown in the Project view.
    vscode.commands.registerCommand("redcode.revealInProject", (file: string) => revealInProject(file)),
    vscode.commands.registerCommand("redcode.addToLibrary", (node: AssetNode | ProjectNode) => withBridge((b) => addNodeToLibrary(b, node, context))),
    libraryChanged,
    libraryChanged.event(() => libraryTree.refresh()),
    vscode.commands.registerCommand("redcode.copyAssetPath", (node: AssetNode) => copyAssetPath(node)),
    vscode.commands.registerCommand("redcode.openProjectFile", (node: ProjectNode) => openProjectFile(node)),
    vscode.commands.registerCommand("redcode.openProjectFileAsJson", (node: ProjectNode) => withBridge((b) => openProjectFileAsJson(b, node))),
    vscode.commands.registerCommand("redcode.openProjectFileInEditor", (node: ProjectNode) => node.kind === "file" && openTab(vscode.Uri.file(node.file), cr2wViewTypeFor(node.file))),
    vscode.commands.registerCommand("redcode.setGameFolder", () => setGameFolder()),
    vscode.commands.registerCommand("redcode.copyProjectPath", (node: ProjectNode) => copyProjectPath(node)),
    vscode.commands.registerCommand("redcode.openProjectFileWith", (node: ProjectNode) => openProjectFileWith(node)),
    vscode.commands.registerCommand("redcode.revealInExplorer", (node: ProjectNode) => revealInExplorer(node)),
    vscode.commands.registerCommand("redcode.deleteProjectFile", (node: ProjectNode) => deleteProjectFile(node)),
    vscode.commands.registerCommand("redcode.saveJsonToProject", () => withBridge(saveJsonToProject)),
    vscode.commands.registerCommand("redcode.newFile", (node?: ProjectNode) => withBridge((b) => newFileCommand(b, node))),
    vscode.commands.registerCommand("redcode.newProject", () => newProject()),
    vscode.commands.registerCommand("redcode.buildWorldIndex", () => withBridge((b) => worldIndexCommand(b, false, log))),
    vscode.commands.registerCommand("redcode.rebuildWorldIndex", () => withBridge((b) => worldIndexCommand(b, true, log))),
    vscode.commands.registerCommand("redcode.findCopies", (what?: CopiesAsk | AssetNode | ProjectNode) => withBridge((b) => findEveryCopy(b, what))),
    vscode.commands.registerCommand("redcode.closeProject", () => closeProject()),
    vscode.commands.registerCommand("redcode.pack", () => packCommand()),
    vscode.commands.registerCommand("redcode.install", () => shipCommand(() => installCommand())),
    vscode.commands.registerCommand("redcode.packAndInstall", () => shipCommand(async () => (await anims.beforePack()) && (await packCommand(true)) && installCommand())),
    vscode.commands.registerCommand("redcode.uninstall", () => shipCommand(() => uninstallCommand())),
    vscode.commands.registerCommand("redcode.packAndPlay", () => shipCommand(async () => (await anims.beforePack()) && packAndPlayCommand())),
    // Pack and Play's old name and id (REDcode issue #14), kept for keybindings and other tools.
    vscode.commands.registerCommand("redcode.packAndTry", () => shipCommand(() => packAndPlayCommand())),
    vscode.commands.registerCommand("redcode.editInBlender", (node?: ProjectNode) => shipCommand(() => editInBlenderCommand(node))),
    vscode.commands.registerCommand("redcode.stopBlender", () => stopBlender("Stopped watching for Blender's saves.")),
    vscode.commands.registerCommand("redcode.runGame", () => shipCommand(() => runGameCommand())),
    vscode.commands.registerCommand("redcode.export", (node: ProjectNode) => withBridge((b) => modkitCommand(b, node, "export"))),
    vscode.commands.registerCommand("redcode.import", (node: ProjectNode) => withBridge((b) => modkitCommand(b, node, "import"))),
    vscode.commands.registerCommand("redcode.extractToProject", (args: ExtractToProjectArgs) => extractToProject(args)),
    vscode.tasks.registerTaskProvider("redcode", { provideTasks: () => provideTasks(), resolveTask: (task) => resolveTask(task) }),
    vscode.commands.registerCommand("redcode.refreshProject", () => detectProject()),
    vscode.commands.registerCommand("redcode.refreshAssets", () => assets.reload()),
    // Filter... on Game Assets and the Project view, and the palette's ways in named for each view, which show the view first.
    // Each view's Filter... twice: "On" is the filled funnel its title bar shows while the filter is on.
    vscode.commands.registerCommand("redcode.filterAssets", () => filterAssets()),
    vscode.commands.registerCommand("redcode.filterAssetsOn", () => filterAssets()),
    vscode.commands.registerCommand("redcode.filterAssetsFromPalette", () => filterAssets()),
    vscode.commands.registerCommand("redcode.clearAssetsFilter", () => assets.setFilter("")),
    vscode.commands.registerCommand("redcode.clearAssetsSearch", () => assets.setSearch("")),
    // The view shows one Clear at a time, the filter's first; the palette clears a search alone.
    vscode.commands.registerCommand("redcode.clearAssetsSearchFromPalette", () => assets.setSearch("")),
    vscode.commands.registerCommand("redcode.filterProject", () => filterProject()),
    vscode.commands.registerCommand("redcode.filterProjectOn", () => filterProject()),
    vscode.commands.registerCommand("redcode.filterProjectFromPalette", () => filterProject()),
    vscode.commands.registerCommand("redcode.clearProjectFilter", () => explorer.setFilter("")),
    vscode.commands.registerCommand("redcode.restartBridge", () => restartBridge(context)),
    vscode.commands.registerCommand("redcode.stopBridges", () => stopBridges()),
    answerFree(() => bridge, () => vscode.workspace.name),
    // What an assistant draws in the sector view, as a tool of REDcode's own (redcode-mcp's sector_overlay_set).
    answerOverlays(sectorTools.register(context.extension.id, { name: "Assistant" }), { focused: () => vscode.window.state.focused, workspace: () => vscode.workspace.name, log: (line) => log.appendLine(line) }),
    vscode.commands.registerCommand("redcode.updateBridge", () => updateBridge(context, false)),
    vscode.commands.registerCommand("redcode.installBridge", () => updateBridge(context, true)),
    vscode.commands.registerCommand("redcode.showLog", () => log.show(true)),
    vscode.workspace.onDidChangeWorkspaceFolders(() => detectProject()),
    vscode.window.onDidChangeActiveTextEditor(() => updateJsonContext()),
    // With several windows, REDnode packages see the project of the one last focused (REDcode issue #18).
    vscode.window.onDidChangeWindowState((w) => {
      if (w.focused && project) shareProject();
      if (w.focused) wakeWaiting?.();
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("redcode.gamePath")) {
        syncRednodeService();
      }
      // Settings often change one after another; restart once they settle.
      if (["redcode.gamePath", "redcode.bridgePath", "redcode.dotnetRoot"].some((s) => e.affectsConfiguration(s)) && !updating) {
        const game = e.affectsConfiguration("redcode.gamePath");
        settingsGame ||= game;
        clearTimeout(restartTimer);
        restartTimer = setTimeout(() => settingsChanged(context), 800);
      }
    }),
  );
  refreshAssistantServer(context, log);
  registerWithEditor(context, log);
  // Run Game in Tab, with a REDbridge of its own: a game that does not answer can hold a window call up, and the main one must not wait.
  const gameTab = registerGameView(
    {
      context,
      log,
      gameFolder,
      ready: () => !!bridge?.running && !!lastInfo && compareVersions(lastInfo.version, MinBridgeVersion) >= 0,
      bridge: () => {
        const config = vscode.workspace.getConfiguration("redcode");
        const exe = resolveBridgeExe(context, config.get<string>("bridgePath", ""));
        return exe ? new BridgeClient({ exe, dotnetRoot: config.get<string>("dotnetRoot", "") || undefined, windows: true }) : undefined;
      },
      updating: () => {
        if (updating) return true;
        const exe = resolveBridgeExe(context, vscode.workspace.getConfiguration("redcode").get<string>("bridgePath", ""));
        return !!exe && updateInProgress(exe);
      },
    },
    shipCommand,
  );
  // The sector view and the game, both ways (docs/design/sector-layers.md L4, docs/design/sector-tools.md L1).
  const sectorGame = (cr2wEditor.sectorGame = registerSectorGame(context, {
    log,
    bridge: () => bridge,
    projectDir: () => project?.dir,
    openSector: async (target, options) => void (await openSectorInEditor(target, options)),
  }));
  // Remove in the sector view: through EDGEbuilder's command line, into a scene of the project's.
  const removals = registerRemove(context, sectorTools, {
    log,
    bridge: () => bridge,
    bridgeExe: () => resolveBridgeExe(context, vscode.workspace.getConfiguration("redcode").get<string>("bridgePath", "")),
    projectDir: () => project?.dir,
    openScenes: () => sectorGame.openScenes(),
    refresh: () => explorer.refresh(),
  });
  context.subscriptions.push(
    projectChanged.event(() => removals.refresh()),
    vscode.workspace.onDidChangeConfiguration((e) => e.affectsConfiguration("redcode.gamePath") && removals.refresh()),
  );
  // A project's sector copied from another build of the game: said once, and updated when the modder confirms.
  oldSectors = sectorCopies(context, { log, bridge: () => bridge, project: () => project, refresh: () => explorer.refresh() });
  context.subscriptions.push(
    vscode.commands.registerCommand("redcode.checkSectorCopies", () => oldSectors?.check()),
    projectChanged.event(() => oldSectors?.watch()),
  );

  detectProject();
  syncRednodeService();
  void offerGameFolder();
  void resolveBlender().catch(() => undefined);
  // VS Code opens all of yesterday's windows at once: only the one in front starts its REDbridge now.
  if (vscode.window.state.focused) startBridge(context);
  else startBridge(context, undefined, true);

  keys = registerKeys(context, () => bridge, log);
  registerWiki(context);
  // Making clips (docs/design/animation-tools.md, AT2): the animation view's Make panel, the commands and the API.
  const anims = registerAnimCommands(context, {
    deps: {
      bridge: () => {
        if (!bridge?.running) throw new Error('The REDbridge process is not running. Run "REDcode: Restart REDbridge".');
        return bridge;
      },
      projectDir: () => requireProject().dir,
      cacheDir: path.join(storage.fsPath, "cache", "anim"),
      uthanaKey: () => uthanaKeyFor(bridge, async () => keys?.api.ask("uthana", "REDcode")),
      log,
      refresh: () => explorer.refresh(),
    },
    projectDir: () => project?.dir,
    open: (file, clip, state) => openAnimationInEditor(file, clip, undefined, state),
    keyFor: async (caller) => (await keys?.api.get("uthana", caller)) ?? (await keys?.api.ask("uthana", caller)),
    blender: (o) => editAnimationInBlender(o),
    reload: (file) => cr2w.reloadFromDisk(vscode.Uri.file(file)),
    unsaved: (file) => cr2w.hasUnsaved(vscode.Uri.file(file)),
    pairChanged: (file) => cr2w.pairChanged(vscode.Uri.file(file)),
  });
  cr2w.animMaker = anims.maker;
  cr2w.animCacheDir = path.join(storage.fsPath, "cache", "anim");
  // The Lip Sync editor (docs/design/lipsync.md, L1): the command, the tab, and the ways in from other views.
  lipSync = registerLipSync(context, {
    bridge: () => {
      if (!bridge?.running) throw new Error('The REDbridge process is not running. Run "REDcode: Restart REDbridge".');
      return bridge;
    },
    sound: (gamePath) => api.sound({ path: gamePath }),
    log,
    storageDir: storage.fsPath,
    extensionDir,
    projectDir: () => project?.dir,
  });
  cr2w.lipSync = lipSync;
  const api = createApi({
    keys: keys.api,
    gameTab,
    version: String((context.extension.packageJSON as { version?: string }).version ?? "0.0.0"),
    getBridge: () => bridge,
    gamePath: () => {
      const g = vscode.workspace.getConfiguration("redcode").get<string>("gamePath", "");
      return isGameFolder(g) ? g : undefined;
    },
    project: () => project,
    onDidChangeProject: projectChanged.event,
    audioCache: path.join(storage.fsPath, "cache", "audio"),
    importFile: apiImportFile,
    pack: async (options = {}) => {
      const s = await runPack(undefined, options);
      return { packedDir: s.packedDir, archive: s.archive, archiveFiles: s.archiveFiles, shared: s.shared, warnings: packWarnings(s) };
    },
    packAndPlay: () => packAndPlayCommand(),
    editInBlender: (file: string) => editInBlenderCommand(file),
    openFile: (target: string, node?: string) => openFileInEditor(target, node),
    openAnimation: (target: string, animationName?: string, options?: AnimationOptions) => openAnimationInEditor(target, animationName, options),
    revealInProject,
    openModel: (file: string, options?: ModelOptions) => openModelInView(file, options, callingExtension()),
    closeModel: (fileOrFolder: string) => {
      if (typeof fileOrFolder !== "string" || !fileOrFolder) return 0;
      // A .mesh's actions too, whose tab is the CR2W editor's and stays open.
      partActions.drop(path.resolve(fileOrFolder));
      const closed = meshViewer.closeModel(fileOrFolder);
      modelSessions.drop(path.resolve(fileOrFolder));
      return closed;
    },
    onModelRestored: (listener) => modelSessions.listenRestored(callingExtension(), listener),
    openModels: () => modelSessions.files(callingExtension()),
    onPartAction: (listener) => partActions.listen(callingExtension(), listener),
    // A tool's section and live materials on a model it opened (REDcode issue #62). Each reads its caller off the stack
    // before anything else, while the caller's frames are on it; a bad call rejects.
    setModelMaterials: async (file, materials) => {
      const caller = callingExtension();
      const full = modelFile(file, "setModelMaterials");
      const set = modelSessions.setMaterials(full, caller, materials);
      log.appendLine(`setModelMaterials: ${Object.keys(set).length} material(s) on ${path.basename(full)}`);
    },
    setModelSection: async (file, section) => {
      const caller = callingExtension();
      const full = modelFile(file, "setModelSection");
      modelSessions.guard(full, caller, "setModelSection");
      const checked = checkSection(section);
      meshViewer.checkPictures(checked?.rows ?? [], full);
      modelSessions.setSection(full, caller, checked);
    },
    updateModelRow: async (file, row) => {
      const caller = callingExtension();
      const full = modelFile(file, "updateModelRow");
      modelSessions.guard(full, caller, "updateModelRow");
      meshViewer.checkPictures([checkRow(row)], full);
      modelSessions.updateRow(full, caller, row);
    },
    // Simple motions on a model a tool opened (REDcode issue #68).
    setModelMotions: async (file, motions) => {
      const caller = callingExtension();
      const full = modelFile(file, "setModelMotions");
      modelSessions.setMotions(full, caller, motions);
    },
    onModelEvent: (listener) => modelSessions.listen(callingExtension(), listener),
    openSector: async (target: string, options?: { select?: number | number[] }) => void (await openSectorInEditor(target, options)),
    registerSectorTool: (tool) => {
      const caller = callingExtension();
      log.appendLine(`sectorView.register: "${tool?.name}" for ${caller ?? "an extension REDcode could not tell"}`);
      return sectorTools.register(caller, tool);
    },
    openMesh: (target: string, options?: { appearance?: string }) => openMeshInEditor(target, options),
    generateAnimation: (options, caller) => {
      if (typeof caller !== "string" || !caller.trim()) return Promise.reject(new Error("generateAnimation: name the tool that asks (caller)"));
      return anims.generateAnimation(options, caller.trim());
    },
    openLipSync: async (character?: string, clip?: string) => {
      await lipSync?.open(typeof character === "string" && character ? character : undefined, typeof clip === "string" && clip ? clip : undefined);
    },
    makeLine: async (options) => {
      if (!lipSync) throw new Error("makeLine: REDcode's Lip Sync is not ready yet");
      return lipSync.makeLine(options);
    },
  });
  return api;
}

export function deactivate(): Promise<void> | undefined {
  deactivated = true;
  try {
    withdrawProject();
  } catch {
    // The state file is a convenience; a closed window is also spotted by its process id.
  }
  stopBlender();
  bridge?.stop();
  watcher?.dispose();
  // An Audio2Face this window started gives its graphics memory back.
  return lipSync?.stop();
}

// ---- project ------------------------------------------------------------------------------

function detectProject(): void {
  const folders = vscode.workspace.workspaceFolders ?? [];
  project = undefined;
  for (const folder of folders) {
    project = findProject(folder.uri.fsPath);
    if (project) {
      break;
    }
  }
  void vscode.commands.executeCommand("setContext", "redcode.projectOpen", project !== undefined);
  projectChanged.fire(project);
  shareProject();

  watcher?.dispose();
  watcher = undefined;
  if (project) {
    log.appendLine(`Project: ${project.name} (${project.file})`);
    watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(project.dir, "{source,packed}/**"));
    const refresh = () => explorer.refresh();
    watcher.onDidCreate(refresh);
    watcher.onDidDelete(refresh);
    watcher.onDidChange(refresh);
  }
  explorer.refresh();
  updateStatus();
  updateJsonContext();
}

async function newProject(): Promise<void> {
  const name = await vscode.window.showInputBox({
    prompt: "Project name (also the mod's name)",
    placeHolder: "MyMod",
    validateInput: (v) => (/^[A-Za-z0-9 _\-]+$/.test(v.trim()) ? undefined : "Letters, digits, spaces, - and _ only"),
  });
  if (!name) {
    return;
  }
  const picked = await vscode.window.showOpenDialog({ canSelectFiles: false, canSelectFolders: true, canSelectMany: false, openLabel: "Create project here", title: "Choose where to create the project folder" });
  if (!picked?.[0]) {
    return;
  }
  const dir = path.join(picked[0].fsPath, name.trim());
  const author = vscode.workspace.getConfiguration("redcode").get<string>("author", "");
  const created = createProject(dir, name.trim(), author);
  log.appendLine(`Created project ${created.file}`);
  // A folder VS Code has not seen opens in Restricted Mode, where REDcode stays off and the game hears
  // of no project until it is trusted (REDcode issue #32). An extension cannot trust a folder, so say it.
  if (!globalStore?.get<boolean>(TrustHintKey, false)) {
    const open = "Open Project";
    const quiet = "Open, and Don't Say This Again";
    const pick = await vscode.window.showInformationMessage(
      `${name.trim()} is ready. VS Code may ask whether you trust the authors of its folder.`,
      { modal: true, detail: "Choose Yes, I trust the authors. In Restricted Mode REDcode stays off, so the Project view, Pack and the game's REDnode tools do not see the project until the folder is trusted. A folder inside one you already trust is trusted too." },
      open,
      quiet,
    );
    if (!pick) {
      log.appendLine(`New project not opened: ${dir}`);
      return;
    }
    if (pick === quiet) await globalStore?.update(TrustHintKey, true);
  }
  await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(dir), { forceNewWindow: false });
}

/**
 * REDcode: Close Project. The project is the workspace folder that holds the .cpmodproj, so this
 * closes that folder (VS Code asks about unsaved files) and the Project view goes back to New Project.
 * In a workspace with other folders, only the project's folder is removed.
 */
async function closeProject(): Promise<void> {
  const p = requireProject();
  const folders = vscode.workspace.workspaceFolders ?? [];
  const index = folders.findIndex((f) => {
    const rel = path.relative(f.uri.fsPath.toLowerCase(), p.dir.toLowerCase());
    return !rel.startsWith("..") && !path.isAbsolute(rel);
  });
  if (folders.length > 1 && index >= 0) {
    vscode.workspace.updateWorkspaceFolders(index, 1);
    return;
  }
  await vscode.commands.executeCommand("workbench.action.closeFolder");
}

function requireProject(): ProjectInfo {
  if (!project) {
    throw new Error("No project is open. Open a folder with a .cpmodproj file, or run REDcode: New Project.");
  }
  return project;
}

// ---- pack ---------------------------------------------------------------------------------

/** The pack that runs, so one asked for meanwhile waits: other tools' packs come side by side (issue #67). */
let packing: Promise<unknown> = Promise.resolve();

/**
 * Packs the open project, or the one other tools name, with the projects they add (issue #67). extra receives each log
 * line too (the task's terminal). Throws on failure.
 */
function runPack(extra?: (line: string) => void, asked: PackApiOptions = {}): Promise<PackSummary> {
  const run = packing.then(() => packNow(extra, asked));
  packing = run.catch(() => undefined);
  return run;
}

async function packNow(extra: ((line: string) => void) | undefined, asked: PackApiOptions): Promise<PackSummary> {
  const p = asked.project ? projectAt(asked.project) : requireProject();
  const add = (asked.add ?? []).map(projectAt);
  if (!bridge?.running) {
    throw new Error('The REDbridge process is not running. Run "REDcode: Restart REDbridge".');
  }
  const b = bridge;
  const config = vscode.workspace.getConfiguration("redcode");
  const options = { clean: config.get<boolean>("pack.clean", true), redmod: asked.redmod ?? config.get<boolean>("pack.redmod", false), add, into: asked.into };
  const write = (line: string) => {
    log.appendLine(line);
    extra?.(line);
  };
  write(`Packing ${p.name} as ${p.modName}${options.redmod ? " (REDmod)" : ""}`);
  const started = Date.now();
  let summary: PackSummary;
  try {
    summary = await vscode.window.withProgress({ location: vscode.ProgressLocation.Window, title: `Packing ${p.name}` }, () => packProject(b, p, options, write));
  } catch (e) {
    const code = (e as { code?: unknown })?.code;
    const message = e instanceof Error ? e.message : String(e);
    if (code === -32601 || /method not found/i.test(message)) {
      throw new Error('Pack needs REDbridge 0.6.1 or newer. Run "REDcode: Update REDbridge".');
    }
    throw e;
  } finally {
    explorer.refresh();
  }
  write(`Done in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  return summary;
}

/**
 * REDcode: Pack. True when the pack succeeded, so Pack and Install can go on. Before an install, a pack
 * with a problem that breaks the mod (a custom sound REDmod will refuse) asks first; other warnings
 * only show, since the mod still loads with them.
 */
async function packCommand(installing = false): Promise<boolean> {
  let summary: PackSummary;
  try {
    summary = await runPack();
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    log.appendLine(`Pack failed: ${message}`);
    void vscode.window.showErrorMessage(`REDcode: ${message}`, "Show log").then((pick) => pick && log.show(true));
    return false;
  }
  // Show the archive in the Project view, or the packed folder for a resources-only mod.
  const shown = explorer.nodeFor(summary.archive ?? summary.packedDir);
  if (shown) {
    await projectView.reveal(shown, { select: true, focus: false, expand: true }).then(undefined, () => undefined);
  }
  if (!summary.archive && packedFiles(requireProject()).length === 0) {
    // Install says so itself, with Uninstall when an earlier install is still there.
    if (!installing) void vscode.window.showWarningMessage("REDcode: nothing to pack: source\\archive and source\\resources have no files. Add files from Game Assets, or under Resources.");
    return true;
  }
  const problems = packWarnings(summary);
  if (installing && summary.missingSounds.length > 0) {
    const n = summary.missingSounds.length;
    const pick = await vscode.window.showWarningMessage(
      `${project?.modName ?? "The mod"} is missing custom sound${n === 1 ? "" : "s"} ${summary.missingSounds.join(", ")}, and REDmod will refuse it. Install anyway?`,
      { modal: true, detail: `info.json lists ${n === 1 ? "it" : "them"}, but source\\customSounds does not have ${n === 1 ? "it" : "them"}. Add the WAV or remove the entry, then pack again.` },
      "Install Anyway",
    );
    if (pick !== "Install Anyway") {
      log.appendLine("Install cancelled: the pack is missing custom sounds.");
      return false;
    }
  }
  if (problems.length > 0) {
    // Not awaited: Pack and Install goes on while the warning stays up.
    void vscode.window.showWarningMessage(`REDcode: packed, but ${problems.join("; and ")}.`, "Show log").then((pick) => pick && log.show(true));
    return true;
  }
  const what = summary.archive ? `${summary.archiveFiles.toLocaleString()} file(s) into ${path.basename(summary.archive)}` : "resources only, no archive";
  if (installing) {
    // Install's own message follows; a second toast would only stack on it.
    vscode.window.setStatusBarMessage(`$(package) REDcode: packed ${what}`, 6000);
  } else {
    const extra = [
      summary.archiveXl.length ? `${summary.archiveXl.length} ArchiveXL file${summary.archiveXl.length === 1 ? "" : "s"}` : "",
      summary.resources.length ? `${summary.resources.length} resource file${summary.resources.length === 1 ? "" : "s"}` : "",
    ].filter(Boolean);
    void vscode.window.showInformationMessage(`REDcode: packed ${requireProject().modName}: ${what}${extra.length ? `, with ${extra.join(" and ")}` : ""}.`, "Show log").then((pick) => pick && log.show(true));
  }
  return true;
}

// ---- install, uninstall, run ------------------------------------------------------------------

/** Runs a ship command, turning a thrown error into a message with Show log. */
async function shipCommand<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    log.appendLine(`Error: ${message}`);
    void vscode.window.showErrorMessage(`REDcode: ${message}`, "Show log").then((pick) => pick && log.show(true));
    return undefined;
  }
}

// ---- the game folder --------------------------------------------------------------------------

/**
 * When redcode.gamePath is not the game (on a first run it is the default Steam folder, which holds
 * nothing on most machines), offer the install EDGEdeck uses, or one found on the machine.
 */
async function offerGameFolder(): Promise<void> {
  if (isGameFolder(vscode.workspace.getConfiguration("redcode").get<string>("gamePath", ""))) return;
  // EDGEdeck's folder only if EDGEdeck is running already: activating it here races a window reload.
  const fromDeck = runningEDGEdeck()?.gamePath();
  const found = isGameFolder(fromDeck) ? [{ path: fromDeck, source: "EDGEdeck" }] : await findGames();
  if (deactivated) return;
  if (found.length === 0) {
    const pick = await vscode.window.showWarningMessage("REDcode needs your Cyberpunk 2077 folder to read the game's files.", "Choose Folder...");
    if (pick) await setGameFolder();
    return;
  }
  const first = found[0];
  const pick = await vscode.window.showInformationMessage(`REDcode found Cyberpunk 2077 at ${first.path} (${first.source}). Use it?`, "Use It", found.length > 1 ? "Choose Another..." : "Choose Folder...");
  if (pick === "Use It") await saveGameFolder(first.path);
  else if (pick) await setGameFolder();
}

/** REDcode: Set Game Folder. The installs found on the machine, or any folder. */
async function setGameFolder(): Promise<void> {
  const current = vscode.workspace.getConfiguration("redcode").get<string>("gamePath", "");
  const found = await findGames();
  const items: (vscode.QuickPickItem & { dir?: string })[] = [
    ...found.map((g) => ({ label: g.path, description: g.source + (g.path.toLowerCase() === current.toLowerCase() ? ", in use" : ""), dir: g.path })),
    { label: "$(folder-opened) Browse...", description: "the folder that holds bin\\x64\\Cyberpunk2077.exe" },
  ];
  const pick = items.length === 1 ? items[0] : await vscode.window.showQuickPick(items, { title: "Cyberpunk 2077 folder", placeHolder: current ? `In use: ${current}` : "Pick the game install REDcode reads" });
  if (!pick) return;
  let dir = pick.dir;
  if (!dir) {
    const chosen = await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, title: "The Cyberpunk 2077 folder", openLabel: "Use This Folder", defaultUri: current ? vscode.Uri.file(current) : undefined });
    dir = chosen?.[0]?.fsPath;
    if (!dir) return;
  }
  if (!isGameFolder(dir)) {
    // The exe's own folder, or bin, picked by mistake: walk up to the game folder.
    const up = [path.resolve(dir, ".."), path.resolve(dir, "..", "..")].find(isGameFolder);
    if (!up) {
      void vscode.window.showErrorMessage(`${dir} is not the Cyberpunk 2077 folder: it has no bin\\x64\\Cyberpunk2077.exe.`);
      return;
    }
    dir = up;
  }
  await saveGameFolder(dir);
}

async function saveGameFolder(dir: string): Promise<void> {
  // A user setting, so every project and window reads the same install, unless the workspace sets its
  // own: then that one is the value in use, and writing the user setting would change nothing here.
  // The change restarts the bridge.
  const config = vscode.workspace.getConfiguration("redcode");
  const inWorkspace = config.inspect<string>("gamePath")?.workspaceValue !== undefined;
  await config.update("gamePath", dir, inWorkspace ? vscode.ConfigurationTarget.Workspace : vscode.ConfigurationTarget.Global);
  log.appendLine(`redcode.gamePath set to ${dir} (${inWorkspace ? "workspace" : "user"} setting)`);
}

function gameFolder(): string {
  const gamePath = vscode.workspace.getConfiguration("redcode").get<string>("gamePath", "");
  if (!gamePath || !fs.existsSync(path.join(gamePath, "bin", "x64", "Cyberpunk2077.exe"))) {
    throw new Error(`redcode.gamePath (${gamePath || "empty"}) is not the Cyberpunk 2077 folder: it has no bin\\x64\\Cyberpunk2077.exe.`);
  }
  return gamePath;
}

/** Files under a folder, leaving out a REDmod's info.json, which on its own makes no mod. */
function filesIn(dir: string): string[] {
  return walk(dir).filter((f) => path.basename(f).toLowerCase() !== "info.json");
}

/** What an install would put in the game. Empty when the project is not packed, or packed nothing. */
function packedFiles(p: ProjectInfo): string[] {
  return filesIn(path.join(p.dir, ProjectFolders.packed));
}

/** True when the project has nothing to pack: no game files, resources or custom sounds. */
function sourceEmpty(p: ProjectInfo): boolean {
  return [ProjectFolders.archive, ProjectFolders.resources, ProjectFolders.customSounds].every((f) => filesIn(path.join(p.dir, f)).length === 0);
}

/**
 * Install, Pack and Install or Pack and Play on a project with no files. EDGEdeck refuses a mod with
 * no files, and an empty install would only take the old files out, which Uninstall does: so say
 * what is missing, and offer Uninstall when an earlier install is still there.
 */
async function nothingToInstall(p: ProjectInfo): Promise<void> {
  const why = "source\\archive and source\\resources have no files";
  log.appendLine(`Install: ${p.name} has nothing to install (${why}).`);
  const deck = await findEDGEdeck();
  const installed = deck ? deck.projectMod(p.file) !== undefined : readRecord(p) !== undefined;
  if (!installed) {
    void vscode.window.showWarningMessage(`REDcode: ${p.name} has nothing to install yet: ${why}. Add files from Game Assets, or under Resources, then pack again.`);
    return;
  }
  const pick = await vscode.window.showWarningMessage(
    `${p.name} has nothing to install: ${why}.`,
    { modal: true, detail: `An earlier install of ${p.name} is still ${deck ? "in EDGEdeck" : "in the game"}. Uninstall takes its files out of the game; Cancel leaves them there.` },
    "Uninstall",
  );
  if (pick === "Uninstall") await uninstallCommand();
}

/**
 * REDcode: Install. Through EDGEdeck when it is installed, so EDGEdeck's manifest, conflicts and undo
 * cover the mod; otherwise a direct copy recorded in .redcode/installed.json. True when it installed.
 */
async function installCommand(): Promise<boolean> {
  const p = requireProject();
  if (packedFiles(p).length === 0) {
    if (sourceEmpty(p)) {
      await nothingToInstall(p);
      return false;
    }
    const pick = await vscode.window.showWarningMessage(`${p.name} has not been packed yet.`, "Pack and Install");
    if (pick) await vscode.commands.executeCommand("redcode.packAndInstall");
    return false;
  }
  const deck = await findEDGEdeck();
  if (deck) {
    const ours = vscode.workspace.getConfiguration("redcode").get<string>("gamePath", "");
    if (deck.gamePath() && ours && path.resolve(deck.gamePath()).toLowerCase() !== path.resolve(ours).toLowerCase()) {
      log.appendLine(`Note: EDGEdeck deploys to ${deck.gamePath()}, while redcode.gamePath is ${ours}. Install goes where EDGEdeck deploys.`);
    }
    const r = await deck.installProject(p.file);
    if (!r) {
      log.appendLine(`Install: EDGEdeck did not add ${p.name} (cancelled).`);
      return false;
    }
    log.appendLine(`${r.added ? "Added" : "Refreshed"} ${r.name} in EDGEdeck (${r.files} files, mod id ${r.id})`);
    // EDGEdeck asks about changed files itself and reports the deploy with its own message.
    let result: DeployResult | undefined;
    if (deck.deployMod) {
      // EDGEdeck 0.28.0 deploys this mod alone; other mods' changes keep waiting (EDGEdeck #2).
      result = await deck.deployMod(r.id);
    } else {
      const others = deck.pendingMods(r.id);
      if (others.length > 0) {
        const pick = await vscode.window.showWarningMessage(
          `Deploying ${r.name} also deploys changes waiting in EDGEdeck for ${others.join(", ")}.`,
          { modal: true, detail: "Deploy puts the whole list EDGEdeck has into the game. Cancel to leave it for later; the mod is in EDGEdeck already." },
          "Deploy all",
        );
        if (pick !== "Deploy all") {
          log.appendLine(`Install: ${r.name} is in EDGEdeck; not deployed, at your choice.`);
          return false;
        }
      }
      result = await deck.deploy();
    }
    if (result) {
      log.appendLine(`EDGEdeck deployed: ${deployedText(result)}`);
    } else {
      log.appendLine(`Install: EDGEdeck did not deploy (refused or cancelled); ${r.name} is in its library.`);
    }
    return result !== undefined;
  }
  return installDirectCommand(p);
}

/** An EDGEdeck deploy for the log: counts, and what lost files or still waits (EDGEdeck 0.28.0). */
function deployedText(r: DeployResult): string {
  const parts = [`${r.linked} added, ${r.removed} removed, ${r.kept} unchanged`];
  if (r.skipped.length) parts.push(`skipped ${r.skipped.join(", ")}`);
  if (r.conflicts) parts.push(`${r.conflicts} conflict(s), resolved by order`);
  for (const l of r.lost ?? []) parts.push(`${l.mod} lost ${l.files} file(s) to ${l.winnerName}`);
  if (r.waiting) parts.push(`${r.waiting} file(s) of other mods' changes still waiting for a Deploy in EDGEdeck`);
  return parts.join("; ");
}

async function installDirectCommand(p: ProjectInfo): Promise<boolean> {
  const gamePath = gameFolder();
  const planned = planInstall(p, gamePath);
  if (planned.foreign.length > 0) {
    const pick = await vscode.window.showWarningMessage(
      `${planned.foreign.length} file(s) from ${p.name} are already in the game folder, put there by something other than REDcode.`,
      { modal: true, detail: `${planned.foreign.slice(0, 8).join("\n")}${planned.foreign.length > 8 ? "\n..." : ""}\n\nREDcode backs them up in the project's .redcode folder and puts them back on Uninstall.` },
      "Back up and replace",
    );
    if (pick !== "Back up and replace") return false;
  }
  const record = await vscode.window.withProgress({ location: vscode.ProgressLocation.Window, title: `Installing ${p.name}` }, async () => installDirect(p, gamePath, (l) => log.appendLine(l)));
  vscode.window.setStatusBarMessage(`$(check) REDcode: installed ${record.files.length} file(s) into the game`, 6000);
  return true;
}

/** REDcode: Uninstall: take the archive out of the old hot folder, then turn the mod off in EDGEdeck and deploy, or remove the direct copy. */
async function uninstallCommand(): Promise<void> {
  const p = requireProject();
  const gamePath = vscode.workspace.getConfiguration("redcode").get<string>("gamePath", "");
  const hot = gamePath ? uninstallHot(p, gamePath) : [];
  if (hot.length > 0) {
    log.appendLine(`Uninstall: removed ${hot.join(", ")} from ${path.join(gamePath, "archive", "pc", "hot")}`);
    vscode.window.setStatusBarMessage(`$(check) REDcode: removed ${hot.join(", ")} from the hot folder`, 6000);
  }
  const deck = await findEDGEdeck();
  const id = deck?.projectMod(p.file);
  if (deck && id) {
    deck.turnOff(id);
    const result = deck.deployMod ? await deck.deployMod(id) : await deck.deploy();
    log.appendLine(result ? `Uninstalled ${p.name} through EDGEdeck: ${deployedText(result)}` : `Uninstall: ${p.name} is off in EDGEdeck; not deployed yet.`);
    return;
  }
  if (readRecord(p)) {
    const removed = uninstallDirect(p, (l) => log.appendLine(l));
    vscode.window.setStatusBarMessage(`$(check) REDcode: removed ${removed} file(s) from the game`, 6000);
    return;
  }
  if (hot.length === 0) void vscode.window.showInformationMessage(`${p.name} is not installed${deck ? " in EDGEdeck," : ""} by REDcode or in the hot folder.`);
}

/** The packed archives of a project: what goes to REDnode. */
function packedArchives(p: ProjectInfo): string[] {
  return walk(path.join(p.dir, ProjectFolders.packed)).filter((f) => f.toLowerCase().endsWith(".archive"));
}

/**
 * REDcode: Pack and Play (REDcode issues #7, #11 and #55): pack, then get it into the game as fast as the game allows.
 * With REDnode running, REDnode swaps it through REDswap (sound archives too): asked through its editor channel,
 * or in a REDnode older than 0.101.0 through its MCP server when that is on. Otherwise Pack and Install (through EDGEdeck when it is there), and the game needs a restart. RED Hot Tools'
 * hot folder was a third way until 0.10.7; it has no build for game 2.5.
 */
async function packAndPlayCommand(): Promise<"rednode" | "installed" | undefined> {
  if (!(await packCommand(true))) return undefined;
  const p = requireProject();
  if (packedFiles(p).length === 0) {
    await nothingToInstall(p);
    return undefined;
  }
  const archives = packedArchives(p);
  const mcp = readRednodeMcp();
  let tried: ReloadResult | ChannelMiss | undefined;
  const channel = archives.length > 0 ? readEditorChannel() : undefined;
  if (archives.length > 0 && (channel || mcp.token)) {
    tried = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "REDcode: swapping through REDnode" }, async (progress) => {
      let first: ReloadResult | ChannelMiss | undefined;
      if (channel) {
        // The first swap of a game session waits for the player: say where the question is.
        const hint = setTimeout(() => progress.report({ message: "If the game asks, press F10 there and allow REDcode." }), 2500);
        first = await swapThroughChannel(channel, archives, p.name).finally(() => clearTimeout(hint));
        if (first.kind !== "unavailable") return first;
        log.appendLine(`Pack and Play: REDnode ${channel.version} did not take the swap through its editor channel (${first.why})${mcp.token ? "; trying its MCP server" : ""}.`);
      }
      return mcp.token ? callArchivesReload({ port: mcp.port, token: mcp.token }, archives) : first;
    });
    if (tried?.kind === "answer") {
      const a = tried.answer;
      log.appendLine(`Pack and Play through REDnode: ${JSON.stringify(a)}`);
      const summary = summarize(a);
      // A swap carries archives only: tweaks, scripts and the rest reach the game through an install.
      const gamePath = vscode.workspace.getConfiguration("redcode").get<string>("gamePath", "");
      // REDnode copied the swapped archives into the game: they are the project's, for the next install.
      if (a.reloaded.length > 0 && gamePath) {
        try {
          const added = recordSwapped(p, gamePath, a.reloaded);
          if (added.length > 0) log.appendLine(`Pack and Play: recorded ${added.join(", ")} as the project's, for the next install or uninstall`);
        } catch (e) {
          log.appendLine(`Pack and Play: could not record the swapped files: ${(e as Error).message}`);
        }
      }
      const loose = a.reloaded.length > 0 && gamePath ? looseNotInGame(path.join(p.dir, ProjectFolders.packed), gamePath) : [];
      if (loose.length > 0) {
        log.appendLine(`Pack and Play: not in the game, and not carried by the swap: ${loose.join(", ")}`);
        const install = "Install for Next Start";
        void vscode.window.showWarningMessage(`REDcode: ${summary} ${looseNote(loose)}`, install, "Show log").then((pick) => {
          if (pick === "Show log") log.show(true);
          if (pick === install) {
            void shipCommand(async () => {
              if (await installCommand()) void vscode.window.showInformationMessage("REDcode: installed. Restart the game to see the whole mod.");
            });
          }
        });
      } else if (a.failed.length > 0) void vscode.window.showWarningMessage(`REDcode: ${summary}`, "Show log").then((pick) => pick && log.show(true));
      else void vscode.window.showInformationMessage(`REDcode: ${summary} Respawn or re-equip what uses it to see the change.`);
      return a.reloaded.length > 0 ? "rednode" : undefined;
    }
    if (tried?.kind === "refused") throw new Error(`REDnode did not swap the archive: ${tried.why}`);
    if (tried) log.appendLine(`Pack and Play: REDnode did not take the swap (${tried.kind === "unauthorized" ? "the token was refused" : tried.why}); installing for the next start.`);
  }
  if (archives.length === 0) {
    // Only loose files (resources, ArchiveXL files): nothing to swap.
    if (!(await installCommand())) return undefined;
    void vscode.window.showInformationMessage("REDcode: packed and installed. The pack has no archive to swap into the running game; restart the game to see the change.");
    return "installed";
  }
  if (!(await installCommand())) return undefined;
  void vscode.window.showInformationMessage(installedNote(mcp, tried));
  return "installed";
}

// ---- Edit in Blender (REDcode issue #7) ---------------------------------------------------------

let blenderSession: { glb: string; process: ChildProcess; watcher: fs.FSWatcher; status: vscode.StatusBarItem; timer?: NodeJS.Timeout } | undefined;

/**
 * blender.exe: redcode.blenderPath while it exists, else the search. A path the search finds is written to
 * the setting, so the setting shows what is used rather than an empty field that reads as "not found".
 */
async function resolveBlender(): Promise<string | undefined> {
  const config = vscode.workspace.getConfiguration("redcode");
  const configured = config.get<string>("blenderPath", "") || undefined;
  const fromSetting = configured ? findBlender(configured, undefined) : undefined;
  if (fromSetting) return fromSetting;
  const found = findBlender(undefined, await steamPath());
  if (found) {
    await config.update("blenderPath", found, vscode.ConfigurationTarget.Global);
    log.appendLine(`Blender found at ${found}${configured ? ` (redcode.blenderPath was ${configured}, which is gone)` : ""}; redcode.blenderPath is set to it.`);
  }
  return found;
}

function stopBlender(message?: string): void {
  const s = blenderSession;
  if (!s) return;
  blenderSession = undefined;
  clearTimeout(s.timer);
  s.watcher.close();
  s.status.dispose();
  if (message) vscode.window.setStatusBarMessage(`$(edit) REDcode: ${message}`, 5000);
}

/**
 * Edit in Blender: opens a project's GLB (or a .mesh, exported to source/raw first) in Blender, which
 * saves it as a .blend beside the GLB and exports the GLB again on every save; REDcode re-imports the
 * GLB into source/archive each time, until Blender closes.
 */
/** REDcodeApi.openFile: a game path, a file on disk or a URI string, in the CR2W editor, at a node when given. */
async function openFileInEditor(target: string, node?: string): Promise<void> {
  // A scheme of two letters or more is a URI; C:\... is a path on disk; anything else relative is a game path.
  const uri = /^[a-z][\w+.-]+:/i.test(target) ? vscode.Uri.parse(target) : path.isAbsolute(target) ? vscode.Uri.file(target) : gameUri(target);
  if (node) cr2wEditor.revealNode(uri, node);
  await openTab(uri, cr2wViewTypeFor(uri.path));
}

/**
 * Replace with a WAV (the owner, 2026-11-20): a game sound effect replaced by a WAV of the player's in
 * one step. The WAV goes into the project's source/raw/sounds as <hash>.wav, which is the name Import
 * from Raw needs, and is imported at once through REDbridge's sound.importWavs (0.9.0).
 */
/**
 * Replace with a WAV: the WAV goes into the project's Raw folder as <hash>.wav and is imported. When the
 * sound's event picks one of several at random (Replace All, the owner, 2026-11-20: cmn_generic_work_inhaler
 * has four, so one replaced was heard one time in four), it offers to put the WAV in for all of them.
 */
async function replaceSoundWithWav(hash: number, event?: { name: string; hashes: number[] }): Promise<void> {
  const p = requireProject();
  if (!bridge?.running) throw new Error('REDbridge is not running. Run "REDcode: Restart REDbridge".');
  const b = bridge;
  let hashes = [hash];
  const family = [...new Set(event?.hashes ?? [])];
  if (event && family.length > 1 && family.includes(hash)) {
    const all = `Replace All ${family.length}`;
    const pick = await vscode.window.showInformationMessage(
      `${event.name} plays one of ${family.length} sounds at random.`,
      { modal: true, detail: `Replaced alone, sound ${hash} is heard about one time in ${family.length}. Put your WAV in for all ${family.length}, so the game always plays it?` },
      all,
      "Only This One",
    );
    if (!pick) return;
    if (pick === all) hashes = [hash, ...family.filter((h) => h !== hash)];
  }
  const what = hashes.length > 1 ? `the ${hashes.length} sounds of ${event!.name}` : `sound ${hash}`;
  const picked = await vscode.window.showOpenDialog({ canSelectMany: false, openLabel: "Replace", title: `Replace ${what} with a WAV`, filters: { "WAV audio": ["wav"] } });
  const wav = picked?.[0]?.fsPath;
  if (!wav) return;
  const soundsDir = path.join(p.dir, ProjectFolders.raw, "sounds");
  const targets = hashes.map((h) => ({ hash: h, file: path.join(soundsDir, `${h}.wav`) }));
  const isSource = (file: string) => path.resolve(wav).toLowerCase() === file.toLowerCase();
  const already = targets.filter((t) => !isSource(t.file) && fs.existsSync(t.file));
  if (already.length > 0) {
    const one = already.length === 1;
    const pick = await vscode.window.showWarningMessage(
      one ? `The project already has a replacement for sound ${already[0].hash}.` : `The project already has replacements for ${already.length} of these sounds.`,
      { modal: true, detail: `${already.map((t) => path.relative(p.dir, t.file)).join(", ")} ${one ? "is" : "are"} there. Put ${path.basename(wav)} in ${one ? "its" : "their"} place?` },
      one ? "Replace It" : "Replace Them",
    );
    if (!pick) return;
  }
  // What was there before, so a failed import puts it back.
  const backups = new Map<string, Buffer | undefined>();
  fs.mkdirSync(soundsDir, { recursive: true });
  for (const t of targets) {
    if (isSource(t.file)) continue;
    backups.set(t.file, fs.existsSync(t.file) ? fs.readFileSync(t.file) : undefined);
    fs.copyFileSync(wav, t.file);
  }
  const restore = (files: string[]) => {
    for (const f of files) {
      if (!backups.has(f)) continue;
      const before = backups.get(f);
      if (before) fs.writeFileSync(f, before);
      else fs.rmSync(f, { force: true });
    }
  };
  const archiveDir = path.join(p.dir, ProjectFolders.archive);
  let r: SoundImportResult | undefined;
  try {
    r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Replacing ${what}` }, () =>
      b.importWavs(
        targets.map((t) => t.file),
        archiveDir,
      ),
    );
  } catch (e) {
    r = undefined;
    log.appendLine(`Replace ${what}: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!r?.ok || r.imported.length === 0) {
    // Nothing half done: the copies go, or the earlier replacements come back.
    restore(targets.map((t) => t.file));
    const why = r?.skipped.map((x) => x.reason).join("; ") || "see the REDcode log";
    throw new Error(`${what[0].toUpperCase()}${what.slice(1)} ${hashes.length > 1 ? "were" : "was"} not replaced: ${why}`);
  }
  // Some imported and some not (a hash missing from the game's index): the ones not imported go back.
  const imported = r.imported;
  const skipped = targets.filter((t) => !imported.includes(t.hash));
  restore(skipped.map((t) => t.file));
  for (const s of r.skipped) log.appendLine(`Replace ${what}: skipped ${s.file}: ${s.reason}`);
  const written = r.written.map((w) => path.join(archiveDir, w));
  log.appendLine(`Replaced ${imported.join(", ")} with ${wav}: ${r.written.join(", ")}`);
  explorer.refresh();
  await revealWritten(written[0] && mainWritten(written));
  const play = "Pack and Play";
  const done =
    hashes.length === 1
      ? `Sound ${hash} is replaced`
      : skipped.length === 0
        ? `All ${hashes.length} sounds of ${event!.name} are replaced`
        : `${imported.length} of the ${hashes.length} sounds of ${event!.name} are replaced (not ${skipped.map((t) => t.hash).join(", ")}: see the REDcode log)`;
  const pick = await vscode.window.showInformationMessage(`${done} in ${p.name}. Pack and Play to hear it in the game.`, play);
  if (pick === play) await vscode.commands.executeCommand("redcode.packAndPlay");
}

/**
 * The extension whose code called into REDcode's API, read off the call stack (REDcode issue #57: a part's action goes
 * only to the tool that opened the model). Call it synchronously at the API's door, before any await. undefined when
 * it cannot be told, such as for a call from VS Code itself.
 */
function callingExtension(): string | undefined {
  const limit = Error.stackTraceLimit;
  try {
    Error.stackTraceLimit = 40;
    const stack = new Error().stack;
    return callerExtension(stack, vscode.extensions.all.map((e) => ({ id: e.id, path: e.extensionPath })), extensionDir);
  } catch {
    return undefined;
  } finally {
    Error.stackTraceLimit = limit;
  }
}

/**
 * REDcodeApi.openModel (REDcode issue #29): a .glb or .gltf in a titled 3D tab; a .mesh in the CR2W editor's 3D view.
 * With options.partActions (#57), the caller's actions on the model's parts, kept for the file and the caller.
 */
async function openModelInView(file: string, options?: ModelOptions, caller?: string): Promise<void> {
  if (typeof file !== "string" || !file) throw new Error("openModel takes a file on disk");
  const full = path.resolve(file);
  if (!fs.existsSync(full)) throw new Error(`openModel: ${full} does not exist`);
  const actions = options?.partActions === undefined ? undefined : checkPartActions(options.partActions);
  if (!/\.(glb|gltf|mesh)$/i.test(full)) throw new Error(`openModel takes a .glb, .gltf or .mesh, not ${path.basename(full)}`);
  if (actions) {
    partActions.set(full, caller, actions);
    log.appendLine(`openModel: ${actions.length} part action(s) on ${path.basename(full)} for ${caller ?? "an extension REDcode could not tell"}`);
  }
  if (/\.(glb|gltf)$/i.test(full)) {
    // Who opened it, for a section and materials it may set later (#62); a file opened again by another tool starts clean.
    modelSessions.open(full, caller);
    meshViewer.openModel(full, typeof options?.title === "string" ? options.title : undefined, options?.reveal !== false);
    return;
  }
  if (/\.mesh$/i.test(full)) {
    const uri = vscode.Uri.file(full);
    if (options?.reveal === false && isOpenInTab(uri)) return;
    await openTab(uri, cr2wViewTypeFor(full));
    return;
  }
  throw new Error(`openModel takes a .glb, .gltf or .mesh, not ${path.basename(full)}`);
}

/** Whether a file has a custom editor's tab in any pane. */
function isOpenInTab(uri: vscode.Uri): boolean {
  const key = uri.toString().toLowerCase();
  return vscode.window.tabGroups.all.some((g) => g.tabs.some((t) => t.input instanceof vscode.TabInputCustom && t.input.uri.toString().toLowerCase() === key));
}

/**
 * A tab of openModel's came back after a window reload (REDcode issue #66): the tool that opened it is started when it
 * is not running, then told, so it can give its actions, section and materials again.
 */
async function tellRestored(file: string, opener: string | undefined): Promise<void> {
  try {
    if (opener) await vscode.extensions.getExtension(opener)?.activate();
  } catch (e) {
    log.appendLine(`onModelRestored: ${opener} did not start: ${e instanceof Error ? e.message : String(e)}`);
  }
  modelSessions.fireRestored(file, (e) => log.appendLine(`onModelRestored listener: ${e instanceof Error ? e.message : String(e)}`));
}

/** The file a #62 call names, made absolute; a .mesh is refused by name, since its view has no section yet. */
function modelFile(file: unknown, what: string): string {
  if (typeof file !== "string" || !file) throw new Error(`${what} takes the file openModel opened`);
  if (/\.mesh$/i.test(file)) throw new Error(`${what} works on a .glb or .gltf opened with openModel; a .mesh's view has no section, set materials or motions yet`);
  return path.resolve(file);
}

/** REDcodeApi.openSector: a .streamingsector in the 3D sector view, at a node data entry when given; answers its URI. */
async function openSectorInEditor(target: string, options?: { select?: number | number[] }): Promise<string> {
  const uri = /^[a-z][\w+.-]+:/i.test(target) ? vscode.Uri.parse(target) : path.isAbsolute(target) ? vscode.Uri.file(target) : gameUri(target);
  if (!/\.streamingsector$/i.test(uri.path)) throw new Error(`openSector takes a .streamingsector, not ${target}`);
  const select = options?.select;
  // One entry, or a list of them (docs/design/sector-selection.md).
  const entries = select === undefined ? [] : Array.isArray(select) ? select : [select];
  for (const e of entries) if (!Number.isInteger(e) || e < 0) throw new Error(`openSector's select takes node data entries (0 or more), not ${e}`);
  if (Array.isArray(select) && !select.length) throw new Error("openSector's select takes at least one node data entry");
  if (select !== undefined) cr2wEditor.showSectorEntry(uri, select);
  await openTab(uri, cr2wViewTypeFor(uri.path));
  return uri.toString();
}

/** Find Every Copy: of a mesh a page or a view names, else of the mesh in the active tab, else of one typed in. */
async function findEveryCopy(b: BridgeClient, what?: CopiesAsk | AssetNode | ProjectNode): Promise<void> {
  const inProject = (file: string) => (project ? gamePathOf(project, file) : undefined);
  let ask: CopiesAsk | undefined;
  if (what && "mesh" in what && typeof what.mesh === "string") ask = what;
  else if (what && "kind" in what && what.kind === "file") {
    const mesh = typeof what.file === "string" ? inProject(what.file) : what.file.name;
    if (mesh) ask = { mesh };
  } else {
    const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
    const uri = input instanceof vscode.TabInputCustom || input instanceof vscode.TabInputText ? input.uri : undefined;
    const mesh = uri && /\.mesh$/i.test(uri.path) ? (gamePathOfUri(uri) ?? inProject(uri.fsPath)) : undefined;
    const typed = mesh ?? (await vscode.window.showInputBox({ title: "Find Every Copy", prompt: "The mesh's game path: every sector that places it is listed", placeHolder: "base\\environment\\…\\name.mesh", validateInput: (v) => (/^\s*[^\s].*\.mesh\s*$/i.test(v) ? undefined : "A game path that ends in .mesh") }));
    if (typed) ask = { mesh: typed.trim().replace(/\//g, "\\") };
    else return;
  }
  if (!ask || !/\.mesh$/i.test(ask.mesh)) {
    void vscode.window.showWarningMessage("Find Every Copy takes a .mesh, of the game or in the project's Archive folder.");
    return;
  }
  await findCopiesCommand(b, ask, {
    log,
    archiveRoot: () => (project ? path.join(project.dir, ProjectFolders.archive) : undefined),
    openSector: async (target, select) => {
      const uri = path.isAbsolute(target) ? vscode.Uri.file(target) : gameUri(target);
      // The nearest copy is the first: small things spread over a sector are too small to see in one frame.
      cr2wEditor.showSectorEntry(uri, { entries: select, flyTo: true });
      await openTab(uri, cr2wViewTypeFor(uri.path));
    },
  });
}

/** REDcodeApi.openMesh (REDcode issue #38): a .mesh in the 3D view, on an appearance when given. */
async function openMeshInEditor(target: string, options?: { appearance?: string }): Promise<void> {
  if (typeof target !== "string" || !target) throw new Error("openMesh takes a game path, a file on disk or a URI string");
  const uri = /^[a-z][\w+.-]+:/i.test(target) ? vscode.Uri.parse(target) : path.isAbsolute(target) ? vscode.Uri.file(target) : gameUri(target);
  if (!/\.mesh$/i.test(uri.path)) throw new Error(`openMesh takes a .mesh, not ${target}`);
  const appearance = options?.appearance;
  if (appearance !== undefined && (typeof appearance !== "string" || !appearance)) throw new Error("openMesh's appearance takes an appearance name");
  if (appearance) cr2wEditor.showMeshAppearance(uri, appearance);
  await openTab(uri, cr2wViewTypeFor(uri.path));
}

/** REDcodeApi.openAnimation: an .anims file on its animations, at one animation when given, on an entity when given. */
async function openAnimationInEditor(target: string, animationName?: string, options?: AnimationOptions, state?: AnimationState): Promise<void> {
  const uri = /^[a-z][\w+.-]+:/i.test(target) ? vscode.Uri.parse(target) : path.isAbsolute(target) ? vscode.Uri.file(target) : gameUri(target);
  if (!/\.anims$/i.test(uri.path)) throw new Error(`openAnimation takes an .anims file, not ${target}`);
  if (options?.entity !== undefined && (typeof options.entity !== "string" || !/\.ent$/i.test(options.entity))) throw new Error(`openAnimation's entity takes a .ent file, not ${options.entity}`);
  const body = options?.entity ? { entity: options.entity, ...(options.appearance ? { appearance: options.appearance } : {}) } : undefined;
  for (const [role, e] of Object.entries(options?.entities ?? {})) {
    if (typeof e?.entity !== "string" || !/\.ent$/i.test(e.entity)) throw new Error(`openAnimation's entities.${role} takes a .ent file, not ${e?.entity}`);
  }
  const set = options?.set ? { ...(options.entities ? { entities: options.entities } : {}) } : undefined;
  if (animationName || body || set) cr2wEditor.showAnimation(uri, animationName, body, set, state);
  await openTab(uri, cr2wViewTypeFor(uri.path));
}

async function editInBlenderCommand(arg?: ProjectNode | string): Promise<void> {
  const p = requireProject();
  const file = typeof arg === "string" ? path.resolve(arg) : arg?.kind === "file" ? arg.file : undefined;
  if (!file) throw new Error("Pick a .glb, .gltf or .mesh in the Project view.");
  if (!bridge?.running) throw new Error('The REDbridge process is not running. Run "REDcode: Restart REDbridge".');
  const b = bridge;
  const archiveDir = path.join(p.dir, ProjectFolders.archive);
  const rawDir = path.join(p.dir, ProjectFolders.raw);
  let glb = file;
  if (/\.mesh$/i.test(file)) {
    if (sourceFolderOf(p, file) !== "archive") throw new Error("A .mesh to edit in Blender must be under source/archive.");
    // The GLB Blender opens: the mesh exported to source/raw, again when the mesh is newer.
    glb = path.join(rawDir, path.relative(archiveDir, file)).replace(/\.mesh$/i, ".glb");
    if (!fs.existsSync(glb) || fs.statSync(glb).mtimeMs < fs.statSync(file).mtimeMs) {
      const r = await b.exportFile(file, archiveDir, rawDir, { meshBinary: true, meshMaterials: vscode.workspace.getConfiguration("redcode").get<boolean>("export.meshMaterials", true) });
      if (!r.ok || !fs.existsSync(glb)) throw new Error(`WolvenKit could not export ${path.basename(file)} to GLB`);
      explorer.refresh();
    }
  } else if (!/\.(glb|gltf)$/i.test(file) || sourceFolderOf(p, file) !== "raw") {
    throw new Error("Edit in Blender takes a .glb or .gltf under source/raw, or a .mesh under source/archive.");
  }
  const blender = await resolveBlender();
  if (!blender) {
    const pick = await vscode.window.showWarningMessage("REDcode could not find Blender. Set redcode.blenderPath to blender.exe or its folder.", "Open Setting");
    if (pick) await vscode.commands.executeCommand("workbench.action.openSettings", "redcode.blenderPath");
    return;
  }
  stopBlender();
  const script = writeBlenderScript(path.join(storage.fsPath, "blender"));
  const blend = glb.replace(/\.(glb|gltf)$/i, ".blend");
  log.appendLine(`Edit in Blender: ${blender} with ${path.relative(p.dir, glb)}`);
  const child = spawn(blender, ["--python", script, "--", glb, blend], { stdio: ["ignore", "pipe", "pipe"], windowsHide: false });
  // Mesh objects in Blender that are not the mesh's own parts, as the script says on each save: the import leaves
  // them out (found 2026-11-20: an added Icosphere seemed to be lost). Said once for each new set of names.
  let notImported: string[] = [];
  let warned = "";
  const relay = (d: Buffer) => {
    for (const line of String(d).split(/\r?\n/)) {
      const extra = /^REDcode: not imported: ?(.*)$/.exec(line.trim());
      if (extra) {
        notImported = extra[1].split("|").filter(Boolean);
        if (notImported.length === 0) warned = "";
        continue;
      }
      if (line.startsWith("REDcode:") || /error|traceback/i.test(line)) log.appendLine(`  blender | ${line}`);
    }
  };
  child.stdout?.on("data", relay);
  child.stderr?.on("data", relay);
  child.on("error", (e) => {
    log.appendLine(`Blender did not start: ${e.message}`);
    stopBlender();
    void vscode.window.showErrorMessage(`REDcode: Blender did not start. ${e.message}`);
  });
  child.on("exit", () => {
    if (blenderSession?.process === child) stopBlender("Blender closed; no longer watching its saves.");
  });

  // Re-import when Blender writes the GLB, once the file has stopped growing.
  const name = path.basename(glb).toLowerCase();
  const watcher = fs.watch(path.dirname(glb), (_event, changed) => {
    if (!blenderSession || String(changed ?? "").toLowerCase() !== name) return;
    clearTimeout(blenderSession.timer);
    blenderSession.timer = setTimeout(async () => {
      const size = fs.existsSync(glb) ? fs.statSync(glb).size : -1;
      await new Promise((r) => setTimeout(r, 400));
      if (!fs.existsSync(glb) || fs.statSync(glb).size !== size) return; // still being written; the next change comes
      log.appendLine(`Blender saved ${path.relative(p.dir, glb)}; importing it`);
      await shipCommand(() => modkitCommand(b, { kind: "file", file: glb }, "import"));
      const names = notImported;
      if (names.length > 0 && names.join("|") !== warned) {
        warned = names.join("|");
        log.appendLine(`Edit in Blender: not one of the mesh's parts, so not imported: ${names.join(", ")}`);
        const one = names.length === 1;
        void vscode.window.showWarningMessage(
          `REDcode: ${one ? names[0] : names.join(", ")} ${one ? "is" : "are"} not one of ${path.basename(glb)}'s own parts, so the import left ${one ? "it" : "them"} out. ` +
            `To keep ${one ? "it" : "them"}, join ${one ? "it" : "each"} into a part in Blender: select ${one ? "it" : "one"}, then the part, and press Ctrl+J. A new piece also needs weights on the armature to move with a body.`,
        );
      }
    }, 1200);
  });
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 45);
  status.text = `$(edit) Blender: ${path.basename(glb)}`;
  status.tooltip = `Saving in Blender (Ctrl+S) exports ${path.basename(glb)} and REDcode imports it into source/archive. Click to stop watching.`;
  status.command = "redcode.stopBlender";
  status.show();
  blenderSession = { glb, process: child, watcher, status };
}

/**
 * Edit in Blender for an animation (the Animation Editor's AE5): Blender opens the .glb (the clip on the base body)
 * with the animation script, and each save it exports calls onSave, which fits it and makes it the clip's new
 * starting point. One Blender session at a time, shared with the mesh's Edit in Blender.
 */
async function editAnimationInBlender(o: { glb: string; label: string; onSave: () => Promise<void> }): Promise<boolean> {
  const blender = await resolveBlender();
  if (!blender) {
    const pick = await vscode.window.showWarningMessage("REDcode could not find Blender. Set redcode.blenderPath to blender.exe or its folder.", "Open Setting");
    if (pick) await vscode.commands.executeCommand("workbench.action.openSettings", "redcode.blenderPath");
    return false;
  }
  stopBlender();
  const script = writeBlenderAnimScript(path.join(storage.fsPath, "blender"));
  const blend = o.glb.replace(/\.glb$/i, ".blend");
  log.appendLine(`Edit in Blender: ${blender} with the animation ${o.label}`);
  const child = spawn(blender, ["--python", script, "--", o.glb, blend], { stdio: ["ignore", "pipe", "pipe"], windowsHide: false });
  const relay = (d: Buffer) => {
    for (const line of String(d).split(/\r?\n/)) if (line.startsWith("REDcode:") || /error|traceback/i.test(line)) log.appendLine(`  blender | ${line}`);
  };
  child.stdout?.on("data", relay);
  child.stderr?.on("data", relay);
  child.on("error", (e) => {
    log.appendLine(`Blender did not start: ${e.message}`);
    stopBlender();
    void vscode.window.showErrorMessage(`REDcode: Blender did not start. ${e.message}`);
  });
  child.on("exit", () => {
    if (blenderSession?.process === child) stopBlender("Blender closed; no longer watching its saves.");
  });
  // Each save: once the file has stopped growing, the clip is rebuilt from it.
  const name = path.basename(o.glb).toLowerCase();
  const watcher = fs.watch(path.dirname(o.glb), (_event, changed) => {
    if (!blenderSession || String(changed ?? "").toLowerCase() !== name) return;
    clearTimeout(blenderSession.timer);
    blenderSession.timer = setTimeout(async () => {
      const size = fs.existsSync(o.glb) ? fs.statSync(o.glb).size : -1;
      await new Promise((r) => setTimeout(r, 400));
      if (!fs.existsSync(o.glb) || fs.statSync(o.glb).size !== size) return;
      log.appendLine(`Blender saved ${o.label}; rebuilding the animation from it`);
      try {
        await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `${o.label} from Blender` }, () => o.onSave());
      } catch (e) {
        log.appendLine(`Edit in Blender: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
        void vscode.window.showErrorMessage(`REDcode: ${o.label} could not be rebuilt from Blender's save. ${e instanceof Error ? e.message : String(e)}`);
      }
    }, 1200);
  });
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 45);
  status.text = `$(edit) Blender: ${o.label}`;
  status.tooltip = `Saving in Blender (Ctrl+S) rebuilds ${o.label} from it in REDcode. Click to stop watching.`;
  status.command = "redcode.stopBlender";
  status.show();
  blenderSession = { glb: o.glb, process: child, watcher, status };
  return true;
}

/** REDcode: Run game: through Steam for a Steam install, else the exe, with -modded for a REDmod project. */
async function runGameCommand(): Promise<void> {
  const gamePath = gameFolder();
  const config = vscode.workspace.getConfiguration("redcode");
  const how = config.get<"auto" | "steam" | "exe">("launch", "auto");
  let redmod = config.get<boolean>("pack.redmod", false);
  if (redmod) {
    const answer = await askRedmod(gamePath);
    if (answer === "cancel") return;
    redmod = answer === "with";
  }
  const target = launchTarget(gamePath, how, redmod);
  if (target.kind === "steam") {
    log.appendLine(`Run game: ${target.url}`);
    await vscode.env.openExternal(vscode.Uri.parse(target.url));
    return;
  }
  log.appendLine(`Run game: ${target.exe} ${target.args.join(" ")}`);
  const child = spawn(target.exe, target.args, { cwd: path.dirname(target.exe), detached: true, stdio: "ignore", env: gameEnv() });
  child.on("error", (e) => {
    log.appendLine(`Could not start the game: ${e.message}`);
    void vscode.window.showErrorMessage(`REDcode: could not start the game. ${e.message}`);
  });
  child.unref();
}

/** Tells REDcode's REDnode package which project this window has open (REDcode issues #18 and #32). */
function shareProject(): void {
  try {
    if (project) publishProject(projectRef(project)!, vscode.window.state.focused);
    else withdrawProject();
  } catch (e) {
    log.appendLine(`Could not write the project for REDnode: ${(e as Error).message}`);
  }
}

/** Installs or updates REDcode's REDnode package when the game has REDnode, so packages such as EDGEbuilder can ask for the open project. */
function syncRednodeService(): void {
  const config = vscode.workspace.getConfiguration("redcode");
  const gamePath = config.get<string>("gamePath", "");
  if (!config.get<boolean>("rednode.installPackage", true) || !isGameFolder(gamePath)) return;
  try {
    const r = syncRednodePackage(path.join(extensionDir, "rednode", "redcode"), gamePath);
    if (r.state === "installed") log.appendLine(`Installed REDcode's REDnode package ${r.version} in ${r.dir}, so REDnode packages such as EDGEbuilder can ask for the open project.`);
    else if (r.state === "updated") log.appendLine(`Updated REDcode's REDnode package from ${r.from} to ${r.version} in ${r.dir}.`);
    else if (r.state === "newer") log.appendLine(`The game has REDcode's REDnode package ${r.installed}, newer than this REDcode's ${r.version}: left as it is.`);
  } catch (e) {
    log.appendLine(`Could not install REDcode's REDnode package: ${(e as Error).message}`);
  }
}

// ---- export and import ----------------------------------------------------------------------

/**
 * REDcode: Export and Import on a project file or folder: game files under source/archive go to
 * the same path under source/raw (glTF, an image, WAV...) and back, through WolvenKit's Modkit on
 * the bridge. A folder takes every file of a type that applies.
 */
async function modkitCommand(b: BridgeClient, node: ProjectNode, action: "export" | "import"): Promise<void> {
  const p = requireProject();
  const target = node.kind === "file" ? node.file : node.dir;
  const files = targetsUnder(p, target, action);
  const archiveDir = path.join(p.dir, "source", "archive");
  const rawDir = path.join(p.dir, "source", "raw");
  if (files.length === 0) {
    void vscode.window.showInformationMessage(
      action === "export"
        ? `Nothing to export in ${path.basename(target)}. Export takes meshes, textures, sounds, animations and the other types WolvenKit converts; open other files as JSON.`
        : `Nothing to import in ${path.basename(target)}. Import takes images, glTF and GLB, FBX, CSV, sound effect WAVs named after their hash (832549876.wav), and the other types WolvenKit converts back; a folder import takes only files whose game file is already in source/archive, so the material textures a mesh export writes stay out of the mod. Import such a file on its own to add it.`,
    );
    return;
  }
  if (files.length > 20) {
    const pick = await vscode.window.showWarningMessage(`${action === "export" ? "Export" : "Import"} ${files.length} files from ${path.basename(target)}?`, { modal: true }, action === "export" ? "Export" : "Import");
    if (!pick) return;
  }
  const config = vscode.workspace.getConfiguration("redcode");
  const options = {
    textureFormat: config.get<string>("export.textureFormat", "png"),
    meshBinary: config.get<string>("export.meshFormat", "glb") === "glb",
    meshMaterials: config.get<boolean>("export.meshMaterials", true),
    // WolvenKit filters out all but the most detailed LOD unless told otherwise.
    meshLodFilter: !config.get<boolean>("export.meshLods", false),
  };
  const keep = config.get<boolean>("import.keepSettings", true);
  // A GLB or glTF with no .mesh at its path becomes a new mesh only from a template (REDbridge 0.9.0).
  const templates = new Map<string, string>();
  if (action === "import") {
    for (const f of files.filter((x) => /\.(glb|gltf)$/i.test(x))) {
      const target = path.join(archiveDir, path.relative(rawDir, f)).replace(/\.(glb|gltf)$/i, ".mesh");
      if (fs.existsSync(target)) continue;
      const pick = await vscode.window.showInformationMessage(
        `${path.basename(f)} has no mesh at ${path.relative(p.dir, target)} to import over. A new mesh starts from a template: a game mesh of a similar kind (a prop, or a garment of the same slot), whose materials and appearances it keeps.`,
        { modal: true },
        "Choose a Template...",
      );
      if (!pick) return;
      const t = await pickGameFile(b, `A template mesh for ${path.basename(f)}: search the game's .mesh files`);
      if (!t) return;
      if (!t.name.toLowerCase().endsWith(".mesh")) {
        void vscode.window.showWarningMessage(`REDcode: ${path.basename(t.name)} is not a .mesh. Pick a .mesh as the template.`);
        return;
      }
      templates.set(f, t.name);
    }
  }
  const written: string[] = [];
  const failed: string[] = [];
  await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `${action === "export" ? "Exporting" : "Importing"} ${files.length} file(s)`, cancellable: true }, async (progress, token) => {
    // Sound effect WAVs: one call writes their packs and the index (REDbridge 0.9.0).
    const sounds = action === "import" ? files.filter(isSoundWav) : [];
    if (sounds.length > 0) {
      progress.report({ message: `${sounds.length} sound(s)`, increment: (100 * sounds.length) / files.length });
      try {
        const r = await b.importWavs(sounds, archiveDir);
        written.push(...r.written.map((w) => path.join(archiveDir, w)));
        log.appendLine(`Imported ${r.imported.length} sound(s) into ${r.written.join(", ") || "nothing"}`);
        for (const s of r.skipped) {
          log.appendLine(`Skipped ${path.basename(s.file)}: ${s.reason}`);
          failed.push(path.basename(s.file));
        }
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        const code = (e as { code?: unknown })?.code;
        if (code === -32601 || /method not found/i.test(message)) throw new Error('Importing sounds needs REDbridge 0.9.0 or newer. Run "REDcode: Update REDbridge".');
        log.appendLine(`Sound import failed: ${message}`);
        failed.push(...sounds.map((s) => path.basename(s)));
      }
    }
    for (const f of files.filter((x) => !sounds.includes(x))) {
      if (token.isCancellationRequested) break;
      progress.report({ message: path.basename(f), increment: 100 / files.length });
      try {
        const r = action === "export" ? await b.exportFile(f, archiveDir, rawDir, options) : await b.importFile(f, rawDir, archiveDir, keep, templates.get(f));
        if (r.mesh) {
          log.appendLine(`  mesh: ${r.mesh.submeshes} submesh(es)${r.mesh.fromTemplate ? `, new from ${r.mesh.template}` : ""}; GLB materials ${r.mesh.materials.map((m) => `${m.name} [${m.submeshes.join(",")}]`).join(", ")}; appearances ${r.mesh.appearances.length}`);
          for (const a of r.mesh.adjusted) log.appendLine(`  ${a}`);
        }
        for (const s of r.mask?.scaled ?? []) log.appendLine(`  mask: layer ${s.layer} (${s.file}) scaled up from ${s.from} to ${s.to}, the size of the largest layer`);
        const base = action === "export" ? rawDir : archiveDir;
        written.push(...r.written.map((w) => path.join(base, w)));
        log.appendLine(`${action === "export" ? "Exported" : "Imported"} ${path.relative(p.dir, f)}: ${r.ok ? "" : "WolvenKit reported a failure; "}${r.written.length ? r.written.join(", ") : "nothing written"}`);
        if (!r.ok || r.written.length === 0) failed.push(path.basename(f));
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        const code = (e as { code?: unknown })?.code;
        if (code === -32601 || /method not found/i.test(message)) {
          throw new Error(`${action === "export" ? "Export" : "Import"} needs REDbridge 0.7.0 or newer. Run "REDcode: Update REDbridge".`);
        }
        log.appendLine(`${action === "export" ? "Export" : "Import"} of ${path.relative(p.dir, f)} failed: ${message}`);
        failed.push(path.basename(f));
      }
    }
  });
  explorer.refresh();
  if (action === "import") await reloadImported(written);
  // Show the main result: for one file, what it became; for a folder, the first file written.
  const stem = (f: string) => path.basename(f, path.extname(f)).toLowerCase();
  const first = written[0] && mainWritten(written);
  await revealWritten(files.length === 1 ? written.find((w) => stem(w) === stem(files[0])) ?? first : first);
  const verb = action === "export" ? "exported" : "imported";
  if (failed.length) {
    void vscode.window.showWarningMessage(`REDcode: ${files.length - failed.length} of ${files.length} ${verb}; ${failed.slice(0, 5).join(", ")}${failed.length > 5 ? "..." : ""} did not. See the log.`, "Show log").then((pick) => pick && log.show(true));
  } else {
    vscode.window.setStatusBarMessage(`$(check) REDcode: ${verb} ${files.length} file(s), ${written.length} written`, 6000);
  }
}

// ---- TweakDB --------------------------------------------------------------------------------

function tweakTarget(arg?: string | TweakNode): string | undefined {
  if (typeof arg === "string") return arg;
  if (arg?.kind === "record") return arg.ref.path ?? arg.ref.id;
  return undefined;
}

// ---- LocKeys (C5 V4) ------------------------------------------------------------------------

/**
 * Search... in the LocKeys view (LocKey#123, a secondary key or words of the text), or the search given (a
 * hover's link). The hits land in the view and stay until Clear the Search.
 */
async function searchLocKeys(query?: string): Promise<void> {
  await vscode.commands.executeCommand("redcode.lockeys.focus");
  if (query !== undefined) {
    await locTree.search(query);
    return;
  }
  showViewInput({
    title: `Search LocKeys (${locLanguage()})`,
    placeholder: "LocKey#123, a secondary key, or words of the text (empty clears the search)",
    prompt: "Texts by LocKey, secondary key or words, in the LocKey language. Enter or click away keeps the search.",
    value: locTree.query ?? "",
    delay: 500,
    apply: (q) => locTree.search(q),
  });
}

async function pickLocLanguage(b: BridgeClient): Promise<void> {
  const languages = await b.locLanguages();
  const current = locLanguage();
  const pick = await vscode.window.showQuickPick(
    languages.map((l) => ({ label: l.language, description: l.language === current ? "current" : l.ep1 ? "" : "base game only" })),
    { title: "LocKey language" },
  );
  if (!pick) return;
  // Workspace-wide by default: the setting is per user, as the game's language is.
  await vscode.workspace.getConfiguration("redcode").update("loc.language", pick.label, vscode.ConfigurationTarget.Global);
}

/**
 * Add to Project Onscreens: a copy of the entry in the project's onscreens file for the language,
 * which ArchiveXL then loads over the game's, opened in the table view on the new row. The project
 * gets the file (and the .xl naming it) when it has none. An entry the project already has opens on
 * its row instead.
 */
async function addLocKeyToProject(b: BridgeClient, entry: LocEntry): Promise<void> {
  const p = requireProject();
  let file: string;
  let index: number;
  if (entry.source === "project" && entry.file && typeof entry.index === "number") {
    file = path.join(p.dir, entry.file);
    index = entry.index;
  } else {
    const language = locLanguage();
    const target = await b.locNewFile(p.dir, p.modName, language);
    file = path.join(p.dir, target.file);
    if (target.created) {
      log.appendLine(`LocKeys: wrote an empty onscreens file, ${target.file}${target.xlWritten ? `, and named it in ${target.xl}` : ""}`);
      explorer.refresh();
    }
    const value = { $type: "localizationPersistenceOnScreenEntry", primaryKey: entry.key, secondaryKey: entry.secondaryKey ?? "", femaleVariant: entry.female, maleVariant: entry.male };
    const op = { op: "add" as const, path: "root.Data.entries.-", value };
    const open = cr2wEditor.documentFor(vscode.Uri.file(file));
    if (open) {
      // Through the open editor, so the add can be undone there and saves with the rest.
      await open.ensureOpen(b);
      index = (await b.getNode(open.doc, "root.Data.entries", 0, 1)).total ?? 0;
      await open.edit(b, [op], `Add ${locKeyOf(entry)}`);
    } else {
      const doc = await b.openDocument({ file });
      try {
        index = (await b.getNode(doc.doc, "root.Data.entries", 0, 1)).total ?? 0;
        await b.patch(doc.doc, [op]);
        await b.saveDocument(doc.doc);
      } finally {
        await b.closeDocument(doc.doc).catch(() => undefined);
      }
    }
    log.appendLine(`LocKeys: added ${locKeyOf(entry)} to ${target.file} as row ${index}`);
    void locTree.rerun().catch(() => undefined);
  }
  const uri = vscode.Uri.file(file);
  cr2wEditor.showRow(uri, index);
  await openTab(uri, cr2wViewTypeFor(file));
  // Show where the entry lives, a new file especially, as an import shows what it wrote.
  await revealWritten(file);
  vscode.window.setStatusBarMessage(`$(edit) REDcode: ${locKeyOf(entry)} is row ${index} of ${path.basename(file)}; change its text, then pack`, 6000);
}

/**
 * A LocKeys click: the entry's onscreens file in the table view, on its row. A project entry opens its
 * file to edit; a game entry opens the game's file, read-only. A bridge older than 0.10.0 gives no file
 * for a game entry, so the click copies the LocKey then, as it used to.
 */
async function openLocEntry(entry: LocEntry): Promise<void> {
  if (!entry.file || typeof entry.index !== "number") {
    await copyText(locKeyOf(entry));
    return;
  }
  let uri: vscode.Uri;
  if (entry.source === "project") {
    if (!project) return;
    uri = vscode.Uri.file(path.join(project.dir, entry.file));
  } else {
    uri = gameUri(entry.file);
  }
  cr2wEditor.showRow(uri, entry.index);
  await openTab(uri, cr2wViewTypeFor(entry.file));
}

/** Opens the record page; without a record, asks for one. */
async function openTweakRecord(arg?: string | TweakNode): Promise<void> {
  const target = tweakTarget(arg) ?? (await pickTweakRecord());
  if (target) tweakPanel.show(target);
}

/** Open In...: the tools that claim a record, and REDcode's own record page. */
async function openTweakRecordIn(arg?: string | TweakNode): Promise<void> {
  const target = tweakTarget(arg);
  if (!target) return;
  const claims = arg && typeof arg !== "string" && arg.kind === "record" ? (arg.claims ?? []) : [...(await tweakClaims.of([{ id: (await tweakDb.record(target))?.id ?? target }])).values()].flat();
  const items: (vscode.QuickPickItem & { command?: string })[] = [
    ...claims.map((c) => ({ label: `Open in ${c.title}`, description: c.extension, command: c.command })),
    { label: "Open Record", description: "REDcode's record page" },
  ];
  const pick = await vscode.window.showQuickPick(items, { title: target, placeHolder: "Open the record in" });
  if (!pick) return;
  if (pick.command) await vscode.commands.executeCommand(pick.command, target);
  else tweakPanel.show(target);
}

/** A quick pick over record paths, searched in the bridge as you type. */
async function pickTweakRecord(): Promise<string | undefined> {
  if (!bridge?.running) {
    await withBridge(async () => undefined);
    return undefined;
  }
  const qp = vscode.window.createQuickPick<vscode.QuickPickItem & { path: string }>();
  qp.title = "Open TweakDB Record";
  qp.placeholder = "Words of the record path, such as jacket or quadra type66 (the first search loads TweakDB, about 12 s)";
  qp.matchOnDescription = true;
  let timer: NodeJS.Timeout | undefined;
  let seq = 0;
  qp.onDidChangeValue((value) => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const mine = ++seq;
      if (value.trim().length < 2) {
        qp.items = [];
        return;
      }
      qp.busy = true;
      try {
        const r = await tweakDb.bridge().tweakSearch(value, undefined, 200);
        if (mine !== seq) return;
        qp.items = r.items.filter((i) => i.path).map((i) => ({ label: i.path!, description: shortType(i.type), path: i.path! }));
        qp.title = `Open TweakDB Record: ${r.total.toLocaleString()} match${r.total === 1 ? "" : "es"}${r.total > 200 ? ", the first 200 shown" : ""}`;
      } catch (e) {
        qp.title = `Open TweakDB Record: ${e instanceof Error ? e.message : String(e)}`;
      } finally {
        if (mine === seq) qp.busy = false;
      }
    }, 250);
  });
  return new Promise((resolve) => {
    qp.onDidAccept(() => {
      resolve(qp.selectedItems[0]?.path ?? (qp.value.trim() || undefined));
      qp.hide();
    });
    qp.onDidHide(() => {
      resolve(undefined);
      qp.dispose();
    });
    qp.show();
  });
}

/**
 * New Tweak from This Record: a TweakXL YAML file under the project's source/resources/r6/tweaks/<mod>
 * that clones the record ($base) or changes it, with every flat listed and commented out.
 */
async function newTweakFromRecord(arg?: string | TweakNode): Promise<void> {
  const target = tweakTarget(arg) ?? (await pickTweakRecord());
  if (!target) return;
  if (!project) {
    void vscode.window.showWarningMessage("REDcode: open a WolvenKit project first. The tweak goes into its source/resources/r6/tweaks folder.");
    return;
  }
  const p = project;
  await withBridge(async () => {
    const record = await tweakDb.record(target);
    if (!record) throw new Error(`No TweakDB record ${target}`);
    const from = record.path ?? record.id;
    const pick = await vscode.window.showQuickPick(
      [
        { label: "$(copy) Clone as a new record", description: `a new record with $base: ${from}`, mode: "clone" as TweakMode },
        { label: "$(edit) Change this record", description: "everything that uses it sees the change", mode: "change" as TweakMode },
      ],
      { title: `New tweak from ${from}` },
    );
    if (!pick) return;
    let newPath: string | undefined;
    if (pick.mode === "clone") {
      const dot = from.indexOf(".");
      const suggestion = dot > 0 ? `${from.slice(0, dot)}.${p.modName}_${from.slice(dot + 1)}` : `${p.modName}.${from}`;
      newPath = (
        await vscode.window.showInputBox({
          title: "The new record's path",
          value: suggestion,
          valueSelection: dot > 0 ? [dot + 1, dot + 1 + p.modName.length] : undefined,
          validateInput: (v) => (/^[A-Za-z_][\w]*(\.[\w$]+)+$/.test(v.trim()) ? undefined : "A path such as Items.MyMod_Jacket: words joined by dots"),
        })
      )?.trim();
      if (!newPath) return;
    }
    const dir = path.join(p.dir, ProjectFolders.resources, "r6", "tweaks", p.modName);
    const base = (newPath ?? from).replace(/^.*\./, "").replace(/[^\w-]/g, "_");
    let file = path.join(dir, `${base}.yaml`);
    for (let n = 2; fs.existsSync(file); n++) file = path.join(dir, `${base}_${n}.yaml`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, tweakYaml(record, pick.mode, newPath));
    log.appendLine(`TweakDB: wrote ${file}`);
    explorer.refresh();
    await vscode.window.showTextDocument(vscode.Uri.file(file));
    // Show where it landed: expand the Project view down to the new file and select it.
    const shown = explorer.nodeFor(file);
    if (shown) await projectView.reveal(shown, { select: true, focus: false, expand: true }).then(undefined, () => undefined);
  });
}

/** A game file by its path, in the editor that suits it, read-only from the archives. */
async function openGameFileByPath(gamePath: string): Promise<void> {
  await withBridge(async () => void (await openTab(gameUri(gamePath), soundViewTypeFor(gamePath) ?? cr2wViewTypeFor(gamePath))));
}

// ---- extract to project, for EDGEdeck ----------------------------------------------------------

/** The arguments of redcode.extractToProject, REDcode request #1 from EDGEdeck. */
interface ExtractToProjectArgs {
  /** A .archive file on disk, such as a mod in EDGEdeck's library. */
  archive: string;
  /** Resource paths (base\...) or hashes inside it. */
  paths: string[];
  /** Replace files the project already has. Off: they are left alone and listed as kept. */
  overwrite?: boolean;
}

/** What redcode.extractToProject returns: project-relative paths, so the caller can show them. */
interface ExtractToProjectResult {
  written: string[];
  /** Already in the project and left alone, because overwrite was off. */
  kept: string[];
  /** Not in the archive, or failed to extract. */
  failed: string[];
}

/**
 * REDcode: extract resources from a mod archive on disk into the open project's source/archive, at
 * their game paths. Called by EDGEdeck by name, with no UI of its own beyond the Project view refresh;
 * EDGEdeck asks the user and calls again with overwrite for the kept ones.
 */
async function extractToProject(args: ExtractToProjectArgs): Promise<ExtractToProjectResult> {
  const p = requireProject();
  if (!args?.archive || !Array.isArray(args.paths)) {
    throw new Error("redcode.extractToProject needs { archive, paths }");
  }
  if (!bridge?.running) {
    throw new Error('The REDbridge process is not running. Run "REDcode: Restart REDbridge".');
  }
  // A hash gets its name from the archive's own listing, so the file lands at its path.
  const listing = (await bridge.openMod(args.archive)).items;
  const byHash = new Map(listing.map((i) => [i.hash, i.name]));
  const result: ExtractToProjectResult = { written: [], kept: [], failed: [] };
  const items: { path: string; outFile: string }[] = [];
  for (const asked of args.paths) {
    const gamePath = byHash.get(asked) ?? asked.replace(/\//g, "\\");
    if (/^\d+$/.test(gamePath)) {
      result.failed.push(asked); // a hash the archive does not name
      continue;
    }
    const outFile = projectPathFor(p, gamePath);
    if (!args.overwrite && fs.existsSync(outFile)) {
      result.kept.push(path.relative(p.dir, outFile));
      continue;
    }
    items.push({ path: gamePath, outFile });
  }
  if (items.length > 0) {
    let r;
    try {
      r = await bridge.extractFromMod(args.archive, items);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      const code = (e as { code?: unknown })?.code;
      throw new Error(code === -32601 || /method not found/i.test(message) ? 'Extracting from a mod archive needs REDbridge 0.7.1 or newer. Run "REDcode: Update REDbridge".' : message);
    }
    const failed = new Set(r.failed.map((f) => f.toLowerCase()));
    for (const it of items) {
      if (failed.has(it.path.toLowerCase())) result.failed.push(it.path);
      else result.written.push(path.relative(p.dir, it.outFile));
    }
  }
  log.appendLine(`Extract to project from ${path.basename(args.archive)}: ${result.written.length} written, ${result.kept.length} already in the project, ${result.failed.length} failed${result.failed.length ? ` (${result.failed.join(", ")})` : ""}`);
  explorer.refresh();
  const first = result.written[0] ? explorer.nodeFor(path.join(p.dir, result.written[0])) : undefined;
  if (first) await projectView.reveal(first, { select: true, focus: false, expand: true }).then(undefined, () => undefined);
  return result;
}

/** A file an import rewrote and the CR2W editor has open is reloaded, unless it has unsaved edits. */
/** REDcodeApi.importFile: one raw file back into source/archive, as Import from Raw does, without its prompts. */
async function apiImportFile(file: string, options?: { template?: string; texture?: string | TextureSetup }): Promise<ImportResult> {
  const p = requireProject();
  if (!bridge?.running) throw new Error('REDbridge is not running. Run "REDcode: Restart REDbridge".');
  const archiveDir = path.join(p.dir, ProjectFolders.archive);
  if (isSoundWav(file)) {
    const s = await bridge.importWavs([path.resolve(file)], archiveDir);
    const soundFiles = s.written.map((w) => path.join(archiveDir, w));
    log.appendLine(`Imported ${path.relative(p.dir, file)} for another extension: ${s.ok ? s.written.join(", ") : s.skipped.map((x) => x.reason).join("; ")}`);
    explorer.refresh();
    await revealWritten(soundFiles[0] && mainWritten(soundFiles));
    return { ok: s.ok, written: soundFiles, texture: null };
  }
  const r = await bridge.importFile(path.resolve(file), path.join(p.dir, ProjectFolders.raw), archiveDir, vscode.workspace.getConfiguration("redcode").get<boolean>("import.keepSettings", true), options?.template, options?.texture);
  const written = r.written.map((w) => path.join(archiveDir, w));
  log.appendLine(`Imported ${path.relative(p.dir, file)} for another extension: ${written.length ? r.written.join(", ") : "nothing written"}`);
  explorer.refresh();
  await reloadImported(written);
  const stem = (f: string) => path.basename(f, path.extname(f)).toLowerCase();
  await revealWritten(written.find((w) => stem(w) === stem(file)) ?? (written[0] && mainWritten(written)));
  return { ok: r.ok, written, mesh: r.mesh, texture: r.texture ?? null };
}

/** Of the files an import wrote, the one to show: a sound import's .opuspak, which holds the sound, else the first. */
function mainWritten(written: string[]): string {
  return written.find((w) => w.toLowerCase().endsWith(".opuspak")) ?? written[0];
}

/** Expands the Project view down to a written file and selects it, without taking the focus. */
async function revealWritten(file: string | undefined): Promise<void> {
  const node = file ? explorer.nodeFor(file) : undefined;
  if (node) await projectView.reveal(node, { select: true, focus: false, expand: true }).then(undefined, () => undefined);
}

/** REDcodeApi.revealInProject: selects a project file or folder in the Project view and focuses the view; false when it is not in the open project. */
async function revealInProject(file: string): Promise<boolean> {
  const node = typeof file === "string" && file && fs.existsSync(file) ? explorer.nodeFor(file) : undefined;
  if (!node) return false;
  return projectView.reveal(node, { select: true, focus: true, expand: true }).then(
    () => true,
    (e) => {
      log.appendLine(`Could not reveal ${file} in the Project view: ${e}`);
      return false;
    },
  );
}

async function reloadImported(written: string[]): Promise<void> {
  if (!bridge?.running) return;
  for (const f of written) {
    const doc = cr2wEditor.documentFor(vscode.Uri.file(f));
    if (!doc) continue;
    if (doc.log.length > 0) {
      void vscode.window.showWarningMessage(`REDcode: ${path.basename(f)} was imported again while it has unsaved edits open; the editor still shows the old file. Revert it (File > Revert File) to see the import, or save to keep your edits over it.`);
      continue;
    }
    await doc.revert(bridge);
    log.appendLine(`Reloaded ${path.basename(f)} in the editor after the import`);
  }
}

/** The redcode task type: one task per project folder, "pack", offered as the default build task. */
function packTask(folder: vscode.WorkspaceFolder | vscode.TaskScope, definition: vscode.TaskDefinition = { type: "redcode", action: "pack" }): vscode.Task {
  const task = new vscode.Task(
    definition,
    folder,
    "pack",
    "redcode",
    new vscode.CustomExecution(async () => packTerminal()),
    [],
  );
  task.group = vscode.TaskGroup.Build;
  task.detail = "Pack the project into packed/ the way WolvenKit does";
  return task;
}

function provideTasks(): vscode.Task[] {
  if (!project) {
    return [];
  }
  const folder = vscode.workspace.workspaceFolders?.find((f) => path.resolve(f.uri.fsPath).toLowerCase() === path.resolve(project!.dir).toLowerCase())
    ?? vscode.workspace.workspaceFolders?.[0];
  return [packTask(folder ?? vscode.TaskScope.Workspace)];
}

function resolveTask(task: vscode.Task): vscode.Task | undefined {
  return task.definition.action === "pack" ? packTask(task.scope ?? vscode.TaskScope.Workspace, task.definition) : undefined;
}

/** A terminal that runs Pack and shows its log lines, closing with 0 on success and 1 on failure. */
function packTerminal(): vscode.Pseudoterminal {
  const output = new vscode.EventEmitter<string>();
  const done = new vscode.EventEmitter<number>();
  const line = (s: string) => output.fire(s.replace(/\r?\n/g, "\r\n") + "\r\n");
  return {
    onDidWrite: output.event,
    onDidClose: done.event,
    open: () => {
      runPack(line).then(
        (summary) => {
          explorer.refresh();
          if (summary.warnings.length > 0) line(`${summary.warnings.length} path(s) with capital letters or spaces; see above.`);
          if (summary.misplacedTweaks.length > 0) line(`${summary.misplacedTweaks.length} tweak file(s) outside r6\\tweaks; see above.`);
          done.fire(0);
        },
        (e) => {
          line(`Pack failed: ${e instanceof Error ? e.message : String(e)}`);
          done.fire(1);
        },
      );
    },
    close: () => undefined,
  };
}

// ---- bridge lifecycle ---------------------------------------------------------------------

/** Starts the REDbridge that waits for this window to come to the front; set while one waits and the game is not known yet. */
let wakeWaiting: (() => void) | undefined;
/** The game folder is among the settings that changed since the last restart. */
let settingsGame = false;

/**
 * The settings name another REDbridge, .NET or game. The window in front starts again at once. The others only take
 * the new setting, or an update in one window starts a REDbridge of about 1 GB in every one of them in the same second
 * (22 at once, EDGEweb, 2027-01-01). One in the middle of something finishes it first.
 */
function settingsChanged(context: vscode.ExtensionContext): void {
  if (updating) return;
  if (!vscode.window.state.focused && bridge?.free(5000) === "busy") {
    restartTimer = setTimeout(() => settingsChanged(context), 5000);
    return;
  }
  const game = settingsGame;
  settingsGame = false;
  if (vscode.window.state.focused) restartBridge(context);
  else restartLater(context, game);
}

/** Ends this window's REDbridge; the next thing that needs it starts one from the settings. */
function restartLater(context: vscode.ExtensionContext, game: boolean): void {
  bridge?.stop();
  bridge = undefined;
  if (game) {
    lastInfo = undefined;
    setGameLoaded(false);
  }
  startBridge(context, undefined, true);
}

/**
 * Starts the bridge from the settings. onReady runs once bridge.info has answered and the version is acceptable. With
 * `later` the process starts at the first call, or when the window comes to the front if it does not know its game yet.
 */
function startBridge(context: vscode.ExtensionContext, onReady?: (info: BridgeInfo) => void, later = false): void {
  wakeWaiting = undefined;
  const config = vscode.workspace.getConfiguration("redcode");
  const configured = config.get<string>("bridgePath", "");
  const exe = resolveBridgeExe(context, configured);
  if (!exe) {
    const hint = configured ? `redcode.bridgePath is set to "${configured}", which is not REDbridge.exe.` : "Run REDcode: Install REDbridge, or set redcode.bridgePath to REDbridge.exe.";
    setGameLoaded(false);
    updateStatus("$(warning) REDcode: bridge not found", hint);
    log.appendLine(`REDbridge.exe not found. ${hint}`);
    if (!offeredInstall) {
      offeredInstall = true;
      void vscode.window
        .showInformationMessage("REDcode needs REDbridge, the local process that hosts WolvenKit's engine. Install the latest release?", "Install REDbridge", "Show log")
        .then((pick) => {
          if (pick === "Install REDbridge") void updateBridge(context, true);
          else if (pick === "Show log") log.show(true);
        });
    }
    return;
  }
  const gamePath = config.get<string>("gamePath", "");
  const dotnetRoot = config.get<string>("dotnetRoot", "") || undefined;

  // --keys: the shared key store's methods (REDbridge 0.18.0; an older one ignores it). REDcode is their keeper.
  const client = new BridgeClient({ exe, gamePath, dotnetRoot, keys: true, idleMs: 30 * 60_000 });
  bridge = client;
  /** bridge.info answered: REDbridge started, so a later exit is a crash, not a broken install. */
  let answered = false;
  /** The exit handler has said why it stopped: bridge.info's rejection (the connection gone) must not overwrite it. */
  let exited = false;
  client.on("log", (line) => log.appendLine(line));
  client.on("error", (error) => {
    if (client !== bridge) return;
    setGameLoaded(false);
    updateStatus("$(error) REDcode: bridge failed to start", error.message);
    log.appendLine(`Could not start the bridge: ${error.message}`);
    void explainStartFailure(dotnetRoot);
  });
  client.on("exit", (code, signal, lastWords) => {
    if (client !== bridge) return;
    exited = true;
    setGameLoaded(false);
    // A crash REDcode ended after .NET's last words has no exit code (EDGEweb's RS1 run said "exit code null"): name the words.
    const how = lastWords ? `crashed ("${lastWords}")` : code !== null ? `stopped (exit code ${code})` : `stopped (ended by ${signal ?? "the system"})`;
    log.appendLine(`Bridge exited with code ${code}${signal ? `, signal ${signal}` : ""}${lastWords ? `, after "${lastWords}"` : ""}.`);
    if (updateInProgress(exe)) {
      // Another window stopped this bridge to rebuild the checkout: wait for it, then restart on the new build.
      updateStatus("$(sync~spin) REDcode: bridge updating in another window", exe);
      void vscode.window.showInformationMessage("REDcode: REDbridge is being updated in another window. It restarts here when the update finishes.");
      void waitForUpdate(exe).then((finished) => {
        if (client !== bridge) return; // restarted by hand meanwhile
        if (!finished) {
          updateStatus("$(debug-disconnect) REDcode: bridge stopped", 'The update in another window did not finish. Run "REDcode: Restart REDbridge".');
          return;
        }
        if (!vscode.window.state.focused) {
          restartLater(context, false);
          return;
        }
        restartBridge(context, (info) => {
          const text = `REDcode: REDbridge restarted after the update in another window, now ${info.version}.`;
          log.appendLine(text);
          void vscode.window.showInformationMessage(text);
        });
      });
      return;
    }
    // .NET's own exception before REDbridge ever answered: its files are missing or broken, and starting it again
    // would fail the same way. One message, not three (EDGEweb's RS-R2 run: the restart's warning, the stop's and this).
    if (!answered && code === 0xe0434352) {
      updateStatus("$(error) REDcode: bridge failed to start", "REDbridge failed with a .NET error: its files may be missing or broken. Install it again, or rebuild it.");
      void explainStartFailure(dotnetRoot, code);
      return;
    }
    if (code !== 0 && Date.now() - lastAutoRestart > 60_000) {
      // It stopped by itself (a crash): start it again once, so searches and views work on. Open views reload what they need.
      lastAutoRestart = Date.now();
      log.appendLine("REDbridge stopped by itself: starting it again.");
      void vscode.window.showWarningMessage(`REDcode: REDbridge ${how} and was started again. What it was doing did not finish.`, "Show log").then((pick) => {
        if (pick === "Show log") log.show(true);
      });
      restartBridge(context);
      return;
    }
    updateStatus("$(debug-disconnect) REDcode: bridge stopped", `It ${how}. Run "REDcode: Restart REDbridge".`);
    void vscode.window.showWarningMessage(`REDcode: the bridge ${how}.`, "Restart REDbridge", "Show log").then((pick) => {
      if (pick === "Restart REDbridge") restartBridge(context);
      else if (pick === "Show log") log.show(true);
    });
    if (code !== 0) void explainStartFailure(dotnetRoot, code);
  });
  const hello = () => client
    .info()
    .then((info) => {
      answered = true;
      if (client !== bridge) return;
      if (compareVersions(info.version, MinBridgeVersion) < 0) {
        setGameLoaded(false);
        updateStatus("$(warning) REDcode: bridge is out of date", `REDbridge ${info.version} found, ${MinBridgeVersion} or later needed. Run "npm run update" in the REDbridge folder, then "REDcode: Restart REDbridge".`);
        log.appendLine(`REDbridge ${info.version} is older than this extension needs (${MinBridgeVersion}). Run "npm run update" in the REDbridge folder, then restart the bridge.`);
        void vscode.window
          .showWarningMessage(`REDcode: REDbridge ${info.version} is older than this extension needs (${MinBridgeVersion}).`, "Update REDbridge", "Show log")
          .then((pick) => {
            if (pick === "Update REDbridge") void updateBridge(context, false);
            else if (pick === "Show log") log.show(true);
          });
        return;
      }
      lastInfo = info;
      onReady?.(info);
      void checkForNewerRelease(exe, info.version);
      if (info.gameLoaded) {
        bridgeSummary = `${info.files.toLocaleString()} files  $(server-process) REDbridge ${info.version}`;
        bridgeTooltip = `${info.archives} archives from ${info.gameDir}\nREDbridge ${info.version}, WolvenKit ${info.wolvenKit}`;
        setGameLoaded(true);
        updateStatus();
        // reload, not refresh: a filter or search that could not read while the bridge was down reads now.
        assets.reload();
        oldSectors?.watch();
      } else {
        setGameLoaded(false);
        updateStatus("$(warning) REDcode: no game loaded", "Set redcode.gamePath to the Cyberpunk 2077 folder");
      }
    })
    .catch((e) => {
      if (client !== bridge) return;
      log.appendLine(`bridge.info failed: ${e}`);
      // REDbridge exited before it answered: the exit handler's status says why (EDGEweb's RS-R3 run saw "bridge
      // error" with "Pending response rejected since connection got disposed" in place of "failed to start").
      if (exited) return;
      updateStatus("$(error) REDcode: bridge error", String(e));
    });
  const starting = () => {
    wakeWaiting = undefined;
    setGameLoaded(false);
    updateStatus("$(sync~spin) REDcode: starting bridge", exe);
    log.appendLine(`Starting ${exe}`);
  };
  if (later) {
    log.appendLine(`${exe} starts when something needs it.`);
    client.startWhenNeeded();
    client.once("woken", () => {
      if (client !== bridge) return;
      if (gameLoaded) log.appendLine(`Starting ${exe}`);
      else starting();
      void hello();
    });
    if (gameLoaded) return; // what the window shows still holds, and the status line with it
    updateStatus("$(circuit-board) REDcode", "REDbridge starts when this window is used.");
    wakeWaiting = () => {
      if (client === bridge) void client.info().catch(() => undefined);
    };
    if (vscode.window.state.focused) wakeWaiting(); // it came to the front meanwhile
    else assets.reload(); // Game Assets in sight asks for its folders, which starts it
    return;
  }
  starting();
  client.start();
  void hello();
}

function restartBridge(context: vscode.ExtensionContext, onReady?: (info: BridgeInfo) => void): void {
  bridge?.stop();
  bridge = undefined;
  lastInfo = undefined;
  startBridge(context, onReady);
}

/**
 * Stop REDbridge: every REDcode window and assistant that is not using its REDbridge ends it, to free its memory. Each
 * starts it again by itself when it needs it.
 */
async function stopBridges(): Promise<void> {
  const answers = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "REDcode: stopping REDbridge where it is not used" }, () => askFree());
  const text = freeText(answers);
  log.appendLine(text);
  void vscode.window.showInformationMessage(`REDcode: ${text}`);
}

/** Stops the bridge and waits for the process to go, so its exe can be replaced. */
async function stopBridgeAndWait(): Promise<void> {
  const client = bridge;
  bridge = undefined;
  lastInfo = undefined;
  setGameLoaded(false);
  if (client) {
    await client.stopAndWait();
  }
}

// ---- bridge update and install --------------------------------------------------------------

/**
 * Update REDbridge and Install REDbridge. Stops the bridge, replaces it, starts it again and reports the
 * versions. A bridge that runs from a git checkout is pulled and rebuilt there, which is the
 * developer's path; forceRelease skips that. Anything else gets the latest GitHub release unpacked
 * under the extension's storage, with redcode.bridgePath pointed at it, so nobody types a path.
 */
async function updateBridge(context: vscode.ExtensionContext, forceRelease: boolean): Promise<void> {
  if (updating) {
    void vscode.window.showInformationMessage("REDcode: a bridge update is already running.");
    return;
  }
  updating = true;
  clearTimeout(restartTimer);
  const config = vscode.workspace.getConfiguration("redcode");
  const exe = resolveBridgeExe(context, config.get<string>("bridgePath", ""));
  const checkout = exe && !forceRelease ? findCheckout(exe) : undefined;
  const before = lastInfo?.version;
  const appendLine = (line: string) => log.appendLine(line);
  let stopped = false;
  let markerExe: string | undefined;
  try {
    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: checkout ? "REDcode: updating the bridge from its checkout" : "REDcode: installing REDbridge" },
      async (progress) => {
        let shown = 0;
        const report = (message: string, fraction?: number) => {
          const pct = fraction === undefined ? undefined : Math.round(fraction * 100);
          progress.report({ message, increment: pct === undefined ? undefined : pct - shown });
          if (pct !== undefined) shown = pct;
        };
        if (checkout) {
          report("stopping the bridge");
          await stopBridgeAndWait();
          await pauseGameTab(() => report("waiting for the game to answer, up to a minute"));
          stopped = true;
          // Every VS Code window runs its own bridge; any other one on this exe holds the files the build replaces.
          // The marker tells the windows whose bridges stop that an update is running, so they wait and restart.
          if (exe) writeUpdateMarker(exe);
          markerExe = exe;
          const others = exe ? await processesUsing(exe) : [];
          if (others.length > 0) {
            const pick = await vscode.window.showWarningMessage(
              `${others.length} other REDbridge process${others.length === 1 ? " runs" : "es run"} from this checkout, most likely in other VS Code windows. Stop ${others.length === 1 ? "it" : "them"} so the build can replace the files?`,
              { modal: true, detail: "Those windows show \"bridge stopped\" until you run REDcode: Restart REDbridge in them." },
              "Stop and update",
            );
            if (pick !== "Stop and update") {
              log.appendLine(`Bridge update cancelled: ${others.length} other process(es) use ${exe} (${others.join(", ")}).`);
              return;
            }
            report(`stopping ${others.length} other bridge process(es)`);
            const left = await stopProcesses(others);
            log.appendLine(`Stopped other bridge process(es) ${others.filter((p) => !left.includes(p)).join(", ") || "none"}${left.length ? `; still running: ${left.join(", ")}` : ""}`);
            if (left.length > 0) {
              throw new Error(`REDbridge process(es) ${left.join(", ")} would not stop. Close the VS Code windows that run them and try again.`);
            }
          }
          updateStatus("$(sync~spin) REDcode: updating bridge", checkout);
          log.appendLine(`Updating the bridge checkout at ${checkout} (npm run update)`);
          await updateCheckout(checkout, appendLine, report);
          return;
        }
        report("asking GitHub for the latest release");
        const release = await latestRelease(config.get<string>("bridgeRepository", "Edgemodders/REDbridge"));
        if (!forceRelease && before && compareVersions(release.version, before) <= 0) {
          log.appendLine(`REDbridge ${before} is the latest release (${release.tag}).`);
          void vscode.window.showInformationMessage(`REDcode: REDbridge ${before} is already the latest release.`);
          return;
        }
        await stopBridgeAndWait();
        await pauseGameTab(() => report("waiting for the game to answer, up to a minute"));
        stopped = true;
        updateStatus("$(sync~spin) REDcode: installing bridge", release.url);
        const installed = await installRelease(release, managedDir(storage.fsPath, release.version), appendLine, report);
        await config.update("bridgePath", installed, vscode.ConfigurationTarget.Global);
      },
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    log.appendLine(`Bridge update failed: ${message}`);
    void vscode.window.showErrorMessage(`REDcode: the bridge update failed. ${message}`, "Show log").then((pick) => pick && log.show(true));
  } finally {
    // Cleared on success and on failure alike, so the other windows restart on whatever build is there.
    if (markerExe) clearUpdateMarker(markerExe);
  }
  if (stopped) {
    restartBridge(context, (info) => {
      const text = before && before !== info.version ? `REDcode: REDbridge ${before} → ${info.version}.` : `REDcode: REDbridge ${info.version} is running.`;
      log.appendLine(text);
      void vscode.window.showInformationMessage(text);
    });
  }
  // The settings change above fires its event before update() resolves, but a late one must not restart the bridge twice.
  setTimeout(() => (updating = false), 1000);
}

/** Once per session, asks GitHub whether a newer release exists than the running bridge. Not for checkouts, which are usually ahead. */
async function checkForNewerRelease(exe: string, current: string): Promise<void> {
  const config = vscode.workspace.getConfiguration("redcode");
  if (offeredUpdate || !config.get<boolean>("bridgeUpdateCheck", true) || findCheckout(exe)) {
    return;
  }
  offeredUpdate = true;
  try {
    const release = await latestRelease(config.get<string>("bridgeRepository", "Edgemodders/REDbridge"));
    if (compareVersions(release.version, current) > 0) {
      log.appendLine(`REDbridge ${release.version} is available; ${current} is running.`);
      const pick = await vscode.window.showInformationMessage(`REDcode: REDbridge ${release.version} is available; ${current} is running.`, "Update REDbridge", "Release notes");
      if (pick === "Update REDbridge") void vscode.commands.executeCommand("redcode.updateBridge");
      else if (pick === "Release notes") void vscode.env.openExternal(vscode.Uri.parse(release.url));
    }
  } catch (e) {
    log.appendLine(`Update check skipped: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** After the bridge fails to start: when no .NET 10 runtime is installed, say so and offer the install. */
async function explainStartFailure(dotnetRoot: string | undefined, code?: number | null): Promise<void> {
  // 0xE0434352 is .NET's own unhandled exception: the runtime ran, so it is there. A missing or broken file in
  // REDbridge's folder ends it so (EDGEweb's RS run: a scratch build folder that had lost files was blamed on .NET).
  // Said once per start, Restart REDbridge included, since REDcode no longer starts it again by itself.
  if (code === 0xe0434352) {
    log.appendLine("REDbridge failed with a .NET error (0xE0434352): .NET is installed; REDbridge's own files may be missing or broken.");
    const pick = await vscode.window.showErrorMessage("REDcode: REDbridge failed with a .NET error. Its files may be missing or broken: install it again.", "Install REDbridge", "Show log");
    if (pick === "Install REDbridge") void vscode.commands.executeCommand("redcode.installBridge");
    else if (pick === "Show log") log.show(true);
    return;
  }
  if (offeredDotnet) {
    return;
  }
  const check = await checkDotnetRuntime(dotnetRoot);
  if (check.ok) {
    return;
  }
  offeredDotnet = true;
  log.appendLine(`No .NET 10 runtime found through ${check.dotnet}${check.runtimes.length ? `; installed: ${check.runtimes.join("; ")}` : ""}.`);
  const pick = await vscode.window.showErrorMessage("REDcode: the bridge needs the .NET 10 runtime, which is not installed.", "Install with winget", "Download page", "Show log");
  if (pick === "Install with winget") {
    const terminal = vscode.window.createTerminal("REDcode: install .NET 10");
    terminal.show();
    terminal.sendText(DotnetInstallCommand, true);
    void vscode.window.showInformationMessage("REDcode: when winget has finished, run REDcode: Restart REDbridge.");
  } else if (pick === "Download page") {
    void vscode.env.openExternal(vscode.Uri.parse(DotnetDownloadUrl));
  } else if (pick === "Show log") {
    log.show(true);
  }
}

/** The configured path (a file, or a folder containing REDbridge.exe), else a bridge bundled under the extension, else REDbridge on PATH. */
function resolveBridgeExe(context: vscode.ExtensionContext, configured: string): string | undefined {
  if (configured) {
    const asFile = isFile(configured) ? configured : undefined;
    const inFolder = path.join(configured, "REDbridge.exe");
    return asFile ?? (isFile(inFolder) ? inFolder : undefined);
  }
  const bundled = path.join(context.extensionPath, "bridge", "REDbridge.exe");
  if (fs.existsSync(bundled)) {
    return bundled;
  }
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    const candidate = path.join(dir, "REDbridge.exe");
    if (dir && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

/** Compares dotted version strings numerically: negative when a is older than b. */
function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

function isFile(p: string): boolean {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

async function withBridge(action: (b: BridgeClient) => Promise<void>): Promise<void> {
  if (!bridge?.running) {
    const pick = await vscode.window.showWarningMessage("The REDbridge process is not running.", "Restart REDbridge", "Show log");
    if (pick === "Show log") {
      log.show(true);
    } else if (pick === "Restart REDbridge") {
      await vscode.commands.executeCommand("redcode.restartBridge");
    }
    return;
  }
  try {
    await action(bridge);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    log.appendLine(`Error: ${message}`);
    void vscode.window.showErrorMessage(`REDcode: ${message}`);
  }
}

// ---- status -------------------------------------------------------------------------------

let bridgeSummary = "";
let bridgeTooltip = "";

let gameLoaded: boolean | undefined;

function setGameLoaded(loaded: boolean): void {
  void vscode.commands.executeCommand("setContext", "redcode.gameLoaded", loaded);
  keys?.refresh();
  if (loaded !== gameLoaded) {
    gameLoaded = loaded;
    // A new bridge process has not loaded TweakDB; drop what the old one gave.
    tweakDb?.reset();
    tweakTree?.refresh();
  }
}

/** With no arguments, shows the normal state: project name and bridge summary. */
function updateStatus(text?: string, tooltip?: string): void {
  if (text !== undefined) {
    status.text = text;
    status.tooltip = tooltip;
    return;
  }
  const parts = [project ? `$(package) ${project.name}` : "$(circuit-board) REDcode", bridgeSummary].filter(Boolean);
  status.text = parts.join("  ");
  status.tooltip = [project ? `Project: ${project.file}` : "No project open", bridgeTooltip].filter(Boolean).join("\n");
}

// ---- commands: game assets ----------------------------------------------------------------

/** Search-as-you-type over the archives. Resolves with the chosen file, or undefined. */
async function pickGameFile(b: BridgeClient, placeholder: string): Promise<GameFileInfo | undefined> {
  const picker = vscode.window.createQuickPick<vscode.QuickPickItem & { file: GameFileInfo }>();
  picker.placeholder = placeholder;
  picker.matchOnDescription = true;
  let timer: NodeJS.Timeout | undefined;
  let latest = 0;

  const update = async (query: string) => {
    const mine = ++latest;
    if (query.trim().length < 3) {
      picker.items = [];
      picker.title = "Type at least 3 characters";
      return;
    }
    picker.busy = true;
    try {
      const result = await b.search(query.trim(), 200);
      if (mine !== latest) {
        return;
      }
      picker.title = `${result.total.toLocaleString()} matches${result.total > result.items.length ? `, showing ${result.items.length}` : ""}`;
      picker.items = result.items.map((file) => ({
        label: path.basename(file.name),
        description: path.dirname(file.name),
        detail: `${file.archive}  ${file.size.toLocaleString()} bytes`,
        file,
      }));
    } finally {
      if (mine === latest) {
        picker.busy = false;
      }
    }
  };

  picker.onDidChangeValue((value) => {
    clearTimeout(timer);
    timer = setTimeout(() => void update(value), 150);
  });

  return new Promise((resolve) => {
    picker.onDidAccept(() => {
      resolve(picker.selectedItems[0]?.file);
      picker.hide();
    });
    picker.onDidHide(() => {
      resolve(undefined);
      picker.dispose();
    });
    picker.show();
  });
}

async function openJsonOf(b: BridgeClient, gamePath: string): Promise<void> {
  const outFile = path.join(storage.fsPath, "json", `${gamePath}.json`);
  await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Converting ${path.basename(gamePath)}` }, async () => {
    const result = await b.toJson(gamePath, outFile);
    log.appendLine(`cr2w.toJson ${gamePath} -> ${result.file} (${result.bytes.toLocaleString()} bytes)`);
  });
  await showJson(outFile);
}

async function showJson(file: string): Promise<void> {
  const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(file));
  await vscode.languages.setTextDocumentLanguage(doc, "json");
  await vscode.window.showTextDocument(doc, { preview: false });
}

async function openGameFileAsJson(b: BridgeClient): Promise<void> {
  const file = await pickGameFile(b, "Search game files (file name or path), then pick one to open as JSON");
  if (file) {
    await openJsonOf(b, file.name);
  }
}

/** Opens a game file in the CR2W editor, read-only, straight from the archives through the redcode-game scheme. */
async function openAssetInEditor(node: AssetNode): Promise<void> {
  if (node.kind !== "file") {
    return;
  }
  if (!bridge?.running) {
    await withBridge(async () => undefined);
    return;
  }
  await openTab(gameUri(node.file.name), soundViewTypeFor(node.file.name) ?? cr2wViewTypeFor(node.file.name));
}

/** Which rows of Game Assets have Open In...: the ones of a type some tool claims (src/opens.ts). */
function showClaimedKinds(): void {
  const kinds: Record<string, string> = { mesh: "mesh", mlsetup: "mlsetup", mltemplate: "mltemplate", xbm: "texture" };
  const claimed = Object.entries(kinds).filter(([type]) => claimsForFile(`x.${type}`, tweakClaims.files).length);
  void vscode.commands.executeCommand("setContext", "redcode.claimedKinds", ["assetFile.claimed", ...claimed.map(([, kind]) => `assetFile.${kind}`)]);
}

/** Open In... on a game file: the tools that claim its type, and REDcode's own view of it last. */
async function openFileIn(node?: AssetNode): Promise<void> {
  if (node?.kind !== "file") return;
  const file = node.file.name;
  const items: (vscode.QuickPickItem & { claim?: FileClaim })[] = [
    ...claimsForFile(file, tweakClaims.files).map((claim) => ({ label: claim.label, description: claim.extension, claim })),
    { label: "Open in REDcode", description: "the same as a click" },
  ];
  const pick = await vscode.window.showQuickPick(items, { title: path.win32.basename(file), placeHolder: "Open the file in" });
  if (!pick) return;
  if (pick.claim) await vscode.commands.executeCommand(pick.claim.command, fileArg(pick.claim, file));
  else await vscode.commands.executeCommand(isGameTexture(file) ? "redcode.openTexture" : "redcode.openAssetInEditor", node);
}

/** The audio player for a .wem or .opus, the sound list for an .opusinfo, else undefined. */
function soundViewTypeFor(file: string): string | undefined {
  const ext = path.extname(file).toLowerCase();
  return ext === ".wem" || ext === ".opus" ? AudioViewType : ext === ".opusinfo" ? SoundsViewType : undefined;
}

async function openAssetAsJson(b: BridgeClient, node: AssetNode): Promise<void> {
  if (node.kind === "file") {
    await openJsonOf(b, node.file.name);
  }
}

// ---- Search and Filter in Game Assets and Project (the owner's rule of 2026-12-20) ------------

/**
 * Search... in Game Assets: game files by loose words and clothing items by in-game name or TweakDB id
 * (issue #28). The hits land in the view as they are typed and stay until Clear the Search.
 */
async function searchGameFiles(): Promise<void> {
  await vscode.commands.executeCommand("redcode.assets.focus");
  showViewInput({
    title: "Search Game Files",
    placeholder: "Words of a file path or an item: osprey, jacket leather, Items.CasualShoes_01_basic_01 (empty clears the search)",
    prompt: "Files with every word in their path, and clothing items by in-game name or TweakDB id, with their meshes. Enter or click away keeps the search.",
    value: assets.searchQuery,
    delay: 400,
    apply: (words) => assets.setSearch(words),
  });
}

/** Filter... in Game Assets: narrows the tree, or the search's hits, to what matches exactly. */
async function filterAssets(): Promise<void> {
  if (!bridge?.running) {
    void vscode.window.showWarningMessage(`REDcode: the bridge is not running, so Game Assets cannot be filtered. Run "REDcode: Restart REDbridge".`);
    return;
  }
  await vscode.commands.executeCommand("redcode.assets.focus");
  showViewInput({
    title: "Filter Game Assets",
    placeholder: "Part of a path: osprey mesh, *.xbm, ep1\\weapons\\*.mesh (empty clears the filter)",
    prompt: "Every word must be in the path (an item's name or id too); * and ? are wildcards; case does not matter. Enter or click away keeps the filter.",
    value: assets.filterPattern,
    delay: 350,
    apply: (words) => assets.setFilter(words),
  });
}

/** Filter... in the Project view: names and paths only, so the Project view has no Search. */
async function filterProject(): Promise<void> {
  await vscode.commands.executeCommand("redcode.project.focus");
  showViewInput({
    title: "Filter the Project",
    placeholder: "Part of a path: osprey mesh, *.xbm, raw\\*.glb (empty clears the filter)",
    prompt: "Every word must be in the path; * and ? are wildcards; case does not matter. Enter or click away keeps the filter.",
    value: explorer.filter?.pattern ?? "",
    delay: 150,
    apply: (words) => explorer.setFilter(words),
  });
}

/** New File... (docs/design/new-file.md) on a Project view folder, a root, the project, or from the palette. */
async function newFileCommand(b: BridgeClient, node?: ProjectNode): Promise<void> {
  const p = requireProject();
  const dir = node && node.kind !== "file" ? node.dir : undefined;
  await newFile(
    {
      project: p,
      bridge: b,
      pickGameFile: () =>
        new Promise<GameFileInfo | undefined>((resolve) => {
          showGameSearch(b, itemIndex, { open: async (file) => resolve(file), openAsJson: async () => undefined, log: (line) => log.appendLine(line) }, {
            pickOnly: true,
            placeholder: "Search the game for the file to start from",
            onHide: (picked) => {
              if (!picked) resolve(undefined);
            },
          });
        }),
      done: async (file) => {
        explorer.refresh();
        await revealWritten(file);
        await openProjectFile({ kind: "file", file });
      },
      log: (line) => log.appendLine(line),
    },
    dir,
  );
}

/** The files a node stands for: one file, or everything under a folder. */
async function filesOf(b: BridgeClient, node: AssetNode, title: string): Promise<GameFileInfo[]> {
  if (node.kind === "file") {
    return [node.file];
  }
  // In a filtered tree or the search's hits, a folder stands for the files shown under it, not the whole folder.
  const shown = assets.shownFiles();
  if (shown) {
    const prefix = node.path.toLowerCase() + "\\";
    return shown.filter((f) => f.name.toLowerCase().startsWith(prefix));
  }
  return vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `${title}: listing ${node.name}` }, (progress) =>
    assets.collect(b, node.path, (n) => progress.report({ message: `${n.toLocaleString()} files` })),
  );
}

async function addToProject(b: BridgeClient, node: AssetNode, options: { replace?: boolean; files?: GameFileInfo[] } = {}): Promise<void> {
  const p = requireProject();
  // files: several game files at once (the sector view's Add Meshes to Project), asked about together.
  const files = options.files?.length ? options.files : await filesOf(b, node, "Add to project");
  if (node.kind === "folder" && files.length > 200) {
    const ok = await vscode.window.showWarningMessage(`Add ${files.length.toLocaleString()} files from ${node.path} to ${p.name}?`, { modal: true }, "Add");
    if (ok !== "Add") {
      return;
    }
  }
  let items = files.map((f) => ({ path: f.name, outFile: projectPathFor(p, f.name) }));
  // A file already in the project may hold the modder's changes: never write the game's over it unasked.
  const there = items.filter((i) => fs.existsSync(i.outFile));
  if (there.length && !options.replace) {
    if (items.length === 1) {
      const name = path.basename(items[0].path);
      const pick = await vscode.window.showWarningMessage(
        `${name} is already in ${p.name}.`,
        { modal: true, detail: "Replace It puts the game's file over the project's copy, and any change made to that copy is lost." },
        "Open the Project's Copy",
        "Replace It",
      );
      if (pick === "Open the Project's Copy") {
        await vscode.commands.executeCommand("vscode.open", vscode.Uri.file(items[0].outFile));
        const shown = explorer.nodeFor(items[0].outFile);
        if (shown) await projectView.reveal(shown, { select: true, focus: false }).then(undefined, () => undefined);
        return;
      }
      if (pick !== "Replace It") return;
    } else {
      const pick = await vscode.window.showWarningMessage(
        `${there.length.toLocaleString()} of these ${items.length.toLocaleString()} files are already in ${p.name}.`,
        { modal: true, detail: "Add the Others leaves the project's copies as they are. Replace All puts the game's files over them, and any change made to them is lost." },
        "Add the Others",
        "Replace All",
      );
      if (!pick) return;
      if (pick === "Add the Others") {
        const skip = new Set(there);
        items = items.filter((i) => !skip.has(i));
        if (!items.length) {
          void vscode.window.showInformationMessage(`Every one of these files is already in ${p.name}.`);
          return;
        }
      }
    }
  }
  // An editor open on a file about to be replaced would keep the old one: close it first (it asks about unsaved changes).
  const replacing = new Set(items.filter((i) => fs.existsSync(i.outFile)).map((i) => path.resolve(i.outFile).toLowerCase()));
  if (replacing.size) {
    const tabs = vscode.window.tabGroups.all.flatMap((g) => g.tabs).filter((t) => {
      const input = t.input;
      const uri = input instanceof vscode.TabInputText || input instanceof vscode.TabInputCustom ? input.uri : undefined;
      return uri?.scheme === "file" && replacing.has(path.resolve(uri.fsPath).toLowerCase());
    });
    if (tabs.length && !(await vscode.window.tabGroups.close(tabs))) return;
  }
  const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Adding ${items.length.toLocaleString()} file(s) to ${p.name}` }, () => b.extractMany(items));
  log.appendLine(`Added ${result.extracted} file(s), ${result.bytes.toLocaleString()} bytes, to ${p.name}${result.failed.length ? `; failed: ${result.failed.join(", ")}` : ""}`);
  explorer.refresh();
  // Show what was added in the Project view, expanded down to it: editing it is the likely next step.
  const added = explorer.nodeFor(node.kind === "folder" ? projectPathFor(p, node.path) : items[0]?.outFile ?? "");
  if (added && result.extracted > 0) {
    await projectView.reveal(added, { select: true, focus: false, expand: node.kind === "folder" }).then(undefined, (e) => log.appendLine(`Could not reveal ${JSON.stringify(added)}: ${e}`));
  }
  if (result.failed.length) {
    void vscode.window.showWarningMessage(`REDcode: ${result.failed.length} file(s) could not be added. See the log.`);
  } else if (node.kind === "folder") {
    void vscode.window.showInformationMessage(`Added ${result.extracted.toLocaleString()} files to ${p.name}.`);
  }
}

/** Add to Library (REDcode issue #19), on a file in Game Assets or under a project's source/archive. */
async function addNodeToLibrary(b: BridgeClient, node: AssetNode | ProjectNode, context: vscode.ExtensionContext): Promise<void> {
  if (node.kind !== "file") return;
  const file = node.file;
  if (typeof file !== "string") return addToLibrary(b, { path: file.name }, context, log);
  const p = requireProject();
  // A made clip (its record, or its .anims): the anim item EDGEfab #7 agreed (REDcode issue #39).
  const clip = madeClipOf(p.dir, file);
  if (clip) return addClipToLibrary(b, clip, { name: p.name, dir: p.dir }, context, log);
  const gamePath = gamePathOf(p, file);
  if (!gamePath) {
    void vscode.window.showWarningMessage("REDcode: Add to Library takes files under the project's source/archive.");
    return;
  }
  return addToLibrary(b, { path: gamePath, project: { name: p.name, dir: p.dir } }, context, log);
}

async function extractTo(b: BridgeClient, node: AssetNode): Promise<void> {
  const picked = await vscode.window.showOpenDialog({ canSelectFiles: false, canSelectFolders: true, canSelectMany: false, openLabel: "Extract here", title: "Choose a folder to extract into" });
  if (!picked?.[0]) {
    return;
  }
  const root = picked[0].fsPath;
  const files = await filesOf(b, node, "Extract");
  const items = files.map((f) => ({ path: f.name, outFile: path.join(root, ...f.name.split("\\")) }));
  const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Extracting ${items.length.toLocaleString()} file(s)` }, () => b.extractMany(items));
  log.appendLine(`Extracted ${result.extracted} file(s), ${result.bytes.toLocaleString()} bytes, to ${root}${result.failed.length ? `; failed: ${result.failed.join(", ")}` : ""}`);
  void vscode.window.showInformationMessage(`Extracted ${result.extracted.toLocaleString()} file(s) to ${root}.`);
}

/** Converts an archive texture to PNG and shows it in the viewer. */
async function openTexture(b: BridgeClient, node: AssetNode): Promise<void> {
  if (node.kind !== "file") {
    return;
  }
  const f = node.file;
  const png = textures.pngForGamePath(f.name);
  await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Converting ${path.basename(f.name)}` }, async () => {
    const result = await b.toPng(f.name, png);
    log.appendLine(`texture.toPng ${f.name} -> ${result.file} (${result.bytes.toLocaleString()} bytes)`);
  });
  textures.show({ title: path.basename(f.name), subtitle: `${f.name}  ${f.archive}  ${f.size.toLocaleString()} bytes`, png });
}

async function copyAssetPath(node: AssetNode): Promise<void> {
  await copyText(node.kind === "file" ? node.file.name : node.path);
}

/** Open With... in the Project view: VS Code's editor picker, which only the Explorer offers by itself. */
async function openProjectFileWith(node: ProjectNode): Promise<void> {
  if (node.kind !== "file") return;
  const uri = vscode.Uri.file(node.file);
  try {
    await vscode.commands.executeCommand("explorer.openWith", uri);
  } catch {
    await vscode.commands.executeCommand("vscode.open", uri);
    await vscode.commands.executeCommand("workbench.action.reopenWithEditor");
  }
}

/** Copy Path in the Project view: the full path on disk of a file, folder, root or the project folder. */
async function copyProjectPath(node: ProjectNode): Promise<void> {
  await copyText(node.kind === "file" ? node.file : node.dir);
}

async function copyText(text: string): Promise<void> {
  await vscode.env.clipboard.writeText(text);
  vscode.window.setStatusBarMessage(`$(copy) Copied ${text}`, 3000);
}

// ---- commands: project files --------------------------------------------------------------

const TextLike = new Set([".json", ".yaml", ".yml", ".tweak", ".reds", ".lua", ".txt", ".md", ".xml", ".csv", ".xl", ".ini", ".toml", ".js", ".ts"]);

async function openProjectFile(node: ProjectNode): Promise<void> {
  if (node.kind !== "file") {
    return;
  }
  if (isTexture(node.file)) {
    await openTab(vscode.Uri.file(node.file), textureViewTypeFor(node.file));
    return;
  }
  const sound = soundViewTypeFor(node.file);
  if (sound) {
    await openTab(vscode.Uri.file(node.file), sound);
    return;
  }
  if (opensInCr2wEditor(node.file)) {
    await openTab(vscode.Uri.file(node.file), cr2wViewTypeFor(node.file));
    return;
  }
  const ext = path.extname(node.file).toLowerCase();
  const inArchive = project ? gamePathOf(project, node.file) !== undefined : false;
  if (inArchive && !TextLike.has(ext)) {
    await withBridge((b) => openProjectFileAsJson(b, node));
    return;
  }
  // VS Code picks the editor: its image and audio preview for .png, .jpg, .wav and the like, the
  // text editor for .gltf, .json and .yaml, its binary placeholder for the rest. Opening every file
  // as text failed on a binary one such as an exported .png.
  await vscode.commands.executeCommand("vscode.open", vscode.Uri.file(node.file), { preview: true });
}

async function openProjectFileAsJson(b: BridgeClient, node: ProjectNode): Promise<void> {
  if (node.kind !== "file") {
    return;
  }
  const p = requireProject();
  const rel = path.relative(p.dir, node.file);
  const outFile = path.join(storage.fsPath, "project-json", p.name, `${rel}.json`);
  await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Converting ${path.basename(node.file)}` }, async () => {
    const result = await b.fileToJson(node.file, outFile);
    log.appendLine(`cr2w.fileToJson ${rel} -> ${result.file} (${result.bytes.toLocaleString()} bytes)`);
  });
  jsonSources.set(pathKey(outFile), node.file);
  await showJson(outFile);
  updateJsonContext();
}

// ---- commands: JSON back to the project ---------------------------------------------------

/** JSON files written by openProjectFileAsJson, and the project file each one came from. */
const jsonSources = new Map<string, string>();

/** Windows paths compare without case, and VS Code lowercases drive letters. */
function pathKey(file: string): string {
  const normal = path.normalize(file);
  return process.platform === "win32" ? normal.toLowerCase() : normal;
}

/** The project file a JSON document stands for, or undefined when it did not come from the open project. */
function projectFileOfJson(jsonFile: string): string | undefined {
  const known = jsonSources.get(pathKey(jsonFile));
  if (known) {
    return known;
  }
  // After a restart the map is empty, but the JSON file's location still says where it came from:
  // <storage>/project-json/<project name>/<path relative to the project>.json
  if (!project) {
    return undefined;
  }
  const base = path.join(storage.fsPath, "project-json", project.name);
  const rel = path.relative(base, jsonFile);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel) || !rel.toLowerCase().endsWith(".json")) {
    return undefined;
  }
  return path.join(project.dir, rel.slice(0, -".json".length));
}

/** Tells the editor title and context menus whether the active document can be saved back to the project. */
function updateJsonContext(): void {
  const doc = vscode.window.activeTextEditor?.document;
  const editable = doc?.uri.scheme === "file" && projectFileOfJson(doc.uri.fsPath) !== undefined;
  void vscode.commands.executeCommand("setContext", "redcode.jsonFromProject", editable);
}

/** Rebuilds the CR2W file in the project from the JSON document in the active editor. */
async function saveJsonToProject(b: BridgeClient): Promise<void> {
  const doc = vscode.window.activeTextEditor?.document;
  if (!doc || doc.uri.scheme !== "file") {
    void vscode.window.showWarningMessage("REDcode: open a JSON document that came from a project file first.");
    return;
  }
  const p = requireProject();
  const target = projectFileOfJson(doc.uri.fsPath);
  if (!target || !fs.existsSync(target)) {
    void vscode.window.showWarningMessage("REDcode: this JSON did not come from a file in the open project, so there is nowhere to save it.");
    return;
  }
  if (doc.isDirty && !(await doc.save())) {
    return;
  }
  let saved: unknown;
  try {
    saved = JSON.parse(doc.getText());
  } catch (e) {
    void vscode.window.showErrorMessage(`REDcode: the document is not valid JSON. ${e instanceof Error ? e.message : String(e)}`);
    return;
  }
  const rel = path.relative(p.dir, target);
  const ok = await vscode.window.showWarningMessage(`Overwrite ${rel} in ${p.name} with this JSON?`, { modal: true, detail: "The bridge rebuilds the file from the JSON, then reads it back so the editor shows what the format kept. Keep a copy if you need the original." }, "Overwrite");
  if (ok !== "Overwrite") {
    return;
  }
  const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Writing ${path.basename(target)}` }, async () => {
    const written = await b.fromJson(target, { jsonFile: doc.uri.fsPath });
    log.appendLine(`cr2w.fromJson ${doc.uri.fsPath} -> ${written.file} (${written.bytes.toLocaleString()} bytes)`);
    // Read the file back into the same document, so the editor shows what the file really holds, and
    // compare it with what was saved. Edits the format cannot keep (32-bit floats, compiledData rebuilt
    // from components, see the README) are reported instead of vanishing silently.
    await b.fileToJson(target, doc.uri.fsPath);
    return written;
  });
  explorer.refresh();
  const comparison = compareJson(saved, JSON.parse(fs.readFileSync(doc.uri.fsPath, "utf8")));
  reportSave(rel, result.bytes, comparison);
}

/** Tells the user what the written file kept, with the details in the log. */
function reportSave(rel: string, bytes: number, c: JsonComparison): void {
  for (const d of c.lost) {
    log.appendLine(`  not kept: ${formatDifference(d)}`);
  }
  for (const d of c.regenerated) {
    log.appendLine(`  regenerated: ${formatDifference(d)}`);
  }
  const size = `${bytes.toLocaleString()} bytes`;
  const short = (d: { path: string }) => d.path.replace(/^Data\.RootChunk\./, "");
  if (c.lost.length > 0) {
    const first = c.lost.slice(0, 3).map(short).join(", ") + (c.lost.length > 3 ? ", ..." : "");
    void vscode.window
      .showWarningMessage(`REDcode: ${rel} was written (${size}), but ${c.lost.length} value(s) did not survive: ${first}. See the log.`, "Show log")
      .then((pick) => pick && log.show(true));
  } else if (c.regenerated.length > 0) {
    void vscode.window.showInformationMessage(`Saved ${rel} (${size}). compiledData was rebuilt from components, so ${c.regenerated.length} value(s) there differ from the JSON you saved. Edit components, not compiledData.`);
  } else {
    void vscode.window.showInformationMessage(`Saved ${rel} (${size}). The file reads back exactly as saved.`);
  }
}

async function revealInExplorer(node: ProjectNode): Promise<void> {
  if (node.kind === "project") {
    // The project folder itself, opened rather than selected in its parent.
    await vscode.env.openExternal(vscode.Uri.file(node.dir));
    return;
  }
  const target = node.kind === "file" ? node.file : node.dir;
  await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(target));
}

/** Deletes a project file or folder after a confirmation, to the Recycle Bin so a slip can be undone. */
async function deleteProjectFile(node: ProjectNode): Promise<void> {
  if (node.kind === "root" || node.kind === "project") {
    return;
  }
  const p = requireProject();
  const target = node.kind === "file" ? node.file : node.dir;
  const shown = path.relative(p.dir, target);
  const inside = node.kind === "folder" ? countFilesUnder(target) : 0;
  const what = node.kind === "folder" ? `the folder ${shown} and the ${inside.toLocaleString()} file${inside === 1 ? "" : "s"} in it` : shown;
  const pick = await vscode.window.showWarningMessage(`Delete ${what} from ${p.name}?`, { modal: true, detail: "It goes to the Recycle Bin." }, "Delete");
  if (pick !== "Delete") {
    return;
  }
  try {
    await vscode.workspace.fs.delete(vscode.Uri.file(target), { recursive: node.kind === "folder", useTrash: true });
    log.appendLine(`Deleted ${target} (to the Recycle Bin)`);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    log.appendLine(`Could not delete ${target}: ${message}`);
    void vscode.window.showErrorMessage(`REDcode: could not delete ${shown}. ${message}`);
  }
  explorer.refresh();
}

function countFilesUnder(dir: string): number {
  let n = 0;
  const pending = [dir];
  while (pending.length > 0) {
    const current = pending.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (e.isDirectory()) pending.push(path.join(current, e.name));
      else n++;
    }
  }
  return n;
}
