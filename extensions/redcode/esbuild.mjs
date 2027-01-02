// Bundles the extension (CommonJS, VS Code's module loader) and the bridge client on its own
// (for the smoke test and other Node tools). `node esbuild.mjs --watch` rebuilds on change.
import { execFileSync } from "node:child_process";
import * as esbuild from "esbuild";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";

const require = createRequire(import.meta.url);

const watch = process.argv.includes("--watch");

const extension = {
  entryPoints: ["src/extension.ts"],
  outfile: "dist/extension.js",
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node18",
  external: ["vscode"],
  sourcemap: true,
  logLevel: "info",
};

const client = {
  entryPoints: ["src/bridgeClient.ts"],
  outfile: "dist/bridgeClient.js",
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node18",
  sourcemap: true,
  logLevel: "info",
};

// The hot swap logic on its own, for scripts/unit.mjs.
const hotSwap = { ...client, entryPoints: ["src/hotSwap.ts"], outfile: "dist/hotSwap.js" };
// The export cache's game stamp on its own, for scripts/unit.mjs.
const exportCache = { ...client, entryPoints: ["src/exportCache.ts"], outfile: "dist/exportCache.js" };
// How what an editor wrote stands against the project, for scripts/unit.mjs.
const madeFiles = { ...client, entryPoints: ["src/madeFiles.ts"], outfile: "dist/madeFiles.js" };
// Add to Library's item on its own, for scripts/unit.mjs and scripts/smoke.mjs.
const library = { ...client, entryPoints: ["src/library.ts"], outfile: "dist/library.js" };
// The key store's calls (REDcode issue #33), for scripts/unit.mjs.
const keysStore = { ...client, entryPoints: ["src/keys.ts"], outfile: "dist/keys.js" };
// The MCP server put in its place for assistants, for scripts/unit.mjs.
const assistant = { ...client, entryPoints: ["src/assistant.ts"], outfile: "dist/assistant.js" };
const connectAssistants = { ...client, entryPoints: ["src/connect.ts"], outfile: "dist/connect.js" };
const opens = { ...client, entryPoints: ["src/opens.ts"], outfile: "dist/opens.js" };
// Actions on a clicked part of the 3D view (REDcode issue #57): the menu, the event and the point, for scripts/unit.mjs.
const partActions = { ...client, entryPoints: ["src/partActions.ts"], outfile: "dist/partActions.js" };
// The 3D view's one selection (REDcode issue #64), for scripts/unit.mjs.
const partSelection = { ...client, entryPoints: ["src/partSelection.ts"], outfile: "dist/partSelection.js" };
// A tool's section and live materials on a model it opened (REDcode issue #62): the checks, the merge, the event and who hears it.
const modelSection = { ...client, entryPoints: ["src/modelSection.ts"], outfile: "dist/modelSection.js" };
// Other tools in the sector view (REDcode issue #35): who draws what in which view, and who hears a pick, for the unit checks.
const sectorTools = { ...client, entryPoints: ["src/sectorTools.ts"], outfile: "dist/sectorTools.js" };
// The motions a tool gives a model (REDcode issue #68), for the unit checks.
const modelMotions = { ...client, entryPoints: ["src/modelMotions.ts"], outfile: "dist/modelMotions.js" };
// Values REDbridge cannot walk into, as nodes (the CR2W editor), for scripts/unit.mjs.
const cr2wValues = { ...client, entryPoints: ["src/cr2wValues.ts"], outfile: "dist/cr2wValues.js" };
// The sector view's Properties tab, for scripts/unit.mjs.
const sectorProps = { ...client, entryPoints: ["src/sectorProps.ts"], outfile: "dist/sectorProps.js" };
// The clip index's search, for scripts/unit.mjs.
const clipIndex = { ...client, entryPoints: ["src/clipIndex.ts"], outfile: "dist/clipIndex.js" };
// Search and Filter in Game Assets and Project: the path filter and the hits, for scripts/unit.mjs.
const treeFilter = { ...client, entryPoints: ["src/treeFilter.ts"], outfile: "dist/treeFilter.js" };
const assetHits = { ...client, entryPoints: ["src/assetHits.ts"], outfile: "dist/assetHits.js" };
// For the unit checks and the smoke test too.
const animsGlb ={ ...client, entryPoints: ["src/animsGlb.ts"], outfile: "dist/animsGlb.js" };
// Run game's launch, for scripts/unit.mjs.
const install = { ...client, entryPoints: ["src/install.ts"], outfile: "dist/install.js" };
// New File's types, names and roots, for scripts/unit.mjs.
const newFile = { ...client, entryPoints: ["src/newFile.ts"], outfile: "dist/newFile.js" };
// Synced sets: the members of a moment and where each stands, for scripts/unit.mjs.
const animsSet = { ...client, entryPoints: ["src/animsSet.ts"], outfile: "dist/animsSet.js" };
// The state files the redcode REDnode package reads (issues #18 and #32), for scripts/unit.mjs.
const gameDisplay = { ...client, entryPoints: ["src/gameDisplay.ts"], outfile: "dist/gameDisplay.js" };
// The game's perk trees (docs/design/perk-trees.md): the layout of a UI file, the reader and the rules, for scripts/unit.mjs.
const inkLayout = { ...client, entryPoints: ["src/inkLayout.ts"], outfile: "dist/inkLayout.js" };
// The editors' files and the ads' timing (docs/design/ad-editor.md), for scripts/unit.mjs.
const inkWrite = { ...client, entryPoints: ["src/inkWrite.ts"], outfile: "dist/inkWrite.js" };
const ads = { ...client, entryPoints: ["src/ads.ts"], outfile: "dist/ads.js" };
const inkPlay = { ...client, entryPoints: ["src/inkPlay.ts"], outfile: "dist/inkPlay.js" };
const adProject = { ...client, entryPoints: ["src/adProject.ts"], outfile: "dist/adProject.js" };
const adScreens = { ...client, entryPoints: ["src/adScreens.ts"], outfile: "dist/adScreens.js" };
const adPreview = { ...client, entryPoints: ["src/adPreview.ts"], outfile: "dist/adPreview.js" };
const adPlace = { ...client, entryPoints: ["webview/adPlace.ts"], outfile: "dist/adPlace.js" };
const adCopy = { ...client, entryPoints: ["src/adCopy.ts"], outfile: "dist/adCopy.js" };
const adCuts = { ...client, entryPoints: ["src/adCuts.ts"], outfile: "dist/adCuts.js" };
const adTime = { ...client, entryPoints: ["webview/adTime.ts"], outfile: "dist/adTime.js" };
const adSheet = { ...client, entryPoints: ["src/adSheet.ts"], outfile: "dist/adSheet.js" };
const adRead = { ...client, entryPoints: ["src/adRead.ts"], outfile: "dist/adRead.js" };
const startup = { ...client, entryPoints: ["src/startup.ts"], outfile: "dist/startup.js" };
const videos = { ...client, entryPoints: ["src/videos.ts"], outfile: "dist/videos.js" };
const rad = { ...client, entryPoints: ["src/rad.ts"], outfile: "dist/rad.js" };
const mp4 = { ...client, entryPoints: ["src/mp4.ts"], outfile: "dist/mp4.js" };
const bink = { ...client, entryPoints: ["src/bink.ts"], outfile: "dist/bink.js" };
const perkTrees = { ...client, entryPoints: ["src/perkTrees.ts"], outfile: "dist/perkTrees.js" };
const perkEdit = { ...client, entryPoints: ["src/perkEdit.ts"], outfile: "dist/perkEdit.js" };
const perkProject = { ...client, entryPoints: ["src/perkProject.ts"], outfile: "dist/perkProject.js" };
const perkScreens = { ...client, entryPoints: ["src/perkScreens.ts"], outfile: "dist/perkScreens.js" };
const perkScreenScript = { ...client, entryPoints: ["src/perkScreenScript.ts"], outfile: "dist/perkScreenScript.js" };
const held = { ...client, entryPoints: ["src/held.ts"], outfile: "dist/held.js" };
const circuits = { ...client, entryPoints: ["src/circuits.ts"], outfile: "dist/circuits.js" };
const circuitRead = { ...client, entryPoints: ["src/circuitRead.ts"], outfile: "dist/circuitRead.js" };
const perkState = { ...client, entryPoints: ["src/perkState.ts"], outfile: "dist/perkState.js" };
// What an assistant draws in the sector view, for scripts/unit.mjs.
const sectorAsk = { ...client, entryPoints: ["src/sectorAsk.ts"], outfile: "dist/sectorAsk.js" };
// Remove in the sector view, for scripts/unit.mjs.
const sectorRemove = { ...client, entryPoints: ["src/sectorRemove.ts"], outfile: "dist/sectorRemove.js" };
// Stop REDbridge, for scripts/unit.mjs.
const bridgeRest = { ...client, entryPoints: ["src/bridgeRest.ts"], outfile: "dist/bridgeRest.js" };
// Keeping the game's window on its tab, for tools/probes/game-view/dock-check.mjs.
const gameDock = { ...client, entryPoints: ["src/gameDock.ts"], outfile: "dist/gameDock.js" };
// Start, stop and status of the game for the MCP server, for scripts/unit.mjs.
const gameRun = { ...client, entryPoints: ["src/gameRun.ts"], outfile: "dist/gameRun.js" };
// Why a start of the game shows no window, for scripts/unit.mjs.
const gameStart = { ...client, entryPoints: ["src/gameStart.ts"], outfile: "dist/gameStart.js" };
const rednodeService = { ...client, entryPoints: ["src/rednodeService.ts"], outfile: "dist/rednodeService.js" };
// Open Sector Here's choice of sector, for scripts/unit.mjs.
const sectorHere = { ...client, entryPoints: ["src/sectorHere.ts"], outfile: "dist/sectorHere.js" };
// A project's sector copies against the game's, for scripts/unit.mjs and probes.
const sectorCopies = { ...client, entryPoints: ["src/sectorCopies.ts"], outfile: "dist/sectorCopies.js" };
// Workspots in the animation view (the phone scene's PS0): the reader and the walk, for scripts/unit.mjs and probes.
const workspot = { ...client, entryPoints: ["src/workspot.ts"], outfile: "dist/workspot.js" };
// Sector scripts (docs/design/sector-scripts.md): the process a script runs in, and the list and run for unit checks.
const scriptRunner = { ...client, entryPoints: ["src/scriptRunner.ts"], outfile: "dist/scriptRunner.js" };
const sectorScripts = { ...client, entryPoints: ["src/sectorScripts.ts"], outfile: "dist/sectorScripts.js" };
const sectorNodesBuild = { ...client, entryPoints: ["src/sectorNodes.ts"], outfile: "dist/sectorNodes.js" };
// The world view's host half (packages/world-view), for scripts/unit.mjs and harnesses.
const worldViewHost = { ...client, entryPoints: ["../../packages/world-view/src/host.ts"], outfile: "dist/worldViewHost.js" };

