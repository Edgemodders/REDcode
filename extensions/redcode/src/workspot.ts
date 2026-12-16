// Workspots in the animation view (docs/design/animation-timeline.md, the phone scene's plan, PS0): a .workspot
// read as its entry tree and its sets per rig, its clips found in those sets through REDbridge's anims.info, and
// a walk through it as the game plays it. Played on an NPC body from the game's export, or on V with each clip
// fitted to V's skeleton by anim-core, in memory. No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import * as anim from "../../../packages/anim-core/src/index";
import { animsClip, animsGlbFor, animsList, animsSkeleton, readAnimsGlb, type AnimClipInfo, type AnimsGlb } from "./animsGlb";
import type { BridgeClient } from "./bridgeClient";

/** One line of the entry tree, in the file's order. */
export interface WorkspotRow {
  /** Entry, Exit, Clip, Sequence, Random, Turn, Reaction, Fast exit, or the type's own name. */
  kind: string;
  depth: number;
  /** The entry's id in the workspot. */
  id?: number;
  /** The clip this row plays: an anim's own, a sequence's idle, a turn's. */
  anim?: string;
  /** The idle a clip leads to (an entry's or exit's idleAnim). */
  idle?: string;
  /** How a person walks in or out (an entry's or exit's movementType): Stand, Walk. */
  move?: string;
  /** A short note: a random list's picks, a turn's angle, a sequence's idle. */
  detail?: string;
}

/** The clips the workspot plays on one rig: the rig and its .anims files. */
export interface WorkspotRig {
  rig: string;
  sets: string[];
}

export interface WorkspotInfo {
  rows: WorkspotRow[];
  rigs: WorkspotRig[];
}

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);
/** A CName, ResourcePath or plain value as text; "None" and the workspot's placeholders read as nothing. */
function text(v: unknown): string | undefined {
  const s = isObject(v) ? (isObject(v.DepotPath) ? v.DepotPath.$value : v.$value) : v;
  if (typeof s !== "string" && typeof s !== "number") return undefined;
  const t = String(s);
  return t === "" || t === "None" || t === "0" || t.startsWith("<") ? undefined : t;
}

const Kinds: Record<string, string> = {
  workEntryAnim: "Entry",
  workExitAnim: "Exit",
  workAnimClip: "Clip",
  workSequence: "Sequence",
  workRandomList: "Random",
  workLookAtDrivenTurn: "Turn",
  workReactionSequence: "Reaction",
  workFastExit: "Fast exit",
};

/** A workspot file's WolvenKit JSON (cr2w.toJson) as its rows and its sets per rig. */
export function parseWorkspot(json: unknown): WorkspotInfo {
  const root = isObject(json) && isObject(json.Data) && isObject(json.Data.RootChunk) ? json.Data.RootChunk : (json as Json);
  const tree = isObject(root?.workspotTree) && isObject(root.workspotTree.Data) ? root.workspotTree.Data : undefined;
  if (!tree) throw new Error("Not a workspot: it has no workspotTree");
  const rows: WorkspotRow[] = [];
  const walk = (handle: unknown, depth: number) => {
    const d = isObject(handle) && isObject(handle.Data) ? handle.Data : undefined;
    if (!d) return;
    const type = String(d.$type ?? "");
    const id = isObject(d.id) && typeof d.id.id === "number" ? d.id.id : undefined;
    const row: WorkspotRow = { kind: Kinds[type] ?? type.replace(/^work/, ""), depth, ...(id !== undefined ? { id } : {}) };
    const own = text(d.animName) ?? text(d.turnAnimName);
    const idle = text(d.idleAnim);
    if (own) row.anim = own;
    if (type === "workSequence" || type === "workReactionSequence") {
      // A sequence plays its children and rests on its idle between them.
      if (idle) {
        row.anim = idle;
        row.detail = "idle";
      }
    } else if (idle) row.idle = idle;
    const move = text(d.movementType);
    if (move) row.move = move;
    if (type === "workRandomList") {
      const min = typeof d.minClips === "number" ? d.minClips : undefined;
      const max = typeof d.maxClips === "number" ? d.maxClips : undefined;
      row.detail = min !== undefined && max !== undefined ? `picks ${min} to ${max}` : "picks at random";
    }
    if (type === "workLookAtDrivenTurn" && typeof d.turnAngle === "number") row.detail = `${d.turnAngle}°`;
    rows.push(row);
    for (const c of Array.isArray(d.list) ? d.list : []) walk(c, depth + 1);
  };
  walk(tree.rootEntry, 0);
  const rigs: WorkspotRig[] = [];
  for (const a of Array.isArray(tree.finalAnimsets) ? tree.finalAnimsets : []) {
    if (!isObject(a)) continue;
    const rig = text(a.rig);
    if (!rig) continue;
    const sets: string[] = [];
    const groups = isObject(a.animations) ? a.animations : {};
    for (const key of ["cinematics", "gameplay"]) {
      for (const s of Array.isArray(groups[key]) ? (groups[key] as unknown[]) : []) {
        const p = isObject(s) ? text(s.animSet) : undefined;
        if (p && !sets.some((x) => x.toLowerCase() === p.toLowerCase())) sets.push(p);
      }
    }
    for (const s of Array.isArray(a.loadingHandles) ? a.loadingHandles : []) {
      const p = text(s);
      if (p && !sets.some((x) => x.toLowerCase() === p.toLowerCase())) sets.push(p);
    }
    rigs.push({ rig, sets });
  }
  return { rows, rigs };
}

