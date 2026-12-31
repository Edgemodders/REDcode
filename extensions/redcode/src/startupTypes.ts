// What the Startup Editor's tab and its page tell each other. No imports but types: the page's bundle takes this too.
import type { Ad } from "./ads";
import type { FromAdPage, ToAdPage } from "./adTypes";
import type { StartPart } from "./startup";

/** A row of the list as the project keeps it. A video's file is known by its id. */
export type StartupRow =
  | { kind: "game"; part: StartPart; skip: boolean }
  /** `mp4`: the modder's file is an MP4, which Apply makes a Bink video from. */
  | { kind: "video"; id: string; name: string; length: number; mp4?: true; off?: boolean }
  | { kind: "card"; id: string; name: string; card: Ad; off?: boolean };

export type ToPage =
  /** `rad`: RAD Video Tools are on this PC, or no MP4 waits for them. */
  | { type: "setup"; project: string; rows: StartupRow[]; applied: boolean; made: boolean; rad: boolean }
  /** An MP4 to play in the page. No url: it cannot be read. */
  | { type: "ownVideo"; id: string; url?: string }
  | Extract<ToAdPage, { type: "ownPicture" | "noPicture" | "chosen" | "fonts" }>
  | { type: "none" }
  | { type: "added"; row: StartupRow }
  | { type: "busy"; on: boolean }
  | { type: "error"; text: string };

export type FromPage =
  | { type: "ready" }
  | { type: "rows"; rows: StartupRow[] }
  | { type: "addVideo" }
  /** Files let go over the page: their bytes, since it does not know where they lie. */
  | { type: "dropped"; name: string; bytes: ArrayBuffer }
  | { type: "wantVideo"; id: string }
  | { type: "getRad" }
  | { type: "apply" }
  | { type: "back" }
  | Extract<FromAdPage, { type: "newProject" | "choosePicture" | "wantPicture" | "wantFonts" | "log" }>;
