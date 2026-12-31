// The game's six perk trees, read from the modder's own copy of the game through REDbridge (docs/design/perk-trees.md,
// PT1): the perk screens and their pictures, the styles that colour them, and the perks from TweakDB. No VS Code
// imports: scripts and the unit checks use it.
//
// The perk screen file is large (about 94 MB as JSON), so what the editor needs of it is worked out once for a game
// build and kept in the cache folder given.

import * as fs from "node:fs";
import * as path from "node:path";
import { InkHandles, inkDrawables, plain, type InkDrawable } from "./inkLayout";
import { fontFile, partKey, type CellPiece, type PerkArt, type PerkData, type PerkPart, type PerkScreen, type PerkStyle, type PerkTree, type PerkTreePerk, type PerkTrees, type Rgba } from "./perkTypes";

export type PerkCall = <T = unknown>(method: string, params: Record<string, unknown>) => Promise<T>;

type Json = Record<string, unknown>;
const str = (v: unknown): string => String(plain(v) ?? "");

const ScreenFile = "base\\gameplay\\gui\\fullscreen\\perks\\new_perks.inkwidget";
const FontFile = "base\\gameplay\\gui\\fonts\\raj\\raj.inkfontfamily";
const StyleFile = "base\\gameplay\\gui\\fullscreen\\perks\\new_perks_style.inkstyle";
/** Raise it when the art worked out from the files changes shape. */
const ArtVersion = 4;

const pngSize = (file: string): { w: number; h: number } => {
  const fd = fs.openSync(file, "r");
  try {
    const head = Buffer.alloc(24);
    fs.readSync(fd, head, 0, 24, 0);
    return { w: head.readUInt32BE(16), h: head.readUInt32BE(20) };
  } finally {
    fs.closeSync(fd);
  }
};

async function gameJson(call: PerkCall, file: string): Promise<Json> {
  const r = await call<string | { json: string }>("cr2w.toJson", { path: file });
  return JSON.parse(typeof r === "string" ? r : r.json) as Json;
}
const chunk = (j: Json): Json => ((j.Data as Json).RootChunk as Json) ?? {};

export const pictureFile = (dir: string, texture: string): string => path.join(dir, "textures", `${texture.replace(/[\\/]/g, "_")}.png`);

/** Where a texture's picture is kept; it is made on the first ask. */
export class PerkPictures {
  constructor(
    private readonly call: PerkCall,
    private readonly dir: string,
  ) {}

  async file(texture: string): Promise<string> {
    const file = pictureFile(this.dir, texture);
    if (!fs.existsSync(file)) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      await this.call("texture.toPng", { path: texture, outFile: file });
    }
    return file;
  }
}

/** The game's font, each weight as the font file it holds, in `dir`/fonts. */
export async function readFonts(call: PerkCall, dir: string): Promise<string[]> {
  const out: string[] = [];
  fs.mkdirSync(path.join(dir, "fonts"), { recursive: true });
  for (const s of (chunk(await gameJson(call, FontFile)).fontStyles as Json[] | undefined) ?? []) {
    const weight = str(s.styleName);
    const file = str((s.font as Json | undefined)?.DepotPath);
    if (!/^[\w-]+$/.test(weight) || !file || /^\d+$/.test(file)) continue;
    const bytes = Buffer.from(String((chunk(await gameJson(call, file)).fontBuffer as Json | undefined)?.Bytes ?? ""), "base64");
    if (bytes.length < 100) continue;
    fs.writeFileSync(path.join(dir, "fonts", fontFile(weight)), bytes);
    out.push(weight);
  }
  return out;
}

/** Atlases, read once each: their parts join `parts`, their pictures `textures`. */
class Atlases {
  private readonly read = new Set<string>();

  constructor(
    private readonly call: PerkCall,
    private readonly pictures: PerkPictures,
    readonly parts: Record<string, PerkPart>,
    readonly textures: string[],
  ) {
  }

