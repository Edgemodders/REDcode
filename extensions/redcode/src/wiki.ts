// The EDGE wiki's pages on REDcode, in an editor tab: a book button on each REDcode view opens that view's section,
// one on REDcode's editor tabs opens the page on what the tab shows, and REDcode: Open the Wiki opens REDcode's front
// page. The pages show in VS Code's own Simple Browser (the wiki allows being framed); without it, in the browser.

import * as vscode from "vscode";
import { WikiHome, WikiPages, wikiPageForTab } from "./wikiPages";

export const WikiBase = "https://edgemodders.ai/wiki/";

/** Opens a wiki page (relative to the wiki's root) in an editor tab, or in the browser when that cannot be done. */
export async function openWiki(page: string): Promise<void> {
  const url = WikiBase + page;
  try {
    await vscode.commands.executeCommand("simpleBrowser.show", url);
  } catch {
    await vscode.env.openExternal(vscode.Uri.parse(url));
  }
}

/** The active tab's view type and file, for its wiki page. */
function activeTab(): { viewType?: string; file?: string } {
  const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
  if (input instanceof vscode.TabInputCustom) return { viewType: input.viewType, file: input.uri.path };
  if (input instanceof vscode.TabInputWebview) return { viewType: input.viewType };
  return {};
}

export function registerWiki(context: vscode.ExtensionContext): void {
  context.subscriptions.push(vscode.commands.registerCommand("redcode.wiki", () => openWiki(WikiHome)));
  // The book in REDcode's own side bar header (the container's title, a menu only EDGEkit offers; the owner, 2026-12-22).
  context.subscriptions.push(vscode.commands.registerCommand("redcode.openWiki", () => openWiki(WikiHome)));
  for (const [view, page] of Object.entries(WikiPages)) context.subscriptions.push(vscode.commands.registerCommand(`redcode.wiki.${view}`, () => openWiki(page)));
  context.subscriptions.push(
    vscode.commands.registerCommand("redcode.wiki.editor", (uri?: vscode.Uri) => {
      const tab = activeTab();
      return openWiki(wikiPageForTab(tab.viewType, uri instanceof vscode.Uri ? uri.path : tab.file));
    }),
  );
}
