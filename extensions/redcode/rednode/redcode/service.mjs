// REDcode's service in REDnode (REDcode issue #18): other packages call it by this package's id,
// "redcode", and assistants see project() as the tool redcode__project.
//
// REDcode (the VS Code extension) writes the project open in its window to
// %LOCALAPPDATA%\REDcode\project.json whenever it changes, with the process id of that window's
// extension host. This file reads it. With several VS Code windows, the one last focused with a
// project open wrote it. A process id that no longer runs means the window closed.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as rednode from 'rednode';

// By name from the whole module: a REDnode without one of them (an older one, or a stand-in) still loads the
// package, and only the call that needs it says so.
const { api, game, service } = rednode;
const world = rednode.world;

/**
 * @event project-changed {{ name: string, modName: string, file: string, dir: string, archive: string, raw: string, resources: string, packed: string } | null} The project open in REDcode changed, or REDcode closed (null).
 */

/**
 * @event projects-changed {{ name: string, modName: string, file: string, dir: string, archive: string, raw: string, resources: string, packed: string, focusedAt: string }[]} The projects open in REDcode's windows changed: one opened, closed, or another window got the focus.
 */

const dir = path.join(process.env.LOCALAPPDATA ?? '', 'REDcode');
const file = path.join(dir, 'project.json');
// Each VS Code window's own state (REDcode issue #32): projects\<extension host pid>.json.
const windows = path.join(dir, 'projects');

function running(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    // EPERM: the process runs, under another user.
    return e.code === 'EPERM';
  }
}

function read() {
  try {
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    return state.project && Number.isInteger(state.pid) && running(state.pid) ? state.project : null;
  } catch {
    return null;
  }
}

/**
 * The WolvenKit project open in REDcode (VS Code): its name, mod name, .cpmodproj file, folder, and
 * its source/archive, source/raw, source/resources and packed folders. Null when REDcode is not
 * running or has no project open. Game files a modder adds to the project are under archive, at
 * their game paths.
 * @tool
 * @readonly
 * @returns {{ name: string, modName: string, file: string, dir: string, archive: string, raw: string, resources: string, packed: string } | null} The project, or null.
 */
export function project() {
  return read();
}

function readAll() {
  let names;
  try {
    names = fs.readdirSync(windows).filter((n) => /^\d+\.json$/i.test(n));
  } catch {
    return [];
  }
  const out = [];
  for (const n of names) {
    try {
      const state = JSON.parse(fs.readFileSync(path.join(windows, n), 'utf8'));
      if (!state.project || !Number.isInteger(state.pid)) continue;
      if (!running(state.pid)) {
        // A window that closed without clearing its file (VS Code ended, or crashed).
        fs.rmSync(path.join(windows, n), { force: true });
        continue;
      }
      out.push({ ...state.project, focusedAt: state.focusedAt ?? state.updated ?? '' });
    } catch {
      // Being written: the next check reads it.
    }
  }
  return out.sort((a, b) => b.focusedAt.localeCompare(a.focusedAt));
}

/**
 * Every WolvenKit project open in REDcode, one per VS Code window, the window last focused first. Each
 * has what project() gives, and focusedAt: when its window last had the focus. Empty when REDcode is
 * not running or no window has a project open.
 * @tool
 * @readonly
 * @returns {{ name: string, modName: string, file: string, dir: string, archive: string, raw: string, resources: string, packed: string, focusedAt: string }[]} The projects.
 */
export function projects() {
  return readAll();
}

// project-changed and projects-changed: on a change to the files, and every few seconds for a window
// that closed without clearing them (VS Code ended, or crashed).
let last = JSON.stringify(read());
let lastAll = JSON.stringify(readAll());
function check() {
  const now = read();
  const json = JSON.stringify(now);
  if (json !== last) {
    last = json;
    service.emit('project-changed', now);
  }
  const all = readAll();
  const allJson = JSON.stringify(all);
  if (allJson !== lastAll) {
    lastAll = allJson;
    service.emit('projects-changed', all);
  }
}

let timer;
function changed() {
  clearTimeout(timer);
  timer = setTimeout(check, 200);
}

try {
  fs.mkdirSync(dir, { recursive: true });
  fs.watch(dir, (_event, name) => {
    if (!name || name.toLowerCase() === 'project.json') changed();
  });
} catch (e) {
  console.log(`Cannot watch ${dir}: ${e.message}. project-changed comes from the 5-second check only.`);
}
try {
  fs.mkdirSync(windows, { recursive: true });
  fs.watch(windows, () => changed());
} catch (e) {
  console.log(`Cannot watch ${windows}: ${e.message}. projects-changed comes from the 5-second check only.`);
}
setInterval(check, 5000).unref?.();

