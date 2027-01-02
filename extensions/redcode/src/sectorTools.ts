// Other tools in the sector view (REDcode issue #35, docs/design/sector-plugins.md, P1 to P4): a tool registers, gets
// a handle for each open sector view, and hands it overlays to draw as data, with looks for the sector's own things;
// what the modder picks, selects and moves comes back as an event, and a place clicked as an answer. Its buttons and
// its section of rows (toolPanel.ts) are drawn from data too, and a press comes back. None of a tool's code runs in the page, and nothing here writes a sector.
//
// No VS Code imports, so scripts/unit.mjs checks it through dist/sectorTools.js. The events have the shape of
// vscode.Event, so the API hands them out as they are.

import { checkColour, checkItem, checkItems, checkMeshLooks, checkNodes, checkPoint, checkText, MaxOverlayItems, type GamePoint, type HandleMode, type Overlay, type OverlayChange, type OverlayItem, type OverlayMeshLook, type OverlayNode } from "../../../packages/world-view/src/overlayItems";
import { checkActions, checkToolSection, type SectorAction, type SectorRow, type SectorSection } from "./toolPanel";

export type { GamePoint, HandleMode, OverlayItem, OverlayMeshLook, SectorAction, SectorRow, SectorSection };

/** vscode.Event's shape. */
export type ToolEvent<T> = (listener: (e: T) => unknown, thisArgs?: unknown, disposables?: { dispose(): unknown }[]) => { dispose(): void };

