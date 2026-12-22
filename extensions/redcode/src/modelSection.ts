// A tool's own section and live materials on a model it opened (REDcode issue #62, for EDGEfab's Match Materials):
// the tool hands REDcode data through REDcodeApi (setModelMaterials, setModelSection, updateModelRow), the 3D view
// draws it, and the section's buttons come back through onModelEvent. None of the tool's code runs in the page: the
// Described depth of docs/design/sector-plugins.md.
//
// The pure parts: checking a section and its rows, merging one row, the event, and who may change and hear a file's
// view. No VS Code imports, so scripts/unit.mjs checks it through dist/modelSection.js; the page imports its types only.

import { fileKey, heardBy } from "./partActions";

/** Where a row's work is. */
export type RowState = "waiting" | "working" | "done" | "kept" | "failed";
export const RowStates: readonly RowState[] = ["waiting", "working", "done", "kept", "failed"];

/** A button in the section or on a row: its id comes back in onModelEvent, its label is what it says. */
export interface ModelButton {
  id: string;
  label: string;
}

/** A picture on a row: a local image file the tool names (.png, .jpg, .jpeg, .webp or .gif), and a line under it. */
export interface ModelPicture {
  file: string;
  label: string;
}

/** One line of the section, such as one part being matched. */
export interface ModelRow {
  /** Unique in the section; updateModelRow finds the row by it. */
  id: string;
  /** A material name of the model (the GLB's, as the part menu shows it): pointing at the row outlines those parts. */
  material?: string;
  label: string;
  state: RowState;
  /** 0 to 1, a bar on the row. */
  progress?: number;
  /** A line under the label, such as what was chosen. */
  detail?: string;
  /** Colours as "#rrggbb", such as the chosen material's. */
  swatches?: string[];
  pictures?: ModelPicture[];
  buttons?: ModelButton[];
}

/** A tool's section in the 3D view's side list. */
export interface ModelSection {
  title: string;
  /** One line under the title. */
  text?: string;
  /** 0 to 1: the whole work, a bar under the title. */
  progress?: number;
  buttons?: ModelButton[];
  rows?: ModelRow[];
}

/** What onModelEvent fires with: a button pressed in the section (no row) or on a row. */
export interface ModelEvent {
  /** The file openModel opened, made absolute. */
  file: string;
  /** The pressed button's id. */
  button: string;
  /** The row's id, for a row's button. */
  row?: string;
}

export const MaxRows = 64;
export const MaxButtons = 6;
export const MaxSwatches = 8;
export const MaxPictures = 4;
/** At most this many materials in one setModelMaterials. */
export const MaxMaterials = 256;
/** A picture file larger than this is refused: the page gets it whole. */
export const MaxPictureBytes = 4 * 1024 * 1024;

const ImageFile = /\.(png|jpe?g|webp|gif)$/i;

/** True for an absolute path (C:\..., \\server\..., or /...) ending in an image's extension. */
export function isImagePath(file: unknown): file is string {
  return typeof file === "string" && file.length <= 1000 && (/^[a-zA-Z]:[\\/]/.test(file) || /^[\\/]/.test(file)) && ImageFile.test(file) && !file.includes("\0");
}

/** The image type of a file's first bytes (PNG, JPEG, GIF or WebP), or undefined when it is none of them. */
export function imageMime(bytes: Uint8Array): string | undefined {
  const b = (i: number) => bytes[i];
  if (bytes.length >= 8 && b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return "image/png";
  if (bytes.length >= 3 && b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return "image/jpeg";
  if (bytes.length >= 6 && b(0) === 0x47 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x38) return "image/gif";
  if (bytes.length >= 12 && b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && b(8) === 0x57 && b(9) === 0x45 && b(10) === 0x42 && b(11) === 0x50) return "image/webp";
  return undefined;
}

/** A string of 1 to max characters, trimmed; throws with where it is. */
function text(v: unknown, where: string, max: number): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s || s.length > max) throw new Error(`${where} needs a string of 1 to ${max} characters`);
  return s;
}

/** An optional string: undefined when absent or empty. */
function optionalText(v: unknown, where: string, max: number): string | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string" || v.length > max) throw new Error(`${where} is a string of at most ${max} characters`);
  return v.trim() || undefined;
}

