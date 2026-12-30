// Lips made from a line's voice (docs/design/made-lines.md, W4): asks once before NVIDIA's Audio2Face is downloaded,
// starts it for the lines that need it, and stops it again, so the game gets the graphics memory back. The container
// and the call are packages/lipsync-core's (audio2faceServer.ts, audio2face.ts).

import * as vscode from "vscode";
import { FaceImagePage, FaceImageSize, FaceModel, faceServerState, FaceServerError, pullFaceImage, startFaceServer, stopFaceServer, voiceClip, type LipsyncClip } from "../../../packages/lipsync-core/src/index";

/** How long it waits for another line before it stops. */
const IdleMs = 5 * 60000;

export interface VoiceLipsMaker {
  /** The Audio2Face model it runs, for a line's record. */
  readonly model: string;
  /** Lips from a voice (mono, 16-bit, 16 kHz), or undefined when the modder chose not to set it up. `say` gets what it
   *  is doing. Throws in plain words when it cannot. */
  make(samples: Int16Array, name: string, say?: (text: string) => void): Promise<LipsyncClip | undefined>;
  /** Stops what is running, at once. Another REDcode window that was using it starts it again at its next line. */
  stop(): Promise<void>;
}

/** Asks, then downloads NVIDIA's image. False when the modder says no or stops it. */
async function download(): Promise<boolean> {
  const { download: gb, disk } = FaceImageSize;
  for (;;) {
    const pick = await vscode.window.showInformationMessage(
      "Lips from the voice need NVIDIA's Audio2Face. Download it?",
      {
        modal: true,
        detail:
          `It is about ${gb} GB to download and takes ${disk} GB of the disk. It runs in Docker Desktop on this PC, on an NVIDIA RTX graphics card with about 6 GB of its memory free, and only while lips are made.\n\n` +
          "It is free and needs no account. NVIDIA's own terms apply, and allow non-commercial use. The voice never leaves this PC.",
      },
      "Download",
      "NVIDIA's Page",
    );
    if (pick === "NVIDIA's Page") {
      await vscode.env.openExternal(vscode.Uri.parse(FaceImagePage));
      continue;
    }
    if (pick !== "Download") return false;
    break;
  }
  return vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Downloading Audio2Face", cancellable: true }, async (progress, token) => {
    const abort = new AbortController();
    token.onCancellationRequested(() => abort.abort());
    let at = 0;
    try {
      await pullFaceImage({
        signal: abort.signal,
        onProgress: (share, text) => {
          const now = Math.max(at, Math.floor(share * 100));
          progress.report({ message: text, increment: now - at });
          at = now;
        },
      });
      return true;
    } catch (e) {
      if (e instanceof FaceServerError && e.why === "stopped") return false;
      throw e;
    }
  });
}

/** A notification with a moving bar, from its first words until `end`. */
function toast(title: string) {
  let end: () => void = () => undefined;
  let shown: vscode.Progress<{ message?: string }> | undefined;
  let text = "";
  let open = false;
  const ended = new Promise<void>((r) => (end = r));
  return {
    say(words: string) {
      text = words;
      if (open) return shown?.report({ message: text });
      open = true;
      void vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title }, (progress) => {
        shown = progress;
        progress.report({ message: text });
        return ended;
      });
    },
    end: () => end(),
  };
}

export function voiceLipsMaker(log: (line: string) => void): VoiceLipsMaker {
  let idle: ReturnType<typeof setTimeout> | undefined;
  let abort: AbortController | undefined;
  let started = false;
  // It takes one voice at a time.
  let last: Promise<unknown> = Promise.resolve();

  const stop = async () => {
    clearTimeout(idle);
    abort?.abort();
    if (!started) return;
    started = false;
    await stopFaceServer().catch((e) => log(`Lip Sync: Audio2Face was not stopped: ${e instanceof Error ? e.message : e}`));
  };

  const make: VoiceLipsMaker["make"] = async (samples, name, say = () => undefined) => {
    clearTimeout(idle);
    if ((await faceServerState()) === "no-image" && !(await download())) return undefined;
    const from = Date.now();
    abort = new AbortController();
    started = true;
    // The wait for the start is said over the whole window too: it is long, and the modder may look at another line.
    // Lips made by an Audio2Face already running take a few seconds, which the tab shows by itself.
    const wait = toast("Lip Sync");
    try {
      const port = await startFaceServer({ signal: abort.signal, onProgress: (t) => (say(`${t} ...`), wait.say(t)), log: (t) => log(`Lip Sync: Audio2Face said:\n${t}`) });
      say("Making the lips from the voice ...");
      const clip = await voiceClip(port, samples, name);
      log(`Lip Sync: lips from the voice for ${name}, ${clip.tracks.length} tracks, ${Date.now() - from} ms`);
      return clip;
    } finally {
      wait.end();
      idle = setTimeout(() => void stop(), IdleMs);
    }
  };

  return {
    model: FaceModel,
    make: (...args) => {
      const next = last.then(() => make(...args));
      last = next.catch(() => undefined);
      return next;
    },
    stop,
  };
}
