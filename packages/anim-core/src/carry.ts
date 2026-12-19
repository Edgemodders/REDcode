// Made clips and pairs carried from one project folder to another: EDGEanim's Desk into a mod's project, and back. A
// clip's files name no path inside them, so it takes the new project's own mod folder and stays the same clip (its id).

import * as fs from "node:fs";
import * as path from "node:path";
import { addedSet, madeClips, recordOf, type MadeClip, type Project } from "./game";
import { bodiesOf, pairsOf, savePair, type FoundPair } from "./pair";

const onDisk = (root: string, set: string) => path.dirname(path.join(root, ...set.split("\\")));

/** The two folders a made clip is in: its sources and record, and its .anims. */
export const clipFolders = (project: Project, clip: { set: string }): { raw: string; archive: string } => ({ raw: onDisk(project.rawDir, clip.set), archive: onDisk(project.archiveDir, clip.set) });

/** The clip of this name a project already has, and whether it is the same one. */
export function clipThere(project: Project, clip: { id: string; name: string }): "same" | "another" | undefined {
  const there = recordOf(project, clip.name);
  return there ? (there.id === clip.id ? "same" : "another") : undefined;
}

/** Copies a made clip into another project, in place of the one of its name there when told to. Answers it as it is there. */
export function copyClip(from: Project, clip: MadeClip, to: Project, options: { replace?: boolean } = {}): MadeClip {
  if (clipThere(to, clip) && !options.replace) throw new Error(`${to.name} already has an animation named ${clip.name}`);
  const here = clipFolders(from, clip);
  const there = clipFolders(to, { set: addedSet(to, clip.name) });
  if (path.resolve(here.raw) === path.resolve(there.raw)) throw new Error(`${clip.name} is in ${to.name} already`);
  for (const k of ["raw", "archive"] as const) {
    if (!fs.existsSync(here[k])) throw new Error(`${clip.name} has no files in ${here[k]}`);
    fs.rmSync(there[k], { recursive: true, force: true });
    fs.cpSync(here[k], there[k], { recursive: true });
  }
  return madeClips(to).find((c) => c.id === clip.id)!;
}

/** A clip and all that moves with it: the other person, and the same move on other bodies. */
export function together(project: Project, clip: MadeClip): { clips: MadeClip[]; pairs: FoundPair[] } {
  const mine = pairsOf(project).filter((p) => p.clips.some((c) => c?.id === clip.id));
  const pairs = new Map(mine.flatMap((p) => bodiesOf(project, p)).map((p) => [p.id, p]));
  const clips = new Map([clip, ...[...pairs.values()].flatMap((p) => p.clips.filter((c): c is MadeClip => !!c))].map((c) => [c.id, c]));
  return { clips: [...clips.values()], pairs: [...pairs.values()] };
}

/** A pair's record into the project its two clips were copied to; what was made of it for the game stays behind. */
export function copyPair(from: Project, pair: FoundPair, to: Project): FoundPair {
  const old = pairsOf(to).find((p) => p.id === pair.id);
  const { file: _file, clips: _clips, game: _game, ...record } = pair;
  void from;
  return savePair(to, { ...record, ...(old ? { file: old.file } : {}) });
}
