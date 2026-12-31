// The game's style files (.inkstyle), read through REDbridge: names such as "MenuButton.textColor" with a value for each
// state, often a pointer to another name in a file it imports. For the editors that draw as the game does. No VS Code imports.

import { chunk, gameJson, str, type InkCall } from "./inkArt";
import { plain } from "./inkLayout";
import type { Rgba } from "./inkTypes";

type Json = Record<string, unknown>;
/** Every name with its values by state, not looked up yet. */
export type RawStyle = Record<string, Record<string, unknown>>;
export type StyleValue = Rgba | number | string;

/** A style file with the ones it imports. */
export async function readRawStyle(call: InkCall, file: string): Promise<RawStyle> {
  const raw: RawStyle = {}, seen = new Set<string>();
  const add = async (f: string) => {
    if (seen.has(f) || !f || /^\d+$/.test(f)) return;
    seen.add(f);
    const root = chunk(await gameJson(call, f));
    for (const s of (root.styles as Json[] | undefined) ?? []) {
      for (const p of (s.properties as Json[] | undefined) ?? []) {
        const states = (raw[str(p.propertyPath)] ??= {});
        // The file asked for comes first, so it wins over what it imports.
        const state = str(s.state);
        if (!(state in states)) states[state] = (p.value as Json | undefined)?.Value;
      }
    }
    for (const i of (root.styleImports as Json[] | undefined) ?? []) await add(str(i.DepotPath));
  };
  await add(file);
  return raw;
}

const pointsAt = (v: unknown): string | undefined => (v && typeof v === "object" && "referencedPath" in v ? str((v as Json).referencedPath) : undefined);

/** A value without its pointers. */
export function styleValue(raw: RawStyle, v: unknown, depth = 0): StyleValue | undefined {
  if (typeof v === "number" || typeof v === "string") return v;
  if (!v || typeof v !== "object") return undefined;
  const j = v as Json, at = pointsAt(j);
  if (at !== undefined) return depth > 8 ? undefined : styleValue(raw, raw[at]?.Default, depth + 1);
  if ("Red" in j) return [Number(j.Red), Number(j.Green), Number(j.Blue), Number(j.Alpha ?? 1)];
  const p = plain(j);
  return typeof p === "string" || typeof p === "number" ? p : undefined;
}

/** The last name of a chain of pointers that `known` has, such as "MainColors.Red" for "MenuButton.textColor". */
export function styleName(raw: RawStyle, name: string, state: string, known: (name: string) => boolean): string | undefined {
  for (let i = 0, at: string | undefined = name, now = state; at && i < 9; i++) {
    if (known(at)) return at;
    const states: Record<string, unknown> | undefined = raw[at];
    at = pointsAt(states?.[now] ?? states?.Default);
    now = "Default";
  }
  return undefined;
}