  async add(atlas: string): Promise<void> {
    if (!atlas || /^\d+$/.test(atlas) || this.read.has(atlas)) return;
    this.read.add(atlas);
    const root = chunk(await gameJson(this.call, atlas));
    const slots = (root.slots as { Elements?: Json[] } | Json[] | undefined) ?? [];
    // The first slot is the 4K picture.
    const slot = (Array.isArray(slots) ? slots : (slots.Elements ?? []))[0] as { texture?: Json; parts?: Json[]; slices?: Json[] } | undefined;
    const texture = str(slot?.texture?.DepotPath);
    if (!slot || !texture || /^\d+$/.test(texture)) return;
    const size = pngSize(await this.pictures.file(texture));
    const known = this.textures.indexOf(texture);
    const at = known >= 0 ? known : this.textures.push(texture) - 1;
    for (const p of slot.parts ?? []) {
      const uv = p.clippingRectInUVCoords as { Left: number; Top: number; Right: number; Bottom: number };
      const x = Math.round(uv.Left * size.w);
      const y = Math.round(uv.Top * size.h);
      this.parts[partKey(atlas, str(p.partName))] = { texture: at, x, y, w: Math.round(uv.Right * size.w) - x, h: Math.round(uv.Bottom * size.h) - y };
    }
    for (const s of slot.slices ?? []) {
      const part = this.parts[partKey(atlas, str(s.partName))];
      const r = s.nineSliceScaleRect as { Left: number; Top: number; Right: number; Bottom: number };
      if (part) part.slice = { left: r.Left, top: r.Top, right: r.Right, bottom: r.Bottom };
    }
  }
}

/** The styles of a file and of the ones it imports, the values looked up. */
async function readStyle(call: PerkCall, file: string): Promise<PerkStyle> {
  const raw: Record<string, Record<string, unknown>> = {};
  const seen = new Set<string>();
  const add = async (f: string) => {
    if (seen.has(f) || !f || /^\d+$/.test(f)) return;
    seen.add(f);
    const root = chunk(await gameJson(call, f));
    for (const s of (root.styles as Json[] | undefined) ?? []) {
      for (const p of (s.properties as Json[] | undefined) ?? []) {
        const states = (raw[str(p.propertyPath)] ??= {});
        // The file asked for comes first, so it wins over what it imports.
        const state = str(s.state);
        if (!(state in states)) states[state] = (p.value as Json | undefined)?.Value;
      }
    }
    for (const i of (root.styleImports as Json[] | undefined) ?? []) await add(str(i.DepotPath));
  };
  await add(file);
  const value = (v: unknown, depth = 0): Rgba | number | string | undefined => {
    if (typeof v === "number" || typeof v === "string") return v;
    if (!v || typeof v !== "object") return undefined;
    const j = v as Json;
    if ("referencedPath" in j) return depth > 8 ? undefined : value(raw[str(j.referencedPath)]?.Default, depth + 1);
    if ("Red" in j) return [Number(j.Red), Number(j.Green), Number(j.Blue), Number(j.Alpha ?? 1)];
    const p = plain(j);
    return typeof p === "string" || typeof p === "number" ? p : undefined;
  };
  const out: PerkStyle = {};
  for (const [name, states] of Object.entries(raw)) {
    for (const [state, v] of Object.entries(states)) {
      const got = value(v);
      if (got !== undefined) (out[name] ??= {})[state] = got;
    }
  }
  return out;
}

type Item = { root: Json; handles: InkHandles };

