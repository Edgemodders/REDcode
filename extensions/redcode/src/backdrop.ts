// The picture behind the game's pause screens (docs/design/theme-editor.md, TH1), painted from a few settings: a gradient or
// a picture of the modder's, the game's faint lines over it, darker edges. The page's preview and the files for the game
// come from this one painter, so what is seen is what is written. No imports: the page's bundle takes this too.

/** Red, green, blue from 0 to 1, as a color picker has them. */
export type Rgb = [number, number, number];

export interface BackdropPicture {
  /** Its file in source/raw/theme. */
  file: string;
  /** What the modder's own file was called. */
  name: string;
  /** Where its middle stands in the frame, 0 to 1 each way. */
  x: number;
  y: number;
  /** 1 just fills the frame. */
  scale: number;
  darker: number;
  blur: number;
}

export interface Backdrop {
  kind: "game" | "gradient" | "picture";
  shape: "straight" | "round";
  /** Two to five, by where they stand on the line. */
  stops: { at: number; color: Rgb }[];
  /** The line's two ends in the frame, 0 to 1 each way. A round one starts at the first and ends at the second. */
  from: [number, number];
  to: [number, number];
  picture?: BackdropPicture;
  /** The game's faint lines: 0 none, 1 as strong as in the game, up to 2. */
  lines: number;
  /** How much darker the edges are than the middle, on top of what the game does itself. */
  edges: number;
}

export interface Pixels {
  width: number;
  height: number;
  /** Four bytes a pixel, rows top to bottom. */
  data: Uint8Array | Uint8ClampedArray;
}

export const MaxStops = 5;
const clamp = (n: number, a = 0, b = 1): number => (n < a ? a : n > b ? b : n);

// --- the gradient -------------------------------------------------------------------------------------------------

const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const display = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
/** OKLab, in which a blend between two colors keeps clear of the muddy middle. */
function toLab([r, g, b]: Rgb): Rgb {
  const R = linear(r), G = linear(g), B = linear(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromLab([L, a, b]: Rgb): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => clamp(display(Math.max(0, v)))) as Rgb;
}

const Steps = 1024;
/** The gradient's colors along its line, 0 to 255, three to a step. */
function ramp(stops: Backdrop["stops"]): Float32Array {
  const list = [...stops].sort((a, b) => a.at - b.at).map((s) => ({ at: s.at, lab: toLab(s.color), color: s.color })), out = new Float32Array(Steps * 3);
  for (let i = 0; i < Steps; i++) {
    const t = i / (Steps - 1), hi = list.findIndex((s) => s.at > t);
    const a = hi < 0 ? list[list.length - 1]! : list[Math.max(0, hi - 1)]!, b = hi < 0 ? a : list[hi]!;
    const k = b.at > a.at ? clamp((t - a.at) / (b.at - a.at)) : 0;
    const c = k === 0 ? a.color : fromLab([0, 1, 2].map((j) => a.lab[j]! + (b.lab[j]! - a.lab[j]!) * k) as Rgb);
    for (let j = 0; j < 3; j++) out[i * 3 + j] = c[j]! * 255;
  }
  return out;
}

// --- small tools --------------------------------------------------------------------------------------------------

/** Smaller, each new pixel the average of the ones it stands for. */
export function shrink(p: Pixels, width: number, height: number): Pixels {
  if (width >= p.width && height >= p.height) return p;
  const w = Math.min(width, p.width), h = Math.min(height, p.height), out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * p.height) / h), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * p.height) / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * p.width) / w), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * p.width) / w));
      let r = 0, g = 0, b = 0, a = 0;
      for (let v = y0; v < y1; v++)
        for (let u = x0, i = (v * p.width + x0) * 4; u < x1; u++, i += 4) {
          const k = p.data[i + 3]!;
          r += p.data[i]! * k;
          g += p.data[i + 1]! * k;
          b += p.data[i + 2]! * k;
          a += k;
        }
      const o = (y * w + x) * 4;
      if (a) {
        out[o] = Math.round(r / a);
        out[o + 1] = Math.round(g / a);
        out[o + 2] = Math.round(b / a);
        out[o + 3] = Math.round(a / ((y1 - y0) * (x1 - x0)));
      }
    }
  }
  return { width: w, height: h, data: out };
}

