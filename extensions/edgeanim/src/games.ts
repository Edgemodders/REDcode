// The game's own animation files as a tree: every .anims in its archives, by folder; and the Filter every view of
// EDGEanim's has. No VS Code imports.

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

// ---- Filter and Search in the side bar views (the owner's rule of 2026-12-20, every EDGE tool) ----
// Filter narrows what a view shows, in place: every typed word, case not mattering, found in an item's path or name.
// Search decides what is in a view (EDGEanim has none yet). Both show in the view's header, and an empty list says
// which of the two emptied it.

/** The words typed, in lower case. */
export const wordsOf = (typed: string): string[] => typed.toLowerCase().split(/\s+/).filter(Boolean);

/** Whether every typed word is in one of the texts (a path, a name, who it is for); true when nothing is typed. */
export function hasWords(texts: string | (string | undefined)[], typed: string): boolean {
  const all = (Array.isArray(texts) ? texts : [texts]).filter((t): t is string => !!t).map((t) => t.toLowerCase());
  return wordsOf(typed).every((w) => all.some((t) => t.includes(w)));
}

/** Paths that have every word, whatever its case. */
export function filtered(paths: string[], words: string): string[] {
  return wordsOf(words).length ? paths.filter((p) => hasWords(p, words)) : paths;
}

/** What a view has on: the search's words and how many it found, and the filter's words. Empty words are off. */
export interface ViewState {
  search?: string;
  found?: number;
  filter?: string;
}

const count = (n: number) => n.toLocaleString("en-US");

/** The view's header: 'Search: "<words>" (<n> found)' and 'Filter: "<words>"', joined; undefined when neither is on. */
export function viewHeader(s: ViewState): string | undefined {
  const parts = [s.search ? `Search: "${s.search}" (${count(s.found ?? 0)} found)` : "", s.filter ? `Filter: "${s.filter}"` : ""].filter(Boolean);
  return parts.length ? parts.join(" · ") : undefined;
}

/** What an empty list says: which of the two emptied it. Undefined when neither is on. */
export function emptyText(s: ViewState): string | undefined {
  if (s.search && !s.found) return `The search for "${s.search}" found nothing.`;
  if (s.search && s.filter) return `The search for "${s.search}" found ${count(s.found ?? 0)}, and none matches the filter "${s.filter}".`;
  if (s.filter) return `Nothing matches the filter "${s.filter}".`;
  return undefined;
}

/** The view's message: the empty text when nothing shows, else the header. */
export const viewMessage = (s: ViewState, shown: number): string | undefined => (shown ? viewHeader(s) : emptyText(s) ?? viewHeader(s));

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
