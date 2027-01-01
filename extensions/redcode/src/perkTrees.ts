// The game's six perk trees, read from the modder's own copy of the game through REDbridge (docs/design/perk-trees.md,
// PT1): the perk screens and their pictures, the styles that colour them, and the perks from TweakDB. No VS Code
// imports: scripts and the unit checks use it.
//
// The perk screen file is large (about 94 MB as JSON), so what the editor needs of it is worked out once for a game
// build and kept in the cache folder given.

import * as fs from "node:fs";
import * as path from "node:path";
import { readCircuit, type Circuit } from "./circuitRead";
import { Atlases, chunk, GameFont, gameJson, pictureFile, Pictures, readFonts, str, type InkCall } from "./inkArt";
import { InkHandles, inkDrawables, plain, type InkDrawable } from "./inkLayout";
import { readRawStyle, styleValue } from "./inkStyle";
import { partKey, type CellPiece, type PerkArt, type PerkData, type PerkLevel, type PerkPart, type PerkPlaceRule, type PerkScreen, type PerkStyle, type PerkTree, type PerkTreePerk, type PerkTrees, type Rgba } from "./perkTypes";

export { pictureFile };
export type PerkCall = InkCall;

type Json = Record<string, unknown>;
const ScreenFile = "base\\gameplay\\gui\\fullscreen\\perks\\new_perks.inkwidget";
const StyleFile = "base\\gameplay\\gui\\fullscreen\\perks\\new_perks_style.inkstyle";
/** Raise it when the art worked out from the files changes shape. */
const ArtVersion = 6;

/** The atlases with the game's circuits: today's screens', and the older one's. */
const CircuitAtlases = ["perks_new", "atlas_perks_connections"].map((a) => `base\\gameplay\\gui\\fullscreen\\perks\\${a}.inkatlas`);

// pngjs has no types of its own; this is the part used here.
type Pixels = { width: number; height: number; data: Uint8Array };
const readPng = (file: string): Pixels => (require("pngjs") as { PNG: { sync: { read(bytes: Buffer): Pixels } } }).PNG.sync.read(fs.readFileSync(file));

/** The circuits among the pictures read, with where each begins and ends. */
async function readCircuits(atlases: Atlases, pictures: Pictures): Promise<Circuit[]> {
  const out: Circuit[] = [], open = new Map<number, Pixels>();
  for (const a of CircuitAtlases) await atlases.add(a);
  for (const [key, p] of Object.entries(atlases.parts)) {
    const [atlas, part] = key.split("|");
    if (!CircuitAtlases.includes(atlas) || !/^(wire_|connect\d)/.test(part)) continue;
    if (!open.has(p.texture)) open.set(p.texture, readPng(await pictures.file(atlases.textures[p.texture])));
    const { data, width } = open.get(p.texture)!, alpha = new Uint8Array(p.w * p.h);
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) alpha[y * p.w + x] = data[((p.y + y) * width + p.x + x) * 4 + 3];
    const c = readCircuit(key, alpha, p.w, p.h);
    if (c) out.push(c);
  }
  return out;
}

