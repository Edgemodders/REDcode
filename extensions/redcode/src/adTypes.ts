// What the Ad Editor's page and its host say to each other (docs/design/ad-editor.md). No imports of Node.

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
}

export type ToAdPage =
  /** `pictures`: the small pictures drawn before, by the ad's id. */
  | { type: "ads"; ads: GameAd[]; pictures: Record<string, string> }
  | { type: "file"; file: string; data: AdFile; textures: string[]; fonts: { key: string; url: string }[] }
  | { type: "failed"; file: string; text: string }
  | { type: "say"; text: string };
/** `picture`: a small picture of an ad the page drew, as a data URL, to be kept for the next time. */
export type FromAdPage = { type: "ready" } | { type: "read"; file: string } | { type: "picture"; id: string; url: string } | { type: "open"; file: string } | { type: "log"; text: string };
