// The Ad Editor's part in a project (docs/design/ad-editor.md, AD2): each ad in source/ads/<id>.redcode-ad.json, its pictures
// in source/raw/ads, and Apply, which writes the ad's files for the game under source/archive and its TweakXL file under
// source/resources. No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import { cleanAd, cleanWhere, everywhere, isAdId, newAd, showsNowhere, type AdWhere } from "./adClean";
import { picturesOf, seenIn, sheetFiles, writeSheet, type AdTools } from "./adPictures";
import { makeScreens } from "./adScreens";
import { AdShapes, adShape, adTweak, type Ad, type AdShapeId } from "./ads";
import { animLibrary, widgetLibrary } from "./inkWrite";
import { archiveFile, cleanMade, foreignFiles, hashOf, leftOver, makeFile, removeMade, writeJson, type MadeFile, type MadePlace } from "./madeFiles";
import { ownFolder } from "./startupProject";
import { copyBink, planVideos, videosOf, type VideoPlan } from "./videos";

export interface AdSetup {
  version: 1;
  ad: Ad;
  where: AdWhere;
  /** What Apply wrote last. */
  made: MadeFile[];
  /** The ad Apply wrote last, as `adKey` has it. */
  applied?: string;
  /** The game's build it was written for. */
  game?: string;
  /** What the game's copy of each video was made from, by its game path: one that is still right is not made again. */
  videos?: Record<string, string>;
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
  return { version: 1, ad: cleanAd(j.ad), where: cleanWhere(j.where), made: cleanMade(j.made), ...(typeof j.applied === "string" ? { applied: j.applied } : {}), ...(typeof j.game === "string" ? { game: j.game } : {}), ...videosMade(j.videos) };
}
function videosMade(v: unknown): Pick<AdSetup, "videos"> {
  const of = Object.entries(v && typeof v === "object" ? v : {}).filter((e): e is [string, string] => typeof e[1] === "string");
  return of.length ? { videos: Object.fromEntries(of) } : {};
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
    video: (file: string) => `${at}\\${file.replace(/\.\w+$/, "")}.bk2`,
    tweak: { path: `r6\\tweaks\\${mod}\\ad_${id}.yaml`, in: "resources" } satisfies MadePlace,
    screens: {
      sector: `${at}.streamingsector`,
      block: `${at}.streamingblock`,
      xl: { path: `archive\\pc\\mod\\${mod}_ad_${id}.archive.xl`, in: "resources" } as const,
      template: (n: number) => `${at}\\screen_${n}.ent`,
    },
  };
}

/** The shapes to write: the ad's own, and those of the ads it takes the place of and of the screens it has. */
export const shapesToWrite = (s: Pick<AdSetup, "ad" | "where">): AdShapeId[] => AdShapes.map((x) => x.id).filter((x) => s.ad.shapes.includes(x) || s.where.instead.some((r) => r.shapes.includes(x)) || s.where.screens?.some((o) => o.shape === x));

export function foreignAd(projectDir: string, modName: string, id: string, setup: AdSetup): string[] {
  const f = adFiles(modName, id), shapes = shapesToWrite(setup), pictures = picturesOf(setup.ad, shapes).length > 0;
  return foreignFiles(projectDir, [f.library, f.animations, f.tweak, ...videosOf(setup.ad, shapes).map((v) => f.video(v.file)), ...(pictures ? [f.atlas, ...f.sheets] : []), ...(setup.where.screens?.length ? [f.screens.sector, f.screens.block, f.screens.xl] : [])], setup.made);
}

/** The ad's videos, and for each whether the project has the game's copy as it has to be. */
export async function adVideos(projectDir: string, modName: string, id: string, setup: AdSetup): Promise<(VideoPlan & { path: string; made?: MadeFile })[]> {
  const f = adFiles(modName, id);
  return (await planVideos(projectDir, videosOf(setup.ad, shapesToWrite(setup)))).map((v) => {
    const at = f.video(v.file), made = setup.made.find((m) => m.path === at);
    const same = made && setup.videos?.[at] === v.key && fs.existsSync(archiveFile(projectDir, at)) && !foreignFiles(projectDir, [], [made]).length;
    return { ...v, path: at, ...(same ? { made } : {}) };
  });
}

/** Writes the ad's files for the game. The caller has asked about `foreignAd` first; `bink`: the Bink videos made from its MP4s, by the MP4's name. */
export async function applyAd(t: AdTools, projectDir: string, modName: string, id: string, setup: AdSetup, bink: ReadonlyMap<string, string> = new Map()): Promise<AdSetup> {
  const { ad, where } = setup, shapes = shapesToWrite(setup), f = adFiles(modName, id), layers = seenIn(ad, shapes);
  if (showsNowhere(where)) throw new Error(`"${ad.name}" shows nowhere. Pick a district under In the City, one of the game's ads under Instead of, or a screen under On This Screen.`);
  if (!layers.length) throw new Error(`"${ad.name}" has nothing in it. Add a picture, a video, a text or a box.`);
  const pictures = picturesOf(ad, shapes), made: MadeFile[] = [];
  let part = (_file: string) => "";
  if (pictures.length) {
    const sheet = await writeSheet(t, projectDir, "ads", f, pictures, 2);
    made.push(...sheet.made);
    part = sheet.part;
  }
  const videos = await adVideos(projectDir, modName, id, setup);
  for (const v of videos) {
    const from = v.bink ? v.from : bink.get(v.file);
    if (!v.made && !from) throw new Error(`There is no Bink video of ${v.file} yet.`);
    made.push(v.made ?? (await makeFile(projectDir, v.path, (file) => copyBink(from!, file))));
  }
  const drawn = shapes.map((s) => adShape(ad, f.name, s, { atlas: f.atlas, part, video: (l) => (l.kind === "video" ? f.video(l.file) : "") }));
  made.push(await makeFile(projectDir, f.animations, (file) => t.bridge.fromJson(file, { json: animLibrary(drawn.map((d) => d.sequence)) })));
  made.push(await makeFile(projectDir, f.library, (file) => t.bridge.fromJson(file, { json: widgetLibrary({ items: drawn.map((d) => d.item), animations: f.animations, atlases: [...(pictures.length ? [f.atlas] : []), ...videos.map((v) => v.path)] }) })));
  const tweak = adTweak({ id: f.name, library: f.library, shapes, groups: where.groups, instead: where.instead });
  made.push(await makeFile(projectDir, f.tweak, (file) => fs.promises.writeFile(file, `# Made by REDcode's Ad Editor. Apply writes it again.\n${tweak}`)));
  if (where.screens?.length) {
    await fs.promises.mkdir(t.cache, { recursive: true });
    const work = await fs.promises.mkdtemp(path.join(t.cache, "screens-"));
    try {
      await makeScreens((method, params) => t.bridge.request(method, params), work, where.screens, `Adverts.${f.name}`, f.screens, async (place, write) => void made.push(await makeFile(projectDir, place, write)));
    } finally {
      // Our own folder, made above.
      await fs.promises.rm(work, { recursive: true, force: true });
    }
  }
  removeMade(projectDir, leftOver(setup.made, made));
  return { version: 1, ad, where, made, applied: adKey(setup), ...(videos.length ? { videos: Object.fromEntries(videos.map((v) => [v.path, v.key])) } : {}) };
}

/** Takes Apply's files out again. The ad and its pictures stay. */
export function takeOutAd(projectDir: string, setup: AdSetup): AdSetup {
  removeMade(projectDir, setup.made);
  return { version: 1, ad: setup.ad, where: setup.where, made: [] };
}
