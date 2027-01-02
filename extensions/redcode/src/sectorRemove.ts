// Remove in the sector view (REDcode issue #35, docs/design/sector-plugins.md, "Remove in the sector view"): the game's
// own things taken out of the world. Nothing here writes a sector: a removal goes into an EDGEbuilder scene, through
// EDGEbuilder's command line (its issue #15), and its bake writes what ArchiveXL reads. REDcode draws what is removed
// see-through, and gives the buttons: a tool of its own in the sector view, like the one an assistant draws with.
//
// No VS Code imports, so scripts/unit.mjs checks it through dist/sectorRemove.js, with a stand-in for the command.

import { execFile } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import type { OverlayNode } from "../../../packages/world-view/src/overlayItems";
import type { SectorAction, SectorActionEvent, SectorSectionRow, SectorThing, SectorTool, SectorToolView } from "./sectorTools";

/** The first EDGEbuilder with the removals command. */
export const MinEdgebuilder = "0.14.2";

// ---- EDGEbuilder's command line ----

/** What EDGEbuilder does with a node class: takes it out or not, and whether far views still draw it after. */
export interface KindRule {
  kind: string;
  remove: boolean;
  why?: string;
  far: "gone" | "stays";
}

interface Said {
  code?: string;
  text?: string;
}

/** A report of the command's: list, add, drop or bake. */
export interface Report {
  edgebuilder?: string;
  ok?: boolean;
  done?: { did: string; id: string; sector: string; entry: number; copy?: number; parts?: number }[];
  refused?: { sector: string; entry: number; copy?: number; code: string; why: string }[];
  errors?: Said[];
  warnings?: Said[];
  kinds?: KindRule[];
  /** Of a bake. */
  removals?: number | unknown[];
  nodes?: number;
  written?: string[];
}

export interface Cli {
  /** cli.mjs. */
  file: string;
  /** The program that runs it as Node. */
  node: string;
  env?: NodeJS.ProcessEnv;
}

export interface Ran {
  exit: number;
  report?: Report;
  /** What it printed, when that is no report. */
  text: string;
}

/** Runs one command; an answer that is no JSON comes back as text. */
export function runCli(cli: Cli, args: string[], o: { timeoutMs?: number; signal?: AbortSignal } = {}): Promise<Ran> {
  return new Promise((resolve, reject) => {
    execFile(cli.node, [cli.file, ...args, "--json"], { env: { ...process.env, ...cli.env }, windowsHide: true, timeout: o.timeoutMs ?? 180_000, maxBuffer: 64 * 1024 * 1024, signal: o.signal }, (err, stdout, stderr) => {
      if (o.signal?.aborted) return reject(new Error("Stopped"));
      const exit = err ? (typeof err.code === "number" ? err.code : -1) : 0;
      let report: Report | undefined;
      try {
        const v: unknown = JSON.parse(stdout);
        if (v && typeof v === "object") report = v as Report;
      } catch {
        // Not a report.
      }
      if (!report && err && exit === -1) return reject(new Error(err.killed ? "EDGEbuilder did not answer in time" : err.message));
      resolve({ exit, report, text: `${stdout}${stderr}`.trim() });
    });
  });
}

/** What went wrong, in EDGEbuilder's words. */
const wrong = (r: Ran): string => r.report?.errors?.find((e) => e.text)?.text ?? (r.text.split(/\r?\n/).find((l) => l.trim()) || `EDGEbuilder ended with ${r.exit}`);
/** REDbridge would not start, or was not there: EDGEbuilder's own can do instead. */
const noBridge = (r: Ran): boolean => !!r.report?.errors?.some((e) => e.code === "no-redbridge" || (e.code === "redbridge" && /exited/i.test(e.text ?? "")));

export interface Rules {
  version?: string;
  /** Why nothing can be removed with this EDGEbuilder. */
  old?: string;
  kinds: Map<string, KindRule>;
}

/** The scene has nothing a bake writes, which 0.14.3 takes for a fault in every removals command, add too. */
const isEmpty = (r: Ran): boolean => !r.report?.ok && !!r.report?.errors?.some((e) => e.code === "nothing-to-bake");

/**
 * An add into a scene with nothing to bake, such as one whose last removal was put back: into a new scene in a folder
 * of its own, and from there into this one.
 */
