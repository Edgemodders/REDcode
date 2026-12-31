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
/** The longest a call may take while the game is let go: a REDbridge that says nothing then is given up. */
const LetGoCallMs = 10000;
/** The longest an update of REDbridge waits for a game that does not answer. */
export const PauseSeconds = 60;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Point = Pick<Rect, "x" | "y">;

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
  /** Why docking is over: "window" when the game's window is gone. */
  ended: string | null;
}

/** Whether window.undock let the game go whole: one that does not answer keeps its cut and stays without its frame. */
const letGoWhole = (s: DockState) => s.ended === "window" || (!s.hung && !s.docked);

export type DockEvent =
  | { event: "waiting"; seconds: number }
  /** The game is on the tab. cut: it is bigger than the tab, so a part of it shows. hung: it does not answer yet. */
  | { event: "docked"; width: number; height: number; cut: boolean; releaseKey: boolean; hung: boolean }
  | { event: "focus"; game: boolean }
  | { event: "released" }
  | { event: "hung" }
  | { event: "answering" }
  /** REDbridge's files are being replaced: the game is let go, and docked again after. */
  | { event: "updating" }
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
  /** The game's own processes: other games have windows of the same class. */
  gamePids: () => Promise<number[]>;
  /** Whether REDbridge's files are being replaced: none is started meanwhile. */
  updating?: () => boolean;
  /**
   * The docked game's process while it does not answer, undefined once it does. VS Code ending then ends this
   * REDbridge, which leaves such a window cut: a note of it lets the next window put that right.
   */
  silent?: (pid: number | undefined) => void;
  /** How long a game that does not answer is waited for when it is let go: 5 minutes. */
  answerSeconds?: number;
  /** Windows' own calls on the game's window. For a check, which starts no process. */
  windows?: WindowCalls;
  /** For a check against a stand-in window: its class and its process, so that no other window is ever taken. */
  standIn?: { class: string; pid: number };
}

/** What REDbridge's window.* does not do yet, asked of Windows. */
export interface WindowCalls {
  /** Puts a window in front of the others, or says why it could not. */
  raise(hwnd: number): Promise<string | undefined>;
  /** Where a window is on the desktop, frame and all; undefined when it is minimised or cannot be asked. */
  place(hwnd: number): Promise<Point | undefined>;
  /** Moves a window from where the tab left it to where it was; or says why it could not. Moved since, it stays. */
  putBack(hwnd: number, from: Point, to: Point): Promise<string | undefined>;
}

/** Runs one line of PowerShell over user32, in real pixels, and gives its output. */
function user32(line: string): Promise<string> {
  const script =
    "Add-Type -Namespace RC -Name U -MemberDefinition '" +
    '[DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int t, uint f); ' +
    '[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, [Out] int[] r); ' +
    '[DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h); ' +
    '[DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);' +
    "'; [void][RC.U]::SetThreadDpiAwarenessContext([IntPtr]::new(-4)); $r = New-Object int[] 4; " +
    line;
  return new Promise((resolve, reject) => {
    execFile("powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")], { windowsHide: true, timeout: 15000 }, (e, out) => (e ? reject(new Error(e.message.split("\n")[0])) : resolve(String(out).trim())));
  });
}

/**
 * REDbridge 0.24.0 makes the game VS Code's own window and places it, but a game that already ran behind VS Code
 * stays behind it, so the tab stayed black until Alt+Tab (the owner, RC50, 2026-12-20). Let go, it stays where the
 * tab was: a borderless game was then mostly off its screen (EDGEweb, 2026-12-30). REDbridge has no call for either
 * yet: https://github.com/Edgemodders/REDbridge/issues/37.
 */
