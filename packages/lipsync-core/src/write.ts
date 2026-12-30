// Made lines into the game (REDcode's docs/design/made-lines.md, W1; #51): a spoken line written as the game's lip
// sync, into a project. From an EDGEwave take on disk (its WAV and letter timings) it makes the mouth's tracks,
// fits them into a clip of the speaker's own head (a game clip as the template: its joints held still for the
// line's length, its extras), and REDbridge's project.import adds the clip to the speaker's set in the project.
// Beside the set's .glb goes a record of the line (words, take, timings, id, clip), which the Animation Timeline's
// Line lane and EDGEdirector read. A line whose string id REDcode made is registered by REDcode in the project's
// own files (a subtitle file, its map, a voice-over map once the line has a .wem, and an .xl listing them), so the
// game speaks it with no scene tool; a line whose id the caller gave is the caller's to register.
// The probe this came from is tools/probes/lipsync-write/make.mjs (P-line passed in the game on 2026-12-12).
// No VS Code imports; REDbridge 0.15.0 or later (its .anims import keeps float tracks).

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { clipOf, readAccessor, readGlbHead, writeGlb } from "../../anim-core/src/glb";
import type { GlbAnimation } from "../../anim-core/src/glb";
import { DefaultLanguage, LipsyncError, lipsyncCacheDir, lipsyncLines, sampleTrack, type BridgeCall, type LipsyncClip, type LipsyncTrack } from "./lines";
import { editLips, readLipEdits, type LipEdit } from "./edits";
import { speechClip, type LineTimings } from "./speech";

/** The game keeps lip sync keys on 30 frames a second. */
const Fps = 30;

/** A game clip on a woman's and a man's head, for a speaker the game has no lip sync for. */
export const DefaultTemplates = {
  female: { speaker: "judy" },
  male: { speaker: "jackie" },
} as const;

/** Makes a take's `.wem` at a game path in a project, as EDGEwave's `wemOf` does: its file, or why there is none. */
export type WemMaker = (o: { take: string; gamePath: string; project: string }) => Promise<{ file: string } | { reason: string }>;

/** A line's voice for the game: its `.wem`, or why there is none and the game path one belongs at. */
export interface LineVoice {
  gamePath?: string;
  file?: string;
  none?: string;
  at?: string;
}

export interface WriteLineRequest {
  /** An EDGEwave take: `<name>.timings.json`, with `<name>.wav` beside it. */
  take: string;
  /** The voice tag the line is for, such as `judy`: the set is named after it, and its head is the template. */
  speaker: string;
  /** The project folder (with `source\archive`). */
  project: string;
  /** Which V hears it: `female` writes `f_<hex>`, the clip the game plays when a line has one variant. */
  gender?: "female" | "male";
  /** The line's string id, when the caller has one (EDGEquest's): decimal, or hex with `0x`. Without, REDcode
   *  makes one from the project, the speaker and the words, the same each time. */
  stringId?: string;
  language?: string;
  /** The mod's folder in game paths; the project's name in lowercase by default. */
  mod?: string;
  /** A game clip on the speaker's head to build on, in place of one found from the speaker's lines. */
  template?: { set: string; clip: string };
  /** Register the line in the project's own files. Default: when REDcode made the id. */
  register?: boolean;
  /** The set's game path, in place of `<mod>\lipsync\<language>\<speaker>.anims`: a set another tool names, such
   *  as REDnode's try sets (`mod\rednode\try\try_<n>.anims`). */
  set?: string;
  /** Start the set afresh, holding only this line, on this speaker's head: for a set that holds one line, which
   *  each try fills with another speaker's. */
  fresh?: boolean;
  /** Makes the line's `.wem` (EDGEwave's). Without, a `.wem` already at the line's place and made from the same
   *  WAV is taken; any other there is an earlier take's and goes. */
  makeWem?: WemMaker;
  /** The lips to write in place of the ones made from the letters: voiceClip's, made from the sound (W4). */
  lips?: { model: string; clip: LipsyncClip };
  /** Changes by hand over those lips (W5): stretches made stronger, moved or smoothed, and curves pulled. Without,
   *  a line written again from the same take on the same lips keeps its own; an empty list takes them off. */
  edits?: LipEdit[];
}

/** Lips made from a line's sound, as its record keeps them: each pose's value on every frame, as text. */
export interface MadeLips {
  from: "voice";
  /** The Audio2Face model that made them. */
  model: string;
  fps: number;
  poses: Record<string, string>;
}

