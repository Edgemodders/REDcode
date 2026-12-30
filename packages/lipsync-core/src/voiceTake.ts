// Lips from one take's voice, for a caller that makes a line now and then (redcode-mcp): Audio2Face is started for it
// and stopped after it, unless it ran already. Nothing is ever downloaded here. No VS Code imports.

import * as fs from "node:fs";
import { voiceClip, voiceSamples } from "./audio2face";
import { FaceModel, faceServerState, FaceServerError, startFaceServer, stopFaceServer } from "./audio2faceServer";
import { LipsyncError, type LipsyncClip } from "./lines";

/** The lips of a take (`<name>.timings.json` with `<name>.wav` beside it), as writeLine takes them. */
export async function lipsOfTake(take: string, log?: (text: string) => void): Promise<{ model: string; clip: LipsyncClip }> {
  const wav = take.replace(/\.timings\.json$/i, ".wav");
  if (wav === take || !fs.existsSync(wav)) throw new LipsyncError(`No WAV beside ${take}: a take is <name>.timings.json with <name>.wav.`);
  const samples = voiceSamples(fs.readFileSync(wav));
  const before = await faceServerState();
  if (before === "no-image") throw new FaceServerError("no-image", "NVIDIA's Audio2Face is not on this PC yet. In REDcode's Lip Sync tab, open a line and press Voice: it asks, then downloads it (about 10 GB). Then try again.");
  try {
    return { model: FaceModel, clip: await voiceClip(await startFaceServer({ log }), samples, "voice") };
  } finally {
    if (before !== "running") await stopFaceServer().catch((e) => log?.(`Audio2Face was not stopped: ${e instanceof Error ? e.message : e}`));
  }
}
