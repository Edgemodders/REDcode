// A project's copy of a game sector against the game's own (docs/design/sector-tools.md, Old sector copies): whether
// the copy was made from another build of the game, and what it holds that the game's does not. No VS Code imports, so
// scripts/unit.mjs runs it.
//
// A game update can rebuild a sector with the same things in another order (2.51 did it to exterior_-6_4_0_2), and
// every entry number after that point then means another thing. Edits never reorder a sector, they change or take out
// entries, so the same things in another order is the sign of an old copy.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

/** An entry as REDbridge's sector.nodes lists it. */
export interface SectorItem {
  index: number;
  kind: string;
  resource?: string | null;
  transform: { position: number[]; rotation?: number[]; scale?: number[] };
}

/**
 * True when things both copies have stand in another order. keys: each copy's things by what they are, in the order of
 * their entries. Entries taken out or added leave the order of the rest as it was.
 */
export function reordered(game: string[], own: string[]): boolean {
  const places = new Map<string, number[]>();
  game.forEach((k, i) => {
    const at = places.get(k);
    if (at) at.push(i);
    else places.set(k, [i]);
  });
  // Only things that are there once in each copy: which of two equal things is which cannot be told.
  const times = new Map<string, number>();
  for (const k of own) times.set(k, (times.get(k) ?? 0) + 1);
  let last = -1;
  for (const k of own) {
    const at = places.get(k);
    if (at?.length !== 1 || times.get(k) !== 1) continue;
    if (at[0] < last) return true;
    last = at[0];
  }
  return false;
}

/** What an entry is, as sector.nodes gives it: its kind, resource and place, to the centimetre. */
export function itemKey(i: SectorItem): string {
  const n = (v: number[] | undefined) => (v ?? []).map((x) => Math.round(x * 100) / 100 + 0).join(",");
  return `${i.kind}|${(i.resource ?? "").toLowerCase()}|${n(i.transform.position)}|${n(i.transform.scale)}`;
}

/** The copy was made from another build of the game: the same things, in another order. */
export const madeFromAnotherBuild = (game: SectorItem[], own: SectorItem[]): boolean => reordered(game.map(itemKey), own.map(itemKey));

export interface SectorThing {
  entry: number;
  /** Everything the entry is, as a hash: its own fields and its node's. */
  key: string;
  label: string;
}

export interface CopyDifferences {
  /** In the project's copy and not in the game's: the modder's edits, or things the game changed since. */
  onlyOwn: SectorThing[];
  onlyGame: SectorThing[];
  /** Things of both copies that have another number in the game's. */
  moved: number;
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * Fields that say where a thing is in the file or in the cook's memory, not what it is: patchedNode is a pointer
 * written by the cook, different in every build.
 */
const Bookkeeping = new Set(["HandleId", "HandleRefId", "BufferId", "patchedNode", "nodeIdx", "instanceIndex"]);

/** A value as text, without the bookkeeping. */
function plain(v: unknown): string {
  return JSON.stringify(v, (k, x: unknown) => (Bookkeeping.has(k) ? undefined : x)) ?? "";
}
const hash = (s: string) => crypto.createHash("sha1").update(s).digest("hex");

/** The first resource path a node names, for its label. */
function resourceOf(node: unknown): string {
  const m = /"\$type":"ResourcePath","\$storage":"string","\$value":"((?:[^"\\]|\\.)+)"/.exec(JSON.stringify(node) ?? "");
  return m ? (JSON.parse(`"${m[1]}"`) as string).split("\\").pop() ?? "" : "";
}

