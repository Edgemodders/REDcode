// What the Theme Editor's preview needs of the game (docs/design/theme-editor.md, TH2): the game's list of colors, and
// some of its screens (src/themeScreens.ts), each piece with the name of the color it takes. Read once for a game build and
// kept in REDcode's cache. No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import { fontsOf, openItem, slim, usedBy } from "./adRead";
import { Atlases, chunk, gameJson, Pictures, str, type InkCall } from "./inkArt";
import { styleName, styleValue, readRawStyle, type RawStyle } from "./inkStyle";
import { partKey } from "./inkTypes";
import type { GameColor } from "./themeColors";
import { Families, familyFile } from "./themeFonts";
import { MapColors } from "./themeMap";
import { followsMark, leadOf, OwnStyles } from "./themeRecolor";
import { Files, inside, themeScreens, type States, type Tree } from "./themeScreens";
import { ColorList, type ThemeArt } from "./themeTypes";

type Json = Record<string, unknown>;

/** Raise it when what is kept changes shape, or a screen is put together in another way. */
const ArtVersion = 5;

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
  const tree = (file: string, name: string, states: States = "Default"): Tree => {
    const item = libraries.get(file)!.find((i) => str(i.name) === name), opened = item && openItem(item);
    if (!opened) throw new Error(`${file} has no ${name}: the game's file has another make than REDcode knows.`);
    // What goes down the tree: the state, then the style files.
    return slim(opened.handles, opened.top, (handles, w, out, above) => {
      const [stateAbove, ...around] = above.split("|"), state = (typeof states === "string" ? undefined : states[str(w.name)]) ?? stateAbove!;
      for (const k of ["childMargin", "orientation", "wrappingWidgetCount"]) if (k in w) out[k] = k === "orientation" ? str(w[k]) : w[k];
      // A widget's style, then the ones of what it lies in: the first that knows a name gives its value.
      const own = [styleOf(handles, w), ...around].filter((f, i, all) => f && all.indexOf(f) === i);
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
      return [state, ...own].join("|");
    }, typeof states === "string" ? states : "Default") as Tree;
  };

  const items = themeScreens(tree);
  // Every font that a theme can change, for its sample, and any other of the screens.
  const atlases = new Set<string>(), fonts = new Set<string>(Families.map(familyFile));
  for (const i of Object.values(items)) usedBy(i.root, atlases, fonts);
  const out: ThemeArt = { version: ArtVersion, colors: [...colors, ...MapColors.map(({ name, value }) => ({ name, value }))], items, sequences: [], parts: {}, textures: [], fonts: [] };
  const sheets = new Atlases(call, new Pictures(call, dir), out.parts, out.textures);
  for (const a of atlases) await sheets.add(a).catch(() => undefined);
  // Only the parts the screens show: the game's sheets have hundreds more, each a picture on the graphics card.
  const shown = new Set<string>();
  const walk = (w: Tree): void => {
    shown.add(partKey(str((w.textureAtlas as Json | undefined)?.DepotPath), str(w.texturePart)));
    inside(w).forEach(walk);
  };
  Object.values(items).forEach((i) => walk(i.root as Tree));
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
