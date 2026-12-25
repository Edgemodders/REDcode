// Getting a packed archive into the running game without a restart (REDcode issue #11). With REDnode
// running, the swap goes to its editor channel (REDcode issue #55, REDnode 0.101.0 and later), which needs
// no switch, only the player's Allow in the game, and works with REDnode's MCP server off. An older REDnode
// takes it through its kernel MCP server's archives_reload. Either way REDnode checks the archive, swaps it
// through REDswap (REDnode 0.41.0 and later, game 2.5) and, for an archive with the game's sound paks,
// pauses the game and loads the sound index again. Without REDnode, Pack and Play installs for the next
// start. RED Hot Tools' hot folder was the other way until 0.10.7; it has no build for game 2.5.
// No VS Code imports, so scripts/unit.mjs can run it.

import * as fs from "node:fs";
import * as http from "node:http";
import * as os from "node:os";
import * as path from "node:path";

/** REDnode's MCP port when its settings name none (REDnode's main.js). */
export const RednodeDefaultPort = 41820;

/** Where REDnode's host keeps its settings: %APPDATA%\@rednode\overlay\settings.json. */
export function rednodeSettingsFile(appData = process.env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming")): string {
  return path.join(appData, "@rednode", "overlay", "settings.json");
}

/** What REDnode's settings say about its MCP server. */
export interface RednodeMcp {
  /** False when REDnode has never run on this PC (no settings file), or the file is unreadable. */
  installed: boolean;
  /** The launcher's MCP server switch (settings.mcp.enabled). Outside callers are served only with it on. */
  enabled: boolean;
  port: number;
  /** Undefined until REDnode's host has started once. */
  token?: string;
}

/** Reads REDnode's MCP port, token and switch from its host settings. Never throws. */
export function readRednodeMcp(file = rednodeSettingsFile()): RednodeMcp {
  let settings: { mcp?: { enabled?: unknown; port?: unknown; token?: unknown } };
  try {
    settings = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return { installed: false, enabled: false, port: RednodeDefaultPort };
  }
  const mcp = settings?.mcp ?? {};
  const port = Number(mcp.port);
  return {
    installed: true,
    enabled: mcp.enabled === true,
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : RednodeDefaultPort,
    token: typeof mcp.token === "string" && mcp.token ? mcp.token : undefined,
  };
}

/** REDnode's answer to archives_reload (result.content[0].text, as JSON). */
export interface ReloadAnswer {
  reloaded: string[];
  failed: { file: string; why: string }[];
  ms?: number;
  /** For an archive with sound paks: index "reloaded" when the new sounds play, with a note to show. */
  sound?: { index: string; note?: string };
  /** The worn items whose appearance REDnode applied again after the swap. */
  refreshed?: unknown[];
}

export type ReloadResult =
  /** REDnode swapped (or tried to swap) the files. */
  | { kind: "answer"; answer: ReloadAnswer }
  /** REDnode answered but refused: no save loaded, REDswap unable to swap in this game, the tool switched off, ... */
  | { kind: "refused"; why: string }
  /** Something listens on the port but refused the token: REDnode runs with the MCP server switch off for outside callers, or the token changed. */
  | { kind: "unauthorized" }
  /** Nothing answered: REDnode is not running, or its MCP server is off. */
  | { kind: "unreachable"; why: string };

/** One POST to REDnode's MCP server: tools/call archives_reload. The server is stateless, so no initialize is needed. */
export async function callArchivesReload(mcp: { port: number; token: string }, files: string[], timeoutMs = 120_000): Promise<ReloadResult> {
  const r = await postTool(mcp, "archives_reload", { files }, timeoutMs);
  return "kind" in r ? r : readReply(r.status, r.contentType, r.text);
}

/** Any tool's answer through REDnode's MCP server, such as EDGEbuilder's edgebuilder__focus. */
export type ToolResult =
  | { kind: "answer"; value: unknown }
  | { kind: "refused"; why: string }
  | { kind: "unauthorized" }
  | { kind: "unreachable"; why: string };

