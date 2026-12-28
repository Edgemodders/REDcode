// The game's side: the rigs anim-core knows, game files exported through REDbridge into a cache, the stand-in
// character for Uthana, and adding or replacing a clip in a project through REDbridge's import.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { applyEdits, framesOf, writeFrames, type EditReport, type EditStep } from "./edit";
import { actionCameraOf, viewLookAt, type ActionCamera, type LayerSource, type TimelineStep } from "./timeline";
import { clipOf, readGlb, writeGlb, type Glb } from "./glb";
import { fitClip, type FitOptions, type FitReport } from "./fit";
import { applyControlRig, controlRigJson, controlRigOf, learnControlRig, type ControlRig } from "./controls";
import { heldEvents, propEvents, reversedProps, writeClipEvents, type ClipEvent } from "./events";
import { cameraPlan, clipCameraPlace, lookOnPose, shownCameraPlace, type CameraPlan } from "./camera";
import type { HeadView } from "./controls";
import { len, skeletonOf, sub, worldAt } from "./pose";
import type { Uthana } from "./uthana";

/** What anim-core needs of REDbridge: REDcode's BridgeClient has request; REDnode's kernel.bridge() has call. */
export interface Bridge {
  request<T = any>(method: string, params?: Record<string, unknown>): Promise<T>;
}

/** Either kind of REDbridge client as a Bridge. */
export function asBridge(client: object): Bridge {
  const b = client as { request?: unknown; call?: unknown };
  if (typeof b.request === "function") return client as Bridge;
  if (typeof b.call === "function") {
    const call = b.call as (method: string, params?: Record<string, unknown>) => Promise<any>;
    return { request: (m, p) => call.call(client, m, p) };
  }
  throw new Error("Not a REDbridge client: it has neither request nor call");
}

const BS = "\\";
const at = (...parts: string[]) => parts.join(BS);

/** A rig made clips can go on: its base body and a standing idle clip on it, the reference for the fit. */
export interface Rig {
  id: "man_base" | "woman_base" | "man_big" | "player_man" | "player_woman";
  label: string;
  /**
   * For V's skeletons: the NPC rig a motion is made on (Uthana's stand-in), whose 72 bones V's skeleton has; the
   * clip then gets V's control bones from controls.ts. NPC clips do not play on V (REDnode #47's test, 2026-11-23).
   */
  madeOn?: "man_base" | "woman_base";
  rig: string;
  deformations: string;
  body: string;
  referenceSet: string;
  referenceClip: string;
}

export const Rigs: Record<Rig["id"], Rig> = {
  man_base: {
    id: "man_base",
    label: "Man (average)",
    rig: at("base", "characters", "base_entities", "man_base", "man_base.rig"),
    deformations: at("base", "characters", "base_entities", "man_base", "deformations_rigs", "man_base_deformations.rig"),
    body: at("base", "characters", "common", "base_bodies", "man_average", "t0_000_ma_base__full.mesh"),
    referenceSet: at("base", "animations", "npc", "generic_characters", "male_average", "interactive_scene", "generic_male_average__stand__2h_on_sides__01.anims"),
    referenceClip: "stand__2h_on_sides__01",
  },
  woman_base: {
    id: "woman_base",
    label: "Woman (average)",
    rig: at("base", "characters", "base_entities", "woman_base", "woman_base.rig"),
    deformations: at("base", "characters", "base_entities", "woman_base", "deformations_rigs", "woman_base_deformations.rig"),
    body: at("base", "characters", "common", "base_bodies", "woman_average", "t0_000_wa_base__full.mesh"),
    referenceSet: at("base", "animations", "npc", "generic_characters", "female_average", "interactive_scene", "generic_female_average__stand__2h_on_sides__02.anims"),
    // Her __01 set has only variations (warm-ups, exercises); __02 is one plain standing idle.
    referenceClip: "stand__2h_on_sides__02",
  },
  // PM4 (2026-12-18): the same 72 nodes as man_base by name, longer and broader. His __02 is one plain standing idle.
  man_big: {
    id: "man_big",
    label: "Big man",
    rig: at("base", "characters", "base_entities", "man_big", "man_big.rig"),
    deformations: at("base", "characters", "base_entities", "man_big", "deformations_rigs", "man_big_deformations.rig"),
    body: at("base", "characters", "common", "base_bodies", "man_big", "t0_000_mb_base__full.mesh"),
    referenceSet: at("base", "animations", "npc", "generic_characters", "male_big", "interactive_scene", "generic_male_big__stand__2h_on_sides__02.anims"),
    referenceClip: "stand__2h_on_sides__02",
  },
  // V (Probe E, 2026-11-29): V's skeletons, 153 nodes, the NPC rig's 72 within 1 cm and 81 control bones. The
  // reference is V's own wave from the standing set, which both skeletons have, its first frame a plain stand; the
  // set's other clips teach the control rig. V's bodies export skinned with the NPC deformations rigs.
  player_man: {
    id: "player_man",
    label: "V (man)",
    madeOn: "man_base",
    rig: at("base", "characters", "entities", "player", "player_man_skeleton.rig"),
    deformations: at("base", "characters", "base_entities", "man_base", "deformations_rigs", "man_base_deformations.rig"),
    body: at("base", "characters", "common", "player_base_bodies", "player_man_average", "t0_000_pma_base__full.mesh"),
    referenceSet: at("base", "animations", "player", "interactive_scene", "player_male__stand__2h_on_sides.anims"),
    referenceClip: "stand__2h_on_sides__01__rh_hi__01",
  },
  player_woman: {
    id: "player_woman",
    label: "V (woman)",
    madeOn: "woman_base",
    rig: at("base", "characters", "entities", "player", "player_woman_skeleton.rig"),
    deformations: at("base", "characters", "base_entities", "woman_base", "deformations_rigs", "woman_base_deformations.rig"),
    body: at("base", "characters", "common", "player_base_bodies", "player_female_average", "t0_000_pwa_base__full.mesh"),
    referenceSet: at("base", "animations", "player", "interactive_scene", "player_female__stand__2h_on_sides.anims"),
    referenceClip: "stand__2h_on_sides__01__rh_hi__01",
  },
};

/** The rigs a made clip can be for: the NPC rigs, then V's. */
export const isPlayerRig = (rig: Rig) => !!rig.madeOn;

/** The rig anim-core knows for a rig path, or undefined. */
export function rigFor(rigPath: string): Rig | undefined {
  const r = rigPath.toLowerCase();
  return Object.values(Rigs).find((x) => x.rig === r);
}

const mtime = (f: string) => {
  try {
    return fs.statSync(f).mtimeMs;
  } catch {
    return 0;
  }
};

