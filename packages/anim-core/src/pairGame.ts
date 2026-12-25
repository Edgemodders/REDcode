// Make for Game (REDcode's docs/design/pair-mode.md, PM2): a pair as files a native mod plays, with nothing of the
// game's replaced. Under source\archive\<mod>\pairs\: for each pair a folder with the two people's clips (under one name,
// the pair's) and their two workspots, and one list of the mod's pairs, <mod>.es. Under source\resources\r6\scripts\: a
// script with one call that plays a pair, and another that tries it out with a key.
//
// The workspots and the list are made from the game's own fist finisher, read from the modder's game as they are made.
// What the game asks of them was found in the game (docs/design/paired-animations.md, P3 and P6, 2026-12-18).

import * as fs from "node:fs";
import * as path from "node:path";
import { applyControlRig } from "./controls";
import { framesOf, writeFrames } from "./edit";
import { changedAt, controlRigFor, importClip, isPlayerRig, isSafeName, rigFor, Rigs, slug, type Bridge, type MadeClip, type Project, type Rig } from "./game";
import { readGlb } from "./glb";
import { bodiesOf, leadOf, pairsOf, savePair, type FoundPair } from "./pair";
import { cameraObject, cameraScript } from "./pairCamera";
import { inversePlace, type PairPlace, type PairRecord } from "./pairData";
import { bakeHolds, endAsBegan } from "./pairHold";
import { copyFrames, qconj, qmul, skeletonOf, sub, len, worldAt, type Frames } from "./pose";
import { actionCameraOf } from "./timeline";

/* eslint-disable @typescript-eslint/no-explicit-any */
const BS = "\\";
const PlayerWorkspot = ["base", "gameplay", "workspots", "finisher", "player_finisher.workspot"].join(BS);
const OtherWorkspot = ["base", "gameplay", "workspots", "finisher", "npc_finisher.workspot"].join(BS);
const GameList = ["base", "gameplay", "strike", "finisher.es"].join(BS);
/** The game's entries each name an effector (the knockout) to run on the other person; this one only starts a short cooldown. */
const Harmless = "Effectors.HitReactionTBHCooldown";

const cname = (value: string) => ({ $type: "CName", $storage: "string", $value: value });
const ref = (value: string, Flags = "Default") => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: value }, Flags });
const text = (x: any): string => (typeof x === "string" ? x : (x?.$value ?? x?.DepotPath?.$value ?? ""));
const copyOf = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function fnv64(s: string): string {
  let h = 0xcbf29ce484222325n;
  for (const b of Buffer.from(s)) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n);
  return h.toString();
}

export interface PairGameReport {
  /** Every file written, relative to the project's folder. */
  files: string[];
  /** The script with the call, relative to the project's folder. */
  script: string;
  /** What to know before playing it, in plain words: none when all is well. */
  notes: string[];
}

/** How far a clip's last pose is from its first: V's view jumps by it at the end, as a paired animation has no blend out. */
export function endJump(glb: Buffer): { cm: number; degrees: number } {
  const f = framesOf(readGlb(glb));
  const sk = skeletonOf(readGlb(glb).json.nodes);
  const a = worldAt(f, sk, 0);
  const b = worldAt(f, sk, f.count - 1);
  let cm = 0;
  let degrees = 0;
  for (const bone of ["Head", "Hips", "LeftHand", "RightHand"]) {
    const [pa, pb, ra, rb] = [a.p.get(bone), b.p.get(bone), a.r.get(bone), b.r.get(bone)];
    if (!pa || !pb || !ra || !rb) continue;
    cm = Math.max(cm, len(sub(pa, pb)) * 100);
    degrees = Math.max(degrees, (2 * Math.acos(Math.min(1, Math.abs(qmul(rb, qconj(ra))[3]))) * 180) / Math.PI);
  }
  return { cm, degrees };
}

