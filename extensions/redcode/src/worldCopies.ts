// REDcode: Find Every Copy (docs/design/sector-overlaps.md, W3): every sector of the game that places a mesh, from the
// world index, with the open project's own sectors in place of the game's. The list is a picker by sector; a pick opens
// the sector with its copies selected.
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { copyNames, findCopies, openWorldIndex, prepareCopies, worldIndexStatus, type CopiesFound, type SectorCopies, type SectorRef } from "../../../packages/world-view/src/host";
import type { BridgeClient } from "./bridgeClient";
import { worldIndexCommand } from "./worldIndexCommand";

/** What a page asks: a mesh, and the thing it was asked on (nearest first from there). */
export interface CopiesAsk {
  mesh: string;
  from?: { sector: string; entry: number; copy?: number };
}

export interface CopiesHost {
  log: vscode.OutputChannel;
  /** The open project's source/archive folder. */
  archiveRoot(): string | undefined;
  /** Opens a sector (a game path or a project's file) with these of its things selected. */
  openSector(target: string, select: (number | string)[]): Promise<void>;
}

const count = (n: number, word: string) => `${n.toLocaleString("en-GB")} ${n === 1 ? word : word === "copy" ? "copies" : `${word}s`}`;
const fileName = (p: string) => p.slice(Math.max(p.lastIndexOf("\\"), p.lastIndexOf("/")) + 1);
const metres = (m: number) => (m < 10 ? `${m.toFixed(1)} m away` : m < 1000 ? `${Math.round(m)} m away` : `${(m / 1000).toFixed(1)} km away`);
const KindWords: Record<string, string> = { alwaysloaded: "always loaded", always_loaded: "always loaded" };

/** More rows than this and the picker is slow to filter; the rest are counted in its last row. */
const MaxRows = 6000;

/** The project's own sectors: each stands in place of the game's of the same path. */
export function projectSectors(root: string | undefined): SectorRef[] {
  if (!root || !fs.existsSync(root)) return [];
  return (fs.readdirSync(root, { recursive: true }) as string[]).filter((f) => /\.streamingsector$/i.test(f)).map((f) => ({ path: f.split(/[\\/]/).join("\\").toLowerCase(), root }));
}

/** A sector's row in words: how many, what kind of sector, how far. */
export function describeCopies(s: SectorCopies, from?: string): string {
  const kind = s.kind ? `${KindWords[s.kind.toLowerCase()] ?? s.kind}${s.level !== undefined ? ` level ${s.level}` : ""}` : "";
  const here = from !== undefined && s.sector.toLowerCase() === from.toLowerCase();
  const proxies = s.things.every((t) => t.role === "proxy") ? "distance stand-ins" : "";
  // Phantom Liberty's folder repeats 715 of the base game's sector names.
  const ep1 = /\\ep1\\[^\\]+$/i.test(s.sector) ? "ep1" : "";
  return [count(s.count, "copy"), here ? "this sector" : s.distance !== undefined ? metres(s.distance) : "", kind, ep1, proxies, s.own ? "the project's sector" : ""].filter(Boolean).join(" · ");
}

export async function findCopiesCommand(bridge: BridgeClient, ask: CopiesAsk, host: CopiesHost): Promise<void> {
  const name = fileName(ask.mesh);
  const gameDir = (await bridge.info()).gameDir;
  if (!gameDir) {
    void vscode.window.showWarningMessage("No game is loaded: Set Game Folder first.");
    return;
  }
  const status = worldIndexStatus(gameDir);
  if (!fs.existsSync(status.file)) {
    if (status.building) {
      void vscode.window.showInformationMessage("The world index is being built. Find Every Copy answers once it is done.");
      return;
    }
    const pick = await vscode.window.showInformationMessage(
      "Find Every Copy looks in the world index, which this game does not have yet. REDcode builds it by reading every sector once (about half an hour, about 900 MB on disk, shared by every EDGE tool).",
      "Build World Index",
    );
    if (pick) await worldIndexCommand(bridge, false, host.log, true);
    return;
  }

  const t0 = Date.now();
  const found = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Find Every Copy" }, async (progress): Promise<CopiesFound> => {
    await prepareCopies(status, () => progress.report({ message: "making the index ready for it, once (about 10 seconds)" }));
    progress.report({ message: name });
    const index = openWorldIndex(gameDir, undefined, status);
    try {
      return await findCopies(bridge, { resource: ask.mesh, ...(index ? { index } : {}), own: projectSectors(host.archiveRoot()), ...(ask.from ? { from: ask.from } : {}) });
    } finally {
      index?.close();
    }
  });
  host.log.appendLine(`Find Every Copy: ${ask.mesh}: ${count(found.count, "copy")} in ${count(found.sectors.length, "sector")}, ${Date.now() - t0} ms (${found.read} of ${found.total} sectors in the index)`);
  for (const f of found.failed) host.log.appendLine(`Find Every Copy: could not read the project's ${f.sector}: ${f.why}; the game's stands in the answer`);

  // An index that is not whole says so with its answer, never "nothing here".
  const missing = status.state === "complete" ? "" : status.state === "stale" ? `the index is old: ${status.staleBecause}` : `only ${found.read.toLocaleString("en-GB")} of ${found.total.toLocaleString("en-GB")} sectors are in the index`;
  if (!found.sectors.length) {
    const text = missing
      ? `No copies of ${name} found, but ${missing}.`
      : `No sector places ${name} itself. An entity (a door, a character, a device) can still draw it: that is not in the world index.`;
    const pick = await vscode.window.showInformationMessage(text, ...(missing ? ["Build World Index"] : []));
    if (pick) await worldIndexCommand(bridge, status.state === "stale", host.log, true);
    return;
  }

  type Row = vscode.QuickPickItem & { s?: SectorCopies; build?: boolean };
  const copyPath: vscode.QuickInputButton = { iconPath: new vscode.ThemeIcon("copy"), tooltip: "Copy path" };
  const rows: Row[] = found.sectors.slice(0, MaxRows).map((s) => ({
    label: fileName(s.sector).replace(/\.streamingsector$/i, ""),
    description: describeCopies(s, ask.from?.sector),
    buttons: [copyPath],
    s,
  }));
  if (found.sectors.length > MaxRows) rows.push({ label: `$(ellipsis) ${count(found.sectors.length - MaxRows, "more sector")}`, description: "with fewer copies or farther away", alwaysShow: true });
  if (missing) rows.unshift({ label: "$(warning) Build World Index", description: missing, alwaysShow: true, build: true });

  const picker = vscode.window.createQuickPick<Row>();
  picker.title = `${name}: ${count(found.count, "copy")} in ${count(found.sectors.length, "sector")}`;
  picker.placeholder = "Filter the sectors; Enter opens one with its copies selected";
  picker.matchOnDescription = true;
  picker.items = rows;
  if (missing && rows[1]) picker.activeItems = [rows[1]];
  picker.onDidTriggerItemButton((e) => void vscode.env.clipboard.writeText(e.item.s?.sector ?? ""));
  picker.onDidAccept(() => {
    const row = picker.selectedItems[0];
    if (!row?.s && !row?.build) return;
    picker.hide();
    const root = row.s?.own ? host.archiveRoot() : undefined;
    const run = row.s ? host.openSector(root ? path.join(root, row.s.sector) : row.s.sector, copyNames(row.s)) : worldIndexCommand(bridge, status.state === "stale", host.log, true);
    run.catch((e: unknown) => void vscode.window.showErrorMessage(`REDcode: ${e instanceof Error ? e.message : String(e)}`));
  });
  picker.onDidHide(() => picker.dispose());
  picker.show();
}
