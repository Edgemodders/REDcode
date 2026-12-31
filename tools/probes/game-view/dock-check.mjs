// Run Game in Tab's docking (extensions/redcode/src/gameDock.ts) over a real REDbridge, on two Electron stand-ins far
// off the screens. Not the game, and not VS Code: that is the hand test. No key is pressed and no focus taken.
//   node dock-check.mjs <REDbridge.exe 0.24.0 or later> <electron.exe>
import { execFileSync, spawn } from "node:child_process";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const { GameDock } = require("../../../extensions/redcode/dist/gameDock.js");
const { BridgeClient } = require("../../../extensions/redcode/dist/bridgeClient.js");
const [exe, electron] = process.argv.slice(2);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dock-check-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const ok = (what, pass, extra = "") => {
  console.log(`${pass ? "ok  " : "FAIL"} ${what}${extra ? `: ${extra}` : ""}`);
  if (!pass) failed++;
};
const until = async (test, ms = 8000) => {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(60)) {
    const got = await test();
    if (got) return got;
  }
  return undefined;
};

const stands = [];
function stand(role, title = "-") {
  const control = path.join(dir, `${role}.txt`);
  fs.writeFileSync(control, "");
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const proc = spawn(electron, [path.join(here, "dock-stand.cjs"), `--user-data-dir=${path.join(dir, role)}`, role, control, title], { env, stdio: ["ignore", "pipe", "ignore"] });
  stands.push(proc);
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${role} did not start`)), 20000);
    proc.stdout.on("data", (d) => {
      const m = /\{"ready":(\d+)\}/.exec(String(d));
      if (m) resolve({ pid: Number(m[1]), say: (o) => fs.appendFileSync(control, `${JSON.stringify(o)}\n`), proc, t: clearTimeout(t) });
    });
  });
}

const title = `Dock check ${process.pid}`;
const events = [];
const log = [];
const clients = [];
const last = (event) => events.filter((e) => e.event === event).at(-1);
let dock;
try {
  const code = await stand("owner", title);
  const eye = new BridgeClient({ exe, windows: true });
  clients.push(eye);
  eye.start();
  const cls = "Chrome_WidgetWin_1";
  const off = new BridgeClient({ exe });
  clients.push(off);
  off.start();
  ok("window.* stays off without --windows", /--windows/.test(await off.request("window.state").then(() => "", (e) => e.message)));

  let pid = 0;
  const standIn = { class: cls, get pid() { return pid || 1; } };
  let bottom = 40;
  const dockClients = [];
  dock = new GameDock({
    bridge: () => (dockClients.push(new BridgeClient({ exe, windows: true })), clients.push(dockClients.at(-1)), dockClients.at(-1)),
    title,
    codePid: code.pid,
    releaseKey: "ctrl+alt+shift+f12",
    bottom: () => bottom,
    on: (e) => events.push(e),
    log: (l) => log.push(l),
    standIn,
  });
  const started = dock.start();
  await sleep(1200);
  ok("waits while there is no game", events.length === 0 && !dock.ended);
  const game = await stand("game");
  const free = await eye.request("window.find", { class: cls, pid: game.pid });
  // The game runs behind VS Code, as it does when its tab is opened from VS Code.
  code.say({ window: 0, front: true });
  await sleep(300);
  const front = (a, b) => {
    const script = `Add-Type -Namespace RC -Name Z -MemberDefinition '[DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint c);'; $h = [IntPtr]${a}; while ($h -ne [IntPtr]::Zero) { $h = [RC.Z]::GetWindow($h, 2); if ($h -eq [IntPtr]${b}) { 'yes'; break } }`;
    return execFileSync("powershell", ["-NoProfile", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).toString().trim() === "yes";
  };
  const codeWindow = await eye.request("window.find", { class: cls, pid: code.pid });
  ok("the game starts out behind the code window", !front(free.hwnd, codeWindow.hwnd));
  pid = game.pid;
  await started;
  const state = () => dockClients.at(-1).request("window.state");
  const win = () => eye.request("window.find", { class: cls, pid: game.pid });
  ok("docked", !!last("docked") && last("docked").releaseKey === true, JSON.stringify(last("docked") ?? last("failed")));
  let s = await until(async () => ((await state()).webviewRect ? state() : undefined));
  ok("found the tab by its title and shows on it", !!s?.shown, JSON.stringify(s?.webviewRect));
  const w = await win();
  ok("owned by the code window, its size kept", w.owner === s.owner && w.clientWidth === free.clientWidth && w.clientHeight === free.clientHeight, `${w.clientWidth}x${w.clientHeight}`);
  const mid = s.webviewRect.y + (s.webviewRect.height - 40) / 2;
  ok("in front of the code window, without the focus", front(w.hwnd, s.owner) && !w.foreground);
  ok("centred above the free strip", Math.abs(w.rect.y + w.rect.height / 2 - mid) <= 1 && s.inset.bottom === 40);

  // Hidden and shown: the game's region, read from the window itself.
  const region = () => state().then((x) => x);
  dock.setVisible(false);
  await sleep(3500);
  ok("held hidden while the tab is away, with no docking lost", (await region()).docked && log.some((l) => /region|reclip|docked/.test(l)));
  dock.setVisible(true);
  await sleep(200);
  ok("shown again", (await state()).shown);
  let loose;
  const t = Date.now();
  await dock.resize(async () => {
    loose = await win();
    game.say({ size: [600, 440] });
    const now = await until(async () => ((await win()).clientWidth !== loose.clientWidth ? win() : undefined));
    return now && { width: now.clientWidth, height: now.clientHeight };
  });
  s = await until(async () => ((await state()).webviewRect ? state() : undefined));
  const sized = await win();
  ok("a new size: let go for it, docked again at that size", loose.owner === 0 && sized.owner === s.owner && s.shown && sized.clientWidth >= 600 && s.windowRect.width === sized.clientWidth && last("docked").width === sized.clientWidth, `${loose.clientWidth}x${loose.clientHeight} to ${sized.clientWidth}x${sized.clientHeight} in ${Date.now() - t} ms`);

  bottom = 90;
  await dock.refit();
  s = await until(async () => ((await state()).webviewRect ? state() : undefined));
  ok("a taller free strip is taken up", s?.inset.bottom === 90 && s.shown);

  // The tab dragged to another VS Code window: the page's title moves there.
  const before = s.owner;
  code.say({ window: 0, title: "nothing" });
  code.say({ window: 1, title });
  code.say({ window: 1, front: true });
  code.say({ window: 0, move: [-9000, -9010] });
  // The kept page element still answers in window 1 of the stand-in, as its page is there; VS Code's goes away. So dock again by hand.
  s = await until(async () => {
    const x = await state();
    return x.owner !== before && x.shown ? x : undefined;
  }, 4000);
  if (!s) {
    await dock.dock();
    s = await until(async () => ((await state()).webviewRect ? state() : undefined));
  }
  ok("follows the tab to another code window", !!s && s.owner !== before && s.shown);

  // REDbridge ends by itself: another takes the game up.
  const n = dockClients.length;
  const docks = events.filter((e) => e.event === "docked").length;
  dockClients.at(-1).process.kill();
  ok("a REDbridge that stops is replaced and docks again", !!(await until(async () => dockClients.length > n && events.filter((e) => e.event === "docked").length > docks && (await state()).shown, 12000)));

  await dock.stop();
  const left = await win();
  // Not its size: Electron draws its own frame, and its page grows by it each time the frame comes back. A plain window that
  // knows about display scaling, as the game's does, keeps its size to the pixel (2026-12-20).
  ok("let go: no owner, its window visible", left.owner === 0 && left.visible);
  ok("back where it was before the tab took it", left.rect.x === free.rect.x && left.rect.y === free.rect.y, JSON.stringify([free.rect, w.rect, left.rect]));
  ok("and nothing more is said", !last("lost") && !last("failed"));

  // A second docking that ends with the game.
  events.length = 0;
  dock = new GameDock({ bridge: () => (clients.push(new BridgeClient({ exe, windows: true })), clients.at(-1)), title, codePid: code.pid, releaseKey: "ctrl+alt+shift+f12", bottom: () => 0, on: (e) => events.push(e), log: (l) => log.push(l), standIn });
  await dock.start();
  game.say({ quit: true });
  ok("the game closing ends it", !!(await until(() => last("lost"))) && dock.ended);

  events.length = 0;
  const none = new GameDock({ bridge: () => (clients.push(new BridgeClient({ exe, windows: true })), clients.at(-1)), title, codePid: code.pid, releaseKey: "ctrl+alt+shift+f12", bottom: () => 0, on: (e) => events.push(e), log: () => {}, standIn: { class: cls, pid: 1 }, waitSeconds: 2 });
  await none.start();
  ok("no game: says so and ends", /did not appear in 2 seconds/.test(last("failed")?.why ?? ""));
} catch (e) {
  ok("ran to the end", false, e.stack);
} finally {
  await dock?.stop();
  for (const c of clients) c.stop();
  for (const p of stands) p.kill();
  await sleep(500);
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // Electron may still hold its profile
  }
  if (failed) console.log(log.slice(-30).join("\n"));
  console.log(failed ? `${failed} failed` : "all passed");
  process.exit(failed ? 1 : 0);
}