/** The size that fits inside a box, never larger than it was. */
export function fit(width: number, height: number, w: number, h: number): [number, number] {
  const k = Math.min(1, w / width, h / height);
  return [Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k))];
}

/** Blurs a plane with `n` values a pixel, as three box blurs; the border repeats. */
function blur(plane: Float32Array, w: number, h: number, n: number, radius: number): void {
  const r = Math.min(Math.round(radius), Math.max(w, h) - 1);
  if (r < 1) return;
  const line = new Float32Array(Math.max(w, h));
  const pass = (count: number, start: (i: number) => number, step: number, length: number) => {
    for (let i = 0; i < count; i++) {
      const at = start(i);
      let sum = 0;
      for (let k = 0; k < length; k++) line[k] = plane[at + k * step]!;
      for (let k = -r; k <= r; k++) sum += line[clamp(k, 0, length - 1)]!;
      for (let k = 0; k < length; k++) {
        plane[at + k * step] = sum / (2 * r + 1);
        sum += line[Math.min(length - 1, k + r + 1)]! - line[Math.max(0, k - r)]!;
      }
    }
  };
  for (let i = 0; i < 3; i++) {
    pass(h * n, (j) => Math.floor(j / n) * w * n + (j % n), n, w);
    pass(w * n, (j) => j, w * n, h);
  }
}

/** The game's faint lines: how much each pixel of its own picture is lighter or darker than those around it. */
export function linesOf(game: Pixels): Float32Array {
  const n = game.width * game.height, light = new Float32Array(n);
  for (let i = 0; i < n; i++) light[i] = 0.2126 * game.data[i * 4]! + 0.7152 * game.data[i * 4 + 1]! + 0.0722 * game.data[i * 4 + 2]!;
  const soft = light.slice();
  blur(soft, game.width, game.height, 1, game.width / 100);
  for (let i = 0; i < n; i++) light[i]! -= soft[i]!;
  return light;
}

// --- the picture --------------------------------------------------------------------------------------------------

/** Lays the modder's picture over the plane. See-through parts, and where it does not reach, keep the gradient. */
function layPicture(plane: Float32Array, w: number, h: number, p: BackdropPicture, picture: Pixels): void {
  const cover = Math.max(w / picture.width, h / picture.height) * p.scale, tw = picture.width * cover, th = picture.height * cover;
  // Made smaller first, or a large picture would flicker into dots.
  const src = cover < 1 ? shrink(picture, Math.max(1, Math.round(tw)), Math.max(1, Math.round(th))) : picture;
  const left = p.x * w - tw / 2, top = p.y * h - th / 2, sx = src.width / tw, sy = src.height / th, d = src.data;
  for (let y = Math.max(0, Math.floor(top)); y < Math.min(h, Math.ceil(top + th)); y++) {
    const fy = clamp((y + 0.5 - top) * sy - 0.5, 0, src.height - 1), y0 = Math.floor(fy), y1 = Math.min(y0 + 1, src.height - 1), ty = fy - y0;
    for (let x = Math.max(0, Math.floor(left)); x < Math.min(w, Math.ceil(left + tw)); x++) {
      const fx = clamp((x + 0.5 - left) * sx - 0.5, 0, src.width - 1), x0 = Math.floor(fx), x1 = Math.min(x0 + 1, src.width - 1), tx = fx - x0;
      const a = (y0 * src.width + x0) * 4, b = (y0 * src.width + x1) * 4, c = (y1 * src.width + x0) * 4, e = (y1 * src.width + x1) * 4;
      const at = (k: number) => {
        const up = d[a + k]! + (d[b + k]! - d[a + k]!) * tx, down = d[c + k]! + (d[e + k]! - d[c + k]!) * tx;
        return up + (down - up) * ty;
      };
      const seen = at(3) / 255, o = (y * w + x) * 3;
      if (!seen) continue;
      for (let k = 0; k < 3; k++) plane[o + k] = plane[o + k]! + (at(k) * (1 - p.darker) - plane[o + k]!) * seen;
    }
  }
}

/** A number from -0.5 to 0.5 for a pixel, the same each time: it hides the steps a dark gradient has in 8 bits. */
function grain(i: number): number {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5;
}

export interface PaintFrom {
  /** The game's own picture, for its lines and for "game". Any size: it is taken at the same places. */
  game?: Pixels;
  /** `linesOf(game)`, when the caller has it already. */
  lines?: Float32Array;
  picture?: Pixels;
  /** How bright, for the perk screen's copy, which the game keeps darker. */
  bright?: number;
}

