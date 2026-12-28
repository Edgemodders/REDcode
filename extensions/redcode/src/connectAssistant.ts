// "Connect an Assistant (MCP)..." on the Project view's "..." menu (the owner, 2026-12-19, for every EDGE tool with an MCP
// server; the menu follows EDGEfx's): a Connect row for each assistant found on the PC, Claude Code and Codex through their own
// commands, the apps by an entry in their own settings file, then a row to copy that command or entry, a JSON entry for any
// other client, and the server file. Which are found and what connecting does is connect.ts. Nothing is connected before the modder picks it here.

import { exec, execFile } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vscode from "vscode";
import { assistantDir, installServer, jsonEntry, serverEnv, serverIn, startIn, tellServer } from "./assistant";
import { addLine, connect, findAssistants, stateOf, titled, withCommands, type Assistant, type Run } from "./connect";

const bundled = (context: vscode.ExtensionContext) => path.join(context.extensionPath, "dist", "mcp");
/** Whether an app's settings file can take an entry: none yet, empty, or plain JSON, as connect.ts reads it. */
const plainJson = (file: string): boolean => {
  try {
    const text = fs.readFileSync(file, "utf8");
    const json = text.trim() ? JSON.parse(text) : {};
    return !!json && typeof json === "object" && !Array.isArray(json);
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "ENOENT";
  }
};
const words = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * The copy an assistant runs, when there is one, is brought up to date at each start, and told of the REDbridge, the game
 * folder and the .NET again whenever REDcode uses others (Update REDbridge, Set Game Folder). A development window (F5)
 * leaves it alone: it is the one the modder's assistants run, and only a pick in the menu puts a development build there.
 */
