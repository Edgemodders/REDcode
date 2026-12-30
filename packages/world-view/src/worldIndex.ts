// The world index (REDcode's docs/design/sector-overlaps.md, W1): every game sector and its placed things, read once
// through REDbridge's sector.nodes into one SQLite file, with an R-tree of the things' boxes, shared by every tool on
// the PC in %LOCALAPPDATA%\Edgemodders\world-index\<game build>. It holds numbers, names and paths only: no meshes,
// textures or game file data. Node's own node:sqlite (Node 22.13 or later; VS Code 1.148 runs Node 24).
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import type { Bridge, Box, SectorInfo, SectorItem, ThingRole } from "./host";
import { countsByPosition, roleOf } from "./host";

/** Raised when the file's layout changes: an index of another version is built again. */
export const WorldIndexVersion = 1;

/** Larger than this on any side, a box is taken as wrong (as the overlaps cache does). */
const MaxBoxSide = 2000;

/** A thing's flags in the index. */
export const IndexFlag = {
  /** Its box is in the R-tree. */
  box: 1,
  /** Its node data places it at exactly 0, 0, 0. */
  origin: 2,
  /** REDbridge read its copies (an instanced mesh's group): its box covers them all, and copies holds their places. */
  copies: 4,
  /** The sector says the game never hides it up close: its nearAutoHideDistance is 0. */
  shownNear: 8,
  /**
   * It has no box. Its position stands in the R-tree as a point when it counts by where it stands (entities, decals,
   * lights, particles, devices: countsByPosition, not a helper). Other things without a box (collision, sound, AI
   * spots: 1.08 M of 8.28 M in game 2.5) are kept in things only, with their position.
   */
  byPosition: 16,
  /** Its box is not a number, inside out or over 2 km: it is not in the R-tree. */
  wrong: 32,
} as const;

const RoleCode: Record<ThingRole, number> = { detail: 0, proxy: 1, helper: 2, unknown: 3 };
const RoleOfCode: ThingRole[] = ["detail", "proxy", "helper", "unknown"];

// ---- node:sqlite, typed as far as the index uses it ----

interface Statement {
  run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Record<string, unknown>[];
}
interface Database {
  exec(sql: string): void;
  prepare(sql: string): Statement;
  close(): void;
}
interface SqliteModule {
  DatabaseSync: new (file: string, options?: { readOnly?: boolean }) => Database;
}

function sqlite(): SqliteModule {
  const get = (process as unknown as { getBuiltinModule?: (id: string) => unknown }).getBuiltinModule;
  const m = get?.("node:sqlite") as SqliteModule | undefined;
  if (!m?.DatabaseSync) throw new Error(`The world index needs Node's node:sqlite (Node 22.13 or later); this is Node ${process.version}`);
  return m;
}

// ---- where it lives ----

/** The folder every tool keeps world indexes in: EDGEMODDERS_WORLD_INDEX, else %LOCALAPPDATA%\Edgemodders\world-index. */
export function worldIndexRoot(): string {
  if (process.env.EDGEMODDERS_WORLD_INDEX) return process.env.EDGEMODDERS_WORLD_INDEX;
  const local = process.env.LOCALAPPDATA ?? path.join(process.env.USERPROFILE ?? process.env.HOME ?? ".", "AppData", "Local");
  return path.join(local, "Edgemodders", "world-index");
}

/**
 * The game build an index is for: the game's exe, by its size and date (not its folder, so two windows on the same
 * game share one index). "unknown" when there is no exe.
 */
export function gameBuildOf(gameDir: string): string {
  try {
    const s = fs.statSync(path.join(gameDir, "bin", "x64", "Cyberpunk2077.exe"));
    return crypto.createHash("sha1").update(`${s.size}|${Math.round(s.mtimeMs)}`).digest("hex").slice(0, 12);
  } catch {
    return "unknown";
  }
}

