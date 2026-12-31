// The ad screens around a place (docs/design/ad-editor.md, AD5): from the world index when this game has one, else from the
// sector the place is in. No VS Code imports.

import { openWorldIndex, worldIndexStatus } from "../../../packages/world-view/src/host";
import { isScreen, readScreens, type AdOn, type ScreensCall } from "./adScreens";
import type { AdScreen } from "./ads";
import { sectorHere } from "./sectorHere";

export interface NearScreen {
  screen: AdScreen;
  now: AdOn;
  /** In metres. */
  away: number;
}
type Vec = readonly [number, number, number];
const Around = 80;
/** Each sector takes about half a second to read. */
const Sectors = 24;

export async function screensNear(call: ScreensCall, gameDir: string, at: Vec): Promise<{ screens: NearScreen[]; whole: boolean }> {
  const away = (p: readonly number[]) => Math.hypot(p[0]! - at[0], p[1]! - at[1], p[2]! - at[2]);
  const status = worldIndexStatus(gameDir), index = status.state === "complete" ? openWorldIndex(gameDir, undefined, status) : undefined, sectors = new Map<string, number[] | undefined>();
  if (index)
    try {
      const middle = (b: { min: readonly number[]; max: readonly number[] }) => [0, 1, 2].map((i) => (b.min[i]! + b.max[i]!) / 2);
      const things = index.findThings({ box: { min: at.map((x) => x - Around) as [number, number, number], max: at.map((x) => x + Around) as [number, number, number] }, limit: 200_000 }).filter((t) => isScreen(t.class, t.resource));
      for (const t of things.sort((a, b) => away(middle(a.box)) - away(middle(b.box)))) {
        if (!sectors.has(t.sector) && sectors.size >= Sectors) continue;
        sectors.set(t.sector, [...(sectors.get(t.sector) ?? []), t.entry]);
      }
    } finally {
      index.close();
    }
  else sectors.set((await sectorHere(call as (m: string, p: Record<string, unknown>) => Promise<unknown>, [...at])).sector, undefined);
  const screens: NearScreen[] = [];
  for (const [sector, entries] of sectors) for (const s of await readScreens(call, sector, entries)) screens.push({ ...s, away: away(s.screen.at) });
  return { screens: screens.filter((s) => !index || s.away <= Around).sort((a, b) => a.away - b.away), whole: !!index };
}
