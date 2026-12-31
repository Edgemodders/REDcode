// Stop REDbridge: asks every REDcode window and every assistant's redcode-mcp on this PC to end its REDbridge if it is
// not using it. Each has a process of its own that holds about 1 GB. No VS Code imports: redcode-mcp bundles it too.
//
// How they talk, which other tools with a REDbridge of their own may join (docs/api.md, Stop REDbridge): the one that
// asks makes the folder free\<id> in %LOCALAPPDATA%\REDcode and writes free-request.json there; each that has a
// REDbridge ends it or keeps it, and puts its answer in that folder.
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import type { BridgeClient } from "./bridgeClient";
import { stateDir } from "./gameRun";

/** What became of one REDbridge. */
export interface FreeAnswer {
  /** REDbridge's process id. */
  pid: number;
  /** Whose it is, for the modder: "REDcode", "EDGEdeck". */
  tool: string;
  /** The window's workspace, or "assistant" for an MCP server. */
  where?: string;
  result: "freed" | "busy" | "documents";
}

export interface FreeRequest {
  id: string;
  at: string;
  /** The process that asks: its own REDbridge may go straight after a call. */
  pid: number;
}

/** One REDbridge process, with the memory it holds in MB, paged out or not, and the name of the program that started it. */
export interface BridgeProcess {
  pid: number;
  mb: number;
  exe: string;
  parent: string;
}

const requestFile = () => path.join(stateDir(), "free-request.json");
const answersDir = (id: string) => path.join(stateDir(), "free", id);
/** Others keep a REDbridge used this short a time ago: it is likely in the middle of a longer job. */
const QuietMs = 5000;

function write(file: string, value: unknown): void {
  const part = `${file}.${process.pid}.part`;
  fs.writeFileSync(part, JSON.stringify(value));
  fs.renameSync(part, file);
}

/** The answering side: a window or an assistant that has, or may have, a REDbridge. */
export function answerFree(client: () => BridgeClient | undefined, where: () => string | undefined): { dispose(): void } {
  let seen = "";
  const check = (): void => {
    let request: FreeRequest;
    try {
      request = JSON.parse(fs.readFileSync(requestFile(), "utf8")) as FreeRequest;
    } catch {
      return;
    }
    if (!request.id || request.id === seen || !/^[\w-]+$/.test(request.id)) return;
    seen = request.id;
    if (Math.abs(Date.now() - Date.parse(request.at)) > 10_000) return;
    const one = client(), pid = one?.pid;
    if (!one || pid === undefined) return;
    const result = one.free(request.pid === process.pid ? 0 : QuietMs);
    if (result === "off") return;
    try {
      write(path.join(answersDir(request.id), `${pid}.json`), { pid, tool: "REDcode", where: where(), result } satisfies FreeAnswer);
    } catch {
      // The one that asked has gone.
    }
  };
  let watcher: fs.FSWatcher | undefined;
  try {
    fs.mkdirSync(stateDir(), { recursive: true });
    watcher = fs.watch(stateDir(), (_event, file) => {
      if (!file || file.toLowerCase() === "free-request.json") setTimeout(check, 50);
    });
    watcher.on("error", () => undefined);
    watcher.unref();
  } catch {
    // No watch: this one's REDbridge ends after its idle time only.
  }
  return { dispose: () => watcher?.close() };
}

/**
 * The REDbridge processes of this PC, whoever started them; none where Windows does not say. Windows gives their memory
 * at once and who started them after some seconds, so `listed` runs in between: a process that ends then is still here.
 */
