// Makes the pictures for a copy of one of the game's ads (src/adCopy.ts, docs/design/ad-editor.md, AD3b): a part cut out of
// the game's sheets, or what the editor has no layer for, such as a circle or a gradient that fades away, each cut by the
// masks that lay over it. Pixels in, pixels out: src/themePaint.ts reads and writes the files. No imports of Node.

import type { AdCut } from "./adTypes";
import type { Pixels } from "./backdrop";
import type { InkPart } from "./inkTypes";

/** A part of a sheet, with the file its sheet is in. */
export type CutSource = InkPart & { from: string };
export interface CutJob {
  cut: AdCut;
  /** By the names the cut has for them. */
  parts: Record<string, CutSource>;
  to: string;
}

type Texel = [number, number, number, number];
const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const display = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));

/** A point of a part, 0 to 1 over it, between its pixels. A clear pixel's color does not count. */
function sample(p: Pixels, part: InkPart, u: number, v: number): Texel {
  const x = Math.max(0, Math.min(part.w - 1, u * part.w - 0.5)), y = Math.max(0, Math.min(part.h - 1, v * part.h - 0.5)), x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  let r = 0, g = 0, b = 0, a = 0;
  for (const [dx, dy, k] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]] as const) {
    if (!k) continue;
    const i = 4 * ((Math.min(p.height - 1, Math.round(part.y) + Math.min(part.h - 1, y0 + dy)) | 0) * p.width + (Math.min(p.width - 1, Math.round(part.x) + Math.min(part.w - 1, x0 + dx)) | 0)), ka = k * p.data[i + 3]!;
    r += ka * p.data[i]!;
    g += ka * p.data[i + 1]!;
    b += ka * p.data[i + 2]!;
    a += ka;
  }
  return a > 0 ? [r / a / 255, g / a / 255, b / a / 255, a / 255] : [0, 0, 0, 0];
}

/** Where along a part a point of its box lies, when its borders keep their size: `side` pixels of `own` at each end. */
function sliced(u: number, box: number, own: number, first: number, last: number): number {
  const k = Math.min(1, box / (first + last || 1)), x = u * box, a = first * k, z = box - last * k;
  if (x < a) return x / k / own;
  if (x > z) return (own - (box - x) / k) / own;
  return (first + ((x - a) / Math.max(1e-6, z - a)) * (own - first - last)) / own;
}

/** How much of a square of `size` around a point of the box is in the shape, looked at in sixteen places. */
const covered = (u: number, v: number, w: number, h: number, inside: (u: number, v: number) => boolean): number => {
  let n = 0;
  for (let i = 0; i < 16; i++) if (inside(u + ((i % 4) - 1.5) / 4 / w, v + ((i >> 2) - 1.5) / 4 / h)) n++;
  return n / 16;
};
/** As the game fills one: from its first corner, so a corner that turns in fills all the same. */
function inFan(points: readonly [number, number][], u: number, v: number): boolean {
  const side = (a: readonly [number, number], b: readonly [number, number]) => (b[0] - a[0]) * (v - a[1]) - (b[1] - a[1]) * (u - a[0]);
  for (let i = 1; i + 1 < points.length; i++) {
    const a = side(points[0]!, points[i]!), b = side(points[i]!, points[i + 1]!), c = side(points[i + 1]!, points[0]!);
    if ((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) return true;
  }
  return false;
}

/** Draws one. `sheet` gives a sheet's pixels by its file. */
export function drawCut({ cut, parts }: Pick<CutJob, "cut" | "parts">, sheet: (file: string) => Pixels): Pixels {
  const { w, h, draw } = cut, out: Pixels = { width: w, height: h, data: new Uint8Array(w * h * 4) };
  const need = (name: string): { part: CutSource; pixels: Pixels } => {
    const part = parts[name];
    if (!part) throw new Error(`The ad has no part ${name}.`);
    return { part, pixels: sheet(part.from) };
  };
  let point: (u: number, v: number) => Texel;
  switch (draw.what) {
    case "part": {
      const { part, pixels } = need(draw.part), s = draw.box ? part.slice : undefined, [bw, bh] = draw.box ?? [w, h];
      point = s ? (u, v) => sample(pixels, part, sliced(u, bw, part.w, s.left, s.right), sliced(v, bh, part.h, s.top, s.bottom)) : (u, v) => sample(pixels, part, u, v);
      break;
    }
    case "full":
      point = () => [1, 1, 1, 1];
      break;
    case "gradient": {
      const a = (draw.angle * Math.PI) / 180, dx = Math.sin(a), dy = Math.cos(a), wide = Math.abs(dx) + Math.abs(dy), from = draw.from, to = draw.to;
      const mixed = (k: 0 | 1 | 2, t: number) => display(Math.max(0, Math.min(1, linear(from[k]) + (linear(to[k]) - linear(from[k])) * t)));
      point = (u, v) => {
        const x = u - 0.5, y = v - 0.5, t = Math.max(0, Math.min(1, draw.round ? 2 * Math.max(Math.abs(x), Math.abs(y)) : (x * dx + y * dy) / wide + 0.5));
        return [mixed(0, t), mixed(1, t), mixed(2, t), from[3] + (to[3] - from[3]) * t];
      };
      break;
    }
    case "circle":
      point = (u, v) => [1, 1, 1, covered(u, v, w, h, (x, y) => (x - 0.5) ** 2 + (y - 0.5) ** 2 <= 0.25)];
      break;
    case "shape":
      point = (u, v) => [1, 1, 1, covered(u, v, w, h, (x, y) => inFan(draw.points, x, y))];
      break;
    case "border": {
      const tx = draw.thickness / draw.box[0], ty = draw.thickness / draw.box[1];
      point = (u, v) => [1, 1, 1, covered(u, v, w, h, (x, y) => x < tx || x > 1 - tx || y < ty || y > 1 - ty)];
      break;
    }
  }
  const masks = (cut.masks ?? []).map((m) => ({ ...m, ...(m.part ? { with: need(m.part) } : {}) }));
  const left = (u: number, v: number): number => {
    let a = 1;
    for (const m of masks) {
      const t = m.to, x = t[0] * u + t[2] * v + t[4], y = t[1] * u + t[3] * v + t[5];
      // Half a pixel's softness at the mask's edge.
      const soft = (n: number, by: number) => Math.max(0, Math.min(1, Math.min(n, 1 - n) / Math.max(by, 1e-6) + 0.5));
      const inside = soft(x, Math.abs(t[0]) / w + Math.abs(t[2]) / h) * soft(y, Math.abs(t[1]) / w + Math.abs(t[3]) / h);
      const own = inside * (m.with && inside ? sample(m.with.pixels, m.with.part, x, y)[3] : 1);
      a *= m.invert ? 1 - own : own;
    }
    return a;
  };
  const [fx, fy] = cut.flip ?? [false, false];
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      const u = (x + 0.5) / w, v = (y + 0.5) / h, c = point(fx ? 1 - u : u, fy ? 1 - v : v);
      out.data[i] = byte(c[0]);
      out.data[i + 1] = byte(c[1]);
      out.data[i + 2] = byte(c[2]);
      out.data[i + 3] = byte(masks.length ? c[3] * left(u, v) : c[3]);
    }
  return out;
}