/** One of the file's screens as places, wires and pieces. */
function readScreen(item: Item, atlases: Atlases): PerkScreen {
  const { root, handles } = item;
  const partSize = (atlas: string, part: string) => atlases.parts[partKey(atlas, part)];
  const size = root.size as { X: number; Y: number };
  const screen: PerkScreen = { w: size.X, h: size.Y, pieces: [], places: [], cells: [], links: {}, marks: [] };
  // The places' controllers name their cell and their wires; the screen's own names the lines and the tiers' texts.
  const cellSlot = new Map<string, string>();
  const keep = new Set<string>();
  const tags = new Map<string, string>();
  const walk = (w: Json) => {
    const place = handles.controller(w, "NewPerksPerkContainerLogicController");
    if (place) {
      const slot = str(place.slotIdentifier);
      const cell = handles.refId(place.perkWidget);
      if (cell) cellSlot.set(cell, slot);
      screen.links[slot] = ((place.wiresConnections as Json[] | undefined) ?? []).map((c) => {
        const wires = ((c.wires as Json[] | undefined) ?? []).map((x) => handles.refId(x)).filter((x): x is string => !!x);
        for (const id of wires) {
          keep.add(id);
          tags.set(id, "wire");
        }
        return { target: str(c.targetSlot), wires, asks: ((c.connectionDependancies as unknown[] | undefined) ?? []).map(str), together: !!c.dependanciesPresenceToggle };
      });
    }
    const own = handles.controller(w, "NewPerksScreenLogicController");
    if (own) {
      const tag = (ref: unknown, name: string) => {
        const id = handles.refId(ref);
        if (id) tags.set(id, name);
      };
      tag(own.animationLineWidget, "line");
      tag(own.attributeButtonWidget, "button");
      ((own.tiers as Json[] | undefined) ?? []).forEach((t, i) => {
        tag(t.wrapper, `tier:${i}`);
        tag(t.attributeLevelWrapper, `asks:${i}`);
      });
    }
    const gauge = handles.controller(w, "NewPerksGaugeController");
    if (gauge) screen.marks = ((gauge.levels as Json[] | undefined) ?? []).map((l) => ({ level: Number(l.level), height: Number(l.height) }));
    for (const c of handles.children(w)) walk(c);
  };
  walk(root);

  const kinds = new Map<string, number>();
  const cellOf = (widget: Json): number => {
    const own = handles.controller(widget, "NewPerksPerkItemLogicController");
    const roles = new Map<string, CellPiece["role"]>();
    const role = (ref: unknown, name: CellPiece["role"]) => {
      const id = handles.refId(ref);
      if (id) roles.set(id, name);
    };
    role(own?.icon, "icon");
    role(own?.lockIcon, "lock");
    role(own?.requiredPointsText, "points");
    role(own?.levelText, "level");
    const pieces: CellPiece[] = [];
    let mask: InkDrawable | undefined;
    for (const d of inkDrawables(handles, widget, { partSize, keep: new Set(roles.keys()) })) {
      const r = roles.get(d.id);
      if (d.kind === "mask") mask = strip(d);
      // What a hidden wrapper holds stays hidden: the game shows its own references only, not what is around them.
      else pieces.push(r ? { ...strip(d), role: r } : strip(d));
    }
    const icon = pieces.find((p) => p.role === "icon");
    if (icon && mask) icon.mask = mask;
    const key = JSON.stringify(pieces);
    const known = kinds.get(key);
    if (known !== undefined) return known;
    kinds.set(key, screen.cells.length);
    return screen.cells.push(pieces) - 1;
  };

  const cells: { index: number; place: number }[] = [];
  const pieces = inkDrawables(handles, root, {
    partSize,
    keep,
    tag: (id) => tags.get(id),
    enter: (w, id, at) => {
      const slot = cellSlot.get(id);
      if (!slot) return false;
      const place = screen.places.push({ slot, m: at.m, w: at.w, h: at.h, cell: cellOf(w) }) - 1;
      cells.push({ index: at.index, place });
      return true;
    },
  });
  let next = 0;
  pieces.forEach((piece, i) => {
    for (; next < cells.length && cells[next].index <= i; next++) screen.pieces.push({ place: cells[next].place });
    screen.pieces.push({ piece });
  });
  for (; next < cells.length; next++) screen.pieces.push({ place: cells[next].place });
  return screen;
}

