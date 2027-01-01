// The fonts of the game's menus and HUD in a theme (docs/design/theme-editor.md, TH3b): which of the game's font files a
// font of the modder's takes the place of, and how large its text is. The page and the host both use it: no imports of Node.

import type { FontFile } from "./fontFile";

export type FontId = "main" | "code" | "headings" | "orbitron" | "industry" | "digital";
/** A font of the modder's: its file in source/raw/theme, and what it is called. */
export interface FontPick {
  file: string;
  name: string;
}
export interface FamilyFont {
  /** 1: as large as the font has it. */
  size: number;
  /** By the game's name for the weight. One that is not here keeps the game's. */
  files: Record<string, FontPick>;
}
export type ThemeFonts = Partial<Record<FontId, FamilyFont>>;

interface GameStyle {
  style: string;
  /** Its file, from the fonts' folder. */
  at: string;
  weight: number;
  italic?: true;
}
export interface GameFamily {
  id: FontId;
  label: string;
  tip: string;
  /** The game's font. */
  name: string;
  /** Its family file, from the fonts' folder. */
  family: string;
  /** The weight that stands for it: what most of its text has. */
  usual: string;
  /** How wide `Sample` is in it, in text sizes. */
  wide: number;
  styles: readonly GameStyle[];
  /** The same font with Russian and Ukrainian letters, a family of its own in the game. */
  cyrillic?: readonly GameStyle[];
}

const Folder = "base\\gameplay\\gui\\fonts\\";
/** What fonts are measured by: words as they stand in the game's menus. */
export const Sample = "CONTINUE Save Game 48,250 Weapons Inventory Talk to the driver";

/** Read from game 2.5: the families, their files, and how wide each is. */
export const Families: readonly GameFamily[] = [
  {
    id: "main",
    label: "Main",
    tip: "Nearly everything a player reads: menus, quests, subtitles, items",
    name: "Rajdhani",
    family: "raj\\raj.inkfontfamily",
    usual: "Medium",
    wide: 26.96,
    styles: [
      { style: "Regular", at: "raj\\rajdhani-regular.fnt", weight: 400 },
      { style: "Medium", at: "raj\\raj-medium.fnt", weight: 500 },
      { style: "Semi-Bold", at: "raj\\raj-semibold.fnt", weight: 600 },
      { style: "Bold", at: "raj\\raj-bold.fnt", weight: 700 },
    ],
    cyrillic: [
      { style: "Medium", at: "foreign\\russian\\rajdhani_medium_neu.fnt", weight: 500 },
      { style: "Semi-Bold", at: "foreign\\russian\\rajdhani-semibold_ru_v4.fnt", weight: 600 },
    ],
  },
  {
    id: "code",
    label: "Code",
    tip: "The small lines like code that decorate the screens",
    name: "Arame",
    family: "arame\\arame.inkfontfamily",
    usual: "Regular",
    wide: 37.2,
    styles: [
      { style: "Regular", at: "arame\\regular\\arame-mono-regular.fnt", weight: 400 },
      { style: "Bold", at: "arame\\bold\\arame-mono-bold.fnt", weight: 700 },
    ],
  },
  {
    id: "headings",
    label: "Headings",
    tip: "Some headings",
    name: "Blender Pro",
    family: "blender\\blender.inkfontfamily",
    usual: "Book",
    wide: 26.23,
    styles: [
      { style: "Book", at: "blender\\book\\blenderpro-book.fnt", weight: 400 },
      { style: "Book Italic", at: "blender\\book_italic\\blenderpro-bookitalic.fnt", weight: 400, italic: true },
      { style: "Bold", at: "blender\\bold\\blenderpro-bold.fnt", weight: 700 },
      { style: "Bold Italic", at: "blender\\bold_italic\\blenderpro-bolditalic.fnt", weight: 700, italic: true },
    ],
  },
  {
    id: "orbitron",
    label: "Orbitron",
    tip: "Single places, and many of the city's ads",
    name: "Orbitron",
    family: "orbitron\\orbitron.inkfontfamily",
    usual: "Medium",
    wide: 38.29,
    styles: [
      { style: "Regular", at: "orbitron\\orbitron-regular.fnt", weight: 400 },
      { style: "Medium", at: "orbitron\\orbitron-medium.fnt", weight: 500 },
      { style: "Bold", at: "orbitron\\orbitron-bold.fnt", weight: 700 },
      { style: "Black", at: "orbitron\\orbitron-black.fnt", weight: 900 },
    ],
  },
  { id: "industry", label: "Industry", tip: "Single places", name: "Industry", family: "industry\\industry.inkfontfamily", usual: "Demi", wide: 30.89, styles: [{ style: "Demi", at: "industry\\industry_demi.fnt", weight: 600 }] },
  { id: "digital", label: "Digital Readout", tip: "Single places: clocks and counters", name: "Digital Readout", family: "digital_readout\\digitalreadout.inkfontfamily", usual: "Regular", wide: 26.96, styles: [{ style: "Regular", at: "digital_readout\\digitalreadoutupright.fnt", weight: 400 }] },
];
export const familyFile = (f: GameFamily): string => Folder + f.family;
/** Which of them a text's family file is. */
export const familyOf = (path: string | undefined): GameFamily | undefined => Families.find((f) => familyFile(f) === path);

