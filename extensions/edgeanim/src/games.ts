// The game's own animation files as a tree: every .anims in its archives, by folder; and the Filter every view of
// EDGEanim's has. No VS Code imports.

import { wordFilter } from "../../redcode/src/viewSearchFilter";

export interface Folder {
  kind: "folder";
  /** Its whole path, and what shows: folders that hold one folder and nothing else are drawn as one. */
  path: string;
  label: string;
  folders: Folder[];
  files: GameFile[];
  /** Files in it, all the way down. */
  count: number;
}
export interface GameFile {
  kind: "file";
  path: string;
  label: string;
}

/** Every .anims path in the game, asked of REDbridge a page at a time. */
export async function gameAnims(bridge: { request<T>(method: string, params?: Record<string, unknown>): Promise<T> }): Promise<string[]> {
  const found = new Set<string>();
  for (let offset = 0; ; offset += 5000) {
    const r = await bridge.request<{ total: number; items: { name: string }[] }>("archive.list", { extension: ".anims", offset, limit: 5000 });
    for (const i of r.items) found.add(i.name);
    if (offset + 5000 >= r.total || !r.items.length) break;
  }
  return [...found].sort();
}

// ---- Filter in the side bar views (the owner's rule of 2026-12-20, every EDGE tool) ----
// Filter narrows what a view shows, in place: every typed word, case not mattering, found in an item's path or name.
// Search decides what is in a view (EDGEanim has none yet). The matching, the header and the empty text are REDcode's
// src/viewSearchFilter.ts, bundled in at build time, so every EDGE view words them the same.

export { emptyText, viewHeader, viewMessage, type ViewState } from "../../redcode/src/viewSearchFilter";

/** The words typed, in lower case. */
export const wordsOf = (typed: string): string[] => typed.toLowerCase().split(/\s+/).filter(Boolean);

/** Whether every typed word is in one of the texts (a path, a name, who it is for); true when nothing is typed. */
export function hasWords(texts: string | (string | undefined)[], typed: string): boolean {
  const f = wordFilter(typed);
  return !f || f.test(...(Array.isArray(texts) ? texts : [texts]));
}

/** Paths that have every word, whatever its case. */
export function filtered(paths: string[], words: string): string[] {
  const f = wordFilter(words);
  return f ? paths.filter((p) => f.test(p)) : paths;
}

export function treeOf(paths: string[]): Folder {
  const root: Folder = { kind: "folder", path: "", label: "", folders: [], files: [], count: 0 };
  const byPath = new Map<string, Folder>([["", root]]);
  const folder = (p: string): Folder => {
    const known = byPath.get(p);
    if (known) return known;
    const cut = p.lastIndexOf("\\");
    const f: Folder = { kind: "folder", path: p, label: p.slice(cut + 1), folders: [], files: [], count: 0 };
    byPath.set(p, f);
    folder(cut < 0 ? "" : p.slice(0, cut)).folders.push(f);
    return f;
  };
  for (const p of paths) {
    const cut = p.lastIndexOf("\\");
    folder(cut < 0 ? "" : p.slice(0, cut)).files.push({ kind: "file", path: p, label: p.slice(cut + 1).replace(/\.anims$/i, "") });
  }
  const tidy = (f: Folder): Folder => {
    f.folders = f.folders.map((x) => {
      let y = tidy(x);
      while (!y.files.length && y.folders.length === 1) y = { ...y.folders[0], label: `${y.label}\\${y.folders[0].label}` };
      return y;
    });
    f.folders.sort((a, b) => a.label.localeCompare(b.label));
    f.files.sort((a, b) => a.label.localeCompare(b.label));
    f.count = f.files.length + f.folders.reduce((n, x) => n + x.count, 0);
    return f;
  };
  return tidy(root);
}