// The animation view's Pair tab and its choice of joint, for scripts/unit.mjs.
const animPair = { ...client, entryPoints: ["webview/animPair.ts"], outfile: "dist/animPair.js" };
const bonePick = { ...client, entryPoints: ["webview/bonePick.ts"], outfile: "dist/bonePick.js" };
// A click through what draws nothing (issue #65), and packing projects together (#67), for scripts/unit.mjs.
const drawnAt = { ...client, entryPoints: ["webview/drawnAt.ts"], outfile: "dist/drawnAt.js" };
const pack = { ...client, entryPoints: ["src/pack.ts"], outfile: "dist/pack.js" };

// The 3D mesh viewer for the webviews, three.js included, as one browser script.
const meshViewer = {
  entryPoints: ["webview/meshViewer.ts"],
  outfile: "media/mesh/viewer.js",
  bundle: true,
  platform: "browser",
  format: "iife",
  target: "es2022",
  minify: true,
  legalComments: "linked",
  logLevel: "info",
};

// The Lip Sync tab's head (docs/design/lipsync.md): three.js and lipsync-core's face solver for the tab's page.
const lipsyncHead = { ...meshViewer, entryPoints: ["webview/lipsyncHead.ts"], outfile: "media/lipsync/head.js" };

// The Perk Trees page (docs/design/perk-trees.md); its style is media/perks/perks.css.
const perkPage = { ...meshViewer, entryPoints: ["webview/perkTrees.ts"], outfile: "media/perks/perks.js" };
// The Startup Editor's page (docs/design/startup-editor.md); its style is media/startup/startup.css.
const startupPage = { ...meshViewer, entryPoints: ["webview/startup.ts"], outfile: "media/startup/startup.js" };
// The Theme Editor's page (docs/design/theme-editor.md); its style is media/theme/theme.css.
const themePage = { ...meshViewer, entryPoints: ["webview/theme.ts"], outfile: "media/theme/theme.js" };
// The Ad Editor's page (docs/design/ad-editor.md); its style is media/ads/ads.css.
const adPage = { ...meshViewer, entryPoints: ["webview/ads.ts"], outfile: "media/ads/ads.js" };
// Paints the theme's pictures in a thread of its own; the other two are for scripts/unit.mjs.
const themePaint = { ...client, entryPoints: ["src/themePaint.ts"], outfile: "dist/themePaint.js" };
const themeProject = { ...client, entryPoints: ["src/themeProject.ts"], outfile: "dist/themeProject.js" };
const themeRecolor = { ...client, entryPoints: ["src/themeRecolor.ts"], outfile: "dist/themeRecolor.js" };
const themeMap = { ...client, entryPoints: ["src/themeMap.ts"], outfile: "dist/themeMap.js" };
const themeColors = { ...client, entryPoints: ["src/themeColors.ts"], outfile: "dist/themeColors.js" };
const themeRead = { ...client, entryPoints: ["src/themeRead.ts"], outfile: "dist/themeRead.js" };
const themeFonts = { ...client, entryPoints: ["src/themeFonts.ts"], outfile: "dist/themeFonts.js" };
const fontFile = { ...client, entryPoints: ["src/fontFile.ts"], outfile: "dist/fontFile.js" };
const installedFonts = { ...client, entryPoints: ["src/installedFonts.ts"], outfile: "dist/installedFonts.js" };
const backdrop = { ...client, entryPoints: ["src/backdrop.ts"], outfile: "dist/backdrop.js" };
const oneOpening = { ...client, entryPoints: ["src/oneOpening.ts"], outfile: "dist/oneOpening.js" };
// Its part in a project, for scripts/unit.mjs.
const startupMenu = { ...client, entryPoints: ["src/startupMenu.ts"], outfile: "dist/startupMenu.js" };
const song = { ...client, entryPoints: ["src/song.ts"], outfile: "dist/song.js" };
const toWav = { ...client, entryPoints: ["src/toWav.ts"], outfile: "dist/toWav.js" };
const startupProject = { ...client, entryPoints: ["src/startupProject.ts"], outfile: "dist/startupProject.js" };

