// A tool's own section and live materials on a model it opened (REDcode issue #62, for EDGEfab's Match Materials):
// the tool hands REDcode data through REDcodeApi (setModelMaterials, setModelSection, updateModelRow), the 3D view
// draws it, and the section's buttons come back through onModelEvent. None of the tool's code runs in the page: the
// Described depth of docs/design/sector-plugins.md.
//
// The pure parts: checking a section and its rows, merging one row, the event, and who may change and hear a file's
// view. No VS Code imports, so scripts/unit.mjs checks it through dist/modelSection.js; the page imports its types only.

import { checkModelMotions, type ModelMotions } from "./modelMotions";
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
export function optionalText(v: unknown, where: string, max: number): string | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string" || v.length > max) throw new Error(`${where} is a string of at most ${max} characters`);
  return v.trim() || undefined;
}

export function progressOf(v: unknown, where: string): number | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1) throw new Error(`${where} is a number from 0 to 1`);
  return v;
}

export function buttonsOf(v: unknown, where: string): ModelButton[] | undefined {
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

/** Colours as "#rrggbb"; undefined when there are none. */
export function swatchesOf(v: unknown, where: string): string[] | undefined {
  if (v === undefined || v === null) return undefined;
  if (!Array.isArray(v)) throw new Error(`${where} is a list of "#rrggbb"`);
  if (v.length > MaxSwatches) throw new Error(`${where}: at most ${MaxSwatches}`);
  v.forEach((s, i) => {
    if (typeof s !== "string" || !/^#[0-9a-fA-F]{6}$/.test(s)) throw new Error(`${where}[${i}] is a colour as "#rrggbb"`);
  });
  return v.length ? v.map((s: string) => s.toLowerCase()) : undefined;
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
  const swatches = swatchesOf(r.swatches, `${where}.swatches`);
  if (swatches) out.swatches = swatches;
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

/** A material as the page draws it: every image as base64, every value checked (the page's RenderedMaps). */
export type PageMaterial = Record<string, unknown>;

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Bytes as base64, here so this file needs no Node or browser global (the page's type check reads it too). */
export function toBase64(bytes: Uint8Array): string {
  const out: string[] = [];
  let chunk = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    chunk += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : "=") + (i + 2 < bytes.length ? B64[n & 63] : "=");
    if (chunk.length >= 8192) {
      out.push(chunk);
      chunk = "";
    }
  }
  out.push(chunk);
  return out.join("");
}

/** The first bytes of base64 text (whole groups of four), for telling what image it is. */
function fromBase64Start(s: string, chars = 24): Uint8Array {
  const text = s.slice(0, chars - (chars % 4)).replace(/=+$/, "");
  const out: number[] = [];
  let bits = 0;
  let value = 0;
  for (const ch of text) {
    const v = B64.indexOf(ch);
    if (v < 0) break;
    value = (value << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >> bits) & 255);
    }
  }
  return Uint8Array.from(out);
}

/**
 * An image of a material as base64, checked: PNG or other image bytes (a Uint8Array or ArrayBuffer), or a base64 string
 * or data:image URI of one, line breaks allowed. Throws with where it is when it is none of those, or not an image.
 */
export function base64Image(v: unknown, where: string): string {
  let b64: string;
  if (v instanceof Uint8Array || v instanceof ArrayBuffer) {
    const bytes = v instanceof Uint8Array ? v : new Uint8Array(v);
    if (!imageMime(bytes)) throw new Error(`${where} is not a PNG, JPEG, GIF or WebP image`);
    return toBase64(bytes);
  }
  if (typeof v !== "string") throw new Error(`${where} is an image: PNG bytes, a base64 string or a data:image URI`);
  b64 = v.startsWith("data:") ? v.replace(/^data:image\/[a-z0-9+.-]+;base64,/i, "") : v;
  b64 = b64.replace(/\s+/g, "");
  if (!b64 || b64.startsWith("data:") || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4 === 1) throw new Error(`${where} is not base64 (nor a data:image URI)`);
  if (!imageMime(fromBase64Start(b64))) throw new Error(`${where} is not a PNG, JPEG, GIF or WebP image`);
  return b64;
}

const ImageFields = ["baseColor", "normal", "roughness", "metalness", "emissive", "clearcoatMap", "alphaMap"] as const;
const NumberFields = ["opacity", "emissiveIntensity", "clearcoat", "clearcoatRoughness"] as const;

/** A finite number, or a list of them; throws with where it is. */
function numbers(v: unknown, where: string, list: boolean): number | number[] {
  const ok = (n: unknown) => typeof n === "number" && Number.isFinite(n);
  if (ok(v)) return v as number;
  if (list && Array.isArray(v) && v.length && v.length <= 4096 && v.every(ok)) return [...(v as number[])];
  throw new Error(`${where} is a number${list ? " or a list of numbers" : ""}`);
}