/** On V, the control bones of the arms follow the arms again; V's camera and the rest stay as the clip has them. */
async function armControls(bridge: Bridge, cacheDir: string, v: MadeClip, f: Frames): Promise<Frames> {
  const controls = await controlRigFor(bridge, cacheDir, rigFor(v.anim.rig)!);
  if (!controls) return f;
  const ruled = applyControlRig(f, controls, undefined, { ownCamera: true });
  const out = copyFrames(f);
  for (const { bone } of controls.rules) {
    if (!/arm|hand|elbow|wrist/i.test(bone) || /camera/i.test(bone)) continue;
    if (ruled.rot.has(bone)) out.rot.set(bone, ruled.rot.get(bone)!);
    if (ruled.pos.has(bone)) out.pos.set(bone, ruled.pos.get(bone)!);
  }
  return out;
}

/** A pair's place as a workspot keeps it: from V's root, in the game's axes. */
const offsetOf = (p: PairPlace) => {
  const a = (p.turn * Math.PI) / 360;
  return {
    $type: "Transform",
    orientation: { $type: "Quaternion", i: 0, j: 0, k: Math.round(Math.sin(a) * 1e6) / 1e6 || 0, r: Math.round(Math.cos(a) * 1e6) / 1e6 || 0 },
    position: { $type: "Vector4", W: 0, X: p.right, Y: p.forward, Z: p.up },
  };
};

/** Where a project's pairs go for the game. */
export function pairGamePaths(project: Project): { folder: string; list: string; scripts: string; name: string } {
  const mod = slug(project.name, "mod");
  const words = project.name.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, " ").trim().split(/\s+/);
  const joined = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join("");
  const name = /^[A-Za-z]/.test(joined) ? joined : `Mod${joined}`;
  return { folder: `${mod}${BS}pairs`, list: `${mod}${BS}pairs${BS}${mod}.es`, scripts: path.join(project.dir, "source", "resources", "r6", "scripts", name), name };
}

const cameraPath = (at: { folder: string }) => `${at.folder}${BS}camera.ent`;

/** A clip's Action Camera. One keyed and applied by REDcode 0.10.19 is in its steps only. */
const cameraOf = (c: MadeClip) => c.actionCamera ?? actionCameraOf((Array.isArray(c.edits) ? c.edits : []) as { step: string }[]);

/** The version of what Make for Game writes. Raise it when a pair made before has to be made again. */
export const PairScript = 2;

/** Whether a pair's files for the game are older than the pair: its place, holds, end or marks, or one of its clips. */
export function pairGameChanged(pair: FoundPair): boolean {
  const g = pair.game;
  if (!g) return false;
  // Written by an older REDcode, whose script had faults since put right: Make for Game writes it again.
  if (g.script !== PairScript) return true;
  const shape = (x: Pick<PairRecord, "place" | "holds" | "endAsBegan" | "marks">) => JSON.stringify([x.place, x.holds ?? [], x.endAsBegan ?? 0, x.marks ?? []]);
  return !g.made || shape(g) !== shape(pair) || pair.clips.some((c) => !!c && changedAt(c) > g.made);
}

/** Why a pair cannot be made for the game as it is, in plain words, or undefined. */
export function pairGameProblem(pair: FoundPair): string | undefined {
  const [a, b] = pair.clips;
  if (!a || !b) return `${pair.people[a ? 1 : 0].clip} is not in the project any more`;
  const players = [a, b].filter((c) => rigFor(c.anim.rig) && isPlayerRig(rigFor(c.anim.rig)!));
  if (players.length === 0) return "neither of the two is V: the game plays a pair like this from V's side, so one animation has to be V's";
  if (players.length === 2) return "both animations are V's: the other person needs an animation of their own, on a man or a woman";
  return undefined;
}

/**
 * Makes a pair's files for the game: its clips and workspots, then the mod's list and scripts for every pair made so far.
 * The clips go in as applied. Everything is checked before the list names it.
 */