/** The clips the rows name, each once, in the order the tree first names them. */
export function workspotClips(info: WorkspotInfo): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const r of info.rows) {
    for (const name of [r.anim, r.idle]) {
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      out.push(name);
    }
  }
  return out;
}

/**
 * A walk through the workspot as the game plays it for someone who walks up standing: the entry from standing
 * (else turn0, else the first), its idle, each of the root's sequences (not its reactions) with its idle and the
 * clips under it in order, then the exit back from the idle it ends on. Random lists play every clip once, in order.
 */
export function playThrough(info: WorkspotInfo): string[] {
  const out: string[] = [];
  const add = (name?: string) => {
    if (name && out[out.length - 1] !== name) out.push(name);
  };
  const pick = (rows: WorkspotRow[]) =>
    rows.find((r) => r.move === "Stand" && /turn0(_|$)/.test(r.anim ?? "")) ?? rows.find((r) => r.move === "Stand") ?? rows.find((r) => /turn0(_|$)/.test(r.anim ?? "")) ?? rows[0];
  const entries = info.rows.filter((r) => r.kind === "Entry" && r.anim);
  const entry = pick(entries);
  let idle = entry?.idle;
  add(entry?.anim);
  add(idle);
  // The root's direct children at depth 1: sequences that are not reactions, each with what is under it.
  const rows = info.rows;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.depth !== 1 || r.kind !== "Sequence") continue;
    if (r.anim) {
      add(r.anim);
      idle = r.anim;
    }
    for (let k = i + 1; k < rows.length && rows[k].depth > 1; k++) {
      const c = rows[k];
      if (c.kind === "Clip" && c.anim) {
        add(c.anim);
        add(idle);
      }
    }
  }
  const exits = info.rows.filter((r) => r.kind === "Exit" && r.anim);
  const fromIdle = exits.filter((r) => r.idle && idle && r.idle.toLowerCase() === idle.toLowerCase());
  const exit = pick(fromIdle.length ? fromIdle : exits);
  // An exit from another idle needs that idle's entry back first: the sequence's own exit to the entry's idle.
  if (exit?.idle && idle && exit.idle.toLowerCase() !== idle.toLowerCase()) add(exit.idle);
  add(exit?.anim);
  return out;
}

/** A clip found in a rig's sets: which set, and its length. */
export interface FoundClip {
  set: string;
  duration: number;
}

/** Each wanted clip in the rig's sets, by name (the first set that has it), through REDbridge's anims.info. */
export async function findClips(bridge: BridgeClient, sets: string[], names: string[], progress: (done: number, total: number) => void = () => undefined): Promise<Map<string, FoundClip>> {
  const want = new Set(names.map((n) => n.toLowerCase()));
  const out = new Map<string, FoundClip>();
  // One set at a time, in their order (the first set that has a clip gives it), so the wait can count them. As fast as
  // all in one call: a workspot names a handful of sets, each of them some seconds to read.
  for (let at = 0; at < sets.length; at++) {
    progress(at, sets.length);
    const info = await bridge.request<{ items: { path: string; clips: { name: string; duration: number }[] }[] }>("anims.info", { files: [sets[at]] });
    for (const f of info.items ?? []) {
      for (const c of f.clips ?? []) {
        const k = c.name.toLowerCase();
        if (want.has(k) && !out.has(k)) out.set(k, { set: f.path, duration: c.duration });
      }
    }
  }
  return out;
}

/** Who plays the workspot: an NPC rig of its own, or V on the NPC rig of the same body. */
export interface WorkspotBody {
  id: string;
  label: string;
  /** The rig the clips are on in the game: one of the workspot's. */
  source: string;
  /** anim-core's V rig id when the clips are fitted onto V's skeleton. */
  v?: "player_man" | "player_woman";
}

