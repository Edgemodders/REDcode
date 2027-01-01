// What the Ad Editor's page and its host say to each other (docs/design/ad-editor.md). No imports of Node.

import type { AdWhere } from "./adClean";
import type { Ad, AdScreen } from "./ads";
import type { InkPart } from "./inkTypes";
import type { PlaySequence } from "./inkPlay";

/** One of the game's ads, as TweakDB lists it. */
export interface GameAd {
  /** "Adverts.Abydos". */
  id: string;
  name: string;
  /** Its .inkwidget. */
  file: string;
  shapes: { id: string; label: string; item: string }[];
  /** How many of the game's lists it is in; none means only screens that name it show it. */
  lists: number;
}

/** A font of an ad's texts: `fontKey` and the file it is kept in. */
export interface AdFont {
  key: string;
  file: string;
}
export const fontKey = (family: string, weight: string): string => `${family.split("\\").pop()!.replace(/\.\w+$/, "")} ${weight || "Regular"}`;

/**
 * A picture to be made for a copy of one of the game's ads: a part of its sheets, or something the editor has no layer for.
 * `to` leads from 0 to 1 over the picture to 0 to 1 over the mask.
 */
export interface AdCut {
  file: string;
  w: number;
  h: number;
  draw:
    /** `box`: drawn at this size with the part's borders kept. */
    | { what: "part"; part: string; box?: [number, number] }
    | { what: "full" }
    | { what: "gradient"; from: [number, number, number, number]; to: [number, number, number, number]; angle: number; round?: true }
    | { what: "circle" }
    | { what: "shape"; points: [number, number][] }
    | { what: "border"; thickness: number; box: [number, number] };
  flip?: [boolean, boolean];
  masks?: { to: [number, number, number, number, number, number]; part?: string; invert?: true }[];
}

export interface AdItem {
  /** The widget tree, as src/inkLayout.ts reads it. */
  root: Record<string, unknown>;
  /** The sequence it plays, by name. */
  plays?: string;
}
/** A file of ads, read for the page. */
export interface AdFile {
  version: number;
  items: Record<string, AdItem>;
  sequences: PlaySequence[];
  parts: Record<string, InkPart>;
  /** The pictures' game paths. */
  textures: string[];
  fonts: AdFont[];
  /** The color its billboards' lamps take. */
  light?: [number, number, number];
}

/** One of the project's own ads. `applied`: its files in the project are what it is now. `made`: it has files there. */
export interface MyAd {
  id: string;
  ad: Ad;
  where: AdWhere;
  applied: boolean;
  /** The game was updated since Apply. */
  updated?: true;
  made: boolean;
}

export type ToAdPage =
  /** The project's ads; no name when no project is open. `unread`: why one cannot be shown. `rad`: RAD Video Tools are on this PC. */
  | { type: "mine"; project?: string; ads: MyAd[]; unread: string[]; rad: boolean }
  /** A new one was made: show it. */
  | { type: "made"; id: string }
  | { type: "state"; id: string; applied: boolean; updated?: true; made: boolean }
  /** A picture of the project's, small, as a PNG in the URL, with its own size. */
  | { type: "ownPicture"; file: string; url: string; w: number; h: number }
  | { type: "noPicture"; file: string; text: string }
  | { type: "chosen"; file: string; name: string; w: number; h: number }
  /** A video that was chosen, with its own size and its seconds. */
  | { type: "chosenVideo"; file: string; name: string; w: number; h: number; long: number }
  /** One of the project's videos, to be played by the page; none when it is not there any more. */
  | { type: "ownVideo"; file: string; url?: string }
  | { type: "fonts"; family: string; fonts: { key: string; url: string }[] }
  | { type: "instead"; id: string; list: AdWhere["instead"] }
  /** Screens that were picked for an ad: show it and add them. */
  | { type: "screens"; id: string; add: AdScreen[] }
  /** The copy that was asked for is made, or was not wanted. */
  | { type: "copied" }
  | { type: "busy"; on: boolean }
  /** `pictures`: the small pictures drawn before, by the ad's id. */
  | { type: "ads"; ads: GameAd[]; pictures: Record<string, string> }
  | { type: "file"; file: string; data: AdFile; textures: string[]; fonts: { key: string; url: string }[] }
  | { type: "failed"; file: string; text: string }
  | { type: "say"; text: string };
/** `picture`: a small picture of an ad the page drew, as a data URL, to be kept for the next time. */
export type FromAdPage =
  | { type: "newAd" }
  | { type: "newProject" }
  | { type: "keep"; id: string; ad: Ad; where: AdWhere }
  /** One of the game's ads as an ad of one's own. `left`: what of it did not come along. */
  | { type: "copy"; of: string; ad: Ad; cuts: AdCut[]; left: string[] }
  | { type: "choosePicture" }
  | { type: "wantPicture"; file: string }
  | { type: "chooseVideo" }
  | { type: "wantVideo"; file: string }
  /** A picture or a video let go over the page. */
  | { type: "dropped"; name: string; bytes: ArrayBuffer }
  /** Opens the page RAD Video Tools come from. */
  | { type: "getRad" }
  | { type: "wantFonts"; family: string }
  | { type: "pickInstead"; id: string }
  | { type: "pickScreen"; id: string }
  /** Opens a screen's sector in 3D, with the screen picked. */
  | { type: "openScreen"; sector: string; entry: number }
  | { type: "apply"; id: string }
  | { type: "takeOut"; id: string }
  | { type: "delete"; id: string }
  | { type: "ready" } | { type: "read"; file: string } | { type: "picture"; id: string; url: string } | { type: "open"; file: string } | { type: "log"; text: string };
