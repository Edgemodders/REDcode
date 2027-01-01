// RAD Video Tools, which the modder installs: an MP4 made into the Bink 2 video that the game plays, with their window
// hidden. No VS Code imports. What they do from a command line is in docs/design/startup-editor.md.

import { spawn, type ChildProcess } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { binkInfo, forGame } from "./bink";

export const RadPage = "https://www.radgametools.com/bnkdown.htm";

/** radvideo64.exe: the set path (the exe or its folder), else where their installer puts it. */
export function findRad(set?: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const exe = (p: string) => (/\.exe$/i.test(p) ? p : path.join(p, "radvideo64.exe"));
  // Another program would not take its command line.
  if (set && /[\\/]radvideo64\.exe$/i.test(exe(set)) && fs.existsSync(exe(set))) return exe(set);
  for (const base of [env["ProgramFiles(x86)"], env.ProgramFiles]) {
    const p = base && path.join(base, "RADVideo", "radvideo64.exe");
    if (p && fs.existsSync(p)) return p;
  }
  return undefined;
}

/** What its exit codes mean. */
const Codes: Record<number, string> = {
  8001: "they were stopped",
  8002: "they cannot read this video",
  8003: "they would not write over a file",
  8005: "they did not take the command",
  8006: "they could not make the file",
  8007: "they could not write the file. Is the disk full?",
};

/** A Bink video says its own size at its start; the tool writes it there last. */
function whole(file: string): boolean {
  let fd: number | undefined;
  try {
    fd = fs.openSync(file, "r");
    const head = Buffer.alloc(8);
    return fs.readSync(fd, head, 0, 8, 0) === 8 && head.readUInt32LE(4) + 8 === fs.fstatSync(fd).size;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

export interface RadJob {
  /** radvideo64.exe. */
  exe: string;
  from: string;
  /** A .bk2; one that is there is replaced once the new one is whole. */
  to: string;
  /** radwatch.ps1, which reads the tool's window: how far it is, what an error box says. The work gets done without it too. */
  watch?: string;
  /** Another size than the video's own. */
  size?: readonly [number, number];
  /** Without its sound. */
  silent?: boolean;
  progress?: (percent: number) => void;
  stop?: AbortSignal;
  /** Seconds without any news before it is given up. */
  patience?: number;
}

/** Takes a half made video away, and the file the tool itself works in beside it. Windows may hold them for a moment after
 *  the tool has ended. What stays all the same goes at the next run. */
async function clear(part: string): Promise<void> {
  for (const file of [part, `${part}.tmp`])
    for (let i = 0; i < 20; i++) {
      try {
        fs.rmSync(file, { force: true });
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
}

export async function toBink(job: RadJob): Promise<void> {
  const { from, to, stop } = job, name = path.basename(from), part = to.replace(/\.bk2$/i, "") + ".making.bk2";
  if (stop?.aborted) throw new Error("Stopped.");
  await clear(part);
  try {
    await run(job, part, name);
    const at = await fs.promises.open(part, "r+");
    try {
      const head = Buffer.alloc(44);
      await at.read(head, 0, 44, 0);
      if (!binkInfo(head)) throw new Error(`RAD Video Tools made no video from ${name}.`);
      await at.write(forGame(head), 0, 4, 0);
    } finally {
      await at.close();
    }
    fs.renameSync(part, to);
  } finally {
    await clear(part);
  }
}

function run({ exe, from, size, silent, watch, progress, stop, patience = 600 }: RadJob, part: string, name: string): Promise<void> {
  return new Promise((done, fail) => {
    // Backslashes: what follows a slash is a switch to the tool.
    const tool = spawn(exe, ["bink2c", path.resolve(from), path.resolve(part), ...(silent ? ["/L-1"] : []), ...(size ? [`/(${size[0]}`, `/)${size[1]}`] : []), "/O"], { windowsHide: true, stdio: "ignore" });
    let watcher: ChildProcess | undefined, said = "", news = Date.now(), closing = 0, over = false;
    const end = (error?: Error) => {
      if (over) return;
      over = true;
      clearInterval(timer);
      stop?.removeEventListener("abort", stopped);
      watcher?.kill();
      if (tool.exitCode === null && tool.signalCode === null) {
        // Its file is free only when it is gone.
        tool.once("exit", () => (error ? fail(error) : done()));
        if (tool.kill()) return;
      }
      error ? fail(error) : done();
    };
    const stopped = () => end(new Error("Stopped."));
    const why = (text: string, box = said) => new Error(`RAD Video Tools made no video from ${name}: ${text}${box ? ` (${box})` : ""}`);
    stop?.addEventListener("abort", stopped);
    tool.on("error", (e) => end(new Error(`RAD Video Tools did not start: ${e.message}`)));
    tool.on("exit", (code) => end(whole(part) ? undefined : why(Codes[code ?? 0] ?? `they ended with code ${code}`, code === 8005 ? "" : said)));
    if (watch && tool.pid) {
      watcher = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", watch, String(tool.pid)], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
      watcher.on("error", () => (watcher = undefined));
      let rest = "";
      watcher.stdout!.setEncoding("utf8").on("data", (d: string) => {
        const lines = (rest + d).split(/\r?\n/);
        rest = lines.pop()!;
        for (const l of lines) {
          news = Date.now();
          const n = /^percent (\d+)$/.exec(l), t = /^says (.+)$/.exec(l);
          if (n) progress?.(Number(n[1]));
          else if (t) said = t[1]!.slice(0, 300);
        }
      });
    }
    // The tool stays open when it is done. The watcher closes its window; if it has not, the tool is ended here.
    const timer = setInterval(() => {
      if (whole(part)) {
        if (++closing > 8) end();
      } else if (closing) closing = 0;
      else if (Date.now() - news > patience * 1000) end(why(`nothing for ${patience} seconds`));
    }, 250);
  });
}
