// An ad as it can be trusted (docs/design/ad-editor.md, AD2): its file may come from somebody else's project, or be changed by
// hand. Whatever is not as it should be takes its usual value. No imports of Node: the page makes new ads here too.

import { AdFonts, AdGroups, AdShapes, shapeSize, type Ad, type AdClip, type AdEase, type AdLayer, type AdLook, type AdMoveKind, type AdPlace, type AdShapeId, type AdTiming } from "./ads";
import type { AdScreen } from "./adScreens";
import type { Rgb } from "./inkWrite";

/** Where an ad shows. */
export interface AdWhere {
  /** The game's lists it joins. */
  groups: string[];
  /** The game's ads it takes the place of, with the shapes each has. */
  instead: { id: string; shapes: AdShapeId[] }[];
  /** The screens of the city that show only this ad. */
  screens?: AdScreen[];
}
export const everywhere = (): AdWhere => ({ groups: AdGroups.map((g) => g.id), instead: [] });
export const showsNowhere = (w: AdWhere): boolean => !w.groups.length && !w.instead.length && !w.screens?.length;

/** A picture's name in the project's source/raw/ads. */
export const isPicture = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9_]{1,40}\.(png|jpg|jpeg|bmp|tga|dds|tif|tiff)$/.test(v);
/** A video's, there too. */
export const isVideo = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9_]{1,40}\.(mp4|m4v|bk2)$/.test(v);
export const isAdId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9_]{1,40}$/.test(v);
/** The game's own records: "Adverts.Abydos". */
const isRecord = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z]\w{0,60}\.\w{1,120}$/.test(v);

const Most = 400;
type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose => (v && typeof v === "object" ? (v as Loose) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown, a: number, z: number, or: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(a, Math.min(z, v)) : or);
const words = (v: unknown, most: number, or = ""): string => (typeof v === "string" ? v.slice(0, most) : or);
const color = (v: unknown, or: Rgb): Rgb => (Array.isArray(v) && v.length >= 3 ? [num(v[0], 0, 4, 1), num(v[1], 0, 4, 1), num(v[2], 0, 4, 1)] : or);
const shapeOf = (v: unknown): AdShapeId | undefined => AdShapes.find((s) => s.id === v)?.id;
const shapesOf = (v: unknown): AdShapeId[] => AdShapes.map((s) => s.id).filter((id) => list(v).includes(id));

function place(v: unknown, or: AdPlace): AdPlace {
  const p = obj(v);
  return { x: num(p.x, -8192, 8192, or.x), y: num(p.y, -8192, 8192, or.y), w: num(p.w, 1, 8192, or.w), h: num(p.h, 1, 8192, or.h), turn: num(p.turn, -3600, 3600, 0) };
}

const Moves: Record<AdMoveKind, number> = { slide: 2, fade: 1, grow: 2, turn: 1, slant: 2, color: 3, wipe: 1, glitch: 1, light: 1, blur: 1 };
const Eases: AdEase[] = ["smooth", "linear", "in", "out", "smooth4", "in4", "out4", "overshoot", "hold"];
function clip(v: unknown, i: number): AdClip[] {
  const c = obj(v), kind = c.kind as AdMoveKind, n = Object.hasOwn(Moves, String(kind)) ? Moves[kind] : 0;
  const start = num(c.start, 0, 600, 0), end = num(c.end, 0, 600, 0);
  const value = (x: unknown) => (n === 1 ? (typeof x === "number" && Number.isFinite(x) ? num(x, -10000, 10000, 0) : undefined) : Array.isArray(x) && x.length >= n && x.slice(0, n).every((y) => typeof y === "number" && Number.isFinite(y)) ? x.slice(0, n) : undefined);
  const to = value(c.to), from = value(c.from);
  if (!n || end <= start || to === undefined) return [];
  return [{ id: words(c.id, 40) || `c${i}`, kind, to, start, end, ease: Eases.includes(c.ease as AdEase) ? c.ease : "smooth", ...(from !== undefined ? { from } : {}), ...(kind === "wipe" || kind === "light" ? { angle: num(c.angle, -360, 360, 0) } : {}) } as AdClip];
}

/** The timeline tells clips apart by their ids. */
function ownIds(clips: AdClip[]): AdClip[] {
  const out: AdClip[] = [];
  for (const c of clips) out.push(out.some((o) => o.id === c.id) ? { ...c, id: freeId([...clips, ...out], "c") } : c);
  return out;
}

function look(l: Loose): AdLook | undefined {
  switch (l.kind) {
    case "picture":
      return isPicture(l.file) ? { kind: "picture", file: l.file } : undefined;
    case "video":
      return isVideo(l.file) ? { kind: "video", file: l.file, long: num(l.long, 0.05, 600, 1) } : undefined;
    case "text": {
      const font = AdFonts.find((f) => f.path === l.font) ?? AdFonts[0], style = (font.styles as readonly string[]).includes(String(l.style)) ? String(l.style) : font.styles[0];
      return { kind: "text", text: words(l.text, 2000), font: font.path, style, size: num(l.size, 4, 1000, 60), align: l.align === "Left" || l.align === "Right" ? l.align : "Center" };
    }
    case "box":
      return { kind: "box" };
    case "gradient":
      return { kind: "gradient", to: color(l.to, [0, 0, 0]), angle: num(l.angle, -360, 360, 0) };
    default:
      return undefined;
  }
}

