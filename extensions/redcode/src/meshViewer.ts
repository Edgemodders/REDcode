// The 3D viewer for .glb and .gltf files, such as an exported mesh in a project's source/raw. VS Code
// has none. The same bundled viewer as the CR2W editor's mesh mode (media/mesh/viewer.js); no bridge
// is needed, since the file is already glTF. See docs/design/view.md, V1.
//
// Two ways in: the custom editor (Open With, a click on a .glb), whose tab VS Code names after the
// file; and REDcodeApi.openModel (REDcode issue #29), a plain panel with a title of the caller's, for
// files that all share one name (EDGEfab's props are each a view.glb).

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { buttonLinks } from "./buttons";
import { meshPayload } from "./meshExport";
import { imageMime, keptModel, MaxPictureBytes, PictureCache, type ModelRow, type ModelSection, type ModelSessions } from "./modelSection";
import type { PartActionRegistry } from "./partActions";

export const MeshViewType = "redcode.mesh";
/** The titled panels' view type. */
const ModelViewType = "redcode.model";

interface ModelPanel {
  panel: vscode.WebviewPanel;
  file: string;
  title: string;
  send: () => void;
}

export class MeshViewer implements vscode.CustomReadonlyEditorProvider {
  /** The titled panels, by the full path of their file in lower case. */
  private readonly models = new Map<string, ModelPanel>();

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly log: vscode.OutputChannel,
    /** Where the light is kept for the window (REDcode issue #31). */
    private readonly state?: vscode.Memento,
    /** The actions tools give a model's parts through openModel (REDcode issue #57), for the titled panels. */
    private readonly partActions?: PartActionRegistry,
    /** The sections and materials tools set on the models they opened (REDcode issue #62), for the titled panels. */
    private readonly sessions?: ModelSessions,
    /** A titled tab came back after a window reload (REDcode issue #66). */
    private readonly onRestored?: (file: string, opener: string | undefined) => void,
  ) {}

  /** Pictures read for sections, by file, kept while the file is unchanged, up to 64 MB; a model's go when its tab closes. */
  private readonly pictures = new PictureCache();

  /**
   * A picture of a row as a data: URI, read here: the page reads no file and gets no path. Only an image file (by its
   * first bytes, not only its name) of at most 4 MB. Throws with what is wrong. model is the file it is shown on.
   */
  pictureUri(file: string, model?: string): string {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(file);
    } catch {
      throw new Error(`a picture's file does not exist: ${file}`);
    }
    if (!stat.isFile()) throw new Error(`a picture is not a file: ${file}`);
    if (stat.size > MaxPictureBytes) throw new Error(`a picture is larger than 4 MB: ${file}`);
    const stamp = `${stat.size}:${stat.mtimeMs}`;
    const known = this.pictures.get(file, stamp, model);
    if (known) return known;
    const bytes = fs.readFileSync(file);
    const mime = imageMime(bytes);
    if (!mime) throw new Error(`a picture is not a PNG, JPEG, GIF or WebP image: ${file}`);
    const uri = `data:${mime};base64,${bytes.toString("base64")}`;
    this.pictures.set(file, stamp, uri, model);
    return uri;
  }

  /** Reads every picture of a section or row first, so a bad one refuses the call before anything changes. */
  checkPictures(rows: (ModelRow | undefined)[], model?: string): void {
    for (const r of rows) for (const p of r?.pictures ?? []) this.pictureUri(p.file, model);
  }

  /** A row for the page: its pictures as data: URIs. A picture that cannot be read now is left out. */
  private pageRow(row: ModelRow, model: string): unknown {
    const { pictures, ...rest } = row;
    if (!pictures) return rest;
    const read = pictures.flatMap((p) => {
      try {
        return [{ src: this.pictureUri(p.file, model), label: p.label }];
      } catch (e) {
        this.log.appendLine(`3D view: ${e instanceof Error ? e.message : String(e)}`);
        return [];
      }
    });
    return { ...rest, pictures: read };
  }

  private pageSection(section: ModelSection | null, model: string): unknown {
    return section ? { ...section, rows: section.rows?.map((r) => this.pageRow(r, model)) } : null;
  }

  register(): vscode.Disposable {
    return vscode.Disposable.from(
      vscode.window.registerCustomEditorProvider(MeshViewType, this, { webviewOptions: { retainContextWhenHidden: true }, supportsMultipleEditorsPerDocument: true }),
      // openModel's tabs come back after a window reload (REDcode issue #66), each when it is first shown.
      vscode.window.registerWebviewPanelSerializer(ModelViewType, { deserializeWebviewPanel: async (panel, state) => this.restore(panel, state) }),
    );
  }

  /** A titled tab VS Code brings back: its model and title from the page's state, and its opener told. */
  private restore(panel: vscode.WebviewPanel, state: unknown): void {
    const kept = keptModel(state);
    if (!kept) {
      this.log.appendLine("3D view: a tab came back without its file, and was closed");
      panel.dispose();
      return;
    }
    const known = this.models.get(kept.file.toLowerCase());
    if (known) {
      // The tool opened the file again before this tab was shown: one tab per file, the newer one.
      panel.dispose();
      known.panel.reveal();
      return;
    }
    this.sessions?.open(kept.file, kept.opener);
    this.adopt(panel, kept.file, kept.title);
    this.log.appendLine(`3D view: ${path.basename(kept.file)} (${kept.title}) came back${kept.opener ? ` for ${kept.opener}` : ""}`);
    this.onRestored?.(kept.file, kept.opener);
  }

  openCustomDocument(uri: vscode.Uri): vscode.CustomDocument {
    return { uri, dispose: () => undefined };
  }

  resolveCustomEditor(document: vscode.CustomDocument, panel: vscode.WebviewPanel): void {
    const file = document.uri.fsPath;
    this.fill(panel, file, () => path.basename(file));
  }

  /**
   * Shows a .glb or .gltf in a panel titled title (the file's name without one). The same file again
   * shows its open panel, with the new title. The panel redraws when the file changes on disk. With reveal false an
   * open panel stays where it is, its title kept when none is given, and a new one does not take the focus.
   */
  openModel(file: string, title?: string, reveal = true): void {
    const full = path.resolve(file);
    const key = full.toLowerCase();
    const label = title?.trim() || path.basename(full);
    const known = this.models.get(key);
    if (known) {
      if (known.title !== label && (reveal || title?.trim())) {
        known.title = label;
        known.panel.title = label;
        known.send();
      }
      if (reveal) known.panel.reveal();
      return;
    }
    const media = vscode.Uri.joinPath(this.extensionUri, "media");
    const panel = vscode.window.createWebviewPanel(ModelViewType, label, { viewColumn: vscode.ViewColumn.Active, preserveFocus: !reveal }, { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [media] });
    this.adopt(panel, full, label);
  }

  /** Fills a titled panel, new or brought back, and follows it until it closes. */
  private adopt(panel: vscode.WebviewPanel, full: string, label: string): void {
    const key = full.toLowerCase();
    panel.title = label;
    panel.iconPath = vscode.Uri.joinPath(this.extensionUri, "images", "icon.png");
    const model: ModelPanel = { panel, file: full, title: label, send: () => undefined };
    model.send = this.fill(panel, full, () => model.title, true);
    this.models.set(key, model);
    panel.onDidDispose(() => {
      if (this.models.get(key)?.panel !== panel) return;
      this.models.delete(key);
      // The tab closed: the tool's actions on its parts go with it (#57), and its section and materials (#62).
      this.partActions?.drop(full);
      this.sessions?.drop(full);
      this.pictures.forget(full);
    });
  }

  /** Closes the titled panels of a file, or of every file under a folder; answers how many closed. */
  closeModel(fileOrFolder: string): number {
    const root = path.resolve(fileOrFolder).toLowerCase();
    let closed = 0;
    for (const [key, model] of [...this.models]) {
      if (key === root || key.startsWith(root.endsWith(path.sep) ? root : root + path.sep)) {
        model.panel.dispose();
        closed++;
      }
    }
    return closed;
  }

  /**
   * Builds the viewer page in a panel for a file; answers the function that sends the file again. With parts (a
   * titled panel), the page offers the actions a tool gave the file's parts, and tells the tool which it picked.
   */
  private fill(panel: vscode.WebviewPanel, file: string, title: () => string, parts = false): () => void {
    const media = vscode.Uri.joinPath(this.extensionUri, "media");
    panel.webview.options = { enableScripts: true, localResourceRoots: [media] };
    const nonce = Array.from({ length: 24 }, () => "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"[Math.floor(Math.random() * 62)]).join("");
    const viewer = panel.webview.asWebviewUri(vscode.Uri.joinPath(media, "mesh", "viewer.js"));
    const style = panel.webview.asWebviewUri(vscode.Uri.joinPath(media, "cr2w", "editor.css"));
    const send = () => {
      try {
        // Such as a tab a window reload brought back after the file went (REDcode issue #66).
        if (!fs.existsSync(file)) {
          void panel.webview.postMessage({ type: "error", error: `${file} is not there any more`, gone: true });
          return;
        }
        const partActions = parts ? (this.partActions?.actions(file) ?? []) : [];
        // A tool's section and set materials (#62), so a view mounted again (the file changed on disk) keeps them.
        const section = parts && this.sessions ? this.pageSection(this.sessions.section(file), file) : null;
        // Converted and checked when the tool set them, so they cannot fail here.
        const materials = parts && this.sessions ? this.sessions.materials(file) : {};
        const motions = parts && this.sessions ? this.sessions.motions(file) : null;
        void panel.webview.postMessage({ type: "mesh", title: title(), light: this.state?.get("redcode.light"), sideWidth: this.state?.get("redcode.sideWidth"), partActions, section, materials, motions, kept: parts ? { file, title: title(), opener: this.sessions?.opener(file) } : undefined, ...meshPayload(file) });
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        this.log.appendLine(`mesh viewer: ${message}`);
        void panel.webview.postMessage({ type: "error", error: message });
      }
    };
    panel.webview.onDidReceiveMessage((m: { type?: string; settings?: unknown; width?: unknown; pick?: unknown; press?: unknown; line?: unknown }) => {
      if (m?.type === "ready") send();
      // The page's own lines, such as a material whose image does not decode (#62).
      else if (m?.type === "log" && typeof m.line === "string") this.log.appendLine(m.line.slice(0, 2000));
      else if (m?.type === "light") void this.state?.update("redcode.light", m.settings);
      else if (m?.type === "sideWidth") void this.state?.update("redcode.sideWidth", typeof m.width === "number" ? m.width : undefined);
      else if (m?.type === "partAction" && parts) this.partActions?.fire(file, m.pick, (e) => this.log.appendLine(`onPartAction listener: ${e instanceof Error ? e.message : String(e)}`));
      else if (m?.type === "modelEvent" && parts) this.sessions?.fire(file, m.press, (e) => this.log.appendLine(`onModelEvent listener: ${e instanceof Error ? e.message : String(e)}`));
    });
    // openModel again on the file: the page's menu follows the tool's new list.
    const unwatch = parts && this.partActions ? this.partActions.watch(file, (actions) => void panel.webview.postMessage({ type: "partActions", actions })) : undefined;
    if (unwatch) panel.onDidDispose(unwatch);
    // The tool's section, one row, or materials (#62), or motions (#68), as it sets them.
    const unwatchModel =
      parts && this.sessions
        ? this.sessions.watch(file, (change) => {
            if (change.type === "section") void panel.webview.postMessage({ type: "modelSection", section: this.pageSection(change.section, file) });
            else if (change.type === "head") void panel.webview.postMessage({ type: "modelHead", head: change.head });
            else if (change.type === "row") void panel.webview.postMessage({ type: "modelRow", row: this.pageRow(change.row, file) });
            else if (change.type === "motions") void panel.webview.postMessage({ type: "modelMotions", motions: change.motions });
            else void panel.webview.postMessage({ type: "modelMaterials", materials: change.materials });
          })
        : undefined;
    if (unwatchModel) panel.onDidDispose(unwatchModel);
    // Re-read the file when it changes on disk, such as after a new export.
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(path.dirname(file)), path.basename(file)));
    watcher.onDidChange(send);
    watcher.onDidCreate(send);
    panel.onDidDispose(() => watcher.dispose());
    panel.webview.html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${panel.webview.cspSource} data: blob:; style-src ${panel.webview.cspSource}; script-src 'nonce-${nonce}'; connect-src data: blob:;">
