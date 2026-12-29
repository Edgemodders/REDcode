// Packing a project the way WolvenKit does, so the packed folder installs the same way. See
// docs/design/ship.md. The bridge writes the archive; everything else here is file copying.
// No VS Code imports, so the smoke script can run it.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { BridgeClient } from "./bridgeClient";
import { findProject, ProjectFolders, readProject, type ProjectInfo } from "./project";

export interface PackOptions {
  /** Empty the packed folder first, so a file removed from the project does not linger in the mod. */
  clean: boolean;
  /** Lay the mod out as a REDmod under packed/mods/<name> instead of a plain archive. */
  redmod: boolean;
  /** Other projects whose files go into the same mod (issue #67): a later one wins over an earlier one, the project itself over all. */
  add?: ProjectInfo[];
  /** An empty folder for the result, in place of the project's packed folder; clean does not apply to it. */
  into?: string;
}

/** A file more than one of the projects has. */
export interface SharedFile {
  /** The game path, or the path under the project's resources or customSounds. */
  path: string;
  /** The mod names of the projects that have it, the one whose file is in the mod last. */
  projects: string[];
}

export interface PackSummary {
  /** The archive written, or undefined when source/archive had no files. */
  archive?: string;
  archiveBytes: number;
  archiveFiles: number;
  /** Paths under source/archive with capital letters or spaces, which the game may not resolve. */
  warnings: string[];
  /** ArchiveXL files copied beside the archive, relative to source/resources. */
  archiveXl: string[];
  /** Other resource files copied into packed, relative to source/resources. */
  resources: string[];
  /** Tweak files (.tweak, .yaml, .yml) outside r6/tweaks, which TweakXL does not read; .tweak ones are also left out. */
  misplacedTweaks: string[];
  /** REDmod custom sound files copied into packed/mods/<name>/customSounds (REDcode issue #8). */
  customSounds: string[];
  /** Custom sound files the manifest lists but source/customSounds does not have; REDmod's deploy fails on them. */
  missingSounds: string[];
  /** Custom sounds are listed, but the pack is not a REDmod, so the game will not play them. */
  soundsNeedRedmod: boolean;
  /** With other projects added: the files more than one of them has. */
  shared: SharedFile[];
  /** With other projects added: custom sounds by the same name in more than one, where the last one's is used. */
  sharedSounds: string[];
  packedDir: string;
  /** Where the archive and the ArchiveXL files went. */
  archiveDir: string;
}

/** Where the archive goes: packed/archive/pc/mod, or packed/mods/<name>/archives for a REDmod. */
export function packedArchiveDir(project: ProjectInfo, redmod: boolean, packed = path.join(project.dir, ProjectFolders.packed)): string {
  return redmod ? path.join(packed, "mods", project.modName, "archives") : path.join(packed, "archive", "pc", "mod");
}

/** A project by its folder or its .cpmodproj; throws in words when there is none. */
export function projectAt(at: string): ProjectInfo {
  const isFile = at.toLowerCase().endsWith(".cpmodproj");
  if (isFile && !fs.existsSync(at)) throw new Error(`There is no project file ${at}.`);
  const project = isFile ? readProject(at) : findProject(at);
  if (!project) throw new Error(`${at} is not a WolvenKit project: it has no .cpmodproj file.`);
  return project;
}

const sameFolder = (a: string, b: string) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
const inFolder = (file: string, dir: string) => `${path.resolve(file).toLowerCase()}${path.sep}`.startsWith(`${path.resolve(dir).toLowerCase()}${path.sep}`);

/** The projects whose files go in, each once, the one that wins last. */
function sourcesOf(project: ProjectInfo, add: ProjectInfo[] = []): ProjectInfo[] {
  const others = add.filter((p, i) => !sameFolder(p.dir, project.dir) && !add.slice(i + 1).some((q) => sameFolder(p.dir, q.dir)));
  return [...others, project];
}

/** Which project's file ends at each place in the mod, and who else had one for it. */
class Winners<T extends { rel: string; from: ProjectInfo }> {
  private readonly at = new Map<string, { file: T; projects: ProjectInfo[] }>();
  put(place: string, file: T): void {
    const key = place.toLowerCase();
    const before = this.at.get(key)?.projects ?? [];
    this.at.set(key, { file, projects: [...before.filter((p) => p !== file.from), file.from] });
  }
  files(): T[] {
    return [...this.at.values()].map((e) => e.file);
  }
  shared(): SharedFile[] {
    return [...this.at.values()].filter((e) => e.projects.length > 1).map((e) => ({ path: e.file.rel, projects: e.projects.map((p) => p.modName) }));
  }
}