/** Empties the cache when the game the bridge has loaded changed (another folder, or a patch). */
async function cacheReady(bridge: Bridge, cacheDir: string): Promise<void> {
  const info = await bridge.request<{ gameDir?: string | null }>("bridge.info");
  let stamp = "no game";
  if (info?.gameDir) {
    try {
      const s = fs.statSync(path.join(info.gameDir, "bin", "x64", "Cyberpunk2077.exe"));
      stamp = `${path.resolve(info.gameDir).toLowerCase()}|${s.size}|${Math.round(s.mtimeMs)}`;
    } catch {
      stamp = `${path.resolve(info.gameDir).toLowerCase()}|no exe`;
    }
  }
  const file = path.join(cacheDir, "stamp.txt");
  let old = "";
  try {
    old = fs.readFileSync(file, "utf8").trim();
  } catch {
    // none yet
  }
  if (old === stamp) return;
  fs.rmSync(cacheDir, { recursive: true, force: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(file, `${stamp}\n`);
}

/** A game file exported through REDbridge into cacheDir, from the cache when it is newer than the extracted file. */
export async function exportGame(bridge: Bridge, cacheDir: string, gamePath: string, ext: string, options: Record<string, unknown> | null, variant: string): Promise<string> {
  await cacheReady(bridge, cacheDir);
  const archiveDir = path.join(cacheDir, "game");
  const file = path.join(archiveDir, ...gamePath.split(BS));
  if (!fs.existsSync(file)) await bridge.request("archive.extract", { path: gamePath, outFile: file });
  const rawDir = path.join(cacheDir, "raw", variant);
  const rel = path.relative(archiveDir, file);
  const out = path.join(rawDir, rel.slice(0, rel.length - path.extname(rel).length) + ext);
  if (mtime(out) > mtime(file)) return out;
  const r = await bridge.request<{ ok: boolean; written?: string[] }>("project.export", { file, archiveDir, rawDir, options });
  if (!r.ok || !fs.existsSync(out)) throw new Error(`REDbridge could not export ${gamePath}${r.written?.length ? `; it wrote ${r.written.join(", ")}` : ""}`);
  return out;
}

/** The rig's reference clip, alone, from its set exported through REDbridge. */
export async function referenceClip(bridge: Bridge, cacheDir: string, rig: Rig): Promise<Glb> {
  return clipOf(await exportGame(bridge, cacheDir, rig.referenceSet, ".anims.glb", {}, "anims"), rig.referenceClip);
}

/**
 * V's control rig for a V rig (controls.ts), learnt from the clips of its reference set and kept beside the set's
 * export in the cache (the cache empties when the game changes); undefined for an NPC rig.
 */
export async function controlRigFor(bridge: Bridge, cacheDir: string, rig: Rig): Promise<ControlRig | undefined> {
  if (!rig.madeOn) return undefined;
  const file = await exportGame(bridge, cacheDir, rig.referenceSet, ".anims.glb", {}, "anims");
  const kept = `${file}.${rig.id}.controls.json`;
  if (mtime(kept) > mtime(file)) {
    const cached = controlRigOf(fs.readFileSync(kept, "utf8"));
    // A rig learnt before PS4 has no camera-on-the-head rule: learnt again once.
    if (cached.headView) return cached;
  }
  const all = readGlb(fs.readFileSync(file));
  const names = (all.json.animations ?? []).map((a) => a.name ?? "").filter(Boolean);
  const clips = names.map((n) => framesOf(clipOf(file, n))).filter((f) => f.count > 1);
  const body = new Set((await referenceClip(bridge, cacheDir, Rigs[rig.madeOn])).json.nodes.map((n) => n.name ?? ""));
  const controls = learnControlRig(clips, body, framesOf(clipOf(file, rig.referenceClip)));
  fs.writeFileSync(kept, controlRigJson(controls));
  return controls;
}

/**
 * A clip on a V rig with its control bones worked out from its body (a clip on an NPC rig as it is). view: the
 * steps' "view" step (PS4), the first person camera on the head and its looks.
 */
export async function withControls(bridge: Bridge, cacheDir: string, rig: Rig, glb: Buffer, name: string, view?: ViewStep, camera?: CameraPlan, ownCamera?: boolean): Promise<Buffer> {
  const controls = await controlRigFor(bridge, cacheDir, rig);
  if (!controls) return glb;
  const f = framesOf(readGlb(glb));
  // The Camera track takes the place of an older view step.
  const options = camera ? { camera } : view ? { follow: !!view.follow, ...(view.keys?.length ? { look: (i: number) => viewLookAt(view.keys, i / f.fps) } : {}) } : {};
  return writeFrames(applyControlRig(f, controls, undefined, { ...options, ...(ownCamera ? { ownCamera } : {}) }), name);
}

type ViewStep = Extract<TimelineStep, { step: "view" }>;

/**
 * A motion fitted onto a rig (fit.ts) against the rig's reference clip; for V, with the control bones worked out,
 * which the motion lacks without being missing.
 */
export async function fitFor(bridge: Bridge, cacheDir: string, rig: Rig, motion: Glb, name: string, options: FitOptions = {}): Promise<{ glb: Buffer; report: FitReport }> {
  const fitted = fitClip(motion, await referenceClip(bridge, cacheDir, rig), name, options);
  const controls = await controlRigFor(bridge, cacheDir, rig);
  if (!controls) return fitted;
  const ctl = new Set(controls.rules.map((r) => r.bone));
  const glb = writeFrames(applyControlRig(framesOf(readGlb(fitted.glb)), controls), name);
  const computed = controls.rules.filter((r) => r.pos || r.rot).length;
  return { glb, report: { ...fitted.report, missingBones: fitted.report.missingBones.filter((b) => !ctl.has(b)), controls: { computed, held: controls.rules.length - computed } } };
}

/** The stand-in: the rig's base body skinned on the rig and its deformations rig, without materials (about 2 MB). */
export async function standInGlb(bridge: Bridge, cacheDir: string, rig: Rig): Promise<string> {
  return exportGame(bridge, cacheDir, rig.body, ".glb", { rigs: [rig.rig, rig.deformations], meshMaterials: false }, "rigged");
}

/** Where the stand-in characters' ids are kept, by rig and by a fingerprint of the key (never the key). */
export function charactersFile(env: NodeJS.ProcessEnv = process.env): string {
  const local = env.LOCALAPPDATA ?? path.join(env.USERPROFILE ?? "", "AppData", "Local");
  return path.join(local, "Edgemodders", "anim", "characters.json");
}

export const keyFingerprint = (key: string) => crypto.createHash("sha256").update(key).digest("hex").slice(0, 16);

/**
 * The Uthana character for the rig, uploading its stand-in once per Uthana account (auto-rig off, so Uthana keeps
 * the game's bone names and rest pose). Uthana answers the same id for the same file, so a lost record costs only
 * an upload.
 */
export async function standIn(bridge: Bridge, client: Uthana, key: string, forRig: Rig, cacheDir: string, store = charactersFile()): Promise<{ id: string; uploaded: boolean }> {
  // A clip for V is made on the NPC rig V's skeleton holds: the same stand-in, no second upload.
  const rig = forRig.madeOn ? Rigs[forRig.madeOn] : forRig;
  let known: Record<string, { id: string; at: string }> = {};
  try {
    known = JSON.parse(fs.readFileSync(store, "utf8"));
  } catch {
    // none yet
  }
  const slot = `${keyFingerprint(key)}/${rig.id}`;
  if (known[slot]?.id) return { id: known[slot].id, uploaded: false };
  const bytes = fs.readFileSync(await standInGlb(bridge, cacheDir, rig));
  const c = await client.createCharacter(`edge_${rig.id}`, `edge_${rig.id}.glb`, bytes);
  known[slot] = { id: c.id, at: new Date().toISOString() };
  fs.mkdirSync(path.dirname(store), { recursive: true });
  fs.writeFileSync(store, JSON.stringify(known, null, 2));
  return { id: c.id, uploaded: true };
}

/** A WolvenKit project's folders. */
export interface Project {
  /** The folder with the .cpmodproj. */
  dir: string;
  name: string;
  archiveDir: string;
  rawDir: string;
}

export function projectAt(dir: string): Project {
  const proj = fs.existsSync(dir) ? fs.readdirSync(dir).find((f) => f.toLowerCase().endsWith(".cpmodproj")) : undefined;
  const name = proj ? proj.slice(0, -".cpmodproj".length) : path.basename(dir);
  return { dir, name, archiveDir: path.join(dir, "source", "archive"), rawDir: path.join(dir, "source", "raw") };
}

/** A new WolvenKit project (CP77Mod, WolvenKit's layout), or the one already there. */
export function ensureProject(dir: string, name = path.basename(dir)): Project {
  for (const d of ["source/archive", "source/raw", "source/resources", "packed"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
  if (!fs.readdirSync(dir).some((f) => f.toLowerCase().endsWith(".cpmodproj"))) {
    const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    fs.writeFileSync(
      path.join(dir, `${name}.cpmodproj`),
      `<?xml version="1.0" encoding="utf-8"?>\r\n<CP77Mod xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">\r\n  <Name>${x(name)}</Name>\r\n  <ModName>${x(name)}</ModName>\r\n  <Author></Author>\r\n  <Email />\r\n  <Description />\r\n  <Version>1.0.0</Version>\r\n</CP77Mod>\r\n`,
    );
  }
  return projectAt(dir);
}

/** The longest a made name gets: game paths hold a clip's name several times. */
export const NameLength = 40;

/**
 * Whether a clip's or a pair's name is safe as a folder or file name: letters, digits, _ and -, nothing else, so never
 * a path (no \, /, : or ..). A record read from a file names its own clip; one from someone else's Library item could
 * name a folder outside the project, which copyClip would empty (a modder's report, 2026-12-21).
 */
export const isSafeName = (name: unknown): name is string => typeof name === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(name);

/** Whether a path lies inside a folder, below it (not the folder itself). */
export function isInside(folder: string, target: string): boolean {
  const rel = path.relative(path.resolve(folder), path.resolve(target));
  return !!rel && !rel.startsWith("..") && !path.isAbsolute(rel);
}

/** A name as a game path part: lowercase letters, digits and _. */
export function slug(text: string, fallback = "clip"): string {
  const s = text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, NameLength).replace(/_+$/g, "");
  return s || fallback;
}

/**
 * A name with an end, such as _partner, that is not taken yet: wave_partner, wave_partner_2, and with no end wave,
 * wave_2. The name is cut to make room, never the end: slug would cut the end off a long name and give the same one for
 * every number.
 */
export function freeName(name: string, taken: (name: string) => boolean, end = "", fallback = "clip"): string {
  const base = slug(name, fallback);
  for (let n = 1; ; n++) {
    const tail = `${end ? `_${end}` : ""}${n > 1 ? `_${n}` : ""}`;
    const free = base.slice(0, NameLength - tail.length).replace(/_+$/, "") + tail;
    if (!taken(free)) return free;
  }
}

/**
 * A made clip's own set: <mod>\anims\<name>\<name>.anims, one clip per set, as EDGEfab and EDGEdirector agreed for a
 * made animation in a project (EDGEfab #7, 2026-11-16; the owner chose it for REDcode on 2026-11-22).
 */
export function addedSet(project: Project, clip: string): string {
  return at(slug(project.name, "mod"), "anims", clip, `${clip}.anims`);
}

/**
 * The facts of a made animation, as EDGEfab #7 agreed them and EDGEdirector reads them from the record
 * source\raw\<mod>\anims\<name>\<name>.edgefab.json, beside the clip <name>.glb.
 */
export interface AnimRecord {
  kind: "anim";
  /** Made once, kept for good: EDGEdirector's clips name the animation by it. */
  id: string;
  name: string;
  anim: {
    rig: string;
    seconds: number;
    fps: number;
    rootMotion: boolean;
    loop: boolean;
    name: string;
    /** Loop from here (the timeline's loopFrom): the clip plays once, then loopClip, the clip from loopFrom on, repeats. */
    loopFrom?: number;
    /** The clip of the same set that repeats after this one, `<name>_loop`. */
    loopClip?: string;
  };
  /** Which tool made it, and from what (REDcode's own fields; readers skip what they do not know). */
  madeBy?: string;
  made?: string;
  source?: Record<string, unknown>;
  /** Where the motion came from and on what terms, shaped like EDGEfab's prop records' license (EDGEfab #7). */
  license?: { source: string; plan?: string; terms?: string; note: string };
  /**
   * Set when the clip is edited, by REDcode's Animation Editor or EDGEfab (EDGEfab #7): the steps, run in order on
   * the clip as made (<name>.base.glb). A clip with edits is not made again without asking.
   */
  edited?: string;
  edits?: unknown[];
  /** Its motion came from outside last, such as a save from Blender (REDcode's own field): not a step that can be done again. */
  reshaped?: { by: string; at: string };
  /** When the clip was last built from its steps, or from no steps at all (REDcode's own field): see changedAt. */
  applied?: string;
  /**
   * When changes made to the set itself, in REDcode's tree, were last saved (REDcode's own field). A rebuild makes the
   * set new from the clip's steps and loses them, so it is asked first; the rebuild takes the mark away.
   */
  treeEdited?: string;
  /**
   * The Action Camera on Apply (REDcode's own field): where a mod's camera stands and looks while the clip plays, in the
   * game's axes from the clip's root at its start, and its glides out of V's eyes and back (timeline.ts actionCameraOf).
   */
  actionCamera?: ActionCamera;
  /**
   * Steps changed in REDcode's Edit tab or timeline and not applied yet (REDcode's own field): kept as they change,
   * so closing the tab loses nothing; Apply, Undo and Redo clear it. The clip still plays `edits`.
   */
  draft?: unknown[];
  /**
   * REDcode's own field: V's first person camera stays as the clip as made has it (an exit clip, made by playing a
   * clip backwards, whose camera was worked out already); its steps work on top of it.
   */
  ownCamera?: boolean;
  /** REDcode's own field, on an exit clip: the clip it plays backwards, and that clip's Apply it was made from. */
  exitOf?: { clip: string; set: string; applied?: string };
}

/** Thrown when a clip about to be made again or replaced has EDGEfab's edits, and the caller did not allow it. */
export class EditedClipError extends Error {
  constructor(
    readonly clip: string,
    readonly record: AnimRecord,
  ) {
    super(`${clip} has edits (${(record.edits ?? []).map((e) => (e as { step?: string })?.step ?? "?").join(", ") || (record.treeEdited ? "in its tree" : "edited")}), which making it again would lose`);
    this.name = "EditedClipError";
  }
}

/** The record of a made clip in the project, or undefined when there is none. */
export function recordOf(project: Project, clip: string, set = addedSet(project, clip)): AnimRecord | undefined {
  const file = path.join(path.dirname(path.join(project.rawDir, ...set.split(BS))), `${clip}.edgefab.json`);
  try {
    const r = JSON.parse(fs.readFileSync(file, "utf8")) as AnimRecord;
    return r?.kind === "anim" ? r : undefined;
  } catch {
    return undefined;
  }
}

/**
 * When a clip's motion last changed. `edited` alone does not say: it goes when a clip has no steps left, as after an Undo
 * to the clip as made or a save from Blender. The latest of the three, as an older REDcode or redcode-mcp writes a new
 * `edited` and leaves the `applied` it finds.
 */
export const changedAt = (r: Pick<AnimRecord, "applied" | "edited" | "made">): string => [r.applied, r.edited, r.made].reduce<string>((last, x) => (x && x > last ? x : last), "");

/** Whether a record carries edits (the Animation Editor's, EDGEfab's, or saved in the set's tree), which making the clip again would lose. */
export const hasEdits = (r: AnimRecord | undefined) => !!r && (!!r.edited || (Array.isArray(r.edits) && r.edits.length > 0) || (Array.isArray(r.draft) && r.draft.length > 0) || !!r.treeEdited);

/** Marks a made clip whose set was changed by hand, in REDcode's tree. False when the clip has no record. */
export function markTreeEdited(project: Project, clip: string, set = addedSet(project, clip)): boolean {
  const record = recordOf(project, clip, set);
  if (!record) return false;
  record.treeEdited = new Date().toISOString();
  fs.writeFileSync(path.join(path.dirname(path.join(project.rawDir, ...set.split(BS))), `${clip}.edgefab.json`), JSON.stringify(record, null, 2));
  return true;
}

/** Building this clip again would lose changes saved in its set's tree (`treeEdited`). */
export class TreeEditedError extends Error {
  constructor(readonly clip: string) {
    super(`${clip} has changes saved in its tree, which building it again would lose`);
    this.name = "TreeEditedError";
  }
}

/**
 * Keeps a made clip's unapplied steps in its record (`draft`), or takes them out: with no steps, or steps the same
 * as its `edits`. The clip itself is not rebuilt. False when the clip has no record.
 */
export function saveDraft(project: Project, clip: string, steps: EditStep[] | null | undefined, set = addedSet(project, clip)): boolean {
  const file = path.join(path.dirname(path.join(project.rawDir, ...set.split(BS))), `${clip}.edgefab.json`);
  const record = recordOf(project, clip, set);
  if (!record) return false;
  const same = !steps || JSON.stringify(steps) === JSON.stringify(record.edits ?? []);
  if (same && record.draft === undefined) return true;
  if (same) delete record.draft;
  else record.draft = steps!;
  fs.writeFileSync(file, JSON.stringify(record, null, 2));
  return true;
}

/**
 * What Uthana's terms say of its output (Terms of Use 2.0.0, effective 2026-11-09, read 2026-11-22; the plan is the
 * caller's to say, since anim-core cannot read it).
 */
export function uthanaLicense(plan: "paid" | "free" = "paid") {
  return {
    source: "uthana",
    plan,
    terms: "https://uthana.com/terms",
    note:
      plan === "paid"
        ? "Made with Uthana. A paying customer owns the output, to the extent rights exist (terms 4.2); Uthana may use inputs and outputs to train its models (6.2)."
        : 'Made with Uthana before paying: a non-exclusive licence, with the credit "Animation generated with Uthana (uthana.com)" (terms 4.3).',
  };
}

/** A made clip in a project, found by its record. */
export interface MadeClip extends AnimRecord {
  /** The set's path under the project's archive folder. */
  set: string;
  /** The record's file. */
  record: string;
  /** The clip's .glb on the game's rig. */
  glb: string;
}

export interface ImportResult {
  /** The set's path under the project's archive folder. */
  set: string;
  clip: string;
  from: string;
  added: string[];
  updated: string[];
  notes: string[];
  /** The fitted .glb and its source record, under the project's raw folder. */
  files: string[];
}

/** Where a clip's sources go: <raw>/<set>.sources/<clip>.glb (the motion as it came) and <clip>.json (where from). */
const sourceDir = (project: Project, set: string) => path.join(project.rawDir, ...`${set}.sources`.split(BS));

/** A clip's keys into a set: a new set on the rig, or one that is there, its other clips and this clip's events kept. */
export async function importClip(bridge: Bridge, project: Project, set: string, clip: string, glb: Buffer, start: { rig?: string; template?: string }, source?: { motion?: Buffer; record?: Record<string, unknown> }): Promise<ImportResult> {
  const rawGlb = path.join(project.rawDir, ...`${set}.glb`.split(BS));
  fs.mkdirSync(path.dirname(rawGlb), { recursive: true });
  fs.writeFileSync(rawGlb, glb);
  const exists = fs.existsSync(path.join(project.archiveDir, ...set.split(BS)));
  const r = await bridge.request<{ ok: boolean; anims?: { from: string; added: string[]; updated: string[]; skipped: { name: string; why: string }[]; notes: string[] } }>("project.import", {
    file: rawGlb,
    rawDir: project.rawDir,
    archiveDir: project.archiveDir,
    keep: exists,
    template: exists ? null : start.template ?? null,
    rig: exists ? null : start.rig ?? null,
  });
  const a = r.anims;
  if (!r.ok || !a) throw new Error(`REDbridge did not import ${clip}`);
  if (a.skipped?.length) throw new Error(`REDbridge skipped ${a.skipped.map((s) => `${s.name}: ${s.why}`).join("; ")}`);
  const files = [rawGlb];
  if (source) {
    const dir = sourceDir(project, set);
    fs.mkdirSync(dir, { recursive: true });
    if (source.motion) {
      fs.writeFileSync(path.join(dir, `${clip}.glb`), source.motion);
      files.push(path.join(dir, `${clip}.glb`));
    }
    if (source.record) {
      fs.writeFileSync(path.join(dir, `${clip}.json`), JSON.stringify(source.record, null, 2));
      files.push(path.join(dir, `${clip}.json`));
    }
  }
  return { set, clip, from: a.from, added: a.added, updated: a.updated, notes: a.notes, files };
}

/**
 * A fitted clip as a made animation: its own set on the rig, and beside the set's .glb the clip as <name>.glb and
 * its record <name>.edgefab.json (EDGEfab #7). A clip made again under the same name keeps its id. source.motion
 * (the motion as it came, such as Uthana's) is kept as <name>.source.glb.
 */
export async function addClip(
  bridge: Bridge,
  project: Project,
  rig: Rig,
  clip: string,
  glb: Buffer,
  facts: { seconds: number; fps?: number; rootMotion?: boolean; loop?: boolean; license?: AnimRecord["license"]; overwriteEdited?: boolean },
  source?: { motion?: Buffer; record?: Record<string, unknown> },
  set = addedSet(project, clip),
): Promise<ImportResult & { record: AnimRecord }> {
  const old = recordOf(project, clip, set);
  if (hasEdits(old) && !facts.overwriteEdited) throw new EditedClipError(clip, old!);
  const dir = path.dirname(path.join(project.rawDir, ...set.split(BS)));
  const recordFile = path.join(dir, `${clip}.edgefab.json`);
  // Made again, a clip keeps its id: EDGEdirector's clips name it by that. No import over the old set: its own clip is
  // the only one, so the new set starts from the rig.
  const id = old?.id || crypto.randomUUID();
  if (old) fs.rmSync(path.join(project.archiveDir, ...set.split(BS)), { force: true });
  const r = await importClip(bridge, project, set, clip, glb, { rig: rig.rig });
  const record: AnimRecord = {
    kind: "anim",
    id,
    name: clip,
    anim: { rig: rig.rig, seconds: Math.round(facts.seconds * 1000) / 1000, fps: facts.fps ?? 30, rootMotion: facts.rootMotion ?? false, loop: facts.loop ?? false, name: clip },
    madeBy: "REDcode",
    made: new Date().toISOString(),
    ...(source?.record ? { source: source.record } : {}),
    ...(facts.license ? { license: facts.license } : {}),
  };
  fs.writeFileSync(path.join(dir, `${clip}.glb`), glb);
  // Made again, the clip as made is this one: an older base for edits goes.
  fs.rmSync(path.join(dir, `${clip}.base.glb`), { force: true });
  fs.writeFileSync(recordFile, JSON.stringify(record, null, 2));
  r.files.push(path.join(dir, `${clip}.glb`), recordFile);
  if (source?.motion) {
    fs.writeFileSync(path.join(dir, `${clip}.source.glb`), source.motion);
    r.files.push(path.join(dir, `${clip}.source.glb`));
  }
  return { ...r, record };
}

/** An animation block's or a Layer's clip, as a one-clip Glb: a made clip of the project, a game clip, or a .glb. */
export async function layerGlb(bridge: Bridge, project: Project, src: LayerSource, cacheDir: string): Promise<Glb> {
  if ("made" in src) {
    if (!isSafeName(src.made)) throw new Error(`a clip names an animation that is not a safe name: ${JSON.stringify(src.made)}`);
    const other = path.join(path.dirname(path.join(project.rawDir, ...addedSet(project, src.made).split(BS))), `${src.made}.glb`);
    if (!fs.existsSync(other)) throw new Error(`the animation ${src.made} is not in ${project.name}: add it there too`);
    return readGlb(fs.readFileSync(other));
  }
  if ("game" in src) return clipOf(await exportGame(bridge, cacheDir, src.game.set, ".anims.glb", {}, "anims"), src.game.clip);
  return readGlb(fs.readFileSync(src.file));
}

/**
 * The bytes of a clip a made clip's timeline plays (REDcode's Animation Timeline, TL2): with no source, the clip as
 * made (its starting point, before its steps); else that source's clip. A one-clip .glb either way.
 */
export async function editSourceGlb(bridge: Bridge, project: Project, clip: string, src: LayerSource | undefined, options: { cacheDir: string; set?: string }): Promise<Buffer> {
  if (src) {
    const g = await layerGlb(bridge, project, src, options.cacheDir);
    return writeGlb(g.json, g.bin);
  }
  const set = options.set ?? addedSet(project, clip);
  const dir = path.dirname(path.join(project.rawDir, ...set.split(BS)));
  const baseFile = path.join(dir, `${clip}.base.glb`);
  const clipFile = path.join(dir, `${clip}.glb`);
  if (fs.existsSync(baseFile)) return fs.readFileSync(baseFile);
  if (fs.existsSync(clipFile)) return fs.readFileSync(clipFile);
  throw new Error(`${clip}: its .glb is missing (${clipFile})`);
}

/**
 * Runs `work` on a made clip's files; when it fails, they are put back as they were. A clip built in several steps would
 * else be left between two of them: its old steps or its starting point gone, the new ones not there.
 */
export async function orAsBefore<T>(project: Project, clip: string, set: string, work: () => Promise<T>): Promise<T> {
  const raw = path.join(project.rawDir, ...set.split(BS));
  const files = [path.join(project.archiveDir, ...set.split(BS)), `${raw}.glb`, ...["glb", "base.glb", "edgefab.json"].map((x) => path.join(path.dirname(raw), `${clip}.${x}`))];
  const was = files.map((f) => (fs.existsSync(f) ? fs.readFileSync(f) : undefined));
  try {
    return await work();
  } catch (e) {
    files.forEach((f, i) => (was[i] ? fs.writeFileSync(f, was[i]!) : fs.rmSync(f, { force: true })));
    throw e;
  }
}

/** The steps run on a clip as made, before any loop is cut: the motion a clip plays. */
async function stepsOn(bridge: Bridge, project: Project, rig: Rig, base: Buffer, steps: EditStep[], clip: string, cacheDir: string, ownCamera: boolean): Promise<{ whole: Buffer; report: EditReport }> {
  const layer = (src: LayerSource) => layerGlb(bridge, project, src, cacheDir);
  const { glb, report } = await applyEdits(readGlb(base), steps, { layer, name: clip });
  // On V, the steps moved the body: the control bones follow it again. Marks and track names move nothing.
  const view = steps.find((x): x is ViewStep => x.step === "view");
  const moves = steps.some((x) => x.step !== "prop" && x.step !== "track");
  return { whole: moves ? await withControls(bridge, cacheDir, rig, glb, clip, view, cameraPlan(steps), ownCamera) : glb, report };
}

/**
 * A made clip as its modder sees it now: with the steps not applied yet when there are any, else as applied. For the
 * other person of a pair (pair.ts), whose own tab may hold changes. Nothing is written.
 */
export async function clipAsShown(bridge: Bridge, project: Project, clip: string, options: { cacheDir: string; set?: string }): Promise<{ glb: Buffer; draft: boolean }> {
  const set = options.set ?? addedSet(project, clip);
  const r = recordOf(project, clip, set);
  if (!r) throw new Error(`${clip} is not an animation in ${project.name}: no record`);
  const file = path.join(path.dirname(path.join(project.rawDir, ...set.split(BS))), `${clip}.glb`);
  const rig = rigFor(r.anim.rig);
  if (!Array.isArray(r.draft) || !rig) return { glb: fs.readFileSync(file), draft: false };
  const base = await editSourceGlb(bridge, project, clip, undefined, options);
  if (!r.draft.length) return { glb: base, draft: true };
  return { glb: (await stepsOn(bridge, project, rig, base, r.draft as EditStep[], clip, options.cacheDir, !!r.ownCamera)).whole, draft: true };
}

/** A clip's last frame held still for `seconds` (a frozen clip's hold, `<name>_loop`): every frame the same pose. */
export function stillPose(glb: Buffer, seconds: number, name: string): Buffer {
  const f = framesOf(readGlb(glb));
  const last = f.count - 1;
  const count = Math.max(2, Math.round(seconds * f.fps) + 1);
  const hold = (m: Map<string, number[][]>) => new Map([...m].map(([k, v]) => [k, Array.from({ length: count }, () => [...v[Math.min(last, v.length - 1)]])]));
  return writeFrames({ ...f, count, rot: hold(f.rot), pos: hold(f.pos) }, name);
}

/**
 * Edits a made clip (REDcode's Animation Editor, docs/design/animation-editor.md): the steps run in order on the
 * clip as made, kept as <name>.base.glb from the first edit on, and the result imported over the clip's set, its
 * .glb and its record (`edits`, `edited`, the new length and loop) updated; the id stays. No steps puts the clip
 * as made back. A Layer reads a made clip of the project, a game clip (exported through REDbridge into cacheDir)
 * or a .glb file. A clip with changes saved in its set's tree is refused unless loseTree is given.
 */
export async function editClip(
  bridge: Bridge,
  project: Project,
  clip: string,
  steps: EditStep[],
  options: { cacheDir: string; set?: string; loseTree?: boolean },
): Promise<ImportResult & { record: AnimRecord; report: EditReport }> {
  const set = options.set ?? addedSet(project, clip);
  const old = recordOf(project, clip, set);
  if (!old) throw new Error(`${clip} is not an animation in ${project.name}: no record`);
  const rig = rigFor(old.anim.rig);
  if (!rig) throw new Error(`${clip} is on ${old.anim.rig}; edits work on the rigs anim-core knows (${Object.values(Rigs).map((r) => r.id).join(", ")})`);
  if (old.treeEdited && !options.loseTree) throw new TreeEditedError(clip);
  const dir = path.dirname(path.join(project.rawDir, ...set.split(BS)));
  const clipFile = path.join(dir, `${clip}.glb`);
  const baseFile = path.join(dir, `${clip}.base.glb`);
  if (!fs.existsSync(baseFile)) {
    if (!fs.existsSync(clipFile)) throw new Error(`${clip}: its .glb is missing (${clipFile})`);
    fs.copyFileSync(clipFile, baseFile);
  }
  const { whole, report } = await stepsOn(bridge, project, rig, fs.readFileSync(baseFile), steps, clip, options.cacheDir, !!old.ownCamera);
  // The loop (a block marked loop): the clip ends with that block, and the block is a clip of its own in the same set,
  // which a workspot repeats after this one. Nothing after it plays.
  const round = (s: number) => Math.round(s * 1000) / 1000;
  const marked = steps.find((x): x is Extract<EditStep, { step: "anim" }> => x.step === "anim" && (!!x.loop || !!x.freeze));
  // An exit clip ends on a still hold of its last pose, as Freeze does, so a workspot holds V there until it lets go.
  // Played whole on a loop instead, it started again before the game's stop took (the owner, 2026-12-15: "as if it's
  // starting again from the beginning").
  const exitHold = !marked && !!old.exitOf;
  const frozen = !!marked?.freeze || exitHold;
  let loopAt: number | undefined;
  let loopTo: number | undefined;
  if (marked) {
    const a = Math.max(0, marked.start);
    // One pass: a looping clip repeats on its own, so a repeat count on it does not matter.
    const z = Math.min(report.seconds, marked.length !== undefined ? marked.start + marked.length : report.seconds);
    if (z - a >= 2 / 30) [loopAt, loopTo] = [round(a), round(z)];
  } else if (exitHold) [loopAt, loopTo] = [round(report.seconds), round(report.seconds)];
  const loopClip = loopAt !== undefined ? `${clip}_loop` : undefined;
  let glb = whole;
  if (loopTo !== undefined && loopTo < report.seconds - 0.5 / 30) {
    const cut = await applyEdits(readGlb(whole), [{ step: "trim", to: loopTo }], { name: clip });
    glb = cut.glb;
    report.steps.push({ step: "loop", did: `the animation ends with its loop at ${loopTo.toFixed(2)} s; what came after it is left out` });
    report.seconds = cut.report.seconds;
    report.frames = cut.report.frames;
  }
  fs.rmSync(path.join(project.archiveDir, ...set.split(BS)), { force: true });
  const r = await importClip(bridge, project, set, clip, glb, { rig: rig.rig });
  if (loopAt !== undefined && loopTo !== undefined && loopClip) {
    // Frozen: the clip's last pose, one second of the same frame, so the workspot's repeat holds it still.
    const tail = frozen ? stillPose(glb, 1, loopClip) : (await applyEdits(readGlb(whole), [{ step: "trim", from: loopAt, to: loopTo }], { name: loopClip })).glb;
    await importClip(bridge, project, set, loopClip, tail, { rig: rig.rig });
    // The set's raw .glb is the clip itself again, as without a loop (the import wrote the loop's there).
    fs.writeFileSync(path.join(project.rawDir, ...`${set}.glb`.split(BS)), glb);
    report.steps.push({
      step: "loop",
      did: frozen ? `${loopClip}: the pose at ${loopTo.toFixed(2)} s held still, repeated after ${clip} in a workspot` : `${loopClip}: ${(loopTo - loopAt).toFixed(2)} s from ${loopAt.toFixed(2)} s, repeated after ${clip} in a workspot`,
    });
  }
  // PS3: the Props lane's marks as the game's item events, in the clip up to its end and in its loop (a mark in the
  // looping stretch then fires on each round).
  if (steps.some((x) => x.step === "prop")) {
    const fps = old.anim.fps || 30;
    const byClip: Record<string, ClipEvent[]> = { [clip]: propEvents(steps, 0, report.seconds + 0.5 / fps) };
    // The loop or the frozen hold starts by putting back what the hands hold there: the game takes the items away when
    // the workspot hands over to it. A loop also has the marks inside its stretch (after its start, so not twice).
    if (loopClip && loopAt !== undefined && loopTo !== undefined) {
      const back = heldEvents(steps, frozen ? loopTo : loopAt);
      byClip[loopClip] = frozen ? back : [...back, ...propEvents(steps, loopAt, loopTo).filter((e) => e.at > 1 / fps)];
    }
    await writeClipEvents(bridge, path.join(project.archiveDir, ...set.split(BS)), byClip, fps);
    const n = Object.values(byClip).reduce((a, b) => a + b.length, 0);
    report.steps.push({ step: "prop", did: `${n} item ${n === 1 ? "event" : "events"} written into the animation` });
  }
  const edited = steps.length > 0;
  const anim: AnimRecord["anim"] = { ...old.anim, seconds: Math.round(report.seconds * 1000) / 1000, loop: steps.some((x) => x.step === "loop") };
  delete anim.loopFrom;
  delete anim.loopClip;
  if (loopAt !== undefined && loopClip) Object.assign(anim, { loopFrom: loopAt, loopClip });
  const record: AnimRecord = { ...old, anim };
  // Applied: the steps waiting for Apply are the clip's now (or were put aside by an Undo or Redo).
  delete record.draft;
  delete record.treeEdited;
  record.applied = new Date().toISOString();
  if (edited) {
    record.edited = record.applied;
    record.edits = steps;
  } else {
    delete record.edited;
    delete record.edits;
  }
  const actionCamera = actionCameraOf(steps);
  if (actionCamera) record.actionCamera = actionCamera;
  else delete record.actionCamera;
  fs.writeFileSync(clipFile, glb);
  fs.writeFileSync(path.join(dir, `${clip}.edgefab.json`), JSON.stringify(record, null, 2));
  if (!edited) fs.rmSync(baseFile, { force: true });
  r.files.push(clipFile, path.join(dir, `${clip}.edgefab.json`), ...(edited ? [baseFile] : []));
  return { ...r, record, report };
}

/**
 * A made clip's new starting point from outside (the Animation Editor's AE5, Edit in Blender): motion is a .glb on
 * the rig, such as Blender's save, fitted by bone name (no turn, no lift: as the modder posed it) and made the clip
 * as made; the clip's steps are folded into it and emptied. With keepBefore (the first save of a session), the
 * previous starting point is copied to <name>.before.glb and given back with the steps it had, so a caller can put
 * both back (editClip on that base with those steps).
 */
export async function rebaseClip(
  bridge: Bridge,
  project: Project,
  clip: string,
  motion: Buffer,
  options: { cacheDir: string; set?: string; keepBefore?: boolean; by?: string; loseTree?: boolean },
): Promise<ImportResult & { record: AnimRecord; report: EditReport; before?: { file: string; steps: EditStep[] } }> {
  const set = options.set ?? addedSet(project, clip);
  const old = recordOf(project, clip, set);
  if (!old) throw new Error(`${clip} is not an animation in ${project.name}: no record`);
  const rig = rigFor(old.anim.rig);
  if (!rig) throw new Error(`${clip} is on ${old.anim.rig}; only animations on the rigs anim-core knows can be edited`);
  if (old.treeEdited && !options.loseTree) throw new TreeEditedError(clip);
  const dir = path.dirname(path.join(project.rawDir, ...set.split(BS)));
  const clipFile = path.join(dir, `${clip}.glb`);
  const baseFile = path.join(dir, `${clip}.base.glb`);
  let before: { file: string; steps: EditStep[] } | undefined;
  if (options.keepBefore) {
    const file = path.join(dir, `${clip}.before.glb`);
    fs.copyFileSync(fs.existsSync(baseFile) ? baseFile : clipFile, file);
    before = { file, steps: (old.edits ?? []) as EditStep[] };
  }
  const { glb } = await fitFor(bridge, options.cacheDir, rig, readGlb(motion), clip, { face: false, ground: false });
  const r = await orAsBefore(project, clip, set, () => {
    fs.writeFileSync(baseFile, glb);
    return editClip(bridge, project, clip, [], { cacheDir: options.cacheDir, set, loseTree: options.loseTree });
  });
  // What made the new start, beside where the clip came from (EDGEdirector and EDGEfab skip fields they do not know).
  const record: AnimRecord = { ...r.record, reshaped: { by: options.by ?? "Blender", at: new Date().toISOString() } };
  fs.writeFileSync(path.join(dir, `${clip}.edgefab.json`), JSON.stringify(record, null, 2));
  return { ...r, record, before };
}

/** The made clips in a project, found by their records (kind "anim") under source\raw, newest first. */
export function madeClips(project: Project): MadeClip[] {
  const out: (MadeClip & { at: number })[] = [];
  const walk = (dir: string, depth: number) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory() && depth < 16 && !e.name.startsWith(".")) walk(full, depth + 1);
      else if (e.isFile() && e.name.toLowerCase().endsWith(".edgefab.json")) {
        try {
          const r = JSON.parse(fs.readFileSync(full, "utf8")) as AnimRecord;
          if (r?.kind !== "anim" || !r.id || !r.anim) continue;
          // The clip's name is its file's, as REDcode writes them: the record's own name field is not trusted.
          const name = e.name.slice(0, -".edgefab.json".length);
          if (!isSafeName(name)) continue;
          const rel = path.relative(project.rawDir, path.join(dir, `${name}.anims`)).split(path.sep).join(BS);
          out.push({ ...r, name, set: rel, record: full, glb: path.join(dir, `${name}.glb`), at: fs.statSync(full).mtimeMs });
        } catch {
          // not a record anim-core can read
        }
      }
    }
  };
  walk(project.rawDir, 0);
  return out.sort((a, b) => b.at - a.at).map(({ at: _at, ...c }) => c);
}