<link rel="stylesheet" href="${style}">
${buttonLinks(panel.webview, nonce)}
<title>${escapeHtml(title())}</title>
</head>
<body class="mesh-mode meshfile">
<main id="mesh" class="meshfile-main"><div class="note">Loading…</div></main>
<script nonce="${nonce}" src="${viewer}"></script>
<script nonce="${nonce}">
const vscode = acquireVsCodeApi();
const host = document.getElementById("mesh");
let view = null;
let mounting = 0;
// A tool's section and set materials (REDcode issue #62), kept here too, so a view mounted again gets them back.
let section = null;
let materials = {};
// And its motions (REDcode issue #68).
let motions = null;
// The side list's tab the modder picked (issue #63), kept over a view mounted again, until the section goes.
let partsTab = false;
// Kept for a window reload (REDcode issue #66): openModel's file, title and opener, and how the view looked (the
// camera, the level of detail, the shading, the hidden parts, the side list's tab), saved a moment after each touch.
let kept = vscode.getState() || {};
let first = kept.view;
let wantParts = kept.partsTab === true;
const keep = (more) => { kept = { ...kept, ...more }; vscode.setState(kept); };
let keeping = 0;
const keepLook = () => { clearTimeout(keeping); keeping = setTimeout(() => { const look = view?.state(); if (look) keep({ view: look, partsTab: partsTab || wantParts }); }, 700); };
for (const type of ["pointerup", "wheel", "keyup", "change"]) window.addEventListener(type, keepLook, { capture: true, passive: true });
window.addEventListener("message", async (e) => {
  const m = e.data;
  if (m.type === "error") { view?.dispose(); view = null; mounting++; host.textContent = m.gone ? m.error + "." : "Could not read the file: " + m.error; return; }
  if (m.type === "partActions") { view?.setPartActions(m.actions || []); return; }
  if (m.type === "modelSection") {
    section = m.section || null;
    if (!section) partsTab = false;
    // The tab the modder had picked before the window was reloaded, for the first section that comes back.
    else if (wantParts) { partsTab = true; wantParts = false; }
    view?.setSection(section, partsTab);
    return;
  }
  if (m.type === "modelHead") {
    if (!m.head) return;
    section = { ...m.head, rows: section?.rows };
    view?.setHead(m.head);
    return;
  }
  if (m.type === "modelRow") {
    if (!section || !m.row) return;
    const rows = section.rows ? [...section.rows] : [];
    const at = rows.findIndex((r) => r.id === m.row.id);
    if (at >= 0) rows[at] = m.row; else rows.push(m.row);
    section = { ...section, rows };
    view?.updateRow(m.row);
    return;
  }
  if (m.type === "modelMaterials") {
    for (const [name, maps] of Object.entries(m.materials || {})) { if (maps) materials[name] = maps; else delete materials[name]; }
    void view?.setMaterials(m.materials || {});
    return;
  }
  if (m.type === "modelMotions") { motions = m.motions || null; view?.setMotions(motions); return; }
  if (m.type !== "mesh") return;
  if (m.kept) keep(m.kept);
  section = m.section || null;
  if (!section) partsTab = false;
  else if (wantParts) { partsTab = true; wantParts = false; }
  materials = { ...(m.materials || {}) };
  motions = m.motions || null;
  view?.dispose();
  view = null;
  const token = ++mounting;
  let source;
  if (m.json) source = { json: m.json };
  else { const bin = atob(m.data); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); source = { data: bytes.buffer }; }
  const mounted = await window.REDcodeMesh.mount(host, source, m.title, { state: first, light: m.light, onLight: (settings) => vscode.postMessage({ type: "light", settings }), sideWidth: m.sideWidth, onSideWidth: (width) => vscode.postMessage({ type: "sideWidth", width }), partActions: m.partActions || [], onPartAction: (pick) => vscode.postMessage({ type: "partAction", pick }), onModelEvent: (press) => vscode.postMessage({ type: "modelEvent", press }), onPartsTab: (parts) => { partsTab = parts; wantParts = false; }, log: (line) => vscode.postMessage({ type: "log", line: String(line) }) });
  // A newer file arrived while this one was read: it is the one shown.
  if (token !== mounting) { mounted.dispose(); return; }
  view = mounted;
  first = undefined;
  if (section) view.setSection(section, partsTab);
  if (Object.keys(materials).length) void view.setMaterials(materials);
  if (motions) view.setMotions(motions);
});
vscode.postMessage({ type: "ready" });
</script>
</body>
</html>`;
    return send;
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
