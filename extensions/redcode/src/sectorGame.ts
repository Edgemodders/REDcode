// The sector view and the game, both ways (docs/design/sector-layers.md L4, docs/design/sector-tools.md L1):
// - the game opens a sector in REDcode: the redcode REDnode package's openSector writes open-request.json,
//   and the window that takes it opens the sector at the entry;
// - REDcode: Open Sector Here: V's place from the package, the sector V stands in, the nearest thing;
// - Show in Game: EDGEbuilder's focus (and select, as things are picked) through REDnode's editor channel, which
//   needs only the player's Allow in the game, or its MCP server when that is on (REDcode issue #55);
// - EDGEbuilder offered once, when a sector opens and REDnode's game has no EDGEbuilder.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import type { BridgeClient } from "./bridgeClient";
import { callRednodeTool, callServiceThroughChannel, readEditorChannel, readRednodeMcp, rednodeHint, type ChannelMiss, type ToolResult } from "./hotSwap";
import { rednodeAppsDir, requestPlace, watchOpenRequests, type OpenRequest } from "./rednodeService";
import { entryInCopy, sectorHere } from "./sectorHere";

/** EDGEbuilder's Nexus Mods page. */
export const EdgebuilderNexus = "https://www.nexusmods.com/cyberpunk2077/mods/36627";

/** The sector view's link to the game, for the CR2W editor. */
export interface SectorGame {
  /** Show in Game: EDGEbuilder's camera to the entry ("focus"), or only its Sector drawer on it ("select", quiet). */
  /** root: the source/archive the view reads the sector from, when it is a project's copy and not the game's. */
  show(sector: string, entry: number, how: "focus" | "select", root?: string): Promise<void>;
  /** A sector opened in the sector view: offers EDGEbuilder once, when the game's REDnode has none. */
  opened(): void;
  /**
   * The scene files open in EDGEbuilder in the running game. Quiet: over REDnode's MCP server, or its editor channel
   * once the player has allowed REDcode there; none when neither can say.
   */
  openScenes(): Promise<string[]>;
}

export interface SectorGameHost {
  log: vscode.OutputChannel;
  bridge: () => BridgeClient | undefined;
  /** The open project's folder, or undefined. */
  projectDir: () => string | undefined;
  /** REDcodeApi.openSector. */
  openSector: (target: string, options?: { select?: number }) => Promise<void>;
}

const name = (p: string) => p.slice(p.lastIndexOf("\\") + 1);