export async function makePairForGame(bridge: Bridge, project: Project, pair: FoundPair, options: { cacheDir: string }): Promise<PairGameReport> {
  // From here on a change to the pair or a clip is newer than what is made.
  const now = new Date().toISOString();
  const problem = pairGameProblem(pair);
  if (problem) throw new Error(`${pair.name} cannot be made for the game: ${problem}`);
  const clips = pair.clips as [MadeClip, MadeClip];
  const vAt = isPlayerRig(rigFor(clips[0].anim.rig)!) ? 0 : 1;
  const [v, other] = [clips[vAt], clips[1 - vAt]];
  const place = vAt === 0 ? pair.place : inversePlace(pair.place);
  const notes: string[] = [];

  // Hold Together and End as It Began are the pair's, worked into both clips here; the made clips stay as they are.
  const glbs: Buffer[] = clips.map((c) => fs.readFileSync(c.glb));
  const holds = pair.holds ?? [];
  const worked = holds.length > 0 || !!pair.endAsBegan;
  if (worked) {
    let frames = clips.map((_, i) => framesOf(readGlb(glbs[i]))) as [Frames, Frames];
    if (holds.length) {
      const baked = bakeHolds(frames, pair.place, holds);
      frames = baked.clips;
      for (const h of baked.report.holds) {
        const hold = holds.find((x) => x.id === h.id)!;
        if (h.miss > 0.01) notes.push(`${clips[hold.by].name}'s ${hold.hand === "RightHand" ? "right" : "left"} hand stays ${(h.miss * 100).toFixed(0)} cm short of the ${hold.point.name} at ${h.at.toFixed(2)} s: stand them closer, or shorten the hold.`);
      }
    }
    if (pair.endAsBegan) frames = frames.map((f) => endAsBegan(f, pair.endAsBegan!)) as [Frames, Frames];
    frames[vAt] = await armControls(bridge, options.cacheDir, v, frames[vAt]);
    frames.forEach((f, i) => (glbs[i] = writeFrames(f, pair.name)));
  }
  const jump = endJump(glbs[vAt]);
  if (jump.cm > 1 || jump.degrees > 3) notes.push(`V's view will jump at the end: ${v.name} stops ${jump.cm.toFixed(0)} cm and ${jump.degrees.toFixed(0)}° from the pose it began in. Turn on End as It Began.`);
  const apart = Math.abs(v.anim.seconds - other.anim.seconds);
  if (apart > 0.5) notes.push(`The two animations differ by ${apart.toFixed(1)} s, so one person is let go before the other.`);

  const camera = cameraOf(v);
  if (!camera && cameraOf(other)) notes.push(`${other.name} has an Action Camera, but the game plays V's: key it in ${v.name} instead.`);

  const at = pairGamePaths(project);
  const folder = `${at.folder}${BS}${pair.name}`;
  const onDisk = (p: string) => path.join(project.archiveDir, ...p.split(BS));
  const json = async (p: string) => {
    const r = await bridge.request<any>("cr2w.toJson", { path: p });
    return JSON.parse(typeof r === "string" ? r : r.json);
  };
  const back = async (p: string) => JSON.parse((await bridge.request<{ json: string }>("cr2w.fileToJson", { file: onDisk(p) })).json);
  const written: string[] = [];
  const save = async (p: string, doc: unknown) => {
    fs.mkdirSync(path.dirname(onDisk(p)), { recursive: true });
    await bridge.request("cr2w.fromJson", { outFile: onDisk(p), json: JSON.stringify(doc) });
    written.push(path.join("source", "archive", ...p.split(BS)));
  };

  // 1. The clips, both under the pair's name: the game starts the two by one slot name.
  const sets = { v: `${folder}${BS}v.anims`, other: `${folder}${BS}other.anims` };
  for (const [clip, set] of [[v, sets.v], [other, sets.other]] as const) {
    const doc = await back(clip.set);
    const own = (doc.Data.RootChunk.animations as any[]).find((e) => text(e.Data.animation.Data.name) === clip.name);
    if (!own) throw new Error(`${clip.set} holds no animation named ${clip.name}: Apply it again`);
    own.Data.animation.Data.name = cname(pair.name);
    await save(set, doc);
    // The worked keys go into the clip now there, so its events (a prop in the hand) stay.
    if (worked) await importClip(bridge, project, set, pair.name, glbs[clip === v ? vAt : 1 - vAt], {});
  }

  // 2. The workspots. The game takes one loading handle for each animation entry, the gameplay ones first, then the
  // cinematics; one short and it crashes. So the handles are always made again from the entries.
  const setUp = (s: any, set: string | undefined) => {
    const a = s.animations;
    for (const k of ["gameplay", "cinematics"]) a[k] = (a[k] as any[]).flatMap((e) => (!/fist_finisher/.test(text(e.animSet)) ? [e] : set ? [{ ...e, animSet: ref(set) }] : []));
    const paths = [...a.gameplay, ...a.cinematics].map((e) => text(e.animSet));
    if (set && !paths.includes(set)) throw new Error(`${set} found no entry to go into for ${text(s.rig)}: the game's workspot is not the shape REDcode knows`);
    a.hash = fnv64(`${text(s.rig)}|${paths.join("|")}`);
    s.loadingHandles = paths.map((p) => ref(p));
  };
  const entry = { animName: cname(pair.name), slotName: cname(pair.name), syncOffset: offsetOf(place) };
  const spots = { v: `${folder}${BS}v.workspot`, other: `${folder}${BS}other.workspot` };
  const players = [Rigs.player_man.rig, Rigs.player_woman.rig].map((r) => r.toLowerCase());
  {
    const doc = copyOf(await json(PlayerWorkspot));
    const tree = doc.Data.RootChunk.workspotTree.Data;
    const list = tree.rootEntry.Data.list[0].Data;
    list.list = [list.list[0]];
    list.weights = [1];
    Object.assign(list.list[0].Data, copyOf(entry));
    // V's two skeletons share their bones, so one clip serves V as a man and as a woman.
    for (const s of tree.finalAnimsets) if (players.includes(text(s.rig).toLowerCase())) setUp(s, sets.v);
    await save(spots.v, doc);
  }
  {
    const doc = copyOf(await json(OtherWorkspot));
    const tree = doc.Data.RootChunk.workspotTree.Data;
    const root = tree.rootEntry.Data;
    const exit = (root.list as any[]).find((e) => e.Data.$type === "workExitAnim");
    if (!exit) throw new Error("the game's workspot for the other person is not the shape REDcode knows");
    Object.assign(exit.Data, copyOf(entry));
    root.list = (root.list as any[]).filter((e) => e.Data.$type !== "workExitAnim" || e === exit);
    for (const s of tree.finalAnimsets) if (!players.includes(text(s.rig).toLowerCase())) setUp(s, text(s.rig).toLowerCase() === other.anim.rig.toLowerCase() ? sets.other : undefined);
    await save(spots.other, doc);
  }
  for (const spot of [spots.v, spots.other]) {
    for (const s of (await back(spot)).Data.RootChunk.workspotTree.Data.finalAnimsets as any[]) {
      const want = [...s.animations.gameplay, ...s.animations.cinematics].map((e: any) => text(e.animSet));
      if (JSON.stringify(want) !== JSON.stringify((s.loadingHandles as any[]).map(text))) throw new Error(`${spot}: ${want.length} animation sets but ${s.loadingHandles.length} loading handles for ${text(s.rig)}, which crashes the game. Nothing was added to the list`);
    }
  }

  // 3. The pair says what was made, so the list and the scripts can be made from the pairs alone.
  // The pair as it is now: its place or a mark may have been changed in a tab while this ran, and then it shows as changed.
  savePair(project, { ...(pairsOf(project).find((p) => p.id === pair.id) ?? pair), game: { made: now, script: PairScript, place: pair.place, ...(holds.length ? { holds } : {}), ...(pair.endAsBegan ? { endAsBegan: pair.endAsBegan } : {}), ...(pair.marks?.length ? { marks: pair.marks } : {}), ...(camera?.keys.length ? { camera } : {}) } });
  const l = await writePairList(bridge, project, pair.name);
  return { files: [...written, ...l.files], script: l.script!, notes };
}

