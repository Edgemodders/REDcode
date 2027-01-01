// The game files an editor writes into a project (the Startup, Theme and Ad Editors), remembered by their hashes. A file
// that is not as the editor left it is somebody's own work: it is named, and neither written over nor deleted without a yes.
// No VS Code imports.

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { isInside, safeGamePath } from "./library";

export interface MadeFile {
  /** Its game path. */
  path: string;
  hash: string;
  /** Beside the archive: a loose file, such as a TweakXL one, under source/resources, whose path is then from the game's folder; or a REDmod sound. */
  in?: "resources" | "customSounds";
}
export type MadePlace = Pick<MadeFile, "path" | "in">;

export const hashOf = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex");
const rootOf = (projectDir: string, m: MadePlace): string => path.join(projectDir, "source", m.in ?? "archive");
const fileOf = (projectDir: string, m: MadePlace): string => path.join(rootOf(projectDir, m), ...m.path.split("\\"));
export const archiveFile = (projectDir: string, gamePath: string): string => fileOf(projectDir, { path: gamePath });
const same = (a: MadePlace, b: MadePlace): boolean => a.path === b.path && a.in === b.in;

const now = (projectDir: string, m: MadePlace): string | undefined => {
  try {
    return hashOf(fs.readFileSync(fileOf(projectDir, m)));
  } catch {
    return undefined;
  }
};

/** The list from an editor's file in the project, as it can be trusted. */
export const cleanMade = (made: unknown): MadeFile[] => (Array.isArray(made) ? (made as MadeFile[]) : []).filter((m) => m && typeof m.hash === "string" && typeof m.path === "string" && safeGamePath(m.path) === m.path).map((m) => ({ path: m.path, hash: m.hash, ...(m.in === "resources" || m.in === "customSounds" ? { in: m.in } : {}) }));

/** Which of these files are in the project and not as the editor left them. */
export const foreignFiles = (projectDir: string, paths: readonly (string | MadePlace)[], made: readonly MadeFile[]): string[] => {
  const all: MadePlace[] = [];
  for (const m of [...paths.map((p) => (typeof p === "string" ? { path: p } : p)), ...made]) if (!all.some((x) => same(x, m))) all.push(m);
  return all
    .filter((p) => {
      const h = now(projectDir, p);
      return h !== undefined && h !== made.find((m) => same(m, p))?.hash;
    })
    .map((m) => m.path);
};

/**
 * How what Apply wrote stands against the project now. `written`: the settings are still the ones it wrote. They are in the
 * project only while its files are there too: the settings may have been copied from another project, or a file deleted.
 * `updated`: the game was updated since, and files made from its older ones must be made again.
 */
export function standsNow(projectDir: string, written: boolean, setup: { made: readonly MadeFile[]; game?: string }, build?: string): { applied: boolean; updated?: true } {
  const updated = setup.made.length > 0 && !!setup.game && !!build && setup.game !== build;
  return { applied: written && !updated && setup.made.every((m) => fs.existsSync(fileOf(projectDir, m))), ...(updated ? { updated: true } : {}) };
}

/** Writes one file at its game path and remembers it. */
export async function makeFile(projectDir: string, place: string | MadePlace, make: (file: string) => Promise<unknown>): Promise<MadeFile> {
  const at: MadePlace = typeof place === "string" ? { path: place } : place, file = fileOf(projectDir, at);
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  await make(file);
  return { ...at, hash: hashOf(await fs.promises.readFile(file)) };
}

/** Deletes files the editor wrote, only while they are as it left them. */
export function removeMade(projectDir: string, made: readonly MadeFile[]): void {
  for (const m of made) {
    const root = rootOf(projectDir, m), file = fileOf(projectDir, m);
    if (!isInside(file, root) || file === root || now(projectDir, m) !== m.hash) continue;
    fs.unlinkSync(file);
    // The folders that are empty now go too: rmdir takes no folder with something in it.
    for (let dir = path.dirname(file); dir !== root && isInside(dir, root); dir = path.dirname(dir)) {
      try {
        fs.rmdirSync(dir);
      } catch {
        break;
      }
    }
  }
}

/** What the last Apply wrote and this one did not need. */
export const leftOver = (before: readonly MadeFile[], after: readonly MadeFile[]): MadeFile[] => before.filter((m) => !after.some((x) => same(x, m)));

/** An editor's own file in the project, never half written. */
export function writeJson(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const part = `${file}.${process.pid}.part`;
  fs.writeFileSync(part, `${JSON.stringify(value, undefined, 2)}\n`);
  fs.renameSync(part, file);
}
