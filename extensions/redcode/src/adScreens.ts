// One screen of the city that shows only this ad (docs/design/ad-editor.md, AD5). A screen is an advertisement node of a
// sector, or a device with an ad on it. ArchiveXL can take either out of its sector but not change which ad it shows, so the
// game's screen goes and an exact copy stands in its place, in a small sector of the mod's own, with this ad named in it.
// REDbridge writes both (sector.build). No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import { adName } from "./adRead";
import { AdShapes, type AdScreen, type AdShapeId } from "./ads";
import type { MadePlace } from "./madeFiles";

/** What a screen shows in the game: the ad it always shows, or the list it takes one from. */
export interface AdOn {
  /** The game's name for its shape, "3_3x1"; none when only its template knows. */
  format?: string;
  always?: string;
  list?: string;
}

/** The first REDbridge that copies a screen with everything it has. */
export const ScreensBridge = "0.25.0";
export const sameScreen = (a: Pick<AdScreen, "sector" | "entry">, b: Pick<AdScreen, "sector" | "entry">): boolean => a.entry === b.entry && a.sector.toLowerCase() === b.sector.toLowerCase();

type Json = any;
const AdNode = "worldAdvertisementNode", AdPart = "AdvertisementWidgetComponent";
const said = (v: Json): string | undefined => (typeof v?.$value === "string" && v.$value !== "0" && v.$value !== "None" ? v.$value : undefined);
const partsOf = (entity: Json): Json[] => (Array.isArray(entity?.Data?.Chunks) ? entity.Data.Chunks.filter((c: Json) => c?.$type === AdPart) : []);
/** The ads named on an entity's own copy in the sector. One that names none shows what its template says. */
const placedParts = (node: Json): Json[] => partsOf(placedData(node));
const placedData = (node: Json): Json => node?.instanceData?.Data?.buffer;
/** Which part of the template each of them stands for. The game goes by these numbers: a part whose number is not the template's
 *  changes nothing, which is so for one of the game's own stands (seen in the game, AD-5). */
const placedIds = (node: Json): string[] => {
  const { Chunks, CruidDict } = placedData(node)?.Data ?? {};
  return (Array.isArray(Chunks) ? Chunks : []).flatMap((c: Json, i: number) => (c?.$type === AdPart && CruidDict?.[i] ? [String(CruidDict[i])] : []));
};
/** An entity template keeps its parts twice; both have to say the same. */
const templateParts = (root: Json): Json[] => [...(Array.isArray(root?.components) ? root.components.map((c: Json) => c?.Data ?? c).filter((c: Json) => c?.$type === AdPart) : []), ...partsOf(root?.compiledData)];

const adOf = (from: Json): AdOn => {
  const format = typeof from?.format === "string" ? from.format.replace(/^Format_/, "") : undefined, always = from?.enableOverride ? said(from.adOverrideTDBID) : undefined, list = said(from?.adGroupTDBID);
  return { ...(format ? { format } : {}), ...(always ? { always } : list ? { list } : {}) };
};

/** What a sector's node shows, when it is a screen. For a device, only what the sector says of it: `readScreens` asks its template too. */
export function adOn(node: Json): AdOn | undefined {
  if (node?.$type === AdNode) return adOf(node);
  const part = placedParts(node)[0];
  if (part) {
    // Here 0_7x1, the first of the game's shapes, stands for "not said".
    const { format, ...rest } = adOf(part);
    return { ...rest, ...(format && format !== "0_7x1" ? { format } : {}) };
  }
  return isScreen(node?.$type, templateOf(node)) ? {} : undefined;
}
/** Whether an entry can be a screen, by its kind and its file: a device's own ads are found only by reading it. */
export const isScreen = (kind: string, file: string | undefined): boolean => kind === AdNode || (kind === "worldEntityNode" && /\\devices\\advertising\\|_advertising_stand_/i.test(file ?? ""));
const templateOf = (node: Json): string | undefined => said(node?.entityTemplate?.DepotPath);

/** What a screen shows, as a sentence. The game's names: "Adverts.LittleChina". */
export function adSays(now: AdOn): string {
  if (now.always) return `In the game it always shows ${adName(now.always)}.`;
  return now.list ? `In the game it takes its ads from the list ${adName(now.list)}.` : "In the game it shows what its template names.";
}
/** That, for a node of a sector's text; none when it is no screen. */
export function adWords(json: unknown, node: number): string | undefined {
  const n = listOf((json as Json)?.Data?.RootChunk?.nodes)[node], now = adOn(n?.Data ?? n);
  return now && adSays(now);
}

