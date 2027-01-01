// The perk trees' changes and the modder's own perk screens in a project (docs/design/perk-trees.md, PT2 to PT4): the files
// in source/perks, and Apply, which writes a script and a TweakXL file for each of the two. No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import { cleanMade, foreignFiles, hashOf, leftOver, makeFile, removeMade, writeJson, type MadeFile, type MadePlace } from "./madeFiles";
import { cleanChanges, gonePerks, perkScript, perkTweak, tidyChanges, type PerkChanges } from "./perkEdit";
import { cleanBorn, type BornPerks } from "./perkNew";
import { cleanScreen, type PerkScreenDesign } from "./perkScreens";
import { screenFiles, type NamedScreen } from "./perkScreenScript";
import type { PerkData, ScreenFile } from "./perkTypes";
import { ownFolder } from "./startupProject";

export interface PerkSetup {
  version: 1;
  changes: PerkChanges;
  made: MadeFile[];
  /** What Apply wrote last, as `changesKey` has it. */
  applied?: string;
  /** The new perks Apply has ever written, until the modder says no save has them (`forgetPerk`). */
  born?: BornPerks;
}

export const perksFile = (projectDir: string): string => path.join(projectDir, "source", "perks", "game.redcode-perks.json");
export const changesKey = (changes: PerkChanges, screens: readonly NamedScreen[] = [], born: BornPerks = {}): string => {
  const gone = gonePerks(changes, born);
  return hashOf(Buffer.from(JSON.stringify([Object.entries(changes).sort(([a], [b]) => (a < b ? -1 : 1)), screens.map(({ id, design }) => [id, design]), ...(gone.length ? [gone.sort()] : [])])));
};

