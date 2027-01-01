// The Theme Editor's part in a project (docs/design/theme-editor.md): the theme in source/theme.json, the modder's own
// picture and fonts in source/raw/theme, and Apply, which writes the game's background, its list of colors and its fonts
// under source/archive.
// No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import { cleanBackdrop, gameBackdrop, type Backdrop, type BackdropPicture } from "./backdrop";
import { readFont, sizedFont, type FontFile } from "./fontFile";
import { fontFile } from "./inkWrite";
import { archiveFile, cleanMade, foreignFiles, hashOf, leftOver, makeFile, removeMade, writeJson, type MadeFile } from "./madeFiles";
import { imageSize } from "./newFile";
import { cleanColors, cleanVersions, follow, GamesOwn, hasColors, noColors, paintList, sameColors, split, tryTheme, type GameColor, type ThemeColors, type ThemeTrying, type ThemeVersion } from "./themeColors";
import { cleanFonts, fontFiles, fontPaths, FontTypes, hasFonts, writesCyrillic, type ThemeFonts } from "./themeFonts";
import type { Rgb } from "./oklab";
import { MapColors, MapFiles, paintedMapFile } from "./themeMap";
import { followed, gameMains, OwnStyles, RedSheets, sheetTextures, type Rect } from "./themeRecolor";
import type { PaintJob, PaintOut } from "./themePaint";
import { gameColors } from "./themeRead";
import { ColorList } from "./themeTypes";
import type { TextureSetup } from "./types";

const Gui = "base\\gameplay\\gui\\fullscreen\\";
/** The game takes the large one or the small one by the screen's resolution. */
export const MenuPictures = [
  { path: `${Gui}pause_menu\\tex\\menu_bg_texture.xbm`, width: 3840, height: 2160 },
  { path: `${Gui}pause_menu\\tex\\menu_bg_texture_1080p.xbm`, width: 1920, height: 1080 },
] as const;
/** The perk screen lays a copy of its own over the background, in three sizes, and darker: measured, 0.81 of it. */
export const PerkAtlas = `${Gui}perks\\perks_new_gradient_mask.inkatlas`;
const PerkBright = 0.81, PerkPart = "Background";
/** As the game's own textures are set up (read from them, game 2.5). */
const MenuSetup: TextureSetup = { group: "TEXG_Generic_UI", compression: "TCM_QualityColor", rawFormat: "TRF_TrueColor", isGamma: true, hasMipchain: false, isStreamable: false };
const PerkSetup: TextureSetup = { ...MenuSetup, compression: "TCM_DXTAlpha" };

export interface ThemeSetup {
  version: 1;
  backdrop: Backdrop;
  /** None: the game's own. */
  colors?: ThemeColors;
  /** None: the game's own. */
  fonts?: ThemeFonts;
  /** Colors kept beside the theme's. Players get none of them. */
  versions?: ThemeVersion[];
  /** Try in Game is on: Apply also writes the versions. */
  trying?: ThemeTrying;
  /** What Apply wrote last. */
  made: MadeFile[];
  /** The background those files were painted from: it is not painted again while it stays. */
  painted?: string;
  /** The main colors the game's red pictures were painted in, the same way. */
  tinted?: string;
  /** What the city on the world map was painted in, the same way: its roads take a while to write. */
  mapped?: string;
  /** The theme Apply wrote last, as `themeKey` has it. */
  applied?: string;
  /** The game's build it was written for. */
  game?: string;
}

/** What the modder sets. */
export type Theme = Pick<ThemeSetup, "backdrop" | "colors" | "fonts" | "versions">;