export function refreshAssistantServer(context: vscode.ExtensionContext, log: vscode.OutputChannel): void {
  if (context.extensionMode === vscode.ExtensionMode.Development) return;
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
const shell: Run = (line, cwd) =>
  new Promise((resolve) => exec(line, { windowsHide: true, timeout: 60000, ...(cwd ? { cwd } : {}) }, (err, stdout, stderr) => resolve({ ok: !err, out: `${stdout}${stderr}`.trim() })));

/** REDcode's settings as they count here, defaults and the workspace's included. */
function paths(context: vscode.ExtensionContext): Record<string, string> {
  const s = vscode.workspace.getConfiguration("redcode");
  return serverEnv({ bridgePath: s.get<string>("bridgePath", ""), gamePath: s.get<string>("gamePath", ""), dotnetRoot: s.get<string>("dotnetRoot", "") }, context.extensionPath);
}

/** REDCODE_CONNECT_HOME points it at a scratch home folder, for tests. */
export async function connectAssistant(context: vscode.ExtensionContext, log: vscode.OutputChannel): Promise<void> {
  const file = startIn(assistantDir());
  if (!fs.existsSync(serverIn(bundled(context)))) throw new Error("the MCP server is missing from this REDcode. Reinstall REDcode, then try again");
  const home = process.env.REDCODE_CONNECT_HOME || os.homedir();
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const run = await withCommands(home, shell);
  const [node, found] = await Promise.all([runner(), findAssistants(home, run, folder)]);

  type Pick = vscode.QuickPickItem & { action: "connect" | "copy" | "json" | "reveal"; who?: Assistant };
  // A row's detail is read as markdown in its tooltip, which drops a backslash before a dot: paths there have forward slashes.
  const shown = (p: string) => p.replace(/\\/g, "/");
  const detailOf = (a: Assistant) =>
    a.connected.plugin && (a.connected.user || a.connected.here)
      ? "Every tool runs twice. Pick it for the line that removes REDcode's own entry, leaving the plugin's."
      : a.connected.plugin
        ? `Nothing to do: the plugin brings REDcode's tools to ${a.name}. A second registration would run every tool twice.`
        : a.config
          ? !plainJson(a.config)
            ? `REDcode cannot write into ${shown(a.config)}: it is not plain JSON, perhaps for its comments. Pick Copy the ${a.name} entry and add it there yourself.`
            : `Writes REDcode's entry into ${shown(a.config)}, after keeping a copy of the file beside it. Every other entry stays.`
          : `Registers REDcode for every ${a.name} session, replacing an older registration. Then start a new ${a.name} session, in your project's folder.`;
  const picks: Pick[] = [
    ...found.map((a): Pick => ({ label: `$(plug) Connect ${a.name}`, description: stateOf(a), detail: detailOf(a), action: "connect", who: a })),
    ...found.filter((a) => !a.connected.plugin).map(
      (a): Pick =>
        a.config
          ? { label: `$(json) Copy the ${a.name} entry`, description: "to add it yourself", detail: `The same entry, to paste into ${path.basename(a.config)}.`, action: "copy", who: a }
          : { label: `$(terminal) Copy the ${a.name} command`, description: "to run it yourself", detail: "The same registration, as one line to paste in a terminal.", action: "copy", who: a },
    ),
    { label: "$(json) Copy a JSON entry", description: "for other MCP clients", detail: "The server's entry for a client's MCP settings file.", action: "json" },
    { label: "$(file) Reveal the server file", description: shown(file), detail: "Any MCP client can run it with Node 20 or later.", action: "reveal" },
  ];
  const placeHolder = editorChatSeesTools() ? "VS Code's own chat already sees REDcode's tools. For any other assistant, pick one below." : "Pick how to connect an assistant to REDcode's tools.";
  const picked = await vscode.window.showQuickPick(picks, { title: "REDcode: Connect an Assistant (MCP)", placeHolder });
  if (!picked) return;
  const a = picked.who;

  if (picked.action === "connect" && a?.connected.plugin) {
    const { said, copy } = await connect(a, run, node, file, folder);
    log.appendLine(`Assistants: ${said}`);
    if (!copy) return void vscode.window.showInformationMessage(said);
    // Connected twice: the modder's own entry is theirs to remove, so the lines are only copied.
    if ((await vscode.window.showWarningMessage(titled(said), "Copy the Remove Command")) === "Copy the Remove Command") await vscode.env.clipboard.writeText(copy);
    return;
  }

  installServer(bundled(context), assistantDir());
  const told = tellServer(assistantDir(), paths(context));
  if (picked.action === "reveal") return void (await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(file)));
  const nodeNote = node.command === process.execPath ? " It runs with VS Code's own Node, since Node 20 or later isn't on the PATH: connect again if VS Code moves." : "";
  if (picked.action === "json" || !a) {
    await vscode.env.clipboard.writeText(jsonEntry({ command: node.command, args: [file], env: node.env }));
    return void vscode.window.showInformationMessage(`Copied the JSON entry for REDcode's server.${nodeNote}`);
  }
  const line = addLine(a.id, node, file);
  log.appendLine(a.config ? `Assistants: REDcode's entry for ${a.config}` : `Assistants: ${line}`);
  if (picked.action === "copy") {
    await vscode.env.clipboard.writeText(line);
    return void vscode.window.showInformationMessage(a.config ? `Copied. Add it to ${a.config}, then start ${a.name} again.${nodeNote}` : `Copied. Paste it in a terminal, then start a new ${a.name} session.${nodeNote}`);
  }

  const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Connecting REDcode to ${a.name}` }, () => connect(a, run, node, file, folder));
  if (result.removed.length) log.appendLine(`Assistants: removed REDcode's earlier registration with ${a.name} (${result.removed.join(", ")})`);
  log.appendLine(`Assistants: ${result.said}`);
  if (result.ok && !told.REDCODE_GAME_PATH) return void vscode.window.showWarningMessage(`${result.said} But REDcode does not know your game folder yet: run REDcode: Set Game Folder first.${nodeNote}`);
  if (result.ok) return void vscode.window.showInformationMessage(`${result.said}${nodeNote}`);
  const copyIt = a.config ? "Copy the Entry" : "Copy the Command";
  const go = await vscode.window.showWarningMessage(titled(result.said), copyIt, "Show Log");
  if (go === copyIt) await vscode.env.clipboard.writeText(result.copy ?? line);
  else if (go) log.show();
}