/**
 * A fitted clip over a game clip: a copy of the game's set at the game's path in the project (the game's set the
 * first time), that clip updated, every other clip kept. The whole file is replaced in the game, so two mods
 * replacing clips of one set conflict.
 */
export function replaceClip(bridge: Bridge, project: Project, gameSet: string, clip: string, glb: Buffer, source?: { motion?: Buffer; record?: Record<string, unknown> }): Promise<ImportResult> {
  return importClip(bridge, project, gameSet.toLowerCase(), clip, glb, { template: gameSet }, source);
}

/** A stretch of a game clip to make a clip from: its set and name, and optionally where it starts and how long it runs (seconds). */
export interface GamePiece {
  set: string;
  clip: string;
  from?: number;
  length?: number;
}

/**
 * A made clip from game clips, played one after another (REDcode's docs/design/animation-timeline.md, the phone scene's
 * PS1, Make for V): the first piece fitted onto the rig is the clip as made, and its timeline holds each piece as an
 * animation block of its game clip on track 0, back to back, with a blend across each join on track 1, so the clip
 * plays as one with no jump where the pieces meet. Applied at once; on V the control bones follow the body again.
 * Each piece keeps the game clip's own bones by name (the game's people share man_base's 71 body bones).
 */
export async function makeFromGame(
  bridge: Bridge,
  project: Project,
  rig: Rig,
  name: string,
  pieces: GamePiece[],
  options: { cacheDir: string; blend?: number; overwriteEdited?: boolean; source?: Record<string, unknown> },
): Promise<ImportResult & { record: AnimRecord; report: EditReport; steps: EditStep[] }> {
  if (pieces.length === 0) throw new Error("No game animation to make it from");
  const fps = 30;
  const blend = options.blend ?? 0.4;
  const round = (s: number) => Math.round(s * 1000) / 1000;
  const motions: Glb[] = [];
  for (const p of pieces) motions.push(clipOf(await exportGame(bridge, options.cacheDir, p.set, ".anims.glb", {}, "anims"), p.clip));
  const { glb, report } = await fitClip0(bridge, options.cacheDir, rig, motions[0], name);
  const steps: EditStep[] = [];
  let t = 0;
  pieces.forEach((p, i) => {
    const f = framesOf(motions[i]);
    const whole = Math.max(1 / fps, (f.count - 1) / f.fps);
    const from = Math.min(Math.max(0, p.from ?? 0), whole - 1 / fps);
    const length = Math.max(1 / fps, Math.min(p.length ?? whole - from, whole - from));
    steps.push({ step: "anim", track: 0, start: round(t), length: round(length), clip: { game: { set: p.set, clip: p.clip } }, ...(from > 0 ? { from: round(from) } : {}) });
    // The join: a blend from the join on, from where the piece before ended into this one's own motion. (A blend
    // offsets the motion below it, so one across the join would carry the cut through.)
    if (i > 0) steps.push({ step: "blend", track: 1, start: round(t), length: round(Math.min(blend, length)) });
    t += length;
  });
  steps.push({ step: "track", track: 0, name: "Game clips" });
  if (pieces.length > 1) steps.push({ step: "track", track: 1, name: "Joins" });
  const made = new Date().toISOString();
  await addClip(
    bridge,
    project,
    rig,
    name,
    glb,
    { seconds: report.duration, fps, overwriteEdited: options.overwriteEdited, license: { source: "game", note: `From the game's own clips (${pieces.map((p) => p.clip).join(", ")}): for mods of the game, as any game file` } },
    { record: { source: "game", pieces, made, ...(options.source ?? {}) } },
  );
  const r = await editClip(bridge, project, name, steps, { cacheDir: options.cacheDir });
  return { ...r, steps };
}

