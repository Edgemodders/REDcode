// The Lip Sync editor's wiring (docs/design/lipsync.md, L1): the command, the tab restored after a window
// reload, the ways in from the audio player and the animation view, and REDcodeApi.openLipSync. The tab itself
// is src/lipsyncTab.ts; the reading and the making are packages/lipsync-core.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { callOf, lineOfVoice, lipsOfLine, lipsyncOfClip, lipsyncOfSet, lipsyncOfVoice, lipsyncSetLanguage, setLipsyncCacheDir, voiceLine, voiceSamples, writeLine, type BridgeCall, type LineVoice, type LipsyncPlace, type WemMaker, type WriteLineRequest, type WrittenLine } from "../../../packages/lipsync-core/src/index";
import type { BridgeClient } from "./bridgeClient";
import { EDGEwaveId } from "./edgewave";
import { openLipSync, restoreLipSync, type LipSyncAt, type LipSyncHost, type SpokenLine } from "./lipsyncTab";
import { requestSpeak } from "./rednodeService";
import { voiceLipsMaker } from "./voiceLips";

export interface LipSyncDeps {
  /** REDcode's REDbridge; throws in plain words when it is not running. */
  bridge(): BridgeClient;
  /** A game sound file as audio a webview decodes (REDcodeApi.sound). */
  sound(gamePath: string): Promise<{ data: Uint8Array; mime: string }>;
  log: vscode.OutputChannel;
  /** REDcode's global storage folder: the lip sync cache goes under its `cache\lipsync`. */
  storageDir: string;
  /** The extension's folder, for the head viewer's script. */
  extensionDir: string;
  /** REDcode's open project's folder, where made lines go by default. */
  projectDir(): string | undefined;
}

/** What REDcodeApi.makeLine takes (docs/design/made-lines.md, The call): a take on disk, or words EDGEwave speaks. */
export type MakeLineOptions = Omit<WriteLineRequest, "take" | "project" | "makeWem" | "lips"> & {
  /** An EDGEwave take: `<name>.timings.json` with `<name>.wav` beside it. */
  take?: string;
  /** Words to speak in the speaker's voice through EDGEwave's speakLine, in place of a take. EDGEwave asks for its
   *  key and spends its credits as it does for any line. */
  text?: string;
  /** The project folder; REDcode's open project by default. */
  project?: string;
  /** Makes the line's `.wem` too, through EDGEwave 0.5.0 or later and the modder's Wwise (true by default; since
   *  0.10.21). false when your tool voices the line itself. */
  wem?: boolean;
  /** `"voice"` makes the lips from the take's sound with NVIDIA's Audio2Face on this PC (since 0.10.21): the modder is
   *  asked before it is downloaded, and makeLine rejects when they say no. `"letters"`, the default, makes them from
   *  when each letter is spoken. */
  lips?: "letters" | "voice";
};

