// The pictures an ad or a card of the start shows (docs/design/ad-editor.md, startup-editor.md): laid on one sheet in the
// game's three sizes, with the atlas that names its parts. No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import { placeIn, type Ad, type AdLayer, type AdShapeId } from "./ads";
import { packSheet, SheetEdge, sheetSize } from "./adSheet";
import { atlasFile, type Vec2 } from "./inkWrite";
import { makeFile, type MadeFile } from "./madeFiles";
import { picturePng, pngSize, type PictureFolder, type ThemeTools } from "./themeProject";
import type { TextureSetup } from "./types";

export interface JsonBridge {
  fromJson(outFile: string, source: { json: string }): Promise<unknown>;
  request<T>(method: string, params?: Record<string, unknown>): Promise<T>;
}
export type AdTools = ThemeTools & { bridge: JsonBridge };

export interface SheetFiles {
  atlas: string;
  /** Full size, 1080p and 720p. */
  sheets: readonly [string, string, string];
}
export const sheetFiles = (at: string): SheetFiles => ({ atlas: `${at}.inkatlas`, sheets: [`${at}.xbm`, `${at}_1080p.xbm`, `${at}_720p.xbm`] });

/** The layers that are seen in any of these shapes. */
export const seenIn = (ad: Ad, shapes: readonly AdShapeId[]): AdLayer[] => ad.layers.filter((l) => !l.hidden && shapes.some((s) => !l.not?.includes(s)));

/** How much larger a layer grows than its place, across and down. */
export const largest = (l: AdLayer): [number, number] => {
  const all = [l, ...Object.values(l.own ?? {})].flatMap((t) => t.clips).flatMap((c) => (c.kind === "grow" ? [c.to, ...(c.from ? [c.from as Vec2] : [])] : []));
  return [Math.max(1, ...all.map((v) => Math.abs(v[0]))), Math.max(1, ...all.map((v) => Math.abs(v[1])))];
};

/** Every picture of an ad with the largest size it is drawn at in these shapes. */
export function picturesOf(ad: Ad, shapes: readonly AdShapeId[]): { file: string; w: number; h: number }[] {
  const out = new Map<string, { file: string; w: number; h: number }>();
  for (const l of seenIn(ad, shapes)) {
    if (l.kind !== "picture") continue;
    const [kx, ky] = largest(l), now = out.get(l.file) ?? { file: l.file, w: 0, h: 0 };
    for (const p of shapes.filter((s) => !l.not?.includes(s)).map((s) => placeIn(ad, l, s))) Object.assign(now, { w: Math.max(now.w, p.w * kx), h: Math.max(now.h, p.h * ky) });
    out.set(l.file, now);
  }
  return [...out.values()];
}

/** As the game's own ads have theirs (read from seven of them, game 2.5). */
const SheetSetup: TextureSetup = { group: "TEXG_Generic_UI", compression: "TCM_DXTAlpha", rawFormat: "TRF_TrueColor", isGamma: true, hasMipchain: false, isStreamable: false };

/** Writes the sheet and its atlas into the project. `dots`: how many pixels one unit of the drawing has on the largest screen. */
export async function writeSheet(t: AdTools, projectDir: string, folder: PictureFolder, f: SheetFiles, pictures: readonly { file: string; w: number; h: number }[], dots: number): Promise<{ made: MadeFile[]; part(file: string): string }> {
  const made: MadeFile[] = [], parts = new Map<string, string>(), pngs = new Map<string, string>();
  await fs.promises.mkdir(t.cache, { recursive: true });
  const raw = await fs.promises.mkdtemp(path.join(t.cache, "making-"));
  try {
    for (const { file } of pictures) pngs.set(file, await picturePng(t, projectDir, file, folder));
    const sheet = packSheet(pictures.map((p) => ({ file: p.file, ...sheetSize(pngSize(pngs.get(p.file)!), p, dots) })));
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
    return { made, part: (file) => parts.get(file) ?? "" };
  } finally {
    // Our own folder, made above.
    await fs.promises.rm(raw, { recursive: true, force: true });
  }
}
