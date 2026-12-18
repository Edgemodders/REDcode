// The game's own animation files as a tree: every .anims in its archives, by folder. No VS Code imports.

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

/** Paths that have every word, whatever its case. */
export function filtered(paths: string[], words: string): string[] {
  const all = words.toLowerCase().split(/\s+/).filter(Boolean);
  return all.length ? paths.filter((p) => all.every((w) => p.toLowerCase().includes(w))) : paths;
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
