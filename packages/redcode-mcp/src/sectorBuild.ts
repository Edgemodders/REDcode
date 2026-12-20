// What sector_build may send an older REDbridge (REDcode issue #53). REDbridge 0.24.0 drops some of what 0.25.0 takes
// without an error: a removal of two copies of a fence takes the whole fence out, a mesh asked for with collision has
// none, and changes are ignored. So a call that needs 0.25.0 is refused, with why, before anything is written.

import * as fs from "node:fs";

/** The first REDbridge whose sector.build knows changes, single copies and actors, and props.collision. */
export const SectorBuildVersion = "0.25.0";

type Any = Record<string, unknown>;
const list = (v: unknown): Any[] => (Array.isArray(v) ? v.filter((x): x is Any => !!x && typeof x === "object") : []);
const given = (v: unknown) => v !== undefined && v !== null && v !== false && !(Array.isArray(v) && !v.length);

/** a < b, by the numbers of x.y.z. */
export function olderThan(a: string, b: string): boolean {
  const n = (v: string) => v.split(/[-+]/)[0].split(".").map((x) => Number(x) || 0);
  const [x, y] = [n(a), n(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0);
  return false;
}

/** What in this call an older REDbridge would drop in silence, in words; empty when it knows all of it. */
export function droppedByOlder(a: { scene?: unknown; sceneFile?: string; removals?: unknown; changes?: unknown }): string[] {
  const out: string[] = [];
  if (given(a.changes)) out.push("changes (they would be ignored)");
  const removals = list(a.removals);
  if (removals.some((r) => given(r.instances))) out.push("a removal's instances (the whole entry, every copy, would be removed)");
  if (removals.some((r) => given(r.actors))) out.push("a removal's actors (the whole collision node would be removed)");
  let scene = a.scene;
  if (!scene && a.sceneFile) {
    try {
      scene = JSON.parse(fs.readFileSync(a.sceneFile, "utf8").replace(/^\uFEFF/, ""));
    } catch {
      // REDbridge says what is wrong with the file
    }
  }
  const objects = list((scene as Any | undefined)?.objects);
  const solid = objects.filter((o) => given((o.props as Any | undefined)?.collision)).map((o) => String(o.id ?? "?"));
  if (solid.length) out.push(`props.collision on ${solid.slice(0, 5).join(", ")}${solid.length > 5 ? ` and ${solid.length - 5} more` : ""} (baked with no collision)`);
  return out;
}