class Emitter<T> {
  private readonly listeners = new Set<(e: T) => unknown>();
  constructor(private readonly log: (line: string) => void) {}
  readonly event: ToolEvent<T> = (listener, thisArgs, disposables) => {
    const own = (e: T) => listener.call(thisArgs, e);
    this.listeners.add(own);
    const d = { dispose: () => void this.listeners.delete(own) };
    disposables?.push(d);
    return d;
  };
  fire(e: T): void {
    for (const l of [...this.listeners]) {
      try {
        l(e);
      } catch (err) {
        this.log(`sectorView listener: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }
}

/** A look for one of the sector's own things; the view's own sector where none is named. */
export type SectorNodeLook = Omit<OverlayNode, "sector"> & { sector?: string };

/** An overlay as a tool gives it: its items, and whether the tool holds changes to them that are not saved. */
export interface SectorOverlay extends Omit<Overlay, "nodes"> {
  /** The sector's own things it ghosts, hides or highlights while it shows. */
  nodes?: SectorNodeLook[];
  /** Shows an "unsaved" mark on its row: the tab's own mark stays the sector's. */
  unsaved?: boolean;
}

export interface SectorOverlayChange extends Omit<OverlayChange, "nodes"> {
  /** The whole list anew; [] for none. */
  nodes?: SectorNodeLook[];
  unsaved?: boolean;
}

/** What a pick names: a thing of the sector's, or a tool's item. */
export type SectorThing =
  | {
      kind: "node";
      /** The sector's game path: the opened one, a layer or a coarser sector. */
      sector: string;
      /** Its node data entry. */
      entry: number;
      /** Which copy, for an instanced mesh. */
      copy?: number;
      mesh?: string;
      appearance?: string;
      /** The node's class, such as worldMeshNode. */
      class?: string;
      /** In a pick and an action: which part of the mesh was clicked, by its submesh's number. Not there when none was, as for a thing chosen in a list. */
      part?: number;
      /** And the name of the material that part wears in the mesh file, in the appearance it has here. Not there when it could not be read in time. */
      material?: string;
    }
  | {
      kind: "item";
      /** The tool's extension id. */
      tool: string;
      overlay: string;
      item: string;
    };

export interface SectorPickEvent {
  view: SectorToolView;
  /** The thing now picked, or null when nothing is. */
  thing: SectorThing | null;
}

export interface SectorSelectionEvent {
  view: SectorToolView;
  /** How many things are selected now; selection() names them. */
  count: number;
}

/** The modder drags the handles of one or more of the tool's items. */
export interface SectorMoveEvent {
  view: SectorToolView;
  /** "start" once, "step" at most ten times a second, then "end", or "cancel" when Esc put them back. */
  phase: "start" | "step" | "end" | "cancel";
  mode: HandleMode;
  /** The items whole, as they stand now: what to give changeOverlay, or to write into the tool's own file. On cancel, as they were. */
  items: { overlay: string; item: OverlayItem }[];
}

/** A place the modder clicked. */
export interface SectorPlace {
  position: GamePoint;
  /** The way the surface faces there: 0, 0, 1 on a level floor. */
  normal: GamePoint;
  /** What was clicked: the floor's own mesh, a table. null where nothing is drawn: the place is then level with what the camera turns round. */
  thing: SectorThing | null;
}

/** vscode.CancellationToken's shape. */
export interface ToolToken {
  readonly isCancellationRequested: boolean;
  readonly onCancellationRequested: (listener: (e: unknown) => unknown) => { dispose(): unknown };
}

/** A thing to select: one of the tool's own items, or a sector's thing as a pick names it (the view's own sector where none is named). */
export type SectorSelect =
  | { overlay: string; item: string }
  | { entry: number; copy?: number; sector?: string }
  /** Every copy of a game mesh that the view draws, or those in one appearance. */
  | { mesh: string; appearance?: string };

/** A row of a tool's section, and what it stands for: a click selects that, and the row shows when it is picked. */
export type SectorSectionRow = SectorRow & { thing?: SectorSelect };

/** The modder pressed one of the tool's actions. */
export interface SectorActionEvent {
  view: SectorToolView;
  /** The action's id. */
  action: string;
  /** For one on the picked thing: that thing. null for one on the bar. */
  thing: SectorThing | null;
  /** All that is selected and that the action is for, the picked one among them; [] for one on the bar. */
  things: SectorThing[];
  /** What is selected too but the action's `not` keeps it from, so the tool can say what stayed and why; else []. */
  left: SectorThing[];
}

/** The modder used the tool's section. */
export interface SectorSectionEvent {
  view: SectorToolView;
  /** The button's id; not there for a click on a row itself. */
  button?: string;
  /** The row's id; not there for a button of the section's own. */
  row?: string;
}

/** A box in the game's world axes, Z up. */
export interface GameBox {
  min: GamePoint;
  max: GamePoint;
}

/** A sector drawn beside the opened one, and how many of its things are in the box asked for. */
export interface SectorLayer {
  sector: string;
  things: number;
}

export interface SectorOverlayEvent {
  view: SectorToolView;
  overlay: string;
  /** The modder's checkbox. */
  visible: boolean;
}

/** The camera in the game's axes: yaw 0 looks along +Y and grows counterclockwise from above; pitch up is positive. */
export interface SectorCamera {
  position: GamePoint;
  yaw: number;
  pitch: number;
  /** Degrees from the top to the bottom of the view. */
  fov: number;
}

/** Where show goes. */
export type SectorTarget =
  /** A place, with this many metres round it in view (5 when not given). */
  | { position: GamePoint; radius?: number }
  /** An overlay of the tool's own, or one item of it; with select, the item is picked too. */
  | { overlay: string; item?: string; select?: boolean }
  /** A node of the opened sector by its NodeRef, whole or from a # on. */
  | { nodeRef: string; select?: boolean }
  /** The camera itself, such as a shot's. The view keeps its own field of view. */
  | { camera: { position: GamePoint; yaw: number; pitch?: number } };

/** One open sector view, for one tool. */
export interface SectorToolView {
  /** The opened sector's game path. */
  readonly sector: string;
  /** The tab's document, as a URI string: a project's file, or REDcode's redcode-game: for the game's. */
  readonly uri: string;
  /** False once the tab is closed; every call then throws. */
  readonly open: boolean;
  /** Draws an overlay, or draws it anew. One replaced keeps the modder's checkbox unless visible is given. */
  setOverlay(id: string, overlay: SectorOverlay): void;
  /** Changes an overlay in place: items added, replaced by id or taken out, its title, colour, visible or unsaved. */
  changeOverlay(id: string, change: SectorOverlayChange): void;
  /** Takes one overlay away, or all of the tool's. */
  clearOverlay(id?: string): void;
  camera(): Promise<SectorCamera>;
  /** Moves the camera; false when the target is not there. */
  show(target: SectorTarget): Promise<boolean>;
  /**
   * What of an overlay is not in the view, in words: a mesh that could not be drawn, a sector's thing that is not
   * there by that number. [] when all of it is. Answers once the sector and the overlay's meshes have come, which takes
   * as long as they do; it throws after a minute.
   */
  problems(id: string): Promise<string[]>;
  /** What the modder has selected: things of the sectors', and any tool's items. */
  selection(): Promise<SectorThing[]>;
  /** Selects these, or adds them to what is selected; answers how many of them are there. An instanced mesh with no copy named is all its copies. */
  select(things: SectorSelect[], options?: { add?: boolean }): Promise<number>;
  /**
   * Draws the other sectors' things that are in a box, as the Overlaps tab does with Area: for a scene that crosses a
   * sector's border. ghost draws them see-through. Answers the sectors; the tab lists them, and the modder can turn
   * them off. Without the world index this reads each sector near by, which can take a minute the first time.
   */
  showSectors(box: GameBox, options?: { ghost?: boolean }): Promise<SectorLayer[]>;
  /**
   * Waits for the modder to click a place: on the ground, a wall, a thing. hint is what the view says meanwhile
   * ("Click where the fixer stands"). null when they press Esc, when the token is cancelled, when the view is made
   * again, or when another tool asks for a place. Only the 3D view takes the click: open() brings it forward.
   */
  pickPlace(options?: { hint?: string }, token?: ToolToken): Promise<SectorPlace | null>;
  /**
   * The tool's own section in the Tools tab, under its overlays: lines, buttons and rows, which can be a tree. Given
   * whole each time; the modder's folding and place in it stay. null takes it away. show brings the tab forward, for
   * what the modder just asked for.
   */
  setSection(section: (Omit<SectorSection, "rows"> & { rows?: SectorSectionRow[] }) | null, options?: { show?: boolean }): void;
}

/** A registered tool. */
export interface SectorTool {
  /** The views open now. */
  readonly views: readonly SectorToolView[];
  readonly onDidOpenView: ToolEvent<SectorToolView>;
  readonly onDidCloseView: ToolEvent<SectorToolView>;
  /** The modder picked something, a thing of the sector's or any tool's item, or nothing. Not fired for the tool's own show. */
  readonly onDidPick: ToolEvent<SectorPickEvent>;
  /** What is selected changed; told a moment after it settles. Not fired for the tool's own select. */
  readonly onDidChangeSelection: ToolEvent<SectorSelectionEvent>;
  /**
   * The modder moved, turned or scaled the tool's items by their handles (an item's handles say which it has). The view
   * keeps them where they were let go; changeOverlay puts one elsewhere, or back.
   */
  readonly onDidMoveItems: ToolEvent<SectorMoveEvent>;
  /** The modder showed or hid one of the tool's overlays. */
  readonly onDidToggleOverlay: ToolEvent<SectorOverlayEvent>;
  /** The tool's buttons, in every view: on the bar, or on the picked thing. The whole list anew each time; [] for none. */
  setActions(actions: SectorAction[]): void;
  readonly onDidRunAction: ToolEvent<SectorActionEvent>;
  /** A button or a row of the tool's section was pressed. A row with a thing selects it too, which onDidPick tells. */
  readonly onDidUseSection: ToolEvent<SectorSectionEvent>;
  /**
   * Opens a sector in the view (path as openSector takes it), or brings its tab forward, and answers its handle. With
   * a position, the sector with the most things round that place, and the camera goes there.
   */
  open(target: string | { position: GamePoint }, options?: { select?: number | number[] }): Promise<SectorToolView>;
  /** Takes the tool's overlays out of every view and ends its events. */
  dispose(): void;
}

/** REDcodeApi.sectorView. */
export interface SectorViewApi {
  /** Registers the calling extension; name is what the view shows over its overlays. One registration at a time. */
  register(tool: { name: string }): SectorTool;
}

/** At most this many overlays for one tool in one view. */
export const MaxOverlays = 64;
const AnswerMs = 10000;
const OpenMs = 60000;
/** Finding the sectors in a box, each read when there is no world index. */
const SectorsMs = 600000;

/** What the page is told, and draws. id is the overlay's in the page: "<tool>/<overlay>". */
export type SectorToolMessage =
  | { type: "sectorOverlay"; id: string; tool: string; name: string; overlay: Overlay & { unsaved?: boolean } }
  | { type: "sectorOverlayChange"; id: string; change: OverlayChange & { unsaved?: boolean } }
  | { type: "sectorOverlayGone"; id: string }
  | SectorActionsMessage
  | SectorSectionMessage
  | ({ type: "sectorAsk"; ask: number } & PageAsk)
  /** The tool no longer waits for the answer: a place. */
  | { type: "sectorAskEnd"; ask: number };

/** A tool's buttons, for the page. */
export interface SectorActionsMessage {
  type: "sectorToolActions";
  tool: string;
  name: string;
  actions: SectorAction[];
}

/** A tool's section, for the page; null takes it away. */
export interface SectorSectionMessage {
  type: "sectorToolSection";
  tool: string;
  name: string;
  section: PageSectorSection | null;
  show?: boolean;
}

export type PageSectorSection = Omit<SectorSection, "rows"> & { rows?: (SectorRow & { thing?: PageSelect })[] };

/** One question for the page. */
export interface PageAsk {
  camera?: true;
  show?: PageTarget;
  selection?: true;
  select?: { things: PageSelect[]; add: boolean };
  /** The other sectors in a box, in the game's axes. */
  sectors?: { box: { min: number[]; max: number[] }; ghost: boolean };
  /** A place to click; hint is what to say, name the tool's. Answered with a PagePlace, or null. */
  place?: { hint?: string; name: string };
  /** What of an overlay is not in the view: answered with lines once all that can has come. */
  problems?: { overlay: string };
}

/** A thing to select as the page takes it: overlay is the page's id. */
export type PageSelect = { overlay: string; item: string } | { sector: string; entry: number; copy?: number } | { mesh: string; appearance?: string };

/** show's target as the page takes it. */
export type PageTarget =
  | { position: GamePoint; radius?: number }
  | { overlay: string; item?: string; select?: boolean }
  | { entry: number; position?: GamePoint; select?: boolean }
  | { camera: { position: GamePoint; yaw: number; pitch?: number } };

/** A sector view as the editor opens it. */
export interface SectorPageHost {
  sector: string;
  uri: string;
  post(m: SectorToolMessage): void;
  /** A node of the opened sector by its NodeRef. */
  findNode(nodeRef: string): Promise<{ entry: number; position?: GamePoint } | undefined>;
}

interface Kept {
  tool: string;
  id: string;
  overlay: Omit<Overlay, "items"> & { unsaved?: boolean };
  items: Map<string, OverlayItem>;
}

interface Registered {
  key: string;
  name: string;
  handles: Map<SectorPage, SectorToolView>;
  opened: Emitter<SectorToolView>;
  closed: Emitter<SectorToolView>;
  picked: Emitter<SectorPickEvent>;
  toggled: Emitter<SectorOverlayEvent>;
  moved: Emitter<SectorMoveEvent>;
  selected: Emitter<SectorSelectionEvent>;
  ran: Emitter<SectorActionEvent>;
  used: Emitter<SectorSectionEvent>;
  actions: SectorAction[];
  /** Ends the places it waits for. */
  waits: Set<() => void>;
}

/** The editor's side of one open view. */
export interface SectorPage {
  /** The overlays to draw, for a page built anew (the first time, after a save, after a revert). */
  overlays(): Extract<SectorToolMessage, { type: "sectorOverlay" }>[];
  /** The tools' buttons and sections, for the same page. */
  panels(): (SectorActionsMessage | SectorSectionMessage)[];
  /** A message of the page's: sectorPicked, sectorSelected, sectorMoved, sectorOverlayShown, sectorToolAct, sectorToolUse or sectorAnswer. */
  receive(m: { type: string; thing?: unknown; tool?: string; action?: string; things?: unknown; left?: unknown; button?: string; row?: string; count?: number; overlay?: string; on?: boolean; ask?: number; value?: unknown; error?: string; phase?: string; mode?: string; items?: unknown }): void;
  close(): void;
}

const pageId = (tool: string, overlay: string) => `${tool}/${overlay}`;

type Head = Omit<OverlayChange, "set" | "remove"> & { unsaved?: boolean };

/** The head of an overlay, checked: everything but its items. sector: the view's own, for nodes that name none. */
function checkHead(o: Record<string, unknown>, where: string, sector: string): Head {
  const out: Head = {};
  if (o.title !== undefined) out.title = checkText(o.title, `${where}.title`, 100);
  const colour = checkColour(o.colour, `${where}.colour`);
  if (colour) out.colour = colour;
  for (const k of ["visible", "unsaved"] as const) {
    if (o[k] === undefined) continue;
    if (typeof o[k] !== "boolean") throw new Error(`${where}.${k} is true or false`);
    out[k] = o[k];
  }
  if (o.nodes !== undefined) out.nodes = checkNodes(o.nodes, `${where}.nodes`, sector);
  if (o.meshes !== undefined) out.meshes = checkMeshLooks(o.meshes, `${where}.meshes`);
  return out;
}

/** A NodeRef's match: the whole of it, or from a # on, as quests name nodes ("#q001_door", "#mod/spot"). Case does not count. */
export function sameNodeRef(full: string | null | undefined, wanted: string): boolean {
  if (!full) return false;
  const [a, b] = [full.toLowerCase(), wanted.trim().toLowerCase()];
  return !!b && (a === b || (b.startsWith("#") && a.endsWith(`/${b}`)));
}

/** A pick from the page, checked; undefined when it is not one. */
export function pickedThing(v: unknown): SectorThing | null | undefined {
  if (v === null) return null;
  const t = (v ?? {}) as Record<string, unknown>;
  const text = (x: unknown) => (typeof x === "string" && x ? x : undefined);
  const count = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0;
  if (t.kind === "node" && text(t.sector) && count(t.entry)) {
    const [mesh, appearance, cls] = [text(t.mesh), text(t.appearance), text(t.class)];
    return { kind: "node", sector: t.sector as string, entry: t.entry, ...(count(t.copy) ? { copy: t.copy } : {}), ...(mesh ? { mesh } : {}), ...(appearance ? { appearance } : {}), ...(cls ? { class: cls } : {}), ...(count(t.part) ? { part: t.part, ...(text(t.material) ? { material: t.material as string } : {}) } : {}) };
  }
  if (t.kind === "item" && text(t.overlay) && text(t.item)) {
    // The page's id, "<tool>/<overlay>": an extension id has no slash.
    const cut = (t.overlay as string).indexOf("/");
    if (cut > 0) return { kind: "item", tool: (t.overlay as string).slice(0, cut), overlay: (t.overlay as string).slice(cut + 1), item: t.item as string };
  }
  return undefined;
}

/** A clicked place from the page, checked; null when it is not one. */
export function clickedPlace(v: unknown): SectorPlace | null {
  const p = (v ?? {}) as Record<string, unknown>;
  try {
    return { position: checkPoint(p.position, "position"), normal: checkPoint(p.normal, "normal"), thing: pickedThing(p.thing) ?? null };
  } catch {
    return null;
  }
}

/** A thing to select, checked and as the page takes it. */
function checkSelect(x: unknown, where: string, sector: string, tool: string): PageSelect {
  const t = (x ?? {}) as Record<string, unknown>;
  const whole = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;
  const path = (v: unknown, at: string) => checkText(v, at, 1000).replace(/\//g, "\\");
  if (typeof t.overlay === "string" && typeof t.item === "string") return { overlay: pageId(tool, t.overlay), item: t.item };
  if (typeof t.mesh === "string" && t.entry === undefined) return { mesh: path(t.mesh, `${where}.mesh`), ...(t.appearance !== undefined ? { appearance: checkText(t.appearance, `${where}.appearance`, 200) } : {}) };
  if (!whole(t.entry) || (t.copy !== undefined && !whole(t.copy))) throw new Error(`${where} is { overlay, item }, { entry, copy, sector } or { mesh, appearance }`);
  return { sector: t.sector === undefined ? sector : path(t.sector, `${where}.sector`), entry: t.entry as number, ...(t.copy !== undefined ? { copy: t.copy as number } : {}) };
}

interface Ask {
  done(v: { value?: unknown; error?: string }): void;
  /** Waits for the modder, not for the page: a page built anew has forgotten it. */
  place?: boolean;
}

export class SectorTools {
  private readonly tools = new Map<string, Registered>();
  private readonly pages = new Map<SectorPage, { host: SectorPageHost; kept: Map<string, Kept>; asks: Map<number, Ask>; sections: Map<string, PageSectorSection> }>();
  private asked = 0;

  /** openSector opens a sector's tab and answers its document's URI string. */
  constructor(
    private readonly openSector: (path: string, options?: { select?: number | number[] }) => Promise<string>,
    private readonly log: (line: string) => void = () => undefined,
    /** The sector with the most things round a place. */
    private readonly sectorAt: (position: GamePoint) => Promise<string | undefined> = async () => undefined,
  ) {}

  register(owner: string | undefined, tool: { name: string }): SectorTool {
    const name = checkText(tool?.name, "register: name", 60).trim();
    const key = (owner ?? name).replace(/\//g, "-").toLowerCase();
    if (this.tools.has(key)) throw new Error(`register: ${key} is registered in the sector view already; dispose that registration first`);
    const r: Registered = { key, name, handles: new Map(), opened: new Emitter(this.log), closed: new Emitter(this.log), picked: new Emitter(this.log), toggled: new Emitter(this.log), moved: new Emitter(this.log), selected: new Emitter(this.log), ran: new Emitter(this.log), used: new Emitter(this.log), actions: [], waits: new Set() };
    this.tools.set(key, r);
    for (const page of this.pages.keys()) r.handles.set(page, this.handle(r, page));
    const live = () => {
      if (this.tools.get(key) !== r) throw new Error("This registration in the sector view was disposed");
    };
    return {
      get views() {
        return [...r.handles.values()];
      },
      onDidOpenView: r.opened.event,
      onDidCloseView: r.closed.event,
      onDidPick: r.picked.event,
      onDidChangeSelection: r.selected.event,
      onDidMoveItems: r.moved.event,
      onDidToggleOverlay: r.toggled.event,
      setActions: (actions) => {
        live();
        r.actions = checkActions(actions);
        for (const page of r.handles.keys()) this.pages.get(page)?.host.post({ type: "sectorToolActions", tool: key, name, actions: r.actions });
      },
      onDidRunAction: r.ran.event,
      onDidUseSection: r.used.event,
      open: async (target, options) => {
        live();
        const position = typeof target === "string" ? undefined : checkPoint((target as { position?: unknown } | null)?.position, "open: position");
        const path = position ? await this.sectorAt(position) : (target as string);
        if (!path) throw new Error(`open: no sector has anything at ${position!.x}, ${position!.y}, ${position!.z}`);
        const uri = await this.openSector(path, options);
        const there = async (v: SectorToolView) => {
          if (position && options?.select === undefined) await v.show({ position });
          return v;
        };
        const found = () => [...r.handles.values()].find((v) => v.uri.toLowerCase() === uri.toLowerCase());
        const now = found();
        if (now) return there(now);
        return new Promise<SectorToolView>((resolve, reject) => {
          const timer = setTimeout(() => {
            wait.dispose();
            reject(new Error(`${path} opened, but its 3D view did not come up within ${OpenMs / 1000} s`));
          }, OpenMs);
          const wait = r.opened.event((v) => {
            if (v.uri.toLowerCase() !== uri.toLowerCase()) return;
            clearTimeout(timer);
            wait.dispose();
            resolve(v);
          });
        }).then(there);
      },
      dispose: () => {
        if (this.tools.get(key) !== r) return;
        for (const [page, v] of r.handles) {
          v.clearOverlay();
          v.setSection(null);
          if (r.actions.length) this.pages.get(page)?.host.post({ type: "sectorToolActions", tool: key, name, actions: [] });
        }
        for (const give of [...r.waits]) give();
        this.tools.delete(key);
        r.handles.clear();
      },
    };
  }

  /** The editor opened a sector view: every tool gets its handle. */
  openView(host: SectorPageHost): SectorPage {
    const kept = new Map<string, Kept>();
    const asks = new Map<number, Ask>();
    const sections = new Map<string, PageSectorSection>();
    const page: SectorPage = {
      panels: () => [
        ...[...this.tools.values()].filter((r) => r.actions.length).map((r): SectorActionsMessage => ({ type: "sectorToolActions", tool: r.key, name: r.name, actions: r.actions })),
        ...[...sections].map(([tool, section]): SectorSectionMessage => ({ type: "sectorToolSection", tool, name: this.tools.get(tool)?.name ?? tool, section })),
      ],
      overlays: () => {
        for (const [n, a] of [...asks]) if (a.place && asks.delete(n)) a.done({ value: null });
        return [...kept].map(([id, k]) => ({ type: "sectorOverlay", id, tool: k.tool, name: this.tools.get(k.tool)?.name ?? k.tool, overlay: { ...k.overlay, items: [...k.items.values()] } }));
      },
      receive: (m) => {
        if (m.type === "sectorAnswer") {
          const done = asks.get(m.ask ?? -1);
          asks.delete(m.ask ?? -1);
          done?.done({ value: m.value, error: m.error });
        } else if (m.type === "sectorOverlayShown") {
          const k = kept.get(m.overlay ?? "");
          if (!k) return;
          k.overlay.visible = !!m.on;
          const r = this.tools.get(k.tool);
          const view = r?.handles.get(page);
          if (r && view) r.toggled.fire({ view, overlay: k.id, visible: !!m.on });
        } else if (m.type === "sectorMoved") {
          this.moved(page, kept, m);
        } else if (m.type === "sectorToolAct") {
          const r = this.tools.get(m.tool ?? "");
          const view = r?.handles.get(page);
          const action = r?.actions.find((a) => a.id === m.action);
          if (!r || !view || !action) return;
          const thing = action.where === "picked" ? pickedThing(m.thing) : null;
          if (action.where === "picked" && !thing) return;
          const list = (v: unknown) => (thing && Array.isArray(v) ? v : []).map(pickedThing).filter((x): x is SectorThing => !!x);
          const things = list(m.things);
          r.ran.fire({ view, action: action.id, thing: thing ?? null, things: thing && !things.length ? [thing] : things, left: list(m.left) });
        } else if (m.type === "sectorToolUse") {
          const r = this.tools.get(m.tool ?? "");
          const view = r?.handles.get(page);
          const section = sections.get(m.tool ?? "");
          if (!r || !view || !section) return;
          // Only what the section has now: it can have changed under the click.
          const row = m.row === undefined ? undefined : section.rows?.find((x) => x.id === m.row);
          if (m.row !== undefined && !row) return;
          if (m.button !== undefined && !(row ?? section).buttons?.some((b) => b.id === m.button)) return;
          if (!row && m.button === undefined) return;
          r.used.fire({ view, ...(m.button !== undefined ? { button: m.button } : {}), ...(row ? { row: row.id } : {}) });
        } else if (m.type === "sectorSelected") {
          for (const r of [...this.tools.values()]) {
            const view = r.handles.get(page);
            if (view) r.selected.fire({ view, count: Number(m.count) || 0 });
          }
        } else if (m.type === "sectorPicked") {
          const thing = pickedThing(m.thing);
          if (thing === undefined) return;
          for (const r of [...this.tools.values()]) {
            const view = r.handles.get(page);
            if (view) r.picked.fire({ view, thing });
          }
        }
      },
      close: () => {
        if (!this.pages.delete(page)) return;
        for (const a of asks.values()) a.done({ error: "The sector's tab was closed" });
        for (const r of [...this.tools.values()]) {
          const view = r.handles.get(page);
          r.handles.delete(page);
          if (view) r.closed.fire(view);
        }
      },
    };
    this.pages.set(page, { host, kept, asks, sections });
    for (const r of [...this.tools.values()]) {
      if (r.actions.length) host.post({ type: "sectorToolActions", tool: r.key, name: r.name, actions: r.actions });
      const view = this.handle(r, page);
      r.handles.set(page, view);
      r.opened.fire(view);
    }
    return page;
  }

  /** A drag of the handles: kept as it ends, so a page built anew has it there, and told to each tool with its own items. */
  private moved(page: SectorPage, kept: Map<string, Kept>, m: { phase?: string; mode?: string; items?: unknown }): void {
    const phase = (["start", "step", "end", "cancel"] as const).find((x) => x === m.phase);
    const mode = (["move", "turn", "scale"] as const).find((x) => x === m.mode);
    if (!phase || !mode || !Array.isArray(m.items)) return;
    const by = new Map<string, SectorMoveEvent["items"]>();
    for (const x of m.items as { overlay?: unknown; item?: unknown }[]) {
      const k = kept.get(typeof x?.overlay === "string" ? x.overlay : "");
      if (!k) continue;
      let item: OverlayItem;
      try {
        item = checkItem(x.item);
      } catch (e) {
        this.log(`sectorView: a dragged item of ${k.tool}'s: ${e instanceof Error ? e.message : String(e)}`);
        continue;
      }
      if (!k.items.has(item.id)) continue;
      if (phase === "end" || phase === "cancel") k.items.set(item.id, item);
      const list = by.get(k.tool);
      if (list) list.push({ overlay: k.id, item });
      else by.set(k.tool, [{ overlay: k.id, item }]);
    }
    for (const [tool, items] of by) {
      const r = this.tools.get(tool);
      const view = r?.handles.get(page);
      if (r && view) r.moved.fire({ view, phase, mode, items });
    }
  }

  private handle(r: Registered, page: SectorPage): SectorToolView {
    const { host } = this.pages.get(page)!;
    const state = () => {
      const p = this.pages.get(page);
      if (!p) throw new Error(`The view of ${host.sector} is closed`);
      if (this.tools.get(r.key) !== r) throw new Error("This registration in the sector view was disposed");
      return p;
    };
    const own = (kept: Map<string, Kept>, id: string, what: string) => {
      const k = kept.get(pageId(r.key, id));
      if (!k) throw new Error(`${what}: there is no overlay ${id} here`);
      return k;
    };
    const ask = (m: PageAsk, token?: ToolToken): Promise<unknown> =>
      new Promise((resolve, reject) => {
        const p = state();
        const n = ++this.asked;
        const timer = setTimeout(() => {
          p.asks.delete(n);
          reject(new Error("The sector view did not answer"));
          p.host.post({ type: "sectorAskEnd", ask: n });
        }, m.sectors ? SectorsMs : m.problems || (m.show && "entry" in m.show) ? OpenMs : AnswerMs);
        // A click comes when the modder makes it.
        if (m.place) clearTimeout(timer);
        const give = () => {
          const a = p.asks.get(n);
          if (!a) return;
          p.asks.delete(n);
          p.host.post({ type: "sectorAskEnd", ask: n });
          a.done({ value: null });
        };
        const stop = token?.onCancellationRequested(give);
        if (m.place) r.waits.add(give);
        p.asks.set(n, {
          place: !!m.place,
          done: (a) => {
            clearTimeout(timer);
            stop?.dispose();
            r.waits.delete(give);
            if (a.error) reject(new Error(a.error));
            else resolve(a.value);
          },
        });
        p.host.post({ type: "sectorAsk", ask: n, ...m });
      });
    const isOpen = () => this.pages.has(page) && this.tools.get(r.key) === r;
    return {
      sector: host.sector,
      uri: host.uri,
      get open() {
        return isOpen();
      },
      setOverlay: (id, overlay) => {
        const { kept } = state();
        checkText(id, "setOverlay: id", 200);
        if (!overlay || typeof overlay !== "object") throw new Error("setOverlay: the overlay is an object { title, items }");
        const head = checkHead({ ...overlay }, "setOverlay", host.sector);
        if (!head.title) throw new Error("setOverlay: the overlay needs a title");
        const items = checkItems(overlay.items, "setOverlay: items");
        const full = pageId(r.key, id);
        const old = kept.get(full);
        if (!old && [...kept.values()].filter((k) => k.tool === r.key).length >= MaxOverlays) throw new Error(`setOverlay: at most ${MaxOverlays} overlays in one view`);
        const next = { ...head, title: head.title, visible: head.visible ?? old?.overlay.visible ?? true };
        kept.set(full, { tool: r.key, id, overlay: next, items: new Map(items.map((x) => [x.id, x])) });
        host.post({ type: "sectorOverlay", id: full, tool: r.key, name: r.name, overlay: { ...next, items } });
      },
      changeOverlay: (id, change) => {
        const k = own(state().kept, id, "changeOverlay");
        const head = checkHead({ ...change }, "changeOverlay", host.sector);
        const set = change.set === undefined ? undefined : checkItems(change.set, "changeOverlay: set");
        if (change.remove !== undefined && (!Array.isArray(change.remove) || change.remove.some((x) => typeof x !== "string"))) throw new Error("changeOverlay: remove is a list of item ids");
        const remove = change.remove;
        // Counted before anything changes: a refused call leaves the overlay as it was.
        const after = new Set(k.items.keys());
        for (const x of remove ?? []) after.delete(x);
        for (const x of set ?? []) after.add(x.id);
        if (after.size > MaxOverlayItems) throw new Error(`changeOverlay: at most ${MaxOverlayItems} items in one overlay`);
        for (const x of remove ?? []) k.items.delete(x);
        for (const x of set ?? []) k.items.set(x.id, x);
        Object.assign(k.overlay, head);
        host.post({ type: "sectorOverlayChange", id: pageId(r.key, id), change: { ...head, ...(set ? { set } : {}), ...(remove ? { remove } : {}) } });
      },
      clearOverlay: (id) => {
        const { kept } = state();
        for (const [full, k] of [...kept]) {
          if (k.tool !== r.key || (id !== undefined && k.id !== id)) continue;
          kept.delete(full);
          host.post({ type: "sectorOverlayGone", id: full });
        }
      },
      camera: async () => (await ask({ camera: true })) as SectorCamera,
      show: async (target) => {
        const { kept } = state();
        const t = (target ?? {}) as Record<string, unknown>;
        const select = t.select === true ? { select: true } : {};
        let to: PageTarget;
        if (typeof t.overlay === "string") {
          const k = kept.get(pageId(r.key, t.overlay));
          if (!k || (t.item !== undefined && !k.items.has(t.item as string))) return false;
          to = { overlay: pageId(r.key, t.overlay), ...(t.item !== undefined ? { item: t.item as string } : {}), ...select };
        } else if (typeof t.nodeRef === "string") {
          const found = await host.findNode(t.nodeRef);
          if (!found) return false;
          to = { ...found, ...select };
        } else if (t.camera && typeof t.camera === "object") {
          const c = t.camera as Record<string, unknown>;
          for (const k of ["yaw", "pitch"]) if (!(k === "pitch" && c[k] === undefined) && !Number.isFinite(c[k])) throw new Error(`show: camera.${k} is a number of degrees`);
          to = { camera: { position: checkPoint(c.position, "show: camera.position"), yaw: c.yaw as number, ...(c.pitch !== undefined ? { pitch: c.pitch as number } : {}) } };
        } else if (t.position) {
          if (t.radius !== undefined && !(Number.isFinite(t.radius) && (t.radius as number) > 0)) throw new Error("show: radius is a number of metres above 0");
          to = { position: checkPoint(t.position, "show: position"), ...(t.radius !== undefined ? { radius: t.radius as number } : {}) };
        } else throw new Error("show takes { position }, { overlay, item }, { nodeRef } or { camera }");
        return (await ask({ show: to })) === true;
      },
      problems: async (id) => {
        own(state().kept, id, "problems");
        const list = await ask({ problems: { overlay: pageId(r.key, id) } });
        return (Array.isArray(list) ? list : []).filter((x): x is string => typeof x === "string");
      },
      selection: async () => {
        const list = await ask({ selection: true });
        return (Array.isArray(list) ? list : []).map(pickedThing).filter((x): x is SectorThing => !!x);
      },
      select: async (things, options) => {
        if (!Array.isArray(things)) throw new Error("select takes a list of { overlay, item }, { entry } or { mesh }");
        if (things.length > MaxOverlayItems) throw new Error(`select: at most ${MaxOverlayItems} things`);
        const list = things.map((x, i) => checkSelect(x, `select[${i}]`, host.sector, r.key));
        return Number(await ask({ select: { things: list, add: options?.add === true } })) || 0;
      },
      showSectors: async (box, options) => {
        const b = (box ?? {}) as unknown as Record<string, unknown>;
        const [a, z] = [checkPoint(b.min, "showSectors: min"), checkPoint(b.max, "showSectors: max")];
        const list = await ask({ sectors: { box: { min: [Math.min(a.x, z.x), Math.min(a.y, z.y), Math.min(a.z, z.z)], max: [Math.max(a.x, z.x), Math.max(a.y, z.y), Math.max(a.z, z.z)] }, ghost: options?.ghost === true } });
        return Array.isArray(list) ? (list as SectorLayer[]) : [];
      },
      pickPlace: async (options, token) => {
        state();
        const hint = options?.hint === undefined ? undefined : checkText(options.hint, "pickPlace: hint", 200).trim();
        if (token?.isCancellationRequested) return null;
        return clickedPlace(await ask({ place: { ...(hint ? { hint } : {}), name: r.name } }, token));
      },
      setSection: (section, options) => {
        const { sections } = state();
        const now = checkToolSection(section, (x, where) => checkSelect(x, where, host.sector, r.key));
        if (now) sections.set(r.key, now);
        else if (!sections.delete(r.key)) return;
        host.post({ type: "sectorToolSection", tool: r.key, name: r.name, section: now, ...(now && options?.show === true ? { show: true } : {}) });
      },
    };
  }
}
