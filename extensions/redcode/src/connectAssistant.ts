// "Connect an Assistant (MCP)..." on the Project view's "..." menu (the owner, 2026-12-19, for every EDGE tool with an MCP
// server; the menu follows EDGEmat's and EDGEfx's): registers REDcode's server with Claude Code, or copies the command or a
// JSON entry for other clients. Nothing is connected before the modder picks it here.

import { exec, execFile } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { assistantDir, claudeLine, claudeSpots, installServer, jsonEntry, serverEnv, serverIn, startIn, tellServer, type ServerEntry } from "./assistant";

const bundled = (context: vscode.ExtensionContext) => path.join(context.extensionPath, "dist", "mcp");
const words = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * The copy an assistant runs, when there is one, is brought up to date at each start, and told of the REDbridge, the game
 * folder and the .NET again whenever REDcode uses others (Update REDbridge, Set Game Folder).
 */
export function refreshAssistantServer(context: vscode.ExtensionContext, log: vscode.OutputChannel): void {
  const there = () => fs.existsSync(serverIn(assistantDir()));
  const tried = (what: () => void) => {
    try {
      if (there()) what();
    } catch (e) {
      log.appendLine(`Assistants: the MCP server in ${assistantDir()} could not be brought up to date: ${words(e)}`);
    }
  };
  let last = JSON.stringify(paths(context));
  tried(() => {
    if (fs.existsSync(serverIn(bundled(context)))) {
      const n = installServer(bundled(context), assistantDir());
      if (n) log.appendLine(`Assistants: the MCP server in ${assistantDir()} brought up to date (${n} files)`);
    }
    tellServer(assistantDir(), paths(context));
  });
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration(() => {
      // Every window hears of a change; one whose workspace has its own value keeps it, and must not write over the others.
      const now = JSON.stringify(paths(context));
      if (now === last) return;
      last = now;
      tried(() => void tellServer(assistantDir(), paths(context)));
    }),
  );
}

interface McpApi {
  registerMcpServerDefinitionProvider?: (id: string, provider: unknown) => vscode.Disposable;
}
type McpDefinition = new (label: string, command: string, args: string[], env: Record<string, string>, version?: string) => unknown;

/** The editor's own MCP support (VS Code 1.101 and later), when it has one. */
const editorMcp = () => {
  const lm = (vscode as unknown as { lm?: McpApi }).lm;
  const Def = (vscode as unknown as { McpStdioServerDefinition?: McpDefinition }).McpStdioServerDefinition;
  return lm?.registerMcpServerDefinitionProvider && Def ? { lm, Def } : undefined;
};
/**
 * Whether the editor's own chat sees the server: it has MCP support and its AI features are on. EDGEkit turns them off on
 * purpose (chat.disableAIFeatures), and Claude Code never reads the editor's registrations (EDGEfx 1cd8735).
 */
export const editorChatSeesTools = (): boolean => !!editorMcp() && vscode.workspace.getConfiguration("chat").get<boolean>("disableAIFeatures") !== true;

/**
 * Registers REDcode's server with the editor's own MCP support, with no click, so any agent inside the editor sees its tools
 * (EDGEfx's pattern, the owner's word of 2026-12-20). The editor runs the copy inside the extension, told the REDbridge, the
 * game folder and the .NET REDcode uses now, and is told again when they change. Nothing happens in an older editor.
 */
export function registerWithEditor(context: vscode.ExtensionContext, log: vscode.OutputChannel): void {
  const api = editorMcp();
  if (!api) return;
  const server = serverIn(bundled(context));
  if (!fs.existsSync(server)) return void log.appendLine("Assistants: the MCP server is missing from this REDcode, so agents in this editor won't see it.");
  const changed = new vscode.EventEmitter<void>();
  let last = JSON.stringify(paths(context));
  try {
    context.subscriptions.push(
      changed,
      api.lm.registerMcpServerDefinitionProvider!("redcode.mcp", {
        onDidChangeMcpServerDefinitions: changed.event,
        provideMcpServerDefinitions: () => [new api.Def("REDcode", process.execPath, [server], { ...paths(context), ELECTRON_RUN_AS_NODE: "1" }, String(context.extension.packageJSON.version ?? ""))],
      }),
      vscode.workspace.onDidChangeConfiguration(() => {
        const now = JSON.stringify(paths(context));
        if (now !== last) {
          last = now;
          changed.fire();
        }
      }),
    );
  } catch (e) {
    log.appendLine(`Assistants: the editor's MCP support refused REDcode's server, so agents in this editor won't see it: ${words(e)}`);
  }
}

