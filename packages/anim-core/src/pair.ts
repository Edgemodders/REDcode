// Pairs in a WolvenKit project (REDcode's docs/design/pair-mode.md, PM1): source\raw\<mod>\pairs\<name>.pair.json names
// two made clips and how the second stands from the first. The clips stay ordinary made clips, each with its own record.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { framesOf, writeFrames } from "./edit";
import { clipForBody } from "./body";
import { madeClips, referenceClip, rigFor, slug, type Bridge, type MadeClip, type Project, type Rig } from "./game";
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
    ...(pair.of ? { of: pair.of } : {}),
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

/** A pair's record out of the project. Its clips stay, and the same move on other bodies: the first of those leads the rest. */
export function removePair(pair: { file: string; id?: string }, project?: Project): void {
  fs.rmSync(pair.file, { force: true });
  if (!project || !pair.id) return;
  const left = pairsOf(project).filter((p) => p.of === pair.id);
  left.forEach((p, i) => savePair(project, { ...p, of: i ? left[0].id : undefined }));
}

/** A pair and the same move on other bodies, the first made first. */
export function bodiesOf(project: Project, pair: PairRecord): FoundPair[] {
  const all = pairsOf(project);
  const first = all.find((p) => p.id === pair.of) ?? all.find((p) => p.id === pair.id);
  if (!first) return [];
  return [first, ...all.filter((p) => p.of === first.id && p.id !== first.id)];
}

/** Which of the two has another body in a copy of the pair: the one who is not V, else the one who is placed. */
export function changesBody(pair: FoundPair): 0 | 1 {
  const v = pair.clips.map((c) => !!rigFor(c?.anim.rig ?? "")?.madeOn);
  return v[1] && !v[0] ? 0 : 1;
}

/**
 * The same move with the other person on another body (PM4): their clip on that body, the place, holds, end and marks as
 * the pair has them. A hold on a named place waits for the view, which knows where this body's skin is.
 */
export async function pairOnBody(bridge: Bridge, project: Project, pair: FoundPair, rig: Rig, options: { cacheDir: string }): Promise<{ pair: FoundPair; notes: string[] }> {
  const family = bodiesOf(project, pair);
  const who = changesBody(pair);
  const from = family[0].clips[who] ?? pair.clips[who];
  const lead = pair.clips[1 - who];
  if (!from || !lead) throw new Error(`${pair.people[from ? 1 - who : who].clip} is not in the project any more`);
  if (family.some((p) => p.clips[changesBody(p)]?.anim.rig.toLowerCase() === rig.rig.toLowerCase())) throw new Error(`${family[0].name} has a ${rig.label} already`);
  const end = { man_base: "man", woman_base: "woman", man_big: "big", player_man: "v", player_woman: "v" }[rig.id];
  // stand_man on the big man is stand_big, not stand_man_big.
  const base = from.name.replace(/_(man|woman|big)$/, "");
  const taken = new Set(madeClips(project).map((c) => c.name));
  let name = slug(`${base}_${end}`);
  for (let n = 2; taken.has(name); n++) name = slug(`${base}_${end}_${n}`);
  const made = await clipForBody(bridge, project, from, rig, name, options);
  const people: [MadeClip, MadeClip] = who === 1 ? [lead, made.clip] : [made.clip, lead];
  const fresh = newPair(project, `${family[0].name}_${end}`, people[0], people[1], pair.place);
  const saved = savePair(project, { ...fresh, of: family[0].id, holds: pair.holds, endAsBegan: pair.endAsBegan, marks: pair.marks });
  return { pair: saved, notes: made.notes };
}

/** A person standing still for `seconds`, on the rig: its reference clip's first frame, to start a partner from. */
export async function standingGlb(bridge: Bridge, cacheDir: string, rig: Rig, seconds: number, name: string): Promise<{ glb: Buffer; seconds: number }> {
  const f = framesOf(await referenceClip(bridge, cacheDir, rig));
  const count = Math.max(2, Math.round(seconds * f.fps) + 1);
  const hold = (m: Map<string, number[][]>) => new Map([...m].map(([k, v]) => [k, Array.from({ length: count }, () => [...v[0]])]));
  return { glb: writeFrames({ ...f, count, rot: hold(f.rot), pos: hold(f.pos) }, name), seconds: (count - 1) / f.fps };
}
