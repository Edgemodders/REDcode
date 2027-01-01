// The city on the game's world map (docs/design/theme-editor.md, TH3): a small model of Night City whose materials have
// colors of their own, outside the game's list. Here they get names as the list's colors have, so that they follow the main
// colors and can be set by themselves. No imports of Node: the page's bundle takes this too.
//
// The map's light makes a color much darker than it is written: the game shows about its third power (measured on pictures
// of the map, game 2.5). Everywhere but in the files themselves a color is the one that is seen.

import { fitLab, toLab, type Lab, type Rgb } from "./oklab";
import type { GameColor, MainKey } from "./themeColors";

/** How the map shows a color of its files, and back. */
const seen = (c: Rgb): Rgb => c.map((n) => Math.max(0, Math.min(1, n)) ** 3) as Rgb;
const written = (c: Rgb): Rgb => c.map((n) => Math.cbrt(Math.max(0, Math.min(1, n)))) as Rgb;
const of = (r: number, g: number, b: number): Rgb => seen([r / 255, g / 255, b / 255]);
/** The game's own, from its materials. */
export const MapColors: readonly (GameColor & { lead: MainKey })[] = [
  { name: "CityMap.Buildings", value: of(201, 126, 135), lead: "main" },
  { name: "CityMap.BuildingEdges", value: of(255, 153, 165), lead: "main" },
  { name: "CityMap.Roads", value: of(28, 179, 191), lead: "second" },
  { name: "CityMap.RoadEdges", value: of(30, 195, 200), lead: "second" },
  { name: "CityMap.Ground", value: of(86, 108, 136), lead: "dark" },
  { name: "CityMap.GroundLines", value: of(109, 138, 176), lead: "dark" },
];
export const isMapColor = (name: string): boolean => name.startsWith("CityMap.");
export const mapLed = (lead: MainKey): string[] => MapColors.filter((c) => c.lead === lead).map((c) => c.name);

/** The ground is not as dark as Dark is, so it takes only the hue of Dark, and how much of one it has. */
export function tinted(game: Rgb, base: Rgb, to: Rgb): Rgb {
  if (base.every((n, i) => n === to[i])) return game;
  const lab = toLab(game), was = toLab(base), now = toLab(to), strong = (l: Lab) => Math.hypot(l[1], l[2]);
  const k = strong(lab) * Math.min(1.6, strong(was) > 0.005 ? strong(now) / strong(was) : 1), hue = Math.atan2(now[2], now[1]);
  return fitLab([lab[0], k * Math.cos(hue), k * Math.sin(hue)]);
}

const Folder = "base\\entities\\cameras\\3dmap\\";
/** The files with the map's materials, and the colors each of them has. */
export const MapFiles: readonly { path: string; colors: readonly string[] }[] = [
  { path: `${Folder}3dmap_triangle_soup.mesh`, colors: ["CityMap.Buildings", "CityMap.BuildingEdges"] },
  // The landmarks.
  { path: `${Folder}3dmap_mesh_static.mi`, colors: ["CityMap.Buildings"] },
  { path: `${Folder}rcr_park_ferris_wheel.mesh`, colors: ["CityMap.Buildings"] },
  { path: `${Folder}northoak_sign_a.mesh`, colors: ["CityMap.Buildings"] },
  // Roads behind houses show through them in a half clear red, which turns with the houses.
  { path: `${Folder}3dmap_roads.mesh`, colors: ["CityMap.Roads", "CityMap.Buildings"] },
  { path: `${Folder}3dmap_roads_borders.mesh`, colors: ["CityMap.RoadEdges"] },
  { path: `${Folder}3dmap_terrain.mi`, colors: ["CityMap.Ground", "CityMap.GroundLines"] },
  { path: `${Folder}3dmap_cliffs.mesh`, colors: ["CityMap.Ground", "CityMap.GroundLines"] },
];

/** What a material made from one of the game's takes, by the material's file: the value's name and the color it is. */
const Made: readonly { material: RegExp; values: readonly (readonly [string, string])[] }[] = [
  { material: /\\3d_map_cubes\.mt$/i, values: [["BaseColorScale", "CityMap.Buildings"], ["EdgeColor", "CityMap.BuildingEdges"]] },
  { material: /\\3d_map_terrain\.mt$/i, values: [["BaseColorScale", "CityMap.Ground"], ["LinesColor", "CityMap.GroundLines"]] },
];

type Json = Record<string, unknown>;
type Channels = Record<"Red" | "Green" | "Blue", number>;
const text = (v: unknown): string => String((v && typeof v === "object" && "$value" in v ? (v as { $value: unknown }).$value : v) ?? "");

/** A file of the map in the theme's colors, or nothing when none of its colors changes. `move` says what a color becomes that
 *  stands for one of `MapColors`, as both are seen. */
export function paintedMapFile(json: string, file: (typeof MapFiles)[number], move: (value: Rgb, name: string) => Rgb): string | undefined {
  const root = JSON.parse(json) as unknown;
  let changed = false;
  const put = (from: Rgb, name: string, write: (to: Rgb) => void): void => {
    const to = written(move(seen(from), name));
    if (to.every((n, i) => Math.abs(n - from[i]!) < 1 / 512)) return;
    write(to);
    changed = true;
  };
  const colored = (c: Channels, name: string): void => put([c.Red / 255, c.Green / 255, c.Blue / 255], name, (to) => Object.assign(c, { Red: Math.round(to[0] * 255), Green: Math.round(to[1] * 255), Blue: Math.round(to[2] * 255) }));
  const material = (m: Json): void => {
    const values = (m.values ??= []) as Json[], base = text((m.baseMaterial as Json | undefined)?.DepotPath), made = Made.find((x) => x.material.test(base));
    if (made) {
      for (const [param, name] of made.values) {
        const own = values.find((v) => param in v);
        if (own) colored(own[param] as Channels, name);
        else {
          // The game's material has the color itself: the one made from it gets a value of its own.
          const [r, g, b] = written(MapColors.find((c) => c.name === name)!.value), value = { $type: "Color", Alpha: 255, Blue: Math.round(b * 255), Green: Math.round(g * 255), Red: Math.round(r * 255) }, was = changed;
          changed = false;
          colored(value, name);
          if (changed) values.push({ $type: "Color", [param]: value });
          changed ||= was;
        }
      }
      return;
    }
    const name = file.colors[0]!;
    for (const v of values) {
      const scale = v.BaseColorScale as Record<"X" | "Y" | "Z", number> | undefined, glow = v.EmissiveColor as Channels | undefined, solid = v.Color as (Channels & { Alpha?: number }) | undefined;
      if (scale && "X" in scale) put([scale.X, scale.Y, scale.Z], name, (to) => Object.assign(scale, { X: to[0], Y: to[1], Z: to[2] }));
      if (glow && "Red" in glow) colored(glow, name);
      if (solid && "Red" in solid) colored(solid, (solid.Alpha ?? 255) === 255 ? name : (file.colors[1] ?? name));
    }
  };
  // A mesh has its materials twice, for the game and for the tools: both are changed.
  const walk = (v: unknown): void => {
    if (!v || typeof v !== "object") return;
    if ((v as Json).$type === "CMaterialInstance") return material(v as Json);
    for (const x of Object.values(v)) if (x && typeof x === "object") walk(x);
  };
  walk(root);
  return changed ? JSON.stringify(root) : undefined;
}
