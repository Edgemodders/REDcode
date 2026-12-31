// The Startup Editor's part in a project (docs/design/startup-editor.md): the list in source/startup.json, the modder's own
// videos in source/raw, and Apply, which writes the game's files for it under source/archive. No VS Code imports.
//
// Apply remembers what it wrote by its hash. A file that is not as Apply left it is somebody's own work: it is named in
// `foreign`, and neither written over nor deleted without a yes.

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import type { Ad } from "./ads";
import { binkInfo, forGame } from "./bink";
import { isInside, safeGamePath } from "./library";
import { StartParts, startFiles, startRows, type StartRow } from "./startup";
import type { StartupRow } from "./startupTypes";

const Splash = "base\\gameplay\\gui\\fullscreen\\splash_screen_loading\\";
export const StartWidget = `${Splash}splash_screen_loading.inkwidget`;
export const StartAnim = `${Splash}splash_screen_loading_animations.inkanim`;

export interface StartupSetup {
  version: 1;
  rows: StartupRow[];
  /** What Apply wrote last: game paths and their hashes. */
  made: { path: string; hash: string }[];
  /** The list Apply wrote last, as `listKey` has it. */
  applied?: string;
}

export const startupFile = (projectDir: string): string => path.join(projectDir, "source", "startup.json");
const archiveFile = (projectDir: string, gamePath: string): string => path.join(projectDir, "source", "archive", ...gamePath.split("\\"));
/** Where a video of the modder's own waits, so Apply can bring it in again after Back to the Game's. */
export const videoFile = (projectDir: string, id: string): string => path.join(projectDir, "source", "raw", "startup", `${id}.bk2`);
const hashOf = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex");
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
    if (r.kind === "video" && isNumber(r.length, 0.05, 600)) out.push({ kind: "video", ...base, length: r.length });
    else if (r.kind === "card" && isCard(r.card)) out.push({ kind: "card", ...base, card: r.card });
    else continue;
    seen.add(r.id);
  }
  return startRows(out as StartRow[]) as StartupRow[];
}

function isCard(card: unknown): card is Ad {
  const c = card as Ad | undefined;
  return !!c && typeof c === "object" && c.version === 1 && c.shape === "16x9" && isNumber(c.length, 0.5, 120) && Array.isArray(c.background) && Array.isArray(c.layers) && c.layers.every((l) => l && typeof l === "object" && Array.isArray(l.color) && Array.isArray(l.clips) && !!l.place);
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
  const made = (Array.isArray(j.made) ? j.made : []).filter((m) => m && typeof m.hash === "string" && typeof m.path === "string" && safeGamePath(m.path) === m.path);
  return { version: 1, rows: cleanRows(j.rows), made, ...(typeof j.applied === "string" ? { applied: j.applied } : {}) };
}

