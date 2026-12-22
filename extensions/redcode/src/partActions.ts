// Actions on a clicked part of a model (REDcode issue #57, from EDGEfab's GM3): a tool opens a model with
// REDcodeApi.openModel(file, { partActions }), the modder right-clicks a part in the 3D view and picks one, and
// REDcodeApi.onPartAction tells that tool which part (its material, submesh, level of detail) and where.
//
// The pure parts, with no imports at all: the extension host and the 3D view's page (webview/meshViewer.ts) both
// bundle this file, and scripts/unit.mjs checks it through dist/partActions.js. Nothing here touches VS Code.

/** An action a tool offers on a model's parts: its id comes back in the event, its label is the menu's line. */
export interface PartAction {
  id: string;
  label: string;
}

/** The axes a point is in: the GLB's own (glTF, Y up), or the game's (Z up) for a .mesh. */
export type PartSpace = "gltf" | "game";

/** What the page sends when the modder picks an action on a part. */
export interface PartPick {
  action: string;
  material: string;
  submesh: number;
  lod: number;
  point: { x: number; y: number; z: number };
  space: PartSpace;
  /** A .mesh's appearance shown, which chose the material. */
  appearance?: string;
}

/** What REDcodeApi.onPartAction fires with. */
export interface PartActionEvent {
  /** The file openModel opened, as the tool gave it, made absolute. */
  file: string;
  /** The picked action's id. */
  action: string;
  /** The clicked submesh's material: a GLB's material name, or a .mesh's material entry in the appearance shown. */
  material: string;
  /** The submesh's index in the model. */
  submesh: number;
  /** The level of detail shown, as WolvenKit numbers them (1 is the most detailed; a GLB with no LODs is 1). */
  lod: number;
  /**
   * Where the click met the part, in the model's own space and metres: the GLB scene's coordinates (after every
   * node's own transform, not the clicked node's local vertex space), or the mesh's own.
   */
  point: { x: number; y: number; z: number };
  /** The axes of point: "gltf" (Y up) for a .glb or .gltf, "game" (Z up) for a .mesh. */
  space: PartSpace;
  /** For a .mesh, the appearance shown. */
  appearance?: string;
}

/** At most this many actions on one file: a menu, not a list to scroll. */
export const MaxPartActions = 12;

/**
 * openModel's partActions, checked: an array of { id, label } with a non-empty id (at most 200 characters, no two
 * alike) and a non-empty label (at most 80). Throws with what is wrong, as openModel refuses a bad call.
 */
export function checkPartActions(list: unknown): PartAction[] {
  if (!Array.isArray(list)) throw new Error("openModel: partActions is a list of { id, label }");
  if (list.length > MaxPartActions) throw new Error(`openModel: at most ${MaxPartActions} partActions`);
  const seen = new Set<string>();
  return list.map((a, i) => {
    const item = (a ?? {}) as { id?: unknown; label?: unknown };
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const label = typeof item.label === "string" ? item.label.trim() : "";
    if (!id || id.length > 200) throw new Error(`openModel: partActions[${i}] needs an id (a string of 1 to 200 characters)`);
    if (!label || label.length > 80) throw new Error(`openModel: partActions[${i}] needs a label (a string of 1 to 80 characters)`);
    if (seen.has(id)) throw new Error(`openModel: two partActions have the id ${id}`);
    seen.add(id);
    return { id, label };
  });
}

/** The menu at the cursor: the part's name on top, then the tool's actions in its order. */
export function partMenu(part: { material: string; submesh: number }, actions: readonly PartAction[]): { heading: string; detail: string; items: PartAction[] } {
  const material = part.material && part.material !== "default" ? part.material : "";
  return {
    heading: material || `Submesh ${part.submesh}`,
    detail: material ? `Submesh ${part.submesh}` : "No material name",
    items: actions.map((a) => ({ id: a.id, label: a.label })),
  };
}