async function addToEmpty(scene: string, add: (scene: string) => Promise<Ran>): Promise<Ran> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "redcode-removal-"));
  try {
    const made = path.join(dir, "removal.scene.json");
    const r = await add(made);
    if (!r.report?.done?.length) return r;
    type Data = { format?: number; worldEdits?: unknown[] };
    const one = JSON.parse(fs.readFileSync(made, "utf8")) as Data;
    const data = JSON.parse(fs.readFileSync(scene, "utf8").replace(/^\uFEFF/, "")) as Data;
    data.worldEdits = [...(data.worldEdits ?? []), ...(one.worldEdits ?? [])];
    // One copy, or collision pieces, need the newer format.
    data.format = Math.max(data.format ?? 1, one.format ?? 1);
    fs.writeFileSync(`${scene}.tmp`, `${JSON.stringify(data, null, 2)}\n`);
    fs.renameSync(`${scene}.tmp`, scene);
    return r;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** EDGEbuilder's rules for every node class, or that it is too old to have them. */
export async function readRules(cli: Cli): Promise<Rules> {
  // list wants a scene that is there and has something to bake: one made-up removal, in a folder of its own.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "redcode-rules-"));
  const scene = path.join(dir, "rules.scene.json");
  try {
    fs.writeFileSync(scene, JSON.stringify({ format: 3, name: "Rules", id: "0000000000000000", groups: [], objects: [], worldEdits: [{ id: "rules", action: "remove", label: "rules", node: { sector: "base\\rules.streamingsector", sectorHash: "0", entry: 0, type: "worldMeshNode" }, fingerprint: { position: [0, 0, 0] } }] }));
    const r = await runCli(cli, ["removals", "list", "--scene", scene], { timeoutMs: 30_000 });
    const version = r.report?.edgebuilder;
    // An older one does not know the command; anything else is a fault, said in its own words.
    if (r.exit !== 2 && !r.report?.kinds) return { version, old: `EDGEbuilder${version ? ` ${version}` : ""} did not say what can be removed: ${wrong(r)}`, kinds: new Map() };
    if (!r.report?.kinds) return { version, old: `Update EDGEbuilder to ${MinEdgebuilder} or later to remove things from the sector view${version ? `: the game has ${version}` : ""}.`, kinds: new Map() };
    return { version, kinds: new Map(r.report.kinds.map((k) => [k.kind.toLowerCase(), k])) };
  } finally {
    fs.rmSync(scene, { force: true });
    fs.rmdirSync(dir);
  }
}

// ---- a scene's removals ----

interface Part {
  sector: string;
  entry: number;
  kind: string;
  resource?: string;
  position?: number[];
  /** Only these copies. */
  instances?: number[];
  /** Pieces of a shared collision entry: nothing of it is drawn. */
  actors: boolean;
}

/** One removal in a scene's world edits (EDGEbuilder's docs/schema/scene-3.schema.json). */
export interface Removal extends Omit<Part, "actors"> {
  id: string;
  label: string;
  /** How many the entry places. */
  copies?: number;
  /** What was taken along: a lid, a bin's contents, collision pieces. */
  parts: Part[];
}

export interface Scene {
  file: string;
  name: string;
  /** Its own objects, which a bake writes too. */
  objects: number;
  removals: Removal[];
}

const whole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : []);

function partOf(x: Record<string, unknown>): Part | undefined {
  const node = (x.node ?? {}) as Record<string, unknown>;
  if (typeof node.sector !== "string" || !node.sector || !whole(node.entry)) return undefined;
  const print = (x.fingerprint ?? {}) as Record<string, unknown>;
  const at = Array.isArray(print.position) && print.position.length === 3 && print.position.every((n) => typeof n === "number") ? (print.position as number[]) : undefined;
  const instances = Array.isArray(x.instances) ? x.instances.filter(whole) : [];
  return {
    sector: node.sector.replace(/\//g, "\\"),
    entry: node.entry,
    kind: typeof node.type === "string" ? node.type : "",
    ...(typeof print.resource === "string" && print.resource ? { resource: print.resource } : {}),
    ...(at ? { position: at } : {}),
    ...(instances.length ? { instances } : {}),
    actors: Array.isArray(x.actors) && x.actors.length > 0,
  };
}

/** The removals in a scene file; undefined when there is no such file. Throws when it is no scene. */
export function readScene(file: string): Scene | undefined {
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, "")) as Record<string, unknown>;
  } catch (e) {
    throw new Error(`${path.basename(file)} is not a scene REDcode can read: ${e instanceof Error ? e.message : String(e)}`);
  }
  const removals = list(data?.worldEdits).flatMap((e): Removal[] => {
    const own = e.action === "remove" ? partOf(e) : undefined;
    if (!own) return [];
    const { actors: _, ...rest } = own;
    const label = typeof e.label === "string" && e.label ? e.label : `${own.kind} #${own.entry}`;
    return [{ ...rest, id: String(e.id ?? `${own.sector}#${own.entry}`), label, ...(whole(e.copies) ? { copies: e.copies } : {}), parts: list(e.parts).flatMap((p) => partOf(p) ?? []) }];
  });
  return { file, name: typeof data?.name === "string" && data.name ? data.name : path.basename(file).replace(/\.scene\.json$/i, ""), objects: list(data?.objects).length, removals };
}

