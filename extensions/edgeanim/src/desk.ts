// The Desk: where an animation starts and where the work goes on. The page is media/desk.js; everything it does comes
// back here, and REDcode does the making.

import * as vscode from "vscode";
import { cost, Models, Rigs, type ClipRow } from "./clips";
import type { RedcodeApi } from "./redcode";

export interface DeskHost {
  redcode(): { api: RedcodeApi | undefined; why: string };
  /** The clip in the animation editor, or the last one that was. */
  clip(): ClipRow | undefined;
  log: vscode.OutputChannel;
  edit(clip: ClipRow): Promise<void>;
  /** A clip was made: its file. */
  made(file: string): void;
}

interface Ask {
  type: string;
  prompt?: string;
  rig?: string;
  length?: number;
  model?: string;
  inPlace?: boolean;
  upperBodyOnly?: boolean;
  name?: string;
}

/** The service words go to, as REDcode's keys know it. The modder needs its name to get a key. */
const Service = "uthana";

export class Desk implements vscode.WebviewViewProvider, vscode.Disposable {
  private view: vscode.WebviewView | undefined;
  private making = false;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly host: DeskHost,
  ) {}

  dispose(): void {}

  async focus(): Promise<void> {
    await vscode.commands.executeCommand("edgeanim.desk.focus");
    void this.view?.webview.postMessage({ type: "focus" });
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    const media = vscode.Uri.joinPath(this.context.extensionUri, "media");
    view.webview.options = { enableScripts: true, localResourceRoots: [media] };
    const uri = (f: string) => view.webview.asWebviewUri(vscode.Uri.joinPath(media, f)).toString();
    const nonce = [...Array(24)].map(() => Math.floor(Math.random() * 36).toString(36)).join("");
    view.webview.html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${view.webview.cspSource}; script-src 'nonce-${nonce}'">
<link rel="stylesheet" href="${uri("desk.css")}"></head><body><main id="desk"></main><script nonce="${nonce}" src="${uri("desk.js")}"></script></body></html>`;
    view.webview.onDidReceiveMessage((m: Ask) => void this.on(m).catch((e) => this.fail(e)));
    view.onDidDispose(() => (this.view = undefined));
  }

  /** What the page shows now. */
  async refresh(): Promise<void> {
    if (!this.view) return;
    const { api, why } = this.host.redcode();
    const project = api?.project();
    const clip = this.host.clip();
    // Whether a key is there, without asking the modder anything; not known while REDbridge is not running.
    const key = await Promise.resolve(api?.keys?.status(Service, "EDGEanim")).catch(() => undefined);
    void this.view?.webview.postMessage({
      type: "state",
      why: api ? "" : why,
      starting: !api && !why,
      project: project?.name ?? null,
      key: !key ? "unknown" : !key.set ? "none" : key.access === "denied" ? "denied" : "ready",
      making: this.making,
      rigs: Object.values(Rigs).map((r) => ({ id: r.id, label: r.label })),
      models: Object.entries(Models).map(([id, m]) => ({ id, label: id.replace("text-to-motion-", "").replace("-", " "), min: m.min, max: m.max, costs: Object.fromEntries(Array.from({ length: m.max - m.min + 1 }, (_, i) => [m.min + i, cost(id as keyof typeof Models, m.min + i)])) })),
      clip: clip ? { name: clip.name, who: clip.who, seconds: clip.seconds, unapplied: clip.unapplied, exits: clip.exits, pairedWith: clip.pairedWith, prompt: clip.prompt, from: clip.from } : null,
    });
  }

  private fail(e: unknown): void {
    const text = e instanceof Error ? e.message : String(e);
    if (/^cancelled$/i.test(text)) return;
    this.host.log.appendLine(text);
    void vscode.window.showErrorMessage(`EDGEanim: ${text}`);
  }

  private async on(m: Ask): Promise<void> {
    const run = (command: string, ...args: unknown[]) => vscode.commands.executeCommand(command, ...args);
    const clip = this.host.clip();
    switch (m.type) {
      case "ready":
        return this.refresh();
      case "make":
        return this.make(m);
      case "addKey":
        await this.host.redcode().api?.keys?.ask(Service, "EDGEanim");
        return this.refresh();
      case "keys":
        return void (await run("redcode.keys.focus"));
      case "newProject":
        return void (await run("redcode.newProject"));
      case "openFolder":
        return void (await run("vscode.openFolder"));
      case "redcode":
        return void (await run("extension.open", "edgemodders.redcode-cyberpunk"));
      case "fromGlb":
        return void (await run("edgeanim.fromGlb"));
      case "watchGame":
        return void (await run("edgeanim.watchGame"));
      case "wiki":
        return void (await run("edgeanim.wiki"));
      case "edit":
        return clip && this.host.edit(clip);
      case "addToLibrary":
        return void (clip && (await run("edgeanim.addToLibrary", clip)));
      case "packAndPlay":
        return void (await this.host.redcode().api?.packAndPlay());
    }
  }

  private async make(m: Ask): Promise<void> {
    const api = this.host.redcode().api;
    if (!api?.generateAnimation || this.making || !m.prompt?.trim()) return;
    this.making = true;
    void this.refresh();
    try {
      const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "EDGEanim: making the animation, about a minute" }, () =>
        api.generateAnimation!({ prompt: m.prompt!.trim(), rig: m.rig, length: m.length, model: m.model, inPlace: m.inPlace, upperBodyOnly: m.upperBodyOnly, ...(m.name?.trim() ? { name: m.name.trim() } : {}) }, "EDGEanim"),
      );
      this.host.made(r.file);
      void vscode.window.showInformationMessage([`Made ${r.clip}${r.cost !== undefined ? ` ($${r.cost.toFixed(2)})` : ""}. Change it on the timeline, then Pack and Play.`, ...r.notes].join(" "));
      void this.view?.webview.postMessage({ type: "made" });
    } finally {
      this.making = false;
      void this.refresh();
    }
  }
}