// three.js is MIT: its licence text ships beside the bundle that contains it.
fs.mkdirSync("media/mesh", { recursive: true });
// three's exports hide its package.json; its main entry sits in <package>/build/.
fs.copyFileSync(path.join(path.dirname(require.resolve("three")), "..", "LICENSE"), "media/mesh/three.LICENSE.txt");

const builds = [extension, client, inkLayout, inkWrite, ads, inkPlay, adProject, adScreens, adPreview, adPlace, adTime, adCopy, adCuts, adSheet, adRead, adPage, startup, bink, rad, videos, mp4, bridgeRest, sectorAsk, sectorRemove, perkTrees, perkState, perkEdit, perkProject, perkScreens, perkScreenScript, held, circuits, circuitRead, hotSwap, exportCache, madeFiles, library, keysStore, opens, partActions, partSelection, modelSection, sectorTools, modelMotions, assistant, connectAssistants, cr2wValues, sectorProps, clipIndex, treeFilter, assetHits, animsGlb, install, newFile, animsSet, rednodeService, sectorHere, sectorCopies, workspot, gameDisplay, gameDock, gameRun, gameStart, worldViewHost, scriptRunner, sectorScripts, sectorNodesBuild, animPair, bonePick, drawnAt, pack, meshViewer, lipsyncHead, perkPage, startupPage, startupMenu, song, toWav, startupProject, oneOpening, themePage, themePaint, themeProject, themeColors, themeMap, themeRecolor, themeRead, themeFonts, fontFile, installedFonts, backdrop];
if (watch) {
  const contexts = await Promise.all(builds.map((b) => esbuild.context(b)));
  await Promise.all(contexts.map((c) => c.watch()));
} else {
  await Promise.all(builds.map((b) => esbuild.build(b)));
  // The MCP server for assistants (Connect an Assistant): redcode-mcp's own build, as it goes to npm.
  const mcp = path.resolve("..", "..", "packages", "redcode-mcp");
  execFileSync(process.execPath, ["esbuild.mjs"], { cwd: mcp, stdio: "inherit" });
  fs.rmSync("dist/mcp", { recursive: true, force: true });
  for (const f of ["server.cjs", "scriptRunner.cjs", "scripts", "ThirdPartyNotices.txt"]) fs.cpSync(path.join(mcp, "dist", f), path.join("dist", "mcp", f), { recursive: true });
}
