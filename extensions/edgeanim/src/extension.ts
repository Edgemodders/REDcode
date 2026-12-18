// EDGEanim (docs/design/edgeanim-extension.md, E1): an icon, a Desk that starts an animation from words, and the open
// project's made clips. The animation editor is REDcode's; this extension starts the work and opens it there.

import * as path from "node:path";
import * as vscode from "vscode";
import { clipOfFile, clipRows, type ClipRow } from "./clips";
import { Desk } from "./desk";
import { redcode, type RedcodeApi } from "./redcode";

const Wiki = "https://edgemodders.ai/wiki/redcode/animations.html";
const set = (...p: string[]) => p.join("\\");

/** A few of the game's animations worth a look, for someone who has never opened one: game paths and clip names only. */
const GameClips: { label: string; description: string; file: string; clip: string }[] = [
  { label: "A man looks around", description: "a street idle", file: set("base", "animations", "npc", "generic_characters", "male_average", "interactive_scene", "generic_male_average__stand__2h_on_sides__01.anims"), clip: "stand__2h_on_sides__01__look_around__01" },
  { label: "Facepalm", description: "a gesture", file: set("base", "animations", "npc", "generic_characters", "male_average", "interactive_scene", "generic_male_average__stand__2h_on_sides__01.anims"), clip: "stand__2h_on_sides__01__facepalm__broad__01" },
  { label: "A woman stands and waits", description: "a street idle", file: set("base", "animations", "npc", "generic_characters", "female_average", "interactive_scene", "generic_female_average__stand__2h_on_sides__02.anims"), clip: "stand__2h_on_sides__02" },
  { label: "V waves", description: "V's own body", file: set("base", "animations", "player", "interactive_scene", "player_male__stand__2h_on_sides.anims"), clip: "stand__2h_on_sides__01__rh_hi__01" },
  { label: "V dances", description: "V's own body", file: set("base", "animations", "player", "interactive_scene", "player_male__stand__2h_on_sides.anims"), clip: "player__stand__dance__01" },
  { label: "V's fist finisher", description: "a takedown, V's half", file: set("base", "animations", "weapon", "melee_fists", "pma_fist_finisher.anims"), clip: "finisher_melee_fist_01" },
];

