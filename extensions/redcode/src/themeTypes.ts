// What the Theme Editor's tab and its page tell each other. No imports but types: the page's bundle takes this too.
import type { Backdrop, BackdropPicture } from "./backdrop";

export type ToPage =
  | { type: "setup"; project: string; backdrop: Backdrop; applied: boolean; made: boolean }
  /** The game's own background, small, as a PNG in the URL. */
  | { type: "game"; url: string }
  /** The modder's picture, small, by its file's name in the project. */
  | { type: "picture"; file: string; url: string }
  | { type: "chosen"; picture: Pick<BackdropPicture, "file" | "name"> }
  | { type: "none" }
  | { type: "busy"; on: boolean }
  | { type: "error"; text: string };

export type FromPage =
  | { type: "ready" }
  | { type: "backdrop"; backdrop: Backdrop }
  | { type: "choosePicture" }
  | { type: "wantPicture"; file: string }
  | { type: "apply" }
  | { type: "back" }
  | { type: "newProject" }
  | { type: "log"; text: string };
