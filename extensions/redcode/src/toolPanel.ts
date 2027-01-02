// What a tool puts beside its overlays in the sector view (REDcode issue #35, docs/design/sector-plugins.md, P4):
// actions on the view's bar and on the picked thing, and a section of rows in the Tools tab. Plain data, checked here;
// the view draws it, and a click comes back as an event.
//
// No VS Code imports, so scripts/unit.mjs checks it through dist/sectorTools.js.

import { checkText } from "../../../packages/world-view/src/overlayItems";
import { buttonsOf, optionalText, progressOf, swatchesOf, type ModelButton } from "./modelSection";

/** What a picked action is for. "things" are the sector's own, "meshes" those of them that are a mesh. */
export type ActionFor = "items" | "things" | "meshes" | "all";

/** A button of a tool's. */
export interface SectorAction {
  /** Unique in the tool's actions; comes back in onDidRunAction. */
  id: string;
  label: string;
  /** Its tooltip. */
  title?: string;
  /** "bar": on the view's bar, always there. "picked": on the picked thing, when it is one the action is for. */
  where: "bar" | "picked";
  /** For a picked action: the tool's own items ("items", when not given), the sector's things, or both. */
  for?: ActionFor;
  /** Only for the items of this overlay. */
  overlay?: string;
  /**
   * For an action on the sector's things. true: only for a thing that one of the tool's overlays names in its nodes,
   * such as one it ghosts; false: only for one that none does.
   */
  marked?: boolean;
  /** For an action on the sector's things: only for one of several copies that an entry places. */
  copies?: boolean;
  /** Classes of the sector's nodes it cannot be used on, each with why: the button is then there, greyed out, and says so. */
  not?: Record<string, string>;
}

/** A line of a tool's section. */
export interface SectorRow {
  /** Unique in the section. */
  id: string;
  label: string;
  /** Beside the label, in grey. */
  detail?: string;
  /** The id of the row it stands under, for a tree: that row then folds. */
  parent?: string;
  /** A row with others under it starts folded out; folded when not given. The modder's own folding stays. */
  open?: boolean;
  /** Colours as "#rrggbb", such as a material's. */
  swatches?: string[];
  /** A spinner on the row. */
  busy?: boolean;
  buttons?: ModelButton[];
}

/** A tool's own section in the Tools tab, under its overlays. */
export interface SectorSection {
  /** A heading; none when not given, as the tool's name is over it. */
  title?: string;
  text?: string;
  /** 0 to 1: a bar under the text. */
  progress?: number;
  buttons?: ModelButton[];
  rows?: SectorRow[];
}

export const MaxActions = 24;
const MaxClasses = 200;
/** A scene's objects can be thousands; the folded ones cost nothing. */
export const MaxSectionRows = 10000;

/** setActions' list, checked. */
export function checkActions(v: unknown): SectorAction[] {
  if (!Array.isArray(v)) throw new Error("setActions takes a list of { id, label, where }");
  if (v.length > MaxActions) throw new Error(`setActions: at most ${MaxActions} actions`);
  const seen = new Set<string>();
  return v.map((x, i) => {
    const at = `setActions[${i}]`;
    const o = (x ?? {}) as Record<string, unknown>;
    const id = checkText(o.id, `${at}.id`, 200);
    if (seen.has(id)) throw new Error(`setActions: two actions have the id ${id}`);
    seen.add(id);
    const label = checkText(o.label, `${at}.label`, 40).trim();
    if (o.where !== "bar" && o.where !== "picked") throw new Error(`${at}.where is "bar" or "picked"`);
    const title = optionalText(o.title, `${at}.title`, 300);
    const out: SectorAction = { id, label, where: o.where, ...(title ? { title } : {}) };
    if (o.where === "bar") {
      if (o.for !== undefined || o.overlay !== undefined) throw new Error(`${at}: for and overlay are for an action on the picked thing`);
      return out;
    }
    const whom = o.for ?? "items";
    if (whom !== "items" && whom !== "things" && whom !== "meshes" && whom !== "all") throw new Error(`${at}.for is "items", "things", "meshes" or "all"`);
    out.for = whom;
    if (o.overlay !== undefined) {
      if (whom !== "items") throw new Error(`${at}.overlay goes with for: "items"`);
      out.overlay = checkText(o.overlay, `${at}.overlay`, 200);
    }
    for (const k of ["marked", "copies"] as const) {
      if (o[k] === undefined) continue;
      if (typeof o[k] !== "boolean") throw new Error(`${at}.${k} is true or false`);
      if (whom === "items") throw new Error(`${at}.${k} goes with for: "things", "meshes" or "all"`);
      out[k] = o[k];
    }
    if (o.not !== undefined) {
      if (whom === "items") throw new Error(`${at}.not goes with for: "things", "meshes" or "all"`);
      const list = o.not && typeof o.not === "object" && !Array.isArray(o.not) ? Object.entries(o.not) : undefined;
      if (!list || list.length > MaxClasses) throw new Error(`${at}.not names at most ${MaxClasses} node classes, each with why: { worldMeshNode: "..." }`);
      out.not = Object.fromEntries(list.map(([c, why]) => [checkText(c, `${at}.not`, 200), checkText(why, `${at}.not.${c}`, 300)]));
    }
    return out;
  });
}

