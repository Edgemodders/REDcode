// The sound of a music or video file as a WAV, by Windows' own readers (media/startup/towav.ps1). No VS Code imports.

import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

/** Writes `to` once it is whole. `script` is towav.ps1. */
export async function toWav(script: string, from: string, to: string, stop?: AbortSignal): Promise<void> {
  const name = path.basename(from), part = `${to.replace(/\.wav$/i, "")}.making.wav`;
  if (process.platform !== "win32") throw new Error("Reading music works on Windows only for now.");
  try {
    const { code, said } = await new Promise<{ code: number | null; said: string }>((done, fail) => {
      const args = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script, "-From", path.resolve(from), "-Folder", path.resolve(path.dirname(part)), "-Name", path.basename(part)];
      const p = spawn("powershell.exe", args, { windowsHide: true, stdio: ["ignore", "pipe", "ignore"], ...(stop ? { signal: stop } : {}) });
      let out = "";
      p.stdout.setEncoding("utf8").on("data", (d: string) => (out += d));
      p.on("error", fail);
      p.on("close", (c) => done({ code: c, said: out.trim().split(/\r?\n/).pop()! }));
    });
    if (code === 2) throw new Error(/\.(mp4|m4v)$/i.test(name) ? `${name} has no sound that Windows can read.` : `Windows cannot read ${name}. Save it as an MP3 or a WAV and choose that.`);
    if (code !== 0) throw new Error(`${name} could not be read${said ? `: ${said}` : "."}`);
    await fs.promises.rename(part, to);
  } finally {
    await fs.promises.rm(part, { force: true });
  }
}