/** A pair and the same move on its other bodies, all made for the game: the script plays the one that fits the person. */
export async function makeBodiesForGame(bridge: Bridge, project: Project, pair: FoundPair, options: { cacheDir: string }): Promise<PairGameReport> {
  const all = bodiesOf(project, pair);
  for (const p of all) {
    const problem = pairGameProblem(p);
    if (problem) throw new Error(`${p.name} cannot be made for the game: ${problem}`);
  }
  const files = new Set<string>();
  const notes: string[] = [];
  let script = "";
  for (const p of all) {
    const r = await makePairForGame(bridge, project, p, options);
    r.files.forEach((f) => files.add(f));
    notes.push(...r.notes.map((n) => (all.length > 1 ? `${p.name}: ${n}` : n)));
    script = r.script;
  }
  return { files: [...files], script, notes };
}

/** A pair's files for the game taken out, and the mod's list and scripts made again without it. */
export async function removePairForGame(bridge: Bridge, project: Project, name: string): Promise<void> {
  if (!isSafeName(name)) throw new Error(`the pair's name is not a safe name: ${JSON.stringify(name)}`);
  const at = pairGamePaths(project);
  fs.rmSync(path.join(project.archiveDir, ...at.folder.split(BS), name), { recursive: true, force: true });
  await writePairList(bridge, project);
}

