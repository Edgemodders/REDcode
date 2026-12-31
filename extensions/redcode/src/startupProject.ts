// The Startup Editor's part in a project (docs/design/startup-editor.md): the list in source/startup.json, the modder's own
// videos in source/raw, and Apply, which writes the game's files for it under source/archive. No VS Code imports.
// src/madeFiles.ts remembers what Apply wrote, so a file somebody changed is named and never lost.

import * as fs from "node:fs";
import * as path from "node:path";
import { cleanAd } from "./adClean";
import { picturesOf, sheetFiles, writeSheet, type AdTools } from "./adPictures";
import { shapeSize, type Ad, type AdPictures } from "./ads";
import { binkInfo, forGame } from "./bink";
import { cleanMade, foreignFiles, hashOf, leftOver, makeFile, removeMade, writeJson, type MadeFile } from "./madeFiles";
import { mp4Info } from "./mp4";
import { StartParts, startFiles, startRows, type StartRow } from "./startup";
import type { StartupRow } from "./startupTypes";

const Splash = "base\\gameplay\\gui\\fullscreen\\splash_screen_loading\\";
export const StartWidget = `${Splash}splash_screen_loading.inkwidget`;
export const StartAnim = `${Splash}splash_screen_loading_animations.inkanim`;

export interface StartupSetup {
  version: 1;
  rows: StartupRow[];
  /** What Apply wrote last: game paths and their hashes. */
  made: MadeFile[];
  /** The list Apply wrote last, as `listKey` has it. */
  applied?: string;
}

export const startupFile = (projectDir: string): string => path.join(projectDir, "source", "startup.json");
/** Where a video of the modder's own waits, so Apply can bring it in again after Back to the Game's. */
export const videoFile = (projectDir: string, id: string): string => path.join(projectDir, "source", "raw", "startup", `${id}.bk2`);
/** An MP4 of the modder's own. Its Bink video lies beside it once Apply has made it. */
export const mp4File = (projectDir: string, id: string): string => path.join(projectDir, "source", "raw", "startup", `${id}.mp4`);
export const listKey = (rows: readonly StartupRow[]): string => hashOf(Buffer.from(JSON.stringify(rows)));

export const firstRows = (): StartupRow[] => StartParts.map((p) => ({ kind: "game", part: p.id, skip: true }));
export const emptySetup = (): StartupSetup => ({ version: 1, rows: firstRows(), made: [] });