/** The scenes a project has. */
export function scenesIn(projectDir: string): string[] {
  const dir = path.join(projectDir, "source", "scenes");
  try {
    return fs.readdirSync(dir).filter((n) => /\.scene\.json$/i.test(n)).sort((a, b) => a.localeCompare(b)).map((n) => path.join(dir, n));
  } catch {
    return [];
  }
}

/** The scene removals go into when the modder has chosen none. */
export const defaultScene = (projectDir: string): string => path.join(projectDir, "source", "scenes", "removals.scene.json");

/** A bake of a scene that is in the project, and whether the scene has changed since. */
export interface Baked {
  slug: string;
  changed: boolean;
  /** Its files, those that are there. */
  files: string[];
}

/** The bake a project holds of a scene, by the record EDGEbuilder keeps beside it. */
export function bakeOf(projectDir: string, scene: string): Baked | undefined {
  const dir = path.join(projectDir, "source", "raw", "edgebuilder");
  let names: string[];
  try {
    names = fs.readdirSync(dir).filter((n) => /^[a-z0-9_-]+\.bake\.json$/i.test(n));
  } catch {
    return undefined;
  }
  for (const n of names) {
    try {
      const record = path.join(dir, n);
      const r = JSON.parse(fs.readFileSync(record, "utf8")) as { file?: string; date?: string; library?: unknown };
      // One from the Library is that bake's, not this scene's.
      if (!r.file || r.library || !samePath(r.file, scene)) continue;
      const slug = n.replace(/\.bake\.json$/i, "");
      const mod = path.join(projectDir, "source", "resources", "archive", "pc", "mod");
      const world = path.join(projectDir, "source", "archive", "edgebuilder", slug);
      const files = [path.join(world, `${slug}.streamingsector`), path.join(world, `${slug}.streamingblock`), path.join(mod, `${slug}.archive.xl`), record].filter((f) => fs.existsSync(f));
      const saved = fs.existsSync(scene) ? fs.statSync(scene).mtimeMs : Infinity;
      return { slug, changed: !(Date.parse(r.date ?? "") >= saved), files };
    } catch {
      // Not a record.
    }
  }
  return undefined;
}

const samePath = (a: string, b: string) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

// ---- is an entry still what was removed? ----

/** An entry as REDbridge's sector.nodes gives it. */
export interface Entry {
  index: number;
  kind: string;
  resource?: string | null;
  transform?: { position?: number[] };
  instances?: { position?: number[] }[] | null;
}

/** Metres a thing may have moved and still be the same. */
const Near = 0.1;

/**
 * Whether the entry is still the thing that was removed. A game update renumbers a sector's entries, and a removal
 * that is kept as a number would then name something else.
 */
export function isStill(part: Part | Removal, entry: Entry | undefined): boolean {
  if (!entry || (part.kind && entry.kind.toLowerCase() !== part.kind.toLowerCase())) return false;
  if (part.resource && (entry.resource ?? "").toLowerCase() !== part.resource.toLowerCase()) return false;
  const places = [entry.transform?.position, ...(entry.instances ?? []).map((i) => i.position)].filter((p): p is number[] => p?.length === 3);
  if (part.instances?.some((i) => i >= (entry.instances?.length ?? 1))) return false;
  const at = part.position;
  return !at || places.some((p) => Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) <= Near);
}

// ---- the tool ----

/** What the command gets besides its own arguments. */
export interface BridgeArgs {
  exe?: string;
  game?: string;
}

export interface RemoveHost {
  /** EDGEbuilder's command line, or undefined when the game has no EDGEbuilder. */
  cli(): Cli | undefined;
  bridge(): BridgeArgs;
  projectDir(): string | undefined;
  /** A sector's entries, from the folder of loose files when it is given. */
  entries(sector: string, root?: string): Promise<Entry[]>;
  /** The scene the modder last chose for a project. */
  chosen(projectDir: string): string | undefined;
  choose(projectDir: string, file: string): void;
  /** Removed things hidden, not see-through. */
  hidden(): boolean;
  setHidden(on: boolean): void;
  /** Lets the modder pick the scene removals go into; undefined when they pick none. */
  pickScene(projectDir: string, scenes: string[], now: string): Promise<string | undefined>;
  /** The scene is open in EDGEbuilder in the running game, as far as REDcode can tell without asking the player. */
  openInGame(scene: string): Promise<boolean>;
  /** Runs with a notification that says how far it is, and can be stopped. */
  busy<T>(title: string, run: (say: (text: string) => void, signal: AbortSignal) => Promise<T>): Promise<T>;
  /** A message with buttons; answers the one pressed. */
  tell(level: "info" | "warning" | "error", text: string, ...buttons: string[]): Promise<string | undefined>;
  /** A short line that goes by itself. */
  say(text: string): void;
  trash(files: string[]): Promise<void>;
  openFile(file: string): void;
  packAndInstall(): void;
  /** The Project view: files came or went. */
  changed(): void;
  log(line: string): void;
}

