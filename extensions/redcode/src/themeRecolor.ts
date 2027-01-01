// What of the game's menus has colors outside its list (docs/design/theme-editor.md, TH3): a few pictures that are red
// themselves, and style files with colors of their own. Both follow the six main colors, each by the ones it is nearest to.
// No imports of Node: the page's bundle takes this too.

import type { Pixels } from "./backdrop";
import { fitLab, toLab, type Lab, type Rgb } from "./oklab";
import { follow, Mains, split, type GameColor, type MainKey, type Paint, type ThemeColors } from "./themeColors";

const Full = "base\\gameplay\\gui\\fullscreen\\";
/** A sheet of pictures, with the parts that follow. The rest of it are logos and photos, which stay as they are. */
export interface RedSheet {
  atlas: string;
  /** Its textures, which have the sheet's name with these at the end. */
  sizes: readonly string[];
  parts: readonly string[] | "all";
  compression: "TCM_QualityColor" | "TCM_DXTAlpha";
}
export const RedSheets: readonly RedSheet[] = [
  // The band behind the Escape menu and the main menu, with Phantom Liberty and without.
  { atlas: `${Full}main_menu\\menu_background_pl.inkatlas`, sizes: ["", "_1080p", "_720p"], parts: ["EP_menu_full"], compression: "TCM_QualityColor" },
  { atlas: `${Full}main_menu\\menu_background.inkatlas`, sizes: ["", "_1080p"], parts: ["menu_full_bg", "tex_tiled"], compression: "TCM_QualityColor" },
  // Where a new game's difficulty is picked.
  { atlas: `${Full}main_menu\\new_game_selection.inkatlas`, sizes: ["", "_1080p"], parts: ["idle"], compression: "TCM_QualityColor" },
  { atlas: `${Full}death_menu\\atlas_death_screen.inkatlas`, sizes: ["", "_1080p"], parts: "all", compression: "TCM_DXTAlpha" },
];

export const sheetTextures = (s: RedSheet): string[] => s.sizes.map((size) => s.atlas.replace(/\.inkatlas$/, `${size}.xbm`));

/** Style files with colors of their own. Item rarities, damage and enemies have such files too; those stay the game's. */
export const OwnStyles: readonly string[] = [
  `${Full}perks\\new_perks_style.inkstyle`,
  `${Full}inventory\\backpack_style.inkstyle`,
  `${Full}quest_log\\journal_style.inkstyle`,
  `${Full}hacking_minigame\\hacking_minigame_style.inkstyle`,
  `${Full}hacking_minigame\\hacking_minigame_colors.inkstyle`,
  `${Full}ripperdoc\\ripperdoc_poor.inkstyle`,
  `${Full}glamdoc\\glamdoc_poor.inkstyle`,
  `${Full}dlc\\patch_notes.inkstyle`,
  `${Full}main_menu\\eula_button_style.inkstyle`,
  `${Full}engagement_screen\\eula_button_style.inkstyle`,
  `${Full}credits\\credits_ep1.inkstyle`,
  `${Full}dlc\\assets\\dlc_content.inkstyle`,
  "base\\gameplay\\gui\\common\\dialogs_popups.inkstyle",
  "base\\gameplay\\gui\\common\\tooltip\\tooltip_style.inkstyle",
  "base\\gameplay\\gui\\widgets\\healthbar\\playerhealthbar_style.inkstyle",
  "base\\gameplay\\gui\\widgets\\minimap\\minimap.inkstyle",
  "base\\gameplay\\gui\\widgets\\hud_progress_bar\\progress_bar.inkstyle",
];

const strong = (l: Lab): number => Math.hypot(l[1], l[2]);
const hue = (l: Lab): number => ((Math.atan2(l[2], l[1]) * 180) / Math.PI + 360) % 360;

/** The main color that a color of another file follows. */
export function leadOf(value: Rgb): MainKey {
  const lab = toLab(split(value).color), h = hue(lab);
  if (strong(lab) < 0.035) return lab[0] < 0.4 ? "dark" : "text";
  if (h >= 62 && h < 130) return "highlight";
  if (h >= 130 && h < 172) return "good";
  if (h >= 172 && h < 265) return "second";
  if (h >= 265 && h < 325) return lab[0] < 0.5 ? "dark" : "text";
  return "main";
}

/** How a piece of the preview names such a color: it follows this main one. */
export const followsMark = (lead: MainKey): string => `+${lead}`;
export const markedLead = (name: string | undefined): MainKey | undefined => (name?.startsWith("+") ? (name.slice(1) as MainKey) : undefined);