/** Every entry of a sector, from its CR2W JSON, by what it is. */
export function sectorThings(json: unknown): SectorThing[] {
  const root = ((json as { Data?: { RootChunk?: Json } })?.Data?.RootChunk ?? json) as Json;
  const nodes = (Array.isArray(root.nodes) ? root.nodes : []) as Json[];
  const table = (isObject(root.nodeData) ? root.nodeData.Data : root.nodeData) as Json[] | undefined;
  if (!Array.isArray(table)) throw new Error("This sector has no node data to compare");
  // A cooked node holds many things in one buffer, and an entry names its own by instanceIndex: the rest of the buffer
  // is other entries' business, and its order is the file's.
  const read = new Map<number, { shared: string; inner?: string[]; innerLabels?: string[]; type: string; label: string }>();
  const nodeOf = (n: number) => {
    let r = read.get(n);
    if (r) return r;
    const data = (nodes[n]?.Data ?? {}) as Json;
    const buffer = isObject(data.buffer) ? (data.buffer.Data as Json | undefined) : undefined;
    const inner = isObject(buffer) && Array.isArray(buffer.InnerNodes) ? (buffer.InnerNodes as unknown[]) : undefined;
    const type = String(data.$type ?? "node");
    r = inner
      ? { shared: hash(plain({ ...data, buffer: null })), inner: inner.map((x) => hash(plain(x))), innerLabels: inner.map(resourceOf), type, label: "" }
      : { shared: hash(plain(data)), type, label: resourceOf(data) };
    read.set(n, r);
    return r;
  };
  return table.map((e, entry) => {
    const node = nodeOf(Number(e.nodeIdx ?? e.NodeIndex ?? -1));
    const at = Number(e.instanceIndex ?? -1);
    const inner = node.inner && at >= 0 && at < node.inner.length ? node.inner[at] : node.inner ? hash(node.inner.join()) : "";
    const label = node.inner && at >= 0 && at < node.inner.length ? node.innerLabels![at] : node.label;
    return { entry, key: hash(`${plain(e)}|${node.shared}|${inner}`), label: `${node.type}${label ? ` ${label}` : ""}` };
  });
}

/** What each copy holds that the other does not, and how many shared things have another number. */
export function compareCopies(game: SectorThing[], own: SectorThing[]): CopyDifferences {
  const left = new Map<string, SectorThing[]>();
  for (const t of game) {
    const same = left.get(t.key);
    if (same) same.push(t);
    else left.set(t.key, [t]);
  }
  const onlyOwn: SectorThing[] = [];
  let moved = 0;
  for (const t of own) {
    const match = left.get(t.key)?.shift();
    if (!match) onlyOwn.push(t);
    else if (match.entry !== t.entry) moved++;
  }
  return { onlyOwn, onlyGame: [...left.values()].flat().sort((a, b) => a.entry - b.entry), moved };
}

/** A project's sectors, as game paths, from its source/archive. */
export function sectorsIn(archiveRoot: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.streamingsector$/i.test(e.name)) out.push(path.relative(archiveRoot, full).split(path.sep).join("\\"));
    }
  };
  walk(archiveRoot);
  return out.sort();
}

/** Where a replaced copy is kept: .redcode/backup/sectors in the project, named by the time, so none is written over. */
export function backupFor(projectDir: string, file: string, now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  return path.join(projectDir, ".redcode", "backup", "sectors", `${path.basename(file, path.extname(file))}.${stamp}${path.extname(file)}`);
}

/** The differences as a text to read before choosing. */
export function differencesText(sector: string, project: string, d: CopyDifferences): string {
  const list = (things: SectorThing[]) => (things.length ? things.map((t) => `  #${t.entry}  ${t.label}`).join("\n") : "  none");
  return [
    `${sector}`,
    `The copy in ${project}, against the game's sector as it is now`,
    "",
    `${d.moved.toLocaleString()} things are the same and have another entry number in the game's.`,
    "",
    `Only in ${project}'s copy (your edits, or things a game update changed or took away): ${d.onlyOwn.length}`,
    list(d.onlyOwn),
    "",
    `Only in the game's (what your edits started from, or things a game update changed or added): ${d.onlyGame.length}`,
    list(d.onlyGame),
    "",
    "A thing you changed is in both lists: yours above, the game's below.",
    "",
  ].join("\n");
}
