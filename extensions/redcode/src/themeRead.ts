// What the Theme Editor's preview needs of the game (docs/design/theme-editor.md, TH2): the game's list of colors, and
// two of its screens put together from its own files, each piece with the name of the color it takes. Read once for a game
// build and kept in REDcode's cache. No VS Code imports.
//
// The game's scripts fill these screens while it runs: which lines the menu has, how much health there is, the map. That
// part is ours, and stands in for a moment of play.

import * as fs from "node:fs";
import * as path from "node:path";
import { fontsOf, openItem, slim, usedBy } from "./adRead";
import { Atlases, chunk, gameJson, Pictures, str, type InkCall } from "./inkArt";
import { styleName, styleValue, readRawStyle, type RawStyle } from "./inkStyle";
import { partKey } from "./inkTypes";
import type { GameColor } from "./themeColors";
import { followsMark, leadOf, OwnStyles } from "./themeRecolor";
import { ColorList, type ThemeArt } from "./themeTypes";

type Json = Record<string, unknown>;
type Tree = Json & { name: string; children?: { children: Tree[] } };

/** Raise it when what is kept changes shape, or a screen is put together in another way. */
const ArtVersion = 2;
const Gui = "base\\gameplay\\gui\\";
const Files = {
  pause: `${Gui}fullscreen\\pause_menu\\pause_menu.inkwidget`,
  health: `${Gui}widgets\\healthbar\\playerhealthbar.inkwidget`,
  quest: `${Gui}widgets\\quests\\quest_tracker.inkwidget`,
  ammo: `${Gui}widgets\\ammo_counter\\ammo_counter.inkwidget`,
  map: `${Gui}widgets\\minimap\\minimap.inkwidget`,
} as const;

/** The colors of the list as the game has them. A color of a story moment, a life path's for one, is not among them. */
export function gameColors(list: Json): GameColor[] {
  const out: GameColor[] = [];
  for (const s of (list.styles as Json[] | undefined) ?? []) {
    if (str(s.state) !== "Default") continue;
    for (const p of (s.properties as Json[] | undefined) ?? []) {
      const v = (p.value as Json | undefined)?.Value as Record<string, number> | undefined, name = str(p.propertyPath);
      if (v && typeof v === "object" && "Red" in v && !out.some((c) => c.name === name)) out.push({ name, value: [v.Red!, v.Green!, v.Blue!] });
    }
  }
  return out;
}

