// The game's ads, read from the modder's own copy of the game through REDbridge (docs/design/ad-editor.md, AD1): which
// there are, from TweakDB, and each one's drawing and animation. What is read is kept in a folder of REDcode's cache for
// the game build. No VS Code imports.

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { AdShapes } from "./ads";
import { fontKey, type AdFile, type AdFont, type AdItem, type GameAd } from "./adTypes";
import { Atlases, chunk, gameJson, Pictures, readFonts, str, type InkCall } from "./inkArt";
import { InkHandles, plain } from "./inkLayout";
import { childrenOf, type PlaySequence, type PlayStep } from "./inkPlay";
import type { InkCurve, InkMode } from "./inkWrite";

type Json = Record<string, unknown>;
/** Raise it when what is kept of a file changes shape. */
export const AdFileVersion = 4;

type Rec = { path: string; flats: Record<string, unknown> };
async function records(call: InkCall, type: string, flats: string[]): Promise<Rec[]> {
  const out: Rec[] = [];
  for (;;) {
    const r = await call<{ items: Rec[]; total: number }>("tweakdb.records", { type, flats, offset: out.length, limit: 5000 });
    out.push(...r.items);
    if (!r.items.length || out.length >= r.total) return out;
  }
}

/** "Us_Cracks" as "Us Cracks", "VendingAd.budget_arms2" as "Budget Arms 2". */
export const adName = (id: string): string =>
  id
    .replace(/^\w+\./, "")
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z0-9])/g, "$1 $2")
    .replace(/\b[a-z]/g, (c) => c.toUpperCase())
    .replace(/ +/g, " ")
    .trim();

