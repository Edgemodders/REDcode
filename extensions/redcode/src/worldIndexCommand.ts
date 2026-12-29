// REDcode: Build World Index and Rebuild World Index (docs/design/sector-overlaps.md, W1): the world index of
// @edgemodders/world-view, built through REDcode's own REDbridge with a progress notification and Cancel.
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import type { BridgeClient } from "./bridgeClient";
import { buildWorldIndex, WorldIndexBusyError, worldIndexStatus, type WorldIndexStatus } from "../../../packages/world-view/src/host";

const mb = (bytes: number) => `${Math.max(1, Math.round(bytes / 1048576)).toLocaleString("en-GB")} MB`;
const count = (n: number) => n.toLocaleString("en-GB");
const minutes = (ms: number) => (ms < 90_000 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.round(ms / 60_000)} min`);

let running = false;

function describe(s: WorldIndexStatus): string {
  return `${count(s.read)} of ${count(s.sectors)} sectors, ${count(s.things)} things, ${mb(s.bytes)}`;
}

let offered = false;

/**
 * The question when something first needs the index (docs/design/sector-overlaps.md, W2): once per window session,
 * and only when the index is not complete. Not Now keeps reading as it goes, and asks again in a later session.
 */
export async function offerWorldIndex(bridge: BridgeClient, log: vscode.OutputChannel, status: WorldIndexStatus): Promise<void> {
  if (offered || running || status.building || status.state === "complete") return;
  offered = true;
  const why =
    status.state === "stale"
      ? "The world index is for another game build. "
      : status.state === "partial"
        ? `The world index has ${count(status.read)} of ${count(status.sectors)} sectors. `
        : "";
  const pick = await vscode.window.showInformationMessage(
    `${why}Build the world index? REDcode reads every sector of the game once (about half an hour, about 900 MB on disk, shared by every EDGE tool) so overlaps and searches answer at once. Until then, Overlaps reads sectors as it goes.`,
    "Build",
    "Not Now",
  );
  if (pick === "Build") await worldIndexCommand(bridge, false, log, true);
}

/** Builds (or with rebuild, builds again from nothing) the world index for REDbridge's game. asked: the question was just answered. */
export async function worldIndexCommand(bridge: BridgeClient, rebuild: boolean, log: vscode.OutputChannel, asked = false): Promise<void> {
  if (running) {
    void vscode.window.showInformationMessage("The world index is being built in this window already.");
    return;
  }
  const gameDir = (await bridge.info()).gameDir;
  if (!gameDir) {
    void vscode.window.showWarningMessage("No game is loaded: Set Game Folder first.");
    return;
  }
  const status = worldIndexStatus(gameDir);
  if (status.building) {
    void vscode.window.showInformationMessage(`The world index is being built by ${status.building.by ?? "another program"} already (since ${new Date(status.building.since).toLocaleTimeString()}).`);
    return;
  }
  if (!rebuild && status.state === "complete") {
    const pick = await vscode.window.showInformationMessage(`The world index is complete: ${describe(status)}${status.failed ? `, ${count(status.failed)} could not be read` : ""}.`, "Rebuild", "Show Folder");
    if (pick === "Show Folder") await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(status.file));
    if (pick !== "Rebuild") return;
    rebuild = true;
  }
  if (rebuild && fs.existsSync(status.file)) {
    const yes = await vscode.window.showWarningMessage(
      "Rebuild the world index?",
      { modal: true, detail: `REDcode reads every sector of the game again, from nothing (about half an hour; about 900 MB on disk). The index now: ${describe(status)}.` },
      "Rebuild",
    );
    if (yes !== "Rebuild") return;
  } else if (!asked && (status.state === "none" || (status.state === "stale" && !fs.existsSync(status.file)))) {
    const yes = await vscode.window.showInformationMessage(
      "Build the world index?",
      {
        modal: true,
        detail:
          "REDcode reads every sector of the game once (about half an hour; about 900 MB on disk, kept for every EDGE tool to share) so overlaps and searches can answer at once. REDcode stays usable, though other REDbridge calls wait a moment between sectors. Cancel keeps what is read; Build World Index goes on from there.",
      },
      "Build",
    );
    if (yes !== "Build") return;
  }

  running = true;
  const started = Date.now();
  log.appendLine(`World index: ${rebuild ? "rebuilding" : "building"} ${status.file}`);
  let paceSum = 0;
  let paceN = 0;
  let read = 0;
  let result: Awaited<ReturnType<typeof buildWorldIndex>>;
  try {
    result = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: "World index", cancellable: true },
      async (progress, token) => {
        let shown = 0;
        return buildWorldIndex(bridge, {
          gameDir,
          rebuild,
          by: "REDcode",
          stopped: () => token.isCancellationRequested,
          onFailed: (sector, message) => log.appendLine(`World index: could not read ${sector}: ${message}`),
          onSector: (sector, ms) => {
            read++;
            paceSum += ms;
            paceN++;
            // REDbridge's pace, every thousand sectors: whether it keeps its speed over a whole build (W0's question).
            if (read % 1000 === 0) {
              log.appendLine(`World index: ${count(read)} read, ${Math.round(paceSum / paceN)} ms each over the last ${paceN}, at ${sector}`);
              paceSum = 0;
              paceN = 0;
            }
          },
          onProgress: (p) => {
            const at = p.total ? (p.done / p.total) * 100 : 0;
            const left = p.msLeft !== undefined ? `, about ${minutes(p.msLeft)} left` : "";
            progress.report({ message: `${count(p.done)} of ${count(p.total)} sectors${left}`, increment: at - shown });
            shown = at;
          },
        });
      },
    );
  } catch (e) {
    if (e instanceof WorldIndexBusyError) {
      void vscode.window.showInformationMessage(e.message);
      return;
    }
    throw e;
  } finally {
    running = false;
  }
  // Outside the build: a message may never be answered, and must not hold the next one.
  const took = minutes(Date.now() - started);
  log.appendLine(`World index: ${result.state}, ${describe(result)}, ${count(result.failed)} failed, ${count(result.readNow)} read in ${took}`);
  if (result.stopped) {
    void vscode.window.showInformationMessage(`World index stopped at ${count(result.read)} of ${count(result.sectors)} sectors. Build World Index goes on from there.`);
    return;
  }
  const failed = result.failed ? ` ${count(result.failed)} could not be read: they are named in the REDcode log.` : "";
  const actions = result.failed ? ["Show Log"] : [];
  const pick = await vscode.window.showInformationMessage(`World index built: ${count(result.sectors)} sectors, ${count(result.things)} things, ${mb(result.bytes)}, in ${took}.${failed}`, ...actions);
  if (pick === "Show Log") log.show(true);
  // An index for an older game build is of no more use to this game: offered for deletion, never deleted unasked.
  const old = worldIndexStatus(gameDir).other ?? status.other;
  if (old && fs.existsSync(old.file)) {
    const del = await vscode.window.showInformationMessage(`An index for another game build is still kept (${mb(old.bytes)}). Delete it?`, "Delete", "Keep");
    if (del === "Delete") fs.rmSync(path.dirname(old.file), { recursive: true, force: true });
  }
}
