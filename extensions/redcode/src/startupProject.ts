// The Startup Editor's part in a project (docs/design/startup-editor.md): the list in source/startup.json, the modder's own
// videos in source/raw, and Apply, which writes the game's files for it under source/archive. No VS Code imports.
// src/madeFiles.ts remembers what Apply wrote, so a file somebody changed is named and never lost.

import * as fs from "node:fs";
import * as path from "node:path";
import { cleanAd, isPicture } from "./adClean";
import { picturesOf, sheetFiles, writeSheet, type AdTools } from "./adPictures";
import { shapeSize, type Ad, type AdPictures } from "./ads";
import { cleanMade, foreignFiles, hashOf, leftOver, makeFile, removeMade, writeJson, type MadeFile, type MadePlace } from "./madeFiles";
import { StartParts, startFiles, startRows, type StartRow } from "./startup";
import { LongestSong, readWav, ShortestRound, songPart, songScript, writeWav } from "./song";
import { changesMenu, menuParts, menuScript, MenuStrength, partPlace } from "./startupMenu";
import type { MenuPart, MenuPartName, MenuParts, StartupMenu, StartupRow, StartupSong } from "./startupTypes";
import { copyBink, videoInfo, type VideoInfo } from "./videos";

const Splash = "base\\gameplay\\gui\\fullscreen\\splash_screen_loading\\";
export const StartWidget = `${Splash}splash_screen_loading.inkwidget`;
export const StartAnim = `${Splash}splash_screen_loading_animations.inkanim`;

export interface StartupSetup extends MenuParts {
  version: 1;
  rows: StartupRow[];
  /** What Apply wrote last: game paths and their hashes. */
  made: MadeFile[];
  /** The list Apply wrote last, as `listKey` has it. */
  applied?: string;
  /** The game's build it was written for. */
  game?: string;
}

export const startupFile = (projectDir: string): string => path.join(projectDir, "source", "startup.json");
/** Where a video of the modder's own waits, so Apply can bring it in again after Back to the Game's. */
export const videoFile = (projectDir: string, id: string): string => path.join(projectDir, "source", "raw", "startup", `${id}.bk2`);
/** An MP4 of the modder's own. Its Bink video lies beside it once Apply has made it. */
export const mp4File = (projectDir: string, id: string): string => path.join(projectDir, "source", "raw", "startup", `${id}.mp4`);
/** The menu's song, whole, as a WAV. */
export const songFile = (projectDir: string, id: string): string => path.join(projectDir, "source", "raw", "startup", `${id}.wav`);
/** The same for a list without the later parts as before there were any. */
export const listKey = ({ rows, menu, song, panel, logo }: Pick<StartupSetup, "rows"> & MenuParts): string =>
  hashOf(Buffer.from(JSON.stringify(panel || logo ? [rows, menu ?? null, song ?? null, panel ?? null, logo ?? null] : song ? [rows, menu ?? null, song] : menu ? [rows, menu] : rows)));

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
    if (r.kind === "video" && isNumber(r.length, 0.05, 600)) out.push({ kind: "video", ...base, length: r.length, ...(r.mp4 === true ? { mp4: true as const } : {}), ...(isNumber(r.w, 16, 16384) && isNumber(r.h, 16, 16384) ? { w: r.w, h: r.h } : {}) });
    else if (r.kind === "card" && isCard(r.card)) out.push({ kind: "card", ...base, card: cleanCard(r.card) });
    else continue;
    seen.add(r.id);
  }
  return startRows(out as StartRow[]) as StartupRow[];
}