/** Node 20 or later on the PATH to run the server with; else the editor's own program as Node. */
const runner = () =>
  new Promise<{ command: string; env: Record<string, string> }>((resolve) =>
    execFile("node", ["--version"], { windowsHide: true, timeout: 10000 }, (err, out) => {
      const major = Number(/^v(\d+)/.exec(String(out).trim())?.[1] ?? 0);
      resolve(!err && major >= 20 ? { command: "node", env: {} } : { command: process.execPath, env: { ELECTRON_RUN_AS_NODE: "1" } });
    }),
  );
const shell = (line: string) => new Promise<{ ok: boolean; out: string }>((resolve) => exec(line, { windowsHide: true, timeout: 60000 }, (err, stdout, stderr) => resolve({ ok: !err, out: `${stdout}${stderr}`.trim() })));

/** REDcode's settings as they count here, defaults and the workspace's included. */
function paths(context: vscode.ExtensionContext): Record<string, string> {
  const s = vscode.workspace.getConfiguration("redcode");
  return serverEnv({ bridgePath: s.get<string>("bridgePath", ""), gamePath: s.get<string>("gamePath", ""), dotnetRoot: s.get<string>("dotnetRoot", "") }, context.extensionPath);
}

export async function connectAssistant(context: vscode.ExtensionContext, log: vscode.OutputChannel): Promise<void> {
  const file = startIn(assistantDir());
  if (!fs.existsSync(serverIn(bundled(context)))) throw new Error("the MCP server is missing from this REDcode. Reinstall REDcode, then try again");
  type Pick = vscode.QuickPickItem & { action: "claude" | "copy" | "json" | "reveal" };
  const picks: Pick[] = [
    { label: "$(plug) Connect Claude Code", description: "claude mcp add redcode ...", detail: "Registers REDcode for every Claude Code session, replacing an older registration. The EDGE plugin for Claude Code has these tools already.", action: "claude" },
    { label: "$(terminal) Copy the Claude Code command", description: "to run it yourself", detail: "The same registration, as one line to paste in a terminal.", action: "copy" },
    { label: "$(json) Copy a JSON entry", description: "for other MCP clients", detail: "The server's entry for a client's MCP settings file.", action: "json" },
    { label: "$(file) Reveal the server file", description: file, detail: "Any MCP client can run it with Node 20 or later.", action: "reveal" },
  ];
  const placeHolder = editorChatSeesTools() ? "VS Code's own chat already sees REDcode's tools. For any other assistant, pick one below." : "Pick how to connect an assistant to REDcode's tools.";
  const picked = await vscode.window.showQuickPick(picks, { title: "REDcode: Connect an Assistant (MCP)", placeHolder });
  if (!picked) return;
  installServer(bundled(context), assistantDir());
  const told = tellServer(assistantDir(), paths(context));
  if (picked.action === "reveal") return void (await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(file)));

  const run = await runner();
  const entry: ServerEntry = { command: run.command, args: [file], env: run.env };
  const line = claudeLine(entry);
  if (picked.action === "json") {
    await vscode.env.clipboard.writeText(jsonEntry(entry));
    return void vscode.window.showInformationMessage("Copied the JSON entry for REDcode's server.");
  }
  if (picked.action === "copy") {
    await vscode.env.clipboard.writeText(line);
    return void vscode.window.showInformationMessage("Copied. Paste it in a terminal, then start a new Claude Code session.");
  }

  const added = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Connecting REDcode to Claude Code" }, async () => {
    let claude = "claude";
    if (!(await shell("claude --version")).ok) claude = claudeSpots().filter((p) => fs.existsSync(p)).map((p) => `"${p}"`)[0] ?? claude;
    await shell(`${claude} mcp remove --scope user redcode`);
    return shell(line.replace(/^claude/, () => claude));
  });
  log.appendLine(`Assistants: ${line}`);
  log.appendLine(`Assistants: ${added.out}`);
  if (added.ok && !told.REDCODE_GAME_PATH) return void vscode.window.showWarningMessage("REDcode is connected to Claude Code, but REDcode does not know your game folder yet. Run REDcode: Set Game Folder, then start a new Claude Code session.");
  if (added.ok) return void vscode.window.showInformationMessage("REDcode is connected to Claude Code. Start a new Claude Code session, in your project's folder, and ask it to find a game file.");
  const missing = /not recognized|not found|ENOENT/i.test(added.out);
  const go = await vscode.window.showWarningMessage(missing ? "REDcode: Claude Code's claude command isn't on the PATH. Copy the command and run it where Claude Code works?" : `REDcode: Claude Code did not take the server: ${added.out.split(/\r?\n/)[0]}`, "Copy the Command", "Show Log");
  if (go === "Copy the Command") await vscode.env.clipboard.writeText(line);
  else if (go) log.show();
}