const tail = (p: string) => p.split(/[\\/]/).pop()?.replace(/\.rig$/i, "") ?? p;

/** The bodies a workspot can play on: each of its rigs, and V on the man's or woman's base rig when it has one. */
export function workspotBodies(info: WorkspotInfo): WorkspotBody[] {
  const out: WorkspotBody[] = info.rigs.map((r) => ({ id: r.rig.toLowerCase(), label: tail(r.rig), source: r.rig }));
  // Unshifted, so V's woman's body comes first, then V's man's, then the workspot's own rigs.
  for (const v of ["player_man", "player_woman"] as const) {
    const npc = anim.Rigs[anim.Rigs[v].madeOn!];
    const has = info.rigs.find((r) => r.rig.toLowerCase() === npc.rig.toLowerCase());
    if (has) out.unshift({ id: v, label: v === "player_woman" ? "V (woman's body)" : "V (man's body)", source: has.rig, v });
  }
  return out;
}

/** A workspot played on one body: the skeleton, its clips listed, each clip cut out (and fitted for V) when asked. */
export interface WorkspotPlay {
  rig: string;
  skeleton: Buffer;
  animations: AnimClipInfo[];
  /** Clips the rows name that none of the rig's sets has. */
  missing: string[];
  clip(index: number): Promise<Buffer>;
  /** The game .anims a clip of the list comes from, by name: what Copy and Use in Timeline name it by. */
  setOf(name: string): string | undefined;
}

/**
 * Loads a workspot on a body. cacheRoot is REDcode's export cache (animsGlbFor); animCache is anim-core's (fitFor's
 * reference clips and control rigs). Only the sets that hold a wanted clip are exported.
 */
export async function loadWorkspot(bridge: BridgeClient, cacheRoot: string, animCache: string, info: WorkspotInfo, body: WorkspotBody, log: (line: string) => void = () => undefined, step: (text: string) => void = () => undefined): Promise<WorkspotPlay> {
  const rigSets = info.rigs.find((r) => r.rig.toLowerCase() === body.source.toLowerCase());
  if (!rigSets) throw new Error(`The workspot has no sets for ${body.source}`);
  const names = workspotClips(info);
  const found = await findClips(bridge, rigSets.sets, names, (done, total) => step(`Finding the workspot's clips: ${done} of ${total} sets read…`));
  const listed = names.filter((n) => found.has(n.toLowerCase()));
  const missing = names.filter((n) => !found.has(n.toLowerCase()));
  const sets = new Map<string, AnimsGlb>();
  const setOf = async (set: string): Promise<AnimsGlb> => {
    const key = set.toLowerCase();
    let g = sets.get(key);
    if (!g) {
      const r = await animsGlbFor(bridge, cacheRoot, { gamePath: set });
      if (!r.cached) log(`workspot: exported ${set} to ${r.glb}`);
      g = readAnimsGlb(r.glb);
      sets.set(key, g);
    }
    return g;
  };
  const cut = async (name: string): Promise<Buffer> => {
    const f = found.get(name.toLowerCase())!;
    const g = await setOf(f.set);
    const index = animsList(g).findIndex((a) => a.name.toLowerCase() === name.toLowerCase());
    if (index < 0) throw new Error(`${name} is not in the export of ${f.set}`);
    return animsClip(g, index);
  };
  const v = body.v ? anim.Rigs[body.v] : undefined;
  let skeleton: Buffer;
  let rig: string;
  if (v) {
    // V's skeleton from V's own reference set, as REDcode exports it.
    step("Getting V's skeleton…");
    const r = await animsGlbFor(bridge, cacheRoot, { gamePath: v.referenceSet });
    skeleton = animsSkeleton(readAnimsGlb(r.glb));
    rig = v.rig;
  } else {
    step("Exporting the workspot's animations. The first time can take half a minute…");
    const first = listed[0] ? await setOf(found.get(listed[0].toLowerCase())!.set) : undefined;
    if (!first) throw new Error(`None of the workspot's clips is in its sets for ${tail(body.source)}`);
    skeleton = animsSkeleton(first);
    rig = body.source;
  }
  const fitted = new Map<string, Buffer>();
  const animations: AnimClipInfo[] = listed.map((name) => {
    const d = found.get(name.toLowerCase())!.duration;
    return { name, duration: d, frames: Math.max(1, Math.round(d * 30) + 1) };
  });
  return {
    rig,
    skeleton,
    animations,
    missing,
    setOf: (name: string) => found.get(name.toLowerCase())?.set,
    async clip(index: number): Promise<Buffer> {
      const name = listed[index];
      if (!name) throw new Error(`No clip at ${index}`);
      if (!v) return cut(name);
      const kept = fitted.get(name);
      if (kept) return kept;
      // On V: the NPC clip fitted onto V's skeleton, V's control bones worked out from the body (anim-core's fitFor).
      const { glb } = await anim.fitFor(anim.asBridge(bridge), animCache, v, anim.readGlb(await cut(name)), name, { face: false, ground: false });
      fitted.set(name, glb);
      return glb;
    },
  };
}

