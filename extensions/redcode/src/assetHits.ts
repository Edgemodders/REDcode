// The Game Assets view's search hits and filtered files, as plain data: the words a search takes, the
// folder tree of a list of files, and whether an item hit passes the filter. No VS Code imports, so
// scripts/unit.mjs reaches it (dist/assetHits.js).

import type { ItemEntry } from "./itemSearch";
import type { TreeFilter } from "./treeFilter";
import type { GameFileInfo } from "./types";

const norm = (s: string) => s.toLowerCase().replace(/\//g, "\\");

/** A search's loose words: every word must be in the path, in any order, case not mattering. */
export interface SearchWords {
  query: string;
  words: string[];
  /** The longest word, which REDbridge's archive.search (one plain substring) looks for first. */
  seed: string;
  test(path: string): boolean;
}

/** The words of a search; undefined for an empty one. Partial names are fine: "osp" finds osprey. */
export function searchWords(query: string): SearchWords | undefined {
  const words = query.trim().split(/\s+/).filter(Boolean).map(norm);
  if (!words.length) return undefined;
  const seed = [...words].sort((a, b) => b.length - a.length)[0];
  return { query: query.trim(), words, seed, test: (p) => { const n = norm(p); return words.every((w) => n.includes(w)); } };
}

/** A list of files by folder: lower-case folder path ("" the root) to its subfolders, its files and how many files are under it. */
export type FileIndex = Map<string, { folders: Map<string, string>; files: GameFileInfo[]; count: number }>;

export function indexFiles(files: readonly GameFileInfo[]): FileIndex {
  const index: FileIndex = new Map();
  const entry = (key: string) => {
    let e = index.get(key);
    if (!e) index.set(key, (e = { folders: new Map(), files: [], count: 0 }));
    return e;
  };
  entry("");
  for (const f of files) {
    const parts = f.name.split("\\");
    let key = "";
    entry("").count++;
    for (let i = 0; i < parts.length - 1; i++) {
      const next = key ? `${key}\\${parts[i]}` : parts[i];
      entry(key.toLowerCase()).folders.set(parts[i].toLowerCase(), next);
      entry(next.toLowerCase()).count++;
      key = next;
    }
    entry(key.toLowerCase()).files.push(f);
  }
  return index;
}

export interface FolderRow {
  path: string;
  /** One name, or a chain of single subfolders folded into one row: ep1\weapons\firearms. */
  name: string;
  files: number;
}

/** A folder's rows in an indexed list: its subfolders (single-child chains folded) and its files, each sorted. */
export function folderChildren(index: FileIndex, folderPath: string): { folders: FolderRow[]; files: GameFileInfo[] } {
  const here = index.get(folderPath.toLowerCase());
  if (!here) return { folders: [], files: [] };
  const folders = [...here.folders.values()].sort((a, b) => a.localeCompare(b)).map((p): FolderRow => {
    let at = p;
    let name = p.split("\\").pop()!;
    for (;;) {
      const e = index.get(at.toLowerCase())!;
      if (e.files.length > 0 || e.folders.size !== 1) break;
      at = [...e.folders.values()][0];
      name = `${name}\\${at.split("\\").pop()}`;
    }
    return { path: at, name, files: index.get(at.toLowerCase())!.count };
  });
  return { folders, files: [...here.files].sort((a, b) => a.name.localeCompare(b.name)) };
}

/** Whether an item passes the filter by its in-game name or TweakDB id. */
export function itemNamed(filter: TreeFilter, item: ItemEntry): boolean {
  const name = item.name ?? "";
  return [name, item.id, `${name} ${item.id}`].some((s) => s && filter.test(s));
}

/**
 * Whether an item hit stays under the filter: by its name or id, else by one of its meshes' paths.
 * Undefined when that is not known yet, because its meshes are not read.
 */
export function itemPasses(filter: TreeFilter | undefined, item: ItemEntry, meshPaths?: readonly string[]): boolean | undefined {
  if (!filter || itemNamed(filter, item)) return true;
  if (!meshPaths) return undefined;
  return meshPaths.some((p) => filter.test(p));
}
