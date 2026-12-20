// What EDGEanim does with animations: new ones on the Desk (a figure standing still, words, a GLB, a copy of a game clip),
// and carrying them between the Desk, a project and the Library. anim-core does the work over REDcode's running REDbridge.
// No VS Code imports, so scripts/unit.mjs and scripts/desk-check.mjs run it.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as anim from "../../../packages/anim-core/src/index";

/** Where EDGEanim keeps its own things, as EDGEfab does: an assistant and another VS Code window see the same Desk. */
export const home = (): string => process.env.EDGEANIM_HOME || path.join(process.env.LOCALAPPDATA || os.homedir(), "EDGEanim");
export const cacheDir = (): string => path.join(home(), "cache");

/** The Desk: a project folder of its own, so a clip there is the same files as in a mod's project. */
export const desk = (): anim.Project => anim.ensureProject(path.join(home(), "desk"), "Desk");

export interface Made {
  name: string;
  /** Its .anims on disk, which the animation editor opens. */
  file: string;
  notes: string[];
  /** US dollars, for words. */
  cost?: number;
}

const fileOf = (p: anim.Project, set: string) => path.join(p.archiveDir, ...set.split("\\"));
const rigOf = (id: string): anim.Rig => {
  const r = (anim.Rigs as Record<string, anim.Rig | undefined>)[id];
  if (!r) throw new Error(`No body ${id}`);
  return r;
};
/** A name nothing on the Desk has. */
export const freeName = (p: anim.Project, wanted: string): string => anim.freeName(wanted, (n) => !!anim.recordOf(p, n), "", "animation");

/** A figure standing still, to pose and animate from nothing. */
export async function fromScratch(bridge: anim.Bridge, o: { rig: string; seconds: number; name?: string }): Promise<Made> {
  const p = desk();
  const rig = rigOf(o.rig);
  const name = freeName(p, o.name || "new_animation");
  const s = await anim.standingGlb(bridge, cacheDir(), rig, Math.min(60, Math.max(0.5, o.seconds)), name);
  const r = await anim.addClip(bridge, p, rig, name, s.glb, { seconds: s.seconds, license: { source: "game", note: `Started from the game's own ${rig.referenceClip}, standing still: for mods of the game, as any game file` } }, { record: { source: "standing", set: rig.referenceSet, clip: rig.referenceClip, made: new Date().toISOString() } });
  return { name, file: fileOf(p, r.set), notes: r.notes };
}

/** A .glb on the game's own skeleton. */
export async function fromGlb(bridge: anim.Bridge, o: { rig: string; file: string; name?: string }): Promise<Made> {
  const p = desk();
  const rig = rigOf(o.rig);
  const name = freeName(p, o.name || path.basename(o.file).replace(/\.(anims\.)?glb$/i, ""));
  const motion = fs.readFileSync(o.file);
  const { glb, report } = await anim.fitFor(bridge, cacheDir(), rig, anim.readGlb(motion), name);
  const notes: string[] = [];
  if (report.missingBones.length) notes.push(`${report.missingBones.length} of the body's bones are not in the file and keep their rest pose: ${report.missingBones.slice(0, 6).join(", ")}${report.missingBones.length > 6 ? "…" : ""}.`);
  if (!rig.madeOn && report.restDifference.degrees > 1) notes.push(`The file's rest pose differs from the game's by up to ${report.restDifference.degrees.toFixed(0)}° (${report.restDifference.bone}): is it on the game's skeleton?`);
  const r = await anim.addClip(bridge, p, rig, name, glb, { seconds: report.duration, fps: 30, license: { source: "own", note: `From ${path.basename(o.file)}, imported in EDGEanim` } }, { motion, record: { source: "glb", file: path.basename(o.file), made: new Date().toISOString() } });
  return { name, file: fileOf(p, r.set), notes: [...notes, ...r.notes] };
}

/** Words, through the service the modder has a key for. */
export async function fromWords(bridge: anim.Bridge, o: { key: string; rig: string; prompt: string; seconds: number; model?: string; inPlace?: boolean; upperBodyOnly?: boolean; name?: string; onStage?: (stage: string) => void }): Promise<Made> {
  const p = desk();
  const name = freeName(p, o.name || anim.clipNameFor(o.prompt));
  const r = await anim.generate({ bridge, uthana: anim.uthana(o.key), key: o.key, rig: rigOf(o.rig), project: p, cacheDir: cacheDir(), prompt: o.prompt, length: o.seconds, model: o.model as anim.Model | undefined, inPlace: o.inPlace, upperBodyOnly: o.upperBodyOnly, name, onStage: (s) => o.onStage?.(s) });
  return { name, file: fileOf(p, r.set), notes: r.notes, cost: r.cost };
}

