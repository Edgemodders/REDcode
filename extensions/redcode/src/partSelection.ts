// The 3D view's one selection (REDcode issue #64), shared by the rows of the opening tool's section, the Submeshes list
// and the parts on the model. The choice is kept as what the modder clicked, and what it marks is worked out when it
// is drawn: so it lasts when a row's material, the appearance or the level of detail changes. No VS Code imports.

/** What was clicked: a row of the tool's section, or a submesh (its row or the part itself). */
export type PartChoice = { row: string } | { submesh: number } | null;
export interface ChoiceRow {
  id: string;
  material?: string;
}
export interface ChoicePart {
  submesh: number;
  material: string;
}
export interface Chosen {
  rows: string[];
  submeshes: number[];
}

/** What a choice marks among the section's rows and the submeshes of the level shown. */
export function chosen(choice: PartChoice, rows: ChoiceRow[], parts: ChoicePart[]): Chosen {
  if (!choice) return { rows: [], submeshes: [] };
  if ("row" in choice) {
    const row = rows.find((r) => r.id === choice.row);
    if (!row) return { rows: [], submeshes: [] };
    return { rows: [row.id], submeshes: row.material ? parts.filter((p) => p.material === row.material).map((p) => p.submesh) : [] };
  }
  const part = parts.find((p) => p.submesh === choice.submesh);
  if (!part) return { rows: [], submeshes: [] };
  return { rows: rows.filter((r) => r.material === part.material).map((r) => r.id), submeshes: [part.submesh] };
}

/** The choice after a click: the clicked thing, or nothing when that would mark just what is marked already. */
export function choose(now: PartChoice, clicked: PartChoice, rows: ChoiceRow[], parts: ChoicePart[]): PartChoice {
  if (!now || !clicked) return clicked;
  return JSON.stringify(chosen(now, rows, parts)) === JSON.stringify(chosen(clicked, rows, parts)) ? null : clicked;
}

/**
 * The start all these names share, up to a separator, to leave out where every row would be cut to the same text
 * ("neon_box_front", "neon_box_back": "neon_box_"). Empty when they share none, or when there is one name only.
 */
export function sharedStart(names: string[]): string {
  const all = [...new Set(names)];
  if (all.length < 2) return "";
  let n = 0;
  while (all.every((s) => n < s.length && s[n] === all[0][n])) n++;
  while (n > 0 && !/[\s_.\-/\\]/.test(all[0][n - 1])) n--;
  // A name that is no more than the start would be left with nothing.
  return all.some((s) => s.length === n) ? "" : all[0].slice(0, n);
}

/** The place in a list that a key moves to, from the marked one (-1 for none); undefined for any other key. */
export function step(key: string, at: number, count: number): number | undefined {
  if (!count) return undefined;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === "ArrowDown") return Math.min(count - 1, at + 1);
  if (key === "ArrowUp") return at < 0 ? count - 1 : Math.max(0, at - 1);
  return undefined;
}