/** A plain object; throws with where it is. */
function record(v: unknown, where: string): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(`${where} is an object`);
  return v as Record<string, unknown>;
}

/**
 * One material for setModelMaterials, converted for the page and checked whole, so a bad one is refused before anything is
 * kept: what EDGEmat's renderMaterials answers (images as bytes), with images also as base64 or data:image URIs. Fields
 * this REDcode does not know are left out.
 */
export function checkMaterial(material: unknown, name: string): PageMaterial {
  const m = record(material, `setModelMaterials: ${name}`);
  const at = (f: string) => `setModelMaterials: ${name}.${f}`;
  const out: PageMaterial = {};
  for (const f of ImageFields) if (m[f] !== undefined && m[f] !== null) out[f] = base64Image(m[f], at(f));
  for (const f of NumberFields) if (m[f] !== undefined && m[f] !== null) out[f] = numbers(m[f], at(f), false);
  if (m.fidelity !== undefined && m.fidelity !== null) {
    if (m.fidelity !== "approximate" && m.fidelity !== "checked") throw new Error(`${at("fidelity")} is "approximate" or "checked"`);
    out.fidelity = m.fidelity;
  }
  if (m.decal !== undefined && m.decal !== null) {
    if (typeof m.decal !== "boolean") throw new Error(`${at("decal")} is true or false`);
    if (m.decal) out.decal = true;
  }
  if (m.coatTint !== undefined && m.coatTint !== null) {
    const t = record(m.coatTint, at("coatTint"));
    const three = (v: unknown, f: string) => {
      const n = numbers(v, at(`coatTint.${f}`), true);
      if (!Array.isArray(n) || n.length < 3) throw new Error(`${at(`coatTint.${f}`)} is a list of three numbers`);
      return n;
    };
    out.coatTint = { facing: three(t.facing, "facing"), grazing: three(t.grazing, "grazing"), bias: numbers(t.bias, at("coatTint.bias"), false) };
  }
  if (m.live !== undefined && m.live !== null) {
    const live = record(m.live, at("live"));
    if (typeof live.glsl !== "string" || !live.glsl) throw new Error(`${at("live.glsl")} is GLSL text`);
    const arrays = Object.entries(record(live.arrays ?? {}, at("live.arrays"))).map(([k, a]) => {
      const arr = record(a, at(`live.arrays.${k}`));
      if (!Array.isArray(arr.layers) || !arr.layers.length) throw new Error(`${at(`live.arrays.${k}.layers`)} is a list of images`);
      return [k, { layers: arr.layers.map((l, i) => base64Image(l, at(`live.arrays.${k}.layers[${i}]`))), colour: !!arr.colour, repeat: arr.repeat !== false }];
    });
    const textures = Object.entries(record(live.textures ?? {}, at("live.textures"))).map(([k, t]) => {
      const tex = record(t, at(`live.textures.${k}`));
      return [k, { png: base64Image(tex.png, at(`live.textures.${k}.png`)), colour: !!tex.colour, repeat: tex.repeat !== false }];
    });
    const uniforms = Object.entries(record(live.uniforms ?? {}, at("live.uniforms"))).map(([k, u]) => [k, numbers(u, at(`live.uniforms.${k}`), true)]);
    out.live = { version: numbers(live.version, at("live.version"), false), glsl: live.glsl, arrays: Object.fromEntries(arrays), textures: Object.fromEntries(textures), uniforms: Object.fromEntries(uniforms) };
  }
  return out;
}

/**
 * setModelMaterials' map, checked and converted whole: an object of material name to a material (checkMaterial) or null
 * (the GLB's own back). Names are kept as given, since they must match the GLB's. Throws before anything is kept.
 */
export function checkModelMaterials(materials: unknown): Record<string, PageMaterial | null> {
  if (!materials || typeof materials !== "object" || Array.isArray(materials)) throw new Error("setModelMaterials takes an object of material name to a material, or null");
  const entries = Object.entries(materials as Record<string, unknown>);
  if (entries.length > MaxMaterials) throw new Error(`setModelMaterials: at most ${MaxMaterials} materials at once`);
  const out: Record<string, PageMaterial | null> = {};
  for (const [name, value] of entries) {
    if (!name || name.length > 500) throw new Error("setModelMaterials: a material name is 1 to 500 characters");
    if (value !== null && (typeof value !== "object" || Array.isArray(value))) throw new Error(`setModelMaterials: ${name} is a material (an object, as EDGEmat's renderMaterials gives) or null`);
    out[name] = value === null ? null : checkMaterial(value, name);
  }
  return out;
}