/** Where an editor keeps the modder's own pictures, in source/raw. */
export type PictureFolder = "theme" | "ads" | "startup";
export const themeFile = (projectDir: string): string => path.join(projectDir, "source", "theme.json");
export const pictureFile = (projectDir: string, file: string, folder: PictureFolder = "theme"): string => path.join(projectDir, "source", "raw", folder, file);
const keyOf = (v: unknown): string => hashOf(Buffer.from(JSON.stringify(v)));
/** The same for a theme without colors and fonts as before there were any. */
export const themeKey = ({ backdrop, colors, fonts }: Theme): string =>
  keyOf(fonts && hasFonts(fonts) ? { backdrop, colors: cleanColors(colors), fonts: cleanFonts(fonts) } : colors && hasColors(colors) ? { backdrop, colors: cleanColors(colors) } : backdrop);
export const colorsOf = (setup: Pick<ThemeSetup, "colors">): ThemeColors => setup.colors ?? noColors();
export const emptyTheme = (): ThemeSetup => ({ version: 1, backdrop: gameBackdrop(), made: [] });

export function readTheme(projectDir: string): ThemeSetup {
  let text: string;
  try {
    text = fs.readFileSync(themeFile(projectDir), "utf8");
  } catch {
    return emptyTheme();
  }
  const j = JSON.parse(text) as Partial<ThemeSetup>;
  if (j?.version !== 1) throw new Error("source/theme.json is from another version of REDcode. Update REDcode, or move the file away to start again.");
  const colors = cleanColors(j.colors), fonts = cleanFonts(j.fonts), versions = cleanVersions(j.versions), { trying } = j;
  return { version: 1, backdrop: cleanBackdrop(j.backdrop), ...(hasColors(colors) ? { colors } : {}), ...(hasFonts(fonts) ? { fonts } : {}), ...(versions.length ? { versions } : {}), ...(trying && typeof trying === "object" && Number.isFinite(Date.parse(trying.at)) ? { trying: { at: trying.at, versions: cleanVersions(trying.versions) } } : {}), made: cleanMade(j.made), ...(typeof j.painted === "string" ? { painted: j.painted } : {}), ...(typeof j.tinted === "string" ? { tinted: j.tinted } : {}), ...(typeof j.mapped === "string" ? { mapped: j.mapped } : {}), ...(typeof j.applied === "string" ? { applied: j.applied } : {}), ...(typeof j.game === "string" ? { game: j.game } : {}) };
}
/** The setup with other settings of the modder's, and all that Apply knows. */
export function withTheme(setup: ThemeSetup, { backdrop, colors, fonts, versions }: Theme): ThemeSetup {
  const { colors: _c, fonts: _f, versions: _v, ...rest } = setup;
  return { ...rest, backdrop, ...(colors && hasColors(colors) ? { colors } : {}), ...(fonts && hasFonts(fonts) ? { fonts } : {}), ...(versions?.length ? { versions } : {}) };
}
export const writeTheme = (projectDir: string, setup: ThemeSetup): void => writeJson(themeFile(projectDir), setup);

export const PictureTypes = ["png", "jpg", "jpeg", "tga", "dds", "bmp", "tif", "tiff"];
const LargestSide = 8192;

/** Copies a picture into the project and says what it is called there. Another one of the same name keeps its own. */
export async function addPicture(projectDir: string, source: string, folder: PictureFolder = "theme"): Promise<Pick<BackdropPicture, "file" | "name">> {
  const ext = path.extname(source).slice(1).toLowerCase(), name = path.basename(source);
  if (!PictureTypes.includes(ext)) throw new Error(`${name} is not a picture the editor can read (${PictureTypes.join(", ")}).`);
  const bytes = await fs.promises.readFile(source), size = imageSize(bytes, ext);
  if (size && Math.max(size.width, size.height) > LargestSide) throw new Error(`${name} is ${size.width} by ${size.height}. Make it ${LargestSide} pixels or smaller each way${folder === "theme" ? "; the game's own is 3840 by 2160" : ""}.`);
  return { file: await keepFile(projectDir, source, bytes, folder, "picture"), name };
}
/** Puts a file of the modder's into the project and says what it is called there. */
async function keepFile(projectDir: string, source: string, bytes: Buffer, folder: PictureFolder, nameless: string): Promise<string> {
  const ext = path.extname(source).slice(1).toLowerCase(), base = path.basename(source, path.extname(source)).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || nameless;
  for (let i = 1; ; i++) {
    const file = `${i === 1 ? base : `${base}_${i}`}.${ext}`, to = pictureFile(projectDir, file, folder);
    if (fs.existsSync(to)) {
      if (hashOf(await fs.promises.readFile(to)) === hashOf(bytes)) return file;
      continue;
    }
    await fs.promises.mkdir(path.dirname(to), { recursive: true });
    await fs.promises.writeFile(to, bytes);
    return file;
  }
}