/** Calls one tool of REDnode's MCP server (a package's service function is listed as <package>__<name>). */
export async function callRednodeTool(mcp: { port: number; token: string }, name: string, args: Record<string, unknown>, timeoutMs = 20_000): Promise<ToolResult> {
  const r = await postTool(mcp, name, args, timeoutMs);
  return "kind" in r ? r : readToolReply(r.status, r.contentType, r.text, name);
}

/** Reads the HTTP reply of any tools/call: the tool's text as JSON when it is JSON, else the text. Exported for the unit test. */
export function readToolReply(status: number, contentType: string, text: string, name: string): ToolResult {
  if (status === 401) return { kind: "unauthorized" };
  if (status < 200 || status >= 300) return { kind: "refused", why: `REDnode's MCP server answered HTTP ${status}${text ? `: ${text.slice(0, 200)}` : ""}` };
  let json = text;
  if (/text\/event-stream/i.test(contentType)) json = text.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).pop() ?? "";
  let message: { result?: { content?: { type?: string; text?: string }[]; isError?: boolean }; error?: { message?: string } };
  try {
    message = JSON.parse(json);
  } catch {
    return { kind: "refused", why: `REDnode's MCP server sent something other than JSON: ${text.slice(0, 200)}` };
  }
  const missing = new RegExp(`${name} not found`, "i");
  const refused = (why: string): ToolResult => ({ kind: "refused", why: missing.test(why) ? `${why}: the package is not in the game, or ${name} is switched off in REDnode's Tools Manager` : why });
  if (message.error) return refused(message.error.message ?? "REDnode refused the call");
  const content = message.result?.content?.find((c) => c.type === "text")?.text ?? "";
  if (message.result?.isError) return refused(content || "REDnode refused the call");
  try {
    return { kind: "answer", value: JSON.parse(content) };
  } catch {
    return { kind: "answer", value: content };
  }
}

type Posted = { status: number; contentType: string; text: string };

function postTool(mcp: { port: number; token: string }, name: string, args: Record<string, unknown>, timeoutMs: number): Promise<Posted | Extract<ReloadResult, { kind: "refused" | "unreachable" }>> {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
  return new Promise((resolve) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port: mcp.port,
        path: "/mcp",
        method: "POST",
        headers: {
          Authorization: `Bearer ${mcp.token}`,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          "Content-Length": Buffer.byteLength(body),
        },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, contentType: res.headers["content-type"] ?? "", text: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", (e) => resolve({ kind: "refused", why: `REDnode's reply broke off: ${e.message}` }));
      },
    );
    req.on("timeout", () => req.destroy(new Error(`no answer in ${Math.round(timeoutMs / 1000)} s`)));
    req.on("error", (e: NodeJS.ErrnoException) => {
      if (e.code === "ECONNREFUSED") resolve({ kind: "unreachable", why: `nothing listens on 127.0.0.1:${mcp.port}` });
      else resolve({ kind: "refused", why: `REDnode's MCP server did not answer: ${e.message}` });
    });
    req.end(body);
  });
}

