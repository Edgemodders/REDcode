// Run Game in Tab (docs/design/game-view.md, stage G2): the game's own window, kept on an editor tab.
// This is the tab, the game's window mode and resolution before the start and back after the end, and the
// Size list. Keeping the game's window on the tab is REDbridge's window.*, through gameDock.ts.

import { spawn, execFile } from "node:child_process";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { buttonInline } from "./buttons";
import type { BridgeClient } from "./bridgeClient";
import { fitsTab, pickResolution, restoreDisplay, setWindowed, userSettingsFile, WindowModes, type DisplayRestore } from "./gameDisplay";
import { GameDock, PauseSeconds } from "./gameDock";
import { claimTab, finishRestore, gamePids, keptRestore, leftGame, tabTaken, watchTabRequests, type GameTabClaim } from "./gameRun";
import { readStart } from "./gameStart";
import { gameEnv, launchTarget } from "./install";
import { requestDisplay, type LiveDisplay } from "./rednodeService";
import { askRedmod } from "./redmodAsk";

const RestoreKey = "redcode.gameView.restore";
const GameExe = "Cyberpunk2077.exe";
const Idle = "Click the game to play.";
const NotAnswering = "The game is not answering; it is let go until it does.";
const Elsewhere = "The game is in a tab of another VS Code window. Close that tab first, then run this again.";

export interface GameViewDeps {
  context: vscode.ExtensionContext;
  log: vscode.OutputChannel;
  /** The game folder, asking for it when it is not set; throws when the user gives none. */
  gameFolder: () => string;
  /** A REDbridge of the tab's own, with window.*, not started; undefined when there is none REDcode can use. */
  bridge: () => BridgeClient | undefined;
  /** Whether REDcode's REDbridge runs and is one it works with. */
  ready: () => boolean;
  /** Whether REDbridge's files are being replaced, here or in another window. */
  updating: () => boolean;
}

/** REDcodeApi.gameTab (REDcode issue #58, for EDGEfx). */
export interface GameTabApi {
  /** Whether Run Game in Tab can work here now: Windows, and a running REDbridge. Read it each time; it changes as REDbridge starts. */
  readonly available: boolean;
  /**
   * Run Game in Tab: starts the game in an editor tab, or docks the one that runs. An open tab is brought
   * forward where it is. beside: a new tab goes next to the active editor, not over it. Resolves once the
   * tab is open, not once the game is on it, which takes a minute or more; rejects when it cannot open.
   */
  open(options?: { beside?: boolean }): Promise<void>;
}

interface Session {
  panel: vscode.WebviewPanel;
  dock?: GameDock;
  ended: boolean;
  /** The game has closed, or could not be docked: the next run starts again in a fresh tab. */
  done: boolean;
  /** This window's hold on the game: one window's tab has it at a time. */
  claim?: GameTabClaim;
  /** The game is let go and the claim given up. */
  left?: Promise<void>;
}

let session: Session | undefined;
/** The tabs before this one, until their game is let go: one that does not answer is waited for, up to 5 minutes. */
let leaving: Promise<void> = Promise.resolve();

/** Lets a tab's game go, then gives the claim up. */
function leave(mine: Session): Promise<void> {
  if (!mine.left) {
    const left = (mine.left = (mine.dock?.stop() ?? Promise.resolve()).then(() => mine.claim?.release()));
    leaving = leaving.then(() => left);
  }
  return mine.left;
}

/**
 * Before REDbridge's files are replaced: the tab's own REDbridge holds them too, and so does one that still lets a
 * closed tab's game go. An open tab docks the game again after. slow: it takes more than a second, since the game
 * does not answer. Over after about a minute in any case.
 */
export async function pauseGameTab(slow?: () => void): Promise<void> {
  const timers: NodeJS.Timeout[] = [];
  const after = (ms: number) => new Promise<void>((r) => timers.push(setTimeout(r, ms)));
  if (slow) void after(1000).then(slow);
  await Promise.all([session?.dock?.pause(), Promise.race([leaving, after(PauseSeconds * 1000)])]);
  timers.forEach(clearTimeout);
}

/** The claim of an ended window that was dealt with: tried once, whatever comes of it. */
let triedLeft = "";