export function readPerks(projectDir: string): PerkSetup {
  let j: Partial<PerkSetup>;
  try {
    j = JSON.parse(fs.readFileSync(perksFile(projectDir), "utf8")) as Partial<PerkSetup>;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { version: 1, changes: {}, made: [] };
    throw new Error(`source/perks/game.redcode-perks.json cannot be read: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (j?.version !== 1) throw new Error("source/perks/game.redcode-perks.json is from another version of REDcode. Update REDcode to open it.");
  return { version: 1, changes: cleanChanges(j.changes), made: cleanMade(j.made), ...withBorn(cleanBorn(j.born)), ...(typeof j.applied === "string" ? { applied: j.applied } : {}) };
}
const withBorn = (born: BornPerks | undefined): Pick<PerkSetup, "born"> => (born && Object.keys(born).length ? { born } : {});
/** A new perk that was taken out and that no save has: the mod need not know it any more. */
export function forgetPerk(setup: PerkSetup, id: string): PerkSetup {
  const { born, ...rest } = setup;
  return setup.changes[id] ? setup : { ...rest, ...withBorn(Object.fromEntries(Object.entries(born ?? {}).filter(([k]) => k !== id))) };
}
export const writePerks = (projectDir: string, setup: PerkSetup): void => writeJson(perksFile(projectDir), setup);

// --- screens of the modder's own (PT3): a file each ---
const ScreenEnding = ".redcode-perkscreen.json";
export const isScreenId = (id: unknown): id is string => typeof id === "string" && /^[a-z0-9_]{1,40}$/.test(id);
export const screenFile = (projectDir: string, id: string): string => path.join(path.dirname(perksFile(projectDir)), id + ScreenEnding);

function readScreen(projectDir: string, id: string): PerkScreenDesign {
  const file = screenFile(projectDir, id);
  let j: { version?: unknown };
  try {
    j = JSON.parse(fs.readFileSync(file, "utf8")) as { version?: unknown };
  } catch (e) {
    throw new Error(`source/perks/${path.basename(file)} cannot be read: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (j?.version !== 1) throw new Error(`source/perks/${path.basename(file)} is from another version of REDcode. Update REDcode to open it.`);
  return cleanScreen(j);
}
/** Every screen of the project; one that cannot be read says why. */
export function listScreens(projectDir: string): ScreenFile[] {
  let names: string[];
  try {
    names = fs.readdirSync(path.dirname(perksFile(projectDir)));
  } catch {
    return [];
  }
  return names
    .filter((n) => n.endsWith(ScreenEnding) && isScreenId(n.slice(0, -ScreenEnding.length)))
    .sort()
    .map((n): ScreenFile => {
      const id = n.slice(0, -ScreenEnding.length);
      try {
        return { id, design: readScreen(projectDir, id) };
      } catch (e) {
        return { id, error: e instanceof Error ? e.message : String(e) };
      }
    });
}
/** Every screen, for the game: one that cannot be read stops it, as it would be missing there. */
export function screensToMake(projectDir: string): NamedScreen[] {
  return listScreens(projectDir).map(({ id, design, error }) => {
    if (!design) throw new Error(error);
    return { id, design };
  });
}
/** Keeps a screen that is there; one deleted in the meantime stays deleted. */
export function keepScreen(projectDir: string, id: string, design: PerkScreenDesign): boolean {
  if (!isScreenId(id) || !fs.existsSync(screenFile(projectDir, id))) return false;
  writeJson(screenFile(projectDir, id), design);
  return true;
}
/** Makes a screen's file. Its id comes from the name and stays when the title changes. */
export function addScreen(projectDir: string, name: string, design: PerkScreenDesign): string {
  const word = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || "screen";
  // Windows keeps a few names for itself, whatever follows the dot.
  const base = /^(con|prn|aux|nul|com\d|lpt\d)$/.test(word) ? `${word}_screen` : word;
  let id = base;
  for (let i = 2; fs.existsSync(screenFile(projectDir, id)); i++) id = `${base}_${i}`;
  writeJson(screenFile(projectDir, id), design);
  return id;
}

const files = (modName: string, of: "perk_trees" | "perk_screens"): { tweak: MadePlace; script: MadePlace } => ({
  tweak: { path: `r6\\tweaks\\${ownFolder(modName)}\\${of}.yaml`, in: "resources" },
  script: { path: `r6\\scripts\\${ownFolder(modName)}\\${of}.reds`, in: "resources" },
});

export function foreignPerks(projectDir: string, modName: string, setup: PerkSetup, screens: readonly NamedScreen[] = []): string[] {
  const all = [...(Object.keys(setup.changes).length + gonePerks(setup.changes, setup.born ?? {}).length ? [files(modName, "perk_trees")] : []), ...(screens.length ? [files(modName, "perk_screens")] : [])];
  return foreignFiles(projectDir, all.flatMap((f) => [f.tweak, f.script]), setup.made);
}

/** Writes what makes the game so. The caller has asked about `foreignPerks` first. With nothing left to write, its files go. */
export async function applyPerks(data: PerkData, projectDir: string, modName: string, setup: PerkSetup, screens: readonly NamedScreen[] = []): Promise<PerkSetup> {
  const changes = tidyChanges(data, setup.changes), own = ownFolder(modName), made: MadeFile[] = [], born: BornPerks = { ...setup.born };
  for (const [id, c] of Object.entries(changes)) if (c.fresh) born[id] = { tree: c.fresh, name: c.name ?? "" };
  const write = async (of: Parameters<typeof files>[1], tweak: string | undefined, script: string | undefined) => {
    const f = files(modName, of), put = async (at: MadePlace, text: string) => void made.push(await makeFile(projectDir, at, (file) => fs.promises.writeFile(file, text)));
    if (tweak) await put(f.tweak, `# Made by REDcode's Perk Trees. Apply writes it again.\n\n${tweak}`);
    if (script) await put(f.script, script);
  };
  const game = screenFiles(data, screens, own);
  if (Object.keys(changes).length + gonePerks(changes, born).length) await write("perk_trees", perkTweak(data, changes, own, born), perkScript(data, changes, own, born));
  if (game) await write("perk_screens", game.tweak, game.script);
  removeMade(projectDir, leftOver(setup.made, made));
  return { version: 1, changes, made, applied: changesKey(changes, screens, born), ...withBorn(born) };
}

/** Takes Apply's files out again. The changes stay. */
export function takeOutPerks(projectDir: string, setup: PerkSetup): PerkSetup {
  removeMade(projectDir, setup.made);
  return { version: 1, changes: setup.changes, made: [], ...withBorn(setup.born) };
}