export function bridgeProcesses(listed: () => void): Promise<BridgeProcess[]> {
  const script =
    "$ErrorActionPreference='SilentlyContinue'; Get-Process REDbridge | ForEach-Object { $_.Id, [math]::Round($_.PrivateMemorySize64/1MB), $_.Path -join \"`t\" }; 'listed'; " +
    "$by=@{}; Get-Process | ForEach-Object { $by[[int]$_.Id]=$_.ProcessName }; Get-CimInstance -Query \"SELECT ProcessId,ParentProcessId FROM Win32_Process WHERE Name='REDbridge.exe'\" | ForEach-Object { 'parent', $_.ProcessId, $by[[int]$_.ParentProcessId] -join \"`t\" }";
  return new Promise((resolve) => {
    let out = "", told = false;
    const tell = () => {
      if (!told) listed();
      told = true;
    };
    const child = spawn("powershell", ["-NoProfile", "-NonInteractive", "-Command", script], { windowsHide: true, timeout: 15_000, stdio: ["ignore", "pipe", "ignore"] });
    child.stdout.setEncoding("utf8").on("data", (d: string) => {
      out += d;
      if (/^listed\r?$/m.test(out)) tell();
    });
    const end = () => {
      tell();
      resolve(readProcesses(out));
    };
    child.on("error", end).on("close", end);
  });
}
export function readProcesses(out: string): BridgeProcess[] {
  const all = new Map<number, BridgeProcess>();
  for (const line of out.split(/\r?\n/)) {
    const [a, b, c] = line.split("\t");
    if (a === "parent") {
      const one = all.get(Number(b));
      if (one) one.parent = c ?? "";
    } else if (a && /^\d+$/.test(a)) all.set(Number(a), { pid: Number(a), mb: Number(b) || 0, exe: c ?? "", parent: "" });
  }
  return [...all.values()];
}

/** Whose a REDbridge is, by who started it, for those that do not answer. */
export function ownerOf(p: BridgeProcess): string {
  if (/^node/i.test(p.parent)) return "assistants";
  if (/^REDnode/i.test(p.parent)) return "REDnode";
  if (/edgemodders\.edgedeck/i.test(p.exe)) return "EDGEdeck";
  return "editor windows";
}

export interface FreeResult {
  answers: FreeAnswer[];
  /** The processes as they were before. */
  before: BridgeProcess[];
}

/** Asks all of them, this one too, and gives their answers. */
export async function askFree(waitMs = 2500): Promise<FreeResult> {
  const id = `${process.pid}-${Date.now()}`, dir = answersDir(id);
  fs.mkdirSync(dir, { recursive: true });
  try {
    let answered: Promise<void> | undefined;
    const before = await bridgeProcesses(() => {
      write(requestFile(), { id, at: new Date().toISOString(), pid: process.pid } satisfies FreeRequest);
      answered = new Promise((r) => setTimeout(r, waitMs));
    });
    await answered;
    const answers: FreeAnswer[] = [];
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith(".json")) continue;
      try {
        answers.push(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as FreeAnswer);
      } catch {
        // Half written: left out.
      }
    }
    return { answers, before };
  } finally {
    // The folder this call made, with its answers.
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const size = (mb: number) => (mb >= 1000 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`);

/** What to tell the modder: what was freed, what is in use, and what did not answer. */
export function freeText({ answers, before }: FreeResult): string {
  const mb = (pids: readonly number[]) => before.filter((p) => pids.includes(p.pid)).reduce((n, p) => n + p.mb, 0);
  const freed = answers.filter((a) => a.result === "freed").map((a) => a.pid), kept = answers.filter((a) => a.result !== "freed");
  const silent = before.filter((p) => !answers.some((a) => a.pid === p.pid));
  const out: string[] = [];
  if (freed.length) {
    const held = mb(freed);
    out.push(`${freed.length} REDbridge${freed.length === 1 ? "" : "s"} stopped${held ? `, ${size(held)} freed` : ""}. Each starts again by itself when it is needed.`);
  } else out.push(answers.length || silent.length ? "No REDbridge was stopped." : "No REDbridge is running.");
  if (kept.length) {
    const named = kept.map((a) => `${a.where === "assistant" ? "an assistant" : a.where ? `"${a.where}"` : "a window with no folder"}${a.tool === "REDcode" ? "" : ` (${a.tool})`}: ${a.result === "documents" ? "game files open" : "working"}`);
    out.push(`In use in ${named.join("; ")}.`);
  }
  if (silent.length) {
    const by = new Map<string, number>();
    for (const p of silent) by.set(ownerOf(p), (by.get(ownerOf(p)) ?? 0) + 1);
    out.push(`${silent.length} more did not answer (${size(mb(silent.map((p) => p.pid)))}): ${[...by].map(([who, n]) => `${n} of ${who}`).join(", ")}. They belong to other tools or older versions.`);
  }
  return out.join(" ");
}