export async function readThemeArt(call: InkCall, dir: string): Promise<ThemeArt> {
  const kept = path.join(dir, "theme", "art.json");
  try {
    const known = JSON.parse(fs.readFileSync(kept, "utf8")) as ThemeArt;
    if (known.version === ArtVersion) return known;
  } catch {
    // not read yet
  }
  const colors = gameColors(chunk(await gameJson(call, ColorList))), names = new Set(colors.map((c) => c.name));
  const styles = new Map<string, RawStyle>(), libraries = new Map<string, Json[]>();
  const style = async (file: string): Promise<void> => {
    if (file && !styles.has(file)) styles.set(file, await readRawStyle(call, file).catch(() => ({})));
  };
  await style(ColorList);
  // The style files that Apply repaints: a color that one of them gives itself follows a main color.
  const follows = new Set<string>();
  for (const file of OwnStyles) {
    await style(file);
    for (const [name, states] of Object.entries(styles.get(file) ?? {})) if (Object.values(states).some((v) => v && typeof v === "object" && "Red" in v)) follows.add(name);
  }
  for (const file of Object.values(Files)) {
    const items = (chunk(await gameJson(call, file)).libraryItems as Json[] | undefined) ?? [];
    libraries.set(file, items);
    for (const item of items) {
      const opened = openItem(item);
      const walk = async (w: Json): Promise<void> => {
        await style(styleOf(opened!.handles, w));
        for (const c of opened!.handles.children(w)) await walk(c);
      };
      if (opened) await walk(opened.top);
    }
  }

  /** One item with its styles looked up: a color of the list stays a name, the rest becomes its value. */
  const tree = (file: string, name: string, state = "Default"): Tree => {
    const item = libraries.get(file)!.find((i) => str(i.name) === name), opened = item && openItem(item);
    if (!opened) throw new Error(`${file} has no ${name}: the game's file has another make than REDcode knows.`);
    return slim(opened.handles, opened.top, (handles, w, out, around) => {
      // A widget's style, then the ones of what it lies in: the first that knows a name gives its value.
      const own = [styleOf(handles, w), ...around.split("|")].filter((f, i, all) => f && all.indexOf(f) === i);
      for (const b of ((handles.get(w.propertyManager)?.bindings as Json[] | undefined) ?? [])) {
        const what = str(b.propertyName), at = str(b.stylePath), raw = styles.get(own.find((f) => styles.get(f)?.[at]) ?? "") ?? {}, known = styleName(raw, at, state, (n) => names.has(n));
        if (what === "tintColor" && known) out.propertyManager = { bindings: [{ propertyName: "tintColor", stylePath: known }] };
        const v = known ? undefined : styleValue(raw, raw[at]?.[state] ?? raw[at]?.Default ?? styles.get(ColorList)![at]?.Default);
        if (v === undefined) continue;
        if (what === "tintColor" && Array.isArray(v)) {
          out.tintColor = { Red: v[0], Green: v[1], Blue: v[2], Alpha: v[3] };
          if (styleName(raw, at, state, (n) => follows.has(n))) out.propertyManager = { bindings: [{ propertyName: "tintColor", stylePath: followsMark(leadOf([v[0], v[1], v[2]])) }] };
        }
        else if ((what === "opacity" || what === "fontSize") && typeof v === "number") out[what] = v;
        else if (what === "fontStyle" && typeof v === "string") out.fontStyle = v;
      }
      return own.join("|");
    }) as Tree;
  };

  const items = { menu: { root: menu(tree) }, hud: { root: hud(tree) } };
  const atlases = new Set<string>(), fonts = new Set<string>();
  for (const i of Object.values(items)) usedBy(i.root, atlases, fonts);
  const out: ThemeArt = { version: ArtVersion, colors, items, sequences: [], parts: {}, textures: [], fonts: [] };
  const sheets = new Atlases(call, new Pictures(call, dir), out.parts, out.textures);
  for (const a of atlases) await sheets.add(a).catch(() => undefined);
  // Only the parts the screens show: the game's sheets have hundreds more, each a picture on the graphics card.
  const shown = new Set<string>();
  const walk = (w: Tree): void => {
    shown.add(partKey(str((w.textureAtlas as Json | undefined)?.DepotPath), str(w.texturePart)));
    inside(w).forEach(walk);
  };
  Object.values(items).forEach((i) => walk(i.root));
  out.parts = Object.fromEntries(Object.entries(out.parts).filter(([k]) => shown.has(k)));
  for (const family of fonts) out.fonts.push(...(await fontsOf(call, family, dir).catch(() => [])));
  fs.mkdirSync(path.dirname(kept), { recursive: true });
  fs.writeFileSync(kept, JSON.stringify(out));
  return out;
}

const styleOf = (handles: { get(v: unknown): Json | undefined }, w: Json): string => {
  const file = str((handles.get(w.style)?.styleResource as Json | undefined)?.DepotPath);
  return /\.inkstyle$/i.test(file) ? file : "";
};

// --- the two screens ----------------------------------------------------------------------------------------------

const inside = (t: Tree): Tree[] => t.children?.children ?? [];
const named = (t: Tree, name: string): Tree | undefined => (t.name === name ? t : inside(t).map((c) => named(c, name)).find(Boolean));
const each = (t: Tree, take: (t: Tree) => void): void => {
  take(t);
  inside(t).forEach((c) => each(c, take));
};
/** Takes widgets out, by name, wherever they are. */
const without = (t: Tree, ...names: string[]): void => {
  if (t.children) t.children.children = inside(t).filter((c) => !names.includes(c.name));
  inside(t).forEach((c) => without(c, ...names));
};
const write = (t: Tree, name: string, text: string): void => {
  const w = named(t, name);
  if (w) Object.assign(w, { text, visible: 1 });
};
const show = (t: Tree, name: string, opacity = 1): void => {
  const w = named(t, name);
  if (w) Object.assign(w, { visible: 1, opacity });
};