/** The mod's list of pairs and its scripts, from the pairs made for the game; with none left, they go. */
async function writePairList(bridge: Bridge, project: Project, latest?: string): Promise<{ files: string[]; script?: string }> {
  const at = pairGamePaths(project);
  const listFile = path.join(project.archiveDir, ...at.list.split(BS));
  const script = path.join(at.scripts, `${at.name}Pairs.reds`);
  const trial = path.join(at.scripts, `${at.name}PairsTry.reds`);
  const pairs = pairsOf(project).filter((p) => p.game && p.clips.every(Boolean));
  const cameraFile = path.join(project.archiveDir, ...cameraPath(at).split(BS));
  const filmed = pairs.some((p) => p.game?.camera);
  if (!filmed) fs.rmSync(cameraFile, { force: true });
  if (!pairs.length) {
    for (const f of [listFile, script, trial]) fs.rmSync(f, { force: true });
    return { files: [] };
  }
  const r = await bridge.request<any>("cr2w.toJson", { path: GameList });
  const doc = JSON.parse(typeof r === "string" ? r : r.json);
  const fists = (doc.Data.RootChunk.effects as any[]).find((e) => text(e.tag) === "Wea_Fists");
  if (!fists) throw new Error("the game's list of finishers has no fists entry to start from");
  let next = Math.max(...[...JSON.stringify(doc).matchAll(/"Handle(?:Ref)?Id":"(\d+)"/g)].map((m) => Number(m[1]))) + 1;
  doc.Data.RootChunk.effects = pairs.map((p) => {
    // Each entry with handles of its own.
    const ids = new Map<string, string>();
    const copy = JSON.parse(JSON.stringify(fists), (k, x) => {
      if ((k !== "HandleId" && k !== "HandleRefId") || typeof x !== "string") return x;
      if (!ids.has(x)) ids.set(x, String(next++));
      return ids.get(x);
    });
    copy.tag = cname(p.name);
    let found = 0;
    const walk = (o: any) => {
      if (!o || typeof o !== "object") return;
      if (o.$type === "gameRegular1v1FinisherScenario") {
        found++;
        o.attackerWorkspot = ref(`${at.folder}${BS}${p.name}${BS}v.workspot`, "Soft");
        o.targetWorkspot = ref(`${at.folder}${BS}${p.name}${BS}other.workspot`, "Soft");
        o.syncData = [{ $type: "gameFinisherSyncData", effector: { $type: "TweakDBID", $storage: "string", $value: Harmless }, syncAnimSlotName: cname(p.name) }];
      }
      for (const x of Object.values(o)) walk(x);
    };
    walk(copy);
    if (!found) throw new Error("the game's fists entry is not the shape REDcode knows");
    return copy;
  });
  fs.mkdirSync(path.dirname(listFile), { recursive: true });
  await bridge.request("cr2w.fromJson", { outFile: listFile, json: JSON.stringify(doc) });

  if (filmed) await bridge.request("cr2w.fromJson", { outFile: cameraFile, json: JSON.stringify(await cameraObject(bridge)) });

  // The trial key goes with the first pair made; once the modder deletes it, it stays gone.
  const first = !fs.existsSync(script);
  fs.mkdirSync(at.scripts, { recursive: true });
  fs.writeFileSync(script, pairScript(project, pairs));
  const withTrial = first || fs.existsSync(trial);
  const last = pairs.find((p) => p.name === latest) ?? pairs[0];
  if (withTrial) fs.writeFileSync(trial, trialScript(project, familiesOf(pairs).find((f) => f.pairs.includes(last))!.name));
  const rel = (f: string) => path.relative(project.dir, f);
  return { files: [rel(listFile), ...(filmed ? [rel(cameraFile)] : []), rel(script), ...(withTrial ? [rel(trial)] : [])], script: rel(script) };
}

