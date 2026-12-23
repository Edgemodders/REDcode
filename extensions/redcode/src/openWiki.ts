// Opens a page of the EDGE wiki in a tab of the editor (EDGEanim bundles this file too).

import * as vscode from "vscode";

export const WikiBase = "https://edgemodders.ai/wiki/";

/**
 * The editor's integrated browser first (the owner, 2026-12-22, for every wiki book of every EDGE tool; its tab has its
 * own Open in External Browser), then the Simple Browser of an editor without one (the wiki allows being framed).
 */
const Openers = ["workbench.action.browser.open", "simpleBrowser.show"];

/** Opens a wiki page (relative to the wiki's root) in an editor tab, or in the system browser when that cannot be done. */
export async function openWiki(page: string): Promise<void> {
  const url = WikiBase + page;
  for (const command of Openers) {
    try {
      await vscode.commands.executeCommand(command, url);
      return;
    } catch {
      // This editor does not have it: the next way.
    }
  }
  await vscode.env.openExternal(vscode.Uri.parse(url));
}