const box = { X: 1, Y: 1 };
/** A widget of our own. `at`: where it is held in what is around it, and by which point of itself. */
function made(type: string, name: string, size: [number, number], more: Json = {}, at: { anchor?: string; point?: [number, number]; margin?: [number, number, number, number] } = {}): Tree {
  const [left, top, right, bottom] = at.margin ?? [0, 0, 0, 0], none = { left: 0, top: 0, right: 0, bottom: 0 };
  return {
    $type: `ink${type}Widget`,
    name,
    size: { X: size[0], Y: size[1] },
    visible: 1,
    opacity: 1,
    tintColor: { Red: 1, Green: 1, Blue: 1, Alpha: 1 },
    effects: [],
    layout: { anchor: at.anchor ?? "TopLeft", anchorPoint: { X: at.point?.[0] ?? 0, Y: at.point?.[1] ?? 0 }, margin: { left, top, right, bottom }, padding: none, HAlign: "Fill", VAlign: "Fill" },
    renderTransform: { rotation: 0, scale: box, shear: { X: 0, Y: 0 }, translation: { X: 0, Y: 0 } },
    renderTransformPivot: { X: 0.5, Y: 0.5 },
    ...more,
  };
}
const screen = (children: Tree[]): Tree => made("Canvas", "Root", [3840, 2160], { childOrder: "Forward", children: { children } });
const rgb = (Red: number, Green: number, Blue: number, Alpha = 1) => ({ Red, Green, Blue, Alpha });
const takes = (color: string) => ({ propertyManager: { bindings: [{ propertyName: "tintColor", stylePath: color }] } });
/** Night over a street, for the game's world. */
const world = (): Tree[] => [
  made("Gradient", "sky", [3840, 1500], { startColor: rgb(0.1, 0.12, 0.17), endColor: rgb(0.34, 0.32, 0.36), angle: 0, gradientMode: "Linear" }),
  ...([[0, 520, 560, 0.1], [520, 760, 420, 0.14], [900, 380, 380, 0.11], [1240, 900, 620, 0.17], [1820, 640, 300, 0.12], [2080, 960, 540, 0.18], [2580, 420, 420, 0.12], [2960, 700, 380, 0.15], [3300, 300, 540, 0.1]] as const).map(([x, y, w, light], i) =>
    made("Rectangle", `house${i}`, [w, 1500 - y], { tintColor: rgb(light, light * 1.02, light * 1.15) }, { margin: [x, y, 0, 0] }),
  ),
  made("Gradient", "street", [3840, 660], { startColor: rgb(0.2, 0.19, 0.2), endColor: rgb(0.08, 0.08, 0.1), angle: 0, gradientMode: "Linear" }, { margin: [0, 1500, 0, 0] }),
];

type Trees = (file: string, name: string, state?: string) => Tree;

/** The menu's lines come from the game's scripts. In English here. */
const Lines = ["CONTINUE", "SAVE GAME", "LOAD GAME", "SETTINGS", "PHOTO MODE", "QUIT TO MAIN MENU"];

function menu(tree: Trees): Tree {
  const root = tree(Files.pause, "Root");
  without(root, "GogPanel", "EmporiumFeaturesButton", "inputHorizontal", "button_hints", "quickSaveCanvas", "gameVersionCanvas", "fluff_container", "Logo_Base");
  // The logo's second pictures flash up line by line and are gone: not in a still menu.
  each(root, (t) => {
    if (t.children) t.children.children = inside(t).filter((c) => !((c.effects as { $type?: string }[] | undefined) ?? []).some((e) => e.$type === "inkScanlineWipeEffect"));
  });
  const list = named(root, "mainListVert");
  if (list)
    list.children = {
      children: Lines.map((text, i) => {
        const line = tree(Files.pause, "PauseButtonItem", i === 1 ? "Hover" : "Default");
        write(line, "label", text);
        without(line, "blocked_bg", "blocked_frame", "blocked_icon", "blocked_fluff");
        // It only keeps the line's width: the game draws no frame there.
        const wide = named(line, "minSize");
        if (wide) wide.opacity = 0;
        if (i === 1) ["bg", "frame", "fluff"].forEach((n) => show(line, n));
        return line;
      }),
    };
  show(root, "expansionNotification");
  write(root, "title", "A notice");
  write(root, "text", "Notices and questions have this look.");
  return screen([...world(), made("Rectangle", "shade", [3840, 2160], { tintColor: rgb(0, 0, 0), opacity: 0.5 }), root]);
}