/** A clip's exit clip's name: <clip>_out, a long clip's name cut to make room. */
export const exitNameOf = (clip: string) => freeName(clip, () => false, "out");

/** The made clips made as the exit of a clip (their record's exitOf names it). */
export function exitsOf(project: Project, clip: string): MadeClip[] {
  return madeClips(project).filter((m) => m.exitOf?.clip.toLowerCase() === clip.toLowerCase());
}

/**
 * An exit clip (the phone scene: putting the phone away before a workspot ends; the owner, 2026-12-07): a made clip as
 * applied, played backwards, as a new made clip <clip>_out. The clip as applied is every track, blend, mark, the Camera
 * track and V's control bones worked out together, so reversing its frames reverses the animation as it plays; with a
 * loop or a freeze it ends where the hold starts, so the exit starts from the hold's pose. Its marks are reversed too
 * (an Equip becomes an Unequip at the mirrored time, and what the hands hold at the start is put there at 0). Its
 * camera stays as reversed (`ownCamera`). Made again over an older exit whose only steps are its own marks; an exit
 * with steps of the modder's needs overwriteEdited.
 */
export async function makeExitClip(
  bridge: Bridge,
  project: Project,
  clip: string,
  options: { cacheDir: string; set?: string; name?: string; overwriteEdited?: boolean },
): Promise<ImportResult & { record: AnimRecord; name: string; seconds: number; marks: number }> {
  const set = options.set ?? addedSet(project, clip);
  const old = recordOf(project, clip, set);
  if (!old) throw new Error(`${clip} is not an animation in ${project.name}: no record`);
  const rig = rigFor(old.anim.rig);
  if (!rig) throw new Error(`${clip} is on ${old.anim.rig}; exit animations are made on the rigs anim-core knows (${Object.values(Rigs).map((r) => r.id).join(", ")})`);
  const clipFile = path.join(path.dirname(path.join(project.rawDir, ...set.split(BS))), `${clip}.glb`);
  if (!fs.existsSync(clipFile)) throw new Error(`${clip}: its .glb is missing (${clipFile})`);
  // The exit it has is made again, whatever its name; a new one takes no other clip's name (two long names can be cut to
  // the same one).
  const has = exitsOf(project, clip);
  const name = options.name ?? (has.find((m) => m.name === exitNameOf(clip)) ?? has[0])?.name ?? freeName(clip, (n) => !!recordOf(project, n), "out");
  if (name.toLowerCase() === clip.toLowerCase()) throw new Error("An exit animation needs a name of its own");
  const exitSet = addedSet(project, name);
  const was = recordOf(project, name, exitSet);
  // An older exit with only its own steps (its marks, and its camera ease at the end, marked exit) is made again unasked.
  const onlyMarks = !!was && !(Array.isArray(was.draft) && was.draft.length) && ((was.edits ?? []) as { step?: string; exit?: boolean }[]).every((s) => s?.step === "prop" || s?.exit === true);
  const f = framesOf(readGlb(fs.readFileSync(clipFile)));
  const back = (m: Map<string, number[][]>) => new Map([...m].map(([k, v]) => [k, [...v].reverse()]));
  const reversed = { ...f, rot: back(f.rot), pos: back(f.pos) };
  // Its last half second eases V's view to dead ahead and level, where V's own camera takes over.
  const headView = (await controlRigFor(bridge, options.cacheDir, rig))?.headView;
  if (headView) easeExitCamera(reversed, headView);
  const glb = writeFrames(reversed, name);
  const seconds = (f.count - 1) / f.fps;
  const added = await addClip(
    bridge,
    project,
    rig,
    name,
    glb,
    { seconds, fps: f.fps, rootMotion: old.anim.rootMotion, ...(old.license ? { license: old.license } : {}), overwriteEdited: options.overwriteEdited || onlyMarks },
    { record: { source: "exit", of: clip, made: new Date().toISOString() } },
    exitSet,
  );
  const record: AnimRecord = { ...added.record, ownCamera: true, exitOf: { clip, set, ...(old.applied || old.edited ? { applied: changedAt(old) } : {}) } };
  const exitDir = path.dirname(path.join(project.rawDir, ...exitSet.split(BS)));
  fs.writeFileSync(path.join(exitDir, `${name}.edgefab.json`), JSON.stringify(record, null, 2));
  // editClip builds from <name>.base.glb: the reversed clip as made now, not an older exit's base left behind.
  fs.writeFileSync(path.join(exitDir, `${name}.base.glb`), glb);
  const marks = reversedProps((old.edits ?? []) as { step: string }[], seconds);
  // Through editClip even with no marks: it writes the exit's still hold at its end (<name>_loop).
  const r = await editClip(bridge, project, name, marks, { cacheDir: options.cacheDir, set: exitSet });
  return { ...r, name, seconds, marks: marks.length };
}

