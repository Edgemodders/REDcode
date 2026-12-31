// The Theme Editor's part in a project (docs/design/theme-editor.md): the theme in source/theme.json, the modder's own
// picture in source/raw/theme, and Apply, which writes the game's background under source/archive. No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import { cleanBackdrop, gameBackdrop, type Backdrop, type BackdropPicture } from "./backdrop";
import { cleanMade, foreignFiles, hashOf, leftOver, makeFile, removeMade, writeJson, type MadeFile } from "./madeFiles";
import { imageSize } from "./newFile";
import type { PaintJob, PaintOut } from "./themePaint";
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
  /** What Apply wrote last. */
  made: MadeFile[];
  /** The theme Apply wrote last, as `themeKey` has it. */
  applied?: string;
}

/** Where an editor keeps the modder's own pictures, in source/raw. */
export type PictureFolder = "theme" | "ads" | "startup";
export const themeFile = (projectDir: string): string => path.join(projectDir, "source", "theme.json");
export const pictureFile = (projectDir: string, file: string, folder: PictureFolder = "theme"): string => path.join(projectDir, "source", "raw", folder, file);
export const themeKey = (backdrop: Backdrop): string => hashOf(Buffer.from(JSON.stringify(backdrop)));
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
  return { version: 1, backdrop: cleanBackdrop(j.backdrop), made: cleanMade(j.made), ...(typeof j.applied === "string" ? { applied: j.applied } : {}) };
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
  const base = path.basename(source, path.extname(source)).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || "picture";
  for (let i = 1; ; i++) {
    const file = `${i === 1 ? base : `${base}_${i}`}.${ext}`, to = pictureFile(projectDir, file, folder);
    if (fs.existsSync(to)) {
      if (hashOf(await fs.promises.readFile(to)) === hashOf(bytes)) return { file, name };
      continue;
    }
    await fs.promises.mkdir(path.dirname(to), { recursive: true });
    await fs.promises.writeFile(to, bytes);
    return { file, name };
  }
}

export interface ThemeBridge {
  toJson(gamePath: string): Promise<{ json: string | null }>;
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
  if (file.endsWith(".png")) return from;
  const to = path.join(t.cache, "pictures", `${hashOf(await fs.promises.readFile(from)).slice(0, 24)}.png`);
  if (!fs.existsSync(to)) {
    await fs.promises.mkdir(path.dirname(to), { recursive: true });
    await t.bridge.imageToPng(from, to);
    if (!fs.existsSync(to)) throw new Error(`${file} cannot be read as a picture.`);
  }
  return to;
}

/** A small PNG of a picture for the page, made once. */
export async function smallPng(t: ThemeTools, png: string, width: number, height: number): Promise<Buffer> {
  const to = path.join(t.cache, "small", `${hashOf(await fs.promises.readFile(png)).slice(0, 24)}-${width}.png`);
  if (!fs.existsSync(to)) await t.paint({ do: "shrink", from: png, to, width, height });
  return fs.promises.readFile(to);
}

/** Where the perk screen's copy stands in each size of its sheet, from the game's own atlas. */
export async function perkSheets(bridge: Pick<ThemeBridge, "toJson">): Promise<{ path: string; uv: [number, number, number, number] }[]> {
  const { json } = await bridge.toJson(PerkAtlas);
  type Slot = { texture?: { DepotPath?: { $value?: string } }; parts?: { partName?: { $value?: string }; clippingRectInUVCoords?: { Left: number; Top: number; Right: number; Bottom: number } }[] };
  const root = json ? (JSON.parse(json) as { Data: { RootChunk: { slots?: { Elements?: Slot[] } } } }).Data.RootChunk : undefined, out: { path: string; uv: [number, number, number, number] }[] = [];
  for (const s of root?.slots?.Elements ?? []) {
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

export const foreignTheme = (projectDir: string, setup: ThemeSetup): string[] =>
  foreignFiles(projectDir, setup.backdrop.kind === "game" ? [] : [...MenuPictures.map((m) => m.path), ...["", "_1080p", "_720p"].map((s) => PerkAtlas.replace(".inkatlas", `${s}.xbm`))], setup.made);

/** Writes the game's files for the theme. The caller has asked about `foreignTheme` first. */
export async function applyTheme(t: ThemeTools, projectDir: string, setup: ThemeSetup): Promise<ThemeSetup> {
  const { backdrop } = setup, applied = themeKey(backdrop);
  if (backdrop.kind === "game") return { ...takeOutTheme(projectDir, setup), applied };
  const picture = backdrop.kind === "picture" && backdrop.picture ? await picturePng(t, projectDir, backdrop.picture.file) : undefined;
  await fs.promises.mkdir(t.cache, { recursive: true });
  const raw = await fs.promises.mkdtemp(path.join(t.cache, "making-"));
  try {
    const rawOf = (gamePath: string) => path.join(raw, ...gamePath.replace(/\.xbm$/, ".png").split("\\"));
    const outs: (PaintOut & { path: string; setup: TextureSetup })[] = MenuPictures.map((m) => ({ path: m.path, setup: MenuSetup, file: rawOf(m.path), width: m.width, height: m.height }));
    for (const s of await perkSheets(t.bridge)) {
      const file = await gamePng(t, s.path), { width, height } = pngSize(file), [l, top, r, b] = s.uv;
      const left = Math.round(l * width), up = Math.round(top * height);
      outs.push({ path: s.path, setup: PerkSetup, file: rawOf(s.path), width: Math.round(r * width) - left, height: Math.round(b * height) - up, bright: PerkBright, sheet: { file, left, top: up } });
    }
    await t.paint({ do: "paint", backdrop, game: await gamePng(t, MenuPictures[0].path), ...(picture ? { picture } : {}), outs: outs.map(({ path: _p, setup: _s, ...o }) => o) });
    const made: MadeFile[] = [], archive = path.join(projectDir, "source", "archive");
    for (const o of outs)
      made.push(
        await makeFile(projectDir, o.path, async (file) => {
          await t.bridge.importFile(o.file, raw, archive, false, undefined, o.setup);
          if (!fs.existsSync(file)) throw new Error(`WolvenKit's import wrote no texture at ${o.path}. Its reason is in the REDcode log.`);
        }),
      );
    removeMade(projectDir, leftOver(setup.made, made));
    return { version: 1, backdrop, made, applied };
  } finally {
    // Our own folder, made above.
    await fs.promises.rm(raw, { recursive: true, force: true });
  }
}

/** Takes Apply's files out again. The theme and the modder's picture stay. */
export function takeOutTheme(projectDir: string, setup: ThemeSetup): ThemeSetup {
  removeMade(projectDir, setup.made);
  return { version: 1, backdrop: setup.backdrop, made: [] };
}