export function registerSectorGame(context: vscode.ExtensionContext, host: SectorGameHost): SectorGame {
  /** The project's copy of a game file when it has one, else the game path. */
  const ownOrGame = (gamePath: string): string => {
    const dir = host.projectDir();
    const own = dir ? path.join(dir, "source", "archive", ...gamePath.split(/[\\/]/)) : undefined;
    return own && fs.existsSync(own) ? own : gamePath;
  };

  /** The open project's source/archive when it has its own copy of the sector: the one EDGEbuilder reads. */
  const ownRoot = (gamePath: string): string | undefined => {
    const dir = host.projectDir();
    return dir && ownOrGame(gamePath) !== gamePath ? path.join(dir, "source", "archive") : undefined;
  };
  /** The last sector's entries in the two copies compared, by root. */
  let copies: { key: string; lists: Map<string, Promise<unknown>> } = { key: "", lists: new Map() };
  const sameFolder = (a?: string, b?: string) => (a ? path.resolve(a).toLowerCase() : "") === (b ? path.resolve(b).toLowerCase() : "");
  /**
   * An entry's number in the copy the project has, from the copy a view shows (root: its source/archive, none the
   * game's): a game update can have reordered the game's since. Undefined when that copy has no such thing.
   */
  const entryInOwn = async (sector: string, entry: number, root?: string): Promise<number | undefined> => {
    const own = ownRoot(sector);
    const bridge = host.bridge();
    if (sameFolder(own, root) || !bridge?.running) return entry;
    // Each pick asks, so the two lists are kept while the sector and its copies stay the same.
    const saved = (r?: string) => (r ? fs.statSync(path.join(r, ...sector.split(/[\\/]/))).mtimeMs : 0);
    const key = [sector, root, saved(root), own, saved(own)].join("|").toLowerCase();
    if (copies.key !== key) copies = { key, lists: new Map() };
    const { lists } = copies;
    const read = (method: string, params: Record<string, unknown>) => {
      const which = String(params.root ?? "");
      let list = lists.get(which);
      if (!list) {
        list = bridge.request(method, params);
        lists.set(which, list);
        list.catch(() => lists.delete(which));
      }
      return list;
    };
    const there = await entryInCopy(read, sector, root, own, entry);
    if (there !== entry) host.log.appendLine(`${name(sector)}: #${entry} ${root ? "of that copy" : "of the game's"} is ${there === undefined ? "not in" : `#${there} in`} ${own ? "the project's copy" : "the game's"}.`);
    return there;
  };

  // ---- the game opens a sector here ----
  const fromGame = (r: OpenRequest): void => {
    const target = ownOrGame(r.sector);
    host.log.appendLine(`The game asked to open ${r.sector}${r.entry !== undefined ? ` at entry ${r.entry}` : ""}${target !== r.sector ? ": the project's copy" : ""}.`);
    host.openSector(target, r.entry !== undefined ? { select: r.entry } : undefined).then(
      () => void vscode.window.setStatusBarMessage(`REDcode: the game opened ${name(r.sector)}${r.entry !== undefined ? ` at #${r.entry}` : ""}.`, 6000),
      (e: unknown) => void vscode.window.showErrorMessage(`REDcode: the game asked to open ${name(r.sector)}, which failed: ${e instanceof Error ? e.message : String(e)}`),
    );
  };
  context.subscriptions.push(watchOpenRequests(fromGame, { focused: () => vscode.window.state.focused, hasProject: () => !!host.projectDir() }));

  // ---- REDcode: Open Sector Here ----
  context.subscriptions.push(
    vscode.commands.registerCommand("redcode.openSectorHere", async () => {
      const bridge = host.bridge();
      if (!bridge?.running) {
        void vscode.window.showErrorMessage('REDcode: the REDbridge process is not running, and it finds the sector. Run "REDcode: Restart REDbridge".');
        return;
      }
      try {
        const found = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "REDcode" }, async (progress) => {
          progress.report({ message: "asking the game where V is" });
          const place = await requestPlace();
          if (!place) return undefined;
          progress.report({ message: "finding the sector V stands in" });
          return sectorHere((method, params) => bridge.request(method, params), place.position);
        });
        if (!found) {
          const pick = await vscode.window.showWarningMessage(
            "REDcode: the game did not say where V is. Open Sector Here needs the game running with REDnode, a save loaded, and REDcode's REDnode package 0.4.0, which REDcode puts in the game when its game folder is set.",
            "Run Game",
          );
          if (pick) await vscode.commands.executeCommand("redcode.runGame");
          return;
        }
        host.log.appendLine(`Open Sector Here: ${found.sector} (${found.kind})${found.entry !== undefined ? `, entry ${found.entry} ${found.distance?.toFixed(1)} m from V` : ""}.`);
        // Found in the game's sector, opened in the project's copy when it has one: the thing's number there.
        const entry = found.entry === undefined ? undefined : await entryInOwn(found.sector, found.entry);
        await host.openSector(ownOrGame(found.sector), entry !== undefined ? { select: entry } : undefined);
      } catch (e) {
        void vscode.window.showErrorMessage(`REDcode: Open Sector Here: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
  );

  // ---- Show in Game, through EDGEbuilder ----
  /** select is quiet: after it finds nothing to talk to, it waits a while before trying again. */
  let quietUntil = 0;
  const notInGame = async (why: string): Promise<void> => {
    const pick = await vscode.window.showWarningMessage(why, "Get EDGEbuilder");
    if (pick) await vscode.env.openExternal(vscode.Uri.parse(EdgebuilderNexus));
  };
  /** EDGEbuilder's package is in the game's REDnode apps folder, whether it is open or not. */
  const edgebuilderInstalled = (): boolean => {
    const gamePath = vscode.workspace.getConfiguration("redcode").get<string>("gamePath", "");
    const apps = gamePath ? rednodeAppsDir(gamePath) : undefined;
    return !!apps && fs.existsSync(path.join(apps, "edgebuilder", "rednode-app.json"));
  };
  type Shown = ToolResult | Extract<ChannelMiss, { kind: "denied" }>;
  // MCP leaves out a closed package's tools; the editor channel says that it is off, not running or not installed.
  const missing = (r: Shown): boolean => r.kind === "refused" && /not found|not in the game|is not running|is off: |^No package /i.test(r.why);
  /** The REDnode process whose player allowed REDcode to call EDGEbuilder; an Allow lasts as long as it runs. */
  let allowedPid = 0;
  /**
   * EDGEbuilder's focus or select. The editor channel first: its first call asks the player in the game, so only
   * Show in Game, which the modder pressed, may make it. A pick goes that way once it is allowed, else over MCP.
   */
  const callEdgebuilder = async (how: "focus" | "select", args: { sector: string; entry: number }): Promise<Shown> => {
    const channel = readEditorChannel();
    if (channel && (how === "focus" || allowedPid === channel.pid)) {
      const call = callServiceThroughChannel(channel, "edgebuilder", how, [args]);
      let done = false;
      const settled = call.finally(() => (done = true));
      if (how === "focus") {
        setTimeout(() => {
          if (!done) void vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "REDcode: waiting for the game." }, (progress) => {
            progress.report({ message: "If it asks, press F10 there and allow REDcode." });
            return settled;
          });
        }, 2500);
      }
      const r = await settled;
      if (r.kind === "answer") allowedPid = channel.pid;
      if (r.kind !== "unavailable") return r;
      host.log.appendLine(`Show in Game: REDnode ${channel.version} did not take the call through its editor channel (${r.why}).`);
    }
    const mcp = readRednodeMcp();
    if (!mcp.token || !mcp.enabled) {
      if (channel) return { kind: "refused", why: `REDnode ${channel.version} is too old for it. Update REDnode, or switch on MCP server in its launcher's Settings drawer (F10 shows the launcher).` };
      return { kind: "unreachable", why: "REDnode's MCP server is off" };
    }
    return callRednodeTool({ port: mcp.port, token: mcp.token }, `edgebuilder__${how}`, args);
  };
  /**
   * Installed but closed: REDnode lists a package's tools only while it runs, so the call says "not found" (the owner,
   * 2026-12-16, told that EDGEbuilder was not in the game). Offers to open it, then asks again until it answers.
   */
  const openAndAsk = async (ask: () => Promise<Shown>, at: { port: number; token: string } | undefined): Promise<Shown | undefined> => {
    // Only REDnode's MCP server can open a package, so with it off the player opens EDGEbuilder.
    if (!at) {
      void vscode.window.showWarningMessage("REDcode: open EDGEbuilder in the game (F10, then its icon in the launcher), then press Show in Game again.");
      return undefined;
    }
    const pick = await vscode.window.showWarningMessage("Open EDGEbuilder in the game to show objects from REDcode.", "Open EDGEbuilder");
    if (!pick) return undefined;
    return vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "REDcode: opening EDGEbuilder in the game" }, async () => {
      const open = await callRednodeTool(at, "apps", { action: "open", id: "edgebuilder" });
      if (open.kind !== "answer") return open;
      let r = await ask();
      for (let i = 0; i < 20 && missing(r); i++) {
        await new Promise((done) => setTimeout(done, 1000));
        r = await ask();
      }
      return r;
    });
  };
  const startGame = async (): Promise<void> => {
    const pick = await vscode.window.showWarningMessage("Start the game with REDnode to show objects from REDcode.", "Run Game");
    if (pick) await vscode.commands.executeCommand("redcode.runGame");
  };
  const show = async (sector: string, picked: number, how: "focus" | "select", root?: string): Promise<void> => {
    if (how === "select" && Date.now() < quietUntil) return;
    const mcp = readRednodeMcp();
    const overMcp = mcp.installed && !!mcp.token && mcp.enabled;
    const channel = readEditorChannel();
    if (!overMcp && !channel) {
      quietUntil = Date.now() + 60_000;
      if (how === "select") return;
      if (!mcp.installed) return notInGame("Install REDnode and EDGEbuilder in the game to show objects from REDcode.");
      if (mcp.token) return startGame();
      void vscode.window.showWarningMessage(`REDcode: ${rednodeHint(mcp) || "REDnode's MCP server is not ready."}`.replace("so Pack and Play can swap through it", "so Show in Game can reach EDGEbuilder"));
      return;
    }
    // Quiet, and not allowed yet through the channel: nothing to ask.
    if (how === "select" && !overMcp && allowedPid !== channel?.pid) return;
    const at = overMcp && mcp.token ? { port: mcp.port, token: mcp.token } : undefined;
    const entry = await entryInOwn(sector, picked, root).catch((e: unknown) => {
      host.log.appendLine(`Show in Game: could not compare the copies of ${name(sector)}: ${e instanceof Error ? e.message : String(e)}`);
      return picked;
    });
    if (entry === undefined) {
      if (how === "focus") void vscode.window.showWarningMessage(`REDcode: #${picked} is not in your project's copy of ${name(sector)}, which EDGEbuilder shows in place of the game's. Open the project's copy to pick things from it.`);
      return;
    }
    const ask = () => callEdgebuilder(how, { sector, entry });
    let r: Shown = await ask();
    if (how === "focus" && missing(r) && edgebuilderInstalled()) {
      const again = await openAndAsk(ask, at);
      if (!again) return;
      r = again;
      if (missing(r)) {
        void vscode.window.showWarningMessage("REDcode: EDGEbuilder did not answer. Look at it in the game, and check that its tools are on in REDnode's Tools Manager, then Show in Game again.");
        return;
      }
    }
    if (r.kind === "answer") quietUntil = 0;
    if (r.kind !== "answer") quietUntil = Date.now() + 30_000;
    if (how === "select") {
      if (r.kind === "answer") void vscode.window.setStatusBarMessage(`REDcode: EDGEbuilder picked ${name(sector)} #${entry} in the game.`, 3000);
      return;
    }
    switch (r.kind) {
      case "unreachable":
        return startGame();
      case "denied":
        void vscode.window.showWarningMessage(`REDcode: ${r.why.replace(/[.]?$/, ".")}`);
        return;
      case "unauthorized":
        void vscode.window.showWarningMessage(`REDcode: ${rednodeHint(mcp, { kind: "unauthorized" }).replace("then press Pack and Play again", "then Show in Game again")}`);
        return;
      case "refused":
        if (missing(r)) return notInGame("Install EDGEbuilder in the game to show objects from REDcode.");
        void vscode.window.showWarningMessage(`REDcode: EDGEbuilder did not show it: ${r.why}`);
        return;
      case "answer": {
        const a = (r.value ?? {}) as { focused?: boolean; streamed?: boolean; why?: string };
        if (a.focused === false) void vscode.window.showWarningMessage(`REDcode: EDGEbuilder did not show it: ${a.why ?? "no reason given"}`);
        else void vscode.window.setStatusBarMessage(`REDcode: EDGEbuilder's camera is at ${name(sector)} #${entry}${a.streamed === false ? ", not streamed in yet: it shows once the game loads it" : ""}.`, 6000);
      }
    }
  };

  // ---- EDGEbuilder offered once (Sector Tools, decision 3) ----
  const OfferedKey = "redcode.edgebuilderOffered";
  const opened = (): void => {
    if (context.globalState.get<boolean>(OfferedKey)) return;
    const gamePath = vscode.workspace.getConfiguration("redcode").get<string>("gamePath", "");
    if (!gamePath || !rednodeAppsDir(gamePath) || edgebuilderInstalled()) return;
    void context.globalState.update(OfferedKey, true);
    void vscode.window
      .showInformationMessage("REDcode: EDGEbuilder, in the game, shows a sector's things in the world, and the sector view's Show in Game flies its camera to one. It is not in the game yet.", "Get EDGEbuilder")
      .then((pick) => {
        if (pick) void vscode.env.openExternal(vscode.Uri.parse(EdgebuilderNexus));
      });
  };

  const openScenes = async (): Promise<string[]> => {
    const channel = readEditorChannel();
    const mcp = readRednodeMcp();
    let r: ToolResult | ChannelMiss | undefined;
    if (channel && allowedPid === channel.pid) r = await callServiceThroughChannel(channel, "edgebuilder", "scenes", [], 5000);
    else if (mcp.installed && mcp.token && mcp.enabled) r = await callRednodeTool({ port: mcp.port, token: mcp.token }, "edgebuilder__scenes", {}, 5000);
    const list = r?.kind === "answer" && Array.isArray(r.value) ? (r.value as { file?: unknown; open?: unknown }[]) : [];
    return list.flatMap((s) => (s?.open === true && typeof s.file === "string" ? [s.file] : []));
  };

  return { show, opened, openScenes };
}