/** The styles of a file and of the ones it imports, the values looked up. */
async function readStyle(call: PerkCall, file: string): Promise<PerkStyle> {
  const raw = await readRawStyle(call, file), out: PerkStyle = {};
  for (const [name, states] of Object.entries(raw)) {
    for (const [state, v] of Object.entries(states)) {
      const got = styleValue(raw, v);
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
  const pictures = new Pictures(call, dir);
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
  const circuits = await readCircuits(atlases, pictures);
  progress?.("the colours");
  const style = await readStyle(call, StyleFile);
  progress?.("the font");
  const fonts = await readFonts(call, GameFont, dir);
  const art: PerkArt = { version: ArtVersion, attribute: readScreen(attribute, atlases), relic: readScreen(relic, atlases), style: {}, circuits, parts: {}, textures: atlases.textures, fonts };
  // Only what the screens use is kept.
  const use = (d: InkDrawable & { mask?: InkDrawable }) => {
    if (d.atlas && d.part) {
      const key = partKey(d.atlas, d.part);
      if (atlases.parts[key]) art.parts[key] = atlases.parts[key];
    }
    for (const b of Object.values(d.bind ?? {})) if (style[b]) art.style[b] = style[b];
    if (d.mask) use(d.mask);
  };
  for (const c of circuits) art.parts[c.part] = atlases.parts[c.part];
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
  const levels = await all("NewPerkLevelData", ["loc_desc_key", "uiData", "dataPackage"]);
  const values = await all("NewPerkLevelUIData", ["floatValues", "intValues", "nameValues"]);
  const attributes = await all("AttributeData", ["perks"]);
  const packages = await all("GameplayLogicPackage", ["stats", "effectors", "items", "statPools"]);
  const changes = await all("ConstantStatModifier", ["statType", "modifierType", "value"]);
  const stats = await all("Stat", ["enumName", "localizedName"]);

  const keys = new Set<string>([...Object.values(Tiers), ...Trees.flatMap((t) => t.short ?? [])]);
  // The game's records write it both ways, "Lockey#88053" too.
  const isKey = (k: unknown): k is string => typeof k === "string" && /^LocKey#\d+$/i.test(k);
  const keyOf = (k: string) => `LocKey#${k.slice(7)}`;
  for (const s of [art.attribute, art.relic]) for (const p of s.pieces) if ("piece" in p && p.piece.text?.key) keys.add(p.piece.text.key);
  for (const r of [...perks.values(), ...levels.values()]) for (const k of [r.flats.loc_name_key, r.flats.loc_desc_key]) if (isKey(k)) keys.add(keyOf(k));
  for (const s of stats.values()) if (isKey(s.flats.localizedName)) keys.add(keyOf(s.flats.localizedName));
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
  const pictures = new Pictures(call, dir);
  const read: Record<string, PerkPart> = {};
  const atlases = new Atlases(call, pictures, read, art.textures);
  const wanted = new Set([...perks.values()].map((p) => p.flats.perkIcon).filter((i): i is string => typeof i === "string"));
  const records = wanted.size ? await all("UIIcon", ["atlasResourcePath", "atlasPartName"]) : new Map<string, Rec>();
  const known = new Set<string>();
  const addIcon = async (id: string, again: boolean) => {
    const r = records.get(id);
    const atlas = String(r?.flats.atlasResourcePath ?? "");
    if (!r || !atlas) return;
    const key = partKey(atlas, String(r.flats.atlasPartName));
    if (!again && (known.has(key) || !read[key])) return;
    known.add(key);
    if (again) await atlases.add(atlas);
    // One of the game's perks names a picture its atlas does not have.
    if (!read[key]) return;
    icons[id] = key;
    art.parts[key] = read[key];
  };
  for (const id of wanted) await addIcon(id, true);
  // The same pictures hold icons no perk uses today, and those are to be had too, each once.
  const pages = new Set(Object.values(icons).map((k) => k.slice(0, k.lastIndexOf("|"))));
  for (const [id, r] of records) if (!icons[id] && pages.has(partKey(String(r.flats.atlasResourcePath ?? ""), "").slice(0, -1))) await addIcon(id, false);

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
        const own = textOf(
          perks.get(id),
          levelIds.map((l) => levels.get(l)),
        );
        return [
          {
            id,
            slot,
            requires: (f.requiresPerks as string[] | undefined) ?? [],
            levels: levelIds.length,
            points: Number(tier?.flats.requiredAttributePoints ?? 0),
            category: String(f.category).includes("Master") ? "Master" : String(f.category).includes("Milestone") ? "Milestone" : "Simple",
            name: isKey(f.loc_name_key) ? (texts[keyOf(f.loc_name_key)] ?? id) : id,
            type: String(f.enumName ?? ""),
            // A level that says nothing of its own says what its perk says.
            levelTexts: levelIds.map((l) => textOf(levels.get(l), [perks.get(id)]) || own),
            levelIds,
            tier: texts[Tiers[tierName]] ?? "",
            tierId: String(f.tier ?? ""),
            icon: typeof f.perkIcon === "string" ? f.perkIcon : undefined,
          },
        ];
      }),
    };
  });

  const places: Record<string, PerkPlaceRule> = {};
  const slotId = new Map([...slots].map(([id, r]) => [String(r.flats.enumName), id]));
  for (const t of trees) {
    const screen = t.relic ? art.relic : art.attribute;
    // A cell's look goes with one kind of perk, and a row with one tier, in all of the game's trees.
    const kinds = new Map(t.perks.map((p) => [screen.places.find((x) => x.slot === p.slot)?.cell, p.category]));
    for (const { slot, cell } of screen.places) {
      const id = slotId.get(slot), category = kinds.get(cell), there = t.perks.find((p) => p.slot === slot);
      if (!id || !category) continue;
      const rule = (places[slot] ??= { id, category, relic: t.relic });
      if (there?.tierId && !t.relic) rule.tier ??= there.tierId;
    }
  }

  const perkLevels: Record<string, PerkLevel> = {};
  const uses = new Map<string, string[]>();
  for (const t of trees) {
    for (const p of t.perks) {
      const f = perks.get(p.id)!.flats;
      p.levelIds.forEach((id, i) => {
        const l = levels.get(id)?.flats ?? {}, effect = typeof l.dataPackage === "string" ? l.dataPackage : undefined, q = effect ? packages.get(effect)?.flats : undefined;
        const key = [l.loc_desc_key, f.loc_desc_key].find(isKey), ui = [l.uiData, f.uiData].find((u): u is string => typeof u === "string");
        const many = (k: string) => (q?.[k] as unknown[] | undefined) ?? [];
        const lines = many("stats").map((s) => changes.get(String(s))?.flats);
        const plainly = lines.flatMap((s) => (s && typeof s.value === "number" ? [{ stat: String(s.statType), kind: String(s.modifierType), value: s.value }] : []));
        for (const s of plainly) uses.set(s.stat, [...(uses.get(s.stat) ?? []), s.kind === "Multiplier" ? `x${round(s.value)}` : `${s.value < 0 ? "" : "+"}${round(s.kind === "AdditiveMultiplier" ? s.value * 100 : s.value)}${s.kind === "AdditiveMultiplier" ? "%" : ""}`]);
        const more = plainly.length !== lines.length || !lines.length || ["effectors", "items", "statPools"].some((k) => many(k).length > 0);
        perkLevels[id] = { text: p.levelTexts[i], ...(key ? { key } : {}), ...(ui ? { ui } : {}), ...(effect ? { effect } : {}), stats: plainly, more };
      });
    }
  }
  const named = (id: string, s: Rec) => {
    const k = s.flats.localizedName, said = isKey(k) ? (texts[keyOf(k)] ?? "").trim() : "";
    return said && !/obsolete/i.test(said) ? said : uses.has(id) ? String(s.flats.enumName).replace(/([a-z])([A-Z])/g, "$1 $2") : "";
  };
  const list = [...stats]
    .map(([id, s]) => ({ id, name: /ModifierHelper$/.test(id) ? "" : named(id, s), uses: [...new Set(uses.get(id) ?? [])].slice(0, 4) }))
    .filter((s) => s.name)
    .sort((a, b) => Number(!a.uses.length) - Number(!b.uses.length) || a.name.localeCompare(b.name, "en"));
  const tierList = [...tiers]
    .filter(([, t]) => Tiers[String(t.flats.enumName)])
    .map(([id, t]) => ({ id, name: texts[Tiers[String(t.flats.enumName)]] ?? String(t.flats.enumName), points: Number(t.flats.requiredAttributePoints ?? 0) }))
    .sort((a, b) => a.points - b.points);
  return { trees, icons, texts, tiers: tierList, places, levels: perkLevels, stats: list };
}
const round = (v: number): string => String(Math.round(v * 1000) / 1000);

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
