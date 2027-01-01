// What the Startup Editor's tab and its page tell each other. No imports but types: the page's bundle takes this too.
import type { Ad } from "./ads";
import type { AdFile, FromAdPage, ToAdPage } from "./adTypes";
import type { StartPart } from "./startup";

/** A row of the list as the project keeps it. A video's file is known by its id. */
export type StartupRow =
  | { kind: "game"; part: StartPart; skip: boolean }
  /** `mp4`: the modder's file is an MP4, which Apply makes a Bink video from. */
  | { kind: "video"; id: string; name: string; length: number; mp4?: true; off?: boolean; /** Its own size: another form than the screen's keeps black beside it. */ w?: number; h?: number }
  | { kind: "card"; id: string; name: string; card: Ad; off?: boolean };

/** The video behind the main menu. Its file is known by its id, as a row's is. */
export interface StartupMenu {
  id: string;
  name: string;
  length: number;
  /** Its own size. */
  w: number;
  h: number;
  mp4?: true;
  /** 0.1 to 1. */
  strength: number;
  /** All of it is seen, with black beside it. Else it fills the screen. */
  fit?: true;
}

/** The song of the main menu. Its file, source/raw/startup/<id>.wav, holds all of it. */
export interface StartupSong {
  id: string;
  name: string;
  length: number;
  /** The part that plays over and over, in seconds. */
  from: number;
  to: number;
  /** 0.1 to 1. */
  strength: number;
  /** Seconds in which its end goes over into its start. */
  join: number;
}

/** What stands in the place of the main menu's panel or logo: nothing, or a picture of the modder's own in source/raw/startup. */
export type MenuPart =
  | { kind: "none" }
  | {
      kind: "picture";
      file: string;
      name: string;
      /** Its own size. */
      w: number;
      h: number;
      /** Its middle and its width on the menu, which is 3840 by 2160. */
      x: number;
      y: number;
      size: number;
    };
export type MenuPartName = "panel" | "logo";

/** What the modder has changed of the main menu. None: the game's own. */
export interface MenuParts {
  menu?: StartupMenu;
  panel?: MenuPart;
  logo?: MenuPart;
  song?: StartupSong;
}

export type ToPage =
  /** `rad`: RAD Video Tools are on this PC, or no MP4 waits for them. */
  | { type: "setup"; project: string; rows: StartupRow[]; mine: MenuParts; applied: boolean; /** The game was updated since Apply. */ updated?: true; made: boolean; rad: boolean }
  /** An MP4 to play in the page. No url: it cannot be read. */
  | { type: "ownVideo"; id: string; url?: string }
  | Extract<ToAdPage, { type: "ownPicture" | "noPicture" | "chosen" | "fonts" }>
  | { type: "none" }
  | { type: "added"; row: StartupRow }
  | { type: "menuVideo"; menu: StartupMenu }
  | { type: "menuSong"; song: StartupSong }
  /** Chosen for the panel or the logo. */
  | { type: "partPicture"; part: MenuPartName; file: string; name: string; w: number; h: number }
  /** Its WAV. No url: it is not in the project any more. */
  | { type: "songFile"; id: string; url?: string }
  /** The game's main menu, read for the preview; no data: it cannot be. */
  | { type: "menu"; data?: AdFile; textures: string[]; fonts: { key: string; url: string }[] }
  | { type: "busy"; on: boolean }
  | { type: "error"; text: string };

export type FromPage =
  | { type: "ready" }
  | { type: "rows"; rows: StartupRow[]; mine: MenuParts }
  | { type: "addVideo" }
  | { type: "chooseMenu" }
  | { type: "chooseSong" }
  | { type: "choosePart"; part: MenuPartName }
  /** The sound of the menu's own video. */
  | { type: "songOfVideo" }
  | { type: "wantSong"; id: string }
  | { type: "wantMenu" }
  /** Files let go over the page: their bytes, since it does not know where they lie. */
  | { type: "dropped"; name: string; bytes: ArrayBuffer; to?: "menu" | "song" | "card" | MenuPartName }
  | { type: "wantVideo"; id: string }
  | { type: "getRad" }
  | { type: "apply" }
  | { type: "back" }
  | Extract<FromAdPage, { type: "newProject" | "choosePicture" | "wantPicture" | "wantFonts" | "log" }>;
