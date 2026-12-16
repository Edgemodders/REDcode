// Old sector copies (docs/design/sector-tools.md): a notice when the open project holds a game sector copied from
// another build of the game, and REDcode: Check Sector Copies, which shows what differs and, once the modder confirms,
// puts the game's current sector in its place. The old copy is kept in the project's .redcode/backup/sectors.
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vscode from "vscode";
import { closeTabsOn } from "./animMake";
import type { BridgeClient } from "./bridgeClient";
import { gameStamp } from "./exportCache";
import type { ProjectInfo } from "./project";
import { backupFor, compareCopies, differencesText, madeFromAnotherBuild, sectorThings, sectorsIn, type CopyDifferences, type SectorItem } from "./sectorCopies";

const StateKey = "redcode.sectorCopies";

/** What is known of a copy, for the file and game it was checked as. */
interface Known {
  stamp: string;
  old: boolean;
  /** Not Now: no notice again for this copy and this game build. */
  quiet?: boolean;
}

export interface SectorCopiesHost {
  log: vscode.OutputChannel;
  bridge: () => BridgeClient | undefined;
  project: () => ProjectInfo | undefined;
  /** After a copy was replaced: the Project view. */
  refresh: () => void;
}

export interface SectorCopies {
  /** Looks at the project's copies in the background and says when one is old. */
  watch(): void;
  /** REDcode: Check Sector Copies. */
  check(): Promise<void>;
}

const nameOf = (p: string) => p.slice(p.lastIndexOf("\\") + 1);
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const things = (n: number) => `${n.toLocaleString("en-GB")} ${n === 1 ? "thing" : "things"}`;

/** "158 worldCookedCollisionNode, 2 worldMeshNode": the differences by class, most first. */
function byClass(d: CopyDifferences): string {
  const n = new Map<string, number>();
  for (const t of d.onlyOwn.length >= d.onlyGame.length ? d.onlyOwn : d.onlyGame) {
    const type = t.label.split(" ")[0];
    n.set(type, (n.get(type) ?? 0) + 1);
  }
  const sorted = [...n].sort((a, b) => b[1] - a[1]);
  return sorted.slice(0, 4).map(([type, count]) => `${count.toLocaleString("en-GB")} ${type}`).join(", ") + (sorted.length > 4 ? ` and ${sorted.length - 4} more kinds` : "");
}