// ---- Find Workspots ------------------------------------------------------------------------------

/**
 * Every game workspot's path and the clip names it plays, read once per game build and kept in the game cache
 * (emptied by a game patch). Measured 2026-12-05: 3,927 workspots, 44 ms each, about 3 minutes.
 */
export interface WorkspotIndex {
  version: 1;
  built: string;
  /** [game path, clip names] */
  items: [string, string[]][];
}

export function workspotIndexFile(cacheRoot: string): string {
  return path.join(cacheRoot, "game", "workspot-index.json");
}

export function loadWorkspotIndex(cacheRoot: string): WorkspotIndex | undefined {
  try {
    const index = JSON.parse(fs.readFileSync(workspotIndexFile(cacheRoot), "utf8")) as WorkspotIndex;
    return index.version === 1 && Array.isArray(index.items) ? index : undefined;
  } catch {
    return undefined;
  }
}

/** Every workspot in the game's archives, by path. */
export async function listWorkspots(bridge: Pick<BridgeClient, "request">): Promise<string[]> {
  const found = new Set<string>();
  for (let offset = 0; ; offset += 5000) {
    const r = await bridge.request<{ total: number; items: { name: string }[] }>("archive.list", { extension: ".workspot", offset, limit: 5000 });
    for (const i of r.items) found.add(i.name);
    if (offset + 5000 >= r.total) break;
  }
  return [...found].sort();
}

/**
 * Reads every workspot's clip names. onProgress gets workspots read and the total; a true from cancelled() stops it
 * (nothing is written). A workspot that cannot be read keeps its path with no clips.
 */
export async function buildWorkspotIndex(
  bridge: Pick<BridgeClient, "request" | "toJson">,
  cacheRoot: string,
  onProgress?: (done: number, total: number) => void,
  cancelled?: () => boolean,
): Promise<WorkspotIndex | undefined> {
  const paths = await listWorkspots(bridge);
  const items: WorkspotIndex["items"] = [];
  for (let i = 0; i < paths.length; i++) {
    if (cancelled?.()) return undefined;
    let clips: string[] = [];
    try {
      const r = await bridge.toJson(paths[i]);
      if (r.json) clips = workspotClips(parseWorkspot(JSON.parse(r.json)));
    } catch {
      // kept by its path alone
    }
    items.push([paths[i], clips]);
    if (i % 25 === 24 || i === paths.length - 1) onProgress?.(i + 1, paths.length);
  }
  const index: WorkspotIndex = { version: 1, built: new Date().toISOString(), items };
  const file = workspotIndexFile(cacheRoot);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(index));
  return index;
}

export interface WorkspotHit {
  path: string;
  /** The clips whose names hold a word the path does not, up to three. */
  clips: string[];
  /** How many clips it plays (0 without the index). */
  count: number;
}

/**
 * Workspots whose path or clip names hold every word of the query (any case; "_" and spaces split words). Those
 * with more words in the path come first, then shorter paths. Without an index, paths alone.
 */
export function searchWorkspots(source: WorkspotIndex | string[], query: string, limit = 200): { hits: WorkspotHit[]; total: number } {
  const words = query.toLowerCase().split(/[\s_\\/]+/).filter(Boolean);
  const items: [string, string[]][] = Array.isArray(source) ? source.map((p) => [p, []]) : source.items;
  const found: { hit: WorkspotHit; score: number }[] = [];
  for (const [p, clips] of items) {
    const low = p.toLowerCase();
    let inPath = 0;
    const via = new Set<string>();
    let all = true;
    for (const w of words) {
      if (low.includes(w)) {
        inPath++;
        continue;
      }
      const c = clips.find((x) => x.toLowerCase().includes(w));
      if (!c) {
        all = false;
        break;
      }
      via.add(c);
    }
    if (!all) continue;
    found.push({ hit: { path: p, clips: [...via].slice(0, 3), count: clips.length }, score: inPath * 1000 - p.length });
  }
  found.sort((a, b) => b.score - a.score);
  return { hits: found.slice(0, limit).map((f) => f.hit), total: found.length };
}