export interface WrittenLine {
  /** The set's game path and its file in the project. */
  set: string;
  setFile: string;
  clip: string;
  seconds: number;
  /** Decimal, as the subtitle and voice-over maps hold it, and in 16 hex digits, as clip and .wem names do. */
  stringId: string;
  hex: string;
  /** The words, without EDGEwave's bracketed directions: the subtitle. */
  text: string;
  /** The take's WAV, copied beside the record. */
  wav: string;
  /** The .wem in the project, or why there is none and the game path one belongs at (W2). */
  wem: LineVoice;
  record: string;
  rig?: string;
  /** Who registers the line in the game: REDcode in the project's own files, or the caller. */
  registered: "redcode" | "caller";
  /** The files REDcode's registration wrote. */
  registration?: { subtitles: string; subtitleMap: string; voiceoverMap?: string; xl: string };
  /** The template the clip was built on. */
  template: { set: string; clip: string };
  import: { added?: unknown; updated?: unknown; notes?: unknown };
}

/** The record kept beside the set, one per line. */
export interface MadeLineRecord {
  redcode: "made-line";
  version: 1;
  text: string;
  /** The take's own text, directions and all. */
  sent?: string;
  speaker: string;
  gender: "female" | "male";
  language: string;
  stringId: string;
  hex: string;
  clip: string;
  set: string;
  seconds: number;
  rig?: string;
  /**
   * The take's file name (not its folder: the record travels with a project a modder may share, and the folder is under
   * their user profile; EDGEweb, 2026-12-14), and its WAV beside the record (a file name).
   */
  take: string;
  wav: string;
  timings: LineTimings;
  /** How its lips were made, when not from the letters' timing. */
  lips?: MadeLips;
  /** The changes by hand over its lips, which `lips` and the letters' own do not have in them. */
  edits?: LipEdit[];
  registered: "redcode" | "caller";
  wem?: { gamePath: string };
  template: { set: string; clip: string };
  made: string;
}

const gamePath = (p: string) => p.replace(/\//g, "\\");
const fileOf = (root: string, game: string) => path.join(root, ...gamePath(game).split("\\"));
const safeName = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "") || "mod";

/** The mod's folder name from a project: its `.cpmodproj`'s name, else the folder's, lowercase with no spaces. */
export function modOfProject(project: string): string {
  const proj = fs.existsSync(project) ? fs.readdirSync(project).find((n) => n.toLowerCase().endsWith(".cpmodproj")) : undefined;
  return safeName(proj ? proj.replace(/\.cpmodproj$/i, "") : path.basename(project));
}

/** Where a speaker's made lines go: one set per speaker and language (decision 1). */
export function madeLineSet(mod: string, speaker: string, language = DefaultLanguage): string {
  return `${safeName(mod)}\\lipsync\\${language}\\${safeName(speaker)}.anims`;
}

