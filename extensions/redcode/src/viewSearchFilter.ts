// Search and Filter in the side bar views (the owner's rule, 2026-12-20, every EDGE tool): Search decides
// what is in a view, Filter narrows whatever it shows. This file is the part with no VS Code imports, so
// scripts/unit.mjs can check it: the Filter's matching, the header line both states show in, and the text
// an empty list shows. Used by the TweakDB, LocKeys and Library views.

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
  /** `held`: how many of the hits the view holds, when a cap kept fewer than `found`; the Filter tests only those. */
  search?: { words: string; found: number; held?: number };
  filter?: string;
}

/** The header: 'Search: "<words>" (<n> found)' and 'Filter: "<words>"', joined with " · "; undefined when neither is on. */
export function viewHeader(s: ViewState): string | undefined {
  const parts: string[] = [];
  if (s.search) parts.push(`Search: "${s.search.words}" (${s.search.found.toLocaleString("en-US")} found)`);
  if (s.filter) parts.push(`Filter: "${s.filter}"`);
  return parts.length ? parts.join(" · ") : undefined;
}

/** What an empty list says, naming which of the two emptied it; undefined when neither is on. */
export function emptyText(s: ViewState): string | undefined {
  if (s.search && s.search.found === 0) return `The search for "${s.search.words}" found nothing.`;
  const n = (v: number) => v.toLocaleString("en-US");
  if (s.search && s.filter && s.search.held !== undefined && s.search.held < s.search.found)
    return `The search for "${s.search.words}" found ${n(s.search.found)}, and none of the first ${n(s.search.held)} matches the filter "${s.filter}".`;
  if (s.search && s.filter) return `The search for "${s.search.words}" found ${n(s.search.found)}, and none matches the filter "${s.filter}".`;
  if (s.filter) return `Nothing matches the filter "${s.filter}".`;
  return undefined;
}

/** The view's whole message: the header, then the empty text when the list is empty, then the view's own notes. */
export function viewMessage(s: ViewState, opts: { empty?: boolean; notes?: (string | undefined)[] } = {}): string | undefined {
  const parts = [viewHeader(s), opts.empty ? emptyText(s) : undefined, ...(opts.notes ?? [])].filter((p): p is string => !!p);
  return parts.length ? parts.join(" · ") : undefined;
}
