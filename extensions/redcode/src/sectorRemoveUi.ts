// Remove in the sector view (src/sectorRemove.ts), for VS Code: where EDGEbuilder's command line is, the questions and
// the messages, and the files it opens or puts in the Recycle Bin.
import * as path from "node:path";
import * as vscode from "vscode";
import type { BridgeClient } from "./bridgeClient";
import { rednodeAppsDir } from "./rednodeService";
import { offerRemove, type Entry } from "./sectorRemove";
import type { SectorTools } from "./sectorTools";

const ScenesKey = "redcode.removals.scenes";
const HiddenKey = "redcode.removals.hidden";

export interface RemoveUiHost {
  log: vscode.OutputChannel;
  bridge: () => BridgeClient | undefined;
  /** The REDbridge REDcode runs. */
  bridgeExe: () => string | undefined;
  projectDir: () => string | undefined;
  /** The scenes open in EDGEbuilder in the running game, as far as it can be told without asking the player. */
  openScenes: () => Promise<string[]>;
  refresh: () => void;
}

const same = (a: string, b: string) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

export function registerRemove(context: vscode.ExtensionContext, tools: SectorTools, host: RemoveUiHost): { refresh(): void } {
  const gamePath = () => vscode.workspace.getConfiguration("redcode").get<string>("gamePath", "");
  const scenes = () => context.workspaceState.get<Record<string, string>>(ScenesKey, {});
  const keyOf = (dir: string) => path.resolve(dir).toLowerCase();
  const offer = offerRemove(tools.register(`${context.extension.id}-removals`, { name: "Removals" }), {
    cli: () => {
      const apps = gamePath() ? rednodeAppsDir(gamePath()) : undefined;
      // VS Code's own program is a Node too, so the modder needs none.
      return apps ? { file: path.join(apps, "edgebuilder", "cli.mjs"), node: process.execPath, env: { ELECTRON_RUN_AS_NODE: "1" } } : undefined;
    },
    bridge: () => ({ exe: host.bridgeExe(), game: gamePath() || undefined }),
    projectDir: host.projectDir,
    entries: async (sector, root) => {
      const bridge = host.bridge();
      if (!bridge?.running) throw new Error('The REDbridge process is not running. Run "REDcode: Restart REDbridge".');
      return (await bridge.request<{ items?: Entry[] }>("sector.nodes", { path: sector, ...(root ? { root } : {}) })).items ?? [];
    },
    chosen: (dir) => scenes()[keyOf(dir)],
    choose: (dir, file) => void context.workspaceState.update(ScenesKey, { ...scenes(), [keyOf(dir)]: file }),
    hidden: () => context.globalState.get<boolean>(HiddenKey, false),
    setHidden: (on) => void context.globalState.update(HiddenKey, on),
    pickScene: async (dir, list, now) => {
      const standard = path.join(dir, "source", "scenes", "removals.scene.json");
      type Item = vscode.QuickPickItem & { file?: string };
      const items: Item[] = [...new Map([standard, now, ...list].map((f) => [f.toLowerCase(), f])).values()].map((file) => ({
        label: path.basename(file).replace(/\.scene\.json$/i, ""),
        description: [same(file, now) ? "used now" : "", !list.some((x) => same(x, file)) && same(file, standard) ? "made when you remove something" : ""].filter((x) => x).join(", "),
        detail: same(path.dirname(file), path.dirname(standard)) ? undefined : file,
        file,
      }));
      const pick = await vscode.window.showQuickPick<Item>([...items, { label: "", kind: vscode.QuickPickItemKind.Separator }, { label: "Browse..." }], { title: "The EDGEbuilder scene that what you remove goes into", placeHolder: "A scene" });
      if (!pick) return undefined;
      if (pick.file) return pick.file;
      const files = await vscode.window.showOpenDialog({ title: "An EDGEbuilder scene", filters: { Scenes: ["json"] }, defaultUri: vscode.Uri.file(path.dirname(standard)) });
      return files?.[0]?.fsPath;
    },
    openInGame: async (scene) => (await host.openScenes().catch(() => [])).some((f) => same(f, scene)),
    busy: (title, run) =>
      Promise.resolve(
        vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `REDcode: ${title}`, cancellable: true }, (progress, token) => {
          const stop = new AbortController();
          token.onCancellationRequested(() => stop.abort());
          return run((text) => progress.report({ message: text }), stop.signal);
        }),
      ),
    tell: async (level, text, ...buttons) => {
      const show = level === "error" ? vscode.window.showErrorMessage : level === "warning" ? vscode.window.showWarningMessage : vscode.window.showInformationMessage;
      return show(`REDcode: ${text}`, ...buttons);
    },
    say: (text) => void vscode.window.setStatusBarMessage(`REDcode: ${text}.`, 8000),
    trash: async (files) => {
      for (const f of files) await vscode.workspace.fs.delete(vscode.Uri.file(f), { useTrash: true });
    },
    openFile: (file) => void vscode.commands.executeCommand("vscode.open", vscode.Uri.file(file)),
    packAndInstall: () => void vscode.commands.executeCommand("redcode.packAndInstall"),
    changed: host.refresh,
    log: (line) => host.log.appendLine(line),
  });
  context.subscriptions.push(offer);
  return offer;
}