/** VS Code ended while the game did not answer, which left its window cut: lets it go whole once it answers. */
function letGoLeft(deps: GameViewDeps): void {
  const left = leftGame();
  if (!left || left.id === triedLeft) return;
  // As a tab does it: another window must not dock the game meanwhile, and a tab here waits.
  const claim = claimTab(() => undefined);
  if (!claim) return;
  triedLeft = left.id;
  claim.silent(left.game);
  const done = (async () => {
    if (!(await gamePids()).includes(left.game)) return;
    deps.log.appendLine("Game in tab: VS Code ended while the game did not answer. Letting its window go.");
    await GameDock.letGoLeft(left.game, { bridge: tabBridge(deps), codePid: process.ppid, releaseKey: releaseKeyOf(), gamePids, updating: deps.updating, silent: claim.silent, log: (line) => deps.log.appendLine(`Game in tab: ${line}`) });
  })()
    .catch((e: Error) => deps.log.appendLine(`Game in tab: ${e.message}`))
    .then(() => claim.release());
  leaving = leaving.then(() => done);
}

const releaseKeyOf = () => vscode.workspace.getConfiguration("redcode").get<string>("gameView.releaseKey", "").trim() || "ctrl+alt+backspace";

const tabBridge = (deps: GameViewDeps) => (): BridgeClient => {
  const b = deps.bridge();
  if (!b) throw new Error("REDbridge was not found. Run REDcode: Install REDbridge.");
  return b;
};

function gameRunning(): Promise<boolean> {
  return new Promise((resolve) => {
    execFile("tasklist", ["/FI", `IMAGENAME eq ${GameExe}`, "/NH", "/FO", "CSV"], { windowsHide: true }, (err, stdout) => {
      resolve(!err && stdout.toLowerCase().includes(GameExe.toLowerCase()));
    });
  });
}

/** Puts the player's window mode and resolution back once the game has ended; kept across restarts of VS Code. */
async function restoreWhenGameEnds(deps: GameViewDeps): Promise<void> {
  const restore = deps.context.globalState.get<DisplayRestore>(RestoreKey);
  if (!restore) {
    // A start by the MCP server's game_start keeps its own note of the player's values.
    if (!(await gameRunning())) {
      const back = finishRestore();
      if (back) deps.log.appendLine(`Game in tab: the game's settings are back to ${back.windowMode.value} ${back.resolution.value}`);
    }
    return;
  }
  // The game may write its settings when it ends, so wait for it.
  while (await gameRunning()) await new Promise((r) => setTimeout(r, 5000));
  if (!deps.context.globalState.get<DisplayRestore>(RestoreKey)) return;
  // The note of a start by game_start is used up too. This one's values go in last: they are the player's own whichever came first.
  finishRestore();
  if (restoreDisplay(restore)) {
    deps.log.appendLine(`Game in tab: the game's settings are back to ${restore.windowMode.value} ${restore.resolution.value}`);
    await deps.context.globalState.update(RestoreKey, undefined);
  } else {
    deps.log.appendLine(`Game in tab: could not put ${restore.windowMode.value} ${restore.resolution.value} back in ${restore.file}`);
  }
}

