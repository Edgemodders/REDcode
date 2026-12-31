// What an ad of the project's own is drawn with (docs/design/ad-editor.md, AD2): the modder's pictures and the game's fonts,
// asked of the host once and shared by the editor and the list's small pictures.

import type { AdShapeId } from "../src/ads";
import { adIn, lengthIn, repeats, shapeSize, type Ad, type AdLayer } from "../src/ads";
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

/** The game's pictures for a painter. The page works out the colours itself, so the pictures' bytes must come as they are. */
export const gamePictures = (urls: readonly string[], lost: (i: number, e: unknown) => void): Promise<(ImageBitmap | undefined)[]> =>
  Promise.all(
    urls.map((url, i) =>
      fetch(url)
        .then((r) => r.blob())
        .then((b) => createImageBitmap(b, { premultiplyAlpha: "none", colorSpaceConversion: "none" }))
        .catch((e: unknown) => void lost(i, e)),
    ),
  ) as Promise<(ImageBitmap | undefined)[]>;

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

/** One of the modder's videos, as this page has it. */
interface OwnVideo {
  /** An MP4's own bytes, to be played. */
  url?: string;
  /** What stands for it in a small picture, or where it cannot be played. */
  still?: ImageBitmap | HTMLCanvasElement;
  /** Why it is not played here. */
  why?: string;
}
type VideoLayer = Extract<AdLayer, { kind: "video" }>;

/** A dark card with a name on it, for a video this page cannot play. */
function nameCard(name: string, why: string): HTMLCanvasElement {
  const c = el("canvas"), g = c.getContext("2d")!;
  [c.width, c.height] = [640, 360];
  g.fillStyle = "#101820";
  g.fillRect(0, 0, 640, 360);
  g.textAlign = "center";
  g.fillStyle = "#e8eef2";
  g.font = "600 40px Bahnschrift, 'Segoe UI', sans-serif";
  g.fillText(name, 320, 175, 600);
  g.font = "26px Bahnschrift, 'Segoe UI', sans-serif";
  g.fillStyle = "#8fa3ad";
  g.fillText(why, 320, 220, 600);
  return c;
}

/** What is drawn of a video that is not here yet. */
const Blank = el("canvas");
[Blank.width, Blank.height] = [8, 8];

/** Asks the host for what an ad needs and tells the page when it came. */
export class OwnThings {
  private pictures = new Map<string, OwnPicture | undefined>();
  private readonly families = new Set<string>();
  private readonly ready = new Set<string>();

  constructor(
    private readonly post: (m: Extract<FromAdPage, { type: "wantPicture" | "wantVideo" | "wantFonts" | "log" }>) => void,
    private readonly came: () => void,
  ) {}

  picture(file: string): OwnPicture | undefined {
    if (!this.pictures.has(file)) {
      this.pictures.set(file, undefined);
      this.post({ type: "wantPicture", file });
    }
    return this.pictures.get(file);
  }

  // --- Videos: this page plays the MP4 itself, a player for each layer ---

  private videos = new Map<string, OwnVideo | undefined>();
  private readonly players = new Map<string, { file: string; v: HTMLVideoElement; used: number }>();
  private sweep = 0;
  /** A video has the picture that was asked for. */
  onFrame: () => void = () => undefined;

