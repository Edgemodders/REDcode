// The perk trees' changes in a project (docs/design/perk-trees.md, PT2): the modder's own list in source/perks, and Apply,
// which writes a TweakXL file and, when a save has to be put right, a script. No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import { cleanMade, foreignFiles, hashOf, leftOver, makeFile, removeMade, writeJson, type MadeFile, type MadePlace } from "./madeFiles";
import { cleanChanges, perkScript, perkTweak, tidyChanges, type PerkChanges } from "./perkEdit";
import { cleanScreen, type PerkScreenDesign } from "./perkScreens";
import type { PerkData, ScreenFile } from "./perkTypes";
import { ownFolder } from "./startupProject";

export interface PerkSetup {
  version: 1;
  changes: PerkChanges;
  made: MadeFile[];
  /** The changes Apply wrote last, as `changesKey` has them. */
  applied?: string;
}

export const perksFile = (projectDir: string): string => path.join(projectDir, "source", "perks", "game.redcode-perks.json");
export const changesKey = (changes: PerkChanges): string => hashOf(Buffer.from(JSON.stringify(Object.entries(changes).sort(([a], [b]) => (a < b ? -1 : 1)))));

export function readPerks(projectDir: string): PerkSetup {
  let j: Partial<PerkSetup>;
  try {
    j = JSON.parse(fs.readFileSync(perksFile(projectDir), "utf8")) as Partial<PerkSetup>;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { version: 1, changes: {}, made: [] };
    throw new Error(`source/perks/game.redcode-perks.json cannot be read: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (j?.version !== 1) throw new Error("source/perks/game.redcode-perks.json is from another version of REDcode. Update REDcode to open it.");
  return { version: 1, changes: cleanChanges(j.changes), made: cleanMade(j.made), ...(typeof j.applied === "string" ? { applied: j.applied } : {}) };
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

const files = (modName: string): { tweak: MadePlace; script: MadePlace } => ({
  tweak: { path: `r6\\tweaks\\${ownFolder(modName)}\\perk_trees.yaml`, in: "resources" },
  script: { path: `r6\\scripts\\${ownFolder(modName)}\\perk_trees.reds`, in: "resources" },
});

export function foreignPerks(projectDir: string, modName: string, setup: PerkSetup): string[] {
  const f = files(modName);
  return foreignFiles(projectDir, Object.keys(setup.changes).length ? [f.tweak, f.script] : [], setup.made);
}

/** Writes what makes the game so. The caller has asked about `foreignPerks` first. With no changes left, its files go. */
export async function applyPerks(data: PerkData, projectDir: string, modName: string, setup: PerkSetup): Promise<PerkSetup> {
  const changes = tidyChanges(data, setup.changes), f = files(modName), own = ownFolder(modName), made: MadeFile[] = [];
  if (Object.keys(changes).length) {
    const tweak = `# Made by REDcode's Perk Trees. Apply writes it again.\n\n${perkTweak(data, changes, own)}`, script = perkScript(data, changes, own);
    made.push(await makeFile(projectDir, f.tweak, (file) => fs.promises.writeFile(file, tweak)));
    if (script) made.push(await makeFile(projectDir, f.script, (file) => fs.promises.writeFile(file, script)));
  }
  removeMade(projectDir, leftOver(setup.made, made));
  return { version: 1, changes, made, applied: changesKey(changes) };
}

/** Takes Apply's files out again. The changes stay. */
export function takeOutPerks(projectDir: string, setup: PerkSetup): PerkSetup {
  removeMade(projectDir, setup.made);
  return { version: 1, changes: setup.changes, made: [] };
}
