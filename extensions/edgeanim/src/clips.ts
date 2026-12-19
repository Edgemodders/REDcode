// The open project's made clips and pairs as EDGEanim lists them, read from their own records (anim-core). No VS Code
// imports, so scripts/unit.mjs runs it.

import * as path from "node:path";
import { exitsOf, madeClips, pairsOf, projectAt, rigFor, stepsDiffer, type MadeClip } from "../../../packages/anim-core/src/index";

export interface ClipRow {
  id: string;
  name: string;
  /** "Woman (average)", "V (man)"; the rig file's name for one anim-core does not know. */
  who: string;
  seconds: number;
  /** The .anims file on disk: what REDcode's animation editor opens. */
  file: string;
  /** Steps changed in the editor and not applied yet. */
  unapplied: boolean;
  /** When it was last changed, or made: an ISO time. */
  changed: string;
  /** How it began: "from words", "from a GLB", "from the game". */
  from: string;
  /** The words it was made from. */
  prompt?: string;
  /** The clip it plays backwards (an exit clip). */
  exitOf?: string;
  /** Clips that play this one backwards. */
  exits: string[];
  /** The other person, when it is one of a pair. */
  pairedWith?: string;
}

const origin = (c: MadeClip): string => {
  const s = (c.source ?? {}) as Record<string, unknown>;
  if (c.exitOf) return `${c.exitOf.clip} backwards`;
  if (typeof s.prompt === "string") return "from words";
  if (s.source === "glb") return "from a GLB";
  if (s.source === "standing") return "from scratch";
  if (s.source === "body") return `${String(s.clip)} on another body`;
  return s.source || s.pieces ? "from the game" : "";
};

/** Every made clip of a project, the last changed first. */
export function clipRows(projectDir: string): ClipRow[] {
  const project = projectAt(projectDir);
  const clips = madeClips(project);
  const pairs = pairsOf(project);
  return clips
    .map((c): ClipRow => {
      // Several when the same move is there for other bodies.
      const others = pairs.filter((p) => p.clips.some((x) => x?.id === c.id)).flatMap((p) => p.clips.filter((x) => x && x.id !== c.id).map((x) => x!.name));
      const prompt = (c.source as Record<string, unknown> | undefined)?.prompt;
      return {
        id: c.id,
        name: c.name,
        who: rigFor(c.anim.rig)?.label ?? c.anim.rig.split("\\").pop() ?? c.anim.rig,
        seconds: c.anim.seconds,
        file: path.join(project.archiveDir, ...c.set.split("\\")),
        unapplied: stepsDiffer(c.draft, c.edits, c.anim.seconds),
        changed: c.edited ?? c.made ?? "",
        from: origin(c),
        ...(typeof prompt === "string" ? { prompt } : {}),
        ...(c.exitOf ? { exitOf: c.exitOf.clip } : {}),
        exits: exitsOf(project, c.name).map((x) => x.name),
        ...(others.length ? { pairedWith: others.join(" and ") } : {}),
      };
    })
    .sort((a, b) => b.changed.localeCompare(a.changed) || a.name.localeCompare(b.name));
}

/** The clip whose own set a file is. */
export const clipOfFile = (rows: ClipRow[], file: string): ClipRow | undefined => {
  const want = path.resolve(file).toLowerCase();
  return rows.find((r) => path.resolve(r.file).toLowerCase() === want);
};

/** What words cost, by model: the service's prices on 2026-11-22, charged only for a finished clip. */
export { cost, Models, Rigs } from "../../../packages/anim-core/src/index";