const setPath = /^(?!\\)(?!.*(?:\.\.|[:/<>"|?*]))[^\\]+(?:\\[^\\]+)*\.anims$/;

/** The mod and language of a set REDcode names itself, from its path. */
const ownSet = (set: string) => {
  const m = /^([a-z0-9_]+)\\lipsync\\([a-z]{2}-[a-z]{2})\\[^\\]+\.anims$/.exec(set);
  return m ? { mod: m[1], language: m[2] } : undefined;
};

/** Where a made line's `.wem` goes: a `vo` folder beside its set, in lowercase as game paths are. */
export function madeLineVoice(set: string, speaker: string, clip: string): string {
  if (!setPath.test(set)) throw new LipsyncError(`"${set}" is not a set's game path.`);
  if (!/^[fm]_[0-9a-f]{16}$/i.test(clip)) throw new LipsyncError(`"${clip}" is not a line's clip: f_ or m_ and 16 hex digits.`);
  return `${set.replace(/[^\\]+$/, "")}vo\\${safeName(speaker)}_${clip}.wem`.toLowerCase();
}

/**
 * The `.wem` of a line from the WAV `wav`: one already there and made from these same samples, else a new one from
 * `make`. One left from another take would not fit the lips, so it goes. A maker that fails is an answer, not an
 * error: a line without its voice is still a line.
 */
async function voiceOf(o: { project: string; archiveDir: string; gamePath: string; wav: string; keptWav: string; make?: WemMaker }): Promise<LineVoice> {
  const file = fileOf(o.archiveDir, o.gamePath);
  if (fs.existsSync(file) && fs.existsSync(o.keptWav) && fs.readFileSync(o.keptWav).equals(fs.readFileSync(o.wav))) return { gamePath: o.gamePath, file };
  fs.rmSync(file, { force: true });
  let none = "No .wem yet. EDGEwave makes one from the take at this game path (voice_take_wem in its MCP server); then write the line again.";
  if (o.make) {
    try {
      const r = await o.make({ take: o.wav, gamePath: o.gamePath, project: o.project });
      if ("file" in r && fs.existsSync(file)) return { gamePath: o.gamePath, file };
      none = "reason" in r ? r.reason : `EDGEwave made no .wem at ${o.gamePath}.`;
    } catch (e) {
      none = e instanceof Error ? e.message : String(e);
    }
  }
  return { none, at: o.gamePath };
}

/** The words of a take, without EDGEwave's bracketed directions (`[whispers]`). */
export function spokenText(text: string): string {
  return text.replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
}

function fnv1a64(s: string): bigint {
  let h = 0xcbf29ce484222325n;
  for (const b of Buffer.from(s, "utf8")) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n);
  return h;
}

/** A made line's string id: from the mod, the speaker and the words, below 2^63 as EDGEquest's are. */
export function madeStringId(mod: string, speaker: string, text: string): string {
  return (fnv1a64(`redcode-made-line:${safeName(mod)}:${safeName(speaker)}:${spokenText(text)}`) & 0x7fffffffffffffffn).toString();
}

/** A string id given as decimal, or hex with `0x` (or with a letter a to f in it), as decimal. */
export function parseStringId(id: string): string {
  const s = id.trim();
  const hex = /^0x/i.test(s) ? s.slice(2) : /[a-f]/i.test(s) ? s : undefined;
  if (hex !== undefined) {
    if (!/^[0-9a-f]{1,16}$/i.test(hex)) throw new LipsyncError(`"${id}" is not a string id: hex has at most 16 digits.`);
    return BigInt(`0x${hex}`).toString();
  }
  if (!/^\d{1,20}$/.test(s) || BigInt(s) > 0xffffffffffffffffn) throw new LipsyncError(`"${id}" is not a string id: give it in decimal, or in hex starting 0x.`);
  return BigInt(s).toString();
}

const hexOf = (stringId: string) => BigInt(stringId).toString(16).toUpperCase().padStart(16, "0");

/** A WAV's length in seconds. */
export function wavSeconds(file: string): number {
  const b = fs.readFileSync(file);
  let at = 12;
  let fmt: { channels: number; rate: number; bits: number } | undefined;
  while (at + 8 <= b.length) {
    const id = b.toString("latin1", at, at + 4);
    const size = b.readUInt32LE(at + 4);
    if (id === "fmt ") fmt = { channels: b.readUInt16LE(at + 10), rate: b.readUInt32LE(at + 12), bits: b.readUInt16LE(at + 22) };
    if (id === "data" && fmt) return size / (fmt.rate * fmt.channels * (fmt.bits / 8));
    at += 8 + size + (size % 2);
  }
  throw new LipsyncError(`${file} is not a WAV the tools can read: it has no data chunk.`);
}

/** Reads an EDGEwave take: its words, timings and WAV. */
export function readTake(take: string): { text: string; sent?: string; timings: LineTimings; wav: string; seconds: number } {
  if (!fs.existsSync(take)) throw new LipsyncError(`No take at ${take}.`);
  const j = JSON.parse(fs.readFileSync(take, "utf8")) as { text?: string; sent?: string; timings?: LineTimings } & LineTimings;
  const timings = j.timings ?? j;
  if (!Array.isArray(timings?.characters) || timings.characters.length !== timings.starts?.length || timings.characters.length !== timings.ends?.length)
    throw new LipsyncError(`${take} has no letter timings (characters, starts and ends).`);
  const wav = take.replace(/\.timings\.json$/i, ".wav");
  if (wav === take || !fs.existsSync(wav)) throw new LipsyncError(`No WAV beside ${take}: a take is <name>.timings.json with <name>.wav.`);
  const text = j.text ?? timings.characters.join("");
  return { text, sent: j.sent, timings, wav, seconds: wavSeconds(wav) };
}

/** A game clip on the speaker's head: the speaker's first line in the game, or the default head of the gender. */
async function templateOf(call: BridgeCall, speaker: string, gender: "female" | "male", language: string): Promise<{ set: string; clip: string }> {
  const fromLines = async (who: string) => {
    const page = await lipsyncLines(call, { character: who, language, limit: 20 });
    for (const s of page.scenes) {
      const line = !s.error && s.lines.find((l) => l.clip.startsWith("f_")) ;
      if (line) return { set: s.set, clip: line.clip };
    }
    return undefined;
  };
  try {
    const own = await fromLines(speaker);
    if (own) return own;
  } catch (e) {
    if (!(e instanceof LipsyncError)) throw e;
  }
  const fallback = await fromLines(DefaultTemplates[gender].speaker);
  if (!fallback) throw new LipsyncError(`No game lip sync to build on: neither ${speaker} nor ${DefaultTemplates[gender].speaker} has a line in ${language}.`);
  return fallback;
}

/** The template's export, kept in the lip sync cache: the whole set exported once with only that clip. */
async function templateGlb(call: BridgeCall, template: { set: string; clip: string }): Promise<string> {
  const dir = path.join(lipsyncCacheDir(), "write", fnv1a64(`${gamePath(template.set).toLowerCase()}|${template.clip}`).toString(16));
  const done = path.join(dir, "template.glb");
  if (fs.existsSync(done)) return done;
  const archive = path.join(dir, "archive");
  const raw = path.join(dir, "raw");
  const file = fileOf(archive, template.set);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.mkdirSync(raw, { recursive: true });
  await call("archive.extract", { path: template.set, outFile: file });
  const ex = (await call("project.export", { file, archiveDir: archive, rawDir: raw, options: { animations: [template.clip] } })) as { written?: string[] };
  const written = ex?.written?.[0];
  if (!written) throw new LipsyncError(`REDbridge exported nothing from ${template.set}.`);
  fs.copyFileSync(path.join(raw, written), done);
  fs.rmSync(archive, { recursive: true, force: true });
  fs.rmSync(raw, { recursive: true, force: true });
  return done;
}

/** The made line's tracks by name, as flat [seconds, value, ...]: the mouth from the timings, each pose's
 *  override (its negative, as every game clip has), and the envelopes from when the line is spoken. */
function lineTracks(timings: LineTimings, seconds: number, name: string, lips?: LipsyncClip, edits?: LipEdit[]): Map<string, number[]> {
  const letters = speechClip(timings, { name, seconds });
  const made = editLips(lips ?? letters, edits);
  const spoken = letters.events.filter((e) => e.end > e.start);
  const tracks = new Map<string, number[]>();
  if (!spoken.length) return tracks;
  const talkFrom = Math.max(0, Math.min(...spoken.map((e) => e.start)) - 0.15);
  const talkTo = Math.min(seconds, Math.max(...spoken.map((e) => e.end)) + 0.1);
  const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const envelope = (t: number, ramp = 0.25) => ease((t - (talkFrom - ramp)) / ramp) * (1 - ease((t - talkTo) / ramp));
  const sampled = (fn: (t: number) => number) => {
    const keys: number[] = [];
    for (let f = 0; f / Fps <= seconds + 1e-6; f++) keys.push(f / Fps, fn(f / Fps));
    return keys;
  };
  for (const t of made.tracks) {
    tracks.set(t.name, t.keys);
    tracks.set(`${t.name.replace(/LipsyncPoseOutput$/, "")}AnimOverrideWeight`, t.keys.map((v, i) => (i % 2 ? -v : v)));
  }
  const jaw = made.tracks.find((t) => t.name === "jaw_mid_openLipsyncPoseOutput");
  tracks.set("lipSyncEnvelope", sampled((t) => envelope(t)));
  tracks.set("muzzleLips", sampled((t) => envelope(t)));
  tracks.set("lowerFace", sampled((t) => 0.35 * envelope(t)));
  if (jaw) tracks.set("jaliJaw", sampled((t) => 0.85 * sampleTrack(jaw, t)));
  return tracks;
}

const lipsToKeep = (lips: { model: string; clip: LipsyncClip }): MadeLips => {
  const frames = Math.floor(lips.clip.seconds * Fps + 1e-6);
  return {
    from: "voice",
    model: lips.model,
    fps: Fps,
    poses: Object.fromEntries(lips.clip.tracks.map((t) => [t.name.replace(/LipsyncPoseOutput$/, ""), Array.from({ length: frames + 1 }, (_, f) => +sampleTrack(t, f / Fps).toFixed(3)).join(" ")])),
  };
};

/** A made line's lips as they were made, for editLips to put its record's edits over: from the record's own lips,
 *  else from its letters. */
export function madeClip(rec: Pick<MadeLineRecord, "clip" | "seconds" | "timings" | "lips">, from: "record" | "letters" = "record"): ReturnType<typeof speechClip> {
  const letters = speechClip(rec.timings, { name: rec.clip, seconds: rec.seconds });
  const lips = from === "record" ? rec.lips : undefined;
  if (!lips?.poses || !(lips.fps > 0)) return letters;
  const tracks = Object.entries(lips.poses).map(([pose, text]) => {
    const values = String(text).split(" ").map(Number).filter(Number.isFinite);
    const part = /^(jaw|tongue|lips|cheek|nose)/.exec(pose)?.[1] ?? (/brows/.test(pose) ? "brow" : /^eye/.test(pose) ? "eye" : "other");
    return { name: `${pose}LipsyncPoseOutput`, group: "lipsync", part, keys: values.flatMap((v, f) => [f / lips.fps, v]), min: Math.min(0, ...values), max: Math.max(0, ...values) } as LipsyncTrack;
  });
  return { ...letters, tracks };
}

/** The track keys on the game's frames, a frame kept only where the value changes. */
function frameKeys(tracks: Map<string, number[]>, names: string[], seconds: number) {
  const index = new Map(names.map((n, i) => [n, i]));
  const frames = Math.round(seconds * Fps);
  const trackKeys: { trackIndex: number; time: number; value: number }[] = [];
  for (const [name, keys] of tracks) {
    const i = index.get(name);
    if (i === undefined) continue;
    const track = { keys } as LipsyncTrack;
    const values = Array.from({ length: frames + 1 }, (_, f) => +sampleTrack(track, Math.min(seconds, f / Fps)).toFixed(5));
    values.forEach((v, f) => {
      const same = f > 0 && f < frames && v === values[f - 1] && v === values[f + 1];
      if (!same) trackKeys.push({ trackIndex: i, time: +Math.min(seconds, f / Fps).toFixed(4), value: v === 0 ? 0 : v });
    });
  }
  const keyed = new Set(trackKeys.map((k) => k.trackIndex));
  const constTrackKeys = names.map((_, i) => i).filter((i) => !keyed.has(i)).map((i) => ({ trackIndex: i, time: 0, value: 0 }));
  return { trackKeys, constTrackKeys, unknown: [...tracks.keys()].filter((n) => !index.has(n)) };
}

/** The clip as a .glb: the template's joints held still for the line's length (WolvenKit takes a clip's length
 *  from its channels), our float tracks in its extras. */
function clipGlb(templateFile: string, templateClip: string, clip: string, seconds: number, keys: ReturnType<typeof frameKeys>): Buffer {
  const one = clipOf(templateFile, templateClip);
  const json = one.json;
  const a = json.animations![0] as GlbAnimation & { extras?: Record<string, unknown> };
  a.name = clip;
  a.extras = { ...(a.extras ?? {}), trackKeys: keys.trackKeys, constTrackKeys: keys.constTrackKeys, animEvents: null };
  const parts: Buffer[] = [one.bin ?? Buffer.alloc(0)];
  let length = parts[0].length;
  json.bufferViews ??= [];
  json.accessors ??= [];
  const addFloats = (values: number[], type: "SCALAR" | "VEC3" | "VEC4") => {
    const pad = (4 - (length % 4)) % 4;
    if (pad) {
      parts.push(Buffer.alloc(pad));
      length += pad;
    }
    const buf = Buffer.alloc(values.length * 4);
    values.forEach((v, i) => buf.writeFloatLE(v, i * 4));
    json.bufferViews!.push({ buffer: 0, byteOffset: length, byteLength: buf.length });
    parts.push(buf);
    length += buf.length;
    const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type];
    const acc: Record<string, unknown> = { bufferView: json.bufferViews!.length - 1, componentType: 5126, count: values.length / n, type };
    if (type === "SCALAR") Object.assign(acc, { min: [Math.min(...values)], max: [Math.max(...values)] });
    json.accessors!.push(acc as never);
    return json.accessors!.length - 1;
  };
  for (const s of a.samplers) {
    if ((s.interpolation ?? "LINEAR") === "STEP") continue;
    const first = readAccessor(one, s.output)[0];
    const type = json.accessors[s.output].type as "VEC3" | "VEC4";
    s.input = addFloats([0, seconds], "SCALAR");
    s.output = addFloats([...first, ...first], type);
  }
  json.buffers = [{ byteLength: length }];
  return writeGlb(json, Buffer.concat(parts));
}

/**
 * Writes a made line into a project: its clip in the speaker's set, a record beside the set's .glb with the WAV,
 * and, for an id REDcode made, its registration. A line already in the set with the same id is replaced.
 */
export async function writeLine(call: BridgeCall, request: WriteLineRequest): Promise<WrittenLine> {
  const language = (request.language ?? DefaultLanguage).toLowerCase();
  const gender = request.gender ?? "female";
  const speaker = safeName(request.speaker);
  const project = request.project;
  const archiveDir = path.join(project, "source", "archive");
  const rawDir = path.join(project, "source", "raw");
  if (!fs.existsSync(archiveDir)) throw new LipsyncError(`${project} is not a project: it has no source\\archive folder.`);
  const mod = safeName(request.mod ?? modOfProject(project));
  const take = readTake(request.take);
  const text = spokenText(take.text);
  const stringId = request.stringId ? parseStringId(request.stringId) : madeStringId(mod, speaker, take.text);
  const registered: "redcode" | "caller" = (request.register ?? !request.stringId) ? "redcode" : "caller";
  const hex = hexOf(stringId);
  const clip = `${gender === "male" ? "m" : "f"}_${hex}`;
  const seconds = take.seconds;
  const set = request.set ? gamePath(request.set.trim()).toLowerCase() : madeLineSet(mod, speaker, language);
  if (!setPath.test(set)) throw new LipsyncError(`"${request.set}" is not a set's game path: it ends in .anims, such as mod\\rednode\\try\\try_1.anims.`);
  const setFile = fileOf(archiveDir, set);

  // The template and its track names; the tracks fitted to them.
  const template = request.template ?? (await templateOf(call, speaker, gender, language));
  const tFile = await templateGlb(call, template);
  const skins = readGlbHead(tFile).json.skins ?? [];
  const names = (skins.find((s: any) => Array.isArray(s?.extras?.trackNames)) as any)?.extras?.trackNames as string[] | undefined;
  if (!names?.length) throw new LipsyncError(`${template.set} exported no track names: is it a lip sync set?`);
  const rig = (skins.find((s: any) => s?.extras?.rigPath) as any)?.extras?.rigPath as string | undefined;
  // The same take on the same lips again, with nothing said about changes, keeps the ones made by hand.
  const keptFile = path.join(path.dirname(fileOf(rawDir, `${set}.glb`)), `${speaker}.lines`, `${clip}.json`);
  const kept = (): unknown => {
    try {
      const was = JSON.parse(fs.readFileSync(keptFile, "utf8")) as MadeLineRecord;
      return JSON.stringify(was.timings) === JSON.stringify(take.timings) && !was.lips === !request.lips ? was.edits : undefined;
    } catch {
      return undefined;
    }
  };
  const edits = readLipEdits(request.edits ?? kept());
  const keys = frameKeys(lineTracks(take.timings, seconds, clip, request.lips?.clip, edits), names, seconds);
  if (!keys.trackKeys.length) throw new LipsyncError(`${request.take} has no spoken letters to make lips from.`);

  // Into the project's set: a new set on the head's rig the first time.
  const rawGlb = fileOf(rawDir, `${set}.glb`);
  fs.mkdirSync(path.dirname(rawGlb), { recursive: true });
  fs.writeFileSync(rawGlb, clipGlb(tFile, template.clip, clip, seconds, keys));
  if (request.fresh && fs.existsSync(setFile)) fs.rmSync(setFile);
  const exists = fs.existsSync(setFile);
  const r = (await call("project.import", { file: rawGlb, rawDir, archiveDir, keep: exists, rig: exists ? null : rig })) as { ok?: boolean; anims?: Record<string, unknown> } & Record<string, unknown>;
  if (!r?.ok) throw new LipsyncError(`REDbridge could not import the line into ${set}: ${JSON.stringify(r).slice(0, 400)}`);

  // A fresh set holds this line alone: the records of the lines it held go with them.
  if (request.fresh) {
    for (const d of fs.readdirSync(path.dirname(rawGlb)).filter((n) => n.endsWith(".lines"))) {
      for (const f of fs.readdirSync(path.join(path.dirname(rawGlb), d)).filter((n) => n.endsWith(".json"))) {
        const file = path.join(path.dirname(rawGlb), d, f);
        // This very line's files are written over below; its WAV first says whether its .wem still fits.
        if (d === `${speaker}.lines` && f === `${clip}.json`) continue;
        try {
          const old = JSON.parse(fs.readFileSync(file, "utf8")) as MadeLineRecord;
          if (old?.redcode === "made-line" && old.set === set) {
            fs.rmSync(file);
            // By the record's own file name, never a path it holds: a record travels with a shared project.
            fs.rmSync(file.replace(/\.json$/, ".wav"), { force: true });
            const clipName = f.replace(/\.json$/, "");
            if (/^[fm]_[0-9A-F]{16}$/.test(clipName)) fs.rmSync(fileOf(archiveDir, madeLineVoice(set, d.replace(/\.lines$/, ""), clipName)), { force: true });
          }
        } catch {
          // Not a record.
        }
      }
    }
  }

  // The record, the WAV beside the set's .glb (decision 4), and the .wem in the project's archive (W2).
  const linesDir = path.join(path.dirname(rawGlb), `${speaker}.lines`);
  fs.mkdirSync(linesDir, { recursive: true });
  const wav = path.join(linesDir, `${clip}.wav`);
  const voice = await voiceOf({ project, archiveDir, gamePath: madeLineVoice(set, speaker, clip), wav: take.wav, keptWav: wav, make: request.makeWem });
  if (path.resolve(take.wav) !== path.resolve(wav)) fs.copyFileSync(take.wav, wav);
  const record: MadeLineRecord = {
    redcode: "made-line", version: 1, text, sent: take.sent ?? take.text, speaker, gender, language, stringId, hex, clip, set, seconds: +seconds.toFixed(4), rig,
    take: path.basename(request.take), wav: path.basename(wav), timings: take.timings, lips: request.lips ? lipsToKeep(request.lips) : undefined, edits: edits.length ? edits : undefined, registered, wem: voice.gamePath ? { gamePath: voice.gamePath } : undefined, template, made: new Date().toISOString(),
  };
  const recordFile = path.join(linesDir, `${clip}.json`);
  fs.writeFileSync(recordFile, JSON.stringify(record, null, 1));

  const registration = registered === "redcode" ? await registerLines(call, project, mod, language) : undefined;
  return {
    set, setFile, clip, seconds: record.seconds, stringId, hex, text, wav, record: recordFile, rig, registered, registration, template,
    wem: voice,
    import: { added: r.anims?.added, updated: r.anims?.updated, notes: r.anims?.notes },
  };
}

/**
 * Gives a line already in a project its `.wem`, from the WAV beside its record, and lists it in the project's
 * voice-over map when REDcode registers the line: for lines made before EDGEwave could, or without Wwise.
 */
export async function voiceLine(call: BridgeCall, project: string, recordFile: string, make: WemMaker): Promise<LineVoice> {
  const rec = JSON.parse(fs.readFileSync(recordFile, "utf8")) as MadeLineRecord;
  if (rec?.redcode !== "made-line") throw new LipsyncError(`${recordFile} is not a made line's record.`);
  const wav = recordFile.replace(/\.json$/i, ".wav");
  if (!fs.existsSync(wav)) return { none: `The line's WAV is not beside its record: ${wav}` };
  const archiveDir = path.join(project, "source", "archive");
  let made = false;
  const voice = await voiceOf({ project, archiveDir, gamePath: madeLineVoice(rec.set, rec.speaker, rec.clip), wav, keptWav: wav, make: (o) => ((made = true), make(o)) });
  if (!voice.gamePath || rec.wem?.gamePath === voice.gamePath && !made) return voice;
  fs.writeFileSync(recordFile, JSON.stringify({ ...rec, wem: { gamePath: voice.gamePath } }, null, 1));
  const own = ownSet(rec.set);
  if (own && rec.registered === "redcode") await registerLines(call, project, own.mod, own.language);
  return voice;
}

/**
 * Writes a line already in a project again with other lips: `lips` from its voice, or without them the ones from its
 * letters, and `edits` over them. Its id, set, voice and registration stay as they are.
 */
export async function lipsOfLine(call: BridgeCall, project: string, recordFile: string, lips?: WriteLineRequest["lips"], edits?: LipEdit[]): Promise<WrittenLine> {
  const rec = JSON.parse(fs.readFileSync(recordFile, "utf8")) as MadeLineRecord;
  const wav = recordFile.replace(/\.json$/i, ".wav");
  if (rec?.redcode !== "made-line" || path.basename(recordFile) !== `${rec.gender === "male" ? "m" : "f"}_${hexOf(rec.stringId)}.json`) throw new LipsyncError(`${recordFile} is not a made line's record.`);
  if (!fs.existsSync(wav)) throw new LipsyncError(`The line's WAV is not beside its record: ${wav}`);
  // A record travels with a shared project, so its names are checked before they become paths.
  const own = ownSet(rec.set);
  if (rec.registered === "redcode" && !own) throw new LipsyncError(`"${rec.set}" is not a set REDcode registers lines from.`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "redcode-line-"));
  try {
    const name = /^[^\\/:]+\.timings\.json$/i.test(rec.take) ? rec.take : `${rec.clip}.timings.json`;
    const take = path.join(dir, name);
    fs.writeFileSync(take, JSON.stringify({ text: rec.sent ?? rec.text, sent: rec.sent, timings: rec.timings }));
    fs.copyFileSync(wav, take.replace(/\.timings\.json$/i, ".wav"));
    return await writeLine(call, {
      take, project, lips, edits, speaker: rec.speaker, gender: rec.gender, stringId: rec.stringId, set: rec.set, mod: own?.mod, language: own?.language,
      template: setPath.test(rec.template?.set ?? "") ? rec.template : undefined, register: rec.registered === "redcode",
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Every made line's record in a project, for one language or all. */
export function madeLines(project: string, mod = modOfProject(project), language?: string): (MadeLineRecord & { recordFile: string })[] {
  const root = fileOf(path.join(project, "source", "raw"), `${safeName(mod)}\\lipsync`);
  if (!fs.existsSync(root)) return [];
  const out: (MadeLineRecord & { recordFile: string })[] = [];
  for (const lang of fs.readdirSync(root)) {
    if (language && lang.toLowerCase() !== language.toLowerCase()) continue;
    const dir = path.join(root, lang);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const d of fs.readdirSync(dir).filter((n) => n.endsWith(".lines"))) {
      for (const f of fs.readdirSync(path.join(dir, d)).filter((n) => n.endsWith(".json"))) {
        try {
          const rec = JSON.parse(fs.readFileSync(path.join(dir, d, f), "utf8")) as MadeLineRecord;
          if (rec?.redcode === "made-line") out.push({ ...rec, recordFile: path.join(dir, d, f) });
        } catch {
          // Not a record.
        }
      }
    }
  }
  return out;
}

// ---- Registration: the project's own subtitle file, its map, a voice-over map and an .xl, made again from the
// records each time, so they always list exactly the lines REDcode registers. EDGEquest writes its own files for
// its lines; the two never share one.

type Json = any;
class Handle {
  constructor(readonly data: Json) {}
}

function cr2wJson(root: Json): Json {
  let next = 0;
  const walk = (x: Json): Json => {
    if (x instanceof Handle) return { HandleId: String(next++), Data: walk(x.data) };
    if (Array.isArray(x)) return x.map(walk);
    if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v)]));
    return x;
  };
  return {
    Header: { WolvenKitVersion: "9.1.0", WKitJsonVersion: "0.0.9", GameVersion: 2310, ExportedDateTime: new Date().toISOString(), DataType: "CR2W" },
    Data: { Version: 195, BuildVersion: 0, RootChunk: walk(root), EmbeddedFiles: [] },
  };
}