/** Reads the HTTP reply of a tools/call. Exported for the unit test. */
export function readReply(status: number, contentType: string, text: string): ReloadResult {
  if (status === 401) return { kind: "unauthorized" };
  if (status < 200 || status >= 300) return { kind: "refused", why: `REDnode's MCP server answered HTTP ${status}${text ? `: ${text.slice(0, 200)}` : ""}` };
  // JSON responses are on in REDnode; a server-sent event stream carries the same message on a data: line.
  let json = text;
  if (/text\/event-stream/i.test(contentType)) {
    json = text.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).pop() ?? "";
  }
  let message: { result?: { content?: { type?: string; text?: string }[]; isError?: boolean }; error?: { message?: string } };
  try {
    message = JSON.parse(json);
  } catch {
    return { kind: "refused", why: `REDnode's MCP server sent something other than JSON: ${text.slice(0, 200)}` };
  }
  // REDnode leaves out a tool the player switched off in its Tools Manager.
  const refused = (why: string): ReloadResult => ({ kind: "refused", why: /archives_reload not found/i.test(why) ? `${why}. Switch archives_reload on in REDnode's Tools Manager.` : why });
  if (message.error) return refused(message.error.message ?? "REDnode refused the call");
  const content = message.result?.content?.find((c) => c.type === "text")?.text ?? "";
  if (message.result?.isError) return refused(content || "REDnode refused the call");
  try {
    const answer = JSON.parse(content) as ReloadAnswer;
    return { kind: "answer", answer: { ...answer, reloaded: answer.reloaded ?? [], failed: answer.failed ?? [] } };
  } catch {
    return { kind: "refused", why: `REDnode's answer was not the archives_reload shape: ${content.slice(0, 200)}` };
  }
}

/** A one-line summary of REDnode's answer, for the notification. */
export function summarize(answer: ReloadAnswer): string {
  const names = (list: string[]) => list.map((f) => path.basename(f)).join(", ");
  const parts: string[] = [];
  if (answer.reloaded.length) parts.push(`REDnode swapped ${names(answer.reloaded)} into the running game${answer.ms !== undefined ? ` in ${answer.ms} ms` : ""}.`);
  for (const f of answer.failed) parts.push(`${path.basename(f.file)} was not swapped: ${f.why}`);
  if (answer.sound) parts.push(answer.sound.index === "reloaded" ? `Sounds: ${answer.sound.note ?? "the sound index was loaded again."}` : `Sounds: ${answer.sound.note ?? `the sound index was ${answer.sound.index}.`}`);
  return parts.join(" ") || "REDnode swapped nothing.";
}

// ---- REDnode's editor channel ------------------------------------------------------------------

/** Where REDnode writes its editor channel's port and token at each start: %LOCALAPPDATA%\REDnode\editor.json. */
export function editorChannelFile(local = process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local")): string {
  return path.join(local, "REDnode", "editor.json");
}

export interface EditorChannel {
  port: number;
  token: string;
  version: string;
  /** REDnode's process, so an Allow, which lasts as long as that process, can be remembered. */
  pid: number;
}

/** A process that runs, also one this user may not signal. */
function runs(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** The running REDnode's editor channel, or undefined. The file stays behind when the game ends, so its process is checked. */
export function readEditorChannel(file = editorChannelFile()): EditorChannel | undefined {
  try {
    const c = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<EditorChannel>;
    const port = Number(c.port);
    const pid = Number(c.pid);
    if (typeof c.token !== "string" || !c.token || !Number.isInteger(port) || port <= 0 || port > 65535) return undefined;
    if (!Number.isInteger(pid) || pid <= 0 || !runs(pid)) return undefined;
    return { port, token: c.token, version: String(c.version ?? ""), pid };
  } catch {
    return undefined;
  }
}

/** What the player sees as the tool's name in REDnode's Editor request window. */
const EditorName = "REDcode";
/** REDnode waits up to 5 minutes for the player's Allow, then works; ask for longer than that. */
const EditorTimeoutMs = 6 * 60_000;

/** One POST to the editor channel: the status and its JSON answer. Rejects when nothing usable answered. */
function postEditor(ch: { port: number; token: string }, call: string, body: Record<string, unknown>, timeoutMs: number): Promise<{ status: number; body: Record<string, unknown> }> {
  const text = JSON.stringify({ editor: EditorName, ...body });
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port: ch.port,
        path: `/editor/${call}`,
        method: "POST",
        headers: { Authorization: `Bearer ${ch.token}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("error", reject);
        res.on("end", () => {
          try {
            const json: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            if (!json || typeof json !== "object") throw new Error("not an object");
            resolve({ status: res.statusCode ?? 0, body: json as Record<string, unknown> });
          } catch {
            reject(new Error(`REDnode's editor channel sent something other than JSON (HTTP ${res.statusCode})`));
          }
        });
      },
    );
    req.on("timeout", () => req.destroy(new Error(`no answer in ${Math.round(timeoutMs / 1000)} s`)));
    req.on("error", reject);
    req.end(text);
  });
}