/**
 * A point the view hit (three.js world space) in the model's own space: through the inverse of the model's root
 * matrix (16 numbers, column-major, as three.js keeps a Matrix4's elements), then, for a .mesh, from the glTF axes
 * WolvenKit's exporter wrote ((x, y, z) to (x, z, -y)) back to the game's: (x, -z, y).
 */
export function modelPoint(world: readonly [number, number, number], inverseRoot: readonly number[], space: PartSpace): { x: number; y: number; z: number } {
  const [x, y, z] = world;
  const e = inverseRoot.length === 16 ? inverseRoot : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const w = e[3] * x + e[7] * y + e[11] * z + e[15] || 1;
  const lx = (e[0] * x + e[4] * y + e[8] * z + e[12]) / w;
  const ly = (e[1] * x + e[5] * y + e[9] * z + e[13]) / w;
  const lz = (e[2] * x + e[6] * y + e[10] * z + e[14]) / w;
  const tidy = (n: number) => (Object.is(n, -0) ? 0 : Math.round(n * 1e6) / 1e6);
  return space === "game" ? { x: tidy(lx), y: tidy(-lz), z: tidy(ly) } : { x: tidy(lx), y: tidy(ly), z: tidy(lz) };
}

/**
 * The event for a pick from the page, or undefined when the pick is not one of the file's actions (a menu left open
 * while the tool changed its list) or is not well formed. The page is REDcode's own, but its message is still checked.
 */
export function partEvent(file: string, actions: readonly PartAction[], pick: unknown): PartActionEvent | undefined {
  const p = (pick ?? {}) as Partial<PartPick>;
  if (typeof p.action !== "string" || !actions.some((a) => a.id === p.action)) return undefined;
  const num = (n: unknown) => typeof n === "number" && Number.isFinite(n);
  const point = (p.point ?? {}) as { x?: unknown; y?: unknown; z?: unknown };
  if (!num(p.submesh) || !num(p.lod) || !num(point.x) || !num(point.y) || !num(point.z)) return undefined;
  const event: PartActionEvent = {
    file,
    action: p.action,
    material: typeof p.material === "string" ? p.material.slice(0, 500) : "",
    submesh: Math.trunc(p.submesh as number),
    lod: Math.trunc(p.lod as number),
    point: { x: point.x as number, y: point.y as number, z: point.z as number },
    space: p.space === "game" ? "game" : "gltf",
  };
  if (typeof p.appearance === "string" && p.appearance) event.appearance = p.appearance.slice(0, 500);
  return event;
}

/** A file's key: its absolute path with forward slashes, lower case (Windows paths ignore case). */
export function fileKey(file: string): string {
  return file.replace(/[\\/]+/g, "/").replace(/\/$/, "").toLowerCase();
}

/**
 * Which extension a call came from, read off a call stack: the first frame in an installed extension's folder that is
 * not REDcode's own. The longest folder wins, so an extension inside another's folder is told apart. undefined when no
 * frame is in another extension (a call from VS Code itself, or a stack this cannot read).
 */
export function callerExtension(stack: string | undefined, extensions: readonly { id: string; path: string }[], selfPath: string): string | undefined {
  if (!stack) return undefined;
  const norm = (p: string) => p.replace(/[\\/]+/g, "/").replace(/\/$/, "").toLowerCase();
  const self = norm(selfPath);
  const known = extensions.map((e) => ({ id: e.id, path: norm(e.path) })).filter((e) => e.path && e.path !== self).sort((a, b) => b.path.length - a.path.length);
  for (const line of stack.split("\n").slice(1)) {
    // "at fn (C:\path\file.js:1:2)", "at C:\path\file.js:1:2", or either with a file:/// URL. A function's name has no
    // slash, so "C:\Program Files (x86)\..." is not taken for one.
    const m = /^at (?:async )?(?:[^\\/]*? \()?(.+?):\d+:\d+\)?$/.exec(line.trim());
    if (!m) continue;
    let file = m[1];
    if (file.startsWith("file://")) {
      try {
        file = decodeURIComponent(file.replace(/^file:\/\/\/?/, ""));
      } catch {
        continue;
      }
    }
    const f = norm(file);
    if (f === self || f.startsWith(self + "/")) continue;
    const hit = known.find((e) => f.startsWith(e.path + "/"));
    if (hit) return hit.id;
  }
  return undefined;
}