/**
 * Every project's game files gathered in a folder of this run's own, for one archive; the caller removes it. Hard links
 * where the drive allows, so a big project costs no space: the packer only reads them. In lower case, as game paths are:
 * folders written Base in one project and base in another are one folder here, and would take the first one's spelling.
 */
function gather(files: { file: string; rel: string }[]): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "redcode-pack-"));
  try {
    for (const f of files) {
      const to = path.join(dir, f.rel.toLowerCase());
      fs.mkdirSync(path.dirname(to), { recursive: true });
      try {
        fs.linkSync(f.file, to);
      } catch {
        fs.copyFileSync(f.file, to);
      }
    }
  } catch (e) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw e;
  }
  return dir;
}

export async function packProject(bridge: BridgeClient, project: ProjectInfo, options: PackOptions, log: (line: string) => void): Promise<PackSummary> {
  const sources = sourcesOf(project, options.add);
  const packed = options.into ? path.resolve(options.into) : path.join(project.dir, ProjectFolders.packed);
  const archiveDir = packedArchiveDir(project, options.redmod, packed);
  const summary: PackSummary = { archiveBytes: 0, archiveFiles: 0, warnings: [], archiveXl: [], resources: [], misplacedTweaks: [], customSounds: [], missingSounds: [], soundsNeedRedmod: false, shared: [], sharedSounds: [], packedDir: packed, archiveDir };

  if (options.into) {
    const holder = sources.find((p) => inFolder(packed, path.join(p.dir, "source")));
    if (holder) throw new Error(`The result cannot go into ${packed}: that is inside the source files of ${holder.modName}.`);
    if (fs.existsSync(packed) && fs.readdirSync(packed).length > 0) throw new Error(`The folder for the result is not empty: ${packed}. Give an empty one.`);
  } else if (options.clean && fs.existsSync(packed)) {
    emptyFolder(packed);
    log(`Cleaned ${packed}`);
  }
  fs.mkdirSync(packed, { recursive: true });
  if (sources.length > 1) log(`With the files of ${sources.slice(0, -1).map((p) => p.modName).join(", ")}`);

  // The archive, through WolvenKit's packer on the bridge: the project's own folder, or every project's files in one.
  const game = new Winners<{ file: string; rel: string; from: ProjectInfo }>();
  for (const from of sources) {
    const root = path.join(from.dir, ProjectFolders.archive);
    for (const file of walk(root)) {
      const rel = path.relative(root, file);
      game.put(rel, { file, rel, from });
    }
  }
  summary.shared.push(...game.shared());
  const files = game.files();
  if (files.length > 0) {
    const gathered = sources.length > 1 ? gather(files) : undefined;
    try {
      const r = await bridge.pack(gathered ?? path.join(project.dir, ProjectFolders.archive), archiveDir, project.modName);
      summary.archive = r.archive;
      summary.archiveBytes = r.bytes;
      summary.archiveFiles = r.files;
      summary.warnings = r.warnings;
      log(`Packed ${r.files.toLocaleString()} file(s) into ${r.archive} (${r.bytes.toLocaleString()} bytes)`);
      for (const w of r.warnings) {
        log(`  warning: capital letters or spaces in ${w}`);
      }
    } finally {
      if (gathered) fs.rmSync(gathered, { recursive: true, force: true });
    }
  } else {
    log(`No files under ${sources.map((p) => path.join(p.dir, ProjectFolders.archive)).join(" or ")}; no archive written`);
  }

  // Resources, by WolvenKit's rules (RED4Controller at the pinned commit), with one deviation marked.
  const redmodDir = path.join(packed, "mods", project.modName);
  const skippedTweaks: string[] = [];
  const beside = new Winners<{ file: string; rel: string; from: ProjectInfo; to: string; list: string[] }>();
  const resources = sources.flatMap((from) => {
    const root = path.join(from.dir, ProjectFolders.resources);
    return walk(root).map((file) => ({ file, rel: path.relative(root, file), from }));
  });
  for (const { file, rel, from } of resources) {
    const name = path.basename(file);
    const ext = path.extname(name).toLowerCase();
    const take = (to: string, list = summary.resources) => beside.put(to, { file, rel, from, to, list });
    if (ext === ".xl") {
      // ArchiveXL files go beside the archive.
      take(path.join(archiveDir, name), summary.archiveXl);
    } else if (name.toLowerCase() === "info.json") {
      // The REDmod manifest, written below.
    } else if (ext === ".script" || ext === ".ws") {
      // CDPR script sources: only a REDmod carries them, from resources/scripts.
      if (options.redmod && isUnder(rel, "scripts")) take(path.join(redmodDir, rel));
    } else if (ext === ".tweak") {
      if (isUnder(rel, "r6", "tweaks")) {
        // Deviation: WolvenKit leaves every .tweak out of a plain pack, which drops TweakXL's RED tweaks.
        take(path.join(packed, rel));
      } else if (options.redmod && isUnder(rel, "tweaks")) {
        take(path.join(redmodDir, rel));
      } else {
        skippedTweaks.push(rel);
        summary.misplacedTweaks.push(rel);
      }
    } else {
      // Everything else keeps its relative path under packed.
      take(path.join(packed, rel));
      if (TweakExtensions.has(ext) && !isUnder(rel, "r6", "tweaks")) summary.misplacedTweaks.push(rel);
    }
  }
  for (const f of beside.files()) {
    copy(f.file, f.to);
    f.list.push(f.rel);
  }
  summary.shared.push(...beside.shared());
  if (summary.archiveXl.length) log(`Copied ${summary.archiveXl.length} ArchiveXL file(s) to ${archiveDir}`);
  if (summary.resources.length) log(`Copied ${summary.resources.length} resource file(s) under ${packed}`);
  for (const t of summary.misplacedTweaks) {
    log(
      skippedTweaks.includes(t)
        ? `  warning: ${t} is left out, as WolvenKit does: a .tweak file is packed only from r6\\tweaks${options.redmod ? " or, for a REDmod, tweaks" : ""}`
        : `  warning: ${t} is not under r6\\tweaks, so TweakXL will not load it; move it to source\\resources\\r6\\tweaks`,
    );
  }

  // REDmod custom sounds (REDcode issue #8): WolvenKit's Sound Modding tool, and EDGEwave, keep their
  // entries under customSounds in source/resources/info.json and the WAVs in source/customSounds. As
  // WolvenKit's pack does, each entry's file goes to packed/mods/<name>/customSounds; an entry with no
  // file (mod_skip, a silence) needs none.
  // Several projects' lists are joined: a sound more than one names is the last one's.
  let entries: { sound: Record<string, unknown>; from: ProjectInfo }[] = [];
  for (const from of sources) {
    const own = customSoundsOf(from);
    const names = new Set(own.map((s) => s.name).filter((n): n is string => typeof n === "string" && n !== ""));
    const kept = entries.filter((e) => !names.has(e.sound.name as string));
    for (const e of entries) if (!kept.includes(e) && !summary.sharedSounds.includes(e.sound.name as string)) summary.sharedSounds.push(e.sound.name as string);
    entries = [...kept, ...own.map((sound) => ({ sound, from }))];
  }
  const sounds = entries.map((e) => e.sound);
  if (options.redmod) {
    const waves = new Winners<{ rel: string; from: ProjectInfo; file: string }>();
    for (const { sound: s, from: owner } of entries) {
      if (typeof s.file !== "string" || !s.file) continue;
      const from = path.join(owner.dir, CustomSoundsFolder, s.file);
      if (!fs.existsSync(from)) {
        summary.missingSounds.push(s.file);
        log(`  warning: custom sound ${s.file} (${String(s.name ?? "")}) is listed in info.json but not in ${CustomSoundsFolder}; REDmod's deploy fails on it`);
        continue;
      }
      waves.put(s.file, { rel: s.file, from: owner, file: from });
    }
    for (const w of waves.files()) {
      copy(w.file, path.join(redmodDir, "customSounds", w.rel));
      summary.customSounds.push(w.rel);
    }
    summary.shared.push(...waves.shared());
    if (summary.customSounds.length) log(`Copied ${summary.customSounds.length} custom sound(s) to ${path.join(redmodDir, "customSounds")}`);
  } else if (sounds.length) {
    summary.soundsNeedRedmod = true;
    log(`  warning: info.json lists ${sounds.length} custom sound(s), which only a REDmod carries; turn on redcode.pack.redmod`);
  }

  // A REDmod needs its manifest, written from the project file every time as WolvenKit does. Same
  // fields in the same order as WolvenKit's ModInfo; customSounds from source/resources/info.json.
  if (options.redmod) {
    const dest = path.join(redmodDir, "info.json");
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, JSON.stringify({ name: project.modName, version: project.version || "1.0", description: project.description, customSounds: sounds }, null, 2));
    log(`Wrote ${dest}`);
  }
  for (const s of summary.shared) log(`  in more than one project: ${s.path} (${s.projects.join(", ")}); ${s.projects[s.projects.length - 1]}'s is used`);
  for (const s of summary.sharedSounds) log(`  warning: more than one project has a custom sound ${s}; the last project's is used`);
  return summary;
}

