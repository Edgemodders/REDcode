// Pairs in a WolvenKit project (REDcode's docs/design/pair-mode.md, PM1): source\raw\<mod>\pairs\<name>.pair.json names
// two made clips and how the second stands from the first. The clips stay ordinary made clips, each with its own record.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { framesOf, writeFrames } from "./edit";
import { madeClips, referenceClip, slug, type Bridge, type MadeClip, type Project, type Rig } from "./game";
import { PairPlaceStart, pairProblem, tidyPlace, type PairPerson, type PairPlace, type PairRecord } from "./pairData";

export interface FoundPair extends PairRecord {
  /** Its file. */
  file: string;
  /** Its two clips as the project has them now, the leader's first; undefined for one that is gone. */
  clips: [MadeClip | undefined, MadeClip | undefined];
}

const pairsDir = (project: Project) => path.join(project.rawDir, slug(project.name, "mod"), "pairs");

/** The project's pairs, by name; a file that cannot be read is told to `skipped`. */
export function pairsOf(project: Project, skipped?: (file: string, why: string) => void): FoundPair[] {
  const dir = pairsDir(project);
  if (!fs.existsSync(dir)) return [];
  const made = madeClips(project);
  const find = (p: PairPerson) => made.find((c) => c.id === p.clipId) ?? made.find((c) => c.name === p.clip);
  const out: FoundPair[] = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.toLowerCase().endsWith(".pair.json")).sort()) {
    const file = path.join(dir, f);
    try {
      const r = JSON.parse(fs.readFileSync(file, "utf8")) as PairRecord;
      const why = pairProblem(r);
      if (why) skipped?.(file, why);
      else out.push({ ...r, file, clips: [find(r.people[0]), find(r.people[1])] });
    } catch (e) {
      skipped?.(file, e instanceof Error ? e.message : String(e));
    }
  }
  return out;
}

/** The pair a made clip is in, and which person it is (0 leads); a clip in several gives the one named `prefer`, else the first. */
export function pairOf(project: Project, clip: { id: string; name: string }, prefer?: string): { pair: FoundPair; person: 0 | 1 } | undefined {
  const mine = pairsOf(project).flatMap((pair) => {
    const i = pair.clips.findIndex((c) => c?.id === clip.id);
    return i < 0 ? [] : [{ pair, person: i as 0 | 1 }];
  });
  return mine.find((m) => m.pair.id === prefer) ?? mine[0];
}

const personOf = (c: MadeClip): PairPerson => ({ clip: c.name, clipId: c.id, set: c.set, rig: c.anim.rig });

/** Writes a pair's record: the clips' names and sets as they are now, the rest as given. */
export function savePair(project: Project, pair: PairRecord & { file?: string }): FoundPair {
  const made = madeClips(project);
  const clips = pair.people.map((p) => made.find((c) => c.id === p.clipId)) as FoundPair["clips"];
  const people = pair.people.map((p, i) => (clips[i] ? personOf(clips[i]!) : p)) as PairRecord["people"];
  const record: PairRecord = {
    kind: "pair",
    version: 1,
    id: pair.id,
    name: pair.name,
    people,
    place: tidyPlace(pair.place),
    ...(pair.holds?.length ? { holds: pair.holds } : {}),
    ...(pair.endAsBegan ? { endAsBegan: pair.endAsBegan } : {}),
    ...(pair.marks?.length ? { marks: pair.marks } : {}),
    ...(pair.madeBy ? { madeBy: pair.madeBy } : {}),
    ...(pair.made ? { made: pair.made } : {}),
    ...(pair.game ? { game: pair.game } : {}),
  };
  const file = pair.file ?? path.join(pairsDir(project), `${pair.name}.pair.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(record, null, 2));
  return { ...record, file, clips };
}

/** A new pair of two made clips, the leader first, under a name no pair has yet. */
export function newPair(project: Project, name: string, lead: MadeClip, other: MadeClip, place: PairPlace = PairPlaceStart): FoundPair {
  if (lead.id === other.id) throw new Error(`${lead.name} cannot be paired with itself`);
  const taken = new Set(pairsOf(project).map((p) => p.name));
  const base = slug(name, "pair");
  let free = base;
  for (let n = 2; taken.has(free) || fs.existsSync(path.join(pairsDir(project), `${free}.pair.json`)); n++) free = `${base}_${n}`;
  return savePair(project, { kind: "pair", version: 1, id: crypto.randomUUID(), name: free, people: [personOf(lead), personOf(other)], place, madeBy: "REDcode", made: new Date().toISOString() });
}

/** A pair's record out of the project. Its clips stay. */
export function removePair(pair: { file: string }): void {
  fs.rmSync(pair.file, { force: true });
}

/** A person standing still for `seconds`, on the rig: its reference clip's first frame, to start a partner from. */
export async function standingGlb(bridge: Bridge, cacheDir: string, rig: Rig, seconds: number, name: string): Promise<{ glb: Buffer; seconds: number }> {
  const f = framesOf(await referenceClip(bridge, cacheDir, rig));
  const count = Math.max(2, Math.round(seconds * f.fps) + 1);
  const hold = (m: Map<string, number[][]>) => new Map([...m].map(([k, v]) => [k, Array.from({ length: count }, () => [...v[0]])]));
  return { glb: writeFrames({ ...f, count, rot: hold(f.rot), pos: hold(f.pos) }, name), seconds: (count - 1) / f.fps };
}
