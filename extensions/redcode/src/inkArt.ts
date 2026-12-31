// The pictures, sheets and fonts of the game's interface files, read through REDbridge and kept in a folder of REDcode's
// cache: for the editors that draw as the game does (Perk Trees, the Ad Editor). No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import { plain } from "./inkLayout";
import { fontFile, partKey, type InkPart } from "./inkTypes";

export type InkCall = <T = unknown>(method: string, params: Record<string, unknown>) => Promise<T>;
type Json = Record<string, unknown>;
export const str = (v: unknown): string => String(plain(v) ?? "");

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

export async function gameJson(call: InkCall, file: string): Promise<Json> {
  const r = await call<string | { json: string }>("cr2w.toJson", { path: file });
  return JSON.parse(typeof r === "string" ? r : r.json) as Json;
}
export const chunk = (j: Json): Json => ((j.Data as Json).RootChunk as Json) ?? {};

export const pictureFile = (dir: string, texture: string): string => path.join(dir, "textures", `${texture.replace(/[\\/]/g, "_")}.png`);

/** Where a texture's picture is kept; it is made on the first ask. */
export class Pictures {
  constructor(
    private readonly call: InkCall,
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

/** The font of nearly all the game's screens. */
export const GameFont = "base\\gameplay\\gui\\fonts\\raj\\raj.inkfontfamily";

/** One of the game's font families, each weight as the font file it holds, in `dir`/fonts. */
export async function readFonts(call: InkCall, family: string, dir: string, name = fontFile): Promise<string[]> {
  const out: string[] = [];
  fs.mkdirSync(path.join(dir, "fonts"), { recursive: true });
  for (const s of (chunk(await gameJson(call, family)).fontStyles as Json[] | undefined) ?? []) {
    const weight = str(s.styleName);
    const file = str((s.font as Json | undefined)?.DepotPath);
    if (!/^[\w-]+$/.test(weight) || !file || /^\d+$/.test(file)) continue;
    const bytes = Buffer.from(String((chunk(await gameJson(call, file)).fontBuffer as Json | undefined)?.Bytes ?? ""), "base64");
    if (bytes.length < 100) continue;
    fs.writeFileSync(path.join(dir, "fonts", name(weight)), bytes);
    out.push(weight);
  }
  return out;
}

/** Atlases, read once each: their parts join `parts`, their pictures `textures`. */
export class Atlases {
  private readonly read = new Set<string>();

  constructor(
    private readonly call: InkCall,
    private readonly pictures: Pictures,
    readonly parts: Record<string, InkPart>,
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