/** How long an exit clip takes to ease V's view to dead ahead and level at its end. */
export const ExitEaseSeconds = 0.5;

const CamGroup = "Torso_fppCamera_Control_GRP";

/** A frame's view as the game shows it (the group turned about CameraPivot): pitch (+ up) and yaw (+ to V's left), degrees. */
function viewAngles(f: ReturnType<typeof framesOf>, sk: ReturnType<typeof skeletonOf>, i: number): { pitch: number; yaw: number } | undefined {
  const pos = new Map(f.pos);
  pos.set(CamGroup, f.pos.get(CamGroup)!.map((p, k) => shownCameraPlace(f.rot.get(CamGroup)![k], p)));
  const w = worldAt({ ...f, pos }, sk, i);
  const a = w.p.get("Torso_fppCamera_Aim_JNT");
  const t = w.p.get("Torso_fppCamera_Target_JNT");
  if (!a || !t) return undefined;
  // glTF axes: Y up, V facing -Z.
  const d = sub(t, a);
  const l = len(d) || 1;
  return { pitch: (Math.asin(d[1] / l) * 180) / Math.PI, yaw: (Math.atan2(-d[0], -d[2]) * 180) / Math.PI };
}

/**
 * Eases an exit clip's view, over its last ExitEaseSeconds, from the clip's own look to dead ahead and level: where V's
 * own first-person camera looks once the workspot lets go (with the player's mouse on top, as it was when the workspot
 * started). Without it the view snapped at the hand-over, by the start pose's 4.1° down and 2.4° to the side on the
 * owner's phone_ws_v (measured 2026-12-15). Turned about the eye (lookOnPose, as the Camera track turns it), in the
 * frames themselves, so an Apply on the exit keeps it (exits keep their own camera). Returns the turn at the end.
 */