export const [SmallestSize, LargestSize] = [0.5, 2];
export const FontTypes = ["ttf", "otf"];
const near = (n: unknown, a: number, z: number, or: number): number => (typeof n === "number" && Number.isFinite(n) ? Math.max(a, Math.min(z, n)) : or);
const round = (n: number): number => Math.round(n * 100) / 100;

export const hasFonts = (fonts: ThemeFonts): boolean => Families.some((f) => fonts[f.id]);
/** One family's font with a change, and nothing kept of one that is the game's again. */
export function withFont(fonts: ThemeFonts, id: FontId, make: (f: FamilyFont) => FamilyFont): ThemeFonts {
  return cleanFonts({ ...fonts, [id]: make(fonts[id] ?? { size: 1, files: {} }) });
}

/** The fonts of a theme from anywhere, as they can be trusted: a file is one of its own in the project. */
export function cleanFonts(from: unknown): ThemeFonts {
  const out: ThemeFonts = {}, all = (from && typeof from === "object" ? from : {}) as Record<string, Partial<FamilyFont> | undefined>;
  for (const f of Families) {
    const one = Object.hasOwn(all, f.id) ? all[f.id] : undefined, files: Record<string, FontPick> = {};
    if (!one || typeof one !== "object") continue;
    for (const { style } of f.styles) {
      const p = one.files && typeof one.files === "object" && Object.hasOwn(one.files, style) ? one.files[style] : undefined;
      if (p && typeof p.file === "string" && /^[a-z0-9_]{1,40}\.(ttf|otf)$/.test(p.file)) files[style] = { file: p.file, name: String(p.name ?? p.file).slice(0, 80) };
    }
    const size = round(near(one.size, SmallestSize, LargestSize, 1));
    if (size !== 1 || Object.keys(files).length) out[f.id] = { size, files };
  }
  return out;
}

/** Which of the chosen fonts goes to each of the game's weights: the one nearest to it, upright for upright. */
export function shareOut(family: GameFamily, chosen: readonly { pick: FontPick; font: Pick<FontFile, "weight" | "italic"> }[]): Record<string, FontPick> {
  const out: Record<string, FontPick> = {};
  for (const s of family.styles) {
    const far = (c: (typeof chosen)[number]) => Math.abs(c.font.weight - s.weight) + (c.font.italic === !!s.italic ? 0 : 1000);
    const best = [...chosen].sort((a, b) => far(a) - far(b) || a.font.weight - b.font.weight)[0];
    if (best) out[s.style] = best.pick;
  }
  return out;
}
/** The size at which a font's text is as wide as the game's, so that it has room where the game's has. */
export const fittingSize = (family: GameFamily, font: Pick<FontFile, "width">): number => round(near(family.wide / font.width(Sample), 0.6, 1.4, 1));
/** How much wider its text is than the game's at a size: 1.1 is a tenth. */
export const widthBeside = (family: GameFamily, font: Pick<FontFile, "width">, size: number): number => (font.width(Sample) * size) / family.wide;

const Languages: readonly [string, string][] = [
  ["French", "àâçéèêëîïôùûüœÀÇÉÈÊÎŒ«»"],
  ["German", "äöüßÄÖÜ"],
  ["Italian", "àèéìòùÀÈ"],
  ["Spanish", "áéíñóúü¿¡ÁÉÑ"],
  ["Portuguese", "ãáâàçéêíóôõúÃÇÕ"],
  ["Polish", "ąćęłńóśźżĄĆĘŁŃÓŚŹŻ"],
  ["Czech", "áčďéěíňóřšťúůýžČŘŠŽ"],
  ["Hungarian", "áéíóöőúüűŐŰ"],
  ["Turkish", "çğıöşüÇĞİÖŞÜ"],
];
const Cyrillic = "абвгдежзийклмнопрстуфхцчшщъыьэюяАБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЬЭЮЯіїєґІЇЄҐ";
const Plain = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,:;!?'\"()[]/+-%&#";
export const writesCyrillic = (font: Pick<FontFile, "has">): boolean => [...Cyrillic].every((c) => font.has(c));
/** The languages that share the game's font and that this one lacks letters for. */
export const languagesMissing = (font: Pick<FontFile, "has">): string[] => [["English", Plain] as [string, string], ...Languages].filter(([, letters]) => ![...letters].every((c) => font.has(c))).map(([name]) => name);

/** The game's files a theme's fonts take the place of, each with what goes there: a font of the modder's or the game's own, so
 *  many times as large. `cyrillic`: whether a font of the modder's has Russian and Ukrainian letters. */
export function fontFiles(fonts: ThemeFonts, cyrillic: (file: string) => boolean): { path: string; from?: string; size: number }[] {
  return Families.flatMap((f) => {
    const own = fonts[f.id];
    if (!own) return [];
    const of = (s: GameStyle, p: FontPick | undefined) => (p || own.size !== 1 ? [{ path: Folder + s.at, ...(p ? { from: p.file } : {}), size: own.size }] : []);
    return [
      ...f.styles.flatMap((s) => of(s, own.files[s.style])),
      // Without those letters Russian and Ukrainian keep the game's font, at the game's size.
      ...(f.cyrillic ?? []).flatMap((s) => {
        const p = own.files[s.style];
        return p && !cyrillic(p.file) ? [] : of(s, p);
      }),
    ];
  });
}
/** All a theme's fonts can write, whatever their letters. */
export const fontPaths = (fonts: ThemeFonts): string[] => fontFiles(fonts, () => true).map((f) => f.path);
