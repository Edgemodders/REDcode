// What a perk screen is to the Perk Trees editor (docs/design/perk-trees.md): its pieces, its places, its colours and the
// trees shown on it. The host reads them (perkTrees.ts), the page draws them (webview/perkDraw.ts). No imports of Node.

import type { InkDrawable, Matrix } from "./inkLayout";
export { FontLine } from "./inkLayout";
import type { PerkLevelMark, PerkNode, WireLink } from "./perkState";

export type Rgba = [number, number, number, number];
/** A style's property, such as `PerkCellBase.iconColor`, in each of its states. */
export type PerkStyle = Record<string, Record<string, Rgba | number | string>>;

export interface PerkPart {
  /** Which picture of `textures`, and where in it: pixels. */
  texture: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** The nine-slice borders, when the atlas has them. */
  slice?: { left: number; top: number; right: number; bottom: number };
}

export interface PerkPlace {
  slot: string;
  /** Where the place's cell lies on the screen. */
  m: Matrix;
  w: number;
  h: number;
  /** Which of the screen's cells. */
  cell: number;
}

/** A piece of a cell: `role` says what the game fills it with. */
export type CellPiece = InkDrawable & { role?: "icon" | "lock" | "points" | "level"; mask?: InkDrawable };
/** The screen in drawing order: a piece of its own, or a place's cell. */
export type ScreenPiece = { piece: InkDrawable } | { place: number };

export interface PerkScreen {
  w: number;
  h: number;
  pieces: ScreenPiece[];
  places: PerkPlace[];
  cells: CellPiece[][];
  links: Record<string, WireLink[]>;
  /** The attribute levels its lines stand at; empty on the Relic screen. */
  marks: PerkLevelMark[];
}

export interface PerkArt {
  version: number;
  attribute: PerkScreen;
  relic: PerkScreen;
  style: PerkStyle;
  /** By `partKey`. */
  parts: Record<string, PerkPart>;
  /** The pictures' game paths. */
  textures: string[];
  /** The weights of the game's font there are files of, beside the pictures: `fontFile`. */
  fonts: string[];
}

export interface PerkTreePerk extends PerkNode {
  name: string;
  /** What the perk does, then what each level does. Rich text tags are taken out and the numbers put in. */
  text: string;
  levelTexts: string[];
  tier: string;
  icon?: string;
}

export interface PerkTree {
  id: string;
  name: string;
  /** The attribute's short name, as the game writes it beside the levels. */
  short: string;
  relic: boolean;
  perks: PerkTreePerk[];
}

/** The page's name for a weight of the game's font, and its file. */
export const fontFamily = (weight: string): string => `REDcode Raj ${weight}`;
export const fontFile = (weight: string): string => `${weight.toLowerCase()}.ttf`;

export const partKey = (atlas: string, part: string): string => `${atlas}|${part}`;

export interface PerkTrees {
  trees: PerkTree[];
  /** The icons by their UIIcon record: a `partKey`. */
  icons: Record<string, string>;
  /** The screen's own texts by LocKey. */
  texts: Record<string, string>;
}

export interface PerkData extends PerkTrees {
  art: PerkArt;
}

/** A style's value for a state; a state that does not set it falls back to Default. */
export function styled(style: PerkStyle, property: string | undefined, state: string): Rgba | number | string | undefined {
  const states = property ? style[property] : undefined;
  return states ? (states[state] ?? states.Default) : undefined;
}