/** The pairs by the name a script plays: a move, and the same move on other bodies. */
function familiesOf(pairs: FoundPair[]): { name: string; pairs: FoundPair[] }[] {
  const out = new Map<string, { name: string; pairs: FoundPair[] }>();
  for (const p of pairs) {
    const first = leadOf(pairs, p);
    const f = out.get(first.id) ?? { name: first.name, pairs: [] };
    // The pair the others were made from comes first.
    if (p === first) f.pairs.unshift(p);
    else f.pairs.push(p);
    out.set(first.id, f);
  }
  return [...out.values()];
}

/** The game's name for each rig's build (its program's own list), and how to say it. */
const Builds: Partial<Record<Rig["id"], { name: string; said: string }>> = {
  man_base: { name: "ManAverage", said: "a man of average build" },
  woman_base: { name: "WomanAverage", said: "a woman of average build" },
  man_big: { name: "ManBig", said: "a big man" },
};
const buildOf = (p: FoundPair) => {
  const rig = rigFor(p.clips.find((c) => c && !isPlayerRig(rigFor(c.anim.rig)!))!.anim.rig)!;
  return Builds[rig.id]!;
};

const inScript = (p: string) => p.split(BS).join("\\\\");

/** The script with the call: rewritten by each Make for Game, so a modder's own code goes in a file of its own. */
function pairScript(project: Project, pairs: FoundPair[]): string {
  const at = pairGamePaths(project);
  const cls = `${at.name}PairSystem`;
  const cameras = pairs.flatMap((p) => (p.game?.camera ? [{ entry: p.name, camera: p.game.camera }] : []));
  const camera = cameras.length ? cameraScript(at.name, cameraPath(at), cameras) : undefined;
  const files = [at.list, ...(camera ? [cameraPath(at)] : []), ...pairs.flatMap((p) => ["v", "other"].map((w) => `${at.folder}${BS}${p.name}${BS}${w}.workspot`))];
  // A person's build by the name the game gives it. Their gender is not set on people in the street (read in the game,
  // 2026-12-18: None for all of them), so it cannot be asked.
  const families = familiesOf(pairs);
  const entries = families.map((f) => `    if Equals(pair, n"${f.name}") {\n${f.pairs.map((p) => `      if Equals(body, n"${buildOf(p).name}") { return n"${p.name}"; }\n`).join("")}    }\n`);
  const fits = families.map((f) => `    if Equals(pair, n"${f.name}") {\n      return NotEquals(this.Entry(pair, target), n"") ? "" : "the pair ${f.name} is made for ${f.pairs.map((p) => buildOf(p).said).join(" or ")}";\n    }\n`);
  const marks = pairs.map((p) => {
    const v = p.clips.find((c) => c && isPlayerRig(rigFor(c.anim.rig)!))!;
    const all = [...(p.marks ?? []).map((m) => ({ name: m.name, at: m.at })), { name: "end", at: v.anim.seconds }].sort((a, b) => a.at - b.at);
    return `    if Equals(entry, n"${p.name}") {\n${all.map((m) => `      this.Mark(pair, n"${m.name}", ${m.at.toFixed(2)}, player, target);\n`).join("")}    }\n`;
  });
  return `// Made by REDcode's Make for Game from the pairs of ${project.name}. It is written again each time, so keep your own code in
// another file. It needs Codeware.
//
// To play a pair with someone V is close to:
//   import ${at.name}.Pairs.*
//   let why: String = ${cls}.Get(game).Play(n"${families[0].name}", target);
// An empty answer means it started. Otherwise it says why not, in words.
//
// V is told each mark as the move reaches it, and "end" when it is over. In a file of your own:
//   import ${at.name}.Pairs.*
//   @addMethod(PlayerPuppet)
//   protected cb func On${at.name}Pair(evt: ref<${at.name}PairMark>) -> Bool {
//     if Equals(evt.mark, n"hit") { /* evt.pair, evt.target */ }
//   }
//
// The pairs, and who each is for: ${families.map((f) => `${f.name} (${f.pairs.map((p) => buildOf(p).said).join(", ")})`).join("; ")}
module ${at.name}.Pairs

// A moment of a pair, sent to V.
public class ${at.name}PairMark extends Event {
  public let pair: CName;
  public let mark: CName;
  public let target: wref<NPCPuppet>;
}

public class ${at.name}PairMarkCall extends DelayCallback {
  public let player: wref<PlayerPuppet>;
  public let event: ref<${at.name}PairMark>;

  public func Call() -> Void {
    if IsDefined(this.player) {
      this.player.QueueEvent(this.event);
    }
  }
}

${camera ? `${camera.classes.slice(1)}\n` : ""}public class ${cls} extends ScriptableSystem {
  private let m_files: array<ref<ResourceToken>>;
${camera?.fields ?? ""}
  public final static func Get(game: GameInstance) -> ref<${cls}> {
    return GameInstance.GetScriptableSystemsContainer(game).Get(n"${at.name}.Pairs.${cls}") as ${cls};
  }

  private func OnAttach() -> Void {
    this.Load();
  }

  // The list and the workspots are held in memory, so a pair starts at once.
  private func Load() -> Void {
    let depot: ref<ResourceDepot> = GameInstance.GetResourceDepot();
    ArrayClear(this.m_files);
${files.map((f) => `    ArrayPush(this.m_files, depot.LoadResource(r"${inScript(f)}"));`).join("\n")}
  }

  // Whether every file is in memory. One that failed is asked for again.
  public func Ready() -> Bool {
    let i: Int32 = 0;
    while i < ArraySize(this.m_files) {
      if !IsDefined(this.m_files[i]) || this.m_files[i].IsFailed() {
        this.Load();
        return false;
      }
      if !this.m_files[i].IsLoaded() {
        return false;
      }
      i += 1;
    }
    return ArraySize(this.m_files) > 0;
  }

  // The pair's entry for this person's body, or nothing when it has none.
  private func Entry(pair: CName, target: ref<NPCPuppet>) -> CName {
    let body: CName = target.GetBodyType();
${entries.join("")}    return n"";
  }

  // Empty when the pair has a clip for this person's body, else why not.
  public func Fits(pair: CName, target: ref<NPCPuppet>) -> String {
${fits.join("")}    return s"there is no pair named \\(pair)";
  }

  // Plays a pair: V stands still, and the other person is moved to their place. Empty when it started, else why not.
${camera ? "  // With an Action Camera the view goes out of V's eyes as it was keyed; inFirstPerson leaves it in them.\n" : ""}  public func Play(pair: CName, target: ref<NPCPuppet>${camera ? ", opt inFirstPerson: Bool" : ""}) -> String {
    let game: GameInstance = this.GetGameInstance();
    let player: ref<PlayerPuppet> = GetPlayer(game);
    if !IsDefined(player) || !IsDefined(target) {
      return "there is nobody to play it with";
    }
    if !ScriptedPuppet.IsActive(target) {
      return "the other person is down";
    }
    let why: String = this.Fits(pair, target);
    if NotEquals(why, "") {
      return why;
    }
    let spots: ref<WorkspotGameSystem> = GameInstance.GetWorkspotSystem(game);
    if spots.IsActorInWorkspot(player) {
      return "V is in another animation";
    }
    if !this.Ready() {
      return "its files are still loading";
    }
    let entry: CName = this.Entry(pair, target);
    let inList: EffectRef;
    inList.set = ResourceRef.FromPath(r"${inScript(at.list)}");
    inList.tag = entry;
    let effect: ref<EffectInstance> = GameInstance.GetGameEffectSystem(game).CreateEffect(inList, player);
    if !IsDefined(effect) {
      return "the game did not find it in the list";
    }
    // As the game does before a finisher: the clips that fit this body.
    let body: ref<AnimWrapperWeightSetter> = new AnimWrapperWeightSetter();
    body.key = target.GetBodyType();
    body.value = 1.0;
    player.QueueEvent(body);
    EffectData.SetVector(effect.GetSharedData(), GetAllBlackboardDefs().EffectSharedData.position, target.GetWorldPosition());
    EffectData.SetEntity(effect.GetSharedData(), GetAllBlackboardDefs().EffectSharedData.entity, target);
    if !effect.Run() {
      return "the game did not run it";
    }
${marks.join("")}${camera ? "    if !inFirstPerson {\n      this.StartCamera(entry, player);\n    }\n" : ""}    return "";
  }
${camera?.methods ?? ""}
  // Every mark is asked for at the start, and keeps to slow motion as the move does.
  private func Mark(pair: CName, mark: CName, at: Float, player: ref<PlayerPuppet>, target: ref<NPCPuppet>) -> Void {
    let call: ref<${at.name}PairMarkCall> = new ${at.name}PairMarkCall();
    call.player = player;
    call.event = new ${at.name}PairMark();
    call.event.pair = pair;
    call.event.mark = mark;
    call.event.target = target;
    GameInstance.GetDelaySystem(this.GetGameInstance()).DelayCallback(call, at, true);
  }
}
`;
}