function timing(v: unknown, length: number): AdTiming {
  const l = obj(v), start = num(l.start, 0, length, 0);
  return { start, end: num(l.end, start, length, length), fadeIn: num(l.fadeIn, 0, length, 0), fadeOut: num(l.fadeOut, 0, length, 0), clips: ownIds(list(l.clips).slice(0, Most).flatMap(clip)) };
}

function layer(v: unknown, i: number, ad: Pick<Ad, "shape" | "length" | "times">): AdLayer[] {
  const l = obj(v), own = look(l);
  if (!own) return [];
  const [w, h] = shapeSize(ad.shape), at = place(l.place, { x: w / 2, y: h / 2, w: w / 2, h: h / 2, turn: 0 });
  const places = Object.fromEntries(Object.entries(obj(l.places)).flatMap(([s, p]) => (shapeOf(s) && s !== ad.shape ? [[s, place(p, at)]] : [])));
  const not = shapesOf(l.not), times = obj(l.own);
  const mine = Object.entries(ad.times ?? {}).flatMap(([s, t]) => (times[s] ? [[s, timing(times[s], t.length)]] : []));
  return [
    {
      ...own,
      id: isAdId(l.id) ? l.id : `l${i}`,
      name: words(l.name, 80),
      color: color(l.color, [1, 1, 1]),
      opacity: num(l.opacity, 0, 1, 1),
      place: at,
      ...(Object.keys(places).length ? { places } : {}),
      ...(not.length ? { not } : {}),
      ...(l.hidden === true ? { hidden: true } : {}),
      ...timing(l, ad.length),
      ...(mine.length ? { own: Object.fromEntries(mine) } : {}),
    } as AdLayer,
  ];
}

export function cleanAd(v: unknown): Ad {
  const a = obj(v), shapes = shapesOf(a.shapes), shape = shapeOf(a.shape) ?? shapes[0] ?? "16x9", length = num(a.length, 0.5, 120, 10);
  if (!shapes.includes(shape)) shapes.push(shape);
  const own = AdShapes.flatMap(({ id }) => {
    const t = obj(obj(a.times)[id]), long = num(t.length, 0.5, 120, 0);
    return long && id !== shape ? [[id, { length: long, loop: num(t.loop, 0, long / 2, 0) }]] : [];
  });
  const times: Ad["times"] = own.length ? Object.fromEntries(own) : undefined;
  const layers: AdLayer[] = [];
  for (const [i, l] of list(a.layers).slice(0, Most).entries()) for (const x of layer(l, i, { shape, length, times })) layers.push(layers.some((o) => o.id === x.id) ? { ...x, id: freeId(layers, "l") } : x);
  return { version: 1, name: words(a.name, 80) || "Ad", length, loop: num(a.loop, 0, length / 2, 0), ...(times ? { times } : {}), shape, shapes: AdShapes.map((s) => s.id).filter((s) => shapes.includes(s)), background: color(a.background, [0, 0, 0]), light: color(a.light, [1, 1, 1]), layers };
}

export function cleanWhere(v: unknown): AdWhere {
  const w = obj(v), instead = new Map<string, AdShapeId[]>();
  for (const x of list(w.instead).slice(0, 400)) {
    const { id, shapes } = obj(x), own = shapesOf(shapes);
    if (isRecord(id) && own.length) instead.set(id, own);
  }
  const screens: AdScreen[] = [];
  for (const s of list(w.screens).slice(0, 200).map(screen)) if (s && !screens.some((o) => o.sector === s.sector && o.entry === s.entry)) screens.push(s);
  return { groups: AdGroups.map((g) => g.id).filter((g) => list(w.groups).includes(g)), instead: [...instead].map(([id, shapes]) => ({ id, shapes })), ...(screens.length ? { screens } : {}) };
}
function screen(v: unknown): AdScreen | undefined {
  const s = obj(v), shape = shapeOf(s.shape), at = list(s.at).filter((n): n is number => typeof n === "number" && Number.isFinite(n));
  if (typeof s.sector !== "string" || !/^[\w\\+-]{1,240}\.streamingsector$/i.test(s.sector) || !Number.isInteger(s.entry) || !shape || at.length !== 3) return undefined;
  if (s.kind !== "worldAdvertisementNode" && s.kind !== "worldEntityNode") return undefined;
  return { sector: s.sector.toLowerCase(), entry: s.entry as number, kind: s.kind, shape, name: words(s.name, 120).replace(/[^\w -]/g, "") || "screen", at: at as AdScreen["at"] };
}

/** An id no layer has yet. */
export function freeId(layers: readonly { id: string }[], start: string): string {
  for (let i = 1; ; i++) if (!layers.some((l) => l.id === `${start}${i}`)) return `${start}${i}`;
}

/** A new ad: nothing in it, every shape, a dark ground. */
export const newAd = (name: string): Ad => cleanAd({ name, shape: "16x9", shapes: AdShapes.map((s) => s.id), background: [0.02, 0.03, 0.08], light: [1, 1, 1], layers: [] });