/** Larger ones hold the letters of a whole continent, and would make every start of the game longer. */
const LargestFont = 12 * 1024 * 1024;
/** Copies a font into the project, once it is sure that the game can take it. */
export async function addFont(projectDir: string, source: string): Promise<{ file: string; name: string }> {
  const name = path.basename(source);
  if (!FontTypes.includes(path.extname(source).slice(1).toLowerCase())) throw new Error(`${name} is not a font the game takes. Choose a .ttf or an .otf.`);
  const bytes = await fs.promises.readFile(source);
  if (bytes.length > LargestFont) throw new Error(`${name} is ${Math.round(bytes.length / 1048576)} MB. Choose one of 12 MB or less.`);
  const font = fontIn(bytes, name);
  return { file: await keepFile(projectDir, source, bytes, "theme", "font"), name: `${font.family} ${font.style}`.slice(0, 80) };
}
function fontIn(bytes: Buffer, name: string): FontFile {
  try {
    return readFont(bytes);
  } catch (e) {
    throw new Error(`${name} ${e instanceof Error ? e.message : String(e)}`);
  }
}
/** A font of the theme's, from the project. */
export async function themeFont(projectDir: string, file: string): Promise<Buffer> {
  const from = pictureFile(projectDir, file);
  if (!fs.existsSync(from)) throw new Error(`The font ${file} is not in the project's source/raw/theme any more. Choose it again.`);
  return fs.promises.readFile(from);
}

export interface ThemeBridge {
  toJson(gamePath: string): Promise<{ json: string | null }>;
  fromJson(outFile: string, source: { json: string }): Promise<unknown>;
  toPng(gamePath: string, outFile: string): Promise<unknown>;
  imageToPng(file: string, outFile: string): Promise<unknown>;
  importFile(file: string, rawDir: string, archiveDir: string, keep: boolean, template: string | undefined, texture: TextureSetup): Promise<unknown>;
}

/** Where REDcode keeps what it read from this build of the game, and what paints. */
export interface ThemeTools {
  bridge: ThemeBridge;
  /** A folder for this build of the game. */
  cache: string;
  paint(job: PaintJob): Promise<void>;
}

/** One of the game's own pictures as a PNG, read from the game once. */
export async function gamePng(t: ThemeTools, gamePath: string): Promise<string> {
  const file = path.join(t.cache, `${path.win32.basename(gamePath, ".xbm")}.png`);
  if (fs.existsSync(file)) return file;
  await fs.promises.mkdir(t.cache, { recursive: true });
  // Written beside it first: a stop halfway leaves no half picture to be taken for a whole one.
  const part = `${file.slice(0, -4)}.${process.pid}.part.png`;
  await t.bridge.toPng(gamePath, part);
  if (!fs.existsSync(part)) throw new Error(`REDbridge gave no picture for ${gamePath}.`);
  await fs.promises.rename(part, file);
  return file;
}

