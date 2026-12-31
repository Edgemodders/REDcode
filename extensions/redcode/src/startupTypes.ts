// What the Startup Editor's tab and its page tell each other. No imports but types: the page's bundle takes this too.
import type { Ad } from "./ads";
import type { FromAdPage, ToAdPage } from "./adTypes";
import type { StartPart } from "./startup";

/** A row of the list as the project keeps it. A video's file is known by its id. */
export type StartupRow =
  | { kind: "game"; part: StartPart; skip: boolean }
  | { kind: "video"; id: string; name: string; length: number; off?: boolean }
  | { kind: "card"; id: string; name: string; card: Ad; off?: boolean };

export type ToPage =
  | { type: "setup"; project: string; rows: StartupRow[]; applied: boolean; made: boolean }
  | Extract<ToAdPage, { type: "ownPicture" | "noPicture" | "chosen" | "fonts" }>
  | { type: "none" }
  | { type: "added"; row: StartupRow }
  | { type: "busy"; on: boolean }
  | { type: "error"; text: string };

export type FromPage =
  | { type: "ready" }
  | { type: "rows"; rows: StartupRow[] }
  | { type: "addVideo" }
  | { type: "apply" }
  | { type: "back" }
  | Extract<FromAdPage, { type: "newProject" | "choosePicture" | "wantPicture" | "wantFonts" | "log" }>;
