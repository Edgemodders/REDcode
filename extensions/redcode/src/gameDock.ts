// The game's window on an editor tab, over REDbridge's window.* (docs/design/game-view.md; REDbridge #22).
// One REDbridge of its own, started with --windows: it finds the game's window, keeps it on the tab's page,
// and says when the game has the focus, stops answering or closes. No VS Code imports: the tab is gameView.ts.

import { execFile } from "node:child_process";
import type { BridgeClient } from "./bridgeClient";

/** The class of the game's window. Only ever dock the game: a docked window is owned, cut and has its frame taken. */
export const GameWindowClass = "W2ViewportClass";
/** The class of VS Code's windows. */
const CodeWindowClass = "Chrome_WidgetWin_1";
/** The longest window.reclip holds a window hidden, and how often a hidden tab asks again. */
const HoldMs = 2000;
const HoldEveryMs = 1000;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface FoundWindow {
  hwnd: number;
  pid: number;
  title: string;
  visible: boolean;
  clientWidth: number;
  clientHeight: number;
}

interface DockState {
  docked: boolean;
  hwnd: number;
  owner: number;
  webviewRect: Rect | null;
  windowRect: Rect | null;
  shown: boolean;
  focused: boolean;
  hung: boolean;
  releaseKey: string | null;
  releaseKeyRegistered: boolean;
}

export type DockEvent =
  | { event: "waiting"; seconds: number }
  /** The game is on the tab. cut: it is bigger than the tab, so a part of it shows. */
  | { event: "docked"; width: number; height: number; cut: boolean; releaseKey: boolean }
  | { event: "focus"; game: boolean }
  | { event: "released" }
  | { event: "hung" }
  | { event: "answering" }
  /** The game's window is gone: docking is over. */
  | { event: "lost" }
  /** Docking could not start or go on: it is over. */
  | { event: "failed"; why: string };

export interface GameDockOptions {
  /** A REDbridge with window.*, not started yet. Called again when one stops by itself. */
  bridge: () => BridgeClient;
  /** The tab's page title, by which REDbridge finds it. */
  title: string;
  /** VS Code's main process, which owns its windows. */
  codePid: number;
  releaseKey: string;
  /** Real pixels at the tab's bottom that the game leaves free. */
  bottom: () => number;
  on: (e: DockEvent) => void;
  log: (line: string) => void;
  waitSeconds?: number;
  /** For a check against a stand-in window: its class and its process, so that no other window is ever taken. */
  standIn?: { class: string; pid: number };
}

/**
 * Puts a window in front of the others without giving it the focus. REDbridge 0.24.0 makes the game VS Code's own
 * window and places it, but a game that already ran behind VS Code stays behind it, so the tab stayed black until
 * Alt+Tab (the owner, RC50, 2026-12-20). REDbridge has no call for it yet: https://github.com/Edgemodders/REDbridge/issues/22.
 */
