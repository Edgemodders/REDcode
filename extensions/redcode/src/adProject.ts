// The Ad Editor's part in a project (docs/design/ad-editor.md, AD2): each ad in source/ads/<id>.redcode-ad.json, its pictures
// in source/raw/ads, and Apply, which writes the ad's files for the game under source/archive and its TweakXL file under
// source/resources. No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import { cleanAd, cleanWhere, everywhere, isAdId, newAd, showsNowhere, type AdWhere } from "./adClean";
import { AdShapes, adShape, adTweak, placeIn, type Ad, type AdLayer, type AdShapeId } from "./ads";
import { packSheet, SheetEdge, sheetSize } from "./adSheet";
import { animLibrary, atlasFile, widgetLibrary, type Vec2 } from "./inkWrite";
import { cleanMade, foreignFiles, hashOf, leftOver, makeFile, removeMade, writeJson, type MadeFile, type MadePlace } from "./madeFiles";
import { ownFolder } from "./startupProject";
import { picturePng, pngSize, type ThemeTools } from "./themeProject";
import type { TextureSetup } from "./types";

export interface AdSetup {
  version: 1;
  ad: Ad;
  where: AdWhere;
  /** What Apply wrote last. */
  made: MadeFile[];
  /** The ad Apply wrote last, as `adKey` has it. */
  applied?: string;
}

const Ending = ".redcode-ad.json";
const adsFolder = (projectDir: string): string => path.join(projectDir, "source", "ads");
export function adFile(projectDir: string, id: string): string {
  if (!isAdId(id)) throw new Error(`"${id}" is not the name of an ad.`);
  return path.join(adsFolder(projectDir), `${id}${Ending}`);
}
export const adKey = (s: Pick<AdSetup, "ad" | "where">): string => hashOf(Buffer.from(JSON.stringify([s.ad, s.where])));

export function readAd(projectDir: string, id: string): AdSetup {
  const file = adFile(projectDir, id);
  let j: Partial<AdSetup>;
  try {
    j = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<AdSetup>;
  } catch (e) {
    throw new Error(e instanceof SyntaxError ? `source/ads/${id}${Ending} cannot be read: ${e.message}` : `source/ads/${id}${Ending} is not there any more.`);
  }
  if (j?.version !== 1) throw new Error(`source/ads/${id}${Ending} is from another version of REDcode. Update REDcode to open it.`);
  return { version: 1, ad: cleanAd(j.ad), where: cleanWhere(j.where), made: cleanMade(j.made), ...(typeof j.applied === "string" ? { applied: j.applied } : {}) };
}
export const writeAd = (projectDir: string, id: string, setup: AdSetup): void => writeJson(adFile(projectDir, id), setup);

/** The project's ads, by name. One that cannot be read says why. */
export function listAds(projectDir: string): { id: string; setup?: AdSetup; error?: string }[] {
  let names: string[];
  try {
    names = fs.readdirSync(adsFolder(projectDir));
  } catch {
    return [];
  }
  return names
    .filter((n) => n.endsWith(Ending) && isAdId(n.slice(0, -Ending.length)))
    .map((n) => {
      const id = n.slice(0, -Ending.length);
      try {
        return { id, setup: readAd(projectDir, id) };
      } catch (e) {
        return { id, error: e instanceof Error ? e.message : String(e) };
      }
    })
    .sort((a, b) => (a.setup?.ad.name ?? a.id).localeCompare(b.setup?.ad.name ?? b.id, "en"));
}

/** Makes an ad, with nothing in it and for every district. Its id comes from the name and stays when the name changes. */
export function addAd(projectDir: string, name: string, ad = newAd(name), where = everywhere()): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || "ad";
  for (let i = 1; ; i++) {
    const id = i === 1 ? base : `${base}_${i}`;
    if (fs.existsSync(adFile(projectDir, id))) continue;
    writeAd(projectDir, id, { version: 1, ad, where, made: [] });
    return id;
  }
}

export interface AdBridge {
  fromJson(outFile: string, source: { json: string }): Promise<unknown>;
}
export type AdTools = ThemeTools & { bridge: AdBridge };

/** As the game's own ads have theirs (read from seven of them, game 2.5). */
const SheetSetup: TextureSetup = { group: "TEXG_Generic_UI", compression: "TCM_DXTAlpha", rawFormat: "TRF_TrueColor", isGamma: true, hasMipchain: false, isStreamable: false };

/** An ad's files in the game. */
export function adFiles(modName: string, id: string) {
  const mod = ownFolder(modName), at = `${mod}\\ads\\${id}`;
  return {
    /** The name of its records and drawings: one of its own among all mods' ads. */
    name: `${mod}_${id}`,
    library: `${at}.inkwidget`,
    animations: `${at}.inkanim`,
    atlas: `${at}.inkatlas`,
    sheets: [`${at}.xbm`, `${at}_1080p.xbm`, `${at}_720p.xbm`] as const,
    tweak: { path: `r6\\tweaks\\${mod}\\ad_${id}.yaml`, in: "resources" } satisfies MadePlace,
  };
}

/** The shapes to write: the ad's own, and those of the ads it takes the place of. */
export const shapesToWrite = (s: Pick<AdSetup, "ad" | "where">): AdShapeId[] => AdShapes.map((x) => x.id).filter((x) => s.ad.shapes.includes(x) || s.where.instead.some((r) => r.shapes.includes(x)));
const seen = (ad: Ad, shapes: readonly AdShapeId[]) => ad.layers.filter((l) => !l.hidden && shapes.some((s) => !l.not?.includes(s)));