/**
 * Whether a listener added by one extension hears an event on a file another opened: only the opener's own listeners,
 * unless REDcode could not tell who made one of the two calls, when the listener hears it (each event names its file,
 * so a tool can still tell its own). The one rule for onPartAction (#57) and onModelEvent (#62).
 */
export function heardBy(opener: string | undefined, listener: string | undefined): boolean {
  return opener === undefined || listener === undefined || opener === listener;
}

/** A listener of onPartAction, with the extension that added it (undefined when it could not be told). */
interface Listener {
  owner: string | undefined;
  fn: (e: PartActionEvent) => void;
}

/**
 * The part actions of each opened file and who gave them, and onPartAction's listeners. An event goes only to the
 * listeners of the extension that opened the file with its actions; when REDcode cannot tell which extension made one
 * of the two calls, the listener gets it (each event names its file and action, so a tool can still tell its own).
 */
export class PartActionRegistry {
  private readonly files = new Map<string, { file: string; owner: string | undefined; actions: PartAction[] }>();
  private readonly listeners = new Set<Listener>();
  private readonly watchers = new Map<string, Set<(actions: PartAction[]) => void>>();

  /** Sets a file's actions (an empty list takes them away), replacing what was there, and tells the views showing it. */
  set(file: string, owner: string | undefined, actions: PartAction[]): void {
    const key = fileKey(file);
    if (actions.length) this.files.set(key, { file, owner, actions });
    else this.files.delete(key);
    this.tell(key);
  }

  /** A file's actions, or an empty list. */
  actions(file: string): PartAction[] {
    return this.files.get(fileKey(file))?.actions ?? [];
  }

  /** Who gave a file's actions. */
  owner(file: string): string | undefined {
    return this.files.get(fileKey(file))?.owner;
  }

  /** Drops the actions of a file, or of every file under a folder (closeModel, a closed tab); answers how many. */
  drop(fileOrFolder: string): number {
    const root = fileKey(fileOrFolder);
    let n = 0;
    for (const key of [...this.files.keys()]) {
      if (key === root || key.startsWith(root + "/")) {
        this.files.delete(key);
        this.tell(key);
        n++;
      }
    }
    return n;
  }

  /** Follows a file's actions, for a view that shows it; answers the function that stops. */
  watch(file: string, fn: (actions: PartAction[]) => void): () => void {
    const key = fileKey(file);
    let set = this.watchers.get(key);
    if (!set) this.watchers.set(key, (set = new Set()));
    set.add(fn);
    return () => {
      set!.delete(fn);
      if (set!.size === 0 && this.watchers.get(key) === set) this.watchers.delete(key);
    };
  }

  /** Adds a listener for an extension (owner undefined when it could not be told); answers the function that removes it. */
  listen(owner: string | undefined, fn: (e: PartActionEvent) => void): () => void {
    const l: Listener = { owner, fn };
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  }

  /**
   * A pick from a view of a file: the event, made and checked, to the listeners of the file's opener. Answers how many
   * listeners got it (0 when the pick was not one of the file's actions). A listener that throws does not stop the rest.
   */
  fire(file: string, pick: unknown, onError?: (e: unknown) => void): number {
    const entry = this.files.get(fileKey(file));
    if (!entry) return 0;
    const event = partEvent(entry.file, entry.actions, pick);
    if (!event) return 0;
    let n = 0;
    for (const l of [...this.listeners]) {
      if (!heardBy(entry.owner, l.owner)) continue;
      n++;
      try {
        l.fn({ ...event, point: { ...event.point } });
      } catch (e) {
        onError?.(e);
      }
    }
    return n;
  }

  private tell(key: string): void {
    const actions = this.files.get(key)?.actions ?? [];
    for (const fn of [...(this.watchers.get(key) ?? [])]) fn(actions);
  }
}