/** The menu's video as it can be trusted. No row may have its file. */
export function cleanMenu(menu: unknown, rows: readonly StartupRow[]): StartupMenu | undefined {
  const m = menu as Partial<StartupMenu> | undefined;
  if (!m || typeof m !== "object" || !isId(m.id) || !isNumber(m.length, 0.05, 600) || !isNumber(m.w, 16, 16384) || !isNumber(m.h, 16, 16384)) return undefined;
  if (rows.some((r) => r.kind !== "game" && r.id === m.id)) return undefined;
  return { id: m.id, name: String(m.name ?? m.id).slice(0, 80), length: m.length, w: m.w, h: m.h, ...(m.mp4 === true ? { mp4: true } : {}), strength: isNumber(m.strength, 0.1, 1) ? m.strength : MenuStrength, ...(m.fit === true ? { fit: true } : {}) };
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;
/** The menu's song as it can be trusted: a part of it that is long enough to repeat. */
export function cleanSong(song: unknown): StartupSong | undefined {
  const s = song as Partial<StartupSong> | undefined;
  if (!s || typeof s !== "object" || !isId(s.id) || !isNumber(s.length, ShortestRound, LongestSong)) return undefined;
  const from = isNumber(s.from, 0, s.length - ShortestRound) ? round3(s.from) : 0, to = isNumber(s.to, from + ShortestRound, s.length) ? round3(s.to) : s.length;
  return { id: s.id, name: String(s.name ?? s.id).slice(0, 80), length: s.length, from, to, strength: isNumber(s.strength, 0.1, 1) ? s.strength : 1, join: round3(Math.min(isNumber(s.join, 0, 10) ? s.join : 0, (to - from) / 3)) };
}

/** The panel's or the logo's stand-in as it can be trusted. */
export function cleanPart(name: MenuPartName, part: unknown): MenuPart | undefined {
  const p = part as Partial<Extract<MenuPart, { kind: "picture" }>> | { kind: "none" } | undefined;
  if (!p || typeof p !== "object") return undefined;
  if (p.kind === "none") return { kind: "none" };
  if (p.kind !== "picture" || !isPicture(p.file) || !isNumber(p.w, 1, 16384) || !isNumber(p.h, 1, 16384)) return undefined;
  const place = partPlace(name, p.w, p.h), at = (v: unknown, low: number, high: number, other: number) => (isNumber(v, low, high) ? Math.round(v) : other);
  return { kind: "picture", file: p.file, name: String(p.name ?? p.file).slice(0, 80), w: p.w, h: p.h, x: at(p.x, 0, 3840, place.x), y: at(p.y, 0, 2160, place.y), size: at(p.size, 20, 7680, place.size) };
}
/** All of the menu that was changed, as it can be trusted. */
export const cleanParts = (m: MenuParts, rows: readonly StartupRow[]): MenuParts => menuParts({ menu: cleanMenu(m.menu, rows), panel: cleanPart("panel", m.panel), logo: cleanPart("logo", m.logo), song: cleanSong(m.song) });

const Card = "16x9";
/** The start is drawn at 3840 by 2160. */
const Dots = 3840 / shapeSize(Card)[0];

const isCard = (card: unknown): card is Ad => !!card && typeof card === "object" && (card as Ad).version === 1 && Array.isArray((card as Ad).layers);
/** A card is an ad of the screen's shape that plays once. */
function cleanCard(card: Ad): Ad {
  const c = cleanAd({ ...card, shape: Card, shapes: [Card], times: undefined, loop: 0 });
  // A video has a row of its own there.
  c.layers = c.layers.filter((l) => l.kind !== "video");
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
  const rows = cleanRows(j.rows);
  return { version: 1, rows, ...cleanParts(j, rows), made: cleanMade(j.made), ...(typeof j.applied === "string" ? { applied: j.applied } : {}), ...(typeof j.game === "string" ? { game: j.game } : {}) };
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

/** The rows, with the menu's video as one more. */
export const allVideos = (setup: Pick<StartupSetup, "rows" | "menu">): StartupRow[] => [...setup.rows, ...(setup.menu ? [{ kind: "video" as const, ...setup.menu }] : [])];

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

/** Copies a video into the project: a Bink video, or an MP4. The file of a row that was removed is never written over, since Undo may bring the row back. */
async function bringIn(projectDir: string, rows: readonly StartupRow[], source: string): Promise<{ id: string; name: string; info: VideoInfo; length: number }> {
  const name = path.basename(source, path.extname(source)), id = newId(rows, name, (x) => [videoFile(projectDir, x), mp4File(projectDir, x)].some((f) => fs.existsSync(f)));
  const info = await videoInfo(source), to = (info.bink ? videoFile : mp4File)(projectDir, id);
  await fs.promises.mkdir(path.dirname(to), { recursive: true });
  if (info.bink) await copyBink(source, to);
  else await fs.promises.copyFile(source, to);
  return { id, name, info, length: Math.round(info.length * 1000) / 1000 };
}
export async function addVideo(projectDir: string, setup: Pick<StartupSetup, "rows" | "menu">, source: string): Promise<Video> {
  const { id, name, info, length } = await bringIn(projectDir, allVideos(setup), source);
  return { kind: "video", id, name, length, ...(info.bink ? {} : { mp4: true }), w: info.width, h: info.height };
}
/** Another video for the menu keeps the strength and the size that were set. */
export async function addMenuVideo(projectDir: string, setup: Pick<StartupSetup, "rows" | "menu">, source: string): Promise<StartupMenu> {
  const { id, name, info, length } = await bringIn(projectDir, allVideos(setup), source), was = setup.menu;
  return { id, name, length, w: info.width, h: info.height, ...(info.bink ? {} : { mp4: true }), strength: was?.strength ?? MenuStrength, ...(was?.fit ? { fit: true } : {}) };
}

/** Another song for the menu keeps the strength and the join that were set. `toWav` writes a file's sound as a WAV. */
export async function addSong(projectDir: string, setup: Pick<StartupSetup, "song">, source: string, toWav: (from: string, to: string) => Promise<void>): Promise<StartupSong> {
  const name = path.basename(source, path.extname(source)), id = newId([], name, (x) => fs.existsSync(songFile(projectDir, x))), to = songFile(projectDir, id);
  await fs.promises.mkdir(path.dirname(to), { recursive: true });
  await toWav(source, to);
  const { rate, data } = readWav(await fs.promises.readFile(to)), length = Math.floor((data.length / 2 / rate) * 1000) / 1000;
  const song = cleanSong({ id, name, length, from: 0, to: length, strength: setup.song?.strength ?? 1, join: setup.song?.join ?? 1 });
  if (song) return song;
  await fs.promises.rm(to, { force: true });
  throw new Error(length < ShortestRound ? `${name} is too short to play over and over: it needs at least ${ShortestRound} seconds.` : `${name} is ${Math.round(length / 60)} minutes long. The menu's music can be ${LongestSong / 60} minutes at most: cut it first.`);
}

/** The folder of the mod's own files in the game, from the project's name. */
export const ownFolder = (modName: string): string => modName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "my_mod";

/** Whether the list asks for anything the game does not do by itself. */
export const changesStart = (rows: readonly StartupRow[]): boolean => rows.some((r) => (r.kind === "game" ? r.skip : !r.off));

/** The menu's script, from the game's folder. */
export const menuScriptFile = (modName: string): MadePlace => ({ path: `r6\\scripts\\${ownFolder(modName)}\\startup_menu.reds`, in: "resources" });

export const songScriptFile = (modName: string): MadePlace => ({ path: `r6\\scripts\\${ownFolder(modName)}\\startup_music.reds`, in: "resources" });
/** The song's name among the mod's REDmod sounds, and its file there. */
export const songName = (modName: string): string => `${ownFolder(modName)}_menu_music`;
const songSound = (modName: string): MadePlace => ({ path: `${songName(modName)}.wav`, in: "customSounds" });

/** The list of the mod's REDmod sounds, which WolvenKit's Sound Modding tool and EDGEwave keep too. */
const soundsFile = (projectDir: string): string => path.join(projectDir, "source", "resources", "info.json");
function readSounds(projectDir: string): { customSounds?: unknown } {
  const file = soundsFile(projectDir);
  let info: { customSounds?: unknown } = {};
  try {
    info = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")) as typeof info;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw new Error(`source\\resources\\info.json, the list of the mod's sounds, cannot be read: ${e instanceof Error ? e.message : String(e)}`);
  }
  return info;
}
/** Only the song's own line in the list is put in or taken out. */
export function listSong(projectDir: string, modName: string, on: boolean): void {
  const info = readSounds(projectDir), name = songName(modName);
  const list = Array.isArray(info.customSounds) ? (info.customSounds as { name?: unknown }[]) : [], entry = { name, type: "mod_sfx_2d", file: songSound(modName).path, gain: 1, pitch: 0 };
  if (on ? list.some((s) => JSON.stringify(s) === JSON.stringify(entry)) : !list.some((s) => s?.name === name)) return;
  writeJson(soundsFile(projectDir), { ...info, customSounds: [...list.filter((s) => s?.name !== name), ...(on ? [entry] : [])] });
}

/** The sheet with the menu's own pictures. No row's file can have a name with a folder in it. */
const menuSheet = (modName: string) => sheetFiles(`${ownFolder(modName)}\\startup\\menu\\pictures`);
/** The menu's own pictures at the size they are drawn. */
function menuPictures({ panel, logo }: MenuParts): { file: string; w: number; h: number }[] {
  const out = new Map<string, { file: string; w: number; h: number }>();
  for (const p of [panel, logo]) {
    if (p?.kind !== "picture") continue;
    const was = out.get(p.file), w = Math.max(p.size, was?.w ?? 0);
    out.set(p.file, { file: p.file, w, h: (w * p.h) / p.w });
  }
  return [...out.values()];
}

/** The files Apply would write that are in the project and not as it left them: another tool's work, or the modder's own. */
export const foreign = (projectDir: string, modName: string, setup: StartupSetup): string[] =>
  foreignFiles(projectDir, [...(changesStart(setup.rows) ? [StartWidget, StartAnim] : []), ...(changesMenu(setup) ? [menuScriptFile(modName)] : []), ...(menuPictures(setup).length ? [menuSheet(modName).atlas, ...menuSheet(modName).sheets] : []), ...(setup.song ? [songScriptFile(modName), songSound(modName)] : [])], setup.made);

/** Writes the game's files for the list, the menu and its music. The caller has asked about `foreign` first, and has made the videos of `toConvert`. */
export async function applyStartup(t: AdTools, projectDir: string, modName: string, setup: StartupSetup): Promise<StartupSetup> {
  const { menu, song } = setup, start = changesStart(setup.rows);
  if (!start && !changesMenu(setup) && !song) return { ...(await backToGame(projectDir, modName, setup)), applied: listKey(setup) };
  const own = `${ownFolder(modName)}\\startup\\`;
  const videos = allVideos(setup).filter((r) => r.kind === "video" && !r.off) as Video[];
  for (const v of videos) if (!fs.existsSync(videoFile(projectDir, v.id))) throw new Error(`The video "${v.name}" is not in the project any more. Add it again, or remove it.`);
  if (song && !fs.existsSync(songFile(projectDir, song.id))) throw new Error(`The music "${song.name}" is not in the project any more. Choose it again, or remove it.`);
  // Before anything is written: a list that cannot be read ends it here.
  readSounds(projectDir);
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
  const write = async (place: string | MadePlace, make: (file: string) => Promise<unknown>) => void list.push(await makeFile(projectDir, place, make));
  for (const v of videos) await write(`${own}${v.id}.bk2`, (file) => fs.promises.copyFile(videoFile(projectDir, v.id), file));
  if (changesMenu(setup)) {
    const pictures = menuPictures(setup), f = menuSheet(modName);
    // The menu is drawn at 3840 by 2160: one dot for each of its units.
    const sheet = pictures.length ? await writeSheet(t, projectDir, "startup", f, pictures, 1) : undefined;
    list.push(...(sheet?.made ?? []));
    const script = menuScript(ownFolder(modName), { video: menu ? `${own}${menu.id}.bk2` : "", atlas: f.atlas, part: (file) => sheet?.part(file) ?? "" }, setup);
    await write(menuScriptFile(modName), (file) => fs.promises.writeFile(file, script));
  }
  if (song) {
    const part = songPart(readWav(await fs.promises.readFile(songFile(projectDir, song.id))), song);
    await write(songSound(modName), (file) => fs.promises.writeFile(file, writeWav(part)));
    await write(songScriptFile(modName), (file) => fs.promises.writeFile(file, songScript(ownFolder(modName), songName(modName), song)));
  }
  if (start) {
    const rows = setup.rows.map((r): StartRow => (r.kind === "game" ? r : r.kind === "video" ? { ...r, video: `${own}${r.id}.bk2` } : { ...r, pictures: sheets.get(r.id) ?? { atlas: "", part: () => "" } }));
    const made = startFiles(rows, { widget: await read(StartWidget), anim: await read(StartAnim) });
    if (made.widget) await write(StartWidget, (file) => t.bridge.fromJson(file, { json: made.widget! }));
    await write(StartAnim, (file) => t.bridge.fromJson(file, { json: made.anim }));
  }
  listSong(projectDir, modName, !!song);
  removeMade(projectDir, leftOver(setup.made, list));
  return { version: 1, rows: setup.rows, ...menuParts(setup), made: list, applied: listKey(setup) };
}

/** Takes Apply's files out again. The list and the modder's videos stay. */
export async function backToGame(projectDir: string, modName: string, setup: StartupSetup): Promise<StartupSetup> {
  listSong(projectDir, modName, false);
  removeMade(projectDir, setup.made);
  return { version: 1, rows: setup.rows, ...menuParts(setup), made: [] };
}
