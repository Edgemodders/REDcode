// What the Theme Editor's tab and its page tell each other. No imports of Node: the page's bundle takes this too.
import type { AdFile } from "./adTypes";
import type { Backdrop, BackdropPicture } from "./backdrop";
import type { GameColor, ThemeColors } from "./themeColors";
import type { FontId, FontPick, ThemeFonts } from "./themeFonts";

/** The game's own list of colors, which nearly all of its interface takes them from. */
export const ColorList = "base\\gameplay\\gui\\common\\main_colors.inkstyle";

/** A font of the modder's with its file's bytes, as base64. */
export type FontBytes = FontPick & { bytes: string };

/** The screens of the preview, by their id in `items`; a piece names the color of the list it takes. */
export type ThemeArt = AdFile & { colors: GameColor[] };

export type ToPage =
  | { type: "setup"; project: string; backdrop: Backdrop; colors: ThemeColors; fonts: ThemeFonts; applied: boolean; /** The game was updated since Apply. */ updated?: true; made: boolean }
  /** The game's colors and screens; no `data` when they could not be read. */
  | { type: "art"; data?: ThemeArt; textures: string[]; fonts: { key: string; url: string }[] }
  /** A picture to take colors from, small, as a PNG in the URL. */
  | { type: "palette"; url: string; name: string }
  /** The game's own background, small, as a PNG in the URL. */
  | { type: "game"; url: string }
  /** The modder's picture, small, by its file's name in the project. */
  | { type: "picture"; file: string; url: string }
  /** One of the theme's fonts, or why there is none. */
  | { type: "font"; file: string; bytes?: string; text?: string }
  /** Fonts chosen for one of the game's; for one weight of it, or for all. */
  | { type: "chosenFonts"; id: FontId; style?: string; fonts: FontBytes[] }
  | { type: "chosen"; picture: Pick<BackdropPicture, "file" | "name"> }
  | { type: "none" }
  | { type: "busy"; on: boolean }
  | { type: "error"; text: string };

export type FromPage =
  | { type: "ready" }
  | { type: "theme"; backdrop: Backdrop; colors: ThemeColors; fonts: ThemeFonts }
  | { type: "colorsFromPicture" }
  | { type: "choosePicture" }
  | { type: "wantPicture"; file: string }
  /** `installed`: from the fonts of this PC, else from a file. */
  | { type: "chooseFonts"; id: FontId; style?: string; installed: boolean }
  | { type: "wantFont"; file: string }
  | { type: "apply" }
  | { type: "back" }
  | { type: "newProject" }
  | { type: "log"; text: string };
