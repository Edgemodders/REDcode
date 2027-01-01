// Run Game in Tab's tab (src/gameView.ts) and REDcodeApi.gameTab, with VS Code, the game, its settings file, REDnode and
// the docking faked: nothing here starts, docks or reads the game. The docking has its own check (scripts/game-dock.mjs).
import { createRequire } from "node:module";
import * as path from "node:path";
import * as fs from "node:fs";
import * as os from "node:os";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

if (process.platform !== "win32") {
  console.log("game tab: Windows only, skipped");
  process.exit(0);
}
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "game-tab-"));
let failed = 0;
const ok = (what, pass, extra = "") => {
  if (!pass) failed++;
  console.log(`${pass ? "ok  " : "FAIL"} ${what}${!pass && extra ? `: ${extra}` : ""}`);
};
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

const fakes = {
  vscode: `module.exports = globalThis.fake.vscode;`,
  "node:child_process": `module.exports = { execFile: (c, a, o, done) => done(null, globalThis.fake.running ? "Cyberpunk2077.exe" : ""), spawn: (...a) => { globalThis.fake.spawned.push(a); return { on() {}, unref() {} }; } };`,
  "./gameDock": `module.exports = { GameDock: class { constructor(o) { this.o = o; this.calls = []; globalThis.fake.docks.push(this); } start(size) { this.size = size; this.calls.push("start"); return Promise.resolve(); } stop() { this.calls.push("stop"); return globalThis.fake.stopping ?? Promise.resolve(); } pause() { this.calls.push("pause"); return Promise.resolve(); } setVisible(v) { this.calls.push("visible " + v); } async resize(change) { this.calls.push("resize"); this.to = await change(); if (this.to) this.o.on({ event: "docked", ...this.to, cut: this.to.width > 1600, releaseKey: true }); } refit() { this.calls.push("refit"); return Promise.resolve(); } static letGoLeft(pid) { globalThis.fake.letGo.push(pid); return globalThis.fake.stopping ?? Promise.resolve(); } }, PauseSeconds: 0.3 };`,
  "./gameDisplay": `module.exports = { WindowModes: ["Windowed"], userSettingsFile: () => "settings", fitsTab: (r) => r !== "3840x2160", pickResolution: () => "1280x720", setWindowed: (r) => { globalThis.fake.windowed.push(r); return { file: "settings", windowMode: { value: "BorderlessWindowed", index: 1 }, resolution: { value: "3840x2160", index: 9 } }; }, restoreDisplay: () => { globalThis.fake.restored++; return true; } };`,
  "./gameRun": `module.exports = { finishRestore: () => { globalThis.fake.kept = undefined; }, keptRestore: () => globalThis.fake.kept, gamePids: async () => [7], tabTaken: () => globalThis.fake.taken || globalThis.fake.claims > 0, claimTab: (lost) => { const f = globalThis.fake; if (f.taken) return undefined; f.claims++; f.lost = lost; f.left = undefined; return { release: () => f.claims--, silent: (pid) => (f.noted = pid) }; }, leftGame: () => globalThis.fake.left, watchTabRequests: () => ({ dispose() {} }) };`,
  "./gameStart": `module.exports = { readStart: (g, since) => { globalThis.fake.since = since; return globalThis.fake.start; } };`,
  "./redmodAsk": `module.exports = { askRedmod: async (g, asking) => { asking?.(); return globalThis.fake.redmod; } };`,
  "./install": `module.exports = { gameEnv: () => ({}), launchTarget: (g, how, modded) => ({ kind: "exe", exe: ${JSON.stringify(process.execPath)}, args: modded ? ["-modded"] : [] }) };`,
  "./rednodeService": `module.exports = { requestDisplay: async (a) => { const f = globalThis.fake; f.asked.push(a); if (f.silent) return undefined; if (a.windowMode) f.display = [a.windowMode, a.resolution]; return { windowMode: f.display[0], windowModes: ["Windowed", "BorderlessWindowed"], resolution: f.display[1], resolutions: ["1280x720", "1920x1080"] }; } };`,
};
// The page reads the shared button style from media, beside dist.
for (const f of ["buttons.css", "buttons.js", "typing.js"]) fs.cpSync(path.join(root, "media", f), path.join(dir, "media", f));
await build({
  entryPoints: [path.join(root, "src/gameView.ts")],
  outfile: path.join(dir, "dist", "gameView.cjs"),
  bundle: true,
  platform: "node",
  format: "cjs",
  logLevel: "error",
  plugins: [{ name: "fakes", setup: (b) => {
    b.onResolve({ filter: /.*/ }, (a) => (a.path in fakes ? { path: a.path, namespace: "fake" } : undefined));
    b.onLoad({ filter: /.*/, namespace: "fake" }, (a) => ({ contents: fakes[a.path] }));
  } }],
});