export interface ScreensCall {
  <T>(method: string, params?: Record<string, unknown>): Promise<T>;
}
const parsed = (r: { json: string | null }): Json => {
  if (!r.json) throw new Error("REDbridge gave no text for the file.");
  return JSON.parse(r.json).Data.RootChunk;
};
const listOf = (v: Json): Json[] => (Array.isArray(v) ? v : Array.isArray(v?.Data) ? v.Data : []);
const point = (v: Json): [number, number, number] => [v?.X ?? 0, v?.Y ?? 0, v?.Z ?? 0];
const apart = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

/** The screens among a sector's entries, with what each shows now. `unknown`: one in a shape an ad cannot have. */
export async function readScreens(call: ScreensCall, sector: string, entries?: readonly number[]): Promise<{ screen: AdScreen; now: AdOn }[]> {
  const root = parsed(await call("cr2w.toJson", { path: sector })), nodes = listOf(root.nodes), data = listOf(root.nodeData), out: { screen: AdScreen; now: AdOn }[] = [];
  const templates = new Map<string, { shows: AdOn; ids: string[] }>();
  for (const [entry, d] of data.entries()) {
    if (entries && !entries.includes(entry)) continue;
    const n = nodes[Number(d.nodeIdx)], node = n?.Data ?? n;
    let now = adOn(node);
    if (!now) continue;
    const file = node.$type === AdNode ? said(node.mesh?.DepotPath) : templateOf(node);
    if ((!now.format || (!now.always && !now.list)) && file && node.$type !== AdNode) {
      if (!templates.has(file)) {
        const parts = templateParts(parsed(await call("cr2w.toJson", { path: file })));
        templates.set(file, { shows: adOf(parts[0]), ids: parts.map((p) => String(p.id)) });
      }
      const { shows: { format, ...shows }, ids } = templates.get(file)!, placed = placedIds(node);
      // What its place says counts only when it is said of a part that the template has.
      if (placed.length && !placed.some((id) => ids.includes(id))) now = { ...(now.format ? { format: now.format } : {}) };
      now = { ...(format ? { format } : {}), ...(now.always || now.list ? {} : shows), ...now };
    }
    const shape = AdShapes.find((s) => s.id === now.format)?.id;
    if (!shape) continue;
    out.push({ screen: { sector: sector.toLowerCase(), entry, kind: node.$type, shape, name: file?.split("\\").pop()!.replace(/\.\w+$/, "") ?? "screen", at: point(d.transform?.position).map((x) => Math.round(x * 100) / 100) as AdScreen["at"] }, now });
  }
  return out;
}

interface Entry {
  index: number;
  kind: string;
  hash?: string | null;
  transform: { position: number[]; rotation: number[]; scale?: number[] };
}
interface Built {
  sector: string;
  block: string;
  xl: string;
  sectorPath: string;
  blockPath: string;
  refused: { why?: string; reason?: string }[];
}

export interface ScreenFiles {
  sector: string;
  block: string;
  xl: MadePlace & { in: "resources" };
  /** A template of the mod's own, for devices whose ad only the template names. */
  template: (n: number) => string;
}