/** Raise it when what is kept of the list changes shape. */
const AdListVersion = 1;
/** The ads TweakDB knows, by name. Loading TweakDB takes REDbridge some 15 seconds, so the list is kept for the game build. */
export async function gameAds(call: InkCall, dir: string): Promise<GameAd[]> {
  const kept = path.join(dir, "ads", "list.json");
  try {
    const known = JSON.parse(fs.readFileSync(kept, "utf8")) as { version: number; ads: GameAd[] };
    if (known.version === AdListVersion) return known.ads;
  } catch {
    // not read yet
  }
  const ads = await readList(call);
  fs.mkdirSync(path.dirname(kept), { recursive: true });
  fs.writeFileSync(kept, JSON.stringify({ version: AdListVersion, ads }));
  return ads;
}
async function readList(call: InkCall): Promise<GameAd[]> {
  const ads = await records(call, "Advertisement", ["resource", "definitions"]);
  const shapes = new Map((await records(call, "AdvertisementFormatDef", ["format", "libraryName"])).map((r) => [r.path, r.flats]));
  const lists = new Map<string, number>();
  for (const g of await records(call, "AdvertisementGroup", ["advertisements"])) for (const a of new Set((g.flats.advertisements as string[] | undefined) ?? [])) lists.set(a, (lists.get(a) ?? 0) + 1);
  const label = (format: string) => AdShapes.find((s) => `Format_${s.id}` === format)?.label ?? format.replace(/^Format_/, "").replace(/_/g, " ");
  return ads
    .flatMap((a): GameAd[] => {
      const file = str(a.flats.resource);
      if (!/\.inkwidget$/i.test(file)) return [];
      const own = ((a.flats.definitions as string[] | undefined) ?? []).flatMap((d) => {
        const f = shapes.get(d);
        return f?.libraryName ? [{ id: String(f.format).replace(/^Format_/, ""), label: label(String(f.format)), item: str(f.libraryName) }] : [];
      });
      const at = (id: string) => AdShapes.findIndex((s) => s.id === id);
      own.sort((x, y) => (at(x.id) < 0 ? 99 : at(x.id)) - (at(y.id) < 0 ? 99 : at(y.id)));
      return own.length ? [{ id: a.path, name: adName(a.path), file, shapes: own, lists: lists.get(a.path) ?? 0 }] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}

/** What the drawing of an ad needs of a widget. */
const Kept = new Set(["$type", "name", "size", "layout", "renderTransform", "renderTransformPivot", "opacity", "visible", "tintColor", "effects", "children", "childOrder", "fitToContent", "affectsLayoutWhenHidden", "textureAtlas", "texturePart", "useNineSliceScale", "mirrorType", "contentHAlign", "contentVAlign", "tileType", "text", "fontFamily", "fontSize", "fontStyle", "letterCase", "textHorizontalAlignment", "textVerticalAlignment", "gradientMode", "angle", "startColor", "endColor", "vertexList", "thickness", "invertMask", "videoResource"]);

/** Adds to a widget that is being slimmed what the caller needs of it; what it gives back goes on to the widgets in it. */
type More = (handles: InkHandles, widget: Json, out: Json, around: string) => string;
/** A widget and all in it, without the handles and the rest of the file. */
export function slim(handles: InkHandles, widget: Json, more?: More, around = ""): Json {
  const value = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(value);
    if (!v || typeof v !== "object") return v;
    const p = plain(v);
    if (p !== v) return p;
    return Object.fromEntries(Object.entries(v).filter(([k]) => k !== "$type").map(([k, x]) => [k, value(x)]));
  };
  const out: Json = {};
  for (const [k, v] of Object.entries(widget)) if (Kept.has(k)) out[k] = value(v);
  out.$type = widget.$type;
  out.effects = ((widget.effects as unknown[] | undefined) ?? []).map((e) => handles.get(e)).flatMap((e) => (e ? [{ ...(value(e) as Json), $type: e.$type }] : []));
  const inside = more?.(handles, widget, out, around) ?? around;
  if (widget.children) out.children = { children: handles.children(widget).map((c) => slim(handles, c, more, inside)) };
  // A bar that is there only while the game's own censoring is on.
  if (handles.controller(widget, "inkCensorshipController")) out.visible = 0;
  return out;
}

/** One item of a widget library: its top widget, and the handles its references point at. */
export function openItem(item: Json): { handles: InkHandles; top: Json } | undefined {
  // The copy with whole handles: its references all point inside the item.
  const full = (((item.packageData as Json | undefined)?.Data as Json | undefined)?.Chunks as Json[] | undefined)?.[0] ?? ((((item.package as Json | undefined)?.Data as Json | undefined)?.File as Json | undefined)?.RootChunk as Json | undefined);
  const handles = full && new InkHandles(full), top = handles?.get(full!.rootWidget);
  return handles && top ? { handles, top } : undefined;
}
/** The sheets and the font families of a slimmed widget and all in it. */
export function usedBy(w: Json, atlases: Set<string>, fonts: Set<string>): void {
  const atlas = str((w.textureAtlas as Json | undefined)?.DepotPath), family = str((w.fontFamily as Json | undefined)?.DepotPath);
  if (atlas && !/^\d+$/.test(atlas)) atlases.add(atlas);
  if (family && !/^\d+$/.test(family)) fonts.add(family);
  for (const c of childrenOf(w)) usedBy(c, atlases, fonts);
}

const Bare = /^inkanim|Interpolator$/g;
function sequenceOf(handles: InkHandles, raw: Json): PlaySequence {
  const targets = ((raw.targets as unknown[] | undefined) ?? []).map((t) => (handles.get(t)?.path as number[] | undefined) ?? undefined);
  const stills: number[] = [];
  const out: PlaySequence = { name: str(raw.name), targets: [] };
  ((raw.definitions as unknown[] | undefined) ?? []).forEach((d, i) => {
    const def = handles.get(d), at = targets[i];
    if (!def || !at) return;
    const toggles: number[] = [];
    for (const e of ((def.events as unknown[] | undefined) ?? []).map((x) => handles.get(x))) {
      if (e?.$type === "inkanimAdvertPauseEvent") stills.push(Number(e.startTime));
      else if (e?.$type === "inkanimToggleVisibilityEvent") toggles.push(Number(e.startTime));
    }
    const steps = ((def.interpolators as unknown[] | undefined) ?? []).flatMap((x): PlayStep[] => {
      const s = handles.get(x);
      if (!s) return [];
      const what = String(s.$type).replace(Bare, "");
      const timed = { start: Number(s.startDelay) || 0, duration: Number(s.duration) || 0, mode: String(s.interpolationMode) as InkMode, curve: String(s.interpolationType) as InkCurve };
      const values = [s.startValue, s.endValue].map((v) => {
        if (typeof v !== "object" || !v) return Number(v);
        const o = v as Record<string, number>;
        return what === "Color" ? [o.Red!, o.Green!, o.Blue!, o.Alpha!] : what === "Margin" ? [o.left!, o.top!, o.right!, o.bottom!] : [o.X!, o.Y!];
      });
      const effect = what === "Effect" ? { effect: String(s.effectType), name: str(s.effectName), param: str(s.paramName) } : {};
      return [{ what, from: values[0], to: values[1], ...timed, ...effect } as PlayStep];
    });
    out.targets.push({ path: at, steps, ...(toggles.length ? { toggles } : {}) });
  });
  if (stills.length) out.still = Math.min(...stills);
  return out;
}

const keptAs = (dir: string, file: string): string => path.join(dir, "ads", `${path.win32.basename(file, ".inkwidget")}-${createHash("sha1").update(file).digest("hex").slice(0, 8)}.json`);

/** A file of ads: its drawings, its animations, the pictures and the fonts, the last two as files in `dir`. */
export async function readAdFile(call: InkCall, dir: string, file: string): Promise<AdFile> {
  const kept = keptAs(dir, file);
  try {
    const known = JSON.parse(fs.readFileSync(kept, "utf8")) as AdFile;
    if (known.version === AdFileVersion) return known;
  } catch {
    // not read yet
  }
  const root = chunk(await gameJson(call, file));
  const out: AdFile = { version: AdFileVersion, items: {}, sequences: [], parts: {}, textures: [], fonts: [] };
  const atlases = new Set<string>(), fonts = new Set<string>();
  for (const item of (root.libraryItems as Json[] | undefined) ?? []) {
    const opened = openItem(item);
    if (!opened) continue;
    const { handles, top } = opened;
    const plays = str(handles.controller(top, "inkAnimatedAdvertController")?.animName);
    const own: AdItem = { root: slim(handles, top), ...(plays && plays !== "None" ? { plays } : {}) };
    out.items[str(item.name)] = own;
    const lamp = handles.controller(top, "gameuiAdvertLightColorPickerController")?.lightColor as Record<string, number> | undefined;
    if (lamp && !out.light) out.light = [lamp.Red! / 255, lamp.Green! / 255, lamp.Blue! / 255];
    usedBy(own.root, atlases, fonts);
  }
  const animations = str((root.animationLibraryResRef as Json | undefined)?.DepotPath);
  if (/\.inkanim$/i.test(animations)) {
    const list = chunk(await gameJson(call, animations)), handles = new InkHandles(list);
    out.sequences = ((list.sequences as unknown[] | undefined) ?? []).map((s) => handles.get(s)).flatMap((s) => (s ? [sequenceOf(handles, s)] : []));
  }
  const sheets = new Atlases(call, new Pictures(call, dir), out.parts, out.textures);
  for (const a of atlases) {
    // One of the game's own ads names a sheet the game does not ship.
    await sheets.add(a).catch(() => undefined);
  }
  for (const family of fonts) out.fonts.push(...(await fontsOf(call, family, dir).catch(() => [])));
  fs.mkdirSync(path.dirname(kept), { recursive: true });
  fs.writeFileSync(kept, JSON.stringify(out));
  return out;
}

const fontName = (family: string, weight: string): string => `${fontKey(family, weight).toLowerCase().replace(/[^\w-]+/g, "_")}.ttf`;
/** A font family's files in `dir`, one for each style. */
export async function fontsOf(call: InkCall, family: string, dir: string): Promise<AdFont[]> {
  const known = path.join(dir, "fonts", `${fontKey(family, "list").replace(/[^\w-]+/g, "_")}.json`);
  if (fs.existsSync(known)) return JSON.parse(fs.readFileSync(known, "utf8")) as AdFont[];
  const list = (await readFonts(call, family, dir, (w) => fontName(family, w))).map((w): AdFont => ({ key: fontKey(family, w), file: fontName(family, w) }));
  fs.writeFileSync(known, JSON.stringify(list));
  return list;
}
