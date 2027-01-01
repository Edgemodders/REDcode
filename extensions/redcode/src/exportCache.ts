// Exports for the viewers: a game file or a file on disk exported through REDbridge's project.export
// (0.7.0) into REDcode's cache, again only when the source is newer than the export. The 3D view
// gets a .glb this way, the audio player an .ogg. No VS Code imports. See docs/design/view.md.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import type { BridgeClient } from "./bridgeClient";
import type { ExportOptions, ModkitResult } from "./types";

/** A file on disk (a project's source/archive, or anywhere), or a game path. */
export interface ExportSource {
  file?: string;
  gamePath?: string;
}

export interface CachedExport {
  file: string;
  /** True when the cached export was still newer than the source. */
  cached: boolean;
}

export const mtime = (f: string): number => {
  try {
    return fs.statSync(f).mtimeMs;
  } catch {
    return -1;
  }
};

/**
 * What the game files in a cache were extracted from: the game folder and its exe's size and
 * modified time, so a game patch or another game folder shows.
 */
/**
 * A folder name for a game stamp: the stamp holds the game's path and ':' and '|', which Windows refuses
 * in a folder name (found 2026-11-20: the sector view's cache folder could not be made, so no mesh drew).
 */
export function stampFolder(stamp: string): string {
  return crypto.createHash("sha1").update(stamp).digest("hex").slice(0, 12);
}

export function gameStamp(gameDir: string | null): string {
  if (!gameDir) return "no game";
  try {
    const s = fs.statSync(path.join(gameDir, "bin", "x64", "Cyberpunk2077.exe"));
    return `${path.resolve(gameDir).toLowerCase()}|${s.size}|${Math.round(s.mtimeMs)}`;
  } catch {
    return `${path.resolve(gameDir).toLowerCase()}|no exe`;
  }
}

/** Which build of the game a folder holds, the same on every PC, or nothing. */
export function gameBuild(gameDir: string): string | undefined {
  try {
    return String(fs.statSync(path.join(gameDir, "bin", "x64", "Cyberpunk2077.exe")).size);
  } catch {
    return undefined;
  }
}

/**
 * Empties cacheRoot/game when its files came from another game build or folder, or from before
 * the stamp existed (so every cache made on game 2.31): a patch moves sounds inside the sound
 * index and its packs, and an old index read against new packs finds no sound. Returns the
 * stamp. Exports made from the old files are made again, since the new files are newer.
 */
export function checkGameCache(cacheRoot: string, stamp: string): string {
  const dir = path.join(cacheRoot, "game");
  const file = path.join(dir, "stamp.txt");
  let old: string | undefined;
  try {
    old = fs.readFileSync(file, "utf8").trim();
  } catch {
    // none yet
  }
  if (old === stamp) return stamp;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, `${stamp}\n`);
  return stamp;
}

// The stamp each cache was last checked against in this process, so a check is a compare.
const checkedStamps = new Map<string, string>();

/**
 * Checks the cache against the game the bridge has loaded (Set Game Folder can change it while
 * the bridge runs) and returns its stamp; undefined with no game loaded.
 */
export async function gameCacheReady(bridge: BridgeClient, cacheRoot: string): Promise<string | undefined> {
  const info = await bridge.info();
  if (!info.gameDir) return undefined;
  const stamp = gameStamp(info.gameDir);
  if (checkedStamps.get(cacheRoot) !== stamp) {
    checkGameCache(cacheRoot, stamp);
    checkedStamps.set(cacheRoot, stamp);
  }
  return stamp;
}

/**
 * What a mesh's .glb draws, as a hash: its geometry and its parts' names, without the materials' names. So a mesh whose
 * looks changed and whose shape did not gives the same one (REDcode issue #59). The whole file when it is no .glb.
 */
