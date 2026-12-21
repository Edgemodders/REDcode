// Made clips and pairs carried from one project folder to another: EDGEanim's Desk into a mod's project, and back. A
// clip's files name no path inside them, so it takes the new project's own mod folder and stays the same clip (its id).

import * as fs from "node:fs";
import * as path from "node:path";
import { addedSet, isInside, isSafeName, madeClips, recordOf, type MadeClip, type Project } from "./game";
import { bodiesOf, pairsOf, savePair, type FoundPair } from "./pair";

const onDisk = (root: string, set: string) => path.dirname(path.join(root, ...set.split("\\")));

/** The two folders a made clip is in: its sources and record, and its .anims. */
export const clipFolders = (project: Project, clip: { set: string }): { raw: string; archive: string } => ({ raw: onDisk(project.rawDir, clip.set), archive: onDisk(project.archiveDir, clip.set) });

/** The clip of this name a project already has, and whether it is the same one. */
export function clipThere(project: Project, clip: { id: string; name: string }): "same" | "another" | undefined {
  const there = recordOf(project, clip.name);
  return there ? (there.id === clip.id ? "same" : "another") : undefined;
}

/**
 * Copies a made clip into another project, in place of the one of its name there when told to. Answers it as it is there.
 * A pair of that project's own with the clip in it shows as changed then: the copy can be older than what was made for the game.
 */
export function copyClip(from: Project, clip: MadeClip, to: Project, options: { replace?: boolean } = {}): MadeClip {
  const replaces = !!clipThere(to, clip);
  if (replaces && !options.replace) throw new Error(`${to.name} already has an animation named ${clip.name}`);
  if (!isSafeName(clip.name)) throw new Error(`the animation's name is not a safe name (letters, digits, _ and - only): ${JSON.stringify(clip.name)}`);
  const here = clipFolders(from, clip);
  const there = clipFolders(to, { set: addedSet(to, clip.name) });
  // Nothing is emptied or written outside the project's own folders, whatever a record says.
  if (!isInside(to.rawDir, there.raw) || !isInside(to.archiveDir, there.archive)) throw new Error(`${clip.name} would go outside ${to.name}: not copied`);
  if (path.resolve(here.raw) === path.resolve(there.raw)) throw new Error(`${clip.name} is in ${to.name} already`);
  for (const k of ["raw", "archive"] as const) {
    if (!fs.existsSync(here[k])) throw new Error(`${clip.name} has no files in ${here[k]}`);
    fs.rmSync(there[k], { recursive: true, force: true });
    fs.cpSync(here[k], there[k], { recursive: true });
  }
  if (replaces) for (const p of pairsOf(to)) if (p.game && p.clips.some((c) => c?.id === clip.id)) savePair(to, { ...p, game: { ...p.game, made: "" } });
  return madeClips(to).find((c) => c.id === clip.id)!;
}

/** The made clips a clip's steps play, applied or waiting, by name: a timeline's block or a Layer can be another one. */
export function madeUsed(clip: Pick<MadeClip, "edits" | "draft">): string[] {
  const names = [clip.edits, clip.draft].flatMap((list) =>
    ((Array.isArray(list) ? list : []) as { clip?: unknown; source?: unknown }[]).flatMap((s) => [s?.clip, s?.source]).map((x) => (x as { made?: unknown } | null | undefined)?.made),
  );
  return [...new Set(names.filter((x): x is string => typeof x === "string" && !!x))];
}

/** The made clips these clips' steps play that are not among them, and what those play in turn. */
function alsoUsed(project: Project, clips: MadeClip[]): { clips: MadeClip[]; missing: string[] } {
  const made = madeClips(project);
  const all = [...clips];
  const missing = new Set<string>();
  // The list grows as it is read.
  for (const c of all) {
    for (const name of madeUsed(c)) {
      const set = addedSet(project, name).toLowerCase();
      const used = made.find((x) => x.set.toLowerCase() === set);
      if (!used) missing.add(name);
      else if (!all.some((x) => x.id === used.id)) all.push(used);
    }
  }
  return { clips: all.slice(clips.length), missing: [...missing] };
}

/** The made clips a clip needs to be applied again that its project does not have, by name. */
export const clipsMissing = (project: Project, clip: MadeClip): string[] => alsoUsed(project, [clip]).missing;

/** A clip and all that goes with it: the other person, the same move on other bodies, and the made clips their steps play. */
export function together(project: Project, clip: MadeClip): { clips: MadeClip[]; pairs: FoundPair[] } {
  const mine = pairsOf(project).filter((p) => p.clips.some((c) => c?.id === clip.id));
  const pairs = new Map(mine.flatMap((p) => bodiesOf(project, p)).map((p) => [p.id, p]));
  const clips = new Map([clip, ...[...pairs.values()].flatMap((p) => p.clips.filter((c): c is MadeClip => !!c))].map((c) => [c.id, c]));
  return { clips: [...clips.values(), ...alsoUsed(project, [...clips.values()]).clips], pairs: [...pairs.values()] };
}

/**
 * A pair's record into the project its two clips were copied to. What was made of it for the game stays behind; what that
 * project made of its own stays there, so its script still plays the pair, and shows as changed until it is made again.
 */
export function copyPair(from: Project, pair: FoundPair, to: Project): FoundPair {
  const old = pairsOf(to).find((p) => p.id === pair.id);
  const { file: _file, clips: _clips, game: _game, ...record } = pair;
  void from;
  return savePair(to, { ...record, ...(old ? { file: old.file, name: old.name } : {}), ...(old?.game ? { game: { ...old.game, made: "" } } : {}) });
}
