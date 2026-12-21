// The filter both trees share (Game Assets and Project): a pattern typed into the Filter input, matched
// against each file's path. No VS Code imports.
//
//   osprey            "osprey" anywhere in the path
//   osprey mesh       both words, in any order
//   *.mesh            a wildcard pattern: * any run of characters, ? one character, over the whole path
//   ep1\weapons\*.xbm a path with wildcards; / and \ are the same
//
// Case does not matter. Below it, the header line and the empty text the side bar views share.

export interface TreeFilter {
  pattern: string;
  test(path: string): boolean;
  /** The longest plain fragment, for a substring search the bridge can do before test() narrows it. */
  seed: string;
}

const norm = (s: string) => s.toLowerCase().replace(/\//g, "\\");

export function compileFilter(pattern: string): TreeFilter | undefined {
  const words = pattern.trim().split(/\s+/).filter(Boolean).map(norm);
  if (words.length === 0) return undefined;
  const tests = words.map((w) => {
    if (!/[*?]/.test(w)) return (p: string) => p.includes(w);
    // A wildcard word matches anywhere unless it is anchored by the path itself: "*.mesh" ends with .mesh.
    const body = w.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
    const re = new RegExp(`${w.startsWith("*") ? "" : "(^|\\\\)"}${body}${w.endsWith("*") ? "" : "$"}`);
    return (p: string) => re.test(p);
  });
  const fragments = words.flatMap((w) => w.split(/[*?]+/)).filter((f) => f.length > 0);
  const seed = fragments.sort((a, b) => b.length - a.length)[0] ?? "";
  return { pattern: pattern.trim(), seed, test: (p: string) => { const n = norm(p); return tests.every((t) => t(n)); } };
}

// ---- the header and the empty text every side bar view shares ---------------------------------
//
// The owner's rule of 2026-12-20 (EDGEweb's CLAUDE.md, "Search and Filter in the tools' side bar views"):
// Search decides what is in a view, Filter narrows what it shows. Both show at once in the view's
// header (TreeView.message), and an empty list says which of the two emptied it.

/** A view's search and filter, as its header and empty text name them. */
export interface ViewState {
  /**
   * The search's words, how many things it found (undefined while it is still reading, or when it did not
   * run), and a note such as "the first 5,000 looked through".
   */
  search?: { words: string; found?: number; note?: string };
  /**
   * The filter's words, a note such as a cap, and where it looked when that was not everything
   * ("in the first 5,000 paths with "osprey""), for the empty text.
   */
  filter?: { words: string; note?: string; within?: string };
}

/**
 * The header line: 'Search: "<words>" (<n> found)' and/or 'Filter: "<words>"', joined with " · "; undefined
 * when neither is on. While the count is not known the brackets hold only the note, or "searching".
 */
export function viewHeader(s: ViewState): string | undefined {
  const parts: string[] = [];
  if (s.search) {
    const inside = [s.search.found !== undefined ? `${s.search.found.toLocaleString()} found` : "", s.search.note ?? ""].filter(Boolean).join("; ");
    parts.push(`Search: "${s.search.words}" (${inside || "searching"})`);
  }
  if (s.filter) parts.push(`Filter: "${s.filter.words}"${s.filter.note ? ` (${s.filter.note})` : ""}`);
  return parts.length ? parts.join(" · ") : undefined;
}

/** A header and a view's own message (other messages stay, after these), as one TreeView.message. */
export function joinMessage(header: string | undefined, own?: string): string | undefined {
  return [header, own].filter(Boolean).join(" · ") || undefined;
}

/**
 * The text for an empty list, naming which of the two emptied it; undefined when neither is on, or while
 * the search's count is not known yet.
 */
export function emptyText(s: ViewState): string | undefined {
  if (s.search) {
    if (s.search.found === undefined) return undefined;
    if (s.search.found === 0) return `The search for "${s.search.words}" found nothing.`;
    if (s.filter) return `The search for "${s.search.words}" found ${s.search.found.toLocaleString()}, and none matches the filter "${s.filter.words}".`;
    return undefined;
  }
  if (s.filter) return `Nothing matches the filter "${s.filter.words}"${s.filter.within ? ` ${s.filter.within}` : ""}.`;
  return undefined;
}
