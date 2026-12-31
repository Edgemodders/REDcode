// The Ad Editor's part in a project (docs/design/ad-editor.md, AD2): each ad in source/ads/<id>.redcode-ad.json, its pictures
// in source/raw/ads, and Apply, which writes the ad's files for the game under source/archive and its TweakXL file under
// source/resources. No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import { cleanAd, cleanWhere, everywhere, isAdId, newAd, showsNowhere, type AdWhere } from "./adClean";
import { picturesOf, seenIn, sheetFiles, writeSheet, type AdTools } from "./adPictures";
import { AdShapes, adShape, adTweak, type Ad, type AdShapeId } from "./ads";
import { animLibrary, widgetLibrary } from "./inkWrite";
import { cleanMade, foreignFiles, hashOf, leftOver, makeFile, removeMade, writeJson, type MadeFile, type MadePlace } from "./madeFiles";
import { ownFolder } from "./startupProject";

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

/** An ad's files in the game. */
export function adFiles(modName: string, id: string) {
  const mod = ownFolder(modName), at = `${mod}\\ads\\${id}`;
  return {
    /** The name of its records and drawings: one of its own among all mods' ads. */
    name: `${mod}_${id}`,
    library: `${at}.inkwidget`,
    animations: `${at}.inkanim`,
    ...sheetFiles(at),
    tweak: { path: `r6\\tweaks\\${mod}\\ad_${id}.yaml`, in: "resources" } satisfies MadePlace,
  };
}

/** The shapes to write: the ad's own, and those of the ads it takes the place of. */
export const shapesToWrite = (s: Pick<AdSetup, "ad" | "where">): AdShapeId[] => AdShapes.map((x) => x.id).filter((x) => s.ad.shapes.includes(x) || s.where.instead.some((r) => r.shapes.includes(x)));

export function foreignAd(projectDir: string, modName: string, id: string, setup: AdSetup): string[] {
  const f = adFiles(modName, id), pictures = picturesOf(setup.ad, shapesToWrite(setup)).length > 0;
  return foreignFiles(projectDir, [f.library, f.animations, f.tweak, ...(pictures ? [f.atlas, ...f.sheets] : [])], setup.made);
}

/** Writes the ad's files for the game. The caller has asked about `foreignAd` first. */
export async function applyAd(t: AdTools, projectDir: string, modName: string, id: string, setup: AdSetup): Promise<AdSetup> {
  const { ad, where } = setup, shapes = shapesToWrite(setup), f = adFiles(modName, id), layers = seenIn(ad, shapes);
  if (showsNowhere(where)) throw new Error(`"${ad.name}" shows nowhere. Pick a district under In the City, or one of the game's ads under Instead of.`);
  if (!layers.length) throw new Error(`"${ad.name}" has nothing in it. Add a picture, a text or a box.`);
  const pictures = picturesOf(ad, shapes), made: MadeFile[] = [];
  let part = (_file: string) => "";
  if (pictures.length) {
    const sheet = await writeSheet(t, projectDir, "ads", f, pictures, 2);
    made.push(...sheet.made);
    part = sheet.part;
  }
  const drawn = shapes.map((s) => adShape(ad, f.name, s, { atlas: f.atlas, part }));
  made.push(await makeFile(projectDir, f.animations, (file) => t.bridge.fromJson(file, { json: animLibrary(drawn.map((d) => d.sequence)) })));
  made.push(await makeFile(projectDir, f.library, (file) => t.bridge.fromJson(file, { json: widgetLibrary({ items: drawn.map((d) => d.item), animations: f.animations, atlases: pictures.length ? [f.atlas] : [] }) })));
  const tweak = adTweak({ id: f.name, library: f.library, shapes, groups: where.groups, instead: where.instead });
  made.push(await makeFile(projectDir, f.tweak, (file) => fs.promises.writeFile(file, `# Made by REDcode's Ad Editor. Apply writes it again.\n${tweak}`)));
  removeMade(projectDir, leftOver(setup.made, made));
  return { version: 1, ad, where, made, applied: adKey(setup) };
}

/** Takes Apply's files out again. The ad and its pictures stay. */
export function takeOutAd(projectDir: string, setup: AdSetup): AdSetup {
  removeMade(projectDir, setup.made);
  return { version: 1, ad: setup.ad, where: setup.where, made: [] };
}