export function glbShape(bytes: Buffer): string {
  const hash = crypto.createHash("sha1");
  try {
    if (bytes.readUInt32LE(0) !== 0x46546c67) throw new Error("not a .glb");
    const json = bytes.readUInt32LE(12);
    const doc = JSON.parse(bytes.toString("utf8", 20, 20 + json)) as { nodes?: { name?: string; mesh?: number }[]; meshes?: { name?: string }[] };
    hash.update(JSON.stringify([(doc.nodes ?? []).map((n) => [n.name, n.mesh]), (doc.meshes ?? []).map((m) => m.name)]));
    return hash.update(bytes.subarray(20 + json)).digest("hex");
  } catch {
    return crypto.createHash("sha1").update(bytes).digest("hex");
  }
}

/** Where a source sits for the exporter: a game path is extracted into cacheRoot/game/archive first. */
export async function sourceFile(bridge: BridgeClient, cacheRoot: string, source: ExportSource): Promise<{ file: string; archiveDir: string }> {
  if (source.gamePath) {
    await gameCacheReady(bridge, cacheRoot);
    const archiveDir = path.join(cacheRoot, "game", "archive");
    const file = path.join(archiveDir, ...source.gamePath.split("\\"));
    if (!fs.existsSync(file)) await bridge.extract(source.gamePath, file);
    return { file, archiveDir };
  }
  if (!source.file) throw new Error("An export needs a file or a game path");
  const file = path.resolve(source.file);
  // Inside a project, the archive root keeps the game path; elsewhere the file's own folder does.
  const marker = `${path.sep}source${path.sep}archive${path.sep}`;
  const at = file.toLowerCase().indexOf(marker);
  return { file, archiveDir: at >= 0 ? file.slice(0, at + marker.length - 1) : path.dirname(file) };
}

/** The source an export was made from, by its size and time, in a small file beside the export. */
const madeFrom = (out: string): string => `${out}.from`;

function fileStamp(file: string): string {
  try {
    const s = fs.statSync(file);
    return `${s.size}:${s.mtimeMs}`;
  } catch {
    return "";
  }
}

/**
 * Whether an export still stands for its source: made from the very file there now. A newer time is not enough, since a
 * file put back from a backup is older than the export and is another file (found 2026-12-24, REDcode issue #59). An
 * export from before the note beside it goes by its time.
 */
function stillStands(out: string, file: string): boolean {
  if (mtime(out) < 0) return false;
  let note: string | undefined;
  try {
    note = fs.readFileSync(madeFrom(out), "utf8");
  } catch {
    // none: made by an older REDcode
  }
  if (note !== undefined) return note === fileStamp(file);
  if (mtime(out) <= mtime(file)) return false;
  // Taken over with a note from now on, so the next change is seen whatever its time.
  noteSource(out, fileStamp(file));
  return true;
}

function noteSource(out: string, stamp: string): void {
  try {
    fs.writeFileSync(madeFrom(out), stamp);
  } catch {
    // Without the note it goes by its time.
  }
}

/**
 * The export of a source with the extension ext (".glb", ".ogg"), from the cache when it is newer
 * than the source. what names the format in the error, for a file WolvenKit could not convert.
 * variant keeps exports made with other options apart (a mesh on its rig, an .anims with root
 * motion), since WolvenKit names the output by the source alone.
 */
export async function cachedExport(bridge: BridgeClient, cacheRoot: string, source: ExportSource, ext: string, options: ExportOptions, what: string, variant?: string): Promise<CachedExport & { result?: ModkitResult }> {
  const { file, archiveDir } = await sourceFile(bridge, cacheRoot, source);
  const key = crypto.createHash("sha1").update(archiveDir.toLowerCase()).digest("hex").slice(0, 12);
  const rawDir = path.join(cacheRoot, "raw", variant ? `${key}-${variant}` : key);
  const rel = path.relative(archiveDir, file);
  const out = path.join(rawDir, rel.slice(0, rel.length - path.extname(rel).length) + ext);
  if (stillStands(out, file)) return { file: out, cached: true };
  const stamp = fileStamp(file);
  const r = await bridge.exportFile(file, archiveDir, rawDir, options);
  if (!r.ok || !fs.existsSync(out)) {
    throw new Error(`WolvenKit could not export ${path.basename(file)} to ${what}${r.written.length ? `; it wrote ${r.written.join(", ")}` : ""}`);
  }
  noteSource(out, stamp);
  return { file: out, cached: false, result: r };
}