/** The trial: one key that plays the pair made last with the person in the middle of the screen. */
function trialScript(project: Project, pair: string): string {
  const at = pairGamePaths(project);
  const cls = `${at.name}PairSystem`;
  return `// A trial key for the pairs of ${project.name}, made by REDcode's Make for Game: look at someone within 4 m and press / (slash).
// Each Make for Game writes it again, so to change the key, copy it to a file of your own and delete this one.
// Delete this file before you share the mod; REDcode does not make it again once it is gone.
module ${at.name}.PairsTry
import ${at.name}.Pairs.*

// Each mark on screen as the move reaches it.
@addMethod(PlayerPuppet)
protected cb func On${at.name}PairTrialMark(evt: ref<${at.name}PairMark>) -> Bool {
  let shown: SimpleScreenMessage;
  shown.isShown = true;
  shown.duration = 1.5;
  shown.message = NameToString(evt.pair) + ": " + NameToString(evt.mark);
  GameInstance.GetBlackboardSystem(this.GetGame()).Get(GetAllBlackboardDefs().UI_Notifications).SetVariant(GetAllBlackboardDefs().UI_Notifications.WarningMessage, ToVariant(shown), true);
}

public class ${at.name}PairTrial extends ScriptableSystem {
  private func OnAttach() -> Void {
    GameInstance.GetCallbackSystem().RegisterCallback(n"Input/Key", this, n"OnKeyInput");
  }

  private cb func OnKeyInput(evt: ref<KeyInputEvent>) -> Void {
    if NotEquals(evt.GetAction(), EInputAction.IACT_Press) || NotEquals(evt.GetKey(), EInputKey.IK_Slash) {
      return;
    }
    let game: GameInstance = this.GetGameInstance();
    let player: ref<PlayerPuppet> = GetPlayer(game);
    if !IsDefined(player) {
      return;
    }
    let target: ref<NPCPuppet> = GameInstance.GetTargetingSystem(game).GetLookAtObject(player, false, false) as NPCPuppet;
    let why: String = "look at someone within 4 m";
    if IsDefined(target) && Vector4.Distance(player.GetWorldPosition(), target.GetWorldPosition()) < 4.0 {
      why = ${cls}.Get(game).Play(n"${pair}", target);
    }
    let shown: SimpleScreenMessage;
    shown.isShown = true;
    shown.duration = 5.0;
    shown.message = Equals(why, "") ? "${pair}" : "${pair} did not start: " + why;
    GameInstance.GetBlackboardSystem(game).Get(GetAllBlackboardDefs().UI_Notifications).SetVariant(GetAllBlackboardDefs().UI_Notifications.WarningMessage, ToVariant(shown), true);
  }
}
`;
}