/** What Pack warns of, one sentence part each: the message after a pack shows them, and the API answers them. */
export function packWarnings(summary: PackSummary): string[] {
  const { warnings, missingSounds, misplacedTweaks, sharedSounds } = summary;
  return [
    warnings.length ? `${warnings.length} path(s) have capital letters or spaces, which the game may not resolve` : "",
    missingSounds.length ? `custom sound ${missingSounds.join(", ")} ${missingSounds.length === 1 ? "is" : "are"} listed in info.json but missing from source\\customSounds, and REDmod will refuse the mod` : "",
    summary.soundsNeedRedmod ? "info.json lists custom sounds, which only a REDmod carries (turn on redcode.pack.redmod)" : "",
    misplacedTweaks.length ? `${misplacedTweaks.map((t) => path.basename(t)).join(", ")} ${misplacedTweaks.length === 1 ? "is" : "are"} not under r6\\tweaks, so TweakXL will not load ${misplacedTweaks.length === 1 ? "it" : "them"}` : "",
    sharedSounds.length ? `more than one project has the custom sound ${sharedSounds.join(", ")}, and the last project's is used` : "",
  ].filter(Boolean);
}

/** Where WolvenKit keeps a project's REDmod custom sound WAVs (Cp77Project.SoundDirectory). */
export const CustomSoundsFolder = ProjectFolders.customSounds;

