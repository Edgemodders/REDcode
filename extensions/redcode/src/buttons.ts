// The EDGE tools' button states on every page REDcode draws (the owner, 2026-12-19): media/buttons.css is EDGEfx's file,
// byte for byte, so take a newer one from there and never change it here; media/buttons.js gives the click its flash. They
// come after the page's own style. media/typing.js goes with them: Ctrl+Z in a text box takes back the typing.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";

// dist/extension.js stands beside media/.
const media = path.join(__dirname, "..", "media");

/** For a page whose files are read from media/. */
export const buttonLinks = (webview: vscode.Webview, nonce: string): string => {
  const at = (f: string) => webview.asWebviewUri(vscode.Uri.file(path.join(media, f))).toString();
  return `<link rel="stylesheet" href="${at("buttons.css")}">\n<script nonce="${nonce}" src="${at("buttons.js")}"></script>\n<script nonce="${nonce}" src="${at("typing.js")}"></script>`;
};

/** For a page that has its style and script in itself. */
export const buttonInline = (nonce: string): string => {
  const read = (f: string) => fs.readFileSync(path.join(media, f), "utf8");
  return `<style nonce="${nonce}">\n${read("buttons.css")}</style>\n<script nonce="${nonce}">\n${read("buttons.js")}${read("typing.js")}</script>`;
};