/** A section's head: everything but its rows. */
export type ModelHead = Omit<ModelSection, "rows">;

/**
 * What a view showing a file hears: the whole section, its head alone (a section given without rows), one row,
 * materials, converted for the page (a null puts the GLB's own back), or the motions (null: none, at rest).
 */
export type ModelChange =
  | { type: "section"; section: ModelSection | null }
  | { type: "head"; head: ModelHead }
  | { type: "row"; row: ModelRow }
  | { type: "materials"; materials: Record<string, PageMaterial | null> }
  | { type: "motions"; motions: ModelMotions | null };

/**
 * Pictures read into data: URIs, by file, while the file is unchanged (its stamp), up to a total size: the oldest go
 * first past it. Each model that used a picture is noted, so closing the model forgets its pictures.
 */
export class PictureCache {
  private readonly entries = new Map<string, { stamp: string; uri: string; models: Set<string> }>();
  private size = 0;
  constructor(private readonly maxBytes = 64 * 1024 * 1024) {}

  /** The cached URI of a picture at this stamp, noting the model that uses it. */
  get(picture: string, stamp: string, model?: string): string | undefined {
    const e = this.entries.get(picture);
    if (!e || e.stamp !== stamp) return undefined;
    if (model) e.models.add(fileKey(model));
    // Used again: the newest.
    this.entries.delete(picture);
    this.entries.set(picture, e);
    return e.uri;
  }

  set(picture: string, stamp: string, uri: string, model?: string): void {
    this.remove(picture);
    if (uri.length > this.maxBytes) return;
    this.entries.set(picture, { stamp, uri, models: new Set(model ? [fileKey(model)] : []) });
    this.size += uri.length;
    for (const [key] of this.entries) {
      if (this.size <= this.maxBytes) break;
      this.remove(key);
    }
  }

  /** Forgets the pictures a model used (its tab closed), unless another open model uses them too. */
  forget(model: string): void {
    const m = fileKey(model);
    for (const [key, e] of [...this.entries]) {
      if (!e.models.delete(m)) continue;
      if (e.models.size === 0) this.remove(key);
    }
  }

  /** The bytes held, and how many pictures. */
  get bytes(): number {
    return this.size;
  }
  get count(): number {
    return this.entries.size;
  }

  private remove(key: string): void {
    const e = this.entries.get(key);
    if (!e) return;
    this.entries.delete(key);
    this.size -= e.uri.length;
  }
}

interface Session {
  file: string;
  opener: string | undefined;
  section: ModelSection | null;
  materials: Map<string, PageMaterial>;
  motions: ModelMotions | null;
}

interface Listener {
  owner: string | undefined;
  fn: (e: ModelEvent) => void;
}

/** What onModelRestored fires with (REDcode issue #66). */
export interface ModelRestoredEvent {
  /** The file openModel opened, made absolute. */
  file: string;
}

/** What openModel's tab keeps of itself in its page's state, for a window reload (REDcode issue #66). */
export interface KeptModel {
  file: string;
  title: string;
  /** The extension that opened it; undefined when REDcode could not tell. */
  opener?: string;
}

/** A tab's kept state as VS Code hands it back, checked: undefined when it names no model file. */
export function keptModel(state: unknown): KeptModel | undefined {
  const s = (state && typeof state === "object" ? state : {}) as Record<string, unknown>;
  // An absolute path, as openModel made it (the page's typecheck reads this file too, so no node:path here).
  if (typeof s.file !== "string" || !/^([a-z]:)?[\\/].*\.(glb|gltf)$/i.test(s.file)) return undefined;
  const title = typeof s.title === "string" && s.title.trim() ? s.title : s.file.split(/[\\/]/).pop()!;
  return { file: s.file, title, opener: typeof s.opener === "string" && s.opener ? s.opener : undefined };
}

/**
 * Each model openModel opened: who opened it, the tool's section and the materials it set, and onModelEvent's listeners.
 * Only the opener may change a file's view, and only its listeners hear the file's events (heardBy: when REDcode cannot
 * tell who made one of the calls, it lets it through). Closing the tab or closeModel drops a file whole.
 */
export class ModelSessions {
  private readonly sessions = new Map<string, Session>();
  private readonly listeners = new Set<Listener>();
  private readonly restoredListeners = new Set<{ owner: string | undefined; fn: (e: ModelRestoredEvent) => void }>();
  private readonly watchers = new Map<string, Set<(change: ModelChange) => void>>();

