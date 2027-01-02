// A tab opened by a command that edits one thing of the open project (the Startup Editor, the Theme Editor): its page, its
// messages, one job at a time, and the two questions before it writes over or takes out a file.

import * as vscode from "vscode";
import type { BridgeClient } from "./bridgeClient";
import { buttonLinks } from "./buttons";
import { gameBuild } from "./exportCache";
import type { HeldPart } from "./held";
import type { MadeFile } from "./madeFiles";
import type { ProjectInfo } from "./project";

export interface EditorTabHost {
  extensionUri: vscode.Uri;
  bridge: () => BridgeClient | undefined;
  project: () => ProjectInfo | undefined;
  projectChanged: vscode.Event<ProjectInfo | undefined>;
  /** REDcode's own cache folder for this editor. */
  cache: string;
  log: vscode.OutputChannel;
  /** Parts its page leaves out in this window (src/held.ts). */
  held: readonly HeldPart[];
}

export interface EditorTabKind {
  /** "redcode.startup". */
  viewType: string;
  /** "Startup Editor". */
  name: string;
  /** Its folder in media, which holds <folder>.css and <folder>.js; also the id of the page's root. */
  folder: string;
  /** What Take Out takes out, "the changed start", and what is in it, "the game's start". */
  what: string;
  of: string;
  /** What stays after Take Out. */
  stays: string;
  /** Another editor's folder in media whose style comes before its own. */
  styleOf?: string;
}

export abstract class EditorTab<From, To> {
  protected panel: vscode.WebviewPanel | undefined;
  protected busy = false;
  /** One thing at a time: each reads the project's file and writes it. */
  private work: Promise<void> = Promise.resolve();

  constructor(
    protected readonly host: EditorTabHost,
    private readonly kind: EditorTabKind,
  ) {}

  protected get name(): string {
    return this.kind.name;
  }

  protected abstract take(m: From): void;
  /** Tells the page how things stand in the project. */
  protected abstract send(): void;

  register(): vscode.Disposable {
    return vscode.Disposable.from(
      this.host.projectChanged(() => {
        // The page may read its project's folder, and no longer the last one's.
        if (this.panel && this.folders().join() !== this.sees) this.look(this.panel);
        this.send();
      }),
      vscode.window.registerWebviewPanelSerializer(this.kind.viewType, { deserializeWebviewPanel: async (panel) => this.dress(panel) }),
    );
  }

  show(): void {
    if (this.panel) return this.panel.reveal();
    this.dress(vscode.window.createWebviewPanel(this.kind.viewType, this.kind.name, vscode.ViewColumn.Active, { retainContextWhenHidden: true }));
  }