/** A cell's piece without its handle: the same cell in two places must read the same. */
const strip = (d: InkDrawable): InkDrawable => ({ ...d, id: "" });

/** The atlases a screen's pictures come from. */
function atlasesOf(root: Json, handles: InkHandles): Set<string> {
  const out = new Set<string>();
  const walk = (w: Json) => {
    const a = str((w.textureAtlas as Json | undefined)?.DepotPath);
    if (a && a !== "0") out.add(a);
    for (const c of handles.children(w)) walk(c);
  };
  walk(root);
  return out;
}

/**
 * The perk screens' art. `dir` holds what was worked out before, for this very game build: the caller gives another
 * folder, or an emptied one, when the game changes.
 */
export async function perkArt(call: PerkCall, dir: string, progress?: (text: string) => void): Promise<PerkArt> {
  const file = path.join(dir, "art.json");
  try {
    const kept = JSON.parse(fs.readFileSync(file, "utf8")) as PerkArt;
    if (kept.version === ArtVersion) return kept;
  } catch {
    // none yet
  }
  progress?.("the perk screens");
  const root = chunk(await gameJson(call, ScreenFile));
  const pictures = new PerkPictures(call, dir);
  const atlases = new Atlases(call, pictures, {}, []);
  const item = (name: string): Item => {
    const found = ((root.libraryItems as Json[] | undefined) ?? []).find((i) => str(i.name) === name);
    if (!found) throw new Error(`The game's perk screen file has no ${name}.`);
    const handles = new InkHandles(found);
    // The item's package holds a library instance, whose root widget is the screen.
    const stack: unknown[] = [found];
    while (stack.length) {
      const o = stack.shift();
      if (Array.isArray(o)) stack.push(...o);
      else if (o && typeof o === "object") {
        const w = handles.get((o as Json).rootWidget);
        if (w) return { root: w, handles };
        stack.push(...Object.values(o));
      }
    }
    throw new Error(`${name} in the game's perk screen file has no widgets.`);
  };
  const attribute = item("PerksScreen");
  const relic = item("Spy_PerksScreen");
  progress?.("the pictures");
  for (const a of new Set([...atlasesOf(attribute.root, attribute.handles), ...atlasesOf(relic.root, relic.handles)])) await atlases.add(a);
  progress?.("the colours");
  const style = await readStyle(call, StyleFile);
  progress?.("the font");
  const fonts = await readFonts(call, dir);
  const art: PerkArt = { version: ArtVersion, attribute: readScreen(attribute, atlases), relic: readScreen(relic, atlases), style: {}, parts: {}, textures: atlases.textures, fonts };
  // Only what the screens use is kept.
  const use = (d: InkDrawable & { mask?: InkDrawable }) => {
    if (d.atlas && d.part) {
      const key = partKey(d.atlas, d.part);
      if (atlases.parts[key]) art.parts[key] = atlases.parts[key];
    }
    for (const b of Object.values(d.bind ?? {})) if (style[b]) art.style[b] = style[b];
    if (d.mask) use(d.mask);
  };
  for (const s of [art.attribute, art.relic]) {
    for (const p of s.pieces) if ("piece" in p) use(p.piece);
    for (const c of s.cells) c.forEach(use);
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(art));
  return art;
}

const Trees: { id: string; relic?: true; name: string; short?: string }[] = [
  { id: "BodyAttributeData", name: "Body", short: "LocKey#43676" },
  { id: "ReflexesAttributeData", name: "Reflexes", short: "LocKey#43679" },
  { id: "TechnicalAbilityAttributeData", name: "Technical Ability", short: "LocKey#43680" },
  { id: "IntelligenceAttributeData", name: "Intelligence", short: "LocKey#43678" },
  { id: "CoolAttributeData", name: "Cool", short: "LocKey#43677" },
  { id: "EspionageAttributeData", name: "Relic", relic: true },
];