/** An editor channel call that did not go through. */
export type ChannelMiss =
  /** The player pressed Deny, or did not answer in 5 minutes. */
  | { kind: "denied"; why: string }
  /** Nothing listens, the token is old, or this REDnode has no such call: its MCP server is the other way. */
  | { kind: "unavailable"; why: string };

const missOf = (e: unknown): ChannelMiss | { kind: "refused"; why: string } => {
  const err = e as NodeJS.ErrnoException;
  if (err.code === "ECONNREFUSED") return { kind: "unavailable", why: "nothing listens on REDnode's editor channel" };
  return { kind: "refused", why: `REDnode did not answer: ${err.message}` };
};

/** Swaps archives into the running game through the editor channel. The first swap of a game session waits for the player's Allow. */
export async function swapThroughChannel(ch: { port: number; token: string }, files: string[], label: string, timeoutMs = EditorTimeoutMs): Promise<Extract<ReloadResult, { kind: "answer" | "refused" }> | ChannelMiss> {
  let r: Awaited<ReturnType<typeof postEditor>>;
  try {
    r = await postEditor(ch, "archives.reload", { files, label: label.slice(0, 80) }, timeoutMs);
  } catch (e) {
    return missOf(e);
  }
  const a = r.body as Partial<ReloadAnswer> & { reason?: string };
  const why = a.reason ?? `HTTP ${r.status}`;
  if (r.status === 403) return { kind: "denied", why };
  if (r.status === 404 || r.status === 401) return { kind: "unavailable", why };
  // 422 names each file that was not swapped, in the shape a swap answers in.
  if (Array.isArray(a.reloaded) && Array.isArray(a.failed) && (a.reloaded.length > 0 || a.failed.length > 0)) return { kind: "answer", answer: a as ReloadAnswer };
  return { kind: "refused", why };
}

/** Calls a package's service function through the editor channel (REDnode 0.70.0 and later), such as EDGEbuilder's focus. */
export async function callServiceThroughChannel(ch: { port: number; token: string }, pkg: string, fn: string, args: unknown[], timeoutMs = EditorTimeoutMs): Promise<Extract<ToolResult, { kind: "answer" | "refused" }> | ChannelMiss> {
  let r: Awaited<ReturnType<typeof postEditor>>;
  try {
    r = await postEditor(ch, "service.call", { package: pkg, call: fn, args }, timeoutMs);
  } catch (e) {
    return missOf(e);
  }
  const a = r.body as { ok?: boolean; result?: unknown; reason?: string };
  const why = a.reason ?? `HTTP ${r.status}`;
  if (r.status === 200 && a.ok) return { kind: "answer", value: a.result };
  if (r.status === 403) return { kind: "denied", why };
  // A 404 is also "no such package", which REDnode says in words: that one is an answer, not an older REDnode.
  if (r.status === 401 || (r.status === 404 && !/^No package |offers no service/i.test(why))) return { kind: "unavailable", why };
  return { kind: "refused", why };
}

/** What to tell the user about REDnode when its MCP server could not take the swap, or "" when REDnode is not on this PC. */
export function rednodeHint(mcp: RednodeMcp, result?: ReloadResult): string {
  if (!mcp.installed) return "";
  if (!mcp.token) return "REDnode has not made its MCP token yet: start the game with REDnode once.";
  if (result?.kind === "unauthorized") return "REDnode is running but refused REDcode: switch on MCP server in its launcher's Settings drawer (F10 shows the launcher), then press Pack and Play again.";
  if (!mcp.enabled) return "If the game is running with REDnode, switch on MCP server in its launcher's Settings drawer (F10 shows the launcher) so Pack and Play can swap through it. REDnode 0.101.0 or later needs no switch.";
  return "";
}

