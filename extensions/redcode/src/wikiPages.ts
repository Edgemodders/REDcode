// Which page of the EDGE wiki covers which part of REDcode (no VS Code imports). Pages are relative to the wiki's
// root, https://edgemodders.ai/wiki/; anchors are the wiki's own heading ids, so keep those headings' names.

/**
 * Each view's wiki page, by the end of its view id (`redcode.<view>`); each has a command `redcode.wiki.<view>` in
 * package.json, shown on that view's title bar.
 */
export const WikiPages: Record<string, string> = {
  project: "redcode/projects.html#the-project-view",
  assets: "redcode/game-assets.html",
  library: "library.html",
  tweakdb: "redcode/tweakdb.html#the-tweakdb-view",
  lockeys: "redcode/game-assets.html#the-lockeys-view",
  keys: "redcode/settings.html#the-keys-view",
  tree: "redcode/editing.html#reading-the-tree",
  properties: "redcode/editing.html#the-properties-view",
};

export const WikiHome = "redcode/index.html";

/** The CR2W editor's page by the file's extension: the view it opens on. */
const ByExtension: Record<string, string> = {
  anims: "edgeanim/watching.html#the-animation-view",
  workspot: "edgeanim/watching.html#the-animation-view",
  rig: "edgeanim/watching.html#the-animation-view",
  streamingsector: "redcode/sectors.html",
  streamingblock: "redcode/sectors.html",
  mesh: "redcode/viewers.html#meshes-in-3d",
  w2mesh: "redcode/viewers.html#meshes-in-3d",
  xbm: "redcode/viewers.html#textures",
  inkatlas: "redcode/editing.html#atlases-the-atlas-view",
  json: "redcode/editing.html#localization-files-the-table-view",
  csv: "redcode/editing.html#localization-files-the-table-view",
};

/** Each other editor tab's page, by its view type (a custom editor's or a panel's). */
const ByViewType: Record<string, string> = {
  "redcode.texture": "redcode/viewers.html#textures",
  "redcode.textureOption": "redcode/viewers.html#textures",
  "redcode.texturePanel": "redcode/viewers.html#textures",
  "redcode.mesh": "redcode/viewers.html#meshes-in-3d",
  "redcode.model": "redcode/viewers.html#meshes-in-3d",
  "redcode.audio": "redcode/viewers.html#sounds",
  "redcode.audioOption": "redcode/viewers.html#sounds",
  "redcode.sounds": "redcode/viewers.html#the-games-sound-effects",
  "redcode.lipsync": "redcode/lipsync.html",
  "redcode.tweakRecord": "redcode/tweakdb.html#the-record-page",
  "redcode.cr2wTree": "redcode/editing.html#reading-the-tree",
  "redcode.perkTrees": "perk-trees/index.html",
  "redcode.ads": "ad-editor/index.html",
  "redcode.startup": "startup-editor/index.html",
  "redcode.theme": "theme-editor/index.html",
};

/**
 * The wiki page for an editor tab: by its view type (VS Code may prefix a panel's, as `mainThreadWebview-<type>`)
 * and, in the CR2W editor, by its file's extension. REDcode's front page for anything else.
 */
export function wikiPageForTab(viewType: string | undefined, file: string | undefined): string {
  const type = viewType?.replace(/^.*?(redcode\.)/, "$1") ?? "";
  if (type === "redcode.cr2w" || type === "redcode.cr2wOption") {
    const ext = /\.([^.\\/]+)$/.exec(file ?? "")?.[1]?.toLowerCase() ?? "";
    return ByExtension[ext] ?? "redcode/editing.html";
  }
  return ByViewType[type] ?? WikiHome;
}
