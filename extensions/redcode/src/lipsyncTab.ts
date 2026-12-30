// The Lip Sync tab (docs/design/lipsync.md; the research is docs/research/lipsync.md): pick a character, see its
// lip synced lines by scene, hear a line and see its clip as curves and on its head, and add a line of your own.
// The reading and the making are @edgemodders/lipsync-core's (packages/lipsync-core), which the MCP server
// shares; this file is the tab and its messages. Moved from EDGEfab on 2026-11-22.

import * as vscode from "vscode";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { headModel, lipsyncCacheDir, lipsyncCharacters, lipsyncClip, lipsyncLines, madeClip, madeLines, readLipEdits, speechClip, voiceSamples, DefaultLanguage, type BridgeCall, type LineTimings, type LipEdit, type LipsyncCharacter, type LipsyncClip, type MadeLineRecord, type WrittenLine } from "../../../packages/lipsync-core/src/index";
import { lipsyncHtml } from "./lipsyncPage";
import type { VoiceLipsMaker } from "./voiceLips";

export interface LipSyncHost {
  log(line: string): void;
  /** REDbridge: a call on the bridge REDcode runs now. It throws in plain words when none is running. */
  call: BridgeCall;
  /** A game sound file as audio a webview decodes (what REDcodeApi.sound gives). */
  sound(gamePath: string): Promise<{ data: Uint8Array; mime: string }>;
  /** The head viewer's script (media/lipsync/head.js), built by esbuild.mjs; without the file the tab shows the sketch. */
  headScript: string;
  /** Speaks a new line in a character's voice, with when each letter is spoken: EDGEwave's speakLine (its #13).
   *  The voice, the key, the consent and the cost are EDGEwave's; a refusal comes back as a reason in plain words. */
  speak?: (request: { text: string; character: string; take?: "new" | number }) => Promise<SpokenLine | { reason: string }>;
  /** REDcode's open project's folder, where made lines go; undefined when none is open. */
  projectDir(): string | undefined;
  /** Writes a take into the open project as the game's lip sync, with `lips` made from its voice when given. */
  addLine(request: { spoken: SpokenLine; text: string; speaker: string; lips?: LipsyncClip; edits: LipEdit[] }): Promise<WrittenLine>;
  /** Writes a line of the project again with lips from its voice, or without them the ones from its letters, and the
   *  changes by hand over them. */
  updateLips(line: { recordFile: string }, lips: LipsyncClip | undefined, edits: LipEdit[]): Promise<WrittenLine>;
  /** Lips made from a voice, on this PC (W4). */
  voiceLips: VoiceLipsMaker;
  /** Try in Game: a stand-in in the running game says a line of the project. Answers what happened, in words. */
  tryLine(line: MadeLineRecord & { recordFile: string; setFile: string }): Promise<{ text: string; bad?: boolean }>;
}

/** A made line of the project, with where its files are. */
type ProjectLine = MadeLineRecord & { recordFile: string; setFile: string };
/** A take spoken in the tab and not (yet) in the project. */
interface TabTake {
  id: string;
  words: string;
  spoken: SpokenLine;
  clip: ReturnType<typeof speechClip>;
}

/** Where the tab opens: a line by its clip's name, and a scene filter that lists that line's scene. */
export interface LipSyncAt {
  clip?: string;
  scene?: string;
}