  /** openModel on a file: a new file starts clean; the same file opened by another tool starts clean for it. */
  open(file: string, opener: string | undefined): void {
    const key = fileKey(file);
    const known = this.sessions.get(key);
    if (known && (known.opener === opener || opener === undefined)) return;
    if (known && known.opener === undefined) {
      known.opener = opener;
      return;
    }
    this.sessions.set(key, { file, opener, section: null, materials: new Map(), motions: null });
    if (known) {
      if (known.section) this.tell(key, { type: "section", section: null });
      if (known.materials.size) this.tell(key, { type: "materials", materials: Object.fromEntries([...known.materials.keys()].map((n) => [n, null])) });
      if (known.motions) this.tell(key, { type: "motions", motions: null });
    }
  }

  has(file: string): boolean {
    return this.sessions.has(fileKey(file));
  }

  /** Who opened a file, when it is open and REDcode could tell. */
  opener(file: string): string | undefined {
    return this.sessions.get(fileKey(file))?.opener;
  }

  /** The files a caller has open (openModels, REDcode issue #66). */
  files(caller: string | undefined): string[] {
    return [...this.sessions.values()].filter((s) => heardBy(s.opener, caller)).map((s) => s.file);
  }

  /** Adds an onModelRestored listener for an extension; answers the function that removes it. */
  listenRestored(owner: string | undefined, fn: (e: ModelRestoredEvent) => void): () => void {
    const l = { owner, fn };
    this.restoredListeners.add(l);
    return () => void this.restoredListeners.delete(l);
  }

  /** Tells a file's opener that a window reload brought its tab back; answers how many listeners got it. */
  fireRestored(file: string, onError?: (e: unknown) => void): number {
    const s = this.sessions.get(fileKey(file));
    if (!s) return 0;
    let n = 0;
    for (const l of [...this.restoredListeners]) {
      if (!heardBy(s.opener, l.owner)) continue;
      n++;
      try {
        l.fn({ file: s.file });
      } catch (e) {
        onError?.(e);
      }
    }
    return n;
  }

  /** The section shown, or null. */
  section(file: string): ModelSection | null {
    return this.sessions.get(fileKey(file))?.section ?? null;
  }

  /** The materials set, by name. */
  materials(file: string): Record<string, PageMaterial> {
    return Object.fromEntries(this.sessions.get(fileKey(file))?.materials ?? []);
  }

  setSection(file: string, caller: string | undefined, section: unknown): ModelSection | null {
    const s = this.session(file, caller, "setModelSection");
    const checked = checkSection(section);
    // A section without rows keeps the rows shown, so the head (its line, bar and buttons) changes alone and the view is
    // sent only that; rows: [] clears them.
    if (checked && checked.rows === undefined && s.section) {
      const head: ModelHead = { ...checked };
      if (s.section.rows) checked.rows = s.section.rows;
      s.section = checked;
      this.tell(fileKey(file), { type: "head", head });
      return s.section;
    }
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

  setMaterials(file: string, caller: string | undefined, materials: unknown): Record<string, PageMaterial | null> {
    const s = this.session(file, caller, "setModelMaterials");
    const checked = checkModelMaterials(materials);
    for (const [name, m] of Object.entries(checked)) {
      if (m === null) s.materials.delete(name);
      else s.materials.set(name, m);
    }
    this.tell(fileKey(file), { type: "materials", materials: checked });
    return checked;
  }

  /** The motions set (REDcode issue #68), or null. */
  motions(file: string): ModelMotions | null {
    return this.sessions.get(fileKey(file))?.motions ?? null;
  }

  /** Sets the motions, checked whole first, in place of the ones before; null (or none in it) stops everything. */
  setMotions(file: string, caller: string | undefined, motions: unknown): ModelMotions | null {
    const s = this.session(file, caller, "setModelMotions");
    s.motions = checkModelMotions(motions);
    this.tell(fileKey(file), { type: "motions", motions: s.motions });
    return s.motions;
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
  watch(file: string, fn: (change: ModelChange) => void): () => void {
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
  private session(file: string, caller: string | undefined, what: string): Session {
    if (typeof file !== "string" || !file) throw new Error(`${what} takes the file openModel opened`);
    const s = this.sessions.get(fileKey(file));
    if (!s) throw new Error(`${what}: ${file} is not open in a 3D tab of openModel's (a .glb or .gltf; open it with openModel first)`);
    if (!heardBy(s.opener, caller)) throw new Error(`${what}: ${file} was opened by ${s.opener}; only that extension changes its view`);
    return s;
  }

  private tell(key: string, change: ModelChange): void {
    for (const fn of [...(this.watchers.get(key) ?? [])]) fn(change);
  }
}
