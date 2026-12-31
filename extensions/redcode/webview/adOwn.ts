// What an ad of the project's own is drawn with (docs/design/ad-editor.md, AD2): the modder's pictures and the game's fonts,
// asked of the host once and shared by the editor and the list's small pictures.

import type { AdShapeId } from "../src/ads";
import { lengthIn, shapeSize, type Ad } from "../src/ads";
import { ownPart, previewShape } from "../src/adPreview";
import { fontKey, type FromAdPage, type ToAdPage } from "../src/adTypes";
import { AdPainter, AdScene } from "./adDraw";
import { linear } from "./inkDraw";
import { el } from "./viewerKit";

/** The fonts this page has, by `fontKey`: the game's ads and one's own share them. */
export const fonts = new Map<string, Promise<void>>();
export function loadFont(key: string, url: string, failed: (e: unknown) => void): Promise<void> {
  let f = fonts.get(key);
  if (!f) {
    f = new FontFace(`REDcode ${key}`, `url("${url}")`)
      .load()
      .then((x) => void document.fonts.add(x))
      .catch(failed);
    fonts.set(key, f);
  }
  return f;
}

const display = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** A picture as the game will hold it: the import multiplies the opacity into the colors, in linear light. */
async function readied(url: string): Promise<ImageBitmap> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = el("canvas"), g = c.getContext("2d", { willReadFrequently: true })!;
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  g.drawImage(img, 0, 0);
  const p = g.getImageData(0, 0, c.width, c.height), d = p.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]!;
    if (a < 255) for (let k = i; k < i + 3; k++) d[k] = Math.round(display(linear(d[k]! / 255) * (a / 255)) * 255);
  }
  return createImageBitmap(p, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
}

export interface OwnPicture {
  image?: ImageBitmap;
  /** Its own size, which `image` may be a smaller copy of. */
  w: number;
  h: number;
  failed?: string;
}

/** Asks the host for what an ad needs and tells the page when it came. */
export class OwnThings {
  private pictures = new Map<string, OwnPicture | undefined>();
  private readonly families = new Set<string>();
  private readonly ready = new Set<string>();

  constructor(
    private readonly post: (m: Extract<FromAdPage, { type: "wantPicture" | "wantFonts" | "log" }>) => void,
    private readonly came: () => void,
  ) {}

  picture(file: string): OwnPicture | undefined {
    if (!this.pictures.has(file)) {
      this.pictures.set(file, undefined);
      this.post({ type: "wantPicture", file });
    }
    return this.pictures.get(file);
  }
  /** Whether a font is there. Its first question asks for it. */
  font(family: string, style: string): boolean {
    if (!this.families.has(family)) {
      this.families.add(family);
      this.post({ type: "wantFonts", family });
    }
    return this.ready.has(fontKey(family, style));
  }
  /** Another project: the same name may be another picture there. */
  forget(): void {
    for (const p of this.pictures.values()) p?.image?.close();
    this.pictures = new Map();
  }
  async take(m: Extract<ToAdPage, { type: "ownPicture" | "noPicture" | "fonts" }>): Promise<void> {
    if (m.type === "noPicture") this.pictures.set(m.file, { w: 1, h: 1, failed: m.text });
    else if (m.type === "ownPicture") this.pictures.set(m.file, { image: await readied(m.url), w: m.w, h: m.h });
    else {
      await Promise.all(m.fonts.map((f) => loadFont(f.key, f.url, (e) => this.post({ type: "log", text: `font ${f.key}: ${String(e)}` }))));
      for (const f of m.fonts) this.ready.add(f.key);
    }
    this.came();
  }
}

/** A canvas that draws ads of one's own. */
export class OwnCanvas {
  readonly canvas = el("canvas");
  readonly painter = new AdPainter(this.canvas);
  private readonly has = new Map<string, ImageBitmap>();
  private fonts = 0;
  /** What was drawn last, ready to be drawn at another moment. A changed ad is another one. */
  private made: { ad?: Ad; scenes: Map<AdShapeId, AdScene> } = { scenes: new Map() };

  constructor(private readonly things: OwnThings) {}

  /** Draws one shape of an ad so many pixels wide. */
  draw(ad: Ad, shape: AdShapeId, width: number, t = lengthIn(ad, shape) / 2): void {
    const [w, h] = shapeSize(shape), k = width / w;
    const size: [number, number] = [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
    if (this.canvas.width !== size[0] || this.canvas.height !== size[1]) [this.canvas.width, this.canvas.height] = size;
    let ready = 0;
    for (const l of ad.layers) {
      if (l.kind === "text" && this.things.font(l.font, l.style)) ready++;
      const image = l.kind === "picture" ? this.things.picture(l.file)?.image : undefined;
      if (l.kind !== "picture" || !image || this.has.get(l.file) === image) continue;
      this.painter.take({ parts: { [ownPart(l.file)]: { texture: 0, x: 0, y: 0, w: image.width, h: image.height } } }, 0, image);
      this.has.set(l.file, image);
    }
    if (ready !== this.fonts) this.painter.forgetLetters();
    this.fonts = ready;
    if (this.made.ad !== ad) this.made = { ad, scenes: new Map() };
    let scene = this.made.scenes.get(shape);
    if (!scene) {
      const { file, item } = previewShape(ad, shape);
      this.made.scenes.set(shape, (scene = new AdScene(file, item)));
    }
    // At its very end it would be at its start again.
    this.painter.draw(scene, Math.min(t, lengthIn(ad, shape) - 0.001));
  }
}