/** What EDGEwave's speakLine answers, as far as the tab uses it. */
export interface SpokenLine {
  /** The WAV, a full path. */
  wav: string;
  seconds: number;
  /** Seconds from the WAV's first sample. */
  timings: LineTimings;
  voice?: { id: string; name?: string };
  model?: string;
  take?: number;
  cached?: boolean;
  notes?: string[];
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const pretty = (voiceTag: string) => voiceTag.replace(/_/g, " ").replace(/\b[a-z]/g, (c) => c.toUpperCase());
/** A voice tag as made lines name their speaker (lipsync-core's safeName). */
const speakerName = (voiceTag: string) => voiceTag.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");

/** The made lines of a project for one speaker and language, newest first. */
export function projectLines(project: string | undefined, voiceTag: string, language: string): ProjectLine[] {
  if (!project) return [];
  const who = speakerName(voiceTag);
  return madeLines(project, undefined, language)
    .filter((r) => r.speaker === who)
    .map((r) => ({ ...r, setFile: path.join(project, "source", "archive", ...r.set.split("\\")) }))
    .sort((a, b) => b.made.localeCompare(a.made));
}

type LipsFrom = "letters" | "voice";
/** The changes by hand not written into the project yet, for each of a line's lips. */
type Drafts = Record<LipsFrom, LipEdit[]>;

/** Where a line's drafts wait, so that closing the tab loses none: beside the lip sync cache, by the file they are for. */
const draftFile = (of: string) => path.join(lipsyncCacheDir(), "edits", `${createHash("sha256").update(of.toLowerCase()).digest("hex").slice(0, 20)}.json`);

/** `stamp` is the line's own date: a line written since by another tool has other lips, so its old drafts are not for it. */
function readDrafts(of: string, stamp: string | undefined, saved?: { from: LipsFrom; edits: LipEdit[] }): Drafts {
  const none: Drafts = { letters: [], voice: [] };
  if (saved) none[saved.from] = saved.edits;
  try {
    const j = JSON.parse(fs.readFileSync(draftFile(of), "utf8"));
    return (j.stamp ?? undefined) === stamp ? { letters: readLipEdits(j.letters), voice: readLipEdits(j.voice) } : none;
  } catch {
    return none;
  }
}
function keepDrafts(of: string, stamp: string | undefined, d: Drafts): void {
  fs.mkdirSync(path.dirname(draftFile(of)), { recursive: true });
  fs.writeFileSync(draftFile(of), JSON.stringify({ stamp, ...d }));
}

let panel: vscode.WebviewPanel | undefined;
/** Shows a character, and a line when asked, in the open tab. */
let goTo: ((character: string, at?: LipSyncAt) => Promise<void>) | undefined;

/** Asks which character, by voice tag: the ones with the most lip synced scenes first. */
async function pickCharacter(call: BridgeCall, language: string): Promise<LipsyncCharacter | undefined> {
  const all = await lipsyncCharacters(call, { language });
  const picked = await vscode.window.showQuickPick(
    all.map((c) => ({ label: pretty(c.voiceTag), description: c.voiceTag, detail: `${c.scenes} ${c.scenes === 1 ? "scene" : "scenes"} with lip sync`, character: c })),
    { title: "Lip Sync: whose lines?", placeHolder: `Type a name: judy, panam, jackie ... (${all.length} characters speak in ${language})`, matchOnDescription: true },
  );
  return picked?.character;
}

/** Brings the tab back after a window reload: VS Code hands over the panel it kept and what the page saved
 *  (the character, and the line that was open). A tab that can't come back is closed. */
export async function restoreLipSync(host: LipSyncHost, kept: vscode.WebviewPanel, saved: unknown): Promise<void> {
  const state = (saved ?? {}) as { character?: unknown; clip?: unknown; scene?: unknown };
  if (panel || typeof state.character !== "string") return void kept.dispose();
  await openLipSync(host, state.character, { clip: typeof state.clip === "string" ? state.clip : undefined, scene: typeof state.scene === "string" ? state.scene : undefined }, kept);
}

/** Opens the Lip Sync tab, on `character` (a voice tag's name or id) when given, else on the one the modder
 *  picks; `at` opens a line of theirs. `restored` is a panel VS Code kept over a window reload. */
export async function openLipSync(host: LipSyncHost, character?: string, at?: LipSyncAt, restored?: vscode.WebviewPanel): Promise<void> {
  if (panel) {
    panel.reveal();
    if (character) await goTo?.(character, at);
    return;
  }
  const call = host.call;
  const language = DefaultLanguage;
  let current: LipsyncCharacter | undefined;
  let sceneFilter = at?.scene?.trim() || undefined;
  const find = async (who: string) => (await lipsyncCharacters(call, { language })).find((c) => c.voiceTag === who || c.id === who);
  try {
    if (character) current = await vscode.window.withProgress({ location: vscode.ProgressLocation.Window, title: "Lip Sync: reading the game's lines" }, () => find(character));
    if (character && !current && !restored) void vscode.window.showWarningMessage(`Lip Sync: the game has no lip synced lines for "${character}" in ${language}. Pick a character.`);
    // A restored tab never asks who: without its character it closes.
    if (!restored) current ??= await pickCharacter(call, language);
  } catch (e) {
    restored?.dispose();
    host.log(`Lip Sync: ${message(e)}`);
    void vscode.window.showErrorMessage(`Lip Sync: ${message(e)}${/anims\.info|loc\.lines|method/i.test(message(e)) ? " Lip Sync needs REDbridge 0.16.0 or later (REDcode: Update REDbridge)." : ""}`);
    return;
  }
  if (!current || panel) {
    restored?.dispose();
    return;
  }

  // The page may load two kinds of file: the head viewer's script from the extension, and heads from the cache.
  const webviewDir = path.dirname(host.headScript);
  const headsDir = path.join(lipsyncCacheDir(), "heads");
  const localResourceRoots = [vscode.Uri.file(webviewDir), vscode.Uri.file(headsDir)];
  const p = (panel = restored ?? vscode.window.createWebviewPanel("redcode.lipsync", "Lip Sync", vscode.ViewColumn.Active, { enableScripts: true, retainContextWhenHidden: true, localResourceRoots }));
  if (restored) p.webview.options = { enableScripts: true, localResourceRoots };
  // The line to open once its scene is listed: the one asked for, or after a reload the one that was open.
  let reopen = at?.clip;
  const post = (m: unknown) => void p.webview.postMessage(m);

  // The head for a clip: the one its lip sync set's rig belongs to, else the plain head of that gender. Read and
  // exported once a rig, then sent to the page when the rig changes.
  let shownRig: string | undefined;
  const showHead = async (rig: string | undefined) => {
    if (!rig || rig === shownRig) return;
    shownRig = rig;
    const started = Date.now();
    try {
      const head = await headModel(call, { rig });
      if (rig !== shownRig) return;
      const own = head.rig === rig;
      post({
        type: "head",
        models: head.models.map((m) => ({ kind: m.kind, uri: p.webview.asWebviewUri(vscode.Uri.file(m.file)).toString() })),
        face: head.face,
        note: own ? "The head this line was made on, moved by the clip's tracks. Drag to turn it." : "A plain head (this line's own was not found), moved by the clip's tracks. Drag to turn it.",
      });
      host.log(`Lip Sync: the head of ${path.basename(head.rig)}, ${head.models.length} meshes, ${Date.now() - started} ms`);
    } catch (e) {
      shownRig = undefined;
      host.log(`Lip Sync: no head: ${message(e)}`);
      post({ type: "head", error: "The head didn't load; this is a sketch from the jaw and lip tracks" });
    }
  };
  p.onDidDispose(() => {
    panel = undefined;
    goTo = undefined;
    void host.voiceLips.stop();
  });

  const showLines = async (offset: number) => {
    if (!current) return;
    post({ type: "busy", text: offset ? "Reading more scenes" : `Reading ${pretty(current.voiceTag)}'s lines` });
    try {
      const data = await lipsyncLines(call, { character: current.id, language, scene: sceneFilter, offset, limit: 12 });
      post({ type: "lines", data, append: offset > 0 });
    } catch (e) {
      host.log(`Lip Sync: ${message(e)}`);
      post({ type: "error", text: message(e) });
    }
  };
  // Made lines (docs/design/made-lines.md, W3): the project's, read from their records, and the takes spoken in
  // the tab this session, which are not in the project until Add to Project.
  let tabTakes: TabTake[] = [];
  let takeCount = 0;
  /** The lips made from a voice this session, by the take's or the line's id. */
  const voiced = new Map<string, LipsyncClip>();
  /** The words of the made line shown, for a kept take asked for by its number. */
  let shownWords = "";
  const lines = () => (current ? projectLines(host.projectDir(), current.voiceTag, language) : []);
  const showMadeList = (on?: string) => {
    if (!current) return;
    const project = host.projectDir();
    post({
      type: "madeLines",
      project: project ? path.basename(project) : undefined,
      on,
      lines: [
        ...tabTakes.map((t) => ({ id: t.id, text: t.words, seconds: t.spoken.seconds, take: t.spoken.take, inProject: false })),
        ...lines().map((r) => ({ id: r.clip, text: r.text, seconds: r.seconds, inProject: true })),
      ],
    });
  };
  /** What a made line's drafts are kept by, and what its project has. */
  const draftsOf = (id: string) => {
    const take = tabTakes.find((t) => t.id === id);
    const line = take ? undefined : lines().find((r) => r.clip === id);
    if (!take && !line) return undefined;
    const of = take ? take.spoken.wav : line!.recordFile;
    const saved = line && { from: (line.lips ? "voice" : "letters") as LipsFrom, edits: readLipEdits(line.edits) };
    return { of, stamp: line?.made, saved, drafts: readDrafts(of, line?.made, saved) };
  };
  // Shows a made line: a take from the tab, or a line of the project by its clip's name.
  const showMade = async (id: string) => {
    if (!current) return;
    const take = tabTakes.find((t) => t.id === id);
    const line = take ? undefined : lines().find((r) => r.clip === id);
    if (!take && !line) return void post({ type: "made", error: "That line is no longer there." });
    const words = take ? take.words : line!.text;
    const clip = take ? take.clip : madeClip(line!, "letters");
    // Its lips: from the letters, and from the voice once made. A line shows the ones in the project first.
    const voice = voiced.get(id) ?? (line?.lips ? madeClip(line) : undefined);
    const saved = line ? (line.lips ? "voice" : "letters") : undefined;
    const edits = draftsOf(id)!;
    const wav = take ? take.spoken.wav : path.join(path.dirname(line!.recordFile), line!.wav);
    // The takes of the same words, to pick between: every take EDGEwave keeps up to the highest seen (a kept take
    // is free, asked for by its number), each the tab's own once it is loaded.
    const same = tabTakes.filter((t) => t.words === words);
    const highest = Math.max(0, ...same.map((t) => t.spoken.take ?? 0));
    const takes = Array.from({ length: highest }, (_, i) => {
      const loaded = same.find((t) => t.spoken.take === i + 1);
      return { id: loaded ? loaded.id : `kept:${i + 1}`, label: `Take ${i + 1}` };
    });
    shownWords = words;
    post({
      type: "made",
      id,
      words,
      clip,
      lips: { voice, saved, on: saved ?? (voice ? "voice" : "letters"), edits: edits.drafts, savedEdits: edits.saved?.edits ?? [] },
      said: clip.events.map((e) => e.shape).join(" "),
      voice: take ? take.spoken.voice?.name ?? take.spoken.voice?.id : undefined,
      take: take?.spoken.take,
      cached: !!take?.spoken.cached,
      notes: take?.spoken.notes ?? [],
      takes: takes.length > 1 ? takes : [],
      inProject: !!line,
      place: line ? `${line.set} · ${line.clip} · line ${line.stringId}${line.registered === "redcode" ? ", registered by REDcode" : ""}` : undefined,
      canAdd: !!take && !!host.projectDir(),
      project: host.projectDir() ? path.basename(host.projectDir()!) : undefined,
    });
    showMadeList(id);
    if (fs.existsSync(wav)) post({ type: "audio", clip: clip.clip, mime: "audio/wav", base64: fs.readFileSync(wav).toString("base64") });
    else post({ type: "audio", clip: clip.clip, error: `No voice at ${wav}.` });
    // The head: the line's own rig when it has one, else this character's first lip synced scene's, else a plain one.
    const first = line?.rig ?? (await lipsyncLines(call, { character: current.id, language, limit: 1 }).catch(() => undefined))?.scenes[0]?.rig;
    void showHead(first ?? shownRig ?? "plain");
  };

  const showCharacter = async () => {
    if (!current) return;
    p.title = `Lip Sync: ${pretty(current.voiceTag)}`;
    post({ type: "character", character: { ...current, name: pretty(current.voiceTag) }, language, audio: true, reopen, scene: sceneFilter });
    reopen = undefined;
    tabTakes = [];
    showMadeList();
    await showLines(0);
  };
  goTo = async (who, where) => {
    const next = await find(who);
    if (!next) return void vscode.window.showWarningMessage(`Lip Sync: the game has no lip synced lines for "${who}" in ${language}.`);
    current = next;
    sceneFilter = where?.scene?.trim() || undefined;
    reopen = where?.clip;
    await showCharacter();
  };

  let asked = 0;
  // A take of the words: a new one, a kept one by its number, or (neither) the last one EDGEwave keeps.
  const speakTake = async (words: string, which?: "new" | number) => {
    if (!words || !current) return;
    if (!host.speak) return void post({ type: "made", error: "EDGEwave makes the voice: install it to add a line." });
    const mine = ++asked;
    const started = Date.now();
    post({ type: "made", busy: "Voicing the line" });
    const spoken = await host.speak({ text: words, character: current.voiceTag, take: which });
    if (mine !== asked) return;
    if ("reason" in spoken) return void post({ type: "made", error: spoken.reason });
    // A take EDGEwave kept from before is the same take: shown again, not listed twice.
    let take = tabTakes.find((t) => t.spoken.wav === spoken.wav);
    if (!take) {
      const id = `take_${++takeCount}`;
      take = { id, words, spoken, clip: speechClip(spoken.timings, { name: id, seconds: spoken.seconds }) };
      tabTakes.unshift(take);
    }
    await showMade(take.id);
    host.log(`Lip Sync: made "${words}", ${take.clip.events.length} shapes, ${take.clip.tracks.length} tracks, ${Date.now() - started} ms${spoken.cached ? " (a kept take)" : ""}`);
  };

  p.webview.onDidReceiveMessage(async (m: any) => {
    try {
      if (m?.type === "ready") await showCharacter();
      else if (m?.type === "more") await showLines(Number(m.offset) || 0);
      else if (m?.type === "filter") {
        sceneFilter = String(m.scene ?? "").trim() || undefined;
        await showLines(0);
      } else if (m?.type === "pick") {
        const next = typeof m.character === "string" ? await find(m.character) : await pickCharacter(call, language);
        if (next) {
          current = next;
          sceneFilter = undefined;
          await showCharacter();
        }
      } else if (m?.type === "speak") {
        // Add a Line: the words, spoken by EDGEwave in this character's voice, then turned into mouth shapes
        // from when each letter is spoken, and played on the head. Nothing is written into a project.
        await speakTake(String(m.text ?? "").trim(), m.take === "new" ? "new" : undefined);
      } else if (m?.type === "openMade") {
        const kept = /^kept:(\d+)$/.exec(String(m.id));
        // A take EDGEwave keeps that the tab has not loaded yet: asked for by its number, which costs nothing.
        if (kept) await speakTake(shownWords, Number(kept[1]));
        else {
          ++asked;
          await showMade(String(m.id));
        }
      } else if (m?.type === "add") {
        // Add to Project: the take written into the open project as the game's lip sync, with its record and,
        // for REDcode's own id, its registration (made lines W1's call).
        const take = tabTakes.find((t) => t.id === m.id);
        if (!take || !current) return;
        if (!host.projectDir()) return void post({ type: "lineNote", text: "Open a project in REDcode first: Add to Project writes into it.", bad: true });
        post({ type: "lineNote", text: "Adding the line to the project ..." });
        const lips = voiced.get(take.id);
        const drafts = draftsOf(take.id)!.drafts;
        const written = await host.addLine({ spoken: take.spoken, text: take.words, speaker: current.voiceTag, lips: m.lips === "voice" ? lips : undefined, edits: drafts[m.lips === "voice" ? "voice" : "letters"] });
        fs.rmSync(draftFile(take.spoken.wav), { force: true });
        const added = lines().find((r) => r.clip === written.clip);
        if (added) keepDrafts(added.recordFile, added.made, drafts);
        tabTakes = tabTakes.filter((t) => t !== take);
        // A line of the same words that was there before had another take's voice.
        voiced.delete(written.clip);
        if (lips) voiced.set(written.clip, { ...lips, clip: written.clip });
        await showMade(written.clip);
        post({
          type: "lineNote",
          text: `Added: ${written.clip} in ${written.set}${written.registered === "redcode" ? ", with its subtitle and line id" : ""}${written.wem.gamePath ? ", and its voice for the game" : ""}. ${written.wem.none ? `It has no voice in the game yet: ${written.wem.none} ` : ""}The game reads a new line id at its next start; Try in Game needs no restart.`,
        });
      } else if (m?.type === "update") {
        // Update Line: the lips shown go into the line of the project, in place of the ones it has.
        const line = lines().find((r) => r.clip === m.id);
        const lips = m.lips === "voice" ? (voiced.get(String(m.id)) ?? (line?.lips ? madeClip(line) : undefined)) : undefined;
        if (!line || (m.lips === "voice" && !lips)) return;
        if (line.lips && !voiced.has(line.clip)) voiced.set(line.clip, madeClip(line));
        post({ type: "lineNote", text: "Writing the line's lips ..." });
        const drafts = draftsOf(line.clip)!.drafts;
        const edits = drafts[lips ? "voice" : "letters"];
        await host.updateLips(line, lips, edits);
        const written = lines().find((r) => r.clip === line.clip);
        if (written) keepDrafts(written.recordFile, written.made, drafts);
        await showMade(line.clip);
        post({ type: "lineNote", text: `Written: the line in the project now has the lips from its ${lips ? "voice" : "letters"}${edits.length ? ", with your changes" : ""}. Try in Game needs no restart.` });
      } else if (m?.type === "edits") {
        // Changes by hand, kept as the page makes them; Add to Project and Update Line write them.
        const d = draftsOf(String(m.line));
        if (d && (m.lips === "letters" || m.lips === "voice")) keepDrafts(d.of, d.stamp, { ...d.drafts, [m.lips]: readLipEdits(m.edits) });
      } else if (m?.type === "voiceLips") {
        // Voice: the line's lips from its sound alone, by Audio2Face on this PC. A made line's WAV is read here; a
        // game line's sound comes from the page, which has it decoded.
        const id = String(m.line);
        const say = (text: string, bad?: boolean) => post({ type: "lipsNote", line: id, text, bad });
        try {
          const take = tabTakes.find((t) => t.id === id);
          const line = take ? undefined : lines().find((r) => r.clip === id);
          let samples: Int16Array;
          if (typeof m.samples === "string") {
            const b = Buffer.from(m.samples, "base64");
            samples = Int16Array.from({ length: b.length >> 1 }, (_, i) => b.readInt16LE(i * 2));
          } else {
            if (!take && !line) return say("That line is no longer there.", true);
            samples = voiceSamples(fs.readFileSync(take ? take.spoken.wav : path.join(path.dirname(line!.recordFile), line!.wav)));
          }
          const clip = await host.voiceLips.make(samples, id, say);
          if (!clip) return say("");
          if (typeof m.samples !== "string") voiced.set(id, clip);
          else if (/^\w+$/.test(id)) {
            // A game line's is kept with its other versions, so it is there the next time.
            const dir = path.join(lipsyncCacheDir(), "versions", id);
            fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(path.join(dir, "voice.json"), JSON.stringify(clip));
          }
          post({ type: "lips", line: id, clip });
        } catch (e) {
          host.log(`Lip Sync: no lips from the voice: ${message(e)}`);
          say(message(e), true);
        }
      } else if (m?.type === "try") {
        const line = lines().find((r) => r.clip === m.id);
        if (!line) return void post({ type: "lineNote", text: "Add the line to the project first: Try in Game plays the project's files.", bad: true });
        post({ type: "lineNote", text: "Trying the line in the game ..." });
        post({ type: "lineNote", ...(await host.tryLine(line)) });
      } else if (m?.type === "open") {
        const mine = ++asked;
        const started = Date.now();
        // The curves and the voice at once; whichever comes first shows first.
        const audio =
          m.audio
            ? host.sound(String(m.audio)).then(
                (a) => mine === asked && post({ type: "audio", clip: m.clip, mime: a.mime, base64: Buffer.from(a.data).toString("base64") }),
                (e) => mine === asked && post({ type: "audio", clip: m.clip, error: message(e) }),
              )
            : Promise.resolve(post({ type: "audio", clip: m.clip, error: "This line has no voice file in this language." }));
        const clip = await lipsyncClip(call, { set: String(m.set), clip: String(m.clip) });
        if (mine === asked) post({ type: "clip", data: clip });
        if (mine === asked) void showHead(clip.rig);
        // Other versions of this line's lip sync, to switch to on the same voice and head: clips kept as
        // JSON under the cache's `versions\<clip name>\` (Voice writes the ones from its sound there).
        if (mine === asked) {
          const dir = path.join(lipsyncCacheDir(), "versions", String(m.clip));
          const versions = fs.existsSync(dir)
            ? fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".json")).sort().flatMap((f) => {
                try {
                  return [{ name: f.slice(0, -5), clip: JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) }];
                } catch {
                  return [];
                }
              })
            : [];
          post({ type: "versions", clip: m.clip, versions });
        }
        host.log(`Lip Sync: ${m.clip}, ${clip.tracks.length} of ${clip.trackCount} tracks move, ${Date.now() - started} ms`);
        await audio;
      }
    } catch (e) {
      host.log(`Lip Sync: ${message(e)}`);
      post({ type: "error", text: message(e) });
    }
  });
  p.webview.html = lipsyncHtml(p.webview.cspSource, fs.existsSync(host.headScript) ? p.webview.asWebviewUri(vscode.Uri.file(host.headScript)).toString() : undefined);
}