/** setSection's section, checked: everything but what a row selects, which checkThing takes. */
export function checkToolSection<T>(v: unknown, checkThing: (thing: unknown, where: string) => T): (Omit<SectorSection, "rows"> & { rows?: (SectorRow & { thing?: T })[] }) | null {
  if (v === null) return null;
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("setSection takes { title, text, progress, buttons, rows }, or null");
  const s = v as Record<string, unknown>;
  const title = optionalText(s.title, "setSection: title", 80);
  const line = optionalText(s.text, "setSection: text", 300);
  const progress = progressOf(s.progress, "setSection: progress");
  const buttons = buttonsOf(s.buttons, "setSection: buttons");
  const out = { ...(title ? { title } : {}), ...(line ? { text: line } : {}), ...(progress !== undefined ? { progress } : {}), ...(buttons ? { buttons } : {}) };
  if (s.rows === undefined || s.rows === null) return out;
  if (!Array.isArray(s.rows)) throw new Error("setSection: rows is a list of { id, label }");
  if (s.rows.length > MaxSectionRows) throw new Error(`setSection: at most ${MaxSectionRows} rows`);
  const parents = new Map<string, string | undefined>();
  const rows = s.rows.map((x, i) => {
    const at = `setSection: rows[${i}]`;
    const o = (x ?? {}) as Record<string, unknown>;
    const id = checkText(o.id, `${at}.id`, 200);
    if (parents.has(id)) throw new Error(`setSection: two rows have the id ${id}`);
    const parent = optionalText(o.parent, `${at}.parent`, 200);
    parents.set(id, parent);
    for (const k of ["open", "busy"]) if (o[k] !== undefined && typeof o[k] !== "boolean") throw new Error(`${at}.${k} is true or false`);
    const detail = optionalText(o.detail, `${at}.detail`, 300);
    const swatches = swatchesOf(o.swatches, `${at}.swatches`);
    const own = buttonsOf(o.buttons, `${at}.buttons`);
    return {
      id,
      label: checkText(o.label, `${at}.label`, 200).trim(),
      ...(detail ? { detail } : {}),
      ...(parent ? { parent } : {}),
      ...(o.open ? { open: true } : {}),
      ...(swatches ? { swatches } : {}),
      ...(o.busy ? { busy: true } : {}),
      ...(own ? { buttons: own } : {}),
      ...(o.thing !== undefined && o.thing !== null ? { thing: checkThing(o.thing, `${at}.thing`) } : {}),
    };
  });
  // Every row hangs from one without a parent: one that did not would never show.
  const rooted = new Set<string>();
  for (const id of parents.keys()) {
    const way: string[] = [];
    for (let at: string | undefined = id; at !== undefined && !rooted.has(at); at = parents.get(at)) {
      if (!parents.has(at)) throw new Error(`setSection: there is no row ${at} for ${way.at(-1)} to stand under`);
      if (way.includes(at)) throw new Error(`setSection: the row ${at} stands under itself`);
      way.push(at);
    }
    for (const x of way) rooted.add(x);
  }
  return { ...out, rows };
}