export function sectorCopies(context: vscode.ExtensionContext, host: SectorCopiesHost): SectorCopies {
  const archiveOf = (p: ProjectInfo) => path.join(p.dir, "source", "archive");

  /** The project's copies of the game's sectors that come from another build; each is read again only when it or the game changed. */
  const oldOnes = async (p: ProjectInfo, all: boolean): Promise<string[]> => {
    const bridge = host.bridge();
    if (!bridge?.running) throw new Error("REDbridge is not running");
    const game = (await bridge.info()).gameDir;
    if (!game) throw new Error("No game is loaded: Set Game Folder first");
    const build = gameStamp(game);
    const known = { ...context.globalState.get<Record<string, Known>>(StateKey, {}) };
    const root = archiveOf(p);
    const out: string[] = [];
    for (const sector of sectorsIn(root)) {
      const file = path.join(root, sector);
      const key = file.toLowerCase();
      const s = fs.statSync(file);
      const stamp = `${Math.round(s.mtimeMs)}|${s.size}|${build}`;
      let k = known[key];
      if (k?.stamp !== stamp) {
        const read = async (from: { root?: string }) => (await bridge.request<{ items: SectorItem[] }>("sector.nodes", { path: sector, ...from })).items ?? [];
        let gameItems: SectorItem[];
        try {
          gameItems = await read({});
        } catch {
          // The project's own sector (a bake), not a copy of the game's.
          continue;
        }
        try {
          k = { stamp, old: madeFromAnotherBuild(gameItems, await read({ root })) };
        } catch (e) {
          host.log.appendLine(`Sector copies: could not read ${file}: ${message(e)}`);
          continue;
        }
        known[key] = k;
        await context.globalState.update(StateKey, known);
        if (k.old) host.log.appendLine(`Sector copies: ${sector} in ${p.name} comes from another build of the game.`);
      }
      if (k.old && (all || !k.quiet)) out.push(sector);
    }
    return out;
  };

  const quiet = async (p: ProjectInfo, sectors: string[]): Promise<void> => {
    const known = { ...context.globalState.get<Record<string, Known>>(StateKey, {}) };
    for (const sector of sectors) {
      const key = path.join(archiveOf(p), sector).toLowerCase();
      if (known[key]) known[key] = { ...known[key], quiet: true };
    }
    await context.globalState.update(StateKey, known);
  };

  const differences = async (p: ProjectInfo, sector: string): Promise<CopyDifferences> => {
    const bridge = host.bridge();
    if (!bridge?.running) throw new Error("REDbridge is not running");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "redcode-sector-"));
    try {
      const game = path.join(dir, "game.json");
      const own = path.join(dir, "own.json");
      await bridge.toJson(sector, game);
      await bridge.fileToJson(path.join(archiveOf(p), sector), own);
      const read = (f: string) => sectorThings(JSON.parse(fs.readFileSync(f, "utf8")));
      return compareCopies(read(game), read(own));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };

  /** Puts the game's sector in the copy's place, the copy kept first. Returns where it is kept. */
  const replace = async (p: ProjectInfo, sector: string): Promise<string> => {
    const bridge = host.bridge();
    if (!bridge?.running) throw new Error("REDbridge is not running");
    const file = path.join(archiveOf(p), sector);
    if (!(await closeTabsOn(file))) throw new Error(`${nameOf(sector)} is open with unsaved changes: save or close it first`);
    // The game's sector is read before the copy is touched, so a failure leaves the project as it was.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "redcode-sector-"));
    try {
      const fresh = path.join(dir, nameOf(sector));
      await bridge.extract(sector, fresh);
      if (!fs.existsSync(fresh) || fs.statSync(fresh).size === 0) throw new Error(`REDbridge wrote no ${nameOf(sector)}`);
      const kept = backupFor(p.dir, file);
      fs.mkdirSync(path.dirname(kept), { recursive: true });
      fs.copyFileSync(file, kept, fs.constants.COPYFILE_EXCL);
      fs.copyFileSync(fresh, file);
      host.log.appendLine(`Sector copies: ${file} is now the game's current sector; the old copy is kept as ${kept}.`);
      return kept;
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };

  /** One old copy: what differs, the question, the update. False stops the rest. */
  const review = async (p: ProjectInfo, sector: string, left: number): Promise<boolean> => {
    const name = nameOf(sector);
    const d = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `REDcode: comparing ${name} with the game's` }, () => differences(p, sector));
    const clean = d.onlyOwn.length === 0;
    // A fact that helps to choose: no save since the file was made here. A clone or an unpacked zip looks the same, so
    // it is said as what it is, not as "you changed nothing".
    const s = fs.statSync(path.join(archiveOf(p), sector));
    const unsaved = Math.abs(s.mtimeMs - s.birthtimeMs) < 60_000 ? ` The file has not been saved since it was put in this folder on ${s.birthtime.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.` : "";
    const more = left > 0 ? `\n\n${left} more old ${left === 1 ? "copy" : "copies"} after this one.` : "";
    const detail = clean
      ? `${p.name}'s copy comes from another version of the game, where ${things(d.moved)} had other entry numbers. It holds nothing the game's sector lacks, so nothing of yours is lost.\n\nThe old copy is kept in the project's .redcode\\backup\\sectors folder.${more}`
      : `${p.name}'s copy comes from another version of the game, where ${things(d.moved)} had other entry numbers.\n\n` +
        `${things(d.onlyOwn.length)} in it ${d.onlyOwn.length === 1 ? "is" : "are"} not the same in the game's: ${byClass(d)}. Those can be your edits, or changes the game update made: REDcode cannot tell which.${unsaved} Updating takes the game's version of them all, so edits of yours would have to be made again.\n\n` +
        `The old copy is kept in the project's .redcode\\backup\\sectors folder.${more}`;
    const update = clean ? "Update" : "Update Anyway";
    const pick = await vscode.window.showWarningMessage(`Update ${name} to the game's current sector?`, { modal: true, detail }, update, ...(clean ? [] : ["Show Differences"]), ...(left > 0 ? ["Skip This One"] : []));
    if (pick === "Skip This One") return true;
    if (pick === "Show Differences") {
      const doc = await vscode.workspace.openTextDocument({ content: differencesText(sector, p.name, d), language: "plaintext" });
      await vscode.window.showTextDocument(doc, { preview: true });
      void vscode.window.showInformationMessage(`REDcode: nothing was changed. Run REDcode: Check Sector Copies again to update ${name}.`);
      return false;
    }
    if (pick !== update) return false;
    const kept = await replace(p, sector);
    host.refresh();
    if (left > 0) {
      vscode.window.setStatusBarMessage(`REDcode: ${name} is the game's current sector now.`, 6000);
      return true;
    }
    const next = await vscode.window.showInformationMessage(
      `REDcode: ${name} in ${p.name} is the game's current sector now. If the mod is in the game, pack it again. The game then reads the new sector once V has been far away and comes back, or after a restart.`,
      "Pack and Install",
      "Show the Old Copy",
    );
    if (next === "Pack and Install") await vscode.commands.executeCommand("redcode.packAndInstall");
    else if (next === "Show the Old Copy") await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(kept));
    return true;
  };

  const reviewAll = async (p: ProjectInfo, sectors: string[]): Promise<void> => {
    for (let i = 0; i < sectors.length; i++) if (!(await review(p, sectors[i], sectors.length - 1 - i))) return;
  };

  let watching = false;
  let again = false;
  const watch = (): void => {
    if (watching) {
      again = true;
      return;
    }
    const p = host.project();
    if (!p || !host.bridge()?.running || !sectorsIn(archiveOf(p)).length) return;
    watching = true;
    void (async () => {
      try {
        const old = await oldOnes(p, false);
        if (!old.length || host.project()?.dir !== p.dir) return;
        const what = old.length === 1 ? `${nameOf(old[0])} in ${p.name} was` : `${old.length} sectors in ${p.name} were`;
        const pick = await vscode.window.showWarningMessage(
          `REDcode: ${what} copied from another version of the game. With ${old.length === 1 ? "it" : "them"} in your mod, the game can hide things that should show there, or show ones that should not.`,
          "Review and Update...",
          "Not Now",
        );
        if (pick === "Not Now") await quiet(p, old);
        else if (pick) await reviewAll(p, old);
      } catch (e) {
        host.log.appendLine(`Sector copies: ${message(e)}`);
      } finally {
        watching = false;
        if (again) {
          again = false;
          watch();
        }
      }
    })();
  };

  const check = async (): Promise<void> => {
    const p = host.project();
    if (!p) {
      void vscode.window.showWarningMessage("REDcode: open a project first. Check Sector Copies looks at the game sectors copied into it.");
      return;
    }
    try {
      const count = sectorsIn(archiveOf(p)).length;
      const old = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `REDcode: checking ${count} ${count === 1 ? "sector" : "sectors"} in ${p.name}` }, () => oldOnes(p, true));
      if (!old.length) {
        void vscode.window.showInformationMessage(count ? `REDcode: no sector in ${p.name} was copied from another version of the game.` : `REDcode: ${p.name} has no sectors.`);
        return;
      }
      await reviewAll(p, old);
    } catch (e) {
      host.log.appendLine(`Sector copies: ${message(e)}`);
      void vscode.window.showErrorMessage(`REDcode: Check Sector Copies: ${message(e)}`);
    }
  };

  return { watch, check };
}
