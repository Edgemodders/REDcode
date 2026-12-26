// Search and Filter in the side bar views (the owner's rule, 2026-12-20, every EDGE tool; EDGEweb's CLAUDE.md,
// "Search and Filter in the tools' side bar views"): Search decides what is in a view, Filter narrows whatever
// it shows. Both show in full at once on a line above the rows (TreeView.message), with a short word beside the
// view's title (TreeView.description; the owner, 2026-12-26), and an empty list says which of the two emptied it. This file is the part with no VS Code imports, so scripts/unit.mjs can check it, and EDGEanim
// bundles it too: the Filter's word match, the header line, the empty text and the number format. Every side
// bar view of REDcode's and EDGEanim's uses it (Game Assets and Project match paths with treeFilter.ts's
// compileFilter, which adds * and ?).

/** Numbers as every view writes them: 5,000. */
export const num = (n: number): string => n.toLocaleString("en-US");

/** "1 file", "5,000 files". */
export const count = (n: number, word: string): string => `${num(n)} ${word}${n === 1 ? "" : "s"}`;

export interface WordFilter {
  /** What was typed, trimmed, with runs of spaces made one. */
  text: string;
  /** True when every typed word is found in one of the fields, case not mattering. */
  test(...fields: (string | null | undefined)[]): boolean;
}

/** `/` and `\` are the same, so a path matches either way it is typed. */
const norm = (s: string) => s.toLowerCase().replace(/\//g, "\\");

/** A Filter from what was typed: every word required, in any order, each in any field. Undefined for an empty text. */
export function wordFilter(typed: string): WordFilter | undefined {
  const raw = typed.trim().split(/\s+/).filter(Boolean);
  if (raw.length === 0) return undefined;
  const words = raw.map(norm);
  return {
    text: raw.join(" "),
    test: (...fields) => {
      const hay = fields.filter((f): f is string => typeof f === "string" && f.length > 0).map(norm);
      return words.every((w) => hay.some((h) => h.includes(w)));
    },
  };
}

/** What a view is showing: a search's hits, a filter over them or over the whole list, both or neither. */
export interface ViewState {
  /**
   * The search's words; how many things it found (undefined while it still reads, or when it did not run);
   * `held`, how many of the hits the view holds when a cap kept fewer than `found` (the Filter tests only
   * those); and a note for the brackets, such as "the first 5,000 looked through".
   */
  search?: { words: string; found?: number; held?: number; note?: string };
  /**
   * The filter's words, a note for the header such as a cap, and where it looked when that was not
   * everything ('in the first 5,000 paths with "osprey"'), for the empty text.
   */
  filter?: { words: string; note?: string; within?: string };
}

/**
 * The header: 'Search: "<words>" (<n> found)' and 'Filter: "<words>"', joined with " · "; undefined when
 * neither is on. While the count is not known the brackets hold only the note, or "searching".
 */
export function viewHeader(s: ViewState): string | undefined {
  const parts: string[] = [];
  if (s.search) {
    const inside = [s.search.found !== undefined ? `${num(s.search.found)} found` : "", s.search.note ?? ""].filter(Boolean).join("; ");
    parts.push(`Search: "${s.search.words}" (${inside || "searching"})`);
  }
  if (s.filter) parts.push(`Filter: "${s.filter.words}"${s.filter.note ? ` (${s.filter.note})` : ""}`);
  return parts.length ? parts.join(" · ") : undefined;
}

/**
 * The short word beside the view's title: "search", "filter" or "search · filter", after the view's own text when
 * it has one; undefined when there is nothing to say. VS Code cuts it short itself where there is no room.
 */
export function viewWord(s: ViewState, own?: string): string | undefined {
  return [own, s.search ? "search" : "", s.filter ? "filter" : ""].filter(Boolean).join(" · ") || undefined;
}

/**
 * What an empty list says, naming which of the two emptied it; undefined when neither is on, or while the
 * search's count is not known yet.
 */
export function emptyText(s: ViewState): string | undefined {
  if (s.search) {
    const { words, found, held } = s.search;
    if (found === undefined) return undefined;
    if (found === 0) return `The search for "${words}" found nothing.`;
    if (!s.filter) return undefined;
    if (held !== undefined && held < found) return `Nothing matches the filter "${s.filter.words}" in the first ${num(held)} of the ${num(found)} the search for "${words}" found.`;
    return `Nothing matches the filter "${s.filter.words}" among the ${num(found)} the search for "${words}" found.`;
  }
  if (s.filter) return `Nothing matches the filter "${s.filter.words}"${s.filter.within ? ` ${s.filter.within}` : ""}.`;
  return undefined;
}

/** The view's whole message: the header, then the empty text when the list is empty, then the view's own notes. */
export function viewMessage(s: ViewState, opts: { empty?: boolean; notes?: (string | undefined)[] } = {}): string | undefined {
  const parts = [viewHeader(s), opts.empty ? emptyText(s) : undefined, ...(opts.notes ?? [])].filter((p): p is string => !!p);
  return parts.length ? parts.join(" · ") : undefined;
}