const panels = [];
const commands = {};
const state = new Map();
const fake = (globalThis.fake = {
  running: false, display: ["Windowed", "1280x720"], spawned: [], docks: [], windowed: [], restored: 0, asked: [], start: { closing: false }, redmod: "with", config: {}, claims: 0, taken: false, silent: false, letGo: [],
  vscode: {
    ViewColumn: { Active: -1, Beside: -2 },
    window: {
      state: { focused: true },
      createWebviewPanel: (type, title, column) => {
        const on = {};
        const p = { type, title, column, viewColumn: column === -2 ? 2 : 1, visible: true, posted: [], revealed: 0, disposed: false, on,
          webview: { html: "", postMessage: (m) => (p.posted.push(m), Promise.resolve(true)), onDidReceiveMessage: (f) => (on.message = f) },
          onDidChangeViewState: (f) => (on.state = f), onDidDispose: (f) => (on.dispose = f), reveal: () => p.revealed++,
          dispose: () => { if (!p.disposed) { p.disposed = true; on.dispose(); } } };
        panels.push(p);
        return p;
      },
    },
    workspace: { getConfiguration: () => ({ get: (k, d) => globalThis.fake.config[k] ?? d }) },
    commands: { registerCommand: (id, f) => ((commands[id] = f), { dispose() {} }), executeCommand: async () => undefined },
  },
});
const lines = [];
let ready = false;
const { registerGameView, pauseGameTab } = createRequire(import.meta.url)(path.join(dir, "dist", "gameView.cjs"));
const tab = registerGameView(
  {
    context: { subscriptions: [], globalState: { get: (k) => state.get(k), update: async (k, v) => void (v === undefined ? state.delete(k) : state.set(k, v)) } },
    log: { appendLine: (l) => lines.push(l) },
    gameFolder: () => "C:/game",
    ready: () => ready,
    bridge: () => undefined,
    updating: () => false,
  },
  async (work) => work(),
);
const said = (p) => p.posted.filter((m) => m.type === "status").at(-1)?.text;

ok("gameTab: not available before REDbridge runs", tab.available === false);
ok("open says why", /REDbridge/.test(await tab.open().then(() => "", (e) => e.message)) && panels.length === 0);
ready = true;
ok("available is read live", tab.available === true);

await tab.open({ beside: true });
const a = panels[0];
ok("beside opens next to the active editor, and open does not wait for the game", a?.column === -2 && fake.docks.length === 0);
ok("the page: no Play button, a title of its own, buttons of the house", !/id="play"/.test(a.webview.html) && /<title>Cyberpunk 2077 [0-9a-f]{6}<\/title>/.test(a.webview.html) && /id="stop"/.test(a.webview.html));
a.on.message({ type: "size", width: 1600, height: 940, bar: 40 });
await tick();
ok("the game is started windowed, the player's own values kept", fake.spawned.length === 1 && fake.windowed[0] === "1280x720" && state.size === 1);
const d = fake.docks[0];
ok("the docking knows the tab", d?.calls[0] === "start" && a.webview.html.includes(`<title>${d.o.title}</title>`) && d.o.bottom() === 40 && d.o.releaseKey === "ctrl+alt+backspace" && d.o.codePid === process.ppid);
await tab.open();
ok("an open tab is only brought forward", panels.length === 1 && a.revealed === 1);
ok("the window has the game for its tab", fake.claims === 1 && d.o.gamePids !== undefined);
await pauseGameTab();
ok("an update of REDbridge pauses the docking", d.calls.at(-1) === "pause");