/** The whole picture at a size. */
export function paintBackdrop(b: Backdrop, width: number, height: number, from: PaintFrom = {}): Pixels {
  const n = width * height, plane = new Float32Array(n * 3), out = new Uint8Array(n * 4), bright = from.bright ?? 1, game = from.game;
  const beside = (g: Pixels, x: number, y: number) => Math.min(g.height - 1, Math.floor(((y + 0.5) * g.height) / height)) * g.width + Math.min(g.width - 1, Math.floor(((x + 0.5) * g.width) / width));
  if (b.kind === "game") {
    if (game) for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) for (let k = 0, g = beside(game, x, y) * 4; k < 3; k++) plane[i * 3 + k] = game.data[g + k]!;
  } else {
    // Measured in pixels of a 16 by 9 frame, so a round gradient is round.
    const colors = ramp(b.stops), ax = b.from[0] * width, ay = b.from[1] * height, dx = b.to[0] * width - ax, dy = b.to[1] * height - ay, long = dx * dx + dy * dy || 1, reach = Math.sqrt(long);
    for (let y = 0, i = 0; y < height; y++)
      for (let x = 0; x < width; x++, i += 3) {
        const u = x + 0.5 - ax, v = y + 0.5 - ay, t = b.shape === "round" ? Math.sqrt(u * u + v * v) / reach : (u * dx + v * dy) / long;
        const s = Math.round(clamp(t) * (Steps - 1)) * 3;
        plane[i] = colors[s]!;
        plane[i + 1] = colors[s + 1]!;
        plane[i + 2] = colors[s + 2]!;
      }
    if (b.kind === "picture" && b.picture && from.picture) {
      layPicture(plane, width, height, b.picture, from.picture);
      blur(plane, width, height, 3, b.picture.blur * width * 0.03);
    }
  }
  const lines = b.kind !== "game" && b.lines > 0 && game ? (from.lines ?? linesOf(game)) : undefined;
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i++) {
      let r = plane[i * 3]!, g = plane[i * 3 + 1]!, v = plane[i * 3 + 2]!;
      if (lines) {
        // A line takes the color of what it lies on, so the game's red ones do not stay red on a green theme.
        const d = lines[beside(game!, x, y)]! * b.lines, most = Math.max(r, g, v, 1);
        r += d * (0.4 + (0.6 * r) / most);
        g += d * (0.4 + (0.6 * g) / most);
        v += d * (0.4 + (0.6 * v) / most);
      }
      let k = bright;
      if (b.edges > 0) {
        const u = ((x + 0.5) / width) * 2 - 1, w = ((y + 0.5) / height) * 2 - 1, t = clamp((Math.sqrt((u * u + w * w) / 2) - 0.35) / 0.65);
        k *= 1 - b.edges * t * t * (3 - 2 * t);
      }
      const n = b.kind === "game" ? 0 : grain(i);
      out[i * 4] = clamp(Math.round(r * k + n), 0, 255);
      out[i * 4 + 1] = clamp(Math.round(g * k + n), 0, 255);
      out[i * 4 + 2] = clamp(Math.round(v * k + n), 0, 255);
      out[i * 4 + 3] = 255;
    }
  return { width, height, data: out };
}

/** How light a picture is as a whole, 0 to 1. The game's own is about 0.06. */
export function lightness(p: Pixels): number {
  let sum = 0, n = 0;
  for (let i = 0; i < p.data.length; i += 28, n++) sum += 0.2126 * p.data[i]! + 0.7152 * p.data[i + 1]! + 0.0722 * p.data[i + 2]!;
  return n ? sum / n / 255 : 0;
}

/** Puts a picture into another at a place, and repeats its border `edge` pixels further, for a part of an atlas. */
export function putInto(sheet: Pixels, part: Pixels, left: number, top: number, edge = 1): void {
  for (let y = -edge; y < part.height + edge; y++) {
    const v = top + y;
    if (v < 0 || v >= sheet.height) continue;
    for (let x = -edge; x < part.width + edge; x++) {
      const u = left + x;
      if (u < 0 || u >= sheet.width) continue;
      const a = (clamp(y, 0, part.height - 1) * part.width + clamp(x, 0, part.width - 1)) * 4, o = (v * sheet.width + u) * 4;
      for (let k = 0; k < 4; k++) sheet.data[o + k] = part.data[a + k]!;
    }
  }
}