/** The game's archives that hold its sectors, by name, size and date: when they change, the index is stale. */
export function archivesStampOf(gameDir: string): string {
  const parts: string[] = [];
  for (const dir of [["archive", "pc", "content"], ["archive", "pc", "ep1"]]) {
    const folder = path.join(gameDir, ...dir);
    let names: string[] = [];
    try {
      names = fs.readdirSync(folder).filter((n) => n.toLowerCase().endsWith(".archive"));
    } catch {
      continue;
    }
    for (const n of names.sort()) {
      try {
        const s = fs.statSync(path.join(folder, n));
        parts.push(`${dir.join("/")}/${n.toLowerCase()}|${s.size}|${Math.round(s.mtimeMs)}`);
      } catch {
        // Gone while listed.
      }
    }
  }
  return crypto.createHash("sha1").update(parts.join("\n")).digest("hex").slice(0, 16);
}

export interface WorldIndexPlace {
  build: string;
  folder: string;
  file: string;
}

/** Where the index for this game lives. */
export function worldIndexPlace(gameDir: string, root = worldIndexRoot()): WorldIndexPlace {
  const build = gameBuildOf(gameDir);
  const folder = path.join(root, build);
  return { build, folder, file: path.join(folder, "world.sqlite") };
}

// ---- the file ----

// A sector's things are written in one go, so their ids are one run: sectors.first and last stand in for an index on
// things.sector (100 MB on game 2.5). An index on things.resource, for Find Every Copy (W3), is made when first needed
// (prepareCopies): 9 seconds and 78 MB on game 2.5.
const Schema = `
create table if not exists meta(key text primary key, value text);
create table if not exists sectors(
  id integer primary key, path text not null unique, kind text not null, level integer not null, grid text,
  variants integer not null default 0, replaces integer not null default 0,
  state integer not null default 0, things integer, first integer, last integer, ms integer, error text);
create table if not exists names(id integer primary key, name text not null unique);
create table if not exists things(
  id integer primary key, sector integer not null, entry integer not null, class integer not null, resource integer,
  role integer not null, flags integer not null, x integer, y integer, z integer, copies blob);
create virtual table if not exists boxes using rtree(id, minx, maxx, miny, maxy, minz, maxz);
create virtual table if not exists sector_boxes using rtree(id, minx, maxx, miny, maxy, minz, maxz);
`;

/** A sector's state in the index. */
const SectorState = { unread: 0, read: 1, failed: -1 } as const;

function openFile(file: string, readOnly = false): Database {
  // node:sqlite refuses an options argument of undefined.
  const Db = sqlite().DatabaseSync;
  const db = readOnly ? new Db(file, { readOnly: true }) : new Db(file);
  if (!readOnly) {
    // WAL: other tools read while one builds.
    db.exec("pragma journal_mode = wal; pragma synchronous = normal;");
    db.exec(Schema);
  }
  return db;
}

const metaOf = (db: Database, key: string): string | undefined => db.prepare("select value from meta where key = ?").get(key)?.value as string | undefined;
const setMeta = (db: Database, key: string, value: string) => db.prepare("insert into meta(key, value) values(?, ?) on conflict(key) do update set value = excluded.value").run(key, value);

/** The size of the index on disk, its write-ahead log included. */
function bytesOf(file: string): number {
  let n = 0;
  for (const f of [file, `${file}-wal`, `${file}-shm`]) {
    try {
      n += fs.statSync(f).size;
    } catch {
      // Not there.
    }
  }
  return n;
}

// ---- the build lock: one build per index, whichever tool runs it ----

interface Lock {
  pid: number;
  since: string;
  by?: string;
}

const lockFile = (place: WorldIndexPlace) => path.join(place.folder, "build.lock");