/** What the rest of REDcode asks of the Lip Sync editor. */
export interface LipSync {
  /** Opens the tab: on a character (a voice tag's name or id) and one of their lines (a clip's name) when given. */
  open(character?: string, clip?: string): Promise<void>;
  /** Whether a game path is a voice line the game may have lip sync for, by its name alone. */
  isVoice(gamePath: string): boolean;
  /** The lip sync of a voice file, or undefined when the game has no clip for that line. */
  ofVoice(gamePath: string): Promise<LipsyncPlace | undefined>;
  /** Opens the tab at a voice file's line; false when the game has no clip for it. */
  openVoice(gamePath: string): Promise<boolean>;
  /** Whether a game path is a lip sync set, by its path alone. */
  isSet(gamePath: string): boolean;
  /** Opens the tab at a lip sync set's character and scene, on `clip` when given; false when the game's lip
   *  sync map does not have the set. */
  openSet(gamePath: string, clip?: string): Promise<boolean>;
  /** Writes a made line into a project as the game's lip sync (REDcodeApi.makeLine). */
  makeLine(options: MakeLineOptions): Promise<WrittenLine>;
  /** Stops the Audio2Face this window started, if it runs. */
  stop(): Promise<void>;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** The scene filter that lists a scene: its file's name, or its hash when the name is not known. */
const sceneFilter = (scene: string) => /([^\\/]+)\.scene$/i.exec(scene)?.[1] ?? scene;

/** EDGEfab's cache of Audio2Face versions, moved over once (docs/design/lipsync.md, decision 3). The heads and
 *  clips beside them are exports and are made again on first use, so they stay behind. */
function moveVersions(cacheDir: string, log: vscode.OutputChannel): void {
  const old = path.join(process.env.LOCALAPPDATA ?? "", "EDGEfab", "cache", "lipsync", "versions");
  const mine = path.join(cacheDir, "versions");
  try {
    if (!process.env.LOCALAPPDATA || !fs.existsSync(old) || fs.existsSync(mine)) return;
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.cpSync(old, mine, { recursive: true });
    fs.rmSync(old, { recursive: true, force: true });
    log.appendLine(`Lip Sync: moved the lip sync versions from ${old} to ${mine}`);
  } catch (e) {
    log.appendLine(`Lip Sync: the lip sync versions in ${old} were not moved: ${message(e)}`);
  }
}

export function registerLipSync(context: vscode.ExtensionContext, deps: LipSyncDeps): LipSync {
  const cacheDir = path.join(deps.storageDir, "cache", "lipsync");
  setLipsyncCacheDir(cacheDir);
  moveVersions(cacheDir, deps.log);

  // One call function for the tab's life and the core's lists, on whichever bridge runs now.
  const call: BridgeCall = (method, params) => callOf(deps.bridge())(method, params);
  // EDGEwave keeps a take as <name>.wav and <name>.timings.json; one answered without the file gets it here.
  const takeFileOf = (spoken: SpokenLine, text: string): string => {
    const own = spoken.wav.replace(/\.wav$/i, ".timings.json");
    if (fs.existsSync(own)) return own;
    const dir = path.join(cacheDir, "takes");
    fs.mkdirSync(dir, { recursive: true });
    const name = path.basename(spoken.wav, path.extname(spoken.wav));
    fs.copyFileSync(spoken.wav, path.join(dir, `${name}.wav`));
    const file = path.join(dir, `${name}.timings.json`);
    fs.writeFileSync(file, JSON.stringify({ text, timings: spoken.timings }));
    return file;
  };
  // The line's voice as the game plays it, through EDGEwave and the modder's own Wwise (EDGEwave #17, 0.5.0): free,
  // on this PC. A reason in plain words when it cannot be made.
  const makeWem: WemMaker = async ({ take, gamePath, project }) => {
    const wave = vscode.extensions.getExtension<{ wemOf?: (o: Record<string, unknown>) => Promise<{ file: string } | { reason: string }> }>(EDGEwaveId);
    if (!wave) return { reason: "EDGEwave makes the .wem, and it is not installed." };
    const api = wave.isActive ? wave.exports : await wave.activate();
    if (typeof api?.wemOf !== "function") return { reason: `EDGEwave ${wave.packageJSON?.version} makes no .wem from a take yet: update it to 0.5.0 or later.` };
    return api.wemOf({ take, gamePath, project, by: "REDcode" });
  };
  // The .wem picked for a line this session, by its clip, for a PC where EDGEwave can make none.
  const wems = new Map<string, string>();
  const voiceLips = voiceLipsMaker((line) => deps.log.appendLine(line));
  const write = async (options: Omit<WriteLineRequest, "makeWem">, wem?: boolean): Promise<WrittenLine> => {
    const written = await writeLine(call, { ...options, makeWem: wem === false ? undefined : makeWem });
    if (written.wem.none && wem !== false) deps.log.appendLine(`Lip Sync: no .wem for ${written.clip}: ${written.wem.none}`);
    deps.log.appendLine(`Lip Sync: wrote ${written.clip} (${written.text}) into ${written.set}, ${written.registered === "redcode" ? "registered by REDcode" : "for the caller to register"}`);
    return written;
  };
  const host: LipSyncHost = {
    projectDir: deps.projectDir,
    voiceLips,
    addLine: ({ spoken, text, speaker, lips, edits }) => {
      const project = deps.projectDir();
      if (!project) throw new Error("No project is open in REDcode.");
      return write({ take: takeFileOf(spoken, text), speaker, project, lips: lips && { model: voiceLips.model, clip: lips }, edits });
    },
    async updateLips(line, lips, edits) {
      const project = deps.projectDir();
      if (!project) throw new Error("No project is open in REDcode.");
      const written = await lipsOfLine(call, project, line.recordFile, lips && { model: voiceLips.model, clip: lips }, edits);
      deps.log.appendLine(`Lip Sync: wrote ${written.clip} again with lips from its ${lips ? "voice" : "letters"}${edits.length ? `, with ${edits.length} changes by hand` : ""}`);
      return written;
    },
    async tryLine(line) {
      const project = deps.projectDir();
      const voice: LineVoice = project ? await voiceLine(call, project, line.recordFile, makeWem) : { none: "No project is open." };
      let wem = voice.file ?? wems.get(line.clip);
      if (!wem || !fs.existsSync(wem)) {
        deps.log.appendLine(`Lip Sync: no .wem for ${line.clip}: ${voice.none}`);
        const pick = await vscode.window.showInformationMessage(
          // Modal, as the slots' question below: a notification hides itself, and the tab would wait for ever.
          "Try in Game needs the line's voice as a .wem, which the game plays.",
          { modal: true, detail: `${voice.none} You can pick a .wem of the same take instead.` },
          "Pick a .wem",
        );
        if (pick !== "Pick a .wem") return { text: "Not tried: no .wem." };
        const files = await vscode.window.showOpenDialog({ title: `Try in Game: the voice of ${line.clip}`, filters: { "Wwise audio": ["wem"] }, canSelectMany: false, defaultUri: project ? vscode.Uri.file(project) : undefined });
        if (!files?.[0]) return { text: "Not tried: no .wem." };
        wem = files[0].fsPath;
        wems.set(line.clip, wem);
      }
      const said = { set: line.setFile, clip: line.clip, wem, seconds: line.seconds };
      let answer = await requestSpeak(said);
      if (!answer) return { text: "Nothing in the game answered. Start the game with REDnode, load a save, and check that REDnode's Mod Manager lists REDcode 0.5.0 or later (REDcode puts it there when the game folder is set).", bad: true };
      if ("needsSetup" in answer) {
        const pick = await vscode.window.showInformationMessage(
          `${answer.missing?.length ? `REDnode's speaking slots are no longer whole in the game: ${answer.missing.join(" and ")} ${answer.missing.length > 1 ? "are" : "is"} missing from archive\\pc\\mod.` : "REDnode's speaking slots are not installed in the game."} Install them now?`,
          { modal: true, detail: "They are a few line ids the game reads at its start, kept in two small files in the game's archive\\pc\\mod. The game must restart once after." },
          "Install Slots",
        );
        if (pick !== "Install Slots") return { text: "Not tried: REDnode's speaking slots are not installed." };
        answer = await requestSpeak(said, true);
        if (!answer) return { text: "Nothing in the game answered the setup.", bad: true };
      }
      if ("setup" in answer) return { text: `REDnode's speaking slots are installed (${answer.slots}). Quit and start the game again, load a save, then Try in Game.` };
      if ("restart" in answer) return { text: "The speaking slots were installed in this run of the game: quit and start the game again, load a save, then Try in Game.", bad: true };
      if ("said" in answer) {
        const s = answer.said;
        return { text: `Said in the game by a stand-in in front of V (slot ${s.slot}, swapped in ${s.swapMs} ms${s.ended ? `, ${(s.ms / 1000).toFixed(1)} s` : ", no end heard"}). The subtitle shows "…": a slot's text is fixed at the game's start.` };
      }
      return { text: "The game answered something REDcode does not know: update REDcode.", bad: true };
    },
    log: (line) => deps.log.appendLine(line),
    call,
    sound: deps.sound,
    headScript: path.join(deps.extensionDir, "media", "lipsync", "head.js"),
    // EDGEwave speaks a new line (its speakLine, EDGEwave #13). It is started here if it is installed and not
    // yet running: asking for a line is the modder asking for it.
    speak: async (request) => {
      const wave = vscode.extensions.getExtension<{ speakLine?: (o: Record<string, unknown>) => Promise<SpokenLine | { reason: string }> }>("edgemodders.edgewave");
      if (!wave) return { reason: "EDGEwave makes the voice: install EDGEwave to add a line." };
      const api = wave.isActive ? wave.exports : await wave.activate();
      if (typeof api?.speakLine !== "function") {
        // Which EDGEwave answered, since an installed one and a development build can both be on the machine.
        deps.log.appendLine(`Lip Sync: EDGEwave ${wave.packageJSON?.version} at ${wave.extensionPath} has no speakLine (its API has: ${Object.keys(api ?? {}).join(", ") || "nothing"})`);
        return { reason: `The EDGEwave that is running (${wave.packageJSON?.version}) can't speak a line with its timings yet: it needs a newer EDGEwave.` };
      }
      return api.speakLine({ ...request, by: "REDcode" });
    },
  };

  const failed = (e: unknown) => {
    deps.log.appendLine(`Lip Sync: ${message(e)}`);
    void vscode.window.showErrorMessage(`Lip Sync: ${message(e)}`);
  };
  const openAt = (place: LipsyncPlace, clip = place.clip) => openLipSync(host, place.character.id, { clip, scene: sceneFilter(place.scene) });

  const lipSync: LipSync = {
    async open(character, clip) {
      let at: LipSyncAt | undefined;
      if (character && clip) {
        // The line's scene, so the tab lists it; a clip the game does not have opens the character alone.
        const place = await lipsyncOfClip(call, character, clip).catch(() => undefined);
        if (place) return openAt(place);
        at = { clip };
      }
      return openLipSync(host, character, at);
    },
    isVoice: (gamePath) => lineOfVoice(gamePath) !== undefined,
    ofVoice: (gamePath) => lipsyncOfVoice(call, gamePath),
    async openVoice(gamePath) {
      const place = await lipsyncOfVoice(call, gamePath);
      if (place) await openAt(place);
      return !!place;
    },
    isSet: (gamePath) => lipsyncSetLanguage(gamePath) !== undefined,
    async openSet(gamePath, clip) {
      const place = await lipsyncOfSet(call, gamePath);
      if (place) await openAt(place, clip);
      return !!place;
    },
    async makeLine(options) {
      if (!options || typeof options.speaker !== "string" || !options.speaker.trim()) throw new Error("makeLine: give the speaker's voice tag (speaker), such as judy");
      const project = options.project ?? deps.projectDir();
      if (!project) throw new Error("makeLine: no project is open in REDcode; open one or give project");
      let take = options.take;
      if (!take) {
        if (typeof options.text !== "string" || !options.text.trim()) throw new Error("makeLine: give a take (an EDGEwave .timings.json) or text to speak");
        const spoken = await host.speak?.({ text: options.text, character: options.speaker });
        if (!spoken || "reason" in spoken) throw new Error(`makeLine: ${spoken?.reason ?? "EDGEwave makes the voice: install EDGEwave to speak a line."}`);
        take = takeFileOf(spoken, options.text);
      }
      const { text: _text, take: _take, project: _project, wem, lips, ...rest } = options;
      if (lips !== "voice") return write({ ...rest, take, project }, wem);
      const wav = take.replace(/\.timings\.json$/i, ".wav");
      if (!fs.existsSync(wav)) throw new Error(`makeLine: no WAV beside ${take}`);
      const clip = await voiceLips.make(voiceSamples(fs.readFileSync(wav)), path.basename(wav, ".wav"));
      if (!clip) throw new Error("makeLine: Audio2Face is not set up, so no lips were made from the voice");
      return write({ ...rest, take, project, lips: { model: voiceLips.model, clip } }, wem);
    },
    stop: () => voiceLips.stop(),
  };

  context.subscriptions.push(
    vscode.commands.registerCommand("redcode.openLipSync", (character?: unknown, clip?: unknown) =>
      lipSync.open(typeof character === "string" ? character : undefined, typeof clip === "string" ? clip : undefined).catch(failed),
    ),
    // The Lip Sync tab comes back after a window reload, on the character and line it showed.
    vscode.window.registerWebviewPanelSerializer("redcode.lipsync", {
      deserializeWebviewPanel: async (panel, state) => {
        try {
          // After a reload the tab can come back before REDbridge has started: give it half a minute.
          for (let i = 0; i < 60; i++) {
            try {
              deps.bridge();
              break;
            } catch {
              await new Promise((r) => setTimeout(r, 500));
            }
          }
          await restoreLipSync(host, panel, state);
        } catch (e) {
          deps.log.appendLine(`Lip Sync: the tab did not come back: ${message(e)}`);
          panel.dispose();
        }
      },
    }),
  );
  return lipSync;
}
