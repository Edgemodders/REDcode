// Every copy of a file across the world (REDcode's docs/design/sector-overlaps.md, W3): where a mesh, or any other
// file a sector places, stands in every sector of the game, from the world index, with a project's own sectors in
// place of the game's.
import type { Bridge, SectorItem, SectorRef, ThingRole } from "./host";
import { roleOf } from "./host";
import type { Copy, WorldIndex } from "./worldIndex";

/** One sector's copies of the file. */
export interface SectorCopies {
  sector: string;
  /** exterior, interior, quest, navigation or alwaysLoaded, as the index says; undefined for a sector only the project has. */
  kind?: string;
  level?: number;
  /** Read from the project's own copy of the sector, not the game's. */
  own?: boolean;
  /** The node data entries that place it. */
  things: Copy[];
  /** Every place it stands in here: an instanced mesh's group counts each of its copies. */
  count: number;
  /** Metres from the thing the search was asked on to the nearest copy here (from). */
  distance?: number;
  /** That nearest copy's name in the sector view (copyNames). */
  nearest?: number | string;
}

export interface CopiesFound {
  resource: string;
  /** Nearest first when the search was asked on a thing (from), else the sector with the most copies first. */
  sectors: SectorCopies[];
  /** Copies and entries in all. */
  count: number;
  things: number;
  /** Copies by role: a proxy is the far-away stand-in, a helper is not drawn. */
  roles: Partial<Record<ThingRole, number>>;
  /** The game's sectors looked in, and how many it has: fewer when the index is partial. Without an index both are 0. */
  read: number;
  total: number;
  /** The project's sectors that could not be read; the game's copy of one stands in the answer. */
  failed: { sector: string; why: string }[];
}

export interface CopiesOptions {
  /** The file's game path: a mesh, or an entity, a decal's material, a particle. */
  resource: string;
  /** The open world index (openWorldIndex; run prepareCopies once before). Without one only own is searched. */
  index?: WorldIndex;
  /** The project's own sectors, with root: each is read through REDbridge now, and stands in place of the game's. */
  own?: SectorRef[];
  /** The thing the search is asked on, for each sector's distance; copy for one copy of an instanced mesh. */
  from?: { sector: string; entry: number; copy?: number };
  /** In place of from: a place in the world, game axes (Z up). */
  near?: number[];
}

const same = (a: string) => a.replace(/\//g, "\\").toLowerCase();
const finite = (p: number[]) => p.length === 3 && p.every(Number.isFinite);

/** A sector's copies of a file, from what REDbridge's sector.nodes answers. */
export function copiesIn(sector: string, items: SectorItem[], resource: string): Copy[] {
  const want = same(resource);
  return items
    .filter((it) => it.resource && same(it.resource) === want)
    .map((it) => ({
      sector,
      entry: it.index,
      class: it.kind,
      role: roleOf(it.kind, it.hide?.near === 0),
      ...(it.instances?.length ? { group: true } : {}),
      places: it.instances?.length ? it.instances.map((c) => c.position.slice(0, 3)) : [it.transform.position.slice(0, 3)].filter(finite),
    }));
}

/** Where a file stands across the world. */
export async function findCopies(bridge: Bridge, o: CopiesOptions): Promise<CopiesFound> {
  const by = new Map<string, SectorCopies>();
  const add = (c: Copy, own?: boolean) => {
    const key = same(c.sector);
    let s = by.get(key);
    if (!s) {
      const known = o.index?.sectorOf(c.sector);
      by.set(key, (s = { sector: known?.path ?? c.sector, ...(known ? { kind: known.kind, level: known.level } : {}), ...(own ? { own } : {}), things: [], count: 0 }));
    }
    s.things.push(c);
    // One with no place it can be read at is still one.
    s.count += Math.max(1, c.places.length);
  };
  // The project's sectors first: the ones that read take the game's place, also when they no longer hold the file.
  const failed: CopiesFound["failed"] = [];
  const replaced = new Set<string>();
  for (const ref of o.own ?? []) {
    try {
      const r = await bridge.request<{ items: SectorItem[] }>("sector.nodes", { path: ref.path, ...(ref.archive ? { archive: ref.archive } : {}), ...(ref.root ? { root: ref.root } : {}) });
      replaced.add(same(ref.path));
      for (const c of copiesIn(ref.path, r.items ?? [], o.resource)) add(c, true);
    } catch (e) {
      failed.push({ sector: ref.path, why: e instanceof Error ? e.message : String(e) });
    }
  }
  for (const c of o.index?.copiesOf(o.resource) ?? []) if (!replaced.has(same(c.sector))) add(c);

  const asked = o.from ? by.get(same(o.from.sector))?.things.find((t) => t.entry === o.from!.entry) : undefined;
  const near = o.near ?? asked?.places[o.from?.copy ?? 0];
  const sectors = [...by.values()];
  const roles: CopiesFound["roles"] = {};
  for (const s of sectors) {
    for (const t of s.things) roles[t.role] = (roles[t.role] ?? 0) + Math.max(1, t.places.length);
    if (!near) continue;
    let best = Infinity;
    for (const t of s.things)
      t.places.forEach((p, i) => {
        const d = (p[0] - near[0]) ** 2 + (p[1] - near[1]) ** 2 + (p[2] - near[2]) ** 2;
        if (d >= best) return;
        best = d;
        s.nearest = t.group ? `${t.entry}.${i}` : t.entry;
      });
    if (best < Infinity) s.distance = Math.sqrt(best);
  }
  // The sector asked in comes first, whatever another's copy at the same place says.
  const here = o.from ? same(o.from.sector) : "";
  sectors.sort((a, b) =>
    near ? Number(same(b.sector) === here) - Number(same(a.sector) === here) || (a.distance ?? Infinity) - (b.distance ?? Infinity) || a.sector.localeCompare(b.sector) : b.count - a.count || a.sector.localeCompare(b.sector),
  );
  return {
    resource: o.resource,
    sectors,
    count: sectors.reduce((n, s) => n + s.count, 0),
    things: sectors.reduce((n, s) => n + s.things.length, 0),
    roles,
    read: o.index?.status.read ?? 0,
    total: o.index?.status.sectors ?? 0,
    failed,
  };
}

/** The names of a sector's copies in the sector view, the nearest first: 12, or "12.0" to "12.7" for an instanced mesh's group. */
export function copyNames(s: SectorCopies): (number | string)[] {
  const all = s.things.flatMap((t): (number | string)[] => (t.group ? t.places.map((_, i) => `${t.entry}.${i}`) : [t.entry]));
  return s.nearest === undefined ? all : [s.nearest, ...all.filter((n) => n !== s.nearest)];
}
