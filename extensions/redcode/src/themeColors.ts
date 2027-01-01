// The colors of the game's menus and HUD (docs/design/theme-editor.md, TH2): six main ones that the rest of the game's list
// follow, and every color of the list by itself. No imports of Node: the page's bundle takes this too.
//
// A color of the list may be brighter than white: that is the game's neon glow. It is kept apart here, as a color a screen
// can show and how many times brighter it is.

import type { Pixels } from "./backdrop";
import { isMapColor, mapLed, tinted } from "./themeMap";
import { contrast, fitLab, fromLab, toLab, type Lab, type Rgb } from "./oklab";

/** A color as a picker has it, and its glow: 1 none, up to 2. */
export interface Paint {
  color: Rgb;
  glow: number;
}
export type MainKey = "main" | "second" | "highlight" | "good" | "dark" | "text";
export interface ThemeColors {
  main: Partial<Record<MainKey, Paint>>;
  /** Colors set by themselves, by their names in the list. */
  own: Record<string, Paint>;
}
/** One color of the game's list, such as "MainColors.Red". */
export interface GameColor {
  name: string;
  value: Rgb;
}

export const MaxGlow = 2;

/** `of`: the color of the list a main color is. `more`: the others that follow it, besides the ones of `MainColors`. */
export const Mains: readonly { key: MainKey; label: string; tip: string; of: string; follow: readonly string[]; more?: readonly string[] }[] = [
  {
    key: "main",
    label: "Main",
    tip: "Most texts, frames and the health bar. The game's is red",
    of: "MainColors.Red",
    follow: ["Red", "ActiveRed", "MildRed", "DarkRed", "FaintRed", "MediumRed", "DarkerRed", "SupRed", "PanelRed", "PanelDarkRed", "Fullscreen_PrimaryForegroundDarker", "Fullscreen_SecondaryBackground1", "Fullscreen_SecondaryBackground2", "Fullscreen_SecondaryBackground3", "Fullscreen_SecondaryBackground4", "Fullscreen_RedDarkBackground", "SubtitleSpeaker", "NameplateBackground"],
    more: ["Briefings.SolidpanelColour", "Briefings.SidepanelColour"],
  },
  {
    key: "second",
    label: "Second",
    tip: "What stands out from it: values, notices, ammo. The game's is light blue",
    of: "MainColors.Blue",
    follow: ["Blue", "ActiveBlue", "MildBlue", "MediumBlue", "DarkBlue", "FaintBlue", "DarkerBlue", "SupBlue", "PanelBlue", "PanelDarkBlue", "NPC_Chatter"],
    more: ["MiniMapStyle.RoadColor", "Credits.name", "Credits.function", "Credits.header"],
  },
  {
    key: "highlight",
    label: "Highlight",
    tip: "The line you are on in a menu, quests and money. The game's is yellow",
    of: "MainColors.Yellow",
    follow: ["Yellow", "ActiveYellow", "MildYellow", "FaintYellow", "PanelDarkYellow", "Gold", "DarkGold", "PanelGold", "PanelDarkGold", "Overshield"],
  },
  { key: "good", label: "Good", tip: "What is safe, done or yours. The game's is green", of: "MainColors.Green", follow: ["Green", "ActiveGreen", "MildGreen", "DarkGreen", "PanelGreen", "PanelDarkGreen"] },
  {
    key: "dark",
    label: "Dark",
    tip: "Behind texts and in windows. The game's is a blue black",
    of: "MainColors.Fullscreen_PrimaryBackgroundDark",
    follow: ["Fullscreen_PrimaryBackgroundDark", "Fullscreen_PrimaryBackgroundDarkest", "Fullscreen_VioletBackground", "PanelDarkestGrey"],
    more: ["ShadowBlob.BackgroundColour", "Briefings.BackgroundColour"],
  },
  {
    key: "text",
    label: "Text",
    tip: "Reading texts and greys. The game's is white",
    of: "MainColors.White",
    follow: ["White", "ActiveWhite", "PanelWhite", "Neutral", "Grey", "PanelGrey", "PanelDarkGrey", "DarkGrey", "panelDarkerGrey", "DarkerGrey"],
    more: ["MiniMapStyle.FloorColor", "MiniMapStyle.ExteriorWallColor", "MiniMapStyle.InteriorWallColor"],
  },
];

/** Colors that mean something in play stay the game's until they are changed by themselves. */
const Groups: readonly { label: string; test: RegExp }[] = [
  { label: "Damage", test: /^MainColors\.DamageType/ },
  { label: "Enemies", test: /^MainColors\.(Combat|Enemy)/ },
  { label: "Hacking", test: /^MainColors\.(Hacking|Cyberspace|GettingHacked|Quickhack)/ },
  { label: "Map", test: /^MainColors\.(Strong)?FastTravel/ },
];