/** Shows `record` on these screens and on no others. `make` writes one file of the mod. `work`: a folder of the caller's to build in. */
export async function makeScreens(call: ScreensCall, work: string, screens: readonly AdScreen[], record: string, files: ScreenFiles, make: (place: string | MadePlace, write: (file: string) => Promise<unknown>) => Promise<void>): Promise<void> {
  const objects: Json[] = [], removals: Json[] = [], sectors = new Map<string, Entry[]>();
  for (const [i, s] of screens.entries()) {
    const key = s.sector.toLowerCase();
    if (!sectors.has(key)) sectors.set(key, (await call<{ items?: Entry[] }>("sector.nodes", { path: s.sector })).items ?? []);
    const all = sectors.get(key)!, here = (e: Entry | undefined) => !!e && e.kind === s.kind && apart(e.transform.position, s.at) < 0.03;
    const e = here(all.find((x) => x.index === s.entry)) ? all.find((x) => x.index === s.entry)! : all.find(here);
    if (!e) throw new Error(`The screen ${s.name} at ${s.at.map((n) => n.toFixed(0)).join(", ")} is not in the game any more. Take it out of On This Screen, and pick it again.`);
    const from = { sector: s.sector, index: e.index, kind: e.kind, ...(e.hash ? { hash: e.hash } : {}) };
    objects.push({ id: `screen${i + 1}`, kind: "copy", from, transform: { position: e.transform.position, rotation: e.transform.rotation, scale: e.transform.scale ?? [1, 1, 1] } });
    removals.push(from);
  }
  const name = path.win32.basename(files.sector, ".streamingsector");
  const built = await call<Built>("sector.build", { project: work, name, scene: { format: 1, name, objects }, removals });
  if (built.refused.length) throw new Error(`REDbridge does not take the game's screen away: ${built.refused.map((r) => r.why ?? r.reason ?? "it did not say why").join("; ")}`);

  const text = async (file: string) => {
    const { json } = await call<{ json: string | null }>("cr2w.fileToJson", { file });
    if (!json) throw new Error("REDbridge gave no text for the sector it made.");
    return json;
  };
  const whole = JSON.parse(await text(built.sector)), root = whole.Data.RootChunk, nodes = listOf(root.nodes), data = listOf(root.nodeData);
  if (data.length !== screens.length || nodes.length !== screens.length) throw new Error(`REDbridge made ${data.length} screens of ${screens.length}.`);
  const templates = new Map<string, { json: Json; ads: Json[]; own?: string }>(), sources = new Map<string, Json>();
  for (const [i, s] of screens.entries()) {
    const d = data[i], n = nodes[Number(d.nodeIdx)], node = n?.Data ?? n;
    if (node?.$type !== s.kind || apart(point(d.transform?.position), s.at) > 0.03) throw new Error(`REDbridge made something else of ${s.name}.`);
    if (node.$type === AdNode) {
      show(node, record);
      continue;
    }
    // REDbridge gives the parts of a copy new numbers, and with those the game finds none of them in the template.
    const placed = placedData(node)?.Data;
    if (placed?.Chunks?.length) {
      const key = s.sector.toLowerCase();
      if (!sources.has(key)) sources.set(key, parsed(await call("cr2w.toJson", { path: s.sector })));
      const src = sources.get(key)!, n0 = listOf(src.nodes)[Number(listOf(src.nodeData)[objects[i].from.index]?.nodeIdx)], was = placedData(n0?.Data ?? n0)?.Data;
      if (JSON.stringify(was?.Chunks?.map((c: Json) => c.$type)) !== JSON.stringify(placed.Chunks.map((c: Json) => c.$type))) throw new Error(`REDbridge made something else of ${s.name}.`);
      if (was.CruidDict) placed.CruidDict = was.CruidDict;
    }
    for (const p of placedParts(node)) show(p, record);
    const from = templateOf(node);
    if (!from) throw new Error(`${s.name} names no template.`);
    if (!templates.has(from)) {
      const { json } = await call<{ json: string | null }>("cr2w.toJson", { path: from }), t = JSON.parse(json ?? "null");
      templates.set(from, { json: t, ads: templateParts(t?.Data?.RootChunk) });
    }
    const t = templates.get(from)!, ids = placedIds(node);
    if (!t.ads.length) throw new Error(`${s.name} has no ad on it.`);
    // Each of its ads is said at its place: it can keep the game's template.
    if (t.ads.every((p) => ids.includes(String(p.id)))) continue;
    if (!t.own) {
      t.own = files.template([...templates.values()].filter((x) => x.own).length + 1);
      for (const p of t.ads) show(p, record);
      await make(t.own, (file) => call("cr2w.fromJson", { outFile: file, json: JSON.stringify(t.json) }));
    }
    node.entityTemplate.DepotPath = { $type: "ResourcePath", $storage: "string", $value: t.own };
  }
  await make(files.sector, (file) => call("cr2w.fromJson", { outFile: file, json: JSON.stringify(whole) }));
  // The mod's own names, in place of the ones the builder gives.
  const quoted = (p: string) => JSON.stringify(p).slice(1, -1), block = await text(built.block);
  if (!block.includes(quoted(built.sectorPath))) throw new Error("The block REDbridge made does not name its sector.");
  await make(files.block, (file) => call("cr2w.fromJson", { outFile: file, json: block.replaceAll(quoted(built.sectorPath), quoted(files.sector)) }));
  const xl = (await fs.promises.readFile(built.xl, "utf8")).split(/\r?\n/).filter((l) => !l.startsWith("#")).join("\n");
  if (!xl.includes(built.blockPath)) throw new Error("The ArchiveXL file REDbridge made does not name its block.");
  await make(files.xl, (file) => fs.promises.writeFile(file, `# Made by REDcode's Ad Editor. Apply writes it again.\n# The game's screens go, and copies of them that show only this ad stand in their places.\n${xl.replaceAll(built.blockPath, files.block)}`));
}
function show(part: Json, record: string): void {
  part.enableOverride = 1;
  part.adOverrideTDBID = { $type: "TweakDBID", $storage: "string", $value: record };
}