class ClipsTree implements vscode.TreeDataProvider<ClipRow> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  constructor(private readonly rows: () => ClipRow[]) {}
  refresh(): void {
    this.changed.fire();
  }
  getChildren(of?: ClipRow): ClipRow[] {
    const rows = this.rows();
    // An exit clip sits under the clip it plays backwards, when that one is there.
    if (of) return rows.filter((r) => r.exitOf === of.name);
    return rows.filter((r) => !r.exitOf || !rows.some((x) => x.name === r.exitOf));
  }
  getParent(r: ClipRow): ClipRow | undefined {
    return r.exitOf ? this.rows().find((x) => x.name === r.exitOf) : undefined;
  }
  getTreeItem(r: ClipRow): vscode.TreeItem {
    const item = new vscode.TreeItem(r.name, this.getChildren(r).length ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.None);
    item.id = r.id;
    item.contextValue = "clip";
    item.description = [r.who, `${r.seconds.toFixed(1)} s`, r.pairedWith ? `with ${r.pairedWith}` : "", r.unapplied ? "not applied" : ""].filter(Boolean).join(", ");
    item.iconPath = new vscode.ThemeIcon(r.unapplied ? "circle-filled" : r.pairedWith ? "organization" : "person");
    item.tooltip = [r.name, `${r.who}, ${r.seconds.toFixed(2)} s`, r.prompt ? `"${r.prompt}"` : r.from, r.pairedWith ? `Moves together with ${r.pairedWith}` : "", r.unapplied ? "It has changes not applied yet: open it and press Apply" : "", "Click to edit it"].filter(Boolean).join("\n");
    item.command = { command: "edgeanim.edit", title: "Edit", arguments: [r] };
    return item;
  }
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const log = vscode.window.createOutputChannel("EDGEanim");
  let api: RedcodeApi | undefined;
  let why = "";
  let rows: ClipRow[] = [];
  /** The clip in the animation editor, or the last one that was, by its id. */
  let current = context.workspaceState.get<string>("edgeanim.clip");

  const words = (e: unknown) => (e instanceof Error ? e.message : String(e));
  const guarded =
    <A extends unknown[]>(run: (...a: A) => unknown) =>
    async (...a: A) => {
      try {
        await run(...a);
      } catch (e) {
        log.appendLine(words(e));
        void vscode.window.showErrorMessage(`EDGEanim: ${words(e)}`);
      }
    };
  const need = (): RedcodeApi => {
    if (!api) throw new Error(why || "REDcode is still starting");
    return api;
  };
  const read = () => {
    const dir = api?.project()?.dir;
    try {
      rows = dir ? clipRows(dir) : [];
    } catch (e) {
      log.appendLine(`The project's clips could not be read: ${words(e)}`);
      rows = [];
    }
    void vscode.commands.executeCommand("setContext", "edgeanim.project", !!dir);
    tree.refresh();
    void desk.refresh();
  };
  const tree = new ClipsTree(() => rows);
  const view = vscode.window.createTreeView("edgeanim.clips", { treeDataProvider: tree });

  const edit = async (r: ClipRow) => {
    await need().openAnimation!(r.file, r.name);
  };
  const desk = new Desk(context, {
    redcode: () => ({ api, why }),
    clip: () => rows.find((r) => r.id === current),
    log,
    edit,
    made: (file) => {
      read();
      current = clipOfFile(rows, file)?.id ?? current;
    },
  });

  /** The animation editor's tab in front: its clip is the one on the Desk. */
  const follow = () => {
    const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
    const uri = input instanceof vscode.TabInputCustom ? input.uri : undefined;
    if (uri?.scheme !== "file" || !/\.anims$/i.test(uri.path)) return;
    const clip = clipOfFile(rows, uri.fsPath);
    if (!clip || clip.id === current) return;
    current = clip.id;
    void context.workspaceState.update("edgeanim.clip", current);
    void desk.refresh();
    if (view.visible) void view.reveal(clip, { select: true, focus: false }).then(undefined, () => undefined);
  };

  // The clips' records change as the editor works: read again a moment after the last change.
  let watcher: vscode.FileSystemWatcher | undefined;
  let soon: ReturnType<typeof setTimeout> | undefined;
  const later = () => {
    clearTimeout(soon);
    soon = setTimeout(() => {
      read();
      follow();
    }, 300);
  };
  const watch = () => {
    watcher?.dispose();
    const dir = api?.project()?.dir;
    watcher = dir ? vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(dir), "source/raw/**/*.{edgefab,pair}.json")) : undefined;
    for (const e of [watcher?.onDidChange, watcher?.onDidCreate, watcher?.onDidDelete]) e?.(later);
  };

  context.subscriptions.push(
    log,
    view,
    desk,
    { dispose: () => (clearTimeout(soon), watcher?.dispose()) },
    vscode.window.registerWebviewViewProvider("edgeanim.desk", desk, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.window.tabGroups.onDidChangeTabs(follow),
    vscode.window.tabGroups.onDidChangeTabGroups(follow),
    vscode.commands.registerCommand("edgeanim.open", guarded(() => desk.focus())),
    vscode.commands.registerCommand("edgeanim.refresh", () => read()),
    vscode.commands.registerCommand("edgeanim.wiki", () => vscode.env.openExternal(vscode.Uri.parse(Wiki))),
    vscode.commands.registerCommand("edgeanim.edit", guarded((r?: ClipRow) => r && edit(r))),
    vscode.commands.registerCommand(
      "edgeanim.openClip",
      guarded(async () => {
        need();
        if (!rows.length) return void vscode.window.showInformationMessage("EDGEanim: this project has no animations yet. Make one on the Desk.");
        const pick = await vscode.window.showQuickPick(rows.map((r) => ({ label: r.name, description: `${r.who}, ${r.seconds.toFixed(1)} s`, detail: r.prompt, r })), { title: "Open an Animation", matchOnDetail: true });
        if (pick) await edit(pick.r);
      }),
    ),
    vscode.commands.registerCommand(
      "edgeanim.watchGame",
      guarded(async () => {
        const a = need();
        const all: vscode.QuickPickItem & { file?: string; clip?: string } = { label: "$(search) Find another in Game Assets…", description: "type .anims, then click a file" };
        const pick = await vscode.window.showQuickPick<typeof all>([...GameClips, all], { title: "Watch a Game Animation", placeHolder: "It plays on a body in REDcode's animation editor" });
        if (!pick) return;
        if (pick.file) return a.openAnimation!(pick.file, pick.clip);
        await vscode.commands.executeCommand("redcode.assets.focus");
        await vscode.commands.executeCommand("redcode.filterAssets");
      }),
    ),
    vscode.commands.registerCommand("edgeanim.fromGlb", guarded(() => (need(), vscode.commands.executeCommand("redcode.anims.addClip")))),
    vscode.commands.registerCommand("edgeanim.addToLibrary", guarded((r?: ClipRow) => r && vscode.commands.executeCommand("redcode.addToLibrary", { kind: "file", file: r.file }))),
    vscode.commands.registerCommand("edgeanim.showInProject", guarded((r?: ClipRow) => r && need().revealInProject?.(r.file))),
    vscode.commands.registerCommand("edgeanim.reveal", guarded((r?: ClipRow) => r && vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(r.file)))),
  );

  const r = await redcode();
  if ("why" in r) {
    why = r.why;
    log.appendLine(why);
  } else {
    api = r.api;
    log.appendLine(`Over REDcode ${api.version}`);
    context.subscriptions.push(
      api.onDidChangeProject(() => {
        watch();
        read();
      }),
      api.keys!.onDidChange((service) => service === "uthana" && void desk.refresh()),
    );
  }
  watch();
  read();
  follow();
}
