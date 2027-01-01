// An assistant draws in the sector view (REDcode issue #35, docs/design/sector-plugins.md, P5): redcode-mcp asks, and a
// REDcode window on this PC draws the overlay under the name Assistant, as any tool does through REDcodeApi.sectorView.
// No VS Code imports: redcode-mcp bundles it too.
//
// How they talk: the one that asks makes the folder sector-view\<id> in %LOCALAPPDATA%\REDcode and writes
// sector-view-request.json there. An overlay to draw is taken by one window, the first to make the file "claim" in that
// folder, which then writes answer.json; one to take away is for every window, and each that had some answers.
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { checkColour, checkItems, checkMeshLooks, checkNodes, checkPoint, checkText, type GamePoint } from "../../../packages/world-view/src/overlayItems";
import { stateDir } from "./gameRun";
import type { SectorOverlay, SectorTool, SectorToolView } from "./sectorTools";

/** An overlay to draw, as plain data. */
export interface OverlayAsk {
  /** A sector's game path, or a file on disk (a project's copy). One that is open is drawn in where it is open. */
  sector?: string;
  /** In place of sector: the sector with the most things round this place. Where neither is given, the overlay's own first place says. */
  position?: GamePoint;
  /** The overlay's id: the same one again draws it anew. */
  id: string;
  overlay: SectorOverlay;
  /** The view comes forward and its camera goes to the overlay. */
  show: boolean;
}

export interface OverlayAnswer {
  /** The opened sector's game path. */
  sector: string;
  /** Its tab's document. */
  uri: string;
  overlay: string;
  items: number;
  /** The camera went there; false when it was not asked to, or nothing of it is there. */
  shown: boolean;
  /** What of it is not in the view, in words; not there while the sector or its meshes are still on their way. */
  problems?: string[];
  /** Every overlay of an assistant's in that view now. */
  overlays: string[];
  /** The window's workspace. */
  window?: string;
}

/** What to take away: one overlay or all, in one sector's view or in all. */
export interface ClearAsk {
  sector?: string;
  id?: string;
}

export interface Cleared {
  sector: string;
  overlay: string;
}

type Request = { id: string; at: string } & ({ kind: "set"; ask: OverlayAsk } | { kind: "clear"; ask: ClearAsk });

const FileName = "sector-view-request.json";
const requestFile = () => path.join(stateDir(), FileName);
const answersDir = (id: string) => path.join(stateDir(), "sector-view", id);
/** A request older than this is left alone: a window that starts later does not act on it. */
const FreshMs = 10_000;
/** How long an answer waits for the sector and the overlay's meshes: a large sector's first load takes longer. */
const ProblemsMs = 30_000;

function write(file: string, value: unknown): void {
  const part = `${file}.${process.pid}.part`;
  fs.writeFileSync(part, JSON.stringify(value));
  fs.renameSync(part, file);
}