const nameOf = (sector: string) => sector.slice(sector.lastIndexOf("\\") + 1).replace(/\.streamingsector$/i, "");
const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : more}`;
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
type Node = Extract<SectorThing, { kind: "node" }>;

const Overlay = "removed";

/** A removal by what it is: EDGEbuilder's label starts with the class, which a narrow list shows alone. */
const named = (r: Removal): string => (r.resource ? r.resource.slice(r.resource.lastIndexOf("\\") + 1) : r.label).slice(0, 200);

/** How many things went along with a removal; its collision goes with nearly every one, so that is not said. */
const along = (r: Removal): number => r.parts.filter((p) => !p.actors).length;

/** Meshes drawn in place of many others from far away. EDGEbuilder's rules name only the entities' own. */
const StandIns = ["worldCookedGenericProxyMeshNode", "worldGenericProxyMeshNode", "worldBuildingProxyMeshNode", "worldRoadProxyMeshNode", "worldTerrainProxyMeshNode", "worldDestructibleEntityProxyMeshNode", "worldDestructibleProxyMeshNode"];
const NoStandIn = "A stand-in mesh for far views, which EDGEbuilder does not take out. Remove what it stands for.";

/**
 * Remove and Restore in the sector view, with `tool`, REDcode's own registration there. refresh() after the project,
 * the game folder or a setting changed.
 */
export function offerRemove(tool: SectorTool, host: RemoveHost): { refresh(): void; dispose(): void } {
  let rules: { key: string; now: Rules } | undefined;
  let watcher: fs.FSWatcher | undefined;
  let watched = "";
  let gone = false;
  /** A sector's entries while its file and the game stay the same; the last few. */
  const read = new Map<string, Promise<Entry[]>>();

  // ---- what the view shows ----

  /** The folder a view reads its sectors from: its project's source/archive when it shows a project's file. */
  const rootOf = (view: SectorToolView, sector: string): string | undefined => {
    if (!/^file:/i.test(view.uri)) return undefined;
    let file: string;
    try {
      file = path.normalize(fileURLToPath(view.uri));
    } catch {
      return undefined;
    }
    const tail = path.normalize(view.sector.replace(/\\/g, path.sep));
    if (!file.toLowerCase().endsWith(path.sep + tail.toLowerCase())) return undefined;
    const root = file.slice(0, file.length - tail.length - 1);
    return fs.existsSync(path.join(root, ...sector.split("\\"))) ? root : undefined;
  };
  const entriesOf = (sector: string, root?: string): Promise<Entry[]> => {
    const stamp = root ? fs.statSync(path.join(root, ...sector.split("\\"))).mtimeMs : 0;
    const key = `${sector}|${root ?? ""}|${stamp}`.toLowerCase();
    const had = read.get(key);
    if (had) return had;
    const now = host.entries(sector, root);
    read.set(key, now);
    now.catch(() => read.delete(key));
    if (read.size > 12) read.delete(read.keys().next().value!);
    return now;
  };

  const sceneOf = (dir: string): string => {
    const chosen = host.chosen(dir);
    return chosen && fs.existsSync(chosen) ? chosen : defaultScene(dir);
  };
  const current = (): { dir: string; file: string; scene?: Scene; bad?: string } | undefined => {
    const dir = host.projectDir();
    if (!dir) return undefined;
    const file = sceneOf(dir);
    try {
      return { dir, file, scene: readScene(file) };
    } catch (e) {
      return { dir, file, bad: message(e) };
    }
  };

  /** One drawing at a time for each view, and the last one asked for counts. */
  const turns = new Map<SectorToolView, number>();
  const draw = async (view: SectorToolView): Promise<void> => {
    const turn = (turns.get(view) ?? 0) + 1;
    turns.set(view, turn);
    const stale = () => gone || !view.open || turns.get(view) !== turn;
    const at = rules && !rules.now.old ? current() : undefined;
    const removals = at?.scene?.removals ?? [];
    const baked = at ? bakeOf(at.dir, at.file) : undefined;
    if (!at || (!removals.length && !baked && !at.bad)) {
      view.clearOverlay(Overlay);
      view.setSection(null);
      return;
    }
    if (at.bad) return view.setSection({ text: at.bad.slice(0, 300), buttons: [{ id: "open", label: "Open Scene" }, { id: "scene", label: "Other Scene..." }] });

    // A removal is drawn only on an entry that still is what was removed. The view's own sector comes first.
    const sectors = [...new Map(removals.flatMap((r) => [r, ...r.parts.filter((p) => !p.actors)]).map((p) => [p.sector.toLowerCase(), p.sector])).values()].sort((a, b) => Number(same(b, view.sector)) - Number(same(a, view.sector)));
    const entries = new Map<string, Map<number, Entry> | string>();
    for (const sector of sectors) {
      try {
        entries.set(sector.toLowerCase(), new Map((await entriesOf(sector, rootOf(view, sector))).map((e) => [e.index, e])));
      } catch (e) {
        host.log(`Removals: ${sector} could not be read: ${message(e)}`);
        entries.set(sector.toLowerCase(), message(e));
      }
      if (stale()) return;
    }
    const found = (p: Part | Removal): boolean | undefined => {
      const all = entries.get(p.sector.toLowerCase());
      return typeof all === "object" ? isStill(p, all.get(p.entry)) : undefined;
    };
    const look: OverlayNode["look"] = host.hidden() ? "hide" : "ghost";
    const nodes = new Map<string, OverlayNode>();
    const add = (p: Part | Removal) => {
      if (!found(p)) return;
      for (const copy of p.instances ?? [undefined]) nodes.set(`${p.sector}#${p.entry}.${copy}`.toLowerCase(), { sector: p.sector, entry: p.entry, ...(copy !== undefined ? { copy } : {}), look });
    };
    for (const r of removals) {
      add(r);
      if (found(r)) for (const p of r.parts) if (!p.actors) add(p);
    }
    if (nodes.size) view.setOverlay(Overlay, { title: look === "hide" ? "Removed (hidden)" : "Removed", items: [], nodes: [...nodes.values()] });
    else view.clearOverlay(Overlay);

    const lost = removals.filter((r) => found(r) === false);
    const row = (r: Removal, parent?: string): SectorSectionRow => {
      const copies = r.instances?.length ? (r.instances.length === 1 ? `copy ${r.instances[0] + 1}` : `copies ${r.instances.map((i) => i + 1).join(", ")}`) + (r.copies ? ` of ${r.copies}` : "") : r.copies ? `all ${r.copies} copies` : "";
      const detail = [
        found(r) === false ? "find it again in EDGEbuilder" : "",
        copies,
        along(r) ? `with ${along(r)} more` : "",
        rules?.now.kinds.get(r.kind.toLowerCase())?.far === "stays" ? "still seen from far away" : "",
      ].filter((x) => x);
      return {
        id: `r|${r.id}`,
        label: named(r),
        ...(detail.length ? { detail: detail.join(" · ").slice(0, 300) } : {}),
        ...(parent ? { parent } : {}),
        buttons: [{ id: "restore", label: "Restore" }],
        ...(found(r) ? { thing: { sector: r.sector, entry: r.entry, ...(r.instances?.length === 1 ? { copy: r.instances[0] } : {}) } } : {}),
      };
    };
    const rows: SectorSectionRow[] = removals.filter((r) => same(r.sector, view.sector)).map((r) => row(r));
    for (const sector of [...new Map(removals.map((r) => [r.sector.toLowerCase(), r.sector])).values()].filter((s) => !same(s, view.sector))) {
      const there = removals.filter((r) => same(r.sector, sector));
      rows.push({ id: `s|${sector}`, label: nameOf(sector), detail: many(there.length, "removal"), buttons: [{ id: "sector", label: "Open" }] }, ...there.map((r) => row(r, `s|${sector}`)));
    }
    const replaced = [...new Set(removals.filter((r) => fs.existsSync(path.join(at.dir, "source", "archive", ...r.sector.split("\\")))).map((r) => nameOf(r.sector)))];
    const left = removals.length + (at.scene?.objects ?? 0) > 0;
    const text = [
      !left ? "Nothing is removed now, but the last bake is still in the project." : baked && !baked.changed ? "Baked. Pack and install the mod to see it in the game." : baked ? "Changed since the last bake." : "Nothing changes in the game until you bake, pack and install.",
      lost.length ? `${many(lost.length, "removal")} no longer ${lost.length === 1 ? "fits" : "fit"} the sector, as after a game update: find ${lost.length === 1 ? "it" : "them"} again in EDGEbuilder in the game.` : "",
      replaced.length ? `The project has its own ${replaced.slice(0, 2).join(" and ")}${replaced.length > 2 ? ` and ${replaced.length - 2} more` : ""}: nothing is taken out of a sector the mod replaces.` : "",
    ].filter((x) => x).join(" ");
    view.setSection({
      title: `Scene: ${(at.scene?.name ?? path.basename(at.file)).slice(0, 60)}`,
      text: text.slice(0, 300),
      buttons: [
        left ? { id: "bake", label: "Bake" } : { id: "unbake", label: "Take Out" },
        ...(nodes.size ? [{ id: "hide", label: look === "hide" ? "Ghost Them" : "Hide Them" }] : []),
        { id: "scene", label: "Other Scene..." },
      ],
      rows,
    });
  };
  const drawAll = () => {
    for (const v of tool.views) void draw(v).catch((e: unknown) => host.log(`Removals: ${message(e)}`));
  };

  /** The scene's folder, watched while it is there: EDGEbuilder in the game writes scenes too. */
  let soon: ReturnType<typeof setTimeout> | undefined;
  const watch = () => {
    const at = current();
    const dir = at && tool.views.length ? path.dirname(at.file) : "";
    if (dir === watched && (watcher || !dir)) return;
    watcher?.close();
    watcher = undefined;
    watched = dir;
    if (!dir || !fs.existsSync(dir)) return;
    try {
      watcher = fs.watch(dir, () => {
        clearTimeout(soon);
        soon = setTimeout(drawAll, 200);
      });
      watcher.on("error", () => {
        watcher?.close();
        watcher = undefined;
      });
      watcher.unref();
    } catch {
      // Not watched: drawn again after REDcode's own changes.
    }
  };

  // ---- the buttons ----
  const setButtons = () => {
    if (!rules) return tool.setActions([]);
    const kinds = rules.now.kinds;
    const not = Object.fromEntries([
      ...(kinds.size ? StandIns.filter((k) => !kinds.has(k.toLowerCase())).map((k) => [k, NoStandIn]) : []),
      ...[...kinds.values()].filter((k) => !k.remove).map((k) => [k.kind, (k.why ?? "EDGEbuilder does not take this kind out.").slice(0, 300)]),
    ]);
    const on = { where: "picked", for: "things" } as const;
    const actions: SectorAction[] = [
      { ...on, id: "remove", label: "Remove", marked: false, title: "Takes it out of the world with your mod, with its collision and what lies in it. The game's files stay as they are", ...(Object.keys(not).length ? { not } : {}) },
      { ...on, id: "removeAll", label: "Remove All Copies", marked: false, copies: true, title: "Takes out every copy this entry of the sector places", ...(Object.keys(not).length ? { not } : {}) },
      { ...on, id: "restore", label: "Restore", marked: true, title: "Puts it back: your mod no longer takes it out" },
      { ...on, id: "restoreAll", label: "Restore All Copies", marked: true, copies: true, title: "Puts back every copy this entry of the sector places" },
    ];
    tool.setActions(rules.now.old ? actions.slice(0, 1) : actions);
  };
  /** The rules of the EDGEbuilder that is there now: read when it changes. */
  let checking: Promise<void> | undefined;
  const check = (): Promise<void> => (checking ??= checkNow().finally(() => (checking = undefined)));
  const checkNow = async (): Promise<void> => {
    const cli = host.cli();
    const key = cli && fs.existsSync(cli.file) ? `${cli.file}|${fs.statSync(cli.file).mtimeMs}` : "";
    if (!cli || !key) {
      rules = undefined;
    } else if (rules?.key !== key) {
      try {
        const now = await readRules(cli);
        rules = { key, now };
        host.log(`Removals: EDGEbuilder ${now.version ?? "of an unknown version"}${now.old ? `, which cannot do it: ${now.old}` : `, ${now.kinds.size} node classes`}.`);
      } catch (e) {
        rules = undefined;
        host.log(`Removals: EDGEbuilder's command did not run: ${message(e)}`);
      }
    }
    if (gone) return;
    setButtons();
    watch();
    drawAll();
  };

  // ---- what the buttons do, one after another ----
  // Nothing in here waits for an answer to a message: one left in the bell would hold up every button after it.
  let line: Promise<unknown> = Promise.resolve();
  const inTurn = (run: () => Promise<void>) => {
    line = line.then(run).catch((e: unknown) => {
      if (gone) return;
      host.log(`Removals: ${message(e)}`);
      if (message(e) !== "Stopped") void host.tell("error", message(e));
    });
  };
  const done = () => {
    host.changed();
    watch();
    drawAll();
  };
  /** The project and its scene, when they can be written. */
  const ready = async (): Promise<{ dir: string; file: string; cli: Cli } | undefined> => {
    const cli = host.cli();
    if (rules?.now.old) return void host.tell("warning", rules.now.old);
    if (!cli || !rules) return void host.tell("warning", "EDGEbuilder is not in the game's REDnode apps any more, and it is what takes things out.");
    const dir = host.projectDir();
    if (!dir) return void host.tell("warning", "Open a project first: what you remove is kept in it.");
    const file = sceneOf(dir);
    if (await host.openInGame(file)) return void host.tell("warning", `${path.basename(file)} is open in EDGEbuilder in the game, which would write over this. Open another scene there, or remove it there.`);
    return { dir, file, cli };
  };
  /** A command that reads the sector, with REDcode's REDbridge, or EDGEbuilder's own when that one does not start. */
  const withBridge = async (cli: Cli, args: string[], signal: AbortSignal): Promise<Ran> => {
    const { exe, game } = host.bridge();
    const on = [...args, ...(game ? ["--game", game] : [])];
    const r = await runCli(cli, exe ? [...on, "--bridge", exe] : on, { signal });
    if (!exe || !noBridge(r)) return r;
    host.log(`Removals: EDGEbuilder could not use ${exe}: ${wrong(r)} Trying the REDbridge it finds itself.`);
    return runCli(cli, on, { signal });
  };

  const remove = async (e: SectorActionEvent, all: boolean, anyway = false): Promise<void> => {
    const at = await ready();
    if (!at) return;
    const wanted = new Map<string, Node>();
    const refused: string[] = [];
    let asked = 0;
    for (const t of [...e.things, ...e.left]) {
      if (t.kind !== "node") continue;
      const copy = all ? undefined : t.copy;
      // The rules say it at once; EDGEbuilder would read the sector first.
      if (t.class && !rules?.now.kinds.get(t.class.toLowerCase())?.remove) {
        asked++;
        refused.push(rules?.now.kinds.get(t.class.toLowerCase())?.why ?? (StandIns.some((k) => same(k, t.class!)) ? NoStandIn : `EDGEbuilder does not take out a ${t.class}.`));
        continue;
      }
      wanted.set(`${t.sector}#${t.entry}.${copy}`.toLowerCase(), { ...t, copy });
    }
    for (const sector of new Set([...wanted.values()].map((t) => t.sector))) {
      const own = path.join(at.dir, "source", "archive", ...sector.split("\\"));
      if (anyway || !fs.existsSync(own)) continue;
      const shown = !!rootOf(e.view, sector);
      const open = shown ? undefined : "Open My Copy";
      void host.tell("warning", `Your project has its own copy of ${nameOf(sector)}, and nothing is taken out of a sector the mod replaces. ${shown ? "Delete the entry in the Tree instead." : "Delete the entry in your copy instead."}`, ...(open ? [open] : []), "Remove Anyway").then((pick) => {
        if (pick === open && open) host.openFile(own);
        else if (pick === "Remove Anyway") inTurn(() => remove(e, all, true));
      });
      return;
    }
    const things = [...wanted.values()];
    asked += things.length;
    const say = () => {
      if (refused.length) void host.tell("warning", `${asked > 1 ? `${many(refused.length, "thing")} of ${asked} stayed: ` : ""}${[...new Set(refused)].join(" ")}`);
    };
    if (!things.length) return say();
    fs.mkdirSync(path.dirname(at.file), { recursive: true });
    let out = 0;
    const ids = new Set<string>();
    let stopped = false;
    await host.busy(things.length === 1 ? "removing it" : `removing ${many(things.length, "thing")}`, async (tell, signal) => {
      for (const [i, t] of things.entries()) {
        if (signal.aborted) return;
        if (things.length > 1) tell(`${i + 1} of ${things.length}`);
        // One of one is the entry itself to EDGEbuilder.
        const copies = t.copy === undefined ? 0 : ((await entriesOf(t.sector, rootOf(e.view, t.sector)).catch(() => [])).find((x) => x.index === t.entry)?.instances?.length ?? 1);
        const root = rootOf(e.view, t.sector);
        let r: Ran;
        try {
          const add = (scene: string) => withBridge(at.cli, ["removals", "add", "--scene", scene, "--sector", t.sector, "--entry", String(t.entry), ...(copies > 1 ? ["--copy", String(t.copy)] : []), ...(root ? ["--root", root] : [])], signal);
          r = await add(at.file);
          if (isEmpty(r)) r = await addToEmpty(at.file, add);
        } catch (err) {
          if (!signal.aborted) throw err;
          stopped = true;
          return;
        }
        for (const x of r.report?.refused ?? []) refused.push(x.why);
        for (const x of r.report?.warnings ?? []) host.log(`Removals: ${x.text}`);
        for (const x of r.report?.done ?? []) {
          out++;
          ids.add(x.id);
        }
        if (!r.report?.ok && !r.report?.refused?.length) throw new Error(`${out ? `${many(out, "thing")} removed, then it stopped. ` : ""}${wrong(r)}`);
      }
    }).finally(() => {
      if (out) done();
    });
    const more = (readScene(at.file)?.removals ?? []).filter((r) => ids.has(r.id)).reduce((n, r) => n + along(r), 0);
    host.log(`Removals: ${many(out, "thing")} into ${at.file}${more ? `, with ${more} more that lie there` : ""}${stopped ? ", then stopped" : ""}.`);
    if (refused.length) say();
    else if (out) host.say(`removed ${many(out, "thing")}${more ? ` with ${more} more` : ""}. Bake in the Tools tab when you are done`);
  };

  /** Drops removals: whole ones, or one copy out of one. */
  const drop = async (at: { file: string; cli: Cli }, wanted: { r: Removal; copy?: number }[]): Promise<void> => {
    let back = 0;
    const refused: string[] = [];
    try {
      for (const { r, copy } of wanted) {
        const one = await runCli(at.cli, ["removals", "drop", "--scene", at.file, "--sector", r.sector, "--entry", String(r.entry), ...(copy !== undefined ? ["--copy", String(copy)] : [])]);
        for (const x of one.report?.refused ?? []) refused.push(x.why);
        back += one.report?.done?.length ?? 0;
        if (!one.report?.ok && !one.report?.refused?.length) throw new Error(wrong(one));
      }
    } finally {
      if (back) done();
    }
    if (refused.length) void host.tell("warning", [...new Set(refused)].join(" "));
    else if (back) host.say(`put back ${wanted.length === 1 ? named(wanted[0].r) : many(back, "thing")}`);
  };
  const restore = async (e: SectorActionEvent, all: boolean): Promise<void> => {
    const at = await ready();
    const removals = at && readScene(at.file)?.removals;
    if (!at || !removals) return;
    const wanted = new Map<string, { r: Removal; copy?: number }>();
    for (const t of e.things) {
      if (t.kind !== "node") continue;
      const own = removals.find((r) => same(r.sector, t.sector) && r.entry === t.entry);
      // Something taken along comes back with what it lay on.
      const r = own ?? removals.find((x) => x.parts.some((p) => !p.actors && same(p.sector, t.sector) && p.entry === t.entry));
      if (!r) continue;
      const copy = own && !all && t.copy !== undefined && (own.instances?.length || (own.copies ?? 1) > 1) ? t.copy : undefined;
      if (!wanted.has(r.id)) wanted.set(copy === undefined ? r.id : `${r.id}.${copy}`, { r, ...(copy !== undefined ? { copy } : {}) });
    }
    await drop(at, [...wanted.values()]);
  };

  const bake = async (): Promise<void> => {
    const at = await ready();
    if (!at) return;
    const r = await host.busy("baking the scene into the project", (_say, signal) => withBridge(at.cli, ["bake", at.file, "--project", at.dir], signal));
    for (const x of [...(r.report?.errors ?? []), ...(r.report?.warnings ?? [])]) host.log(`Bake: ${x.code ?? ""} ${x.text}`);
    if (!r.report?.ok) throw new Error(`Nothing was baked: ${wrong(r)}`);
    for (const f of r.report.written ?? []) host.log(`Bake: wrote ${f}`);
    done();
    // The report counts each collision piece's entry too.
    const n = readScene(at.file)?.removals.length ?? 0;
    const bad = (r.report.warnings ?? []).filter((w) => w.code === "removal-refused" || w.code === "sector-replaced").map((w) => w.text);
    const text = `Baked ${many(n, "removal")}${r.report.nodes ? ` and ${many(r.report.nodes, "object")}` : ""} into the project.`;
    void host.tell(bad.length ? "warning" : "info", `${text} ${bad.length ? bad.join(" ") : "Pack and install the mod to see it in the game."}`, "Pack and Install").then((pick) => pick && host.packAndInstall());
  };
  const unbake = async (): Promise<void> => {
    const dir = host.projectDir();
    const baked = dir ? bakeOf(dir, sceneOf(dir)) : undefined;
    if (!baked?.files.length) return;
    await host.trash(baked.files);
    done();
    host.say("the bake is out of the project, in the Recycle Bin");
  };
  const other = async (): Promise<void> => {
    const dir = host.projectDir();
    if (!dir) return;
    const file = await host.pickScene(dir, scenesIn(dir), sceneOf(dir));
    if (!file) return;
    // Read first: a file that is no scene is not taken.
    readScene(file);
    host.choose(dir, file);
    watch();
    drawAll();
  };

  const subscriptions: { dispose(): void }[] = [
    tool.onDidOpenView(() => void check()),
    tool.onDidCloseView((v) => {
      turns.delete(v);
      watch();
    }),
    tool.onDidRunAction((e) => {
      if (e.action === "remove" || e.action === "removeAll") inTurn(() => remove(e, e.action === "removeAll"));
      else if (e.action === "restore" || e.action === "restoreAll") inTurn(() => restore(e, e.action === "restoreAll"));
    }),
    tool.onDidUseSection((e) => {
      if (!e.button) return;
      if (e.row?.startsWith("r|") && e.button === "restore") {
        inTurn(async () => {
          const at = await ready();
          const r = at && readScene(at.file)?.removals.find((x) => x.id === e.row!.slice(2));
          if (at && r) await drop(at, [{ r }]);
        });
      } else if (e.row?.startsWith("s|")) inTurn(async () => void (await tool.open(e.row!.slice(2))));
      else if (e.button === "bake") inTurn(bake);
      else if (e.button === "unbake") inTurn(unbake);
      else if (e.button === "scene") inTurn(other);
      else if (e.button === "open") inTurn(async () => {
        const dir = host.projectDir();
        if (dir) host.openFile(sceneOf(dir));
      });
      else if (e.button === "hide") {
        host.setHidden(!host.hidden());
        drawAll();
      }
    }),
  ];
  if (tool.views.length) void check();
  return {
    refresh: () => {
      if (tool.views.length) void check();
    },
    dispose: () => {
      gone = true;
      clearTimeout(soon);
      watcher?.close();
      for (const s of subscriptions) s.dispose();
    },
  };
}