/** The customSounds entries of source/resources/info.json, as written there; [] when there are none. */
export function customSoundsOf(project: ProjectInfo): Record<string, unknown>[] {
  try {
    const info = JSON.parse(fs.readFileSync(path.join(project.dir, "source", "resources", "info.json"), "utf8")) as { customSounds?: unknown };
    return Array.isArray(info.customSounds) ? info.customSounds.filter((s): s is Record<string, unknown> => !!s && typeof s === "object") : [];
  } catch {
    return [];
  }
}

/** Tweak sources TweakXL reads from r6/tweaks. */
const TweakExtensions = new Set([".tweak", ".yaml", ".yml"]);

/** True when rel starts with the given folders, compared without case. */
function isUnder(rel: string, ...folders: string[]): boolean {
  const parts = rel.split(/[\\/]/).map((p) => p.toLowerCase());
  return parts.length > folders.length && folders.every((f, i) => parts[i] === f);
}

/**
 * Deletes every file under dir and then the empty folders, keeping dir itself. A folder that
 * something has open (a File Explorer window, a terminal) cannot be removed on Windows, but its
 * files can, and an empty folder left behind does no harm. A file that is in use is an error.
 */
function emptyFolder(dir: string): void {
  for (const file of walk(dir)) {
    try {
      fs.rmSync(file, { force: true, maxRetries: 5, retryDelay: 200 });
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code ?? "";
      throw new Error(`Could not empty ${dir}: ${file} is in use (${code}). Close what has it open, such as the game or another tool, then pack again, or turn off redcode.pack.clean.`);
    }
  }
  for (const sub of folders(dir).reverse()) {
    try {
      fs.rmdirSync(sub);
    } catch {
      // Held open by something, or not empty: left in place.
    }
  }
}

/** Every folder under dir, parents before children. */
function folders(dir: string): string[] {
  const out: string[] = [];
  const pending = [dir];
  while (pending.length > 0) {
    const current = pending.shift()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (e.isDirectory()) {
        const full = path.join(current, e.name);
        out.push(full);
        pending.push(full);
      }
    }
  }
  return out;
}

function copy(from: string, to: string): void {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

/** Every file under dir, depth first, or nothing when the folder is missing. */
export function walk(dir: string): string[] {
  const out: string[] = [];
  const pending = [dir];
  while (pending.length > 0) {
    const current = pending.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const full = path.join(current, e.name);
      if (e.isDirectory()) pending.push(full);
      else out.push(full);
    }
  }
  return out.sort();
}