const resource = (p: string) => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: p }, Flags: "Soft" });
const cname = (s: string) => ({ $type: "CName", $storage: "string", $value: s });

/** The registration's game paths in a mod, per language, and its .xl in the project's resources. */
export function registrationFiles(mod: string, language: string) {
  const folder = `${safeName(mod)}\\lipsync\\${language}`;
  return { subtitles: `${folder}\\subtitles.json`, subtitleMap: `${folder}\\subtitlemap.json`, voiceoverMap: `${folder}\\voiceovermap.json`, xl: `${safeName(mod)}_lines.archive.xl` };
}

async function writeCr2w(call: BridgeCall, outFile: string, type: string, fields: Json): Promise<void> {
  const make = async (t: string, f: Json) => ({ ...((await call("cr2w.createInstance", { type: t })) as Json), ...f });
  const root = await make("JsonResource", { cookingPlatform: "PLATFORM_PC", root: new Handle(await make(type, fields)) });
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  await call("cr2w.fromJson", { outFile, json: JSON.stringify(cr2wJson(root)) });
}

/** Writes the registration of every line REDcode registers in a project, for one language, and the .xl for all. */
export async function registerLines(call: BridgeCall, project: string, mod = modOfProject(project), language = DefaultLanguage): Promise<{ subtitles: string; subtitleMap: string; voiceoverMap?: string; xl: string }> {
  const archiveDir = path.join(project, "source", "archive");
  const files = registrationFiles(mod, language);
  const lines = madeLines(project, mod, language).filter((l) => l.registered === "redcode");
  // One subtitle entry per id: the female text, and the male one when a male clip has other words.
  const byId = new Map<string, { female?: string; male?: string; wemF?: string; wemM?: string }>();
  for (const l of lines) {
    const e = byId.get(l.stringId) ?? {};
    if (l.gender === "male") {
      e.male = l.text;
      e.wemM = l.wem?.gamePath;
    } else {
      e.female = l.text;
      e.wemF = l.wem?.gamePath;
    }
    byId.set(l.stringId, e);
  }
  const make = async (t: string, f: Json) => ({ ...((await call("cr2w.createInstance", { type: t })) as Json), ...f });
  const subtitleEntries = await Promise.all(
    [...byId].map(([stringId, e]) => make("localizationPersistenceSubtitleEntry", { stringId, femaleVariant: e.female ?? e.male ?? "", maleVariant: e.male && e.male !== e.female ? e.male : "" })),
  );
  await writeCr2w(call, fileOf(archiveDir, files.subtitles), "localizationPersistenceSubtitleEntries", { entries: subtitleEntries });
  await writeCr2w(call, fileOf(archiveDir, files.subtitleMap), "localizationPersistenceSubtitleMap", {
    entries: [await make("localizationPersistenceSubtitleMapEntry", { subtitleFile: resource(files.subtitles), subtitleGroup: cname("quest") })],
  });
  // The voice-over map only lists lines whose .wem is in the project, as EDGEquest's does.
  const voiced = [...byId].filter(([, e]) => [e.wemF, e.wemM].some((w) => w && fs.existsSync(fileOf(archiveDir, w))));
  const vomapFile = fileOf(archiveDir, files.voiceoverMap);
  if (voiced.length) {
    const entries = await Promise.all(voiced.map(([stringId, e]) => make("locVoLineEntry", { stringId, femaleResPath: resource((e.wemF ?? e.wemM)!), maleResPath: resource((e.wemM ?? e.wemF)!) })));
    await writeCr2w(call, vomapFile, "locVoiceoverMap", { entries });
  } else if (fs.existsSync(vomapFile)) fs.rmSync(vomapFile);

  // The .xl names every language's files that exist.
  const langs = fs.existsSync(fileOf(archiveDir, `${safeName(mod)}\\lipsync`)) ? fs.readdirSync(fileOf(archiveDir, `${safeName(mod)}\\lipsync`)) : [];
  const listed = (key: "subtitleMap" | "voiceoverMap") =>
    langs.filter((l) => fs.existsSync(fileOf(archiveDir, registrationFiles(mod, l)[key]))).map((l) => `    ${l}: ${registrationFiles(mod, l)[key]}\n`).join("");
  const subs = listed("subtitleMap");
  const vos = listed("voiceoverMap");
  const xl = path.join(project, "source", "resources", files.xl);
  fs.mkdirSync(path.dirname(xl), { recursive: true });
  fs.writeFileSync(xl, `# Made by REDcode from the project's made lines (Lip Sync). Made again each time a line is written; edit the lines, not this.\nlocalization:\n${subs ? `  subtitles:\n${subs}` : ""}${vos ? `  vomaps:\n${vos}` : ""}`);
  return { subtitles: files.subtitles, subtitleMap: files.subtitleMap, voiceoverMap: voiced.length ? files.voiceoverMap : undefined, xl };
}