/** The modder's picture as a PNG: itself, or a copy in the cache when it is of another kind. */
export async function picturePng(t: ThemeTools, projectDir: string, file: string, folder: PictureFolder = "theme"): Promise<string> {
  const from = pictureFile(projectDir, file, folder);
  if (!fs.existsSync(from)) throw new Error(`The picture ${file} is not in the project's source/raw/${folder} any more. Choose it again.`);
  return asPng(t, from);
}
/** A picture on this PC as a PNG: itself, or a copy in the cache. */
export async function asPng(t: ThemeTools, from: string): Promise<string> {
  if (/\.png$/i.test(from)) return from;
  const to = path.join(t.cache, "pictures", `${hashOf(await fs.promises.readFile(from)).slice(0, 24)}.png`);
  if (!fs.existsSync(to)) {
    await fs.promises.mkdir(path.dirname(to), { recursive: true });
    await t.bridge.imageToPng(from, to);
    if (!fs.existsSync(to)) throw new Error(`${path.basename(from)} cannot be read as a picture.`);
  }
  return to;
}

/** A small PNG of a picture for the page, made once. */
export async function smallPng(t: ThemeTools, png: string, width: number, height: number): Promise<Buffer> {
  const to = path.join(t.cache, "small", `${hashOf(await fs.promises.readFile(png)).slice(0, 24)}-${width}.png`);
  if (!fs.existsSync(to)) await t.paint({ do: "shrink", from: png, to, width, height });
  return fs.promises.readFile(to);
}

type Slot = { texture?: { DepotPath?: { $value?: string } }; parts?: { partName?: { $value?: string }; clippingRectInUVCoords?: { Left: number; Top: number; Right: number; Bottom: number } }[] };
/** An atlas's textures, one for each size, with their parts. */
async function slotsOf(bridge: Pick<ThemeBridge, "toJson">, atlas: string): Promise<Slot[]> {
  const { json } = await bridge.toJson(atlas), root = json ? (JSON.parse(json) as { Data: { RootChunk: { slots?: { Elements?: Slot[] } } } }).Data.RootChunk : undefined;
  return root?.slots?.Elements ?? [];
}

/** Where the perk screen's copy stands in each size of its sheet, from the game's own atlas. */
export async function perkSheets(bridge: Pick<ThemeBridge, "toJson">): Promise<{ path: string; uv: [number, number, number, number] }[]> {
  const out: { path: string; uv: [number, number, number, number] }[] = [];
  for (const s of await slotsOf(bridge, PerkAtlas)) {
    const file = s.texture?.DepotPath?.$value, r = s.parts?.find((p) => p.partName?.$value === PerkPart)?.clippingRectInUVCoords;
    if (file && /^base\\.*\.xbm$/.test(file) && r && r.Right > r.Left && r.Bottom > r.Top) out.push({ path: file, uv: [r.Left, r.Top, r.Right, r.Bottom] });
  }
  return out;
}

export const pngSize = (file: string): { width: number; height: number } => {
  const head = Buffer.alloc(24), fd = fs.openSync(file, "r");
  try {
    fs.readSync(fd, head, 0, 24, 0);
  } finally {
    fs.closeSync(fd);
  }
  return imageSize(head, "png")!;
};

const PerkSheets = ["", "_1080p", "_720p"].map((s) => PerkAtlas.replace(".inkatlas", `${s}.xbm`));
const Background = new Set<string>([...MenuPictures.map((m) => m.path), ...PerkSheets]), Red = new Set(RedSheets.flatMap(sheetTextures));
const hasMains = (colors: ThemeColors): boolean => Object.keys(colors.main).length > 0;
/** The city map's colors that a theme changes, each with what it becomes. */
function mapChanges(game: readonly GameColor[], colors: ThemeColors): Map<string, Rgb> {
  const now = paintList([...game, ...MapColors], colors);
  return new Map(MapColors.flatMap(({ name, value }): [string, Rgb][] => {
    const to = split(now.get(name)!).color;
    return to.every((n, i) => n === value[i]) ? [] : [[name, to]];
  }));
}
const mayPaintMap = ({ main, own }: ThemeColors): boolean => MapColors.some((c) => c.lead in main || c.name in own);
export const foreignTheme = (projectDir: string, setup: ThemeSetup): string[] =>
  foreignFiles(
    projectDir,
    [...(setup.backdrop.kind === "game" ? [] : Background), ...(hasColors(colorsOf(setup)) || setup.trying ? [ColorList] : []), ...(hasMains(colorsOf(setup)) ? [...Red, ...OwnStyles] : []), ...(mayPaintMap(colorsOf(setup)) ? MapFiles.map((m) => m.path) : []), ...fontPaths(setup.fonts ?? {})],
    setup.made,
  );