// ---- what a swap does not carry ---------------------------------------------------------------

/** Every file under dir, as paths relative to it with forward slashes. */
function filesUnder(dir: string, rel = ""): string[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(path.join(dir, rel), { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((e) => {
    const r = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? filesUnder(dir, r) : e.isFile() ? [r] : [];
  });
}

/** True when the file at b holds the same bytes as a. */
function sameFile(a: string, b: string): boolean {
  try {
    const sa = fs.statSync(a);
    const sb = fs.statSync(b);
    if (!sb.isFile() || sa.size !== sb.size) return false;
    return fs.readFileSync(a).equals(fs.readFileSync(b));
  } catch {
    return false;
  }
}

/**
 * The packed files a swap does not carry (everything but .archive files: tweaks, scripts, ArchiveXL files,
 * REDmod files, other resources) that are missing from the game folder or differ from what is there, as
 * paths relative to packed. A swap puts only archives into the running game, so these need an install, and
 * TweakXL and redscript read theirs only at game start.
 */
export function looseNotInGame(packedDir: string, gamePath: string): string[] {
  return filesUnder(packedDir)
    .filter((r) => !r.toLowerCase().endsWith(".archive"))
    .filter((r) => !sameFile(path.join(packedDir, r), path.join(gamePath, r)));
}

/** What those files are, in words, such as "5 tweaks, 1 script and 1 ArchiveXL file". */
export function describeLoose(files: string[]): string {
  const kinds: [string, string, (f: string) => boolean][] = [
    ["tweak", "tweaks", (f) => f.startsWith("r6/tweaks/") || /\.(yaml|yml|tweak)$/.test(f)],
    ["script", "scripts", (f) => f.startsWith("r6/scripts/") || /\.(reds|script|ws)$/.test(f)],
    ["ArchiveXL file", "ArchiveXL files", (f) => f.endsWith(".xl")],
    ["REDmod file", "REDmod files", (f) => f.startsWith("mods/")],
  ];
  const counts = new Map<string, number>();
  const name = (one: string, many: string, n: number) => `${n} ${n === 1 ? one : many}`;
  for (const raw of files) {
    const f = raw.toLowerCase();
    const k = kinds.find(([, , test]) => test(f));
    const key = k ? k[0] : "other file";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const parts = [...kinds.map(([one, many]) => [one, many] as const), ["other file", "other files"] as const]
    .filter(([one]) => counts.has(one))
    .map(([one, many]) => name(one, many, counts.get(one)!));
  return parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** What Pack and Play adds after a swap when the pack has files the swap did not carry. */
export function looseNote(files: string[]): string {
  if (files.length === 0) return "";
  return `The swap carries archives only: ${describeLoose(files)} of this mod ${files.length === 1 ? "is" : "are"} not in the game yet. Tweaks and scripts are read when the game starts, so install the mod and restart the game to get them.`;
}

/** REDswap's page, for a PC without REDnode. */
export const RedswapUrl = "https://edgemodders.ai/wiki/rednode/redswap.html";

/** What Pack and Play says when it installed the mod instead of swapping it into the running game. */
export function installedNote(mcp: RednodeMcp, result?: ReloadResult | ChannelMiss): string {
  // The player's own answer, in REDnode's words. A Deny lasts until the game is started again.
  if (result?.kind === "denied") return `REDcode: packed and installed, not swapped into the running game. ${result.why.replace(/[.]?$/, ".")} Restart the game to see the change.`;
  if (result?.kind === "unavailable") result = undefined;
  const next = !mcp.installed
    ? `Swapping into the running game needs REDnode 0.41.0 or later, which brings REDswap: ${RedswapUrl}`
    : rednodeHint(mcp, result) || "To see changes without a restart, start the game with REDnode and press Pack and Play again.";
  return `REDcode: packed and installed. Restart the game to see the change. ${next}`;
}
