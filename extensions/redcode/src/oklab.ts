// OKLab, a way to write a color in which equal steps look equal: for blends that keep clear of the muddy middle, and for
// moving one color as another was moved. Colors are red, green and blue as a screen shows them, 0 to 1. No imports.

/** Red, green, blue from 0 to 1, as a color picker has them. */
export type Rgb = [number, number, number];
/** Lightness, then green to red, then blue to yellow. */
export type Lab = [number, number, number];

export const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const display = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

export function toLab([r, g, b]: Rgb): Lab {
  const R = linear(r), G = linear(g), B = linear(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
/** In linear light, and past 0 to 1 when no screen can show it. */
function toLight([L, a, b]: Lab): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
const shown = (v: number): number => Math.max(0, Math.min(1, display(Math.max(0, v))));
/** Each channel is cut off where the screen ends. */
export const fromLab = (lab: Lab): Rgb => toLight(lab).map(shown) as Rgb;
/** The nearest color of the same lightness and hue that a screen can show: it loses strength, not its hue. */
export function fitLab([L, a, b]: Lab): Rgb {
  const light = Math.max(0, Math.min(1, L)), fits = (k: number) => toLight([light, a * k, b * k]).every((v) => v > -0.0005 && v < 1.0005);
  if (fits(1)) return fromLab([light, a, b]);
  let low = 0, high = 1;
  for (let i = 0; i < 18; i++) {
    const k = (low + high) / 2;
    if (fits(k)) low = k;
    else high = k;
  }
  return fromLab([light, a * low, b * low]);
}

/** How far two colors stand apart for reading, 1 to 21, as the web's rules count it. */
export function contrast(a: Rgb, b: Rgb): number {
  const light = ([r, g, v]: Rgb) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(v) + 0.05, [x, y] = [light(a), light(b)];
  return Math.max(x, y) / Math.min(x, y);
}