function raise(hwnd: number): Promise<string | undefined> {
  const script =
    "Add-Type -Namespace RC -Name U -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int t, uint f);'; " +
    // HWND_TOP; NOSIZE, NOMOVE, NOACTIVATE, ASYNCWINDOWPOS: a game that does not answer cannot hold it up.
    `[void][RC.U]::SetWindowPos([IntPtr]${Math.trunc(hwnd)}, [IntPtr]::Zero, 0, 0, 0, 0, 0x4013)`;
  return new Promise((resolve) => {
    execFile("powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")], { windowsHide: true, timeout: 15000 }, (e) => resolve(e ? e.message.split("\n")[0] : undefined));
  });
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export class GameDock {
  private client: BridgeClient | undefined;
  private over = false;
  private visible = true;
  private owner = 0;
  private bottom = 0;
  private shown = false;
  /** VS Code's window is minimised: the game is hidden with it, and the tab is not elsewhere. */
  private minimised = false;
  private hung = false;
  private docking: Promise<void> | undefined;
  private hold: NodeJS.Timeout | undefined;
  private watch: NodeJS.Timeout | undefined;
  private restarts = 0;

  constructor(private readonly o: GameDockOptions) {}

  /** Whether the docking has ended: the game closed, it failed, or stop() was called. */
  get ended(): boolean {
    return this.over;
  }

  /**
   * Waits for the game's window and docks it. What happens comes through `on`; it never rejects. size: what a
   * running game was just told to become, waited for a while first: docked in the middle of that change, the game
   * ended at the wrong size until it got the focus.
   */
  async start(size?: { width: number; height: number }): Promise<void> {
    try {
      this.connect();
      await this.waitForGame();
      if (size) await this.waitForSize(size);
      if (this.over) return;
      await this.dock();
      // Every second: a tab dragged to another VS Code window is in another owner window, where REDbridge does not look.
      this.watch = setInterval(() => void this.follow(), 1000);
    } catch (e) {
      this.fail(message(e));
    }
  }

  /** The tab was switched to or away from. Hidden at once, and held so: the page may stay in VS Code's window while hidden. */
  setVisible(visible: boolean): void {
    this.visible = visible;
    clearInterval(this.hold);
    this.hold = undefined;
    if (visible) {
      void this.reclip(0);
      return;
    }
    void this.reclip(HoldMs);
    this.hold = setInterval(() => void this.reclip(HoldMs), HoldEveryMs);
  }

  /** Hides the game for a moment, as a switch away from the tab and back does: with that it takes a new size every time. */
  async blink(ms: number): Promise<void> {
    if (this.visible) await this.reclip(ms);
    await sleep(ms);
  }

  /** The tab's free strip changed, such as on a screen with another scaling: docks again when it did. */
  async refit(): Promise<void> {
    if (this.over || !this.owner || Math.abs(this.o.bottom() - this.bottom) < 2) return;
    await this.dock().catch((e) => this.o.log(`dock: ${message(e)}`));
  }

  /** Lets the game go: an ordinary window again, with its frame back. */
  async stop(): Promise<void> {
    if (this.over && !this.client) return;
    this.over = true;
    this.clear();
    const client = this.client;
    this.client = undefined;
    if (!client) return;
    // Undock first: a REDbridge that is only ended would leave the game cut and owned by VS Code's window.
    await Promise.race([client.request("window.undock").catch((e) => this.o.log(`undock: ${message(e)}`)), sleep(5000)]);
    client.stop();
  }

  private clear(): void {
    clearInterval(this.hold);
    clearInterval(this.watch);
    this.hold = this.watch = undefined;
  }

  private fail(why: string): void {
    if (this.over) return;
    void this.stop();
    this.o.on({ event: "failed", why });
  }

  private connect(): void {
    const client = this.o.bridge();
    this.client = client;
    const mine = (work: () => void) => {
      if (this.client === client && !this.over) work();
    };
    client.on("log", (line) => this.o.log(line));
    client.on("error", (e) => mine(() => this.fail(`REDbridge did not start: ${e.message}`)));
    client.on("exit", (code) => mine(() => void this.reconnect(code)));
    client.start();
    client.onNotification<{ focused: boolean }>("window.focus", (p) => mine(() => this.o.on({ event: "focus", game: p.focused })));
    client.onNotification("window.released", () => mine(() => this.o.on({ event: "released" })));
    client.onNotification<{ shown: boolean; why: string | null }>("window.shown", (p) =>
      mine(() => {
        this.shown = p.shown;
        this.minimised = p.why === "owner minimised";
      }),
    );
    client.onNotification("window.hung", () =>
      mine(() => {
        this.hung = true;
        this.o.on({ event: "hung" });
      }),
    );
    client.onNotification("window.answering", () =>
      mine(() => {
        this.hung = false;
        this.o.on({ event: "answering" });
      }),
    );
    client.onNotification<{ reason: string }>("window.lost", (p) =>
      mine(() => {
        // The VS Code window the game was on has closed, with the tab now in another: follow() finds that one.
        if (p.reason === "owner") {
          this.shown = this.minimised = false;
          return;
        }
        void this.stop();
        this.o.on({ event: "lost" });
      }),
    );
  }

  /** REDbridge stopped by itself, or an update ended it: the game is still VS Code's, so take it up again. */
  private async reconnect(code: number | null): Promise<void> {
    this.o.log(`REDbridge for the game's tab stopped (${code ?? "ended"})`);
    if (++this.restarts > 3) return this.fail("REDbridge keeps stopping. The log says more.");
    const docked = this.owner !== 0;
    await sleep(2000);
    if (this.over) return;
    try {
      this.connect();
      // Before the first docking, start() is still waiting for the game and goes on with the new one.
      if (docked) await this.dock();
    } catch (e) {
      this.fail(message(e));
    }
  }

  private call<T>(method: string, params?: Record<string, unknown>): Promise<T> {
    return this.client ? this.client.request<T>(method, params) : Promise.reject(new Error("REDbridge is not running."));
  }

  private get game(): { class: string; pid?: number } {
    return this.o.standIn ?? { class: GameWindowClass };
  }

  private findGame(): Promise<FoundWindow | null> {
    return this.call("window.find", this.game);
  }

  private async waitForGame(): Promise<void> {
    const wait = this.o.waitSeconds ?? 180;
    const since = Date.now();
    let said = 0;
    while (!this.over) {
      // A REDbridge that stopped meanwhile answers nothing: reconnect() is bringing it back.
      if (await this.findGame().catch((e) => (/--windows/.test(message(e)) ? Promise.reject(e) : null))) return;
      const seconds = Math.round((Date.now() - since) / 1000);
      if (seconds >= wait) throw new Error(`The game's window did not appear in ${wait} seconds.`);
      if (seconds >= said + 5) this.o.on({ event: "waiting", seconds: (said = seconds) });
      await sleep(500);
    }
  }

  private async waitForSize(size: { width: number; height: number }): Promise<void> {
    for (const since = Date.now(); !this.over && Date.now() - since < 10000; await sleep(200)) {
      const w = await this.findGame().catch(() => null);
      if (w?.clientWidth === size.width && w.clientHeight === size.height) return;
    }
    if (!this.over) this.o.log(`the game did not become ${size.width}x${size.height} in 10 seconds: docking it as it is`);
  }

  /** VS Code's window in front of its others, which is the one the tab was just opened in or dragged to. */
  private async codeWindow(): Promise<number | undefined> {
    const w = await this.call<FoundWindow | null>("window.find", { class: CodeWindowClass, pid: this.o.codePid });
    return w?.visible && w.title ? w.hwnd : undefined;
  }

  private dock(owner?: number): Promise<void> {
    const before = this.docking ?? Promise.resolve();
    const run = before.catch(() => undefined).then(() => this.dockNow(owner));
    this.docking = run;
    return run;
  }

  private async dockNow(owner?: number): Promise<void> {
    if (this.over) return;
    owner ??= (await this.codeWindow()) ?? this.owner;
    this.bottom = this.o.bottom();
    const s = await this.call<DockState>("window.dock", {
      ...this.game,
      owner: owner ? { hwnd: owner } : { pid: this.o.codePid, title: "Visual Studio Code" },
      webview: this.o.title,
      releaseKey: this.o.releaseKey,
      inset: { bottom: this.bottom },
    });
    if (this.over) return;
    this.owner = s.owner;
    this.shown = s.shown && !!s.webviewRect;
    this.hung = s.hung;
    if (!this.visible) this.setVisible(false);
    const raised = await raise(s.hwnd);
    if (raised) this.o.log(`could not bring the game in front: ${raised}`);
    if (this.over) return;
    const game = s.windowRect;
    const tab = s.webviewRect;
    this.o.log(`docked: ${JSON.stringify(s)}`);
    this.o.on({
      event: "docked",
      width: game?.width ?? 0,
      height: game?.height ?? 0,
      cut: !!game && !!tab && (game.width > tab.width || game.height > tab.height - this.bottom),
      releaseKey: s.releaseKeyRegistered,
    });
  }

  /** The tab shows and the game does not: look for the tab in the VS Code window in front, when that is another one. */
  private async follow(): Promise<void> {
    if (this.over || !this.visible || this.shown || this.minimised || this.hung) return;
    try {
      const front = await this.codeWindow();
      if (front && front !== this.owner && !this.over && this.visible && !this.shown) await this.dock(front);
    } catch (e) {
      this.o.log(`follow: ${message(e)}`);
    }
  }

  private async reclip(holdMs: number): Promise<void> {
    if (this.over || !this.owner) return;
    await this.call("window.reclip", { holdMs }).catch((e) => this.o.log(`reclip: ${message(e)}`));
  }
}
