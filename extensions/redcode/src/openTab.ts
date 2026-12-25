// Opens a file in one of REDcode's editors, in the pane that already shows it (REDcode issue #61). A custom editor
// holds one tab per file, so opening it again with no pane named moves it: VS Code opens it in the active pane and
// closes the tab in the other.

import * as vscode from "vscode";

/** The pane to open uri in: undefined for the active one, when no other pane has it in that editor. */
export function paneOf(uri: vscode.Uri, viewType: string): vscode.ViewColumn | undefined {
  const key = uri.toString();
  const groups = vscode.window.tabGroups.all.filter((g) => g.tabs.some((t) => t.input instanceof vscode.TabInputCustom && t.input.viewType === viewType && t.input.uri.toString() === key));
  if (!groups.length || groups.some((g) => g.isActive)) return undefined;
  return groups[0].viewColumn;
}

/** vscode.openWith, going to the file's own tab wherever it is. */
export async function openTab(uri: vscode.Uri, viewType: string): Promise<void> {
  const viewColumn = paneOf(uri, viewType);
  await vscode.commands.executeCommand("vscode.openWith", uri, viewType, ...(viewColumn === undefined ? [] : [{ viewColumn }]));
}