function page(title: string, releaseKey: string, nonce: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<title>${title}</title>
<style nonce="${nonce}">
  html, body { height: 100%; margin: 0; }
  body { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; background: #000; color: var(--vscode-descriptionForeground); font: var(--vscode-font-size) var(--vscode-font-family); user-select: none; }
  #bar { display: flex; gap: 12px; align-items: center; padding: 6px 10px; }
  /* One line always: its height is kept free of the game, and a change of it docks the game again. */
  #bar { max-width: 100%; box-sizing: border-box; white-space: nowrap; }
  #bar > * { flex: none; }
  /* The words after the key give way first: what the line says matters more. */
  #bar #back { flex: 0 1000 auto; min-width: 0; margin-left: -6px; overflow: hidden; text-overflow: ellipsis; }
  #bar #status { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--vscode-foreground); }
  button { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); border: 1px solid transparent; padding: 2px 9px; cursor: pointer; font: inherit; }
  select { background: var(--vscode-dropdown-background); color: var(--vscode-dropdown-foreground); border: 1px solid var(--vscode-dropdown-border, transparent); font: inherit; padding: 2px 4px; }
  select:disabled { opacity: 0.5; }
  kbd { border: 1px solid var(--vscode-widget-border, #555); border-radius: 3px; padding: 0 4px; }
</style>
${buttonInline(nonce)}
</head>
<body>
<div id="bar">
  <span id="status">Starting…</span>
  <select id="size" disabled title="The game's size. Needs REDnode running in the game."><option>Size</option></select>
  <button id="stop" title="Let the game go: it becomes an ordinary window again, at your own size">Undock</button>
  <kbd title="${releaseKey} returns to VS Code">${releaseKey}</kbd><span id="back">returns to VS Code</span>
</div>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const size = () => vscode.postMessage({ type: 'size', width: Math.round(innerWidth * devicePixelRatio), height: Math.round(innerHeight * devicePixelRatio), bar: Math.ceil(document.getElementById('bar').offsetHeight * devicePixelRatio) });
  addEventListener('resize', size); size();
  document.getElementById('stop').addEventListener('click', () => vscode.postMessage({ type: 'stop' }));
  const pick = document.getElementById('size');
  pick.addEventListener('change', () => vscode.postMessage({ type: 'resolution', value: pick.value }));
  addEventListener('message', (e) => {
    if (e.data.type === 'status') { const s = document.getElementById('status'); s.textContent = s.title = e.data.text; }
    if (e.data.type === 'sizes') {
      pick.replaceChildren(...e.data.list.map((s) => { const o = document.createElement('option'); o.value = s; o.textContent = s; return o; }));
      pick.value = e.data.current;
      pick.disabled = false;
      pick.title = "The game's size, changed in the running game through REDnode";
    }
  });
</script>
</body>
</html>`;
}

/** REDcode: Run Game in Tab. Done once the tab is open; the rest goes on by itself and says how it goes in the tab. */
function openTab(deps: GameViewDeps, beside = false): void {
  let column = beside ? vscode.ViewColumn.Beside : vscode.ViewColumn.Active;
  if (session && !session.ended) {
    // One whose game runs, or is still starting, is only brought forward.
    if (!session.done) {
      session.panel.reveal();
      return;
    }
    column = session.panel.viewColumn ?? column;
    session.panel.dispose();
  }
  if (process.platform !== "win32") throw new Error("Run Game in Tab needs Windows.");
  const gamePath = deps.gameFolder();
  if (!deps.ready()) throw new Error('Run Game in Tab needs REDbridge, which is not running. Run "REDcode: Restart REDbridge".');
  const releaseKey = releaseKeyOf();
  // REDbridge finds this tab from outside by the page's title, so each one is its own.
  const title = `Cyberpunk 2077 ${crypto.randomBytes(3).toString("hex")}`;
  const panel = vscode.window.createWebviewPanel("redcode.gameView", "Cyberpunk 2077", column, { enableScripts: true, retainContextWhenHidden: true });
  const mine: Session = { panel, ended: false, done: false };
  session = mine;
  runTab(deps, mine, { gamePath, releaseKey, title }).catch((e: Error) => {
    mine.done = true;
    void leave(mine);
    deps.log.appendLine(`Game in tab: ${e.stack ?? e.message}`);
    void panel.webview.postMessage({ type: "status", text: e.message });
  });
}

async function runTab(deps: GameViewDeps, mine: Session, o: { gamePath: string; releaseKey: string; title: string }): Promise<void> {
  const { panel } = mine;
  const { gamePath, releaseKey, title } = o;
  const config = vscode.workspace.getConfiguration("redcode");
  let line = "";
  const status = (text: string) => {
    line = text;
    deps.log.appendLine(`Game in tab: ${text}`);
    void panel.webview.postMessage({ type: "status", text });
  };
  // The tab's size in real pixels picks the game's size; the page posts it as soon as it runs.
  // The status line at the tab's bottom is kept free of the game, so its height comes off.
  let tab: { width: number; height: number } | undefined;
  let bar = 0;
  let refit: NodeJS.Timeout | undefined;
  let sized: () => void = () => {};
  const firstSize = new Promise<void>((r) => (sized = r));
  let resize: (resolution: string) => void = () => {};
  let refitted: () => void = () => {};
  panel.webview.onDidReceiveMessage((m: { type: string; width?: number; height?: number; bar?: number; value?: string }) => {
    if (m.type === "resolution" && m.value) return resize(m.value);
    if (m.type === "size" && m.width && m.height) {
      bar = m.bar ?? 0;
      tab = { width: m.width, height: Math.max(1, m.height - bar) };
      sized();
      clearTimeout(refit);
      refit = setTimeout(() => {
        refitted();
        void mine.dock?.refit();
      }, 500);
    } else if (m.type === "stop") panel.dispose();
  });
  panel.onDidChangeViewState(() => mine.dock?.setVisible(panel.visible));
  /** A game that runs on gets the player's own mode and size back now, through REDnode when it answers. */
  const sizeBack = async (): Promise<void> => {
    await new Promise((r) => setTimeout(r, 1000));
    const back = deps.context.globalState.get<DisplayRestore>(RestoreKey);
    if (!back || !(await gameRunning())) return;
    // A new tab has it, here or in another window: the player's size would not fit there. That tab's close gives it back.
    if ((session && !session.ended) || tabTaken()) return;
    const got = await requestDisplay({ windowMode: back.windowMode.value, resolution: back.resolution.value });
    if (got) deps.log.appendLine(`Game in tab: the running game is back to ${got.windowMode} ${got.resolution}`);
  };
  panel.onDidDispose(() => {
    mine.ended = true;
    clearTimeout(refit);
    void leave(mine)
      .then(sizeBack)
      .catch((e: Error) => deps.log.appendLine(`Game in tab: could not put the running game's size back: ${e.message}`));
    if (session === mine) session = undefined;
    void restoreWhenGameEnds(deps);
  });
  const nonce = crypto.randomBytes(16).toString("base64");
  panel.webview.html = page(title, releaseKey, nonce);
  await Promise.race([firstSize, new Promise((r) => setTimeout(r, 2000))]);
  if (mine.ended) return;

  // An earlier tab's game first, when it is still being let go.
  const slow = setTimeout(() => !mine.ended && status("The game is not answering. This goes on when it does."), 1000);
  await leaving;
  clearTimeout(slow);
  if (mine.ended) return;
  // Before anything is started or sized: one window has the game at a time.
  mine.claim = claimTab(() => {
    mine.done = true;
    if (!mine.ended) status(Elsewhere);
    void leave(mine);
    void restoreWhenGameEnds(deps);
  });
  if (!mine.claim) {
    mine.done = true;
    return status(Elsewhere);
  }

  // The game: start it windowed at a size that fits, or take it as it runs.
  const wasRunning = await gameRunning();
  if (mine.ended || mine.done) return;
  /** When this tab started the game; 0 for one that already ran. */
  let startedAt = 0;
  if (wasRunning) {
    status("The game is already running: docking it…");
  } else {
    let redmod = config.get<boolean>("pack.redmod", false);
    if (redmod) {
      const answer = await askRedmod(gamePath, () => status("REDmod's files are older than the game. Answer REDcode's question to go on."));
      if (mine.ended || mine.done) return;
      if (answer === "cancel") {
        mine.done = true;
        void leave(mine);
        status("Not started: REDmod's files are older than the game.");
        return;
      }
      redmod = answer === "with";
    }
    const resolution = pickResolution(tab, config.get<string>("gameView.resolution", "auto"));
    const pending = deps.context.globalState.get<DisplayRestore>(RestoreKey);
    const restore = setWindowed(resolution);
    if (restore) {
      // An earlier run's values are the player's own: keep those. So are the ones game_start kept.
      if (!pending) await deps.context.globalState.update(RestoreKey, keptRestore() ?? restore);
      status(`Starting the game windowed at ${resolution}…`);
    } else {
      status("The game's settings file was not found or has another shape: starting the game as it is…");
    }
    const target = launchTarget(gamePath, "exe", redmod);
    if (target.kind !== "exe" || !fs.existsSync(target.exe)) {
      mine.done = true;
      void leave(mine);
      status(`The game's exe was not found under ${gamePath}.`);
      return;
    }
    deps.log.appendLine(`Game in tab: ${target.exe} ${target.args.join(" ")}`);
    startedAt = Date.now();
    const child = spawn(target.exe, target.args, { cwd: path.dirname(target.exe), detached: true, stdio: "ignore", env: gameEnv() });
    child.on("error", (e) => status(`Could not start the game: ${e.message}`));
    child.unref();
  }

  // The running game's size, through the redcode package in REDnode: the list for the selector, a
  // fitting size for a game docked as it ran, and the selector's changes.
  let first: LiveDisplay | undefined;
  let sizes: LiveDisplay | undefined;
  const showSizes = (d: LiveDisplay) => {
    first ??= d;
    sizes = d;
    void panel.webview.postMessage({ type: "sizes", list: d.resolutions, current: d.resolution });
  };
  /** The player's own values, for when the tab closes or the game ends. */
  const keepOwn = async (was: LiveDisplay): Promise<void> => {
    if (deps.context.globalState.get<DisplayRestore>(RestoreKey)) return;
    // After game_start the live values are its own, and the player's are in its note.
    const own = keptRestore() ?? {
      file: userSettingsFile(),
      windowMode: { value: was.windowMode, index: was.windowModes.indexOf(was.windowMode) },
      resolution: { value: was.resolution, index: was.resolutions.indexOf(was.resolution) },
    };
    await deps.context.globalState.update(RestoreKey, own satisfies DisplayRestore);
  };
  const fitting = (d: LiveDisplay): string | undefined =>
    d.windowMode !== WindowModes[0] || !fitsTab(d.resolution, tab) ? pickResolution(tab, config.get<string>("gameView.resolution", "auto"), d.resolutions) : undefined;
  const setSize = async (resolution: string, was?: LiveDisplay): Promise<void> => {
    try {
      if (was) await keepOwn(was);
      status(`Changing the game to ${resolution}…`);
      let got: LiveDisplay | undefined;
      let why = "The game was not let go for it, so it keeps its size.";
      const change = async () => {
        why = "REDnode did not answer: the game keeps its size.";
        got = await requestDisplay({ windowMode: WindowModes[0], resolution }, 15000).catch((e: Error) => void (why = e.message));
        const [width, height] = (got?.resolution ?? "").split("x").map(Number);
        return width && height ? { width, height } : undefined;
      };
      await (mine.dock ? mine.dock.resize(change) : change());
      if (mine.ended || mine.done) return;
      if (got) return showSizes(got);
      status(why);
      // The list shows the size it has, not the one that did not come.
      if (sizes) showSizes(sizes);
    } catch (e) {
      if (!mine.done) status((e as Error).message);
    }
  };
  // The size the game had first is the player's own, also when it fitted the tab as it was.
  let sizing: Promise<void> = Promise.resolve();
  let docked: { width: number; height: number; cut: boolean } | undefined;
  resize = (resolution) => {
    // One after the other: each lets the game go and docks it again.
    sizing = sizing.then(() => {
      if (mine.ended || mine.done) return;
      // The size it has: no change would come, and the docking would wait for one.
      if (sizes && docked && sizes.windowMode === WindowModes[0] && sizes.resolution === resolution && `${docked.width}x${docked.height}` === resolution) return showSizes(sizes);
      return setSize(resolution, first);
    });
  };
  let cutLine: string | undefined;
  /** What the line says of a docked game that is not played: that a part of it is cut, or nothing special. */
  const cutNow = () => {
    // What to do comes first: in a narrow tab, where this is said, the line is cut at its end.
    cutLine = docked?.cut ? `${sizes ? "Pick a smaller size: the game" : "A part of the game shows: it"} is ${docked.width}x${docked.height}, bigger than this tab.` : undefined;
    return cutLine ?? Idle;
  };
  refitted = () => {
    if (!docked || !tab) return;
    // The page's size is rounded: a pixel more or less is no cut.
    docked.cut = docked.width > tab.width + 1 || docked.height > tab.height + 1;
    const idle = line === Idle || line === cutLine;
    const now = cutNow();
    if (idle && line !== now) status(now);
  };
  let asked = false;
  const askDisplay = async (): Promise<void> => {
    if (asked) return;
    asked = true;
    // REDnode starts with the game and the package a little after: ask for two minutes.
    for (let i = 0; i < 24; i++) {
      const got = await requestDisplay({}, 5000).catch(() => undefined);
      if (mine.ended || mine.done) return;
      if (!got) continue;
      showSizes(got);
      const size = wasRunning ? fitting(got) : undefined;
      if (size) await setSize(size, got);
      return;
    }
    // Only where the tab says nothing better, such as that the game does not answer.
    if (wasRunning && (line === Idle || line === cutLine)) status("REDnode did not answer, so the game keeps its size. For a right fit, set Windowed and a size that fits the tab in its Video settings.");
  };

  // A running game gets its window mode and size before it is docked, while nothing else touches its window.
  const sizeFirst = async (): Promise<{ width: number; height: number } | undefined> => {
    const was = await requestDisplay({}, 5000).catch(() => undefined);
    if (!was || mine.ended) return undefined;
    const size = fitting(was);
    let now = was;
    if (size) {
      await keepOwn(was);
      status(`Changing the game to ${size}…`);
      const got = await requestDisplay({ windowMode: WindowModes[0], resolution: size }, 15000).catch((e: Error) => void deps.log.appendLine(`Game in tab: ${e.message}`));
      if (!got) return undefined;
      now = got;
    }
    asked = true;
    showSizes(now);
    const [width, height] = now.resolution.split("x").map(Number);
    return size && width && height ? { width, height } : undefined;
  };

  // While there is no window: the logs say why, and the process says whether the game is still there at all.
  let stopped = "";
  let missing = 0;
  const waiting = async (seconds: number): Promise<void> => {
    const runs = await gameRunning();
    if (mine.ended || mine.done || !looking) return;
    const start = readStart(gamePath, startedAt);
    if (start.scriptError) stopped = `The game stopped on a script error: ${start.scriptError}.`;
    // Missing twice, five seconds apart: a start may hand over to another process.
    missing = runs ? 0 : missing + 1;
    if (missing >= 2) {
      mine.done = true;
      void leave(mine);
      status(stopped || (start.closing || !startedAt ? "The game has closed. Run Game in Tab again to start it." : "The game closed before its window appeared."));
      void restoreWhenGameEnds(deps);
      return;
    }
    if (stopped) return status(`${stopped} Close the game, then check your script mods and REDmod's files.`);
    status(start.closing ? `The game is still closing… ${seconds} s` : `Waiting for the game's window… ${seconds} s`);
  };
  /** Until the game is on the tab, or docking is over: a late answer of waiting() says nothing. */
  let looking = true;

  const dock = new GameDock({
    bridge: tabBridge(deps),
    title,
    codePid: process.ppid,
    releaseKey,
    bottom: () => bar,
    gamePids,
    updating: deps.updating,
    silent: (pid) => mine.claim?.silent(pid),
    log: (line) => deps.log.appendLine(`Game in tab: ${line}`),
    on: (e) => {
      if (mine.ended) return;
      switch (e.event) {
        case "waiting":
          return void waiting(e.seconds);
        case "docked":
          looking = false;
          docked = { width: e.width, height: e.height, cut: e.cut };
          cutNow();
          if (e.hung) status(NotAnswering);
          else if (!e.releaseKey) status(`Another program holds ${releaseKey}. Alt+Tab leaves the game.`);
          else status(cutLine ?? Idle);
          void askDisplay();
          return;
        case "focus":
          return status(e.game ? "Playing." : cutNow());
        case "released":
          return deps.log.appendLine("Game in tab: released");
        case "hung":
          return status(NotAnswering);
        case "answering":
          return status(cutNow());
        case "updating":
          return status("REDbridge is being updated. The game is let go until that is done.");
        case "lost":
          mine.done = true;
          void leave(mine);
          status("The game has closed.");
          void restoreWhenGameEnds(deps);
          return;
        case "failed":
          mine.done = true;
          void leave(mine);
          status(stopped || e.why);
          void restoreWhenGameEnds(deps);
      }
    },
  });
  mine.dock = dock;
  const size = wasRunning ? await sizeFirst() : undefined;
  if (mine.ended || mine.done) return;
  if (!panel.visible) dock.setVisible(false);
  await dock.start(size);
}

/** Registers Run Game in Tab, and finishes a restore an earlier session left. */
export function registerGameView(deps: GameViewDeps, run: (work: () => Promise<void>) => Promise<void>): GameTabApi {
  const windows = process.platform === "win32";
  void vscode.commands.executeCommand("setContext", "redcode.gameViewAvailable", windows);
  deps.context.subscriptions.push(
    vscode.commands.registerCommand("redcode.runInTab", () => run(async () => openTab(deps))),
    { dispose: () => session?.panel.dispose() },
  );
  // An assistant's game_start (the MCP server) asks for the tab through a file; the window in front takes it.
  if (windows) deps.context.subscriptions.push(watchTabRequests(() => void vscode.commands.executeCommand("redcode.runInTab"), () => vscode.window.state.focused));
  if (windows) {
    // Again and again: on Reload Window the one before may still be ending, and of several windows one that stays open does it.
    const timer = setInterval(() => letGoLeft(deps), 5000);
    deps.context.subscriptions.push({ dispose: () => clearInterval(timer) });
    letGoLeft(deps);
  }
  void restoreWhenGameEnds(deps);
  return {
    get available() {
      return windows && deps.ready();
    },
    open: async (options) => openTab(deps, options?.beside === true),
  };
}