export function easeExitCamera(f: ReturnType<typeof framesOf>, view: HeadView): { pitch: number; yaw: number } {
  const rot = f.rot.get(CamGroup);
  const pos = f.pos.get(CamGroup);
  const none = { pitch: 0, yaw: 0 };
  if (!rot || !pos || f.count < 2) return none;
  const sk = skeletonOf(f.json.nodes);
  const last = f.count - 1;
  const span = Math.max(1, Math.min(last, Math.round(ExitEaseSeconds * f.fps)));
  const from = last - span;
  const total = { pitch: 0, yaw: 0 };
  // Twice: the second pass takes out what the first left (a yaw and a pitch about the view's own axes are not quite
  // the world's).
  for (let pass = 0; pass < 2; pass++) {
    const end = viewAngles(f, sk, last);
    if (!end || (Math.abs(end.pitch) < 0.05 && Math.abs(end.yaw) < 0.05)) break;
    for (let i = from + 1; i <= last; i++) {
      const u0 = (i - from) / span;
      const u = u0 * u0 * (3 - 2 * u0);
      const shown = { r: rot[i], p: shownCameraPlace(rot[i], pos[i]) };
      const turned = lookOnPose(view, shown, { yaw: -end.yaw * u, pitch: -end.pitch * u, roll: 0, right: 0, up: 0, forward: 0 });
      rot[i] = turned.r;
      pos[i] = clipCameraPlace(turned.r, turned.p);
    }
    total.pitch -= end.pitch;
    total.yaw -= end.yaw;
  }
  return total;
}

/** A game clip onto the rig as it is: no turn, no lift (the game placed it); on V with the control bones worked out. */
function fitClip0(bridge: Bridge, cacheDir: string, rig: Rig, motion: Glb, name: string): Promise<{ glb: Buffer; report: FitReport }> {
  return fitFor(bridge, cacheDir, rig, motion, name, { face: false, ground: false });
}

/** The clips of a set in a project (names only), read through REDbridge. */
export async function clipsIn(bridge: Bridge, file: string): Promise<string[]> {
  const doc = (await bridge.request<{ doc: number }>("cr2w.open", { file })).doc;
  try {
    const root = await bridge.request<{ children: { name: string; count?: number }[] }>("cr2w.getNode", { doc, path: "" });
    const count = root.children.find((c) => c.name === "animations")?.count ?? 0;
    const names: string[] = [];
    for (let i = 0; i < count; i++) {
      const v = (await bridge.request<{ value: any }>("cr2w.getNode", { doc, path: `animations.${i}.Data.animation.Data.name` })).value;
      names.push(v?.$value ?? String(v));
    }
    return names;
  } finally {
    await bridge.request("cr2w.close", { doc }).catch(() => undefined);
  }
}