function hud(tree: Trees): Tree {
  const place = (t: Tree, name: string, size: [number, number], anchor: string, point: [number, number], margin: [number, number, number, number]) => made("Canvas", name, size, { childOrder: "Forward", children: { children: [t] } }, { anchor, point, margin });

  const health = tree(Files.health, "RootVert");
  without(health, "full_frame", "absolute_position", "absolute_position_damage_preview", "use_feedback", "Progressbar_Change_Flash", "overshield_bar_holder", "level_numer_increase", "level_up_arrow");
  write(health, "level_numer", "24");
  const ram = named(health, "barsContainer"), sized = (t: Tree, w: string, x: number) => {
    const s = named(t, w)?.size as { X: number } | undefined;
    if (s) s.X = x;
  };
  if (ram) ram.children = { children: Array.from({ length: 10 }, (_, i) => tree(Files.health, "quickhackBar", i < 7 ? "Unused" : "Used")) };
  // Some health is gone, and half of a level is won.
  sized(health, "full", 400);
  sized(health, "exp_bar_full", 260);

  const quest = tree(Files.quest, "Root");
  without(quest, "TrackedMappinTracker");
  const title = named(quest, "QuestName");
  if (title) Object.assign(title, { text: "The Long Way Home", ...takes("MainColors.ActiveYellow") });
  const goals = named(quest, "ObjectiveList");
  if (goals)
    goals.children = {
      children: ([["Follow the van.", "tracked_quest"], ["Talk to the driver.", "Default"]] as const).map(([text, state]) => {
        const goal = tree(Files.quest, "Objective", state);
        write(goal, "title", text);
        if (state === "Default") without(goal, "fill");
        return goal;
      }),
    };

  const ammo = tree(Files.ammo, "Root");
  without(ammo, "vehicle_container", "left_ammo_current", "left_ammo_all", "left_weapon_holder", "left_weapon_name", "additional_info");
  write(ammo, "right_ammo_current", "24");
  write(ammo, "right_ammo_all", "0180");

  const map = tree(Files.map, "Root");
  without(map, "maskedContainer", "glitchContainer", "Loading", "signallostContainer", "combatBorderHighlight", "autoDriveBorderHighlight", "courier_timer", "alternativeIconContainer");
  write(map, "locationText", "LITTLE CHINA");
  write(map, "timeText", "9:41 PM");
  write(map, "player_zone_text", "PUBLIC AREA");
  without(map, "timeNoConnectionText");
  const plate = named(map, "MiniMapContainer");
  if (plate) {
    const road = (x: number, y: number, w: number, h: number, turn = 0) => made("Rectangle", "road", [w, h], { ...takes("MiniMapStyle.RoadColor"), opacity: 0.3, renderTransform: { rotation: turn, scale: box, shear: { X: 0, Y: 0 }, translation: { X: 0, Y: 0 } } }, { margin: [x, y, 0, 0] });
    const house = (x: number, y: number, w: number, h: number) => [
      made("Rectangle", "floor", [w, h], { ...takes("MiniMapStyle.FloorColor"), opacity: 0.1 }, { margin: [x, y, 0, 0] }),
      made("Border", "wall", [w, h], { ...takes("MiniMapStyle.ExteriorWallColor"), opacity: 0.25, thickness: 2 }, { margin: [x, y, 0, 0] }),
    ];
    const ours = [made("Rectangle", "ground", [410, 410], { ...takes("ShadowBlob.BackgroundColour"), opacity: 0.75 }, { margin: [20, 20, 0, 0] }), road(195, 20, 54, 410), road(20, 300, 410, 40), road(249, 120, 181, 26), ...house(50, 60, 120, 90), ...house(60, 190, 100, 80), ...house(280, 180, 120, 90), ...house(290, 40, 90, 60), ...house(70, 360, 110, 60), ...house(290, 360, 120, 60)];
    // The list of the map is drawn from its end.
    plate.children!.children.push(...(plate.childOrder === "Backward" ? [...ours].reverse() : []));
    if (plate.childOrder !== "Backward") plate.children!.children.unshift(...ours);
  }
  return screen([
    ...world(),
    place(health, "health", [700, 200], "TopLeft", [0, 0], [80, 110, 0, 0]),
    place(map, "minimap", [450, 450], "TopRight", [1, 0], [0, 110, 110, 0]),
    place(quest, "quest", [680, 210], "TopRight", [1, 0], [0, 680, 110, 0]),
    place(ammo, "ammo", [1100, 200], "BottomRight", [1, 1], [0, 0, 79, 100]),
  ]);
}
