// The Create view: a new animation from scratch or from words. The page is media/create.js; what it asks comes back here,
// and the result lands on the Desk and opens in REDcode's animation editor.

import * as vscode from "vscode";
import { cost, Models, Rigs } from "./clips";
import type { RedcodeApi } from "./redcode";
import type { Made } from "./work";

export interface CreateHost {
  redcode(): { api: RedcodeApi | undefined; why: string };
  scratch(o: { rig: string; seconds: number; name?: string }): Promise<Made>;
  words(o: { key: string; rig: string; prompt: string; seconds: number; model?: string; inPlace?: boolean; upperBodyOnly?: boolean; name?: string; onStage: (stage: string) => void }): Promise<Made>;
  /** It is on the Desk: shown there and opened. */
  made(m: Made): Promise<void>;
  fail(e: unknown): void;
}

interface Ask {
  type: string;
  prompt?: string;
  rig?: string;
  seconds?: number;
  model?: string;
  inPlace?: boolean;
  upperBodyOnly?: boolean;
  name?: string;
}

/** The service words go to, as REDcode's keys know it. The modder needs its name to get a key. */
const Service = "uthana";
const Stages: Record<string, string> = {
  "stand-in": "Getting a stand-in figure ready",
  queued: "Waiting in the queue",
  running: "Making the motion",
  downloading: "Downloading",
  fitting: "Fitting it to the body",
  importing: "Writing it on the Desk",
};

export class Create implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | undefined;
  private making: "scratch" | "words" | null = null;
  /** The key, as the page was last told. */
  private key: "unknown" | "none" | "denied" | "ready" = "unknown";

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly host: CreateHost,
  ) {}

  async focus(): Promise<void> {
    await vscode.commands.executeCommand("edgeanim.create.focus");
    this.post({ type: "focus" });
  }
  private post(m: unknown): void {
    void this.view?.webview.postMessage(m);
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    const media = vscode.Uri.joinPath(this.context.extensionUri, "media");
    view.webview.options = { enableScripts: true, localResourceRoots: [media] };
    const uri = (f: string) => view.webview.asWebviewUri(vscode.Uri.joinPath(media, f)).toString();
    const nonce = [...Array(24)].map(() => Math.floor(Math.random() * 36).toString(36)).join("");
    view.webview.html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${view.webview.cspSource}; script-src 'nonce-${nonce}'">
<link rel="stylesheet" href="${uri("create.css")}"><link rel="stylesheet" href="${uri("buttons.css")}"><script nonce="${nonce}" src="${uri("buttons.js")}"></script><script nonce="${nonce}" src="${uri("typing.js")}"></script></head><body><main id="create"></main><script nonce="${nonce}" src="${uri("create.js")}"></script></body></html>`;
    view.webview.onDidReceiveMessage((m: Ask) => void this.on(m).catch((e) => this.host.fail(e)));
    view.onDidDispose(() => (this.view = undefined));
  }

  get visible(): boolean {
    return !!this.view?.visible;
  }
  /** Whether a key is there, without asking the modder anything; not known while REDbridge is not running. */
  private async keyState(): Promise<"unknown" | "none" | "denied" | "ready"> {
    const key = await Promise.resolve(this.host.redcode().api?.keys?.status(Service, "EDGEanim")).catch(() => undefined);
    return !key ? "unknown" : !key.set ? "none" : key.access === "denied" ? "denied" : "ready";
  }
  /** REDbridge answers now: the page is drawn again only when that says what it did not know. */
  async answered(): Promise<void> {
    if (this.key === "unknown" && (await this.keyState()) !== "unknown") await this.refresh();
  }

  /** What the page shows now. */
  async refresh(): Promise<void> {
    if (!this.view) return;
    const { api, why } = this.host.redcode();
    this.key = await this.keyState();
    this.post({
      type: "state",
      why: api ? "" : why,
      starting: !api && !why,
      key: this.key,
      making: this.making,
      rigs: Object.values(Rigs).map((r) => ({ id: r.id, label: r.label })),
      models: Object.entries(Models).map(([id, m]) => ({
        id,
        label: id.replace("text-to-motion-", "").replace("-", " "),
        min: m.min,
        max: m.max,
        costs: Object.fromEntries(Array.from({ length: m.max - m.min + 1 }, (_, i) => [m.min + i, cost(id as keyof typeof Models, m.min + i)])),
      })),
    });
  }

  private async on(m: Ask): Promise<void> {
    const keys = this.host.redcode().api?.keys;
    const name = m.name?.trim() || undefined;
    const rig = m.rig ?? "man_base";
    const seconds = m.seconds ?? 5;
    switch (m.type) {
      case "ready":
        return this.refresh();
      case "new":
        return this.make("scratch", () => this.host.scratch({ rig, seconds, name }));
      case "words": {
        const prompt = m.prompt?.trim();
        if (!prompt) return;
        return this.make("words", async () => {
          const key = await keys?.get(Service, "EDGEanim");
          if (!key) throw new Error("EDGEanim may not use the key, or none is set: see REDcode's Keys view");
          return vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "EDGEanim: making the animation, about a minute" }, (progress) =>
            this.host.words({
              key,
              rig,
              prompt,
              seconds,
              model: m.model,
              inPlace: m.inPlace,
              upperBodyOnly: m.upperBodyOnly,
              name,
              onStage: (s) => {
                if (Stages[s]) progress.report({ message: Stages[s] });
                this.post({ type: "stage", text: Stages[s] ?? "" });
              },
            }),
          );
        });
      }
      case "addKey":
        await keys?.ask(Service, "EDGEanim");
        return this.refresh();
      case "keys":
        return void (await vscode.commands.executeCommand("redcode.keys.focus"));
      case "redcode":
        return void (await vscode.commands.executeCommand("extension.open", "edgemodders.redcode-cyberpunk"));
    }
  }

  private async make(how: "scratch" | "words", run: () => Promise<Made>): Promise<void> {
    if (this.making || !this.host.redcode().api) return;
    this.making = how;
    void this.refresh();
    try {
      const made = await run();
      this.post({ type: "made", how });
      await this.host.made(made);
    } finally {
      this.making = null;
      void this.refresh();
    }
  }
}