/** The game's list with the theme's colors in it. All else in it stays as the game has it. */
export function paintedList(json: string, colors: ThemeColors): string {
  type Value = { Red: number; Green: number; Blue: number };
  type Style = { state?: { $value?: string }; properties?: { propertyPath?: { $value?: string }; value?: { Value?: Value } }[] };
  const file = JSON.parse(json) as { Data: { RootChunk: Record<string, unknown> } }, root = file.Data.RootChunk, game = gameColors(root), was = new Map(game.map((g) => [g.name, g.value])), now = paintList(game, colors);
  if (!game.length) throw new Error("The game's list of colors has another make than REDcode knows.");
  for (const s of root.styles as Style[]) {
    for (const p of s.properties ?? []) {
      const name = p.propertyPath?.$value ?? "", v = p.value?.Value, old = was.get(name), to = now.get(name);
      if (!v || typeof v !== "object" || !("Red" in v) || !old || !to || old.every((n, i) => n === to[i])) continue;
      // A life path's or a story moment's own version of a color stays, unless it is the same one.
      if (s.state?.$value !== "Default" && (v.Red !== old[0] || v.Green !== old[1] || v.Blue !== old[2])) continue;
      [v.Red, v.Green, v.Blue] = to;
    }
  }
  return JSON.stringify(file);
}

/** Where the themes of Try in Game stand, which only the modder's own build has. */
const tryFile = (id: string): string => `edge\\theme_try\\${id}.inkstyle`;
/** The list with one more theme for each version and for the game's own colors, which a script can switch to. */
export function listWithTries(json: string, versions: readonly ThemeVersion[]): string {
  const file = JSON.parse(json) as { Data: { RootChunk: { themes?: { $type?: string; styleResource?: { DepotPath?: { $value?: string } }; themeID?: { $value?: string } }[] } } }, { themes } = file.Data.RootChunk, like = themes?.[0];
  if (!like?.styleResource?.DepotPath || !like.themeID) throw new Error("The game's list of colors has no themes to go by, so Try in Game cannot add any.");
  for (const id of [GamesOwn, ...versions.map((v) => v.id)]) {
    const own = structuredClone(like);
    own.styleResource!.DepotPath!.$value = tryFile(id);
    own.themeID!.$value = tryTheme(id);
    themes!.push(own);
  }
  return JSON.stringify(file);
}
/** One of those themes: every color of the list, and none of its sizes and fonts. `json` is the game's list. */
export function triedTheme(json: string, colors: ThemeColors): string {
  const file = JSON.parse(paintedList(json, colors)) as { Data: { RootChunk: { themes?: unknown[]; styles: { properties?: { value?: { $type?: string } }[] }[] } } }, root = file.Data.RootChunk;
  root.themes = [];
  root.styles = root.styles.flatMap((s) => {
    const properties = (s.properties ?? []).filter((p) => p.value?.$type === "HDRColor");
    return properties.length ? [{ ...s, properties }] : [];
  });
  return JSON.stringify(file);
}