const leader = new Map<string, MainKey>();
for (const m of Mains) for (const n of [...m.follow.map((f) => `MainColors.${f}`), ...(m.more ?? []), ...mapLed(m.key)]) leader.set(n, m.key);
/** The main color that a color of the list follows, if it does. */
export const leaderOf = (name: string): MainKey | undefined => leader.get(name);
export const groupOf = (name: string): string => Mains.find((m) => m.key === leader.get(name))?.label ?? Groups.find((g) => g.test.test(name))?.label ?? "Others";
export const GroupOrder: readonly string[] = [...Mains.map((m) => m.label), ...Groups.map((g) => g.label), "Others"];

/** "MainColors.Fullscreen_SecondaryBackground1" as "Secondary Background 1". */
export const colorName = (name: string): string =>
  name
    .replace(/^MainColors\.(Fullscreen_)?/, "")
    .replace(/^MiniMapStyle\./, "Minimap ")
    .replace(/^CityMap\./, "City Map ")
    .replace(/^ShadowBlob\.BackgroundColour$/, "Shadow")
    .replace(/^Briefings\.(\w+?)(panel)?Colour$/, "Briefing $1")
    .replace(/^Credits\./, "Credits ")
    .replace(/[_.]/g, " ")
    .replace(/([a-z])([A-Z0-9])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .replace(/\b[a-z]/g, (c) => c.toUpperCase())
    .replace(/ Color$/, "")
    .trim();

export const split = (v: Rgb): Paint => {
  const glow = Math.max(1, ...v);
  return { color: v.map((n) => Math.max(0, n / glow)) as Rgb, glow };
};
export const joined = (p: Paint): Rgb => p.color.map((n) => n * p.glow) as Rgb;

/** Moves a color as its main color was moved: from `base` to `to`. */
export function follow(game: Rgb, base: Rgb, to: Paint): Rgb {
  const g = split(game), b = split(base);
  if (game.every((n, i) => n === base[i])) return joined(to);
  const [lg, lb, lt] = [toLab(g.color), toLab(b.color), toLab(to.color)] as [Lab, Lab, Lab];
  const strong = (l: Lab) => Math.hypot(l[1], l[2]), light = lt[0] * (lb[0] > 0.02 ? lg[0] / lb[0] : 1);
  let lab: Lab;
  if (strong(lb) < 0.02) {
    // White has no hue to turn from: the new one's tint is laid over what the color has itself.
    const k = lb[0] > 0.02 ? lg[0] / lb[0] : 1;
    lab = [light, lg[1] + lt[1] * k, lg[2] + lt[2] * k];
  } else {
    const turn = Math.atan2(lg[2], lg[1]) - Math.atan2(lb[2], lb[1]), hue = Math.atan2(lt[2], lt[1]) + (strong(lg) < 0.02 ? 0 : turn), k = (strong(lt) * strong(lg)) / strong(lb);
    lab = [light, k * Math.cos(hue), k * Math.sin(hue)];
  }
  // What glows no less than its main color keeps glowing with it; what does not glow while that one does stays without.
  const glow = g.glow > 1 || b.glow === 1 ? Math.max(1, Math.min(MaxGlow, (to.glow * g.glow) / b.glow)) : 1;
  return joined({ color: fitLab(lab), glow });
}

/** The whole list as a theme has it: the changed ones, and the rest as the game has them. */
export function paintList(game: readonly GameColor[], colors: ThemeColors): Map<string, Rgb> {
  const own = new Map(game.map((g) => [g.name, g.value])), out = new Map<string, Rgb>();
  for (const { name, value } of game) {
    const set = colors.own[name], main = Mains.find((m) => m.key === leader.get(name)), to = main && colors.main[main.key], base = main && own.get(main.of);
    out.set(name, set ? joined(set) : to && base ? (main.key === "dark" && isMapColor(name) ? tinted(value, split(base).color, to.color) : follow(value, base, to)) : value);
  }
  return out;
}
/** What a main color is now. */
export const mainNow = (game: readonly GameColor[], colors: ThemeColors, key: MainKey): Paint | undefined => {
  const of = Mains.find((m) => m.key === key)!.of, value = game.find((g) => g.name === of)?.value;
  return colors.main[key] ?? (value && split(value));
};

export const noColors = (): ThemeColors => ({ main: {}, own: {} });
export const hasColors = (c: ThemeColors): boolean => Object.keys(c.main).length + Object.keys(c.own).length > 0;

/** Colors as they can be trusted: a theme may come from somebody else. */
export function cleanColors(v: unknown): ThemeColors {
  const c = (v && typeof v === "object" ? v : {}) as { main?: unknown; own?: unknown };
  const paint = (p: unknown): Paint | undefined => {
    const { color, glow } = (p && typeof p === "object" ? p : {}) as Partial<Paint>;
    if (!Array.isArray(color) || color.length < 3 || !color.slice(0, 3).every((n) => typeof n === "number" && Number.isFinite(n))) return undefined;
    return { color: color.slice(0, 3).map((n) => Math.max(0, Math.min(1, n))) as Rgb, glow: typeof glow === "number" && Number.isFinite(glow) ? Math.max(1, Math.min(MaxGlow, glow)) : 1 };
  };
  const list = (o: unknown, known: (k: string) => boolean): [string, Paint][] =>
    Object.entries(o && typeof o === "object" ? o : {}).flatMap(([k, p]): [string, Paint][] => {
      const own = known(k) ? paint(p) : undefined;
      return own ? [[k, own]] : [];
    }).sort(([a], [b]) => (a < b ? -1 : 1));
  // By name, so that the same colors always read the same.
  return { main: Object.fromEntries(list(c.main, (k) => Mains.some((m) => m.key === k))), own: Object.fromEntries(list(c.own, (k) => /^\w{1,40}\.\w{1,60}$/.test(k)).slice(0, 300)) };
}

/** Colors the modder keeps beside the theme's, to go back to and to compare in the running game (TH4). */
export interface ThemeVersion {
  id: string;
  name: string;
  colors: ThemeColors;
}
export const MaxVersions = 8;
export function cleanVersions(v: unknown): ThemeVersion[] {
  const out: ThemeVersion[] = [];
  for (const { id, name, colors } of (Array.isArray(v) ? v : []).filter((x) => x && typeof x === "object") as Partial<ThemeVersion>[])
    if (typeof id === "string" && /^v\d{1,3}$/.test(id) && !out.some((o) => o.id === id) && out.length < MaxVersions) out.push({ id, name: (typeof name === "string" ? name.trim().slice(0, 40) : "") || `Version ${id.slice(1)}`, colors: cleanColors(colors) });
  return out;
}
export const sameColors = (a: ThemeColors, b: ThemeColors): boolean => JSON.stringify(cleanColors(a)) === JSON.stringify(cleanColors(b));

/** What Apply put into the project for Try in Game: the versions as they were then, each as a theme the game can switch to. */
export interface ThemeTrying {
  /** When it was written with these colors. A game started before that does not know them. */
  at: string;
  versions: ThemeVersion[];
}
/** The theme of the test that is the game's own colors. */
export const GamesOwn = "game";
export const tryTheme = (id: string): string => `EdgeTry_${id}`;

// --- ready sets, and one from a picture ---------------------------------------------------------------------------

const hex = (h: string): Rgb => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;
/** As bright as the game's own six: only its red and its yellow glow. */
const Glows: Record<MainKey, number> = { main: 1.18, second: 1, highlight: 1.12, good: 1, dark: 1, text: 1 };
const set = (colors: Record<MainKey, Rgb>): ThemeColors => ({ main: Object.fromEntries(Mains.map(({ key }) => [key, { color: colors[key], glow: Glows[key] }])), own: {} });
const ready = (id: string, name: string, ...six: string[]) => ({ id, name, colors: set(Object.fromEntries(Mains.map((m, i) => [m.key, hex(six[i]!)])) as Record<MainKey, Rgb>) });

/** Of our own, with the names of the backgrounds they go with (src/backdrop.ts). */
export const ColorSets: readonly { id: string; name: string; colors: ThemeColors }[] = [
  ready("harbor", "Harbor", "38b6d8", "ffcf87", "ffe066", "74e0a0", "0a1820", "eef7fa"),
  ready("violet", "Violet", "b070ff", "6ce6ff", "ff9fd8", "88efb2", "130e26", "f4efff"),
  ready("moss", "Moss", "94c25c", "ffdc84", "ffb050", "4be29c", "0d1610", "f3f6ea"),
  ready("ember", "Ember", "ff8a2b", "ffe3b4", "ffd43a", "9ae36a", "190e08", "fff5ea"),
  ready("steel", "Steel", "b6c0cb", "7cc4ff", "ffd67a", "84e0a6", "0f1216", "ffffff"),
  ready("dawn", "Dawn", "ff7da0", "ffcaa2", "ffe28c", "8ee6c0", "161127", "fff2f4"),
];

const hueOf = (l: Lab): number => (Math.atan2(l[2], l[1]) * 180) / Math.PI;
const apart = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);
const colored = (light: number, strength: number, hue: number): Rgb => fitLab([light, strength * Math.cos((hue * Math.PI) / 180), strength * Math.sin((hue * Math.PI) / 180)]);