const isId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9_]{1,40}$/.test(v);
const isNumber = (v: unknown, from: number, to: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= from && v <= to;

/** The list as it can be trusted: a project may come from somebody else, or be changed by hand. */
export function cleanRows(rows: unknown): StartupRow[] {
  const seen = new Set<string>(), out: StartupRow[] = [];
  for (const r of Array.isArray(rows) ? (rows as Record<string, unknown>[]) : []) {
    if (!r || typeof r !== "object") continue;
    if (r.kind === "game") {
      const part = StartParts.find((p) => p.id === r.part);
      if (part && !seen.has(part.id)) out.push({ kind: "game", part: part.id, skip: r.skip !== false });
      if (part) seen.add(part.id);
      continue;
    }
    if (!isId(r.id) || seen.has(r.id)) continue;
    const base = { id: r.id, name: String(r.name ?? r.id).slice(0, 80), ...(r.off === true ? { off: true } : {}) };
    if (r.kind === "video" && isNumber(r.length, 0.05, 600)) out.push({ kind: "video", ...base, length: r.length, ...(r.mp4 === true ? { mp4: true as const } : {}) });
    else if (r.kind === "card" && isCard(r.card)) out.push({ kind: "card", ...base, card: cleanCard(r.card) });
    else continue;
    seen.add(r.id);
  }
  return startRows(out as StartRow[]) as StartupRow[];
}

const Card = "16x9";
/** The start is drawn at 3840 by 2160. */
const Dots = 3840 / shapeSize(Card)[0];

const isCard = (card: unknown): card is Ad => !!card && typeof card === "object" && (card as Ad).version === 1 && Array.isArray((card as Ad).layers);
/** A card is an ad of the screen's shape that plays once. */
function cleanCard(card: Ad): Ad {
  const c = cleanAd({ ...card, shape: Card, shapes: [Card], times: undefined, loop: 0 });
  for (const l of c.layers) {
    delete l.not;
    delete l.places;
  }
  return c;
}

export function readSetup(projectDir: string): StartupSetup {
  let text: string;
  try {
    text = fs.readFileSync(startupFile(projectDir), "utf8");
  } catch {
    return emptySetup();
  }
  const j = JSON.parse(text) as Partial<StartupSetup>;
  if (j?.version !== 1) throw new Error("source/startup.json is from another version of REDcode. Update REDcode, or move the file away to start again.");
  return { version: 1, rows: cleanRows(j.rows), made: cleanMade(j.made), ...(typeof j.applied === "string" ? { applied: j.applied } : {}) };
}

export const writeSetup = (projectDir: string, setup: StartupSetup): void => writeJson(startupFile(projectDir), setup);

/** A name no row has yet, made from a file's or a card's name. */
export function newId(rows: readonly StartupRow[], from: string, used: (id: string) => boolean = () => false): string {
  const base = from.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || "clip";
  const taken = new Set(rows.flatMap((r) => (r.kind === "game" ? [r.part as string] : [r.id])));
  for (let i = 1; ; i++) {
    const id = i === 1 ? base : `${base}_${i}`;
    if (!taken.has(id) && !used(id)) return id;
  }
}

type Video = Extract<StartupRow, { kind: "video" }>;
const Longest = 600;

/** The MP4s that play and have no Bink video yet, or an older one. */
export function toConvert(projectDir: string, rows: readonly StartupRow[]): Video[] {
  const at = (file: string) => {
    try {
      return fs.statSync(file).mtimeMs;
    } catch {
      return undefined;
    }
  };
  return rows.filter((r): r is Video => {
    if (r.kind !== "video" || !r.mp4 || r.off) return false;
    const from = at(mp4File(projectDir, r.id)), made = at(videoFile(projectDir, r.id));
    // With the MP4 gone there is nothing to make it from: Apply says so when the Bink video is gone too.
    return from !== undefined && (made === undefined || made < from);
  });
}

/** Copies a video into the project and gives its row: a Bink video, or an MP4. The file of a row that was removed is never written over, since Undo may bring the row back. */
export async function addVideo(projectDir: string, rows: readonly StartupRow[], source: string): Promise<Video> {
  const name = path.basename(source, path.extname(source)), id = newId(rows, name, (x) => [videoFile(projectDir, x), mp4File(projectDir, x)].some((f) => fs.existsSync(f)));
  const head = Buffer.alloc(44), from = await fs.promises.open(source, "r");
  try {
    await from.read(head, 0, 44, 0);
  } finally {
    await from.close();
  }
  const info = binkInfo(head), mp4 = info ? undefined : await mp4Info(source), length = (info ?? mp4)?.length;
  if (!length) throw new Error(`${path.basename(source)} is neither a Bink video (.bk2) nor an MP4 that REDcode can read.`);
  if (length > Longest) throw new Error(`${path.basename(source)} is longer than ten minutes.`);
  const to = (info ? videoFile : mp4File)(projectDir, id), row = { kind: "video" as const, id, name, length: Math.round(length * 1000) / 1000 };
  await fs.promises.mkdir(path.dirname(to), { recursive: true });
  await fs.promises.copyFile(source, to);
  if (!info) return { ...row, mp4: true };
  const at = await fs.promises.open(to, "r+");
  try {
    await at.write(forGame(head), 0, 4, 0);
  } finally {
    await at.close();
  }
  return row;
}

/** The folder of the mod's own files in the game, from the project's name. */
export const ownFolder = (modName: string): string => modName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "my_mod";

/** Whether the list asks for anything the game does not do by itself. */
export const changesStart = (rows: readonly StartupRow[]): boolean => rows.some((r) => (r.kind === "game" ? r.skip : !r.off));

/** The game's two files in the project that are not as Apply left them: another tool's work, or the modder's own. */
export const foreign = (projectDir: string, setup: StartupSetup): string[] => foreignFiles(projectDir, [StartWidget, StartAnim], setup.made);

/** Writes the game's files for the list. The caller has asked about `foreign` first, and has made the videos of `toConvert`. */
export async function applyStartup(t: AdTools, projectDir: string, modName: string, setup: StartupSetup): Promise<StartupSetup> {
  if (!changesStart(setup.rows)) return { ...(await backToGame(projectDir, setup)), applied: listKey(setup.rows) };
  const own = `${ownFolder(modName)}\\startup\\`;
  const videos = setup.rows.filter((r) => r.kind === "video" && !r.off) as Video[];
  for (const v of videos) if (!fs.existsSync(videoFile(projectDir, v.id))) throw new Error(`The video "${v.name}" is not in the project any more. Add it again, or take its row out.`);
  const read = async (p: string) => {
    const { json } = await t.bridge.toJson(p);
    if (!json) throw new Error(`REDbridge gave nothing for ${p}.`);
    return json;
  };
  const list: MadeFile[] = [], sheets = new Map<string, AdPictures>();
  for (const r of setup.rows) {
    const pictures = r.kind === "card" && !r.off ? picturesOf(r.card, [Card]) : [];
    if (r.kind !== "card" || !pictures.length) continue;
    const f = sheetFiles(`${own}${r.id}`), sheet = await writeSheet(t, projectDir, "startup", f, pictures, Dots);
    list.push(...sheet.made);
    sheets.set(r.id, { atlas: f.atlas, part: sheet.part });
  }
  const rows = setup.rows.map((r): StartRow => (r.kind === "game" ? r : r.kind === "video" ? { ...r, video: `${own}${r.id}.bk2` } : { ...r, pictures: sheets.get(r.id) ?? { atlas: "", part: () => "" } }));
  const made = startFiles(rows, { widget: await read(StartWidget), anim: await read(StartAnim) });
  const write = async (gamePath: string, make: (file: string) => Promise<unknown>) => void list.push(await makeFile(projectDir, gamePath, make));
  for (const v of videos) await write(`${own}${v.id}.bk2`, (file) => fs.promises.copyFile(videoFile(projectDir, v.id), file));
  if (made.widget) await write(StartWidget, (file) => t.bridge.fromJson(file, { json: made.widget! }));
  await write(StartAnim, (file) => t.bridge.fromJson(file, { json: made.anim }));
  removeMade(projectDir, leftOver(setup.made, list));
  return { version: 1, rows: setup.rows, made: list, applied: listKey(setup.rows) };
}

/** Takes Apply's files out again. The list and the modder's videos stay. */
export async function backToGame(projectDir: string, setup: StartupSetup): Promise<StartupSetup> {
  removeMade(projectDir, setup.made);
  return { version: 1, rows: setup.rows, made: [] };
}