/** A style file with colors of its own, in the theme's. Nothing when none of them changes. */
export function paintedStyle(json: string, mains: ReturnType<typeof gameMains>, colors: ThemeColors): string | undefined {
  type Value = { Red: number; Green: number; Blue: number };
  const file = JSON.parse(json) as { Data: { RootChunk: { styles?: { properties?: { value?: { $type?: string; Value?: Value } }[] }[] } } };
  let changed = false;
  for (const p of (file.Data.RootChunk.styles ?? []).flatMap((s) => s.properties ?? [])) {
    const v = p.value?.Value;
    if (p.value?.$type !== "HDRColor" || !v || !("Red" in v)) continue;
    const to = followed([v.Red, v.Green, v.Blue], mains, colors);
    if (to[0] === v.Red && to[1] === v.Green && to[2] === v.Blue) continue;
    [v.Red, v.Green, v.Blue] = to;
    changed = true;
  }
  return changed ? JSON.stringify(file) : undefined;
}

/** A color of the map's files as the one it stands for was moved. Most are that one; a landmark's differs a little. */
function moved(value: Rgb, name: string, city: ReadonlyMap<string, Rgb>): Rgb {
  const game = MapColors.find((c) => c.name === name)!, to = city.get(name);
  if (!to) return value;
  return value.every((n, i) => Math.abs(n - game.value[i]!) < 1e-3) ? to : follow(value, game.value, { color: to, glow: 1 });
}

/** Writes the game's files for the theme. The caller has asked about `foreignTheme` first. */
export async function applyTheme(t: ThemeTools, projectDir: string, setup: ThemeSetup, build?: string): Promise<ThemeSetup> {
  const colors = colorsOf(setup), painted = keyOf(setup.backdrop), tinted = keyOf(cleanColors(colors).main), made: MadeFile[] = [];
  let mapped: string | undefined, trying: ThemeTrying | undefined;
  // Pictures painted from an older build of the game are painted again.
  if (build && setup.game && setup.game !== build) setup = { ...setup, painted: undefined, tinted: undefined, mapped: undefined };
  /** The pictures of one kind that are still as Apply made them, or none. */
  const whole = (of: ReadonlySet<string>, least: number): MadeFile[] | undefined => {
    const own = setup.made.filter((m) => of.has(m.path));
    return own.length >= least && !foreignFiles(projectDir, [], own).length && own.every((m) => fs.existsSync(archiveFile(projectDir, m.path))) ? own : undefined;
  };
  if (setup.backdrop.kind !== "game") made.push(...((setup.painted === painted && whole(Background, MenuPictures.length + 1)) || (await paintBackground(t, projectDir, setup.backdrop))));
  if (hasColors(colors) || setup.trying) {
    const { json } = await t.bridge.toJson(ColorList);
    if (!json) throw new Error(`REDbridge gave nothing for ${ColorList}.`);
    const game = gameColors((JSON.parse(json) as { Data: { RootChunk: Record<string, unknown> } }).Data.RootChunk), mains = gameMains(game);
    const write = (at: string, text: string) =>
      makeFile(projectDir, at, async (file) => {
        await t.bridge.fromJson(file, { json: text });
        if (!fs.existsSync(file)) throw new Error(`REDbridge wrote nothing at ${at}.`);
      });
    const list = paintedList(json, colors);
    if (setup.trying) {
      const versions = setup.versions ?? [], was = setup.trying.versions;
      made.push(await write(ColorList, listWithTries(list, versions)));
      for (const v of [{ id: GamesOwn, colors: noColors() }, ...versions]) made.push(await write(tryFile(v.id), triedTheme(json, v.colors)));
      // A game that runs knows them still, when Apply was for something else.
      const known = versions.every((v) => was.some((w) => w.id === v.id && sameColors(w.colors, v.colors)));
      trying = { at: known && versions.length ? setup.trying.at : new Date().toISOString(), versions };
    } else made.push(await write(ColorList, list));
    if (hasMains(colors)) {
      for (const at of OwnStyles) {
        // A game without one of them has its other screens in the theme's colors all the same.
        const own = await t.bridge.toJson(at).catch(() => ({ json: null })), text = own.json && paintedStyle(own.json, mains, colors);
        if (text) made.push(await write(at, text));
      }
      made.push(...((setup.tinted === tinted && whole(Red, Red.size)) || (await paintRed(t, projectDir, mains, colors))));
    }
    const city = mapChanges(game, colors), files = MapFiles.filter((m) => m.colors.some((c) => city.has(c)));
    if (files.length) {
      mapped = keyOf([...city]);
      const kept = setup.mapped === mapped && whole(new Set(files.map((m) => m.path)), 1);
      if (kept) made.push(...kept);
      else
        for (const m of files) {
          const own = await t.bridge.toJson(m.path).catch(() => ({ json: null })), text = own.json && paintedMapFile(own.json, m, (value, name) => moved(value, name, city));
          if (text) made.push(await write(m.path, text));
        }
    }
  }
  if (setup.fonts) made.push(...(await writeFonts(t, projectDir, setup.fonts)));
  removeMade(projectDir, leftOver(setup.made, made));
  return { ...withTheme({ version: 1, backdrop: setup.backdrop, made, ...(setup.backdrop.kind === "game" ? {} : { painted }), ...(hasMains(colors) ? { tinted } : {}), ...(mapped ? { mapped } : {}), ...(trying ? { trying } : {}) }, setup), applied: themeKey(setup), ...(build ? { game: build } : {}) };
}

