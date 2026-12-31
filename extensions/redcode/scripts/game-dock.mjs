// Run Game in Tab's docking (src/gameDock.ts) over a REDbridge that is faked whole, with its windows: what it does to the
// game's window is kept as plain values. Opens no window and starts no process. Over a real REDbridge, on stand-in
// windows: tools/probes/game-view/dock-check.mjs.
import { EventEmitter } from "node:events";
import { createRequire } from "node:module";

const { GameDock, GameWindowClass } = createRequire(import.meta.url)("../dist/gameDock.js");
let failed = 0;
const ok = (what, pass, extra = "") => {
  if (!pass) failed++;
  console.log(`${pass ? "ok  " : "FAIL"} ${what}${!pass && extra ? `: ${extra}` : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (test, ms = 8000) => {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(20)) if (test()) return true;
  return false;
};

/** A window as Windows has it. hung: it does not answer, and Windows knows. stuck: it does not answer, and Windows does not say so yet. */
const gameWindow = (hwnd, pid) => ({ hwnd, pid, framed: true, cut: false, owner: 0, hung: false, stuck: false, x: 0, y: 0, width: 1280, height: 720 });
/**
 * The game changes its size as it does: its frame on first, then the size. Docked, REDbridge takes that frame off in
 * between, and the window ends at its old size less the frame.
 */
const toSize = async (g, width, height) => {
  g.framed = true;
  await sleep(40);
  if (g.framed) [g.width, g.height] = [width, height];
  else [g.width, g.height] = [g.width - 26, g.height - 71];
};
const world = () => ({ games: [gameWindow(100, 7)], front: 1, tab: 1, bridges: [], updating: false });

/** REDbridge 0.24.0's window.*, as far as the docking goes by it. Ended, it leaves the window as it is. */
class FakeBridge extends EventEmitter {
  constructor(w) {
    super();
    this.w = w;
    this.on_ = {};
    this.running = false;
  }
  start() {
    this.running = true;
  }
  stop() {
    this.running = false;
    clearInterval(this.timer);
  }
  async stopAndWait() {
    this.stop();
  }
  die() {
    this.stop();
    this.emit("exit", 1, null);
  }
  onNotification(method, f) {
    this.on_[method] = f;
  }
  say(method, p = {}) {
    this.on_[method]?.(p);
  }
  async request(method, p = {}) {
    await sleep(2);
    if (!this.running) throw new Error("connection got disposed");
    this.calls = [...(this.calls ?? []), method];
    if (method === "window.find") {
      if (p.class !== GameWindowClass) return { hwnd: this.w.front, visible: true, title: "Visual Studio Code" };
      const g = this.w.games.find((x) => p.pid === undefined || x.pid === p.pid);
      return g ? { hwnd: g.hwnd, pid: g.pid, clientWidth: g.width, clientHeight: g.height } : null;
    }
    if (method === "window.dock") {
      const game = this.w.games.find((x) => p.pid === undefined || x.pid === p.pid);
      if (!game) throw new Error("No top-level window");
      if (this.d) this.end();
      this.d = { game, owner: p.owner.hwnd, hung: false, shown: true, rect: null, ended: null };
      game.owner = p.owner.hwnd;
      this.tick();
      this.timer = setInterval(() => this.tick(), 10);
      return this.state();
    }
    if (method === "window.undock") {
      const d = this.d;
      if (!d) return this.state();
      this.end();
      const s = { ...this.state(d), docked: d.game.stuck };
      this.d = undefined;
      return s;
    }
    return this.state();
  }
  state(d = this.d) {
    return { docked: !!d && !d.ended, hwnd: d?.game.hwnd ?? 0, owner: d?.owner ?? 0, webviewRect: d?.rect ?? null, windowRect: d ? { x: d.game.x, y: d.game.y, width: d.game.width, height: d.game.height } : null, shown: !!d?.shown, focused: false, hung: !!d?.hung, releaseKey: "", releaseKeyRegistered: true, ended: d?.ended ?? null };
  }
  tick() {
    const d = this.d;
    const g = d.game;
    if (!this.w.games.includes(g)) {
      d.ended = "window";
      clearInterval(this.timer);
      return this.say("window.lost", { reason: "window" });
    }
    if (g.hung !== d.hung) {
      d.hung = g.hung;
      g.owner = g.hung ? 0 : d.owner;
      this.say(g.hung ? "window.hung" : "window.answering");
    }
    if (g.hung || g.stuck) return;
    if (g.framed) {
      g.framed = false;
      d.frame = true;
    }
    g.owner = d.owner;
    g.cut = true;
    [g.x, g.y] = [2268, 316]; // On the tab, and left there when it is let go.
    d.rect = this.w.tab === d.owner ? { x: 0, y: 0, width: 1600, height: 900 } : null;
    if (d.shown !== !!d.rect) {
      d.shown = !!d.rect;
      this.say("window.shown", { shown: d.shown, why: d.shown ? null : "webview not shown" });
    }
  }
  end() {
    const { game: g, frame } = this.d;
    clearInterval(this.timer);
    g.owner = 0;
    if (g.hung || g.stuck) return;
    g.cut = false;
    if (frame) g.framed = true;
  }
}

const open = (w, more = {}) => {
  const t = { w, events: [], log: [], raised: [] };
  t.dock = new GameDock({
    bridge: () => (w.bridges.push(new FakeBridge(w)), w.bridges.at(-1)),
    title: "tab",
    codePid: 1,
    releaseKey: "pause",
    bottom: () => 40,
    on: (e) => t.events.push(e),
    log: (l) => t.log.push(l),
    gamePids: async () => [7],
    updating: () => w.updating,
    windows: {
      raise: async (hwnd) => void t.raised.push(hwnd),
      place: async (hwnd) => {
        const g = w.games.find((x) => x.hwnd === hwnd);
        return g && { x: g.x, y: g.y };
      },
      putBack: async (hwnd, from, to) => {
        const g = w.games.find((x) => x.hwnd === hwnd);
        if (g && g.x === from.x && g.y === from.y) [g.x, g.y] = [to.x, to.y];
        return undefined;
      },
    },
    ...more,
  });
  t.said = (event) => t.events.filter((e) => e.event === event);
  return t;
};
const free = (g) => !g.cut && g.owner === 0;
const show = (t) => JSON.stringify({ games: t.w.games, events: t.events, log: t.log });

await Promise.all([
  (async () => {
    const t = open(world());
    const g = t.w.games[0];
    await t.dock.start();
    ok("docked on the tab, in front, its frame off", t.said("docked").length === 1 && !t.said("docked")[0].hung && g.owner === 1 && g.cut && !g.framed && t.raised.join() === "100", show(t));
    await t.dock.stop();
    ok("let go: whole, with its frame, and REDbridge ended", free(g) && g.framed && t.w.bridges.length === 1 && !t.w.bridges[0].running, show(t));
    await t.dock.start();
    ok("and back where it was before the tab took it", g.x === 0 && g.y === 0, show(t));
    ok("a docking that was stopped does not start", t.w.bridges.length === 1);
  })(),
  (async () => {
    const t = open(world());
    const g = t.w.games[0];
    await t.dock.start();
    let during;
    await t.dock.resize(async () => {
      during = { ...g };
      await toSize(g, 1920, 1080);
      return { width: 1920, height: 1080 };
    });
    ok("a new size: let go for it, then docked again at exactly that", free(during) && during.framed && g.width === 1920 && g.height === 1080 && g.owner === 1 && g.cut && !g.framed && t.said("docked").at(-1).width === 1920 && t.said("docked").length === 2, show(t));
    await t.dock.resize(async () => undefined);
    ok("no new size: docked again as it was", g.owner === 1 && g.width === 1920 && t.said("docked").length === 3, show(t));
    await t.dock.stop();
    ok("and still let go where it was before the tab", free(g) && g.framed && g.x === 0 && g.y === 0, show(t));
  })(),
  (async () => {
    const t = open(world());
    const g = t.w.games[0];
    await t.dock.start();
    let end;
    await t.dock.resize(async () => void (end = t.dock.stop()));
    await end;
    ok("Undock in the middle of a new size: not docked again, back where it was", free(g) && g.x === 0 && t.said("docked").length === 1 && t.w.bridges.every((b) => !b.running), show(t));
  })(),
  (async () => {
    const t = open(world());
    await t.dock.start();
    await t.dock.resize(async () => void (t.w.games.length = 0));
    ok("the game closed in the middle of a new size: said as ever", t.said("lost").length === 1 && !t.said("failed").length, show(t));
  })(),
  (async () => {
    const t = open(world());
    const g = t.w.games[0];
    await t.dock.start();
    await t.dock.resize(async () => void t.w.bridges[0].die());
    ok("REDbridge stopped in the middle of a new size: the next one docks the game", await until(() => t.said("docked").length === 2 && g.owner === 1 && !t.said("failed").length, 5000), show(t));
    await t.dock.stop();
  })(),
  (async () => {
    const t = open(world());
    const g = t.w.games[0];
    await t.dock.start();
    g.hung = true;
    await until(() => t.said("hung").length);
    let done = false;
    void t.dock.stop().then(() => (done = true));
    t.w.tab = 0; // The tab's page is gone.
    await sleep(700);
    ok("closed while the game does not answer: it is waited for", !done && t.w.bridges[0].running);
    g.hung = false;
    await t.dock.stop();
    ok("and let go whole once it does, with its frame", done && free(g) && g.framed && !t.w.bridges[0].running, show(t));
  })(),
  (async () => {
    const t = open(world());
    const g = t.w.games[0];
    await t.dock.start();
    g.stuck = true;
    const end = t.dock.stop();
    await sleep(700);
    g.stuck = false;
    await end;
    ok("a game that stops answering as it is let go is docked once more for it", free(g) && t.w.bridges[0].calls.filter((c) => c === "window.dock").length >= 2, show(t));
  })(),
  (async () => {
    const t = open(world(), { answerSeconds: 1 });
    await t.dock.start();
    t.w.games[0].hung = true;
    await until(() => t.said("hung").length);
    const t0 = Date.now();
    await t.dock.stop();
    ok("it is not waited for without end", Date.now() - t0 < 4000 && !t.w.bridges[0].running);
  })(),
  (async () => {
    const t = open(world());
    const g = t.w.games[0];
    await t.dock.start();
    for (let i = 0; i < 4; i++) {
      await until(() => t.said("docked").length === i + 1);
      await sleep(20);
      t.w.bridges.at(-1).die();
    }
    ok("a REDbridge that keeps stopping ends the docking", t.said("docked").length === 4 && t.said("failed").length === 1, show(t));
    await t.dock.stop();
    ok("and one more lets the game go, back where it was", free(g) && g.x === 0 && g.y === 0 && t.w.bridges.length === 5 && t.w.bridges.every((b) => !b.running), show(t));
  })(),
  (async () => {
    const t = open(world());
    await t.dock.start();
    t.w.bridges[0].die();
    await t.dock.stop();
    ok("closed just after REDbridge stopped: the game is let go", free(t.w.games[0]) && t.w.bridges.length === 2 && !t.w.bridges[1].running, show(t));
  })(),
  (async () => {
    const w = world();
    const [g] = w.games;
    w.games = [gameWindow(200, 8)];
    const t = open(w);
    const started = t.dock.start();
    await sleep(700);
    ok("another game's window of the same class is not taken", !t.said("docked").length && w.games[0].owner === 0);
    w.games.push(g);
    await started;
    ok("the game's own is, behind it or not", g.owner === 1 && w.games[0].owner === 0 && w.games[0].framed, show(t));
    await t.dock.stop();
  })(),
  (async () => {
    const w = world();
    const g = w.games[0];
    g.hung = true;
    const t = open(w);
    await t.dock.start();
    ok("docked while it does not answer: said so", t.said("docked")[0]?.hung === true);
    g.hung = false;
    await until(() => t.said("answering").length);
    w.front = 2; // Another VS Code window is clicked; the tab stays in the first.
    await sleep(2300);
    ok("once it answers it stays on its tab", g.owner === 1 && t.said("docked").length === 1, show(t));
    w.tab = 2;
    ok("a tab dragged to another window is still followed", await until(() => g.owner === 2 && t.said("docked").length === 2, 4000), show(t));
    await t.dock.stop();
  })(),
  (async () => {
    const t = open(world());
    const g = t.w.games[0];
    await t.dock.start();
    t.w.updating = true;
    await t.dock.pause();
    ok("REDbridge's files replaced: the game let go whole, REDbridge ended first", free(g) && g.framed && !t.w.bridges[0].running && t.said("updating").length === 1, show(t));
    await sleep(4500);
    ok("none is started meanwhile", t.w.bridges.length === 1);
    t.w.updating = false;
    ok("and then the game is docked again", await until(() => t.said("docked").length === 2 && g.owner === 1 && !t.said("failed").length, 5000), show(t));
    await t.dock.stop();
    ok("to be let go as ever", free(g) && g.framed);
  })(),
  (async () => {
    const t = open(world());
    const g = t.w.games[0];
    await t.dock.start();
    g.hung = true;
    await until(() => t.said("hung").length);
    t.w.updating = true;
    let paused = false;
    const pause = t.dock.pause().then(() => (paused = true));
    await sleep(700);
    ok("REDbridge's files to be replaced while the game does not answer: it is waited for", !paused && t.w.bridges[0].running);
    g.hung = false;
    await pause;
    ok("and let go whole first", free(g) && g.framed && !t.w.bridges[0].running, show(t));
    t.w.updating = false;
    await until(() => t.said("docked").length === 2, 5000);
    await t.dock.stop();
    ok("so that it has its frame in the end", t.said("docked").length === 2 && free(g) && g.framed && t.w.bridges.every((b) => !b.running), show(t));
  })(),
  (async () => {
    const t = open(world(), { answerSeconds: 1 });
    const g = t.w.games[0];
    await t.dock.start();
    g.hung = true;
    await until(() => t.said("hung").length);
    const t0 = Date.now();
    const pause = t.dock.pause();
    await sleep(100);
    const end = t.dock.stop();
    await sleep(300);
    ok("a tab closed meanwhile starts no second REDbridge beside the first", t.w.bridges.length === 1 && t.w.bridges[0].running);
    await pause;
    ok("an update is not held up without end", Date.now() - t0 < 4000 && !t.w.bridges[0].running);
    g.hung = false;
    await end;
    ok("and the game is let go after it", free(g) && t.w.bridges.length === 2 && !t.w.bridges[1].running, show(t));
  })(),
  (async () => {
    const notes = [];
    const t = open(world(), { silent: (pid) => notes.push(pid) });
    const g = t.w.games[0];
    await t.dock.start();
    ok("a game that answers is noted nowhere", notes.length === 0);
    g.hung = true;
    await until(() => t.said("hung").length);
    void t.dock.stop();
    await sleep(100);
    ok("one that does not is noted, also while it is let go", notes.join() === "7", notes.join());
    // VS Code ends: its REDbridge undocks as it ends, which changes nothing on a window that does not answer.
    t.w.updating = true; // Nothing more comes from this window: it would start another REDbridge now.
    t.w.bridges[0].end();
    t.w.bridges[0].stop();
    ok("VS Code ending then leaves it cut", g.cut && !g.framed);
    const next = { bridges: [], log: [], notes: [] };
    let done = false;
    const left = GameDock.letGoLeft(7, {
      bridge: () => (next.bridges.push(new FakeBridge(t.w)), next.bridges.at(-1)),
      codePid: 1,
      releaseKey: "pause",
      gamePids: async () => [7],
      silent: (pid) => next.notes.push(pid),
      log: (l) => next.log.push(l),
    }).then(() => (done = true));
    await sleep(700);
    ok("the next window waits for it", !done && next.bridges.length === 1 && next.bridges[0].running);
    g.hung = false;
    await left;
    ok("and lets it go without its cut", free(g) && next.bridges.length === 1 && !next.bridges[0].running, JSON.stringify({ g, ...next.log }));
  })(),
  (async () => {
    const t = open(world());
    await t.dock.start();
    t.w.games.length = 0;
    ok("the game closing ends it", (await until(() => t.said("lost").length)) && t.dock.ended);
    await t.dock.stop();
    ok("with no other REDbridge started", t.w.bridges.length === 1 && !t.w.bridges[0].running && !t.said("failed").length, show(t));
  })(),
]);

console.log(failed ? `${failed} failed` : "game dock: all passed");
process.exit(failed ? 1 : 0);
