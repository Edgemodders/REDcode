// What a perk screen is to the Perk Trees editor (docs/design/perk-trees.md): its pieces, its places, its colours and the
// trees shown on it. The host reads them (perkTrees.ts), the page draws them (webview/perkDraw.ts). No imports of Node.

import type { InkDrawable, Matrix } from "./inkLayout";
export { FontLine } from "./inkLayout";
import type { InkPart, Rgba } from "./inkTypes";
export { fontFile, partKey } from "./inkTypes";
export type { InkPart as PerkPart, Rgba } from "./inkTypes";
import type { Circuit } from "./circuitRead";
import type { PerkChanges } from "./perkEdit";
import type { BornPerks } from "./perkNew";
import type { PerkScreenDesign } from "./perkScreens";
import type { PerkLevelMark, PerkNode, WireLink } from "./perkState";

/** A style's property, such as `PerkCellBase.iconColor`, in each of its states. */
export type PerkStyle = Record<string, Record<string, Rgba | number | string>>;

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
  /** The circuits a screen of the modder's own can have; `part` is a `partKey`. */
  circuits: Circuit[];
  /** By `partKey`. */
  parts: Record<string, InkPart>;
  /** The pictures' game paths. */
  textures: string[];
  /** The weights of the game's font there are files of, beside the pictures: `fontFile`. */
  fonts: string[];
}

export interface PerkTreePerk extends PerkNode {
  name: string;
  /** Its name in the game's list of perks, "Body_Central_Perk_1_1". */
  type: string;
  /** What each level does, as the game's tooltip says it. Rich text tags are taken out and the numbers put in. */
  levelTexts: string[];
  /** Its levels' records. */
  levelIds: string[];
  tier: string;
  tierId: string;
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

/** The page's name for a weight of the game's font. */
export const fontFamily = (weight: string): string => `REDcode Raj ${weight}`;

/** A level of a game perk: what another perk takes when it takes this one's effects. */
export interface PerkLevel {
  text: string;
  /** Its text's key, its numbers and its effects, by their records: its own, or its perk's where it has none. */
  key?: string;
  ui?: string;
  effect?: string;
  /** What of its effects is plain changes to V's stats. */
  stats: { stat: string; kind: string; value: number }[];
  /** It does more than those, or nothing that stands in its record. */
  more: boolean;
}

/** A place on a perk screen, as all the game's trees use it. */
export interface PerkPlaceRule {
  /** Its NewPerkSlot record. */
  id: string;
  category: PerkNode["category"];
  /** The NewPerkTier record of its row. */
  tier?: string;
  relic: boolean;
}

export interface PerkTrees {
  trees: PerkTree[];
  /** The icons by their UIIcon record: a `partKey`. */
  icons: Record<string, string>;
  /** The screen's own texts by LocKey. */
  texts: Record<string, string>;
  /** The attribute trees' tiers, the lowest first. */
  tiers: { id: string; name: string; points: number }[];
  /** By slot. */
  places: Record<string, PerkPlaceRule>;
  /** By record. */
  levels: Record<string, PerkLevel>;
  /** Stats of V that a perk can change. Those the game's perks change come first. */
  stats: { id: string; name: string; /** How the game's perks change it: "+35". */ uses: string[] }[];
}

export interface PerkData extends PerkTrees {
  art: PerkArt;
}

/** A style's value for a state; a state that does not set it falls back to Default. */
export function styled(style: PerkStyle, property: string | undefined, state: string): Rgba | number | string | undefined {
  const states = property ? style[property] : undefined;
  return states ? (states[state] ?? states.Default) : undefined;
}

// What the page and its host tell each other.
export type FromPerkPage = { type: "ready" } | { type: "log"; text: string } | { type: "record"; path: string } | { type: "changes"; changes: PerkChanges } | { type: "apply" } | { type: "back" } | { type: "newProject" }
  /** A new perk that was taken out: no save has it. */
  | { type: "forget"; id: string }
  /** A screen of the modder's own, by its file's name: changed, to be made (from one of the game's trees), to go. */
  | { type: "screen"; id: string; design: PerkScreenDesign }
  | { type: "newScreen"; from?: string }
  | { type: "dropScreen"; id: string };
export type ToPerkPage =
  | { type: "progress" | "error"; text: string }
  /** The pictures, in the art's order, and the font's weights. */
  | { type: "data"; data: PerkData; textures: string[]; fonts: Record<string, string> }
  | { type: "busy"; on: boolean }
  /** No project: there is nothing to keep changes in. */
  | { type: "setup"; project?: string; dir?: string; changes: PerkChanges; /** New perks that Apply has written before. */ born: BornPerks; applied: boolean; made: boolean; error?: string; screens: ScreenFile[]; /** The screen to show now. */ open?: string };

/** A screen's file in the project: `id` is its name. */
export interface ScreenFile {
  id: string;
  design?: PerkScreenDesign;
  error?: string;
}