/** Writes the theme's fonts in the place of the game's. A font in the game is the font's own file in a small wrapper. */
async function writeFonts(t: ThemeTools, projectDir: string, fonts: ThemeFonts): Promise<MadeFile[]> {
  const own = new Map<string, Buffer>(), made: MadeFile[] = [];
  for (const { file } of Object.values(fonts).flatMap((f) => Object.values(f.files))) if (!own.has(file)) own.set(file, await themeFont(projectDir, file));
  for (const f of fontFiles(fonts, (file) => writesCyrillic(fontIn(own.get(file)!, file)))) {
    const bytes = f.from ? own.get(f.from)! : await gameFont(t.bridge, f.path);
    made.push(
      await makeFile(projectDir, f.path, async (file) => {
        await t.bridge.fromJson(file, { json: fontFile(Buffer.from(f.size === 1 ? bytes : sizedFont(bytes, f.size)).toString("base64")) });
        if (!fs.existsSync(file)) throw new Error(`REDbridge wrote nothing at ${f.path}.`);
      }),
    );
  }
  return made;
}
async function gameFont(bridge: Pick<ThemeBridge, "toJson">, gamePath: string): Promise<Buffer> {
  const { json } = await bridge.toJson(gamePath), bytes = json ? (JSON.parse(json) as { Data: { RootChunk: { fontBuffer?: { Bytes?: string } } } }).Data.RootChunk.fontBuffer?.Bytes : undefined;
  if (!bytes) throw new Error(`REDbridge gave no font for ${gamePath}.`);
  return Buffer.from(bytes, "base64");
}

/** Paints textures into a folder of its own and imports them from there. */
async function importPainted(t: ThemeTools, projectDir: string, paint: (rawOf: (gamePath: string) => string) => Promise<{ path: string; setup: TextureSetup; file: string }[]>): Promise<MadeFile[]> {
  await fs.promises.mkdir(t.cache, { recursive: true });
  const raw = await fs.promises.mkdtemp(path.join(t.cache, "making-"));
  try {
    const made: MadeFile[] = [], archive = path.join(projectDir, "source", "archive");
    for (const o of await paint((gamePath) => path.join(raw, ...gamePath.replace(/\.xbm$/, ".png").split("\\"))))
      made.push(
        await makeFile(projectDir, o.path, async (file) => {
          await t.bridge.importFile(o.file, raw, archive, false, undefined, o.setup);
          if (!fs.existsSync(file)) throw new Error(`WolvenKit's import wrote no texture at ${o.path}. Its reason is in the REDcode log.`);
        }),
      );
    return made;
  } finally {
    // Our own folder, made above.
    await fs.promises.rm(raw, { recursive: true, force: true });
  }
}