// The game's window mode and resolution, for REDcode's Run Game in Tab (docs/design/game-view.md).
// REDcode asks by writing display-request.json beside project.json; the answer goes to display.json.
// It is a file, not a tool, so the click in VS Code is the player's say and the game asks nothing more.

async function displayVars() {
  const settings = await api.GameInstance.GetSettingsSystem(game.instance);
  const mode = await settings.GetVar('/video/display', 'WindowMode');
  const size = await settings.GetVar('/video/display', 'Resolution');
  if (!mode || !size) throw new Error('The game has no /video/display WindowMode and Resolution settings.');
  return { settings, mode, size };
}

async function readDisplay(vars) {
  const { mode, size } = vars ?? (await displayVars());
  return {
    windowMode: await mode.GetValue(),
    resolution: await size.GetValue(),
    windowModes: await mode.GetValues(),
    resolutions: await size.GetValues(),
  };
}

/**
 * The game's window mode and resolution, with the lists the game offers for each on this monitor.
 * Works in the main menu too.
 * @tool
 * @readonly
 * @returns {{ windowMode: string, resolution: string, windowModes: string[], resolutions: string[] }} The display settings.
 */
export async function display() {
  return readDisplay();
}

// Sets the window mode and the resolution, each only when asked and listed, and saves them as the
// game's own Settings menu does. The game draws at the new size after about three seconds.
async function setDisplay(want) {
  const vars = await displayVars();
  const now = await readDisplay(vars);
  let changed = false;
  for (const [v, value, list, name] of [
    [vars.mode, want.windowMode, now.windowModes, 'window mode'],
    [vars.size, want.resolution, now.resolutions, 'resolution'],
  ]) {
    if (typeof value !== 'string' || !value) continue;
    const index = list.indexOf(value);
    if (index < 0) throw new Error(`The game does not list the ${name} ${value}: ${list.join(', ')}`);
    if ((await v.GetIndex()) !== index) {
      await v.SetIndex(index);
      changed = true;
    }
  }
  if (changed) await vars.settings.ConfirmChanges();
  return { ...(await readDisplay(vars)), changed };
}

// When this process started, which is when the game did (unverified for other PCs; it is so on this one): what was put into
// the game's folder after it needs a restart.
const startedAt = Date.now() - process.uptime() * 1000;

