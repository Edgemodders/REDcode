// Why a start of the game shows no window: REDmod files left from before a game update, a script error, or a game
// that is still closing. Reads the game folder only. No VS Code imports: the warning and the tab are the callers'.

import * as fs from "node:fs";
import * as path from "node:path";

/** What REDmod builds into r6/cache/modded in place of the game's own file of the same name in r6/cache. */
const RedmodBuilt = ["final.redscripts", "tweakdb.bin", "tweakdb_ep1.bin"];

/**
 * REDmod's built files that are older than the game's own. -modded loads them in place of the game's, and after a
 * game update the old scripts stop the game before it has a window ("Missing native class", 2.51, 2026-12-20).
 * REDmod's deploy does not rebuild them by itself: it goes by the mods, which have not changed.
 */
export function staleRedmod(gamePath: string): string[] {
  const cache = path.join(gamePath, "r6", "cache");
  return RedmodBuilt.filter((name) => {
    try {
      return fs.statSync(path.join(cache, "modded", name)).mtimeMs < fs.statSync(path.join(cache, name)).mtimeMs;
    } catch {
      return false; // One of the two is not there: nothing old is loaded in its place.
    }
  });
}

export interface StartState {
  /** The script error the game stopped on, from RED4ext's log. */
  scriptError?: string;
  /** The game is on its way out, from REDnode's log: its process can take a minute more to end. */
  closing: boolean;
}

/** The newest log of a plugin by the start time in its name (local time), and that time. */
function newestLog(dir: string, plugin: string): { file: string; at: number } | undefined {
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return undefined;
  }
  const shape = new RegExp(`^${plugin}-(\\d{4})-(\\d\\d)-(\\d\\d)-(\\d\\d)-(\\d\\d)-(\\d\\d)\\.log$`, "i");
  let best: { file: string; at: number } | undefined;
  for (const name of names) {
    const m = shape.exec(name);
    if (!m) continue;
    const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
    const at = new Date(y, mo - 1, d, h, mi, s).getTime();
    if (!best || at > best.at) best = { file: path.join(dir, name), at };
  }
  return best;
}

function read(file: string): string {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

/**
 * What the logs of the game's newest start say. since: when this start was made, so that an earlier one's log is not
 * taken for it. Without RED4ext there is nothing to read, and nothing is said.
 */
export function readStart(gamePath: string, since = 0): StartState {
  const dir = path.join(gamePath, "red4ext", "logs");
  const red4ext = newestLog(dir, "red4ext");
  // The time in a log's name has no milliseconds.
  if (!red4ext || red4ext.at < Math.floor(since / 1000) * 1000) return { closing: false };
  const scriptError = /Script validation error:\s*(.+)/i.exec(read(red4ext.file))?.[1].trim();
  const rednode = newestLog(dir, "rednode");
  const closing = !!rednode && rednode.at >= red4ext.at && /the game is quitting/i.test(read(rednode.file));
  return { ...(scriptError ? { scriptError } : {}), closing };
}