fake.running = true;
d.o.on({ event: "waiting", seconds: 5 });
await tick();
ok("waiting", /5 s/.test(said(a)));
d.o.on({ event: "docked", width: 1280, height: 720, cut: false, releaseKey: true });
await tick();
ok("docked, with the sizes asked for", said(a) === "Click the game to play." && a.posted.some((m) => m.type === "sizes" && m.list.length === 2));
d.o.on({ event: "focus", game: true });
ok("playing", said(a) === "Playing.");
d.o.on({ event: "docked", width: 1920, height: 1080, cut: true, releaseKey: true });
ok("a game bigger than the tab says so", /bigger than this tab/.test(said(a)));
d.o.on({ event: "docked", width: 1280, height: 720, cut: false, releaseKey: false });
ok("a taken release key says so", /Another program holds/.test(said(a)));
a.visible = false;
a.on.state();
a.visible = true;
a.on.state();
ok("hidden and shown with the tab", d.calls.includes("visible false") && d.calls.at(-1) === "visible true");
a.on.message({ type: "resolution", value: "1920x1080" });
a.on.message({ type: "resolution", value: "1280x720" });
await tick();
ok("size picks go through the docking, one after the other", d.calls.slice(-2).join() === "resize,resize" && d.to.width === 1280 && fake.asked.slice(-2).map((x) => x.resolution).join() === "1920x1080,1280x720" && said(a) === "Click the game to play.");
a.on.message({ type: "resolution", value: "1920x1080" });
await tick();
ok("a size bigger than the tab still says so", /^Pick a smaller size: the game is 1920x1080, bigger than this tab/.test(said(a)));
const callsThen = [d.calls.length, fake.asked.length].join();
a.on.message({ type: "resolution", value: "1920x1080" });
await tick();
ok("the size it already has: the game stays where it is", [d.calls.length, fake.asked.length].join() === callsThen && /bigger than this tab/.test(said(a)));
a.on.message({ type: "size", width: 2400, height: 1200, bar: 40 });
await tick(600);
const wide = said(a);
a.on.message({ type: "size", width: 1400, height: 1200, bar: 40 });
await tick(600);
ok("a tab made wider, then narrower: said each time", wide === "Click the game to play." && /bigger than this tab/.test(said(a)));
fake.silent = true;
a.on.message({ type: "resolution", value: "1280x720" });
await tick();
ok("REDnode that does not answer: said, and the list shows the size it has", /did not answer/.test(said(a)) && a.posted.filter((m) => m.type === "sizes").at(-1).current === "1920x1080");
fake.silent = false;
a.on.message({ type: "size", width: 1600, height: 960, bar: 60 });
await tick(600);
ok("a changed tab fits again", d.calls.at(-1) === "refit" && d.o.bottom() === 60);

fake.running = false;
d.o.on({ event: "lost" });
await tick();
ok("the game closed: said, and the player's settings are back", said(a) === "The game has closed." && fake.restored === 1 && state.size === 0);
ok("and the window gives it up", fake.claims === 0);
await commands["redcode.runInTab"]();
const b = panels[1];
ok("run again: a fresh tab where the old one was", a.disposed && b && b.column === 2 && d.calls.at(-1) === "stop");
b.on.message({ type: "size", width: 1600, height: 940, bar: 40 });
await tick();
fake.docks[1].o.on({ event: "failed", why: "REDbridge did not start: no" });
ok("a docking that fails says why, and the next run starts again", said(b) === "REDbridge did not start: no" && (await tab.open(), panels.length === 3));
panels[2].on.message({ type: "size", width: 1600, height: 940, bar: 40 });
await tick();
panels[2].on.message({ type: "stop" });
ok("Undock closes the tab and lets the game go", panels[2].disposed && fake.docks[2].calls.at(-1) === "stop");