/** Six main colors out of a picture: its strongest hues, made light enough to read, and its dark. */
export function colorsOfPicture(p: Pixels): ThemeColors {
  const Bins = 36, bins = Array.from({ length: Bins }, () => ({ weight: 0, a: 0, b: 0 }));
  let dark: Lab = [0, 0, 0], darks = 0;
  for (let i = 0, step = Math.max(1, Math.floor((p.width * p.height) / 40000)); i < p.width * p.height; i += step) {
    const at = i * 4;
    if (p.data[at + 3]! < 128) continue;
    const lab = toLab([p.data[at]! / 255, p.data[at + 1]! / 255, p.data[at + 2]! / 255]), strong = Math.hypot(lab[1], lab[2]);
    if (lab[0] < 0.35) {
      dark = [dark[0], dark[1] + lab[1], dark[2] + lab[2]];
      darks++;
    }
    if (strong < 0.04 || lab[0] < 0.2) continue;
    const bin = bins[Math.floor(((hueOf(lab) + 360) % 360) / (360 / Bins))]!, w = strong * strong * lab[0];
    bin.weight += w;
    bin.a += lab[1] * w;
    bin.b += lab[2] * w;
  }
  // A hue counts with its neighbors, or one that lies on the edge between two would lose.
  const hues = bins
    .map((b, i) => {
      const near = [bins[(i + Bins - 1) % Bins]!, b, bins[(i + 1) % Bins]!], sum = (k: "weight" | "a" | "b") => near.reduce((n, x) => n + x[k], 0), weight = sum("weight");
      return { weight, hue: weight ? hueOf([0, sum("a"), sum("b")]) : 0, strength: weight ? Math.hypot(sum("a"), sum("b")) / weight : 0 };
    })
    .filter((h) => h.weight > 0)
    .sort((x, y) => y.weight - x.weight);
  const first = hues[0], tint = darks ? ([0, dark[1] / darks, dark[2] / darks] as Lab) : ([0, 0, 0] as Lab), deep = Math.min(0.03, Math.hypot(tint[1], tint[2]));
  const black = colored(0.19, deep, hueOf(tint));
  // A picture without colors gives greys.
  if (!first) return set({ main: colored(0.78, 0, 0), second: colored(0.92, 0, 0), highlight: hex("ffd67a"), good: hex("84e0a6"), dark: black, text: hex("ffffff") });
  const next = (from: number[], by: number) => hues.find((h) => h.weight > first.weight * 0.02 && from.every((f) => apart(f, h.hue) >= by));
  const second = next([first.hue], 50), secondHue = second?.hue ?? first.hue + 150, third = next([first.hue, secondHue], 40);
  const strength = (h: { strength: number } | undefined, a: number, z: number) => Math.max(a, Math.min(z, h?.strength ?? a));
  return set({
    main: colored(0.7, strength(first, 0.13, 0.2), first.hue),
    second: colored(0.88, strength(second, 0.09, 0.14), secondHue),
    // The line you are on must not look like the others.
    highlight: third ? colored(0.86, strength(third, 0.13, 0.17), third.hue) : apart(first.hue, 95) > 40 && apart(secondHue, 95) > 30 ? hex("ffd94f") : colored(0.95, 0.03, first.hue),
    good: hex("74e0a0"),
    dark: black,
    text: colored(0.97, 0.01, first.hue),
  });
}

/** What of a set is hard to read, in words; nothing when all is well. */
export function hardToRead(list: ReadonlyMap<string, Rgb>): string | undefined {
  const at = (n: string) => split(list.get(n) ?? [1, 1, 1]).color, dark = at("MainColors.Fullscreen_PrimaryBackgroundDarkest");
  const poor = (["main", "second", "highlight", "text"] as const).filter((k) => contrast(at(Mains.find((m) => m.key === k)!.of), dark) < 4).map((k) => Mains.find((m) => m.key === k)!.label);
  if (poor.length > 2) return "Dark is too light: texts are hard to read on it.";
  if (poor.length) return `${poor.join(" and ")} ${poor.length === 1 ? "is" : "are"} hard to read on Dark.`;
  const main = toLab(at("MainColors.Red")), line = toLab(at("MainColors.ActiveYellow"));
  if (Math.hypot(...main.map((n, i) => n - line[i]!)) < 0.1) return "Main and Highlight look much alike, so the line you are on in a menu hardly shows.";
  return undefined;
}