/** The clips of a game set and the body they are for. */
export async function gameClips(bridge: anim.Bridge, set: string): Promise<{ rig?: anim.Rig; rigPath: string; clips: { name: string; duration: number }[] }> {
  const r = await bridge.request<{ items?: { rig?: string | null; clips?: { name: string; duration: number }[] }[] }>("anims.info", { files: [set] });
  const i = r.items?.[0];
  return { rig: i?.rig ? anim.rigFor(i.rig) : undefined, rigPath: i?.rig ?? "", clips: i?.clips ?? [] };
}

/** A copy of one of the game's clips on the Desk, ready to change. */
export async function fromGame(bridge: anim.Bridge, o: { rig: anim.Rig; set: string; clip: string }): Promise<Made> {
  const p = desk();
  const name = freeName(p, o.clip);
  const r = await anim.makeFromGame(bridge, p, o.rig, name, [{ set: o.set, clip: o.clip }], { cacheDir: cacheDir() });
  return { name, file: fileOf(p, r.set), notes: r.notes };
}

// ---- carrying ----

const clipIn = (p: anim.Project, id: string): anim.MadeClip => {
  const c = anim.madeClips(p).find((x) => x.id === id);
  if (!c) throw new Error("That animation is not there any more");
  return c;
};

const together = (p: anim.Project, id: string) => anim.together(p, clipIn(p, id));

/** What putting a clip in a project would write over: the names there already, the same animation or another. */
export function clashes(from: anim.Project, id: string, projectDir: string): { name: string; same: boolean }[] {
  const to = anim.projectAt(projectDir);
  return together(from, id).clips.flatMap((c) => {
    const there = anim.clipThere(to, c);
    return there ? [{ name: c.name, same: there === "same" }] : [];
  });
}

/**
 * A clip from one project folder into another, with the other person of its pair, on every body, and the animations their
 * timelines play. Answers the clip as it is there.
 */
export function carry(from: anim.Project, id: string, projectDir: string, replace: boolean): { file: string; names: string[] } {
  const to = anim.projectAt(projectDir);
  const all = together(from, id);
  const there = all.clips.map((c) => anim.copyClip(from, c, to, { replace }));
  for (const pair of all.pairs) anim.copyPair(from, pair, to);
  return { file: fileOf(to, there[0].set), names: there.map((c) => c.name) };
}

/** The folders a clip is in, for the Recycle Bin; a pair it is in goes with it, its other clip stays. */
export function partsOf(p: anim.Project, id: string): string[] {
  const c = clipIn(p, id);
  const f = anim.clipFolders(p, c);
  const pairs = anim.pairsOf(p).filter((x) => x.clips.some((y) => y?.id === c.id)).map((x) => x.file);
  return [f.raw, f.archive, ...pairs].filter((x) => fs.existsSync(x));
}

/**
 * A clip as the Library takes it, under a folder of its own: two mods that take it never share a game path by chance. An
 * item holds one clip: `needs` names the others its timeline plays, which have to be there too for it to be changed.
 */
export function forLibrary(p: anim.Project, id: string): { name: string; rawDir: string; archiveDir: string; rel: string; needs: string[]; record: Record<string, unknown> & { kind: "anim"; id: string; name?: string; anim: Record<string, unknown> } } {
  const c = clipIn(p, id);
  const f = anim.clipFolders(p, c);
  return { name: c.name, rawDir: f.raw, archiveDir: f.archive, rel: `anim_${c.id.replace(/[^a-z0-9]/gi, "").slice(0, 8).toLowerCase()}/anims/${c.name}`, needs: anim.madeUsed(c), record: JSON.parse(fs.readFileSync(c.record, "utf8")) };
}

/** A Library item's clip, from the folder the item is; none when its .anims is not there to play. */
export const inLibrary = (itemDir: string): anim.MadeClip | undefined => {
  const p: anim.Project = { dir: itemDir, name: "Library", archiveDir: path.join(itemDir, "source", "archive"), rawDir: path.join(itemDir, "source", "raw") };
  return anim.madeClips(p).find((c) => fs.existsSync(fileOf(p, c.set)));
};

/**
 * A Library item's clip on the Desk; one that is there already is left as it is, with its changes. `needs` names the
 * animations its timeline plays that the Desk does not have: without them it plays, but cannot be changed.
 */
export function libraryToDesk(itemDir: string): { file: string; name: string; already: boolean; needs: string[] } {
  const p = desk();
  const clip = inLibrary(itemDir);
  if (!clip) throw new Error("This Library item has no animation in it that EDGEanim can read");
  const there = anim.madeClips(p).find((c) => c.id === clip.id);
  if (there) return { file: fileOf(p, there.set), name: there.name, already: true, needs: anim.clipsMissing(p, there) };
  if (anim.recordOf(p, clip.name)) throw new Error(`The Desk has another animation named ${clip.name}: take it off the Desk first`);
  const from: anim.Project = { dir: itemDir, name: "Library", archiveDir: path.join(itemDir, "source", "archive"), rawDir: path.join(itemDir, "source", "raw") };
  const c = anim.copyClip(from, clip, p);
  return { file: fileOf(p, c.set), name: c.name, already: false, needs: anim.clipsMissing(p, c) };
}