// A game that already runs full screen gets its size first, and only then is docked.
fake.running = true;
fake.display = ["BorderlessWindowed", "3840x2160"];
fake.asked.length = 0;
const started = fake.spawned.length;
state.clear();
await tab.open({ beside: true });
const c = panels.at(-1);
c.on.message({ type: "size", width: 1400, height: 1800, bar: 40 });
await tick(60);
const last = fake.docks.at(-1);
ok("a running game is sized before it is docked, and waited for", fake.spawned.length === started && fake.asked.length === 2 && fake.asked[1].resolution === "1280x720" && last.calls.join() === "start" && last.size?.width === 1280 && last.size.height === 720);
ok("its own mode and size are kept for later", state.values().next().value?.windowMode.value === "BorderlessWindowed" && state.values().next().value?.resolution.value === "3840x2160");
last.o.on({ event: "docked", width: 1280, height: 720, cut: false, releaseKey: true });
await tick();
ok("and it is not asked again once docked", fake.asked.length === 2 && c.posted.some((m) => m.type === "sizes"));
c.on.message({ type: "stop" });

// A game with no window: why, from its logs, and when it has gone.
const open = async () => {
  await tab.open();
  const p = panels.at(-1);
  p.on.message({ type: "size", width: 1600, height: 940, bar: 40 });
  await tick(40);
  return { p, dock: fake.docks.at(-1) };
};
const wait = async (t, seconds) => (t.dock.o.on({ event: "waiting", seconds }), await tick());
fake.running = false;
state.clear();
let t = await open();
fake.running = true;
fake.start = { scriptError: "Missing native class 'X'", closing: false };
await wait(t, 5);
ok("a script error is said in the tab", /script error: Missing native class 'X'\. Close the game/.test(said(t.p)) && fake.since > 0);
fake.running = false;
await wait(t, 10);
ok("missing once is not yet closed", t.dock.calls.at(-1) !== "stop");
await wait(t, 15);
ok("a game that has gone ends the wait, with its error still said", said(t.p) === "The game stopped on a script error: Missing native class 'X'." && t.dock.calls.at(-1) === "stop" && state.size === 0);
fake.start = { closing: true };
fake.running = true;
fake.display = ["Windowed", "1280x720"];
t = await open();
ok("the next run opens a fresh tab", panels.at(-1) === t.p && t.dock.calls[0] === "start");
await wait(t, 5);
ok("a game on its way out says so", /still closing/.test(said(t.p)) && fake.since === 0);
fake.running = false;
await wait(t, 10);
await wait(t, 15);
ok("and then that it has closed", /has closed\. Run Game in Tab again/.test(said(t.p)));
fake.start = { closing: false };
fake.config["pack.redmod"] = true;
fake.redmod = "cancel";
const before = fake.spawned.length;
await tab.open();
panels.at(-1).on.message({ type: "size", width: 1600, height: 940, bar: 40 });
await tick(40);
ok("old REDmod files, cancelled: nothing starts", fake.spawned.length === before && /^Not started/.test(said(panels.at(-1))));
fake.redmod = "without";
t = await open();
ok("started without REDmod", fake.spawned.length === before + 1 && fake.spawned.at(-1)[1].length === 0);
t.p.on.message({ type: "stop" });
fake.redmod = "with";
t = await open();
ok("started with REDmod", fake.spawned.at(-1)[1].join() === "-modded");
t.p.on.message({ type: "stop" });

// Another VS Code window's tab has the game: nothing is started, docked or sized.
fake.config = {};
const count = () => [fake.spawned.length, fake.docks.length, fake.windowed.length, fake.asked.length].join();
for (const running of [false, true]) {
  fake.running = running;
  fake.taken = true;
  const was = count();
  t = await open();
  ok(`a game in another window's tab is left alone (${running ? "running" : "not started"})`, said(t.p) === "The game is in a tab of another VS Code window. Close that tab first, then run this again." && count() === was);
}
fake.taken = false;
state.clear();
fake.display = ["Windowed", "1280x720"];
t = await open();
ok("and docked once that one has closed", t.dock.calls[0] === "start" && fake.claims === 1);
fake.lost();
await tick();
ok("a window that lost the game lets it go", t.dock.calls.at(-1) === "stop" && /another VS Code window/.test(said(t.p)) && fake.claims === 0);