const Most = 400;
const num = (v: unknown, a: number, z: number, or: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(a, Math.min(z, v)) : or);
const nums = (v: unknown, n: number, a: number, z: number): number[] | undefined => (Array.isArray(v) && v.length === n && v.every((x) => typeof x === "number" && Number.isFinite(x)) ? v.map((x) => num(x, a, z, 0)) : undefined);
/** The cuts a page asks for, as they can be trusted: named as pictures, of sizes that fit, from parts that are there. */
export function cleanCuts(v: unknown, isPicture: (v: unknown) => boolean, has: (part: string) => boolean): AdCut[] {
  return (Array.isArray(v) ? v : []).slice(0, Most).flatMap((x: unknown): AdCut[] => {
    const c = (x && typeof x === "object" ? x : {}) as Partial<AdCut>, d = (c.draw ?? {}) as Record<string, unknown>;
    if (!isPicture(c.file) || !String(c.file).endsWith(".png")) return [];
    const draw = ((): AdCut["draw"] | undefined => {
      const box = nums(d.box, 2, 1, 8192) as [number, number] | undefined;
      switch (d.what) {
        case "part":
          return typeof d.part === "string" && has(d.part) ? { what: "part", part: d.part, ...(box ? { box } : {}) } : undefined;
        case "full":
        case "circle":
          return { what: d.what };
        case "gradient": {
          const from = nums(d.from, 4, 0, 16), to = nums(d.to, 4, 0, 16);
          return from && to ? { what: "gradient", from: from as Texel, to: to as Texel, angle: num(d.angle, -3600, 3600, 0), ...(d.round ? { round: true as const } : {}) } : undefined;
        }
        case "shape": {
          const points = (Array.isArray(d.points) ? d.points : []).slice(0, 64).flatMap((p) => (nums(p, 2, -16, 16) ? [p as [number, number]] : []));
          return points.length > 2 ? { what: "shape", points } : undefined;
        }
        case "border":
          return box ? { what: "border", thickness: num(d.thickness, 0, 8192, 1), box } : undefined;
        default:
          return undefined;
      }
    })();
    if (!draw) return [];
    const masks = (Array.isArray(c.masks) ? c.masks : []).slice(0, 8).flatMap((m) => {
      const to = nums(m?.to, 6, -1e4, 1e4);
      return to && (m.part === undefined || has(m.part)) ? [{ to: to as unknown as NonNullable<AdCut["masks"]>[number]["to"], ...(m.part ? { part: m.part } : {}), ...(m.invert ? { invert: true as const } : {}) }] : [];
    });
    return [{ file: c.file!, w: Math.round(num(c.w, 1, 4096, 1)), h: Math.round(num(c.h, 1, 4096, 1)), draw, ...(Array.isArray(c.flip) ? { flip: [!!c.flip[0], !!c.flip[1]] as [boolean, boolean] } : {}), ...(masks.length ? { masks } : {}) }];
  });
}