  private dress(panel: vscode.WebviewPanel): void {
    this.panel?.dispose();
    this.panel = panel;
    const { webview } = panel, { folder, name, styleOf } = this.kind;
    const media = vscode.Uri.joinPath(this.host.extensionUri, "media");
    this.look(panel);
    panel.onDidDispose(() => {
      if (this.panel === panel) this.panel = undefined;
    });
    webview.onDidReceiveMessage((m: From) => this.take(m));
    const nonce = Array.from({ length: 24 }, () => "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"[Math.floor(Math.random() * 62)]).join("");
    const asset = (...p: string[]) => webview.asWebviewUri(vscode.Uri.joinPath(media, ...p));
    webview.html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; media-src blob:; connect-src ${webview.cspSource}; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; font-src ${webview.cspSource};">
<link rel="stylesheet" href="${asset("cr2w", "editor.css")}">
${styleOf ? `<link rel="stylesheet" href="${asset(styleOf, `${styleOf}.css`)}">\n` : ""}<link rel="stylesheet" href="${asset(folder, `${folder}.css`)}">
${buttonLinks(webview, nonce)}
<title>${name}</title>
</head>
<body data-held="${this.host.held.join(" ")}">
<header id="bar"></header>
<div id="${folder}"></div>
<script nonce="${nonce}" src="${asset(folder, `${folder}.js`)}"></script>
</body>
</html>`;
  }

  /** Folders of its own that the page may read, besides REDcode's media and its cache. */
  protected folders(): string[] {
    return [];
  }
  private sees = "";
  private look(panel: vscode.WebviewPanel): void {
    this.sees = this.folders().join();
    panel.webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(this.host.extensionUri, "media"), ...[this.host.cache, ...this.folders()].map((f) => vscode.Uri.file(f))] };
  }

  protected post(m: To): void {
    void this.panel?.webview.postMessage(m);
  }
  protected log(text: string): void {
    this.host.log.appendLine(`${this.kind.name}: ${text}`);
  }

  protected next(job: (project: ProjectInfo) => Promise<void>): void {
    this.work = this.work.then(async () => {
      const project = this.host.project();
      if (!project) return this.send();
      try {
        await job(project);
      } catch (e) {
        const text = e instanceof Error ? e.message : String(e);
        this.log(text);
        void vscode.window.showErrorMessage(`${this.kind.name}: ${text}`);
      }
    });
  }

  /** The game's build, for what Apply makes from the game's own files. */
  protected build(): string | undefined {
    const dir = vscode.workspace.getConfiguration("redcode").get<string>("gamePath", "");
    return dir ? gameBuild(dir) : undefined;
  }

  protected running(): BridgeClient {
    const bridge = this.host.bridge();
    if (!bridge?.running) throw new Error("REDbridge is not running. Run REDcode: Restart REDbridge, then press Apply again.");
    return bridge;
  }

  protected progress<T>(title: string, job: (say: (message: string) => void) => Promise<T>): Promise<T>;
  /** With a Cancel button, which ends `stop`. */
  protected progress<T>(title: string, job: (say: (message: string) => void, stop: AbortSignal) => Promise<T>, cancellable: true): Promise<T>;
  protected progress<T>(title: string, job: (say: (message: string) => void, stop: AbortSignal) => Promise<T>, cancellable = false): Promise<T> {
    return Promise.resolve(
      vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `${this.kind.name}: ${title}`, cancellable }, (p, token) => {
        const stop = new AbortController();
        token.onCancellationRequested(() => stop.abort());
        return job((message) => p.report({ message }), stop.signal);
      }),
    );
  }

  /** Asks before Apply writes over files that are somebody's own work. */
  protected async mayWrite(files: readonly string[]): Promise<boolean> {
    if (!files.length) return true;
    const one = files.length === 1;
    const pick = await vscode.window.showWarningMessage(`The project already has its own version of ${one ? "a file" : `${files.length} files`} of ${this.kind.of}. Replace ${one ? "it" : "them"}?`, { modal: true, detail: files.join("\n") }, "Replace");
    return pick === "Replace";
  }

  /** Asks before Back to the Game's takes Apply's files out, naming the ones that stay since somebody changed them. */
  protected async mayTakeOut(made: readonly MadeFile[], changed: readonly string[]): Promise<boolean> {
    const out = made.map((m) => m.path).filter((p) => !changed.includes(p));
    const stay = changed.length ? `\n\nChanged since Apply, so ${changed.length === 1 ? "it stays" : "they stay"}:\n${changed.join("\n")}` : "";
    const pick = await vscode.window.showWarningMessage(`Take ${this.kind.what} out of the project?`, { modal: true, detail: `${this.kind.stays}${out.length ? `\n\nTaken out:\n${out.join("\n")}` : ""}${stay}` }, "Take Out");
    return pick === "Take Out";
  }
  protected toldStaying(changed: readonly string[]): void {
    if (changed.length) void vscode.window.showInformationMessage(`${this.kind.name}: ${changed.length === 1 ? "one file was changed since Apply and stays" : `${changed.length} files were changed since Apply and stay`} in the project: ${changed.join(", ")}`);
  }
}