function aliveProcess(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** The build running on this index now, if any (a lock left by a process that has gone counts for nothing). */
function currentBuild(place: WorldIndexPlace): Lock | undefined {
  try {
    const lock = JSON.parse(fs.readFileSync(lockFile(place), "utf8")) as Lock;
    return aliveProcess(lock.pid) ? lock : undefined;
  } catch {
    return undefined;
  }
}

function takeLock(place: WorldIndexPlace, by?: string): () => void {
  fs.mkdirSync(place.folder, { recursive: true });
  const file = lockFile(place);
  const write = () => fs.writeFileSync(file, JSON.stringify({ pid: process.pid, since: new Date().toISOString(), ...(by ? { by } : {}) }), { flag: "wx" });
  try {
    write();
  } catch {
    const other = currentBuild(place);
    if (other) throw new WorldIndexBusyError(other);
    // A lock left behind by a build that ended without removing it.
    fs.rmSync(file, { force: true });
    write();
  }
  return () => fs.rmSync(file, { force: true });
}

/** Another process is building this index. */
export class WorldIndexBusyError extends Error {
  constructor(readonly lock: Lock) {
    super(`The world index is being built by ${lock.by ?? "another program"} (process ${lock.pid}, since ${lock.since})`);
  }
}

// ---- status ----

export interface WorldIndexStatus {
  /** none: never built for this game build; partial: some sectors still to read; complete: every sector read (some may have failed); stale: the game's archives changed since. */
  state: "none" | "partial" | "complete" | "stale";
  build: string;
  file: string;
  /** Why it is stale. */
  staleBecause?: string;
  /** An index of another game build in the same root, when this build has none. */
  other?: { build: string; file: string; bytes: number };
  sectors: number;
  read: number;
  failed: number;
  things: number;
  bytes: number;
  /** When the last build finished every sector. */
  completed?: string;
  /** REDbridge's version that read it. */
  bridge?: string;
  /** A build running now. */
  building?: Lock;
}

/** The index for this game: whether it is there, complete, partial or stale, and its counts. Reads only. */
export function worldIndexStatus(gameDir: string, root = worldIndexRoot()): WorldIndexStatus {
  const place = worldIndexPlace(gameDir, root);
  const building = currentBuild(place);
  const base: WorldIndexStatus = { state: "none", build: place.build, file: place.file, sectors: 0, read: 0, failed: 0, things: 0, bytes: 0, ...(building ? { building } : {}) };
  if (!fs.existsSync(place.file)) {
    let other: WorldIndexStatus["other"];
    try {
      for (const b of fs.readdirSync(root)) {
        const f = path.join(root, b, "world.sqlite");
        if (b !== place.build && fs.existsSync(f)) other = { build: b, file: f, bytes: bytesOf(f) };
      }
    } catch {
      // No root yet.
    }
    return other ? { ...base, state: "stale", staleBecause: "it was built for another game build", other } : base;
  }
  const db = openFile(place.file, true);
  try {
    const count = (sql: string) => Number(db.prepare(sql).get()?.n ?? 0);
    let version: string | undefined;
    try {
      version = metaOf(db, "version");
    } catch {
      return base;
    }
    const s: WorldIndexStatus = {
      ...base,
      sectors: count("select count(*) as n from sectors"),
      read: count(`select count(*) as n from sectors where state = ${SectorState.read}`),
      failed: count(`select count(*) as n from sectors where state = ${SectorState.failed}`),
      things: count("select count(*) as n from things"),
      bytes: bytesOf(place.file),
      ...(metaOf(db, "completed") ? { completed: metaOf(db, "completed") } : {}),
      ...(metaOf(db, "bridge") ? { bridge: metaOf(db, "bridge") } : {}),
    };
    if (version !== String(WorldIndexVersion)) return { ...s, state: "stale", staleBecause: "REDcode keeps the index another way now" };
    if (metaOf(db, "archives") !== archivesStampOf(gameDir)) return { ...s, state: "stale", staleBecause: "the game's archives changed since it was built" };
    s.state = s.sectors > 0 && s.read + s.failed === s.sectors && s.completed ? "complete" : "partial";
    return s;
  } finally {
    db.close();
  }
}

// ---- building it ----

export interface WorldIndexProgress {
  /** Sectors read or failed so far, of all of them. */
  done: number;
  total: number;
  /** Of done: read in this build. */
  readNow: number;
  failed: number;
  things: number;
  /** About how long the rest takes, at this build's pace so far (after its first 20 sectors). */
  msLeft?: number;
  sector?: string;
}

export interface BuildWorldIndexOptions {
  gameDir: string;
  root?: string;
  /** Start again from nothing. */
  rebuild?: boolean;
  /** Who builds it, for the lock ("REDcode", "EDGEbuilder"). */
  by?: string;
  onProgress?(p: WorldIndexProgress): void;
  /** True stops the build between sectors; every sector read so far is kept. */
  stopped?(): boolean;
  /** Each sector as it is read: its path, milliseconds and things (for measuring REDbridge's pace). */
  onSector?(path: string, ms: number, things: number): void;
  /** A sector REDbridge could not read, and why (it is tried again on the next build). */
  onFailed?(path: string, message: string): void;
}

export interface BuildWorldIndexResult extends WorldIndexStatus {
  /** Sectors read in this build. */
  readNow: number;
  /** The build stopped before the end. */
  stopped: boolean;
  ms: number;
}

const cm = (v: number) => Math.round(v * 100);

/**
 * Builds the index for this game, going on from where a stopped or cut-off build left off: each sector is written
 * in one transaction, so a cut-off build never leaves a sector half written. Sectors that failed are tried again.
 * A stale index is read again sector by sector, over what it held.
 */
export async function buildWorldIndex(bridge: Bridge, o: BuildWorldIndexOptions): Promise<BuildWorldIndexResult> {
  const started = Date.now();
  const place = worldIndexPlace(o.gameDir, o.root);
  const unlock = takeLock(place, o.by);
  let db: Database | undefined;
  let stopped = false;
  let readNow = 0;
  try {
    if (o.rebuild) for (const f of [place.file, `${place.file}-wal`, `${place.file}-shm`]) fs.rmSync(f, { force: true });
    db = openFile(place.file);
    const version = metaOf(db, "version");
    const archives = archivesStampOf(o.gameDir);
    if (version && version !== String(WorldIndexVersion)) {
      db.close();
      for (const f of [place.file, `${place.file}-wal`, `${place.file}-shm`]) fs.rmSync(f, { force: true });
      db = openFile(place.file);
    }
    if (metaOf(db, "archives") !== archives) {
      // A new index, or the archives changed: every sector is read again (what it held answers until then, as Stale).
      db.exec(`update sectors set state = ${SectorState.unread}`);
      db.exec("delete from meta where key = 'completed'");
    }
    setMeta(db, "version", String(WorldIndexVersion));
    setMeta(db, "archives", archives);
    setMeta(db, "game", path.resolve(o.gameDir));
    try {
      const info = await bridge.request<{ version?: string }>("bridge.info", {});
      if (info?.version) setMeta(db, "bridge", info.version);
    } catch {
      // Not known.
    }

    // The sectors, from sector.find: a path listed twice (a Phantom Liberty sector the base block lists too) once.
    const found = (await bridge.request<{ sectors: SectorInfo[] }>("sector.find", {})).sectors ?? [];
    const byPath = new Map<string, SectorInfo>();
    for (const s of found) {
      const key = s.path.toLowerCase();
      const had = byPath.get(key);
      byPath.set(key, had ? { ...had, replaces: had.replaces || s.replaces } : s);
    }
    const known = new Map<string, number>();
    for (const r of db.prepare("select id, path from sectors").all()) known.set(String(r.path).toLowerCase(), Number(r.id));
    db.exec("begin");
    try {
      const add = db.prepare("insert into sectors(path, kind, level, grid, variants, replaces) values(?, ?, ?, ?, ?, ?)");
      const update = db.prepare("update sectors set kind = ?, level = ?, grid = ?, variants = ?, replaces = ? where id = ?");
      const box = db.prepare("insert or replace into sector_boxes(id, minx, maxx, miny, maxy, minz, maxz) values(?, ?, ?, ?, ?, ?, ?)");
      for (const [key, s] of byPath) {
        const grid = s.grid ? s.grid.join(",") : null;
        let id = known.get(key);
        if (id === undefined) id = Number(add.run(s.path, s.kind, s.level, grid, s.variants ?? 0, s.replaces ? 1 : 0).lastInsertRowid);
        else update.run(s.kind, s.level, grid, s.variants ?? 0, s.replaces ? 1 : 0, id);
        const b = s.box;
        if (b && [...b.min, ...b.max].slice(0, 6).every(Number.isFinite)) box.run(id, b.min[0], b.max[0], b.min[1], b.max[1], b.min[2], b.max[2]);
      }
      // Sectors the game no longer has.
      for (const [key, id] of known) {
        if (byPath.has(key)) continue;
        const run = db.prepare("select first, last from sectors where id = ?").get(id);
        if (run?.first !== null && run?.first !== undefined) {
          db.prepare("delete from boxes where id between ? and ?").run(run.first, run.last);
          db.prepare("delete from things where id between ? and ?").run(run.first, run.last);
        }
        db.prepare("delete from sector_boxes where id = ?").run(id);
        db.prepare("delete from sectors where id = ?").run(id);
      }
      db.exec("commit");
    } catch (e) {
      db.exec("rollback");
      throw e;
    }

    const names = new Map<string, number>();
    for (const r of db.prepare("select id, name from names").all()) names.set(String(r.name), Number(r.id));
    const addName = db.prepare("insert into names(name) values(?)");
    const nameId = (s: string) => {
      let n = names.get(s);
      if (n === undefined) {
        n = Number(addName.run(s).lastInsertRowid);
        names.set(s, n);
      }
      return n;
    };
    const runOf = db.prepare("select first, last from sectors where id = ?");
    const clearBoxes = db.prepare("delete from boxes where id between ? and ?");
    const clearThings = db.prepare("delete from things where id between ? and ?");
    const addThing = db.prepare("insert into things(sector, entry, class, resource, role, flags, x, y, z, copies) values(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
    const addBox = db.prepare("insert into boxes(id, minx, maxx, miny, maxy, minz, maxz) values(?, ?, ?, ?, ?, ?, ?)");
    const markRead = db.prepare(`update sectors set state = ${SectorState.read}, things = ?, first = ?, last = ?, ms = ?, error = null where id = ?`);
    const markFailed = db.prepare(`update sectors set state = ${SectorState.failed}, ms = ?, error = ? where id = ?`);

    const todo = db.prepare(`select id, path from sectors where state <> ${SectorState.read} order by id`).all().map((r) => ({ id: Number(r.id), path: String(r.path) }));
    const total = Number(db.prepare("select count(*) as n from sectors").get()?.n ?? 0);
    let done = total - todo.length;
    let failed = 0;
    let things = Number(db.prepare("select count(*) as n from things").get()?.n ?? 0);
    // The time left goes by this build's whole pace (wall clock, writes included), not the last few hundred sectors:
    // sectors come in runs of big and small ones, so a short window made the estimate jump (EDGEweb's WI2, 2026-12-14).
    const started = Date.now();
    let triedNow = 0;
    const progress = (sector?: string) => {
      const mean = triedNow > 0 && triedNow >= Math.min(20, todo.length) ? (Date.now() - started) / triedNow : undefined;
      o.onProgress?.({ done, total, readNow, failed, things, ...(mean !== undefined ? { msLeft: Math.round(mean * (total - done)) } : {}), ...(sector ? { sector } : {}) });
    };
    progress();
    for (const s of todo) {
      if (o.stopped?.()) {
        stopped = true;
        break;
      }
      const t = Date.now();
      let items: SectorItem[];
      try {
        items = (await bridge.request<{ items: SectorItem[] }>("sector.nodes", { path: s.path, bounds: true })).items ?? [];
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        markFailed.run(Date.now() - t, message, s.id);
        o.onFailed?.(s.path, message);
        failed++;
        done++;
        triedNow++;
        progress(s.path);
        continue;
      }
      const ms = Date.now() - t;
      db.exec("begin");
      try {
        // What a stale or failed read of this sector held goes first.
        const run = runOf.get(s.id);
        if (run?.first !== null && run?.first !== undefined) {
          clearBoxes.run(run.first, run.last);
          things -= Number(clearThings.run(run.first, run.last).changes);
        }
        let first: number | null = null;
        let last: number | null = null;
        for (const it of items) {
          const p = it.transform.position.slice(0, 3);
          const pFinite = p.length === 3 && p.every(Number.isFinite);
          const shownNear = it.hide?.near === 0;
          const role = roleOf(it.kind, shownNear);
          let flags = (p.every((v) => v === 0) ? IndexFlag.origin : 0) | (it.instances?.length ? IndexFlag.copies : 0) | (shownNear ? IndexFlag.shownNear : 0);
          const b = it.bounds;
          let rbox: number[] | undefined;
          if (b) {
            const v = [...b.min.slice(0, 3), ...b.max.slice(0, 3)];
            if (v.length === 6 && v.every(Number.isFinite) && [0, 1, 2].every((k) => v[k] <= v[k + 3] && v[k + 3] - v[k] <= MaxBoxSide)) {
              flags |= IndexFlag.box;
              rbox = [v[0], v[3], v[1], v[4], v[2], v[5]];
            } else flags |= IndexFlag.wrong;
          } else if (pFinite) {
            flags |= IndexFlag.byPosition;
            if (role !== "helper" && countsByPosition(it.kind)) rbox = [p[0], p[0], p[1], p[1], p[2], p[2]];
          }
          let copies: Uint8Array | null = null;
          if (it.instances?.length) {
            const a = new Int32Array(it.instances.length * 3);
            it.instances.forEach((c, i) => {
              for (let k = 0; k < 3; k++) a[i * 3 + k] = Number.isFinite(c.position[k]) ? cm(c.position[k]) : 0;
            });
            copies = new Uint8Array(a.buffer);
          }
          const id = Number(addThing.run(s.id, it.index, nameId(it.kind), it.resource ? nameId(it.resource) : null, RoleCode[role], flags, pFinite ? cm(p[0]) : null, pFinite ? cm(p[1]) : null, pFinite ? cm(p[2]) : null, copies).lastInsertRowid);
          if (rbox) addBox.run(id, ...rbox);
          first ??= id;
          last = id;
        }
        markRead.run(items.length, first, last, ms, s.id);
        db.exec("commit");
      } catch (e) {
        db.exec("rollback");
        throw e;
      }
      things += items.length;
      readNow++;
      done++;
      triedNow++;
      o.onSector?.(s.path, ms, items.length);
      progress(s.path);
    }
    if (!stopped) {
      const left = Number(db.prepare(`select count(*) as n from sectors where state = ${SectorState.unread}`).get()?.n ?? 0);
      if (!left) setMeta(db, "completed", new Date().toISOString());
    }
    // The log folded back into the file, so its size on disk is the index's.
    db.exec("pragma wal_checkpoint(truncate)");
    db.close();
    db = undefined;
  } finally {
    db?.close();
    unlock();
  }
  return { ...worldIndexStatus(o.gameDir, o.root), readNow, stopped, ms: Date.now() - started };
}

// ---- reading it ----

/** A placed thing found in the index. */
export interface IndexedThing {
  /** `<sector>#<entry>`, the index's id for it. */
  id: string;
  sector: string;
  entry: number;
  class: string;
  role: ThingRole;
  resource?: string;
  /** Its box, or its position twice (byPosition), in the game's axes (Z up), as the R-tree keeps it (32-bit floats rounded outward). */
  box: Box;
  byPosition?: boolean;
  /** An instanced mesh's group: its box covers every copy. */
  group?: boolean;
  shownNear?: boolean;
}

export interface FindThingsOptions {
  /** The box to search, game axes (Z up). */
  box: Box;
  /** Metres the box grows by. */
  margin?: number;
  /** Only these roles (all by default). */
  roles?: ThingRole[];
  /** The most to answer; 10,000 by default. */
  limit?: number;
}

/** Where a file (a mesh, an entity, a decal's material) stands in one sector's node data entry. */
export interface Copy {
  sector: string;
  entry: number;
  class: string;
  role: ThingRole;
  /** An instanced mesh's group: places holds each copy's, in order, and a copy's id is `<sector>#<entry>.<number>`. */
  group?: boolean;
  /** Where it stands, in the game's axes (Z up), to the centimetre: one place, or one per copy of a group. */
  places: number[][];
}

/** An open index, for queries. Close it when done. */
export interface WorldIndex {
  status: WorldIndexStatus;
  /** A sector's path, kind and level as the index holds them, and whether it was read; undefined for one it does not know. */
  sectorOf(sector: string): { path: string; kind: string; level: number; read: boolean } | undefined;
  /** Every thing that places a file, by its game path. Slow (a scan of every thing) until prepareCopies has run once. */
  copiesOf(resource: string): Copy[];
  /** The things whose boxes (or positions) meet a box. */
  findThings(o: FindThingsOptions): IndexedThing[];
  /** How many of a sector's things have a box taken as wrong (left out of matching), for Copy Diagnostics. */
  leftOutIn(sector: string): number;
  close(): void;
}

const CopiesIndex = "things_resource";

/** Whether the file has the lookup copiesOf uses. */
function hasCopiesIndex(file: string): boolean {
  const db = openFile(file, true);
  try {
    return !!db.prepare("select 1 as n from sqlite_master where type = 'index' and name = ?").get(CopiesIndex);
  } finally {
    db.close();
  }
}

/**
 * Makes the lookup by file the first time something asks for a file's copies (9 seconds on game 2.5), in a thread of
 * its own so the caller stays usable. onStart is called when there is something to make. False when it could not be
 * made now (a build is writing, or the file cannot be written): copiesOf works without it, about a second a call.
 */
export async function prepareCopies(status: WorldIndexStatus, onStart?: () => void): Promise<boolean> {
  if (!fs.existsSync(status.file)) return false;
  if (hasCopiesIndex(status.file)) return true;
  if (status.building) return false;
  onStart?.();
  const { Worker } = await import("node:worker_threads");
  const code = `const { workerData } = require("node:worker_threads");
    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(workerData.file);
    try {
      db.exec("pragma busy_timeout = 5000");
      db.exec("create index if not exists ${CopiesIndex} on things(resource) where resource is not null");
      db.exec("pragma wal_checkpoint(truncate)");
    } finally { db.close(); }`;
  return new Promise((resolve) => {
    const w = new Worker(code, { eval: true, workerData: { file: status.file } });
    let failed = false;
    w.on("error", () => (failed = true));
    w.on("exit", (exit) => resolve(!failed && exit === 0));
  });
}

/** Opens this game's index to read (undefined when there is none). Check status.state: a partial or stale index answers only what it holds. */
export function openWorldIndex(gameDir: string, root = worldIndexRoot(), known?: WorldIndexStatus): WorldIndex | undefined {
  // known: the status when the caller has just read it, which saves reading the archives' dates a second time (half a second).
  const status = known ?? worldIndexStatus(gameDir, root);
  if (!fs.existsSync(status.file)) return undefined;
  const db = openFile(status.file, true);
  const names = new Map<number, string>();
  for (const r of db.prepare("select id, name from names").all()) names.set(Number(r.id), String(r.name));
  const sectors = new Map<number, string>();
  const sectorInfo = new Map<string, { path: string; kind: string; level: number; read: boolean }>();
  for (const r of db.prepare("select id, path, kind, level, state from sectors").all()) {
    const at = String(r.path);
    sectors.set(Number(r.id), at);
    sectorInfo.set(at.toLowerCase(), { path: at, kind: String(r.kind), level: Number(r.level), read: Number(r.state) === SectorState.read });
  }
  const query = db.prepare(
    "select t.sector, t.entry, t.class, t.resource, t.role, t.flags, b.minx, b.maxx, b.miny, b.maxy, b.minz, b.maxz from boxes b join things t on t.id = b.id " +
      "where b.minx <= ? and b.maxx >= ? and b.miny <= ? and b.maxy >= ? and b.minz <= ? and b.maxz >= ? limit ?",
  );
  return {
    status,
    sectorOf: (sector) => sectorInfo.get(sector.toLowerCase()),
    copiesOf(resource) {
      const path = resource.replace(/\//g, "\\");
      const ids = db.prepare("select id from names where lower(name) = lower(?)").all(path);
      const out: Copy[] = [];
      const find = db.prepare("select sector, entry, class, role, x, y, z, copies from things where resource = ?");
      for (const { id } of ids)
        for (const r of find.all(id)) {
          const blob = r.copies as Uint8Array | null;
          let places: number[][];
          if (blob?.byteLength) {
            // The blob's own bytes can start anywhere in SQLite's buffer: read them through a view.
            const v = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
            places = Array.from({ length: Math.floor(blob.byteLength / 12) }, (_, i) => [0, 4, 8].map((k) => v.getInt32(i * 12 + k, true) / 100));
          } else places = r.x === null || r.x === undefined ? [] : [[Number(r.x) / 100, Number(r.y) / 100, Number(r.z) / 100]];
          out.push({
            sector: sectors.get(Number(r.sector)) ?? "",
            entry: Number(r.entry),
            class: names.get(Number(r.class)) ?? "",
            role: RoleOfCode[Number(r.role)] ?? "unknown",
            ...(blob?.byteLength ? { group: true } : {}),
            places,
          });
        }
      return out;
    },
    findThings(o) {
      const m = Math.max(0, o.margin ?? 0);
      const roles = o.roles?.length ? new Set(o.roles) : undefined;
      const limit = o.limit ?? 10000;
      const out: IndexedThing[] = [];
      // Asked for more than the limit when filtering by role, then cut.
      const rows = query.all(o.box.max[0] + m, o.box.min[0] - m, o.box.max[1] + m, o.box.min[1] - m, o.box.max[2] + m, o.box.min[2] - m, roles ? limit * 8 : limit);
      for (const r of rows) {
        const role = RoleOfCode[Number(r.role)] ?? "unknown";
        if (roles && !roles.has(role)) continue;
        const flags = Number(r.flags);
        const sector = sectors.get(Number(r.sector)) ?? "";
        out.push({
          id: `${sector}#${r.entry}`,
          sector,
          entry: Number(r.entry),
          class: names.get(Number(r.class)) ?? "",
          role,
          ...(r.resource !== null && r.resource !== undefined ? { resource: names.get(Number(r.resource)) } : {}),
          box: { min: [Number(r.minx), Number(r.miny), Number(r.minz)], max: [Number(r.maxx), Number(r.maxy), Number(r.maxz)] },
          ...(flags & IndexFlag.byPosition ? { byPosition: true } : {}),
          ...(flags & IndexFlag.copies ? { group: true } : {}),
          ...(flags & IndexFlag.shownNear ? { shownNear: true } : {}),
        });
        if (out.length >= limit) break;
      }
      return out;
    },
    leftOutIn(sector) {
      const s = db.prepare("select first, last from sectors where lower(path) = lower(?)").get(sector) as { first?: number | null; last?: number | null } | undefined;
      if (s?.first === null || s?.first === undefined || s.last === null || s.last === undefined) return 0;
      const r = db.prepare("select count(*) as n from things where id between ? and ? and (flags & ?) != 0").get(s.first, s.last, IndexFlag.wrong) as { n: number };
      return Number(r.n);
    },
    close: () => db.close(),
  };
}