// A request file answered in an answer file: only a fresh request from a REDcode that still runs, so an
// old file never acts on a later game.
function answerRequests(requestName, answerName, handle) {
  const request = path.join(dir, requestName);
  const answerFile = path.join(dir, answerName);
  let done = '';
  let busy = false;
  async function check() {
    if (busy) return;
    let want;
    try {
      want = JSON.parse(fs.readFileSync(request, 'utf8'));
    } catch {
      return; // none, or being written: the next change reads it
    }
    if (typeof want?.id !== 'string' || want.id === done) return;
    done = want.id;
    if (!Number.isInteger(want.pid) || !running(want.pid) || Math.abs(Date.now() - Date.parse(want.at)) > 30000) return;
    busy = true;
    let answer;
    try {
      answer = { id: want.id, ok: true, ...(await handle(want)) };
    } catch (e) {
      answer = { id: want.id, ok: false, error: e.message };
    }
    busy = false;
    try {
      const tmp = `${answerFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ ...answer, at: new Date().toISOString() }, null, 2));
      fs.renameSync(tmp, answerFile);
    } catch (e) {
      console.log(`Cannot write ${answerFile}: ${e.message}`);
    }
    check();
  }
  try {
    fs.watch(dir, (_event, name) => {
      if (!name || name.toLowerCase() === requestName) setTimeout(check, 50);
    });
  } catch {
    // The 2-second check below still sees a request.
  }
  setInterval(check, 2000).unref?.();
}

answerRequests('display-request.json', 'display.json', async (want) => {
  const answer = await setDisplay(want);
  if (answer.changed) console.log(`REDcode set the game to ${answer.windowMode} ${answer.resolution}`);
  return answer;
});

// ---- V's place, for REDcode's REDcode: Open Sector Here (docs/design/sector-layers.md, L4) ----

/**
 * Where V stands in the world: the position in metres and the way V faces, in the game's axes (Z up).
 * Needs a loaded save.
 * @tool
 * @readonly
 * @returns {{ position: number[], forward: number[] }} V's place.
 */
export async function place() {
  const player = await api.GetPlayer(game.instance);
  if (!player) throw new Error('No player: load a save first.');
  const p = await player.GetWorldPosition();
  const f = await player.GetWorldForward();
  return { position: [p.X, p.Y, p.Z], forward: [f.X, f.Y, f.Z] };
}

answerRequests('place-request.json', 'place.json', () => place());

// ---- Try in Game of REDcode's Theme Editor (docs/design/theme-editor.md, TH4) ----
// Lays one of the test's own themes over the game's colors, or takes it off. The game reads its list of themes only when
// it starts, so the answer says when that was, and REDcode knows whether this game can have the theme.

answerRequests('theme-request.json', 'theme.json', async ({ theme }) => {
  if (theme !== undefined && !/^EdgeTry_\w{1,20}$/.test(theme)) throw new Error(`${theme} is not a theme of REDcode's.`);
  const ui = await api.GameInstance.GetUISystem(game.instance);
  if (!ui) throw new Error('The game has no interface yet. Wait until its main menu shows.');
  if (theme) await ui.SetGlobalThemeOverride(theme);
  else await ui.ClearGlobalThemeOverride();
  return { started: startedAt };
});

// ---- Open in REDcode, from the game (docs/design/sector-layers.md, L4; docs/design/sector-tools.md) ----
// openSector writes open-request.json beside project.json. Every REDcode window watches it; the one last
// focused with a project open takes it first (the others a moment later, in case it does not answer),
// and the window that takes it leaves open-<id>.claim with its process id.

const openRequest = path.join(dir, 'open-request.json');

/**
 * Opens a streaming sector in REDcode (VS Code), in its 3D sector view with one node data entry picked: the
 * project's copy when the project has one, else the game's. The REDcode window last used with a project
 * takes it. VS Code does not come to the front by itself.
 * @tool
 * @param {string | { sector: string, entry?: number }} sector The sector's depot path (base\worlds\...\name.streamingsector), or { sector, entry }.
 * @param {number} [entry] The node data entry's index to pick, when sector is the path.
 * @returns {{ opened: boolean, window?: number, why?: string }} Whether a REDcode window took it, its process id, and why not.
 */
export async function openSector(sector, entry) {
  const want = typeof sector === 'object' && sector ? sector : { sector, entry };
  if (typeof want.sector !== 'string' || !/\.streamingsector$/i.test(want.sector)) throw new Error(`openSector takes a .streamingsector's depot path, not ${want.sector}`);
  if (want.entry !== undefined && want.entry !== null && (!Number.isInteger(want.entry) || want.entry < 0)) throw new Error(`openSector's entry is a node data index (0 or more), not ${want.entry}`);
  const id = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  fs.mkdirSync(dir, { recursive: true });
  // Claims of earlier requests go.
  for (const n of fs.readdirSync(dir)) {
    const f = path.join(dir, n);
    try {
      if (/^open-.*\.claim$/.test(n) && Date.now() - fs.statSync(f).mtimeMs > 60000) fs.rmSync(f, { force: true });
    } catch {
      // Gone already.
    }
  }
  const tmp = `${openRequest}.${process.pid}.tmp`;
  const request = { id, at: new Date().toISOString(), sector: want.sector.replace(/\//g, '\\'), ...(Number.isInteger(want.entry) ? { entry: want.entry } : {}) };
  fs.writeFileSync(tmp, JSON.stringify(request, null, 2));
  fs.renameSync(tmp, openRequest);
  const claim = path.join(dir, `open-${id}.claim`);
  const end = Date.now() + 4000;
  let taken = false;
  while (Date.now() < end) {
    await new Promise((r) => setTimeout(r, 150));
    try {
      // The window makes the claim, then writes its process id into it: an empty claim is taken, its id on the
      // way (H5 of the Sector Tools test read window 0 so, 2026-12-01).
      const pid = Number(fs.readFileSync(claim, 'utf8'));
      taken = true;
      if (pid > 0) return { opened: true, window: pid };
    } catch {
      // Not yet.
    }
  }
  if (taken) return { opened: true };
  fs.rmSync(openRequest, { force: true });
  return { opened: false, why: 'No REDcode window answered: open VS Code with REDcode 0.10.18 or later.' };
}

// ---- Try in Game, for the Lip Sync tab (docs/design/made-lines.md, W3) ----
// REDcode writes speak-request.json with a made line (its set file, clip, .wem and length); this package says it
// through REDnode's world.speak (REDnode 0.93.0 or later) on a stand-in it spawns in front of V, then lets her go.
// world.speakSetup installs REDnode's speaking slots once, into this package's data folder, and the game must
// restart before they speak: the game reads line ids only at its start. Needs the player's OK for REDbridge and
// archive swaps in REDnode's Mod Manager (this package's permissions); until then only these calls are refused.

// The stand-in: the person REDnode's slots are made on (world.speakSetup's default, Angie in her meeting scene),
// who said and mouthed a made line in the game on 2026-12-13. Lips made on any head play on her (TR1).
const STAND_IN = 'Character.mq306_angie';
const speakSetupFile = path.join(dir, 'speak-setup.json');
// The two files world.speakSetup puts in the game: the archive with the slots, and the .xl that has the game read their
// line ids at its start. Without the .xl nobody speaks, and the setup's own note still says it was done (RC61,
// 2026-12-29: probably lost when the game folder was emptied on 2026-12-20).
const SLOT_FILES = ['zzz_rednode_speak.archive', 'zzz_rednode_speak.archive.xl'];

/** Which of the slots' files the game folder lacks. None when this package runs from somewhere else than the game. */
function missingSlotFiles() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  if (!/[\\/]red4ext[\\/]plugins[\\/]rednode[\\/]apps[\\/][^\\/]+$/i.test(here)) return [];
  const mods = path.resolve(here, '..', '..', '..', '..', '..', 'archive', 'pc', 'mod');
  return SLOT_FILES.filter((f) => !fs.existsSync(path.join(mods, f)));
}

async function inFront(ahead) {
  const v = await api.GetPlayer(game.instance);
  if (!v) throw new Error('No player: load a save first.');
  const p = await v.GetWorldPosition();
  const f = await v.GetWorldForward();
  // world.spawn's yaw: 0 faces +Y; plus 180 so she faces V.
  return { position: { x: p.X + f.X * ahead, y: p.Y + f.Y * ahead, z: p.Z }, yaw: (Math.atan2(f.Y, f.X) * 180) / Math.PI - 90 + 180 };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function sayLine(want) {
  if (typeof world?.speak !== 'function' || typeof world?.speakSetup !== 'function') throw new Error('Try in Game needs REDnode 0.93.0 or later: update REDnode.');
  const line = want.line ?? {};
  for (const k of ['set', 'wem']) if (typeof line[k] !== 'string' || !fs.existsSync(line[k])) throw new Error(`Try in Game: no ${k === 'set' ? 'lip sync set' : '.wem'} at ${line[k]}`);
  if (!(line.seconds > 0)) throw new Error("Try in Game: the line's length is missing.");
  const said = { set: line.set, clip: line.clip, wem: line.wem, seconds: line.seconds };

  if (want.action === 'setup') {
    // Every slot starts with this line, as in the game test of 2026-12-13.
    const r = await world.speakSetup({ slots: 4, line: said });
    fs.writeFileSync(speakSetupFile, JSON.stringify({ at: new Date().toISOString(), slots: r.slots.length }, null, 1));
    return { setup: true, slots: r.slots.length };
  }
  let setupAt;
  try {
    setupAt = Date.parse(JSON.parse(fs.readFileSync(speakSetupFile, 'utf8')).at);
  } catch {
    // No setup by this package yet. The slots are this package's (REDnode keeps them in its data folder).
  }
  if (!setupAt) return { needsSetup: true };
  const missing = missingSlotFiles();
  if (missing.length) return { needsSetup: true, missing };
  if (setupAt > startedAt) return { restart: true };

  standIn = (await world.spawn({ record: STAND_IN, ...(await inFront(2.5)) })).id;
  try {
    // The game's spawner answers later than world.spawn: wait until she is in the world.
    for (let i = 0; i < 40 && !(await world.entity(standIn).catch(() => null)); i++) await wait(250);
    await wait(500);
    try {
      return { said: await world.speak(standIn, said) };
    } catch (e) {
      if (/speakSetup/.test(e.message)) return { needsSetup: true };
      throw e;
    }
  } finally {
    await world.remove(standIn).catch(() => false);
    standIn = null;
  }
}

// The stand-in being spoken through, followed across a respawn.
let standIn = null;
if (typeof world?.onRespawn === 'function') {
  world.onRespawn((before, after) => {
    if (standIn && standIn.hash === before.hash) standIn = after;
  });
}

answerRequests('speak-request.json', 'speak.json', (want) => sayLine(want));