function read<T>(file: string): T | undefined {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return undefined;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isFile = (sector: string) => path.win32.isAbsolute(sector) && !sector.startsWith("\\");

// ---- what an assistant gives, made into an overlay ----

const numbers = (v: unknown, n: number): v is number[] => Array.isArray(v) && v.length === n && v.every((x) => typeof x === "number");
/** [x, y, z], as REDbridge and the other sector tools write a place, is { x, y, z } too. */
const place = (v: unknown): unknown => (numbers(v, 3) ? { x: v[0], y: v[1], z: v[2] } : v);

/** An item as it was given, with lists for places and quaternions taken too, and a number for an id where it has none. */
function readItem(v: unknown, i: number): unknown {
  if (!v || typeof v !== "object" || Array.isArray(v)) return v;
  const o: Record<string, unknown> = { id: String(i + 1), ...(v as Record<string, unknown>) };
  for (const k of ["position", "size", "scale"]) if (o[k] !== undefined) o[k] = place(o[k]);
  if (Array.isArray(o.outline)) o.outline = o.outline.map(place);
  if (numbers(o.rotation, 4)) o.rotation = { i: o.rotation[0], j: o.rotation[1], k: o.rotation[2], r: o.rotation[3] };
  return o;
}

/** An assistant's call, checked whole before any window hears of it: what is wrong is said, and nothing opens. */
export function readOverlayAsk(v: { sector?: unknown; position?: unknown; id?: unknown; title?: unknown; colour?: unknown; items?: unknown; nodes?: unknown; meshes?: unknown; show?: unknown }): OverlayAsk {
  const title = checkText(v.title, "title", 100).trim();
  const colour = checkColour(v.colour, "colour");
  const items = checkItems(Array.isArray(v.items) ? v.items.map(readItem) : (v.items ?? []), "items");
  let sector = v.sector === undefined ? undefined : checkText(v.sector, "sector", 1000).trim();
  if (sector !== undefined) {
    if (!isFile(sector)) sector = sector.replace(/\//g, "\\");
    if (!/\.streamingsector$/i.test(sector)) throw new Error("sector is a .streamingsector: its game path, or a file on disk");
  }
  let position = v.position === undefined ? undefined : checkPoint(place(v.position), "position");
  if (sector && position) throw new Error("Give sector or position, not both: a place in a sector is an item of the overlay");
  const nodes = v.nodes === undefined ? [] : (v.nodes as SectorOverlay["nodes"] & object);
  const named = checkNodes(nodes, "nodes", sector && !isFile(sector) ? sector : "the.streamingsector");
  const meshes = v.meshes === undefined ? [] : checkMeshLooks(v.meshes, "meshes");
  if (!items.length && !named.length && !meshes.length) throw new Error("The overlay is empty: give items, nodes or meshes");
  if (!sector && !position) {
    const first = items[0];
    const node = nodes.find((n) => n.sector);
    if (first) position = first.kind === "volume" ? first.outline[0] : first.position;
    else if (node) sector = node.sector!.replace(/\//g, "\\");
    else throw new Error("Give sector: nothing in this overlay says where it is");
  }
  if (!sector && nodes.some((n) => !n.sector)) throw new Error("nodes name entries of a sector: give sector, or a sector on each of them");
  return {
    ...(sector ? { sector } : { position }),
    id: v.id === undefined ? title : checkText(v.id, "id", 200).trim(),
    overlay: { title, items, ...(nodes.length ? { nodes } : {}), ...(meshes.length ? { meshes } : {}), ...(colour ? { colour } : {}), visible: true },
    show: v.show !== false,
  };
}

// ---- the asking side ----

/** One request, and what came of it; the folder this makes is taken away again. */
async function asking<T>(request: Request, answers: (dir: string) => Promise<T>): Promise<T> {
  const dir = answersDir(request.id);
  fs.mkdirSync(dir, { recursive: true });
  try {
    write(requestFile(), request);
    return await answers(dir);
  } finally {
    // The request stays only when a later one has taken its place.
    if (read<Request>(requestFile())?.id === request.id) fs.rmSync(requestFile(), { force: true });
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

let count = 0;
const newId = () => `${process.pid}-${Date.now()}-${++count}`;

/** Has a REDcode window draw an overlay; throws with why when none does. */
export function askOverlay(ask: OverlayAsk, o: { claimMs?: number; answerMs?: number } = {}): Promise<OverlayAnswer> {
  return asking({ id: newId(), at: new Date().toISOString(), kind: "set", ask }, async (dir) => {
    const taken = Date.now() + (o.claimMs ?? 6000);
    while (!fs.existsSync(path.join(dir, "claim"))) {
      if (Date.now() > taken) throw new Error("No REDcode window answered. The sector view is REDcode's, in VS Code: the modder has to have VS Code open with a REDcode later than 0.10.20.");
      await sleep(100);
    }
    // A sector opens in seconds; finding the one at a place can take a minute without the world index.
    const end = Date.now() + (o.answerMs ?? 180_000);
    for (;;) {
      const a = read<{ error?: string; result?: OverlayAnswer }>(path.join(dir, "answer.json"));
      if (a?.error) throw new Error(a.error);
      if (a?.result) return a.result;
      if (Date.now() > end) throw new Error("A REDcode window took the overlay and did not finish: its sector view may still be opening.");
      await sleep(100);
    }
  });
}

/** Has every REDcode window take the assistants' overlays away, and answers which went. */
export function askClear(ask: ClearAsk, waitMs = 2500): Promise<Cleared[]> {
  return asking({ id: newId(), at: new Date().toISOString(), kind: "clear", ask }, async (dir) => {
    await sleep(waitMs);
    return fs.readdirSync(dir).filter((f) => f.endsWith(".json")).flatMap((f) => read<Cleared[]>(path.join(dir, f)) ?? []);
  });
}

// ---- a window's side ----

/** Whether a view shows the sector named: by its game path, or by its file. */
export function isView(view: Pick<SectorToolView, "sector" | "uri">, sector: string): boolean {
  if (!isFile(sector)) return view.sector.replace(/\//g, "\\").toLowerCase() === sector.replace(/\//g, "\\").toLowerCase();
  if (!/^file:/i.test(view.uri)) return false;
  try {
    return path.win32.normalize(fileURLToPath(view.uri)).toLowerCase() === path.win32.normalize(sector).toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Draws what assistants ask for with `tool`, REDcode's own registration in the sector view. A window that has the sector
 * open takes it before the one in front, and that one before the others. Under its overlays the modder has Take Away.
 */
export function answerOverlays(tool: SectorTool, o: { focused: () => boolean; workspace: () => string | undefined; log: (line: string) => void }): { dispose(): void } {
  /** Each view's overlays, by id, for Take Away and for what an answer says. */
  const drawn = new Map<SectorToolView, Set<string>>();
  const clear = (view: SectorToolView, id?: string): string[] => {
    const has = drawn.get(view);
    const gone = [...(has ?? [])].filter((x) => id === undefined || x === id);
    for (const x of gone) {
      view.clearOverlay(x);
      has!.delete(x);
    }
    if (has && !has.size) {
      drawn.delete(view);
      view.setSection(null);
    }
    return gone;
  };

  const draw = async (ask: OverlayAsk): Promise<OverlayAnswer> => {
    const open = ask.sector ? tool.views.find((v) => isView(v, ask.sector!)) : undefined;
    const view = open && !ask.show ? open : await tool.open(open?.uri ?? ask.sector ?? { position: ask.position! });
    view.setOverlay(ask.id, ask.overlay);
    const has = drawn.get(view) ?? new Set();
    drawn.set(view, has.add(ask.id));
    view.setSection({ buttons: [{ id: "clear", label: "Take Away" }] }, { show: ask.show });
    const shown = ask.show && (await view.show({ overlay: ask.id }));
    // What is not there has to reach the assistant, or it tells the modder of a mark nobody sees.
    const problems = await Promise.race([view.problems(ask.id).catch(() => undefined), sleep(ProblemsMs).then(() => undefined)]);
    o.log(`sector view: an assistant drew "${ask.overlay.title}" in ${view.sector}`);
    return { sector: view.sector, uri: view.uri, overlay: ask.id, items: ask.overlay.items.length, shown, ...(problems ? { problems } : {}), overlays: [...has], window: o.workspace() };
  };

  const take = async (dir: string, ask: OverlayAsk): Promise<void> => {
    try {
      // Made new or not at all: the first window wins. With no folder the one that asked has given up.
      fs.writeFileSync(path.join(dir, "claim"), String(process.pid), { flag: "wx" });
    } catch {
      return;
    }
    let answer: { error?: string; result?: OverlayAnswer };
    try {
      answer = { result: await draw(ask) };
    } catch (e) {
      answer = { error: e instanceof Error ? e.message : String(e) };
      o.log(`sector view: an assistant's overlay was not drawn: ${answer.error}`);
    }
    try {
      write(path.join(dir, "answer.json"), answer);
    } catch {
      // The one that asked has gone.
    }
  };

  let seen = "";
  const check = (): void => {
    const r = read<Request>(requestFile());
    if (!r?.id || r.id === seen || !/^[\w-]+$/.test(r.id)) return;
    seen = r.id;
    if (!(Math.abs(Date.now() - Date.parse(r.at)) <= FreshMs)) return;
    const dir = answersDir(r.id);
    if (r.kind === "set") {
      const has = !!r.ask.sector && tool.views.some((v) => isView(v, r.ask.sector!));
      setTimeout(() => void take(dir, r.ask), (has ? 0 : 400) + (o.focused() ? 0 : 200));
    } else if (r.kind === "clear") {
      const gone = [...drawn.keys()].filter((v) => !r.ask.sector || isView(v, r.ask.sector)).flatMap((view) => clear(view, r.ask.id).map((overlay) => ({ sector: view.sector, overlay })));
      if (!gone.length) return;
      o.log(`sector view: an assistant took ${gone.length} overlay(s) away`);
      try {
        write(path.join(dir, `${process.pid}-${Math.random().toString(36).slice(2)}.json`), gone);
      } catch {
        // The one that asked has gone.
      }
    }
  };

  const subscriptions: { dispose(): void }[] = [
    tool.onDidCloseView((v) => void drawn.delete(v)),
    tool.onDidUseSection((e) => {
      if (e.button === "clear" && !e.row) clear(e.view);
    }),
  ];
  try {
    fs.mkdirSync(stateDir(), { recursive: true });
    const watcher = fs.watch(stateDir(), (_event, file) => {
      if (!file || file.toLowerCase() === FileName) setTimeout(check, 50);
    });
    watcher.on("error", () => undefined);
    watcher.unref();
    subscriptions.push({ dispose: () => watcher.close() });
  } catch {
    // No watch: assistants are told that no window answered.
  }
  return { dispose: () => subscriptions.forEach((s) => s.dispose()) };
}
