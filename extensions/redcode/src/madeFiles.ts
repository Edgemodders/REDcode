// The game files an editor writes into a project (the Startup Editor, the Theme Editor), remembered by their hashes. A file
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
}

export const hashOf = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex");
export const archiveFile = (projectDir: string, gamePath: string): string => path.join(projectDir, "source", "archive", ...gamePath.split("\\"));

const now = (projectDir: string, gamePath: string): string | undefined => {
  try {
    return hashOf(fs.readFileSync(archiveFile(projectDir, gamePath)));
  } catch {
    return undefined;
  }
};

/** The list from an editor's file in the project, as it can be trusted. */
export const cleanMade = (made: unknown): MadeFile[] => (Array.isArray(made) ? (made as MadeFile[]) : []).filter((m) => m && typeof m.hash === "string" && typeof m.path === "string" && safeGamePath(m.path) === m.path).map((m) => ({ path: m.path, hash: m.hash }));

/** Which of these files are in the project and not as the editor left them. */
export const foreignFiles = (projectDir: string, paths: readonly string[], made: readonly MadeFile[]): string[] =>
  [...new Set([...paths, ...made.map((m) => m.path)])].filter((p) => {
    const h = now(projectDir, p);
    return h !== undefined && h !== made.find((m) => m.path === p)?.hash;
  });

/** Writes one file at its game path and remembers it. */
export async function makeFile(projectDir: string, gamePath: string, make: (file: string) => Promise<unknown>): Promise<MadeFile> {
  const file = archiveFile(projectDir, gamePath);
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  await make(file);
  return { path: gamePath, hash: hashOf(await fs.promises.readFile(file)) };
}

/** Deletes files the editor wrote, only while they are as it left them. */
export function removeMade(projectDir: string, made: readonly MadeFile[]): void {
  const root = path.join(projectDir, "source", "archive");
  for (const m of made) {
    const file = archiveFile(projectDir, m.path);
    if (!isInside(file, root) || file === root || now(projectDir, m.path) !== m.hash) continue;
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

/** An editor's own file in the project, never half written. */
export function writeJson(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const part = `${file}.${process.pid}.part`;
  fs.writeFileSync(part, `${JSON.stringify(value, undefined, 2)}\n`);
  fs.renameSync(part, file);
}