// The player's own size: kept before the first change of any kind, and not sent to a game a new tab has.
t = await open();
t.dock.o.on({ event: "docked", width: 1280, height: 720, cut: false, releaseKey: true, hung: false });
await tick();
ok("a size that fits is nothing to put back", state.size === 0);
t.p.on.message({ type: "resolution", value: "1920x1080" });
await tick(700);
ok("a pick from the list is", state.values().next().value?.resolution.value === "1280x720" && fake.display[1] === "1920x1080");
fake.asked.length = 0;
t.p.on.message({ type: "stop" });
t = await open();
await tick(1200);
ok("a tab opened right after keeps its size", !fake.asked.some((x) => x.windowMode && x.resolution !== "1920x1080"), JSON.stringify(fake.asked));
t.p.on.message({ type: "stop" });
await tick(1200);
ok("closed, the game is back at the player's own", fake.display[1] === "1280x720");
state.clear();
fake.display = ["Windowed", "3840x2160"];
fake.kept = { file: "settings", windowMode: { value: "Fullscreen", index: 2 }, resolution: { value: "2560x1440", index: 5 } };
t = await open();
ok("after game_start the player's own values are the ones it kept", state.values().next().value?.resolution.value === "2560x1440");
t.p.on.message({ type: "stop" });
state.clear();
fake.kept = undefined;

// A game that does not answer is let go later; the next tab waits for that.
fake.display = ["Windowed", "1280x720"];
t = await open();
t.dock.o.on({ event: "docked", width: 1280, height: 720, cut: false, releaseKey: true, hung: true });
ok("docked while it does not answer: not playable yet", /not answering/.test(said(t.p)));
let answers;
fake.stopping = new Promise((r) => (answers = r));
t.p.on.message({ type: "stop" });
const docks = fake.docks.length;
t = await open();
ok("the next tab does not dock beside it", fake.docks.length === docks && fake.claims === 1);
const t0 = Date.now();
await pauseGameTab();
ok("an update of REDbridge waits for it too, not without end", Date.now() - t0 >= 250 && Date.now() - t0 < 2000);
fake.stopping = undefined;
answers();
await tick();
ok("but after it", fake.docks.length === docks + 1 && fake.docks.at(-1).calls[0] === "start" && fake.claims === 1);

// Without REDnode: the advice about the size comes late, and not over what matters more.
fake.silent = true;
for (const [closed, what] of [[true, "a closed game"], [false, "a game that shows"]]) {
  t.p.on.message({ type: "stop" });
  t = await open();
  const dock = fake.docks.at(-1);
  dock.o.on({ event: "docked", width: 1280, height: 720, cut: false, releaseKey: true, hung: false });
  if (closed) dock.o.on({ event: "lost" });
  await tick(50);
  ok(`no REDnode, ${what}`, closed ? said(t.p) === "The game has closed." : /Video settings/.test(said(t.p)), said(t.p));
}
fake.docks.at(-1).o.silent(7);
ok("a game that does not answer is noted on the claim", fake.noted === 7);
t.p.on.message({ type: "stop" });
await tick();

// VS Code ended while the game did not answer: the next window, or one still open, lets the game go.
const looked = (left) => ((fake.left = left), tick(5200));
fake.stopping = new Promise((r) => (answers = r));
await looked({ id: "gone", game: 7 });
ok("a game an ended window left is let go, with the claim held", fake.letGo.join() === "7" && fake.claims === 1 && fake.noted === 7);
const had = fake.docks.length;
t = await open();
ok("a tab waits for that", fake.docks.length === had);
fake.stopping = undefined;
answers();
await tick();
ok("and then docks", fake.docks.length === had + 1 && fake.claims === 1);
t.p.on.message({ type: "stop" });
await tick();
await looked({ id: "gone", game: 7 });
ok("it is tried once", fake.letGo.length === 1 && fake.claims === 0);
await looked({ id: "other", game: 8 });
ok("a game that has closed since is not looked for", fake.letGo.length === 1 && fake.claims === 0 && fake.left === undefined);

fs.rmSync(dir, { recursive: true, force: true });
console.log(failed ? `${failed} failed` : "game tab: all passed");
process.exit(failed ? 1 : 0);