/** The parts of a red sheet that follow the theme, in the pixels of one of its textures. */
export async function redParts(bridge: Pick<ThemeBridge, "toJson">, sheet: (typeof RedSheets)[number]): Promise<Map<string, (width: number, height: number) => Rect[]>> {
  const out = new Map<string, (width: number, height: number) => Rect[]>();
  for (const s of await slotsOf(bridge, sheet.atlas)) {
    const file = s.texture?.DepotPath?.$value ?? "", uv = (s.parts ?? []).flatMap((p) => (p.clippingRectInUVCoords && (sheet.parts === "all" || sheet.parts.includes(p.partName?.$value ?? "")) ? [p.clippingRectInUVCoords] : []));
    if (uv.length) out.set(file, (w, h) => uv.map((r) => ({ x: Math.round(r.Left * w), y: Math.round(r.Top * h), w: Math.round((r.Right - r.Left) * w), h: Math.round((r.Bottom - r.Top) * h) })));
  }
  return out;
}

/** Paints the game's own red pictures in the theme's colors. */
const paintRed = (t: ThemeTools, projectDir: string, mains: ReturnType<typeof gameMains>, colors: ThemeColors): Promise<MadeFile[]> =>
  importPainted(t, projectDir, async (rawOf) => {
    const outs: { path: string; setup: TextureSetup; file: string; from: string; parts: Rect[] }[] = [];
    for (const sheet of RedSheets) {
      const parts = await redParts(t.bridge, sheet);
      for (const at of sheetTextures(sheet)) {
        const of = parts.get(at);
        if (!of) throw new Error(`${sheet.atlas} has another make than REDcode knows: ${path.win32.basename(at)} is not in it.`);
        const from = await gamePng(t, at), { width, height } = pngSize(from);
        outs.push({ path: at, setup: { ...MenuSetup, compression: sheet.compression }, file: rawOf(at), from, parts: of(width, height) });
      }
    }
    await t.paint({ do: "recolor", mains, colors, outs: outs.map(({ from, file, parts }) => ({ from, file, parts })) });
    return outs;
  });

/** Paints the background at the game's sizes and imports it. */
async function paintBackground(t: ThemeTools, projectDir: string, backdrop: Backdrop): Promise<MadeFile[]> {
  const picture = backdrop.kind === "picture" && backdrop.picture ? await picturePng(t, projectDir, backdrop.picture.file) : undefined;
  return importPainted(t, projectDir, async (rawOf) => {
    const outs: (PaintOut & { path: string; setup: TextureSetup })[] = MenuPictures.map((m) => ({ path: m.path, setup: MenuSetup, file: rawOf(m.path), width: m.width, height: m.height }));
    for (const s of await perkSheets(t.bridge)) {
      const file = await gamePng(t, s.path), { width, height } = pngSize(file), [l, top, r, b] = s.uv;
      const left = Math.round(l * width), up = Math.round(top * height);
      outs.push({ path: s.path, setup: PerkSetup, file: rawOf(s.path), width: Math.round(r * width) - left, height: Math.round(b * height) - up, bright: PerkBright, sheet: { file, left, top: up } });
    }
    await t.paint({ do: "paint", backdrop, game: await gamePng(t, MenuPictures[0].path), ...(picture ? { picture } : {}), outs: outs.map(({ path: _p, setup: _s, ...o }) => o) });
    return outs;
  });
}

/** Takes Apply's files out again. The theme, the modder's picture and the fonts stay. */
export function takeOutTheme(projectDir: string, setup: ThemeSetup): ThemeSetup {
  removeMade(projectDir, setup.made);
  return withTheme({ version: 1, backdrop: setup.backdrop, made: [] }, setup);
}
