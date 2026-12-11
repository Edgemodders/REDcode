// The EDGE wiki's pages on REDcode, in an editor tab: a book button on each REDcode view opens that view's section,
// and REDcode: Open the Wiki opens REDcode's front page. The pages show in VS Code's own Simple Browser (the wiki
// allows being framed); without it, in the modder's browser.

import * as vscode from "vscode";

export const WikiBase = "https://edgemodders.ai/wiki/";

/**
 * Each view's wiki page, by the end of its view id (`redcode.<view>`); each has a command `redcode.wiki.<view>` in
 * package.json, shown on that view's title bar. Anchors are the wiki's own heading ids.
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

/** Opens a wiki page (relative to the wiki's root) in an editor tab, or in the browser when that cannot be done. */
export async function openWiki(page: string): Promise<void> {
  const url = WikiBase + page;
  try {
    await vscode.commands.executeCommand("simpleBrowser.show", url);
  } catch {
    await vscode.env.openExternal(vscode.Uri.parse(url));
  }
}

export function registerWiki(context: vscode.ExtensionContext): void {
  context.subscriptions.push(vscode.commands.registerCommand("redcode.wiki", () => openWiki("redcode/index.html")));
  for (const [view, page] of Object.entries(WikiPages)) context.subscriptions.push(vscode.commands.registerCommand(`redcode.wiki.${view}`, () => openWiki(page)));
}