function progressOf(v: unknown, where: string): number | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1) throw new Error(`${where} is a number from 0 to 1`);
  return v;
}

function buttonsOf(v: unknown, where: string): ModelButton[] | undefined {
  if (v === undefined || v === null) return undefined;
  if (!Array.isArray(v)) throw new Error(`${where} is a list of { id, label }`);
  if (v.length > MaxButtons) throw new Error(`${where}: at most ${MaxButtons} buttons`);
  const seen = new Set<string>();
  const list = v.map((b, i) => {
    const item = (b ?? {}) as { id?: unknown; label?: unknown };
    const id = text(item.id, `${where}[${i}].id`, 200);
    if (seen.has(id)) throw new Error(`${where}: two buttons have the id ${id}`);
    seen.add(id);
    return { id, label: text(item.label, `${where}[${i}].label`, 40) };
  });
  return list.length ? list : undefined;
}

/** A row, checked: what a section's rows and updateModelRow take. Throws with what is wrong. */
export function checkRow(row: unknown, where = "row"): ModelRow {
  if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error(`${where} is an object { id, label, state }`);
  const r = row as Record<string, unknown>;
  const state = r.state as RowState;
  if (!RowStates.includes(state)) throw new Error(`${where}.state is one of ${RowStates.join(", ")}`);
  const out: ModelRow = { id: text(r.id, `${where}.id`, 200), label: text(r.label, `${where}.label`, 120), state };
  if (r.material !== undefined && r.material !== null && r.material !== "") {
    if (typeof r.material !== "string" || r.material.length > 500) throw new Error(`${where}.material is a material name of at most 500 characters`);
    out.material = r.material;
  }
  const progress = progressOf(r.progress, `${where}.progress`);
  if (progress !== undefined) out.progress = progress;
  const detail = optionalText(r.detail, `${where}.detail`, 300);
  if (detail !== undefined) out.detail = detail;
  if (r.swatches !== undefined && r.swatches !== null) {
    if (!Array.isArray(r.swatches)) throw new Error(`${where}.swatches is a list of "#rrggbb"`);
    if (r.swatches.length > MaxSwatches) throw new Error(`${where}.swatches: at most ${MaxSwatches}`);
    r.swatches.forEach((s, i) => {
      if (typeof s !== "string" || !/^#[0-9a-fA-F]{6}$/.test(s)) throw new Error(`${where}.swatches[${i}] is a colour as "#rrggbb"`);
    });
    if (r.swatches.length) out.swatches = r.swatches.map((s: string) => s.toLowerCase());
  }
  if (r.pictures !== undefined && r.pictures !== null) {
    if (!Array.isArray(r.pictures)) throw new Error(`${where}.pictures is a list of { file, label }`);
    if (r.pictures.length > MaxPictures) throw new Error(`${where}.pictures: at most ${MaxPictures}`);
    const pictures = r.pictures.map((p, i) => {
      const item = (p ?? {}) as { file?: unknown; label?: unknown };
      if (!isImagePath(item.file)) throw new Error(`${where}.pictures[${i}].file is an image file's absolute path (.png, .jpg, .jpeg, .webp or .gif)`);
      return { file: item.file, label: optionalText(item.label, `${where}.pictures[${i}].label`, 80) ?? "" };
    });
    if (pictures.length) out.pictures = pictures;
  }
  const buttons = buttonsOf(r.buttons, `${where}.buttons`);
  if (buttons) out.buttons = buttons;
  return out;
}

/** setModelSection's section, checked (null takes it away). Throws with what is wrong. */
export function checkSection(section: unknown): ModelSection | null {
  if (section === null) return null;
  if (!section || typeof section !== "object" || Array.isArray(section)) throw new Error("setModelSection: the section is an object { title, text?, progress?, buttons?, rows? }, or null");
  const s = section as Record<string, unknown>;
  const out: ModelSection = { title: text(s.title, "section.title", 80) };
  const line = optionalText(s.text, "section.text", 300);
  if (line !== undefined) out.text = line;
  const progress = progressOf(s.progress, "section.progress");
  if (progress !== undefined) out.progress = progress;
  const buttons = buttonsOf(s.buttons, "section.buttons");
  if (buttons) out.buttons = buttons;
  if (s.rows !== undefined && s.rows !== null) {
    if (!Array.isArray(s.rows)) throw new Error("section.rows is a list of rows");
    if (s.rows.length > MaxRows) throw new Error(`section.rows: at most ${MaxRows}`);
    const seen = new Set<string>();
    out.rows = s.rows.map((r, i) => {
      const row = checkRow(r, `section.rows[${i}]`);
      if (seen.has(row.id)) throw new Error(`section.rows: two rows have the id ${row.id}`);
      seen.add(row.id);
      return row;
    });
  }
  return out;
}

/** The section with one row put in place of the row of its id, or added at the end (a checked row). */
export function mergeRow(section: ModelSection, row: ModelRow): ModelSection {
  const rows = [...(section.rows ?? [])];
  const at = rows.findIndex((r) => r.id === row.id);
  if (at >= 0) rows[at] = row;
  else if (rows.length >= MaxRows) throw new Error(`updateModelRow: the section has ${MaxRows} rows already`);
  else rows.push(row);
  return { ...section, rows };
}

/**
 * The event for a press in the page, or undefined when the button is not one the section shows now (the section changed
 * since) or the message is not well formed. The page is REDcode's own, but its message is still checked.
 */
export function modelEvent(file: string, section: ModelSection | null, press: unknown): ModelEvent | undefined {
  if (!section) return undefined;
  const p = (press ?? {}) as { button?: unknown; row?: unknown };
  if (typeof p.button !== "string") return undefined;
  if (p.row === undefined || p.row === null) {
    return section.buttons?.some((b) => b.id === p.button) ? { file, button: p.button } : undefined;
  }
  if (typeof p.row !== "string") return undefined;
  const row = section.rows?.find((r) => r.id === p.row);
  return row?.buttons?.some((b) => b.id === p.button) ? { file, button: p.button, row: row.id } : undefined;
}

/**
 * setModelMaterials' map, checked: an object of material name to a material (an object, as EDGEmat's renderMaterials
 * answers each) or null (the GLB's own back). Names are kept as given, since they must match the GLB's.
 */
export function checkModelMaterials<M extends object>(materials: unknown): Record<string, M | null> {
  if (!materials || typeof materials !== "object" || Array.isArray(materials)) throw new Error("setModelMaterials takes an object of material name to a material, or null");
  const entries = Object.entries(materials as Record<string, unknown>);
  if (entries.length > MaxMaterials) throw new Error(`setModelMaterials: at most ${MaxMaterials} materials at once`);
  const out: Record<string, M | null> = {};
  for (const [name, value] of entries) {
    if (!name || name.length > 500) throw new Error("setModelMaterials: a material name is 1 to 500 characters");
    if (value !== null && (typeof value !== "object" || Array.isArray(value))) throw new Error(`setModelMaterials: ${name} is a material (an object, as EDGEmat's renderMaterials gives) or null`);
    out[name] = value as M | null;
  }
  return out;
}

/** What a view showing a file hears: the section, one row, or materials (a null puts the GLB's own back). */
export type ModelChange<M> = { type: "section"; section: ModelSection | null } | { type: "row"; row: ModelRow } | { type: "materials"; materials: Record<string, M | null> };

interface Session<M> {
  file: string;
  opener: string | undefined;
  section: ModelSection | null;
  materials: Map<string, M>;
}

interface Listener {
  owner: string | undefined;
  fn: (e: ModelEvent) => void;
}

/**
 * Each model openModel opened: who opened it, the tool's section and the materials it set, and onModelEvent's listeners.
 * Only the opener may change a file's view, and only its listeners hear the file's events (heardBy: when REDcode cannot
 * tell who made one of the calls, it lets it through). Closing the tab or closeModel drops a file whole.
 */
export class ModelSessions<M extends object = object> {
  private readonly sessions = new Map<string, Session<M>>();
  private readonly listeners = new Set<Listener>();
  private readonly watchers = new Map<string, Set<(change: ModelChange<M>) => void>>();

  /** openModel on a file: a new file starts clean; the same file opened by another tool starts clean for it. */
  open(file: string, opener: string | undefined): void {
    const key = fileKey(file);
    const known = this.sessions.get(key);
    if (known && (known.opener === opener || opener === undefined)) return;
    if (known && known.opener === undefined) {
      known.opener = opener;
      return;
    }
    this.sessions.set(key, { file, opener, section: null, materials: new Map() });
    if (known) {
      if (known.section) this.tell(key, { type: "section", section: null });
      if (known.materials.size) this.tell(key, { type: "materials", materials: Object.fromEntries([...known.materials.keys()].map((n) => [n, null])) });
    }
  }

  has(file: string): boolean {
    return this.sessions.has(fileKey(file));
  }

  /** The section shown, or null. */
  section(file: string): ModelSection | null {
    return this.sessions.get(fileKey(file))?.section ?? null;
  }

  /** The materials set, by name. */
  materials(file: string): Record<string, M> {
    return Object.fromEntries(this.sessions.get(fileKey(file))?.materials ?? []);
  }

  setSection(file: string, caller: string | undefined, section: unknown): ModelSection | null {
    const s = this.session(file, caller, "setModelSection");
    const checked = checkSection(section);
    // A section without rows keeps the rows shown, so the head (its line, bar and buttons) changes alone; rows: [] clears them.
    if (checked && checked.rows === undefined && s.section?.rows) checked.rows = s.section.rows;
    s.section = checked;
    this.tell(fileKey(file), { type: "section", section: s.section });
    return s.section;
  }

  updateRow(file: string, caller: string | undefined, row: unknown): ModelRow {
    const s = this.session(file, caller, "updateModelRow");
    const checked = checkRow(row);
    if (!s.section) throw new Error("updateModelRow: give the file a section with setModelSection first");
    s.section = mergeRow(s.section, checked);
    this.tell(fileKey(file), { type: "row", row: checked });
    return checked;
  }

  setMaterials(file: string, caller: string | undefined, materials: unknown): Record<string, M | null> {
    const s = this.session(file, caller, "setModelMaterials");
    const checked = checkModelMaterials<M>(materials);
    for (const [name, m] of Object.entries(checked)) {
      if (m === null) s.materials.delete(name);
      else s.materials.set(name, m);
    }
    this.tell(fileKey(file), { type: "materials", materials: checked });
    return checked;
  }

  /** Drops a file, or every file under a folder (closeModel, a closed tab); answers how many. */
  drop(fileOrFolder: string): number {
    const root = fileKey(fileOrFolder);
    let n = 0;
    for (const key of [...this.sessions.keys()]) {
      if (key === root || key.startsWith(root + "/")) {
        this.sessions.delete(key);
        n++;
      }
    }
    return n;
  }

  /** Follows a file's view, for the panel that shows it; answers the function that stops. */
  watch(file: string, fn: (change: ModelChange<M>) => void): () => void {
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
  listen(owner: string | undefined, fn: (e: ModelEvent) => void): () => void {
    const l: Listener = { owner, fn };
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  }

  /**
   * A press in a view of a file: the event, made and checked against the section shown, to the listeners of the file's
   * opener. Answers how many listeners got it. A listener that throws does not stop the rest.
   */
  fire(file: string, press: unknown, onError?: (e: unknown) => void): number {
    const s = this.sessions.get(fileKey(file));
    if (!s) return 0;
    const event = modelEvent(s.file, s.section, press);
    if (!event) return 0;
    let n = 0;
    for (const l of [...this.listeners]) {
      if (!heardBy(s.opener, l.owner)) continue;
      n++;
      try {
        l.fn({ ...event });
      } catch (e) {
        onError?.(e);
      }
    }
    return n;
  }

  /** Throws as a change by caller would: the file is not open, or another extension opened it. */
  guard(file: string, caller: string | undefined, what: string): void {
    this.session(file, caller, what);
  }

  /** The file's session for a change by caller: open, and the caller is its opener (or one of them cannot be told). */
  private session(file: string, caller: string | undefined, what: string): Session<M> {
    if (typeof file !== "string" || !file) throw new Error(`${what} takes the file openModel opened`);
    const s = this.sessions.get(fileKey(file));
    if (!s) throw new Error(`${what}: ${file} is not open in a 3D tab of openModel's (a .glb or .gltf; open it with openModel first)`);
    if (!heardBy(s.opener, caller)) throw new Error(`${what}: ${file} was opened by ${s.opener}; only that extension changes its view`);
    return s;
  }

  private tell(key: string, change: ModelChange<M>): void {
    for (const fn of [...(this.watchers.get(key) ?? [])]) fn(change);
  }
}