export function writeSetup(projectDir: string, setup: StartupSetup): void {
  const file = startupFile(projectDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const part = `${file}.${process.pid}.part`;
  fs.writeFileSync(part, `${JSON.stringify(setup, undefined, 2)}\n`);
  fs.renameSync(part, file);
}

/** A name no row has yet, made from a file's or a card's name. */
export function newId(rows: readonly StartupRow[], from: string): string {
  const base = from.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || "clip";
  const taken = new Set(rows.flatMap((r) => (r.kind === "game" ? [r.part as string] : [r.id])));
  for (let i = 1; ; i++) {
    const id = i === 1 ? base : `${base}_${i}`;
    if (!taken.has(id)) return id;
  }
}

/** Copies a Bink video into the project and gives its row. */
export async function addVideo(projectDir: string, rows: readonly StartupRow[], source: string): Promise<Extract<StartupRow, { kind: "video" }>> {
  const name = path.basename(source, path.extname(source)), id = newId(rows, name);
  const head = Buffer.alloc(44), from = await fs.promises.open(source, "r");
  try {
    await from.read(head, 0, 44, 0);
  } finally {
    await from.close();
  }
  const info = binkInfo(head);
  if (!info) throw new Error(`${path.basename(source)} is not a Bink video. The game plays .bk2 files; RAD Video Tools make them.`);
  if (info.length > 600) throw new Error(`${path.basename(source)} is longer than ten minutes.`);
  const to = videoFile(projectDir, id);
  await fs.promises.mkdir(path.dirname(to), { recursive: true });
  await fs.promises.copyFile(source, to);
  const at = await fs.promises.open(to, "r+");
  try {
    await at.write(forGame(head), 0, 4, 0);
  } finally {
    await at.close();
  }
  return { kind: "video", id, name, length: Math.round(info.length * 1000) / 1000 };
}

/** The folder of the mod's own files in the game, from the project's name. */
export const ownFolder = (modName: string): string => modName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "my_mod";

/** Whether the list asks for anything the game does not do by itself. */
export const changesStart = (rows: readonly StartupRow[]): boolean => rows.some((r) => (r.kind === "game" ? r.skip : !r.off));

const now = (projectDir: string, gamePath: string): string | undefined => {
  try {
    return hashOf(fs.readFileSync(archiveFile(projectDir, gamePath)));
  } catch {
    return undefined;
  }
};

/** The game's two files in the project that are not as Apply left them: another tool's work, or the modder's own. */
export function foreign(projectDir: string, setup: StartupSetup): string[] {
  return [StartWidget, StartAnim, ...setup.made.map((m) => m.path).filter((p) => p !== StartWidget && p !== StartAnim)].filter((p) => {
    const h = now(projectDir, p);
    return h !== undefined && h !== setup.made.find((m) => m.path === p)?.hash;
  });
}

export interface StartupBridge {
  toJson(gamePath: string): Promise<{ json: string | null }>;
  fromJson(outFile: string, source: { json: string }): Promise<unknown>;
}

/** Writes the game's files for the list. The caller has asked about `foreign` first. */
export async function applyStartup(b: StartupBridge, projectDir: string, modName: string, setup: StartupSetup): Promise<StartupSetup> {
  if (!changesStart(setup.rows)) return { ...(await backToGame(projectDir, setup)), applied: listKey(setup.rows) };
  const own = `${ownFolder(modName)}\\startup\\`;
  const rows = setup.rows.map((r): StartRow => (r.kind === "game" ? r : r.kind === "video" ? { ...r, video: `${own}${r.id}.bk2` } : { ...r, pictures: { atlas: "", part: (f) => f } }));
  const videos = setup.rows.filter((r) => r.kind === "video" && !r.off) as Extract<StartupRow, { kind: "video" }>[];
  for (const v of videos) if (!fs.existsSync(videoFile(projectDir, v.id))) throw new Error(`The video "${v.name}" is not in the project any more. Add it again, or take its row out.`);
  const read = async (p: string) => {
    const { json } = await b.toJson(p);
    if (!json) throw new Error(`REDbridge gave nothing for ${p}.`);
    return json;
  };
  const made = startFiles(rows, { widget: await read(StartWidget), anim: await read(StartAnim) });
  const list: StartupSetup["made"] = [];
  const write = async (gamePath: string, make: (file: string) => Promise<unknown>) => {
    const file = archiveFile(projectDir, gamePath);
    await fs.promises.mkdir(path.dirname(file), { recursive: true });
    await make(file);
    list.push({ path: gamePath, hash: hashOf(await fs.promises.readFile(file)) });
  };
  for (const v of videos) await write(`${own}${v.id}.bk2`, (file) => fs.promises.copyFile(videoFile(projectDir, v.id), file));
  if (made.widget) await write(StartWidget, (file) => b.fromJson(file, { json: made.widget! }));
  await write(StartAnim, (file) => b.fromJson(file, { json: made.anim }));
  // What the last Apply wrote and this one does not need.
  removeMade(projectDir, setup.made.filter((m) => !list.some((x) => x.path === m.path)));
  return { version: 1, rows: setup.rows, made: list, applied: listKey(setup.rows) };
}

/** Deletes files Apply wrote, only while they are as it left them. */
function removeMade(projectDir: string, made: StartupSetup["made"]): void {
  const root = path.join(projectDir, "source", "archive");
  for (const m of made) {
    const file = archiveFile(projectDir, m.path);
    if (!isInside(file, root) || file === root || now(projectDir, m.path) !== m.hash) continue;
    fs.unlinkSync(file);
    // The folders that are empty now go too: rmdir takes no folder with something in it.
    for (let dir = path.dirname(file); dir !== root && isInside(dir, root); dir = path.dirname(dir)) {
      try {
        fs.rmdirSync(dir);
      } catch {
        break;
      }
    }
  }
}

/** Takes Apply's files out again. The list and the modder's videos stay. */
export async function backToGame(projectDir: string, setup: StartupSetup): Promise<StartupSetup> {
  removeMade(projectDir, setup.made);
  return { version: 1, rows: setup.rows, made: [] };
}