  video(file: string): OwnVideo | undefined {
    if (!this.videos.has(file)) {
      this.videos.set(file, undefined);
      this.post({ type: "wantVideo", file });
    }
    return this.videos.get(file);
  }
  /**
   * A video layer's picture `at` seconds into its video. While it plays, the player runs by itself and is only put right when
   * it is off. None: it has no picture of that moment yet, and the last one stays.
   */
  film(l: VideoLayer, player: string, at: number, plays: boolean): HTMLVideoElement | ImageBitmap | HTMLCanvasElement | undefined {
    const own = this.video(l.file);
    if (!own?.url) return own?.still;
    let p = this.players.get(player);
    if (p?.file !== l.file) {
      const v = p?.v ?? el("video");
      v.muted = true;
      v.loop = true;
      v.preload = "auto";
      if (!p) for (const n of ["seeked", "loadeddata"]) v.addEventListener(n, () => this.onFrame());
      v.src = own.url;
      this.players.set(player, (p = { file: l.file, v, used: 0 }));
    }
    const { v } = p, long = v.duration || l.long, want = Math.min(at, Math.max(0, long - 0.02)), off = Math.abs(v.currentTime - want);
    p.used = performance.now();
    if (v.readyState < 1) return undefined;
    // Over its end and round again it is not off by its whole length.
    if (plays ? Math.min(off, Math.abs(long - off)) > 0.2 : off > 0.001) {
      if (!v.seeking) v.currentTime = want;
    }
    if (plays && v.paused) {
      void v.play().catch(() => undefined);
      this.sweep ||= window.setInterval(() => this.rest(), 300);
    } else if (!plays && !v.paused) v.pause();
    return v.readyState >= 2 && !v.seeking ? v : undefined;
  }
  /** Stops the players nobody has asked for a picture lately: their layer is over, or its ad is out of sight. */
  private rest(): void {
    const now = performance.now(), running = [...this.players.values()].filter((p) => !p.v.paused);
    for (const p of running) if (now - p.used > 280) p.v.pause();
    if (!running.every((p) => p.v.paused)) return;
    clearInterval(this.sweep);
    this.sweep = 0;
  }
  private async takeVideo(file: string, url: string | undefined): Promise<void> {
    const cannot = (why: string, name = file): void => void this.videos.set(file, { why, still: nameCard(name, why) });
    if (!url) return cannot("Not in the project any more");
    if (file.endsWith(".bk2")) return cannot("A Bink video. It plays in the game");
    const got = await fetch(url);
    if (!got.ok) return cannot("Cannot be read");
    const own = URL.createObjectURL(new Blob([await got.arrayBuffer()], { type: "video/mp4" })), v = el("video");
    v.muted = true;
    v.preload = "auto";
    v.src = own;
    const heard = (n: string) => new Promise<void>((done, failed) => {
      v.addEventListener(n, () => done(), { once: true });
      v.addEventListener("error", () => failed(new Error("no picture")), { once: true });
    });
    try {
      await heard("loadeddata");
      v.currentTime = v.duration / 2;
      await heard("seeked");
      const k = Math.min(1, 512 / Math.max(v.videoWidth, v.videoHeight));
      this.videos.set(file, { url: own, still: await createImageBitmap(v, { resizeWidth: Math.max(1, Math.round(v.videoWidth * k)), resizeHeight: Math.max(1, Math.round(v.videoHeight * k)) }) });
    } catch {
      URL.revokeObjectURL(own);
      cannot("This page cannot play its kind. RAD Video Tools may still take it");
    } finally {
      v.removeAttribute("src");
    }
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
    for (const { v } of this.players.values()) v.pause(), v.removeAttribute("src");
    this.players.clear();
    for (const o of this.videos.values()) if (o?.url) URL.revokeObjectURL(o.url);
    this.videos = new Map();
  }
  async take(m: Extract<ToAdPage, { type: "ownPicture" | "noPicture" | "ownVideo" | "fonts" }>): Promise<void> {
    if (m.type === "ownVideo") await this.takeVideo(m.file, m.url);
    else if (m.type === "noPicture") this.pictures.set(m.file, { w: 1, h: 1, failed: m.text });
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
  /** Which file each video layer's picture is of. */
  private readonly filmed = new Map<string, string>();
  private fonts = 0;
  /** What was drawn last, ready to be drawn at another moment. A changed ad is another one. */
  private made: { ad?: Ad; scenes: Map<AdShapeId, AdScene> } = { scenes: new Map() };

  constructor(private readonly things: OwnThings) {}

  /** Draws one shape of an ad so many pixels wide. `films`: its videos are at the same moment, and play when they should; else each shows one picture of it. */
  draw(ad: Ad, shape: AdShapeId, width: number, t = lengthIn(ad, shape) / 2, films?: "still" | "play"): void {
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
    t = Math.min(t, lengthIn(ad, shape) - 0.001);
    if (ad.layers.some((l) => l.kind === "video"))
      for (const l of adIn(ad, shape).layers) {
        if (l.kind !== "video" || l.hidden || l.not?.includes(shape) || t < l.start || t > l.end) continue;
        let film = films ? this.things.film(l, `${l.id}${ad.times?.[shape] ? ` ${shape}` : ""}`, repeats(l) ? (t - l.start) % l.long : Math.min(t - l.start, l.long), films === "play") : this.things.video(l.file)?.still;
        // On its way: a picture of the middle stands in for one of another video, not for this one's last.
        if (!film && this.filmed.get(l.id) !== l.file) film = this.things.video(l.file)?.still ?? Blank;
        if (!film) continue;
        this.painter.film(l.id, film);
        this.filmed.set(l.id, film === Blank ? "" : l.file);
      }
    this.painter.draw(scene, t);
  }
}