/**
 * Readies a sheet read from the game to be imported again. The game keeps a color already multiplied by its opacity, and
 * the import multiplies too, in linear light: this takes that second one back, so the sheet comes out as it was.
 */
export function straighten(p: Pixels): void {
  for (let i = 0; i < p.data.length; i += 4) {
    const a = p.data[i + 3]!;
    if (a > 0 && a < 255) for (let k = 0; k < 3; k++) p.data[i + k] = Math.min(255, Math.round(display(linear(p.data[i + k]! / 255) / (a / 255)) * 255));
  }
}

// --- the settings -------------------------------------------------------------------------------------------------

const hex = (h: string): Rgb => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;
const ready = (id: string, name: string, colors: string[], more: Partial<Backdrop> = {}) => ({ id, name, backdrop: { ...blank(), stops: colors.map((c, i) => ({ at: i / (colors.length - 1), color: hex(c) })), ...more } });
const blank = (): Backdrop => ({ kind: "gradient", shape: "straight", stops: [{ at: 0, color: hex("3a1218") }, { at: 1, color: hex("050810") }], from: [0.15, 0], to: [0.85, 1], lines: 1, edges: 0 });

/** Ready ones to start from, of our own. As dark as the game's own, since the menus' text is light. */
export const Backdrops: readonly { id: string; name: string; backdrop: Backdrop }[] = [
  ready("harbor", "Harbor", ["0b3a4a", "071a2b", "03060d"]),
  ready("violet", "Violet", ["3b1450", "1a1038", "05050f"]),
  ready("moss", "Moss", ["173a22", "0c1f1b", "040807"]),
  ready("ember", "Ember", ["4a2408", "24100c", "080405"]),
  ready("steel", "Steel", ["2b3138", "15181d", "07080a"]),
  ready("dawn", "Dawn", ["41203a", "2a1a3e", "0a1430", "03060d"], { from: [0.5, 0], to: [0.5, 1] }),
  ready("lamp", "Lamp", ["33303f", "14131f", "050509"], { shape: "round", from: [0.5, 0.4], to: [1, 0.9] }),
];

export const gameBackdrop = (): Backdrop => ({ ...blank(), kind: "game" });

/** Settings as they can be trusted: a theme may come from somebody else. */
export function cleanBackdrop(v: unknown): Backdrop {
  const b = (v && typeof v === "object" ? v : {}) as Partial<Backdrop>, base = blank();
  const num = (n: unknown, a: number, z: number, or: number): number => (typeof n === "number" && Number.isFinite(n) ? clamp(n, a, z) : or);
  const spot = (p: unknown, or: [number, number]): [number, number] => (Array.isArray(p) ? [num(p[0], -1, 2, or[0]), num(p[1], -1, 2, or[1])] : or);
  const stops = (Array.isArray(b.stops) ? b.stops : [])
    .filter((s) => s && Array.isArray(s.color) && s.color.length >= 3)
    .slice(0, MaxStops)
    .map((s) => ({ at: num(s.at, 0, 1, 0), color: s.color.slice(0, 3).map((c) => num(c, 0, 1, 0)) as Rgb }))
    .sort((x, y) => x.at - y.at);
  const p = b.picture as Partial<BackdropPicture> | undefined;
  const picture = p && typeof p.file === "string" && /^[a-z0-9_]{1,40}\.(png|jpg|jpeg|bmp|tga|dds|tif|tiff)$/.test(p.file) ? { file: p.file, name: String(p.name ?? p.file).slice(0, 120), x: num(p.x, -2, 3, 0.5), y: num(p.y, -2, 3, 0.5), scale: num(p.scale, 0.05, 8, 1), darker: num(p.darker, 0, 1, 0), blur: num(p.blur, 0, 1, 0) } : undefined;
  const kind = b.kind === "gradient" || (b.kind === "picture" && picture) ? b.kind : "game";
  return { kind, shape: b.shape === "round" ? "round" : "straight", stops: stops.length >= 2 ? stops : base.stops, from: spot(b.from, base.from), to: spot(b.to, base.to), ...(picture ? { picture } : {}), lines: num(b.lines, 0, 2, 1), edges: num(b.edges, 0, 1, 0) };
}
