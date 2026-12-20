// REDcode's MCP server for assistants, as it ships inside the extension (dist/mcp, redcode-mcp's own build): copied to one
// place of its own, so what an assistant was told once stays right when REDcode updates. No VS Code imports, so
// scripts/unit.mjs runs it. What the modder sees is connectAssistant.ts.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

/** Where the server is for assistants: the same for every version of REDcode. */
export const assistantDir = (): string => path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local"), "REDcode", "mcp");
export const serverIn = (dir: string): string => path.join(dir, "server.cjs");

const filesIn = (dir: string, under = ""): string[] =>
  fs.readdirSync(path.join(dir, under), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesIn(dir, path.join(under, e.name)) : [path.join(under, e.name)]));

/**
 * The bundled server's files put in place, those that differ; the server itself last, so one that starts meanwhile has what
 * it needs. Answers how many were written.
 */
export function installServer(from: string, to: string): number {
  let written = 0;
  for (const f of filesIn(from).sort((a, b) => Number(a === "server.cjs") - Number(b === "server.cjs"))) {
    const bytes = fs.readFileSync(path.join(from, f));
    const target = path.join(to, f);
    if (fs.existsSync(target) && fs.readFileSync(target).equals(bytes)) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const temp = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(temp, bytes);
    fs.renameSync(temp, target);
    written++;
  }
  return written;
}

export interface ServerEntry {
  command: string;
  args: string[];
  env?: Record<string, string>;
}

const quote = (s: string) => `"${s}"`;

/** The one line that tells Claude Code of the server, for every project of this user. */
export const claudeLine = (e: ServerEntry): string =>
  ["claude mcp add --scope user redcode", ...Object.entries(e.env ?? {}).map(([k, v]) => `-e ${/\s/.test(v) ? quote(`${k}=${v}`) : `${k}=${v}`}`), "--", quote(e.command), ...e.args.map(quote)].join(" ");

/** The entry other MCP clients keep in their settings file. */
export const jsonEntry = (e: ServerEntry): string => JSON.stringify({ redcode: { command: e.command, args: e.args, ...(Object.keys(e.env ?? {}).length ? { env: e.env } : {}) } }, null, 2);

/** Where Claude Code's installers put `claude`, for an editor whose PATH does not have it. */
export function claudeSpots(): string[] {
  const home = os.homedir();
  return [path.join(home, ".local", "bin", "claude.exe"), path.join(process.env.APPDATA ?? path.join(home, "AppData", "Roaming"), "npm", "claude.cmd")];
}