const Tiers: Record<string, string> = { NoviceNewPerkTier: "LocKey#87076", AdeptNewPerkTier: "LocKey#87077", ExpertNewPerkTier: "LocKey#87078", MasterNewPerkTier: "LocKey#87079" };

type Rec = { path: string; flats: Record<string, unknown> };

/** A game text with its numbers put in and its tags out: `{float_0}`, `{int_0}` and `<Rich ...>`. */
export function perkText(text: string, values: Record<string, unknown> | undefined): string {
  const list = (n: string) => (values?.[`${n}Values`] as unknown[] | undefined) ?? [];
  return text
    .replace(/\{(float|int|name)_(\d+)[^}]*\}/g, (all, kind: string, i: string) => {
      const v = list(kind)[Number(i)];
      return v === undefined || v === null ? all : typeof v === "number" ? String(Math.round(v * 100) / 100) : String(plain(v));
    })
    // A key's picture, by its action's name: `<Input actionName="QuickMelee">`.
    .replace(/<Input\b[^>]*?actionName="([^"]+)"[^>]*>/gi, (_, action: string) => `[${action.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2")}]`)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?[A-Za-z][^>]*>|<\/>/g, "")
    .replace(/\\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

/** The six trees' perks from TweakDB, their texts in `language`, and their icons' parts added to `art`. */
export async function perkTrees(call: PerkCall, art: PerkArt, dir: string, language = "en-us"): Promise<PerkTrees> {
  const all = async (type: string, flats: string[]): Promise<Map<string, Rec>> => {
    const out = new Map<string, Rec>();
    for (let offset = 0; ; ) {
      const r = await call<{ items: Rec[]; total: number }>("tweakdb.records", { type, flats, offset, limit: 1000 });
      for (const i of r.items) out.set(i.path, i);
      offset += r.items.length;
      if (!r.items.length || offset >= r.total) return out;
    }
  };
  // REDbridge answers one call at a time.
  const perks = await all("NewPerk", ["slot", "requiresPerks", "enumName", "levels", "tier", "category", "perkIcon", "loc_name_key", "loc_desc_key", "uiData"]);
  const slots = await all("NewPerkSlot", ["enumName"]);
  const tiers = await all("NewPerkTier", ["enumName", "requiredAttributePoints"]);
  const levels = await all("NewPerkLevelData", ["loc_desc_key", "uiData"]);
  const values = await all("NewPerkLevelUIData", ["floatValues", "intValues", "nameValues"]);
  const attributes = await all("AttributeData", ["perks"]);

  const keys = new Set<string>([...Object.values(Tiers), ...Trees.flatMap((t) => t.short ?? [])]);
  // The game's records write it both ways, "Lockey#88053" too.
  const isKey = (k: unknown): k is string => typeof k === "string" && /^LocKey#\d+$/i.test(k);
  const keyOf = (k: string) => `LocKey#${k.slice(7)}`;
  for (const s of [art.attribute, art.relic]) for (const p of s.pieces) if ("piece" in p && p.piece.text?.key) keys.add(p.piece.text.key);
  for (const r of [...perks.values(), ...levels.values()]) for (const k of [r.flats.loc_name_key, r.flats.loc_desc_key]) if (isKey(k)) keys.add(keyOf(k));
  const found = await call<Record<string, { female?: string; male?: string } | null>>("loc.get", { keys: [...keys], language, projectDir: null });
  const texts: Record<string, string> = {};
  for (const [k, v] of Object.entries(found)) if (v) texts[k] = v.female || v.male || "";
  // A perk without numbers of its own takes its level's: the one that says the same, or else the first.
  const textOf = (r: Rec | undefined, of: (Rec | undefined)[] = []) => {
    const k = r?.flats.loc_desc_key;
    if (!isKey(k)) return "";
    const own = [r, of.find((l) => l?.flats.loc_desc_key === k), of[0]].map((l) => values.get(String(l?.flats.uiData))?.flats).find((v) => v);
    return perkText(texts[keyOf(k)] ?? "", own);
  };

  const icons: Record<string, string> = {};
  const pictures = new PerkPictures(call, dir);
  const read: Record<string, PerkPart> = {};
  const atlases = new Atlases(call, pictures, read, art.textures);
  const wanted = new Set([...perks.values()].map((p) => p.flats.perkIcon).filter((i): i is string => typeof i === "string"));
  const records = wanted.size ? await all("UIIcon", ["atlasResourcePath", "atlasPartName"]) : new Map<string, Rec>();
  for (const id of wanted) {
    const r = records.get(id);
    const atlas = String(r?.flats.atlasResourcePath ?? "");
    if (!r || !atlas) continue;
    icons[id] = partKey(atlas, String(r.flats.atlasPartName));
    await atlases.add(atlas);
    if (read[icons[id]]) art.parts[icons[id]] = read[icons[id]];
  }

  // The screen's lines stand for the tiers' own levels, whatever its file says: the file still has 16 where TweakDB asks 15.
  const asked = Object.keys(Tiers).map((name) => [...tiers.values()].find((t) => String(t.flats.enumName) === name)?.flats.requiredAttributePoints);
  asked.forEach((level, i) => {
    const mark = art.attribute.marks[i + 1];
    if (mark && typeof level === "number") mark.level = level;
  });

  const trees = Trees.map((t): PerkTree => {
    const list = (attributes.get(`NewPerks.${t.id}`)?.flats.perks as string[] | undefined) ?? [];
    return {
      id: t.id,
      name: t.name,
      short: (t.short && texts[t.short]) || t.name,
      relic: !!t.relic,
      perks: list.flatMap((id): PerkTreePerk[] => {
        const f = perks.get(id)?.flats;
        const slot = f && (slots.get(String(f.slot))?.flats.enumName as string | undefined);
        if (!f || !slot) return [];
        const tier = tiers.get(String(f.tier));
        const levelIds = (f.levels as string[] | undefined) ?? [];
        const tierName = String(tier?.flats.enumName ?? "");
        return [
          {
            id,
            slot,
            requires: (f.requiresPerks as string[] | undefined) ?? [],
            levels: levelIds.length,
            points: Number(tier?.flats.requiredAttributePoints ?? 0),
            category: String(f.category).includes("Master") ? "Master" : String(f.category).includes("Milestone") ? "Milestone" : "Simple",
            name: isKey(f.loc_name_key) ? (texts[keyOf(f.loc_name_key)] ?? id) : id,
            text: textOf(
              perks.get(id),
              levelIds.map((l) => levels.get(l)),
            ),
            levelTexts: levelIds.map((l) => textOf(levels.get(l))),
            tier: texts[Tiers[tierName]] ?? "",
            icon: typeof f.perkIcon === "string" ? f.perkIcon : undefined,
          },
        ];
      }),
    };
  });
  return { trees, icons, texts };
}

/**
 * Everything the editor shows, from the cache when this game build was read before in this language. Reading it takes
 * about half a minute: REDbridge opens TweakDB, and the screen file is large.
 */
export async function perkData(call: PerkCall, dir: string, language: string, progress?: (text: string) => void): Promise<PerkData> {
  const file = path.join(dir, `trees-${language.replace(/[^\w-]/g, "_")}.json`);
  try {
    const kept = JSON.parse(fs.readFileSync(file, "utf8")) as PerkData;
    if (kept.art.version === ArtVersion && kept.art.textures.every((t) => fs.existsSync(pictureFile(dir, t)))) return kept;
  } catch {
    // none yet
  }
  const art = await perkArt(call, dir, progress);
  progress?.("the perks");
  const data: PerkData = { art, ...(await perkTrees(call, art, dir, language)) };
  fs.writeFileSync(file, JSON.stringify(data));
  return data;
}