const windowsCalls: WindowCalls = {
  raise: (hwnd) =>
    // HWND_TOP; NOSIZE, NOMOVE, NOACTIVATE, ASYNCWINDOWPOS: a game that does not answer cannot hold it up.
    user32(`[void][RC.U]::SetWindowPos([IntPtr]${Math.trunc(hwnd)}, [IntPtr]::Zero, 0, 0, 0, 0, 0x4013)`).then(() => undefined, message),
  place: async (hwnd) => {
    const h = `[IntPtr]${Math.trunc(hwnd)}`;
    const out = await user32(`if (-not [RC.U]::IsIconic(${h}) -and [RC.U]::GetWindowRect(${h}, $r)) { $r -join ',' }`);
    const [left, top, right, bottom] = out.split(",").map(Number);
    return right > left && bottom > top ? { x: left, y: top } : undefined;
  },
  putBack: (hwnd, from, to) => {
    const h = `[IntPtr]${Math.trunc(hwnd)}`;
    // Well elsewhere: REDnode has given the game its own size and mode back, and with them its place, or somebody moved
    // it. The frame coming back can shift it by the height of a title bar.
    const there = `[Math]::Abs($r[0] - ${from.x}) -le 100 -and [Math]::Abs($r[1] - ${from.y}) -le 100`;
    // NOSIZE, NOZORDER, NOACTIVATE, ASYNCWINDOWPOS.
    return user32(`if ([RC.U]::GetWindowRect(${h}, $r) -and ${there}) { [void][RC.U]::SetWindowPos(${h}, [IntPtr]::Zero, ${to.x}, ${to.y}, 0, 0, 0x4015) }`).then(() => undefined, message);
  },
};

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** An answer, or a rejection when none comes in time. */
function within<T>(ms: number, answer: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<T>((_, reject) => (timer = setTimeout(() => reject(new Error("REDbridge does not answer")), ms)));
  return Promise.race([answer, late]).finally(() => clearTimeout(timer));
}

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
  private pid = 0;
  /** Where the game's window was before the tab took it, to put it back there. */
  private before: { hwnd: number; place: Point } | undefined;
  /** start() has come to docking: a new REDbridge docks at once. */
  private taken = false;
  /** A REDbridge was told to dock the game and has not let it go: one that stops now leaves it cut and owned. */
  private held = false;
  /** The game is let go for a change of its size: nothing else docks or hides it meanwhile. */
  private sizing = false;
  private leaving: Promise<void> | undefined;
  private pausing: Promise<void> | undefined;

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
    if (this.over) return;
    try {
      while (this.o.updating?.() && !this.over) await sleep(500);
      if (this.over) return;
      this.connect();
      await this.waitForGame();
      if (size) await this.waitForSize(size);
      if (this.over) return;
      this.taken = true;
      const client = this.client;
      // Without this REDbridge any more, again() docks with the next one.
      await this.dock().catch((e) => (client && this.client === client ? Promise.reject(e) : undefined));
      if (this.over) return;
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

  /**
   * Changes the game's size with its window let go, and docks it again once it has that size. Docked, REDbridge takes
   * the frame off that the game puts on first when it changes, and the window ended at a size less that frame: 1254x649
   * (2026-12-20), 1894x1009 (2026-12-30). change: has the game change, and says what to, or undefined when it does not.
   * Once start() has docked the game; before that it only runs change.
   */
  async resize(change: () => Promise<{ width: number; height: number } | undefined>): Promise<void> {
    await this.docking?.catch(() => undefined);
    const client = this.client;
    if (this.over || !this.taken || !client) return void (await change());
    this.sizing = true;
    try {
      const whole = await this.release(client, Date.now() + 5000, false).catch((e) => this.o.log(`undock: ${message(e)}`));
      if (this.over) return;
      if (!whole) this.o.log("the game was not let go: its size stays");
      else {
        this.held = false;
        const size = await change();
        if (size) await this.waitForSize(size);
      }
    } finally {
      this.sizing = false;
      // Another REDbridge by now, or none while its files are replaced: again() docks with that one.
      if (!this.over && this.client === client) await this.dockAgain();
    }
  }

  private async dockAgain(): Promise<void> {
    const client = this.client;
    try {
      const there = await this.call("window.find", this.game);
      if (this.over || this.client !== client) return;
      if (!there) return this.lost();
      await this.dock();
    } catch (e) {
      if (this.client === client) this.fail(message(e));
    }
  }

  /** The tab's free strip changed, such as on a screen with another scaling: docks again when it did. */
  async refit(): Promise<void> {
    if (this.over || this.sizing || !this.owner || Math.abs(this.o.bottom() - this.bottom) < 2) return;
    await this.dock().catch((e) => this.o.log(`dock: ${message(e)}`));
  }

  /**
   * Lets the game go: an ordinary window again, with its frame back. Done at once, but for a game that does not
   * answer: that one is waited for, up to 5 minutes. Never rejects; a second call waits for the first.
   */
  stop(): Promise<void> {
    this.over = true;
    this.clear();
    return (this.leaving ??= this.letGo());
  }

  /**
   * REDbridge's files are about to be replaced: lets the game go and ends this REDbridge, which holds them.
   * The next one is started once `updating` says no more, and docks again. A game that does not answer is waited
   * for here too, up to a minute: only this REDbridge can put its frame back.
   */
  pause(): Promise<void> {
    const client = this.client;
    if (this.over || !client) return this.pausing ?? Promise.resolve();
    this.client = undefined;
    this.o.on({ event: "updating" });
    return (this.pausing = this.pauseNow(client).finally(() => (this.pausing = undefined)));
  }

  private async pauseNow(client: BridgeClient): Promise<void> {
    const until = Date.now() + Math.min(this.o.answerSeconds ?? 300, PauseSeconds) * 1000;
    try {
      if (await this.release(client, until)) this.held = false;
      else this.o.log("the game still does not answer: REDbridge is replaced without it, and its window may stay without its title bar");
    } catch (e) {
      this.o.log(`undock: ${message(e)}`);
    }
    await client.stopAndWait();
    void this.again();
  }

  /**
   * Lets go a game that an earlier VS Code window left cut, because it did not answer when that window ended. Waited
   * for as in stop(); its frame stays off, which only the REDbridge of then could put back.
   */
  static letGoLeft(pid: number, o: Omit<GameDockOptions, "title" | "bottom" | "on">): Promise<void> {
    const dock = new GameDock({ ...o, title: "Cyberpunk 2077 (no tab)", bottom: () => 0, on: () => undefined });
    dock.pid = pid;
    dock.held = true;
    return dock.stop();
  }

  private async letGo(): Promise<void> {
    // Closed while REDbridge's files are about to be replaced: two REDbridges must not dock the game at once.
    await this.pausing;
    const until = Date.now() + (this.o.answerSeconds ?? 300) * 1000;
    let client = this.client;
    this.client = undefined;
    // Twice: a REDbridge that has stopped, or stops now, leaves the game cut and owned by VS Code's window. Another
    // docks it once more, to let it go. It cannot put the frame back: only the one that took it off knows it.
    for (let i = 0; i < 2; i++) {
      try {
        let whole = true;
        if (client) whole = await this.release(client, until);
        else if (this.held) {
          while (this.o.updating?.() && Date.now() < until) await sleep(500);
          client = this.o.bridge();
          client.on("log", (line) => this.o.log(line));
          client.on("error", (e) => this.o.log(`REDbridge did not start: ${e.message}`));
          client.start();
          if (await this.takeUp(client)) whole = await this.release(client, until);
        }
        client?.stop();
        if (!whole) this.o.log("the game still does not answer: its window may stay cut. Run Game in Tab and Undock put that right.");
        return;
      } catch (e) {
        this.o.log(`undock: ${message(e)}`);
        client?.stop();
        client = undefined;
      }
    }
  }

  /** Undocks the game once it answers. False when it did not until then: its window may stay cut. back: to where it was. */
  private async release(client: BridgeClient, until: number, back = true): Promise<boolean> {
    const ask = (method: string) => within(LetGoCallMs, client.request<DockState>(method));
    // A game that does not answer stays docked until it does, though its owner is cleared: undocked now, it would
    // keep its cut, or stay invisible, and only this REDbridge can put its frame back.
    let s: DockState | undefined = this.hung ? await ask("window.state") : undefined;
    for (;;) {
      if (s?.docked && s.hung) this.o.log("the game does not answer: it is let go when it does");
      while (s?.docked && s.hung && Date.now() < until) {
        await sleep(500);
        s = await ask("window.state");
      }
      let from: Point | null | undefined = (await ask("window.state")).windowRect;
      // Let go already, for a change of its size that Undock cut short: where it is now.
      if (!from && back && !this.held && this.before) from = await this.windows.place(this.before.hwnd).catch(() => undefined);
      const gone = await ask("window.undock");
      const whole = letGoWhole(gone);
      this.setHung(!whole);
      if (back && whole && from && this.before && gone.ended !== "window") {
        const why = await this.windows.putBack(this.before.hwnd, from, this.before.place);
        if (why) this.o.log(`could not put the game back where it was: ${why}`);
      }
      if (whole || Date.now() >= until) return whole;
      // It stopped answering just then: dock it once more, so that it can be let go whole.
      await sleep(500);
      s = await this.takeUp(client);
      if (!s) return true;
    }
  }

  /** Docks the game only to let it go again; nothing when its window is gone. */
  private async takeUp(client: BridgeClient): Promise<DockState | undefined> {
    if (!(await within(LetGoCallMs, client.request("window.find", this.game)))) return undefined;
    const owner = (await within(LetGoCallMs, this.codeWindow(client))) ?? this.owner;
    return within(LetGoCallMs, client.request<DockState>("window.dock", this.dockParams(owner)));
  }

  private setHung(hung: boolean): void {
    if (hung !== this.hung) this.o.silent?.(hung ? this.game.pid : undefined);
    this.hung = hung;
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
    client.on("exit", (code) =>
      mine(() => {
        this.client = undefined;
        this.reconnect(code);
      }),
    );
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
        this.setHung(true);
        this.o.on({ event: "hung" });
      }),
    );
    client.onNotification("window.answering", () =>
      mine(() => {
        this.setHung(false);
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
        this.lost();
      }),
    );
  }

  private lost(): void {
    this.held = false;
    void this.stop();
    this.o.on({ event: "lost" });
  }

  /** REDbridge stopped by itself, or an update ended it: the game is still VS Code's, so take it up again. */
  private reconnect(code: number | null): void {
    this.o.log(`REDbridge for the game's tab stopped (${code ?? "ended"})`);
    // One that an update in another window ended is no fault.
    if (!this.o.updating?.() && ++this.restarts > 3) return this.fail("REDbridge keeps stopping. The log says more.");
    void this.again();
  }

  private async again(): Promise<void> {
    // Not while its files are replaced: a REDbridge started then would hold them.
    do {
      await sleep(2000);
    } while (!this.over && this.o.updating?.());
    if (this.over) return;
    try {
      this.connect();
      // Before the first docking, start() is still waiting for the game and goes on with the new one.
      if (!this.taken) return;
      await this.dockAgain();
    } catch (e) {
      this.fail(message(e));
    }
  }

  private call<T>(method: string, params?: Record<string, unknown>): Promise<T> {
    return this.client ? this.client.request<T>(method, params) : Promise.reject(new Error("REDbridge is not running."));
  }

  private get windows(): WindowCalls {
    return this.o.windows ?? windowsCalls;
  }

  private get game(): { class: string; pid: number } {
    return this.o.standIn ?? { class: GameWindowClass, pid: this.pid };
  }

  /** The game's window: of its class and its process, since other games have windows of that class too. */
  private async findGame(): Promise<FoundWindow | null> {
    if (this.o.standIn) return this.call("window.find", this.game);
    // By the class first: that costs next to nothing while there is no window at all.
    const any = await this.call<FoundWindow | null>("window.find", { class: GameWindowClass });
    if (!any) return null;
    const pids = await this.o.gamePids();
    for (const pid of pids.includes(any.pid) ? [any.pid] : pids) {
      const w = pid === any.pid ? any : await this.call<FoundWindow | null>("window.find", { class: GameWindowClass, pid });
      if (!w) continue;
      this.pid = pid;
      return w;
    }
    return null;
  }

  private async waitForGame(): Promise<void> {
    const wait = this.o.waitSeconds ?? 180;
    const since = Date.now();
    let said = 0;
    while (!this.over) {
      // A REDbridge that stopped meanwhile answers nothing: again() is bringing it back.
      if (await this.findGame().catch((e) => (/--windows/.test(message(e)) ? Promise.reject(e) : null))) return;
      const seconds = Math.round((Date.now() - since) / 1000);
      if (seconds >= wait) throw new Error(`The game's window did not appear in ${wait} seconds.`);
      if (seconds >= said + 5) this.o.on({ event: "waiting", seconds: (said = seconds) });
      await sleep(500);
    }
  }

  private async waitForSize(size: { width: number; height: number }): Promise<void> {
    for (const since = Date.now(); !this.over && Date.now() - since < 10000; await sleep(200)) {
      const w = await this.call<FoundWindow | null>("window.find", this.game).catch(() => null);
      if (w?.clientWidth === size.width && w.clientHeight === size.height) return;
    }
    if (!this.over) this.o.log(`the game did not become ${size.width}x${size.height} in 10 seconds: docking it as it is`);
  }

  /** VS Code's window in front of its others, which is the one the tab was just opened in or dragged to. */
  private async codeWindow(client = this.client): Promise<number | undefined> {
    const w = await client?.request<FoundWindow | null>("window.find", { class: CodeWindowClass, pid: this.o.codePid });
    return w?.visible && w.title ? w.hwnd : undefined;
  }

  private dock(owner?: number): Promise<void> {
    const before = this.docking ?? Promise.resolve();
    const run = before.catch(() => undefined).then(() => this.dockNow(owner));
    this.docking = run;
    return run;
  }

  private dockParams(owner: number): Record<string, unknown> {
    return {
      ...this.game,
      owner: owner ? { hwnd: owner } : { pid: this.o.codePid, title: "Visual Studio Code" },
      webview: this.o.title,
      releaseKey: this.o.releaseKey,
      inset: { bottom: this.bottom },
    };
  }

  private async dockNow(owner?: number): Promise<void> {
    if (this.over) return;
    owner ??= (await this.codeWindow()) ?? this.owner;
    this.bottom = this.o.bottom();
    if (!this.before && !this.held) await this.notePlace();
    if (this.over) return;
    if (this.client) this.held = true;
    const s = await this.call<DockState>("window.dock", this.dockParams(owner));
    if (this.over) return;
    this.owner = s.owner;
    this.shown = s.shown && !!s.webviewRect;
    this.setHung(s.hung);
    if (!this.visible) this.setVisible(false);
    const raised = await this.windows.raise(s.hwnd);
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
      hung: this.hung,
    });
  }

  private async notePlace(): Promise<void> {
    const w = await this.call<FoundWindow | null>("window.find", this.game).catch(() => null);
    if (!w) return;
    const place = await this.windows.place(w.hwnd).catch((e) => this.o.log(`could not see where the game's window is: ${message(e)}`));
    if (place) this.before = { hwnd: w.hwnd, place };
  }

  /** The tab shows and the game does not: look for the tab in the VS Code window in front, when that is another one. */
  private async follow(): Promise<void> {
    if (this.over || this.sizing || !this.client || !this.visible || this.minimised || (this.shown && !this.hung)) return;
    try {
      // Asked, not only told: of a game that did not answer when it was docked, REDbridge never says that it shows.
      const s = await this.call<DockState>("window.state");
      if (this.over || !this.visible) return;
      const answers = this.hung && s.docked && !s.hung;
      this.shown = s.docked && s.shown && !!s.webviewRect;
      this.setHung(s.docked && s.hung);
      if (answers) this.o.on({ event: "answering" });
      if (this.shown || this.hung) return;
      const front = await this.codeWindow();
      if (front && front !== this.owner && !this.over && this.visible && !this.shown) await this.dock(front);
    } catch (e) {
      this.o.log(`follow: ${message(e)}`);
    }
  }

  private async reclip(holdMs: number): Promise<void> {
    if (this.over || this.sizing || !this.owner || !this.client) return;
    await this.call("window.reclip", { holdMs }).catch((e) => this.o.log(`reclip: ${message(e)}`));
  }
}