/** What each main color is in the game. */
export const gameMains = (game: readonly GameColor[]): Partial<Record<MainKey, Rgb>> => Object.fromEntries(Mains.flatMap((m) => game.filter((g) => g.name === m.of).map((g) => [m.key, g.value])));
/** A color of another file as the theme has it. */
export function followed(value: Rgb, mains: Partial<Record<MainKey, Rgb>>, colors: ThemeColors): Rgb {
  const lead = leadOf(value), to = colors.main[lead], base = mains[lead];
  return to && base ? follow(value, base, to) : value;
}

/** Where on the wheel of hues each main color of the game stands: between two of them a pixel follows both. */
const Wheel: readonly [number, MainKey][] = [[25, "main"], [100, "highlight"], [150, "good"], [210, "second"], [280, "dark"], [385, "main"]];
const between = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** How a theme changes a picture's pixels, without a seam between one hue and the next. Nothing when it changes none. */
export function pixelShift(mains: Partial<Record<MainKey, Rgb>>, colors: ThemeColors): ((c: Rgb) => Rgb) | undefined {
  const moves = new Map<MainKey, { base: Rgb; to: Paint }>();
  for (const m of Mains) {
    const to = colors.main[m.key], base = mains[m.key];
    // A picture has no glow to raise.
    if (to && base) moves.set(m.key, { base: split(base).color, to: { color: to.color, glow: 1 } });
  }
  if (!moves.size) return undefined;
  return (c) => {
    const lab = toLab(c), h = hue(lab), color = between(0.012, 0.045, strong(lab)), at = h < 25 ? h + 360 : h;
    const shares: [MainKey, number][] = [];
    if (color > 0) {
      const i = Wheel.findIndex(([z], k) => k > 0 && at <= z), [a, one] = Wheel[i - 1]!, [z, two] = Wheel[i]!, t = between(a, z, at);
      shares.push([one, color * (1 - t)], [two, color * t]);
    }
    if (color < 1) {
      const t = between(0.3, 0.7, lab[0]);
      shares.push(["dark", (1 - color) * (1 - t)], ["text", (1 - color) * t]);
    }
    const out: Lab = [0, 0, 0];
    for (const [key, share] of shares) {
      if (!share) continue;
      const m = moves.get(key), to = m ? toLab(follow(c, m.base, m.to)) : lab;
      for (let k = 0; k < 3; k++) out[k as 0] += to[k as 0] * share;
    }
    return fitLab(out);
  };
}

/** A shift worked out for a grid of colors, for pictures of millions of pixels: the colors between are blended. */
export interface ShiftTable {
  steps: number;
  data: Float32Array;
}
export function shiftTable(shift: (c: Rgb) => Rgb, steps: number): ShiftTable {
  const data = new Float32Array(steps ** 3 * 3), n = steps - 1;
  // Closer together where it is dark, as nearly all of these pictures are.
  let i = 0;
  for (let b = 0; b < steps; b++) for (let g = 0; g < steps; g++) for (let r = 0; r < steps; r++, i += 3) data.set(shift([(r / n) ** 2, (g / n) ** 2, (b / n) ** 2]), i);
  return { steps, data };
}
const Roots = Float32Array.from({ length: 256 }, (_, v) => Math.sqrt(v / 255));

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Repaints a part of a picture as the game keeps it: its colors are already multiplied by their opacity. */
export function repaint(p: Pixels, at: Rect, { steps, data }: ShiftTable): void {
  const n = steps - 1, row = steps * 3, plane = steps * steps * 3, d = p.data;
  const x1 = Math.min(p.width, at.x + at.w), y1 = Math.min(p.height, at.y + at.h);
  for (let y = Math.max(0, at.y); y < y1; y++) {
    for (let x = Math.max(0, at.x); x < x1; x++) {
      const i = (y * p.width + x) * 4, a = d[i + 3]!;
      if (!a || !(d[i]! | d[i + 1]! | d[i + 2]!)) continue;
      const full = 255 / a, place = (v: number) => (a === 255 ? Roots[v]! : Math.sqrt(Math.min(1, (v * full) / 255))) * n;
      const r = place(d[i]!), g = place(d[i + 1]!), b = place(d[i + 2]!), r0 = Math.min(n - 1, r | 0), g0 = Math.min(n - 1, g | 0), b0 = Math.min(n - 1, b | 0), fr = r - r0, fg = g - g0, fb = b - b0;
      const o = b0 * plane + g0 * row + r0 * 3;
      for (let k = 0; k < 3; k++) {
        const c = o + k, low = (data[c]! * (1 - fr) + data[c + 3]! * fr) * (1 - fg) + (data[c + row]! * (1 - fr) + data[c + row + 3]! * fr) * fg;
        const e = c + plane, high = (data[e]! * (1 - fr) + data[e + 3]! * fr) * (1 - fg) + (data[e + row]! * (1 - fr) + data[e + row + 3]! * fr) * fg;
        d[i + k] = Math.round((low * (1 - fb) + high * fb) * a);
      }
    }
  }
}