/** How much larger a layer grows than its place, across and down. */
const largest = (l: AdLayer): [number, number] => {
  const all = [l, ...Object.values(l.own ?? {})].flatMap((t) => t.clips).flatMap((c) => (c.kind === "grow" ? [c.to, ...(c.from ? [c.from as Vec2] : [])] : []));
  return [Math.max(1, ...all.map((v) => Math.abs(v[0]))), Math.max(1, ...all.map((v) => Math.abs(v[1])))];
};

export function foreignAd(projectDir: string, modName: string, id: string, setup: AdSetup): string[] {
  const f = adFiles(modName, id), pictures = seen(setup.ad, shapesToWrite(setup)).some((l) => l.kind === "picture");
  return foreignFiles(projectDir, [f.library, f.animations, f.tweak, ...(pictures ? [f.atlas, ...f.sheets] : [])], setup.made);
}

/** Writes the ad's files for the game. The caller has asked about `foreignAd` first. */
export async function applyAd(t: AdTools, projectDir: string, modName: string, id: string, setup: AdSetup): Promise<AdSetup> {
  const { ad, where } = setup, shapes = shapesToWrite(setup), f = adFiles(modName, id), layers = seen(ad, shapes);
  if (showsNowhere(where)) throw new Error(`"${ad.name}" shows nowhere. Pick a district under In the City, or one of the game's ads under Instead of.`);
  if (!layers.length) throw new Error(`"${ad.name}" has nothing in it. Add a picture, a text or a box.`);
  const made: MadeFile[] = [];
  const parts = new Map<string, string>();
  await fs.promises.mkdir(t.cache, { recursive: true });
  const raw = await fs.promises.mkdtemp(path.join(t.cache, "making-"));
  try {
    const files = [...new Set(layers.flatMap((l) => (l.kind === "picture" ? [l.file] : [])))];
    if (files.length) {
      const pngs = new Map<string, string>();
      for (const file of files) pngs.set(file, await picturePng(t, projectDir, file, "ads"));
      const sheet = packSheet(
        files.map((file) => {
          const drawn = layers
            .filter((l) => l.kind === "picture" && l.file === file)
            .flatMap((l) => {
              const [kx, ky] = largest(l);
              return shapes.filter((s) => !l.not?.includes(s)).map((s) => placeIn(ad, l, s)).map((p) => ({ w: p.w * kx, h: p.h * ky }));
            });
          return { file, ...sheetSize(pngSize(pngs.get(file)!), { w: Math.max(...drawn.map((p) => p.w)), h: Math.max(...drawn.map((p) => p.h)) }) };
        }),
      );
      const rawOf = (gamePath: string) => path.join(raw, ...gamePath.replace(/\.xbm$/, ".png").split("\\"));
      await t.paint({ do: "sheet", width: sheet.width, height: sheet.height, edge: SheetEdge, pictures: sheet.pictures.map((p) => ({ ...p, from: pngs.get(p.file)! })), files: [rawOf(f.sheets[0]), rawOf(f.sheets[1]), rawOf(f.sheets[2])] });
      sheet.pictures.forEach((p, i) => parts.set(p.file, `picture_${i + 1}`));
      const archive = path.join(projectDir, "source", "archive");
      for (const s of f.sheets)
        made.push(
          await makeFile(projectDir, s, async (file) => {
            await t.bridge.importFile(rawOf(s), raw, archive, false, undefined, SheetSetup);
            if (!fs.existsSync(file)) throw new Error(`WolvenKit's import wrote no texture at ${s}. Its reason is in the REDcode log.`);
          }),
        );
      const json = atlasFile(f.sheets, sheet.pictures.map((p) => ({ name: parts.get(p.file)!, left: p.left / sheet.width, top: p.top / sheet.height, right: (p.left + p.width) / sheet.width, bottom: (p.top + p.height) / sheet.height })));
      made.push(await makeFile(projectDir, f.atlas, (file) => t.bridge.fromJson(file, { json })));
    }
    const drawn = shapes.map((s) => adShape(ad, f.name, s, { atlas: f.atlas, part: (file) => parts.get(file) ?? "" }));
    made.push(await makeFile(projectDir, f.animations, (file) => t.bridge.fromJson(file, { json: animLibrary(drawn.map((d) => d.sequence)) })));
    made.push(await makeFile(projectDir, f.library, (file) => t.bridge.fromJson(file, { json: widgetLibrary({ items: drawn.map((d) => d.item), animations: f.animations, atlases: files.length ? [f.atlas] : [] }) })));
    const tweak = adTweak({ id: f.name, library: f.library, shapes, groups: where.groups, instead: where.instead });
    made.push(await makeFile(projectDir, f.tweak, (file) => fs.promises.writeFile(file, `# Made by REDcode's Ad Editor. Apply writes it again.\n${tweak}`)));
    removeMade(projectDir, leftOver(setup.made, made));
    return { version: 1, ad, where, made, applied: adKey(setup) };
  } finally {
    // Our own folder, made above.
    await fs.promises.rm(raw, { recursive: true, force: true });
  }
}

/** Takes Apply's files out again. The ad and its pictures stay. */
export function takeOutAd(projectDir: string, setup: AdSetup): AdSetup {
  removeMade(projectDir, setup.made);
  return { version: 1, ad: setup.ad, where: setup.where, made: [] };
}
