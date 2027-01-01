// EDGEanim (docs/design/edgeanim-extension.md): an icon with five views over REDcode's animation editor. Create starts an
// animation, the Desk holds what is being worked on, Project has the open mod's, Library the EDGE Library's, and
// Animations the game's own. Every one of them opens in REDcode's editor.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { libraryItems, readLibraryRoot, type LibraryItem } from "../../redcode/src/library";
import { addClipToLibrary, libraryChanged } from "../../redcode/src/libraryCommand";
import { addedSet, projectAt } from "../../../packages/anim-core/src/index";
import { clipOfFile, clipRows, Rigs, rowsShown, type ClipRow } from "./clips";
import { Create } from "./create";
import { OpenRows } from "../../redcode/src/openRows";
import { openWiki } from "../../redcode/src/openWiki";
import { showViewInput } from "../../redcode/src/viewInputBox";
import { viewMessage, viewWord, wordFilter } from "../../redcode/src/viewSearchFilter";
import { compareVersions } from "../../redcode/src/rednodeService";
import { findEDGEdeck } from "../../redcode/src/edgedeck";
import { gameApp, Id as AppId, installPack, isLinked, newestPack, updatePack, withPack, type Pack } from "./gameApp";
import { filtered, gameAnims, hasWords, treeOf, type Folder, type GameFile } from "./games";
import { redcode, type RedcodeApi } from "./redcode";
import * as work from "./work";

/** EDGEanim's section of the EDGE wiki: its front page, the page on its views, and the shared Library page. */
const Wiki = { home: "edgeanim/index.html", views: "edgeanim/in-vscode.html#the-five-views", library: "library.html", inGame: "edgeanim/game.html", byHand: "edgeanim/install.html#edgeanim-in-the-game", rednode: "rednode/install.html" };

/** Kept for every window: the modder's Don't Ask Again on the app for the game. */
const NoGameApp = "edgeanim.gameApp.dontAsk";
/** Kept too: the version the modder does not want, and when GitHub was last asked for a newer one (once a day). */
const NotThisApp = "edgeanim.gameApp.notThis";
const AppAsked = "edgeanim.gameApp.asked";

const setContext = (key: string, value: unknown) => void vscode.commands.executeCommand("setContext", key, value);

/**
 * A view's Filter (the owner's rule of 2026-12-20): the words typed, kept until cleared, with the context key
 * `<view>.filtered` for its Clear button. The box, the matching, the header and the empty text are REDcode's
 * (src/viewInputBox.ts and src/viewSearchFilter.ts, bundled in), so every EDGE view behaves and reads the same.
 */
class Filter {
  words = "";
  /**
   * Whether the view has anything to filter: the project's needs a project, the Library a Library with animations,
   * Animations the game's list. The palette's command is shown from anywhere (its when-clause cannot know before
   * EDGEanim wakes), so when this is false it only shows the view, whose welcome says what is missing.
   */
  ready: () => boolean = () => true;
  constructor(
    readonly view: string,
    /** The box's title: "Filter the Desk". */
    private readonly title: string,
    private readonly hint: string,
    private readonly example: string,
    private readonly redraw: () => void,
  ) {}
  /** Filter... in the view's title bar, and the palette's "Filter the Desk..." and the like: the view first, then the box. */
  async ask(): Promise<void> {
    await vscode.commands.executeCommand(`${this.view}.focus`);
    if (!this.ready()) return;
    showViewInput({
      title: this.title,
      placeholder: `${this.hint}: ${this.example} (empty clears the filter)`,
      prompt: `${this.hint}, every word, in any order, any case. Enter or click away keeps the filter.`,
      value: this.words,
      delay: 150,
      apply: (typed) => this.set(typed),
    });
  }
  set(typed: string): void {
    this.words = wordFilter(typed)?.text ?? "";
    setContext(`${this.view}.filtered`, !!this.words);
    this.redraw();
  }
  /** The view's header with this many showing of all: a filter is named even over an empty view, whose welcome shows under it. */
  message(shown: number, all: number): string | undefined {
    return viewMessage(this.words ? { filter: { words: this.words } } : {}, { empty: all > 0 && shown === 0 });
  }
  /** The short word beside the view's title while the filter is on. */
  get word(): string | undefined {
    return viewWord(this.words ? { filter: { words: this.words } } : {});
  }
}

/** Clips of one project folder: the Desk's, or the open project's. */
class ClipsTree implements vscode.TreeDataProvider<ClipRow> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  rows: ClipRow[] = [];
  /** The rows the filter leaves. */
  private shown: ClipRow[] = [];
  view: vscode.TreeView<ClipRow> | undefined;
  readonly filter: Filter;
  /**
   * A clip with exit clips under it starts open; one the modder shut stays shut after the filter hid it and Clear the
   * Filter brought it back (REDcode's src/openRows.ts: VS Code forgets a row once it is gone).
   */
  readonly opened = new OpenRows(true);
  constructor(private readonly where: "desk" | "project") {
    this.filter = new Filter(`edgeanim.${where}`, where === "desk" ? "Filter the Desk" : "Filter the Project", "Words of a name or who it is for", "wave woman", () => this.draw());
  }

  show(rows: ClipRow[]): void {
    this.rows = rows;
    this.draw();
  }
  private draw(): void {
    this.opened.narrow(!!this.filter.words);
    this.shown = rowsShown(this.rows, this.filter.words);
    if (this.view) {
      this.view.message = this.filter.message(this.shown.length, this.rows.length);
      this.view.description = this.filter.word;
    }
    // The view's "nothing here yet" welcome hides while the filter is what emptied it: the header says so.
    setContext(`edgeanim.${this.where}.filterEmptied`, this.rows.length > 0 && this.shown.length === 0);
    this.changed.fire();
  }
  shows(r: ClipRow): boolean {
    return this.shown.includes(r);
  }
  getChildren(of?: ClipRow): ClipRow[] {
    // An exit clip sits under the clip it plays backwards, when that one is there.
    if (of) return this.shown.filter((r) => r.exitOf === of.name);
    return this.shown.filter((r) => !r.exitOf || !this.shown.some((x) => x.name === r.exitOf));
  }
  getParent(r: ClipRow): ClipRow | undefined {
    return r.exitOf ? this.rows.find((x) => x.name === r.exitOf) : undefined;
  }
  getTreeItem(r: ClipRow): vscode.TreeItem {
    // Filtered, a clip's exit clips show: one the filter hid and brings back is a new row, drawn open unless the modder
    // shut it under the filter (a row that stayed keeps VS Code's own state). The ids stay the same, so a selected clip
    // stays selected.
    const open = this.filter.words ? this.opened.isOpenNarrowed(r.id, true) : this.opened.isOpen(r.id);
    const item = new vscode.TreeItem(r.name, !this.getChildren(r).length ? vscode.TreeItemCollapsibleState.None : open ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed);
    item.id = `${this.where}:${r.id}`;
    item.contextValue = this.where;
    item.description = [r.who, `${r.seconds.toFixed(1)} s`, r.pairedWith ? `with ${r.pairedWith}` : "", r.unapplied ? "not applied" : ""].filter(Boolean).join(", ");
    item.iconPath = new vscode.ThemeIcon(r.unapplied ? "circle-filled" : r.pairedWith ? "organization" : "person");
    item.tooltip = [
      r.name,
      `${r.who}, ${r.seconds.toFixed(2)} s`,
      r.prompt ? `"${r.prompt}"` : r.from,
      r.pairedWith ? `Moves together with ${r.pairedWith}` : "",
      r.unapplied ? "It has changes not applied yet: open it and press Apply" : "",
      "Click to edit it",
    ]
      .filter(Boolean)
      .join("\n");
    item.command = { command: "edgeanim.edit", title: "Edit", arguments: [r] };
    return item;
  }
}

type LibraryNode = { kind: "folder"; rel: string } | { kind: "item"; item: LibraryItem };

/** A Library item with its folder in the Library, its clip and who that is for: what the filter reads. */
type LibraryEntry = { item: LibraryItem; rel: string; clip: ReturnType<typeof work.inLibrary>; who?: string };

/** The EDGE Library's animations, in the folders the modder keeps them in. */
class LibraryTree implements vscode.TreeDataProvider<LibraryNode> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private items: LibraryEntry[] = [];
  /** The items the filter leaves: their folders are what shows of the folders. */
  private shown: LibraryEntry[] = [];
  view: vscode.TreeView<LibraryNode> | undefined;
  readonly filter = new Filter("edgeanim.library", "Filter the Library", "Words of a name, its folder or who it is for", "wave woman", () => this.draw());
  /**
   * Folders start open; one the modder shut stays shut after the filter hid it and Clear the Filter brought it back.
   * Filtered, a folder is another row (`f:`), open so its matches show unless the modder shut it under the filter.
   */
  readonly opened = new OpenRows(true);
  constructor() {
    this.filter.ready = () => this.items.length > 0;
  }
  /** The key of a folder as the modder opens or shuts it. */
  keyOf(n: LibraryNode): string | undefined {
    return n.kind === "folder" ? n.rel : undefined;
  }

  refresh(): void {
    const root = readLibraryRoot();
    const relOf = (item: LibraryItem) => path.relative(root!, path.dirname(item.dir)).split(path.sep).join("/");
    const entry = (item: LibraryItem): LibraryEntry => {
      const clip = work.inLibrary(item.dir);
      const who = clip && Object.values(Rigs).find((r) => r.rig.toLowerCase() === clip.anim.rig.toLowerCase())?.label;
      return { item, rel: relOf(item), clip, who };
    };
    try {
      this.items = root
        ? libraryItems(root)
            .filter((i) => i.kind === "anim")
            .map(entry)
        : [];
    } catch {
      this.items = [];
    }
    setContext("edgeanim.library", !root ? "none" : this.items.length ? "items" : "empty");
    this.draw();
  }
  private draw(): void {
    this.opened.narrow(!!this.filter.words);
    this.shown = this.items.filter((e) => hasWords([e.item.name, e.rel, e.who], this.filter.words));
    if (this.view) {
      this.view.message = this.filter.message(this.shown.length, this.items.length);
      this.view.description = this.filter.word;
    }
    this.changed.fire();
  }
  getChildren(of?: LibraryNode): LibraryNode[] {
    if (of?.kind === "item") return [];
    const at = of?.rel ?? "";
    const folders = new Set<string>();
    const here: LibraryItem[] = [];
    for (const { item, rel } of this.shown) {
      if (rel === at) here.push(item);
      else if (!at || rel.startsWith(`${at}/`)) folders.add([at, rel.slice(at ? at.length + 1 : 0).split("/")[0]].filter(Boolean).join("/"));
    }
    return [...[...folders].sort().map((rel): LibraryNode => ({ kind: "folder", rel })), ...here.sort((a, b) => a.name.localeCompare(b.name)).map((item): LibraryNode => ({ kind: "item", item }))];
  }
  getTreeItem(n: LibraryNode): vscode.TreeItem {
    if (n.kind === "folder") {
      const filtered = !!this.filter.words;
      const open = filtered ? this.opened.isOpenNarrowed(n.rel, true) : this.opened.isOpen(n.rel);
      const t = new vscode.TreeItem(n.rel.split("/").pop()!, open ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed);
      // Filtered, the same folder is another row; after Clear the whole tree's row is new again and takes
      // the state the modder left it in (VS Code keeps a row's state by its id).
      t.id = `${filtered ? "f:" : ""}folder:${n.rel}`;
      t.iconPath = vscode.ThemeIcon.Folder;
      t.contextValue = "libfolder";
      return t;
    }
    const known = this.items.find((e) => e.item === n.item);
    const { clip, who } = known ?? { clip: work.inLibrary(n.item.dir), who: undefined };
    const t = new vscode.TreeItem(n.item.name, vscode.TreeItemCollapsibleState.None);
    t.id = `item:${n.item.dir}`;
    t.description = [who, clip && `${clip.anim.seconds.toFixed(1)} s`].filter(Boolean).join(", ");
    t.iconPath = new vscode.ThemeIcon("person");
    t.contextValue = "libitem";
    t.tooltip = [`${n.item.name}${n.item.version !== undefined ? `, version ${n.item.version}` : ""}`, n.item.tool ? `Added by ${n.item.tool}` : "", "Click to watch it. Edit on the Desk makes a copy to change"].filter(Boolean).join("\n");
    t.command = { command: "edgeanim.library.watch", title: "Watch", arguments: [n] };
    if (!clip) {
      // An item that is only its asset.json, or whose files another tool keeps in a way of its own: shown for what it is.
      t.description = "no animation file";
      t.iconPath = new vscode.ThemeIcon("warning");
      t.contextValue = "libempty";
      t.tooltip = `${n.item.name}\nIts folder in the Library has no animation file, so there is nothing to play`;
    }
    return t;
  }
}

/** The game's own animation files, by folder. */
class GameTree implements vscode.TreeDataProvider<Folder | GameFile> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private tree: Folder | undefined;
  private open = false;
  /** The whole tree's open folders, so one the filter hid comes back open after Clear the Filter (VS Code forgets it). */
  readonly opened = new OpenRows();
  /** The key of a folder as the modder opens or shuts it. */
  keyOf(n: Folder | GameFile): string | undefined {
    return n.kind === "folder" ? n.path : undefined;
  }

  /** open: whether the folders open by themselves, as a filter that leaves few files wants; filtered: whether one is on. */
  show(paths: string[] | undefined, open: boolean, filtered: boolean): void {
    this.opened.narrow(filtered);
    this.tree = paths && treeOf(paths);
    this.open = open;
    this.changed.fire();
  }
  getChildren(of?: Folder | GameFile): (Folder | GameFile)[] {
    const f = of ?? this.tree;
    return f?.kind === "folder" ? [...f.folders, ...f.files] : [];
  }
  getTreeItem(n: Folder | GameFile): vscode.TreeItem {
    if (n.kind === "folder") {
      const open = this.open ? this.opened.isOpenNarrowed(n.path, true) : this.opened.isOpen(n.path);
      const t = new vscode.TreeItem(n.label, open ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed);
      // Filtered, the same folder is another row: unfolded, where the whole tree's was not.
      t.id = `${this.open ? "f" : "a"}:${n.path}`;
      t.iconPath = vscode.ThemeIcon.Folder;
      t.description = n.count.toLocaleString();
      t.tooltip = n.path;
      t.contextValue = "gamefolder";
      return t;
    }
    const t = new vscode.TreeItem(n.label, vscode.TreeItemCollapsibleState.None);
    t.iconPath = new vscode.ThemeIcon("play-circle");
    t.tooltip = `${n.path}\nClick to open it in the animation editor`;
    t.contextValue = "gamefile";
    t.command = { command: "edgeanim.game.open", title: "Open", arguments: [n] };
    return t;
  }
}

/**
 * Registers everything and returns at once: VS Code shows no view and runs no command of EDGEanim's before that. REDcode
 * is found, and the game's files read, afterwards (connect and ask, below).
 */
export function activate(context: vscode.ExtensionContext): void {
  const log = vscode.window.createOutputChannel("EDGEanim");
  let api: RedcodeApi | undefined;
  let why = "";
  const words = (e: unknown) => (e instanceof Error ? e.message : String(e));
  const fail = (e: unknown) => {
    if (/^cancelled$/i.test(words(e))) return;
    log.appendLine(words(e));
    void vscode.window.showErrorMessage(`EDGEanim: ${words(e)}`);
  };
  const need = (): RedcodeApi => {
    if (!api) throw new Error(why || "REDcode is still starting");
    return api;
  };
  const bridge = () => {
    const b = need().bridge();
    if (!b?.running) throw new Error("REDbridge is not running. Run REDcode: Restart REDbridge, or REDcode: Install REDbridge if you have not installed it yet");
    return b;
  };
  const projectDir = () => api?.project()?.dir;
  const busy = <T>(title: string, run: () => Promise<T>) => vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEanim: ${title}` }, run);

  // ---- the views ----
  const desk = new ClipsTree("desk");
  const project = new ClipsTree("project");
  const library = new LibraryTree();
  const game = new GameTree();
  const deskView = vscode.window.createTreeView("edgeanim.desk", { treeDataProvider: desk });
  const projectView = vscode.window.createTreeView("edgeanim.project", { treeDataProvider: project });
  const libraryView = vscode.window.createTreeView("edgeanim.library", { treeDataProvider: library });
  const gameView = vscode.window.createTreeView("edgeanim.game", { treeDataProvider: game, showCollapseAll: true });
  desk.view = deskView;
  project.view = projectView;
  library.view = libraryView;
  // Each view keeps which rows the modder opened and shut, so a filter hiding one does not lose it (REDcode's src/openRows.ts).
  const following = [
    desk.opened.follow(deskView, (r) => r.id),
    project.opened.follow(projectView, (r) => r.id),
    library.opened.follow(libraryView, (n) => library.keyOf(n)),
    game.opened.follow(gameView, (n) => game.keyOf(n)),
  ];
  project.filter.ready = () => !!projectDir();

  const read = (dir: string | undefined): ClipRow[] => {
    try {
      return dir ? clipRows(dir) : [];
    } catch (e) {
      log.appendLine(`The animations in ${dir} could not be read: ${words(e)}`);
      return [];
    }
  };
  const readAll = () => {
    desk.show(read(work.desk().dir));
    const dir = projectDir();
    project.show(read(dir));
    setContext("edgeanim.hasProject", !!dir);
  };
  /** The animation editor's tab in front: its row is picked in the view it belongs to. */
  const follow = () => {
    const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
    const uri = input instanceof vscode.TabInputCustom ? input.uri : undefined;
    if (uri?.scheme !== "file" || !/\.anims$/i.test(uri.path)) return;
    for (const [tree, view] of [
      [desk, deskView],
      [project, projectView],
    ] as const) {
      const row = clipOfFile(tree.rows, uri.fsPath);
      // One the filter leaves out stays out: the filter is on until cleared.
      if (row && view.visible && tree.shows(row)) void view.reveal(row, { select: true, focus: false }).then(undefined, () => undefined);
    }
  };
  const open = (file: string, name?: string) => need().openAnimation!(file, name);
  /** Something new on the Desk: listed and opened. */
  const landed = async (m: work.Made) => {
    readAll();
    // What every import does is for the log; the rest is worth a message.
    for (const n of m.notes) log.appendLine(`${m.name}: ${n}`);
    const notes = m.notes.filter((n) => !n.startsWith("Fallback frames"));
    if (notes.length || m.cost !== undefined) void vscode.window.showInformationMessage([`${m.name} is on the Desk${m.cost !== undefined ? ` (about $${m.cost.toFixed(2)})` : ""}.`, ...notes].join(" "));
    await open(m.file, m.name);
  };
  const create = new Create(context, {
    redcode: () => ({ api, why }),
    scratch: (o) => work.fromScratch(bridge(), o),
    words: (o) => work.fromWords(bridge(), o),
    made: landed,
    fail,
  });

  // ---- what the rows do ----
  const home = (r: ClipRow) => {
    if (clipOfFile(desk.rows, r.file)) return work.desk();
    const dir = projectDir();
    if (!dir) throw new Error("Its project is not open any more");
    return projectAt(dir);
  };
  const pickRig = async () => {
    const pick = await vscode.window.showQuickPick(
      Object.values(Rigs).map((r) => ({ label: r.label, id: r.id })),
      { title: "EDGEanim: whose body is it for", placeHolder: "People in the street, or V" },
    );
    return pick?.id;
  };
  const newOne = async () => {
    const b = bridge();
    const rig = await pickRig();
    if (rig) await landed(await busy("getting a figure ready", () => work.fromScratch(b, { rig, seconds: 5 })));
  };
  const importGlb = async () => {
    const b = bridge();
    const files = await vscode.window.showOpenDialog({ canSelectMany: false, filters: { "glTF binary": ["glb"] }, openLabel: "Import", title: "A .glb with an animation on the game's skeleton" });
    if (!files?.[0]) return;
    const rig = await pickRig();
    if (!rig) return;
    await landed(await busy(`importing ${path.basename(files[0].fsPath)}`, () => work.fromGlb(b, { rig, file: files[0].fsPath })));
  };
  /** Closes the animation editor's tabs of these files. Answers how many; undefined when one stays open (Cancel). */
  const closeTabs = async (files: string[]): Promise<number | undefined> => {
    const uris = files.map((f) => vscode.Uri.file(f).toString().toLowerCase());
    const tabs = vscode.window.tabGroups.all.flatMap((g) => g.tabs).filter((t) => t.input instanceof vscode.TabInputCustom && uris.includes(t.input.uri.toString().toLowerCase()));
    return !tabs.length || (await vscode.window.tabGroups.close(tabs)) ? tabs.length : undefined;
  };
  const addToProject = async (r: ClipRow) => {
    need();
    const dir = projectDir();
    if (!dir) {
      const go = await vscode.window.showInformationMessage("EDGEanim: open a project first, for the animation to go into.", "New Project", "Open Folder");
      if (go) await vscode.commands.executeCommand(go === "New Project" ? "redcode.newProject" : "vscode.openFolder");
      return;
    }
    if (r.unapplied) {
      const go = await vscode.window.showWarningMessage(`${r.name} has changes you have not applied.`, { modal: true, detail: "The project gets it as it was last applied, with the changes waiting in it. To put them in, open it and press Apply first." }, "Add It Anyway");
      if (!go) return;
    }
    const there = work.clashes(work.desk(), r.id, dir);
    if (there.length) {
      const names = (l: typeof there) => l.map((x) => x.name).join(" and ");
      const another = there.filter((x) => !x.same);
      const said = another.length ? `The project has another animation named ${names(another)}.` : `${names(there)} ${there.length > 1 ? "are" : "is"} in the project already.`;
      const go = await vscode.window.showWarningMessage(said, { modal: true, detail: "Replace puts the Desk's in its place. What you changed in the project's copy is lost." }, "Replace");
      if (!go) return;
      // An open tab would go on showing the old one, and its next change would write the old steps over the new.
      const to = projectAt(dir);
      if ((await closeTabs(there.map((x) => path.join(to.archiveDir, ...addedSet(to, x.name).split("\\"))))) === undefined) return;
    }
    const done = work.carry(work.desk(), r.id, dir, there.length > 0);
    readAll();
    const next = await vscode.window.showInformationMessage(`${done.names.join(" and ")} ${done.names.length > 1 ? "are" : "is"} in ${need().project()?.name}. The Desk keeps its copy.`, "Open the Project's");
    if (next) await open(done.file, r.name);
  };
  const addToLibrary = async (r: ClipRow) => {
    const b = bridge() as unknown as Parameters<typeof addClipToLibrary>[0];
    const p = home(r);
    const item = work.forLibrary(p, r.id);
    const them = item.needs.length > 1 ? "those" : "that one";
    const note = item.needs.length ? `To change it in another mod you also need ${item.needs.join(" and ")}, so add ${them} too.` : "";
    await addClipToLibrary(b, item as Parameters<typeof addClipToLibrary>[1], { name: p.name, dir: p.dir }, context, log, `REDcode ${need().version}`, note);
  };
  const remove = async (r: ClipRow) => {
    const go = await vscode.window.showWarningMessage(`Remove ${r.name} from the Desk?`, { modal: true, detail: `It goes to the Recycle Bin.${r.pairedWith ? ` ${r.pairedWith} stays on the Desk, on its own.` : ""} A copy in a project or the Library stays.` }, "Remove");
    if (!go) return;
    const shut = await closeTabs([r.file]);
    if (shut === undefined) return;
    const parts = work.partsOf(work.desk(), r.id);
    const gone = async (useTrash: boolean) => {
      for (const f of parts) if (fs.existsSync(f)) await vscode.workspace.fs.delete(vscode.Uri.file(f), { recursive: true, useTrash });
    };
    try {
      await gone(true);
    } catch (e) {
      // A drive with no Recycle Bin, such as a network or a mapped one.
      log.appendLine(`${r.name} could not go to the Recycle Bin: ${words(e)}`);
      const sure = await vscode.window.showWarningMessage(`${r.name} could not go to the Recycle Bin.`, { modal: true, detail: "The drive your Desk is on may not have one. Delete Permanently cannot be undone." }, "Delete Permanently");
      if (sure) await gone(false);
      // Kept: the tab that was closed for it comes back.
      else if (shut) await open(r.file, r.name);
    }
    readAll();
  };
  const toDesk = async (n: LibraryNode) => {
    if (n.kind !== "item") return;
    need();
    const c = work.libraryToDesk(n.item.dir);
    readAll();
    await open(c.file, c.name);
    if (c.already) void vscode.window.showInformationMessage(`${c.name} was on the Desk already, so that one is open. For a fresh copy, remove it from the Desk first.`);
    if (c.needs.length) void vscode.window.showInformationMessage(`${c.name} is made with ${c.needs.join(" and ")}, which ${c.needs.length > 1 ? "are" : "is"} not on the Desk. It plays as it is; to change it, put ${c.needs.length > 1 ? "those" : "that one"} on the Desk too.`);
  };
  const watchItem = async (n: LibraryNode) => {
    if (n.kind !== "item") return;
    const clip = work.inLibrary(n.item.dir);
    if (!clip) {
      const go = await vscode.window.showInformationMessage(`${n.item.name} has nothing to play: its folder in the Library has no animation file.`, "Show the Folder");
      if (go) await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(path.join(n.item.dir, "asset.json")));
      return;
    }
    return open(path.join(n.item.dir, "source", "archive", ...clip.set.split("\\")), clip.name);
  };
  const copyFromGame = async (f: GameFile) => {
    const b = bridge();
    const set = await busy(`reading ${f.label}`, () => work.gameClips(b, f.path));
    if (!set.rig) throw new Error(`that one is for ${set.rigPath.split("\\").pop() || "a body REDcode does not know"}. Copies to edit are for an average man or woman, a big man, or V, for now. You can still watch it`);
    const clips = set.clips.map((c) => ({ label: c.name, description: `${c.duration.toFixed(2)} s` }));
    if (!clips.length) throw new Error(`${f.label} has no animations in it`);
    const pick = clips.length === 1 ? clips[0] : await vscode.window.showQuickPick(clips, { title: "EDGEanim: edit a copy of which animation", placeHolder: `${clips.length} in ${f.label}`, matchOnDescription: true });
    if (!pick) return;
    await landed(await busy(`copying ${pick.label} to the Desk`, () => work.fromGame(b, { rig: set.rig!, set: f.path, clip: pick.label })));
  };

  // ---- the game's files, asked for until REDbridge has them ----
  let paths: string[] | undefined;
  const showGame = () => {
    const l = paths && filtered(paths, gameFilter.words);
    game.show(l, !!gameFilter.words && (l?.length ?? 0) <= 400, !!gameFilter.words);
    gameView.message = gameFilter.message(l?.length ?? 0, paths?.length ?? 0);
    gameView.description = gameFilter.word;
  };
  const gameFilter = new Filter("edgeanim.game", "Filter Animations", "Words of a path", "melee fists", showGame);
  gameFilter.ready = () => !!paths;
  /** The list is still to be read, or to be read again for another game folder or REDbridge. */
  let wanted = true;
  /** Tries left close together, while REDbridge starts. After them it is asked now and then, while a view shows. */
  let quick = 20;
  /** Goes up with each change of game folder or REDbridge; before is the REDbridge from before it, which REDcode replaces. */
  let change = 0;
  let before: unknown;
  let closed = false;
  let next: ReturnType<typeof setTimeout> | undefined;
  let said = "";
  /** For the log, once: the same answer comes back at every try. */
  const note = (line: string): void => {
    if (line !== said) log.appendLine((said = line));
  };
  let reading: Promise<void> | undefined;
  const readGame = () =>
    (reading ??= (async () => {
      const b = api?.bridge();
      if (!b?.running || (b === before && quick > 0)) return;
      const at = change;
      const list = async () => {
        let l: string[] = [];
        try {
          l = await gameAnims(b);
          note(`The game has ${l.length} animation files`);
        } catch (e) {
          // No game folder set is one reason: the view offers Set Game Folder.
          note(`The game's animations could not be listed: ${words(e)}`);
        }
        // REDbridge went away, or another is on its way: this answer is not the one to keep.
        if (at !== change || !b.running) return;
        paths = l.length ? l : undefined;
        wanted = !paths;
        setContext("edgeanim.hasGame", !!paths);
        showGame();
        void create.answered();
      };
      await (quick > 0 ? vscode.window.withProgress({ location: { viewId: "edgeanim.game" } }, list) : list());
    })()
      .catch((e) => note(`The game's animations could not be listed: ${words(e)}`))
      .finally(() => (reading = undefined)));
  /** Reads the list, and sees that it is tried again until it is there. */
  const ask = async (): Promise<void> => {
    if (!api || !wanted || closed) return;
    if (quick > 0 || create.visible || [deskView, projectView, libraryView, gameView].some((v) => v.visible)) await readGame();
    if (!wanted || closed) return;
    clearTimeout(next);
    next = setTimeout(() => void ask(), quick > 0 ? 1500 : 10000);
    if (quick > 0) quick--;
  };

  // ---- EDGEanim's app for the game (packs/edgeanim, a REDnode app of its own) ----
  let installing = false;
  /** EDGEdeck, when it can take the app and deploys to this game: it then owns the app's files, and updates them. */
  const deckFor = async (folder: string) => {
    const deck = await findEDGEdeck().catch(() => undefined);
    const at = deck?.installRelease && deck.deployMod ? deck.gamePath() : "";
    return at && path.resolve(at).toLowerCase() === path.resolve(folder).toLowerCase() ? deck : undefined;
  };
  /** The app as EDGEdeck's library has it, or undefined (no EDGEdeck, no library, not in it). */
  const inDeck = async (folder: string) => {
    try {
      return (await deckFor(folder))?.releaseMod?.(AppId);
    } catch {
      return undefined;
    }
  };
  /** Puts a version into the game: through EDGEdeck when it is there, else by copying. `had` is the version it replaces. */
  const putGameApp = async (folder: string, pack: Pack, had?: string): Promise<void> => {
    if (installing) return void vscode.window.showInformationMessage("EDGEanim is still putting the app in the game.");
    installing = true;
    let say: () => Promise<void> | void;
    try {
      say = await placeGameApp(folder, pack, had);
    } catch (e) {
      const what = had ? "updated" : "installed";
      log.appendLine(`The app for the game was not ${what}: ${words(e)}`);
      say = async () => {
        const go = await vscode.window.showErrorMessage(`EDGEanim: the app for the game was not ${what}: ${words(e)}.`, "Install It by Hand");
        if (go) await openWiki(Wiki.byHand);
      };
    } finally {
      installing = false;
    }
    // Only now: a message is answered whenever the modder likes, or never, and must not hold the next install.
    await say();
  };
  /** The work of putGameApp; answers how to tell the modder what came of it. */
  const placeGameApp = async (folder: string, pack: Pack, had?: string): Promise<() => Promise<void> | void> => {
    const title = had ? "updating the app for the game" : "installing the app for the game";
    const deck = await deckFor(folder);
    if (deck) {
      const mod = await busy(title, () => withPack(pack, ({ zip }) => deck.installRelease!({ file: zip, key: AppId, name: "EDGEanim", version: pack.version, page: pack.page })));
      if (!mod) return () => undefined;
      log.appendLine(`The app for the game, ${pack.version}, is in EDGEdeck as ${mod.id}`);
      // EDGEdeck's own questions, such as closing the game first, and its own progress.
      const deployed = await deck.deployMod!(mod.id);
      const now = gameApp(folder);
      // VS Code puts a message straight under the bell when more than a few come within 0.8 s, and EDGEdeck shows its own.
      await new Promise((r) => setTimeout(r, 900));
      if (!deployed) return () => void vscode.window.showInformationMessage(`EDGEanim ${pack.version} is in EDGEdeck, and not in the game yet. Your next Deploy there puts it in.`);
      if (now.state !== "there" || now.version !== pack.version) return () => void vscode.window.showWarningMessage(`EDGEdeck deployed EDGEanim ${pack.version}, but the game does not have that version. Look at EDGEanim in EDGEdeck's Mods view: another mod may have the same files.`);
    } else {
      const now = gameApp(folder);
      if (now.state === "there" && isLinked(now.dir)) {
        return async () => {
          const go = await vscode.window.showWarningMessage(`EDGEanim: a mod manager put the app ${now.version ?? ""} in the game. Update it there, with ${pack.version} from its page.`.replace("  ", " "), "Open the Page");
          if (go) await vscode.env.openExternal(vscode.Uri.parse(pack.page));
        };
      }
      const dir = await busy(title, () => (now.state === "there" ? updatePack(folder, pack) : installPack(folder, pack)));
      log.appendLine(`The app for the game, ${pack.version}, is in ${dir}`);
    }
    const next = had ? `It takes the place of ${had}. A game that is running may need a restart to use it.` : "In the game press F10, open the Mod Manager, switch EDGEanim on and allow what it asks for.";
    return async () => {
      const go = await vscode.window.showInformationMessage(`EDGEanim ${pack.version} is in REDnode. ${next}`, "How to Use It");
      if (go) await openWiki(Wiki.inGame);
    };
  };
  /** Install or Update the App for the Game: from the palette, at any time. */
  const installGameApp = async (): Promise<void> => {
    if (installing) return void vscode.window.showInformationMessage("EDGEanim is still putting the app in the game.");
    const folder = need().gamePath();
    if (!folder) {
      const go = await vscode.window.showWarningMessage("EDGEanim: REDcode does not know your game folder yet.", "Set Game Folder");
      if (go) await vscode.commands.executeCommand("redcode.setGameFolder");
      return;
    }
    const now = gameApp(folder);
    if (now.state === "no-rednode") {
      const go = await vscode.window.showWarningMessage("EDGEanim: the app for the game runs in REDnode, which is not in your game. Install REDnode first.", "How to Install REDnode");
      if (go) await openWiki(Wiki.rednode);
      return;
    }
    if (now.state === "there" && !now.version) return void vscode.window.showInformationMessage(`EDGEanim: there is a folder named edgeanim in REDnode already, with no app in it that can be read: ${now.dir}`);
    const had = now.state === "there" ? now.version : undefined;
    let pack: Pack;
    try {
      pack = await busy("looking for the app's newest version", newestPack);
    } catch (e) {
      log.appendLine(`The app's newest version could not be told: ${words(e)}`);
      if (had) return void vscode.window.showWarningMessage(`EDGEanim ${had} is in REDnode already. Whether there is a newer one could not be told: ${words(e)}.`);
      const go = await vscode.window.showErrorMessage(`EDGEanim: the app for the game was not installed: ${words(e)}.`, "Install It by Hand");
      if (go) await openWiki(Wiki.byHand);
      return;
    }
    if (had && compareVersions(pack.version, had) <= 0) return void vscode.window.showInformationMessage(`EDGEanim ${had} is in REDnode already, and there is no newer one.`);
    await putGameApp(folder, pack, had);
  };
  /** Once a window: REDnode is in the game, and EDGEanim's app is not in it (the owner, 2026-12-27) or is an older one (2026-12-28). */
  let offered = false;
  const offerGameApp = async (): Promise<void> => {
    const folder = api?.gamePath?.();
    if (offered || installing || !folder) return;
    const now = gameApp(folder);
    if (now.state === "no-rednode" || (now.state === "missing" && context.globalState.get(NoGameApp))) return;
    offered = true;
    // In EDGEdeck and not in the game: the modder switched it off there, or it waits for their next Deploy.
    const deck = await inDeck(folder);
    if (deck && (!deck.on || !deck.deployed)) return;
    if (now.state === "missing") {
      if (closed) return;
      const go = await vscode.window.showInformationMessage("EDGEanim's app for the game is not in your REDnode yet. It plays your animations in the running game, on a character or on V.", "Install", "What Is It?", "Don't Ask Again");
      if (go === "Install") await installGameApp().catch(fail);
      else if (go === "What Is It?") await openWiki(Wiki.inGame);
      else if (go) await context.globalState.update(NoGameApp, true);
      return;
    }
    if (!now.version || Date.now() - (context.globalState.get<number>(AppAsked) ?? 0) < 24 * 3600 * 1000) return;
    const pack = await newestPack();
    await context.globalState.update(AppAsked, Date.now());
    if (closed || compareVersions(pack.version, now.version) <= 0 || context.globalState.get(NotThisApp) === pack.version) return;
    const go = await vscode.window.showInformationMessage(`EDGEanim's app for the game has an update: ${pack.version}. You have ${now.version}.`, "Update", "What's New", "Not This Version");
    if (go === "Update") await putGameApp(folder, pack, now.version);
    else if (go === "What's New") await vscode.env.openExternal(vscode.Uri.parse(pack.page));
    else if (go) await context.globalState.update(NotThisApp, pack.version);
  };

  // The clips' records change as the editor works: read again a moment after the last change.
  const watchers: vscode.Disposable[] = [];
  let soon: ReturnType<typeof setTimeout> | undefined;
  const later = () => {
    clearTimeout(soon);
    soon = setTimeout(() => {
      readAll();
      follow();
    }, 300);
  };
  const watch = () => {
    watchers.splice(0).forEach((w) => w.dispose());
    for (const dir of [work.desk().dir, projectDir()]) {
      if (!dir) continue;
      const w = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(dir), "source/raw/**/*.{edgefab,pair}.json"));
      watchers.push(w);
      for (const e of [w.onDidChange, w.onDidCreate, w.onDidDelete]) e(later);
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const on = (id: string, run: (...a: any[]) => unknown) =>
    vscode.commands.registerCommand(id, async (...a) => {
      try {
        await run(...a);
      } catch (e) {
        fail(e);
      }
    });
  /** A command over REDcode: pressed while REDcode starts, it says so and waits. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const over = (id: string, run: (...a: any[]) => unknown) =>
    on(id, async (...a) => {
      if (!settled) await busy("waiting for REDcode to start", () => started);
      await run(...a);
    });
  context.subscriptions.push(
    log,
    deskView,
    projectView,
    libraryView,
    gameView,
    ...following,
    { dispose: () => ((closed = true), clearTimeout(soon), clearTimeout(next), watchers.forEach((w) => w.dispose())) },
    vscode.window.registerWebviewViewProvider("edgeanim.create", create, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.window.tabGroups.onDidChangeTabs(follow),
    vscode.window.tabGroups.onDidChangeTabGroups(follow),
    // Written to the Library from here: both tools' Library views show it at once.
    libraryChanged.event(() => {
      library.refresh();
      void vscode.commands.executeCommand("redcode.library.refresh");
    }),
    libraryView.onDidChangeVisibility((e) => e.visible && library.refresh()),
    gameView.onDidChangeVisibility((e) => e.visible && void ask()),
    // Set Game Folder and Install REDbridge: REDcode starts REDbridge again in a moment, and the list is read from that one.
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!["redcode.gamePath", "redcode.bridgePath"].some((s) => e.affectsConfiguration(s))) return;
      change++;
      before = api?.bridge();
      wanted = true;
      quick = 20;
      void ask();
      void offerGameApp().catch((e) => log.appendLine(`Whether REDnode has the newest app for the game could not be told: ${words(e)}`));
    }),
    over("edgeanim.installGameApp", installGameApp),
    on("edgeanim.open", () => create.focus()),
    over("edgeanim.new", newOne),
    over("edgeanim.importGlb", importGlb),
    over("edgeanim.openClip", async () => {
      const mod = need().project()?.name ?? "Project";
      const all = [...desk.rows.map((r) => ({ r, at: "Desk" })), ...project.rows.map((r) => ({ r, at: mod }))];
      if (!all.length) return void vscode.window.showInformationMessage("EDGEanim: no animations yet. Start one in Create.");
      const pick = await vscode.window.showQuickPick(
        all.map(({ r, at }) => ({ label: r.name, description: `${at}, ${r.who}, ${r.seconds.toFixed(1)} s`, detail: r.prompt, r })),
        { title: "EDGEanim: open an animation", matchOnDetail: true, matchOnDescription: true },
      );
      if (pick) await open(pick.r.file, pick.r.name);
    }),
    over("edgeanim.edit", (r?: ClipRow) => r && open(r.file, r.name)),
    // REDcode's own, beside the animations (the owner, 2026-12-24): it asks about changes not applied, and says how it went.
    over("edgeanim.packAndPlay", () => (need(), vscode.commands.executeCommand("redcode.packAndPlay"))),
    over("edgeanim.addToProject", (r?: ClipRow) => r && addToProject(r)),
    over("edgeanim.addToLibrary", (r?: ClipRow) => r && addToLibrary(r)),
    over("edgeanim.remove", (r?: ClipRow) => r && remove(r)),
    over("edgeanim.showInProject", (r?: ClipRow) => r && need().revealInProject?.(r.file)),
    on("edgeanim.reveal", (n?: ClipRow | LibraryNode) => n && vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file("kind" in n ? (n.kind === "item" ? n.item.dir : path.join(readLibraryRoot() ?? "", n.rel)) : n.file))),
    on("edgeanim.refresh", () => {
      readAll();
      library.refresh();
    }),
    over("edgeanim.library.watch", (n?: LibraryNode) => n && watchItem(n)),
    over("edgeanim.library.edit", (n?: LibraryNode) => n && toDesk(n)),
    over("edgeanim.library.addToProject", async (n?: LibraryNode) => {
      if (n?.kind !== "item") return;
      await vscode.commands.executeCommand("redcode.library.addToProject", { kind: "item", item: n.item });
      readAll();
    }),
    over("edgeanim.library.setUp", async () => {
      await vscode.commands.executeCommand("redcode.library.setUp");
      library.refresh();
    }),
    over("edgeanim.library.refreshProject", async () => {
      await vscode.commands.executeCommand("redcode.library.refreshProject");
      readAll();
    }),
    // Also what other tools run on a game file: edgemodders.opens in package.json (REDcode issue #70).
    over("edgeanim.game.open", (f?: GameFile | string) => f && open(typeof f === "string" ? f : f.path)),
    over("edgeanim.game.copy", (f?: GameFile) => f && copyFromGame(f)),
    // REDcode's animation view asks for this on a game clip (Edit a Copy).
    over("edgeanim.copyGameClip", async (set?: string, clip?: string) => {
      if (!set || !clip) return;
      const b = bridge();
      const info = await work.gameClips(b, set);
      if (!info.rig) throw new Error(`that one is for ${info.rigPath.split("\\").pop()}. Copies to edit are for an average man or woman, a big man, or V, for now`);
      await landed(await busy(`copying ${clip} to the Desk`, () => work.fromGame(b, { rig: info.rig!, set, clip })));
    }),
    on("edgeanim.game.copyPath", (f?: GameFile) => f && vscode.env.clipboard.writeText(f.path)),
    // Filter... and Clear the Filter on every browsing view (Create is a form). "On" is the filled funnel a view shows
    // while its filter is on.
    on("edgeanim.desk.filter", () => desk.filter.ask()),
    on("edgeanim.desk.filterOn", () => desk.filter.ask()),
    on("edgeanim.desk.clearFilter", () => desk.filter.set("")),
    on("edgeanim.project.filter", () => project.filter.ask()),
    on("edgeanim.project.filterOn", () => project.filter.ask()),
    on("edgeanim.project.clearFilter", () => project.filter.set("")),
    on("edgeanim.library.filter", () => library.filter.ask()),
    on("edgeanim.library.filterOn", () => library.filter.ask()),
    on("edgeanim.library.clearFilter", () => library.filter.set("")),
    on("edgeanim.game.filter", () => gameFilter.ask()),
    on("edgeanim.game.filterOn", () => gameFilter.ask()),
    on("edgeanim.game.clearFilter", () => gameFilter.set("")),
    // The palette's ways in, named for each view since a bare "Filter..." there says nothing; each shows its view first.
    on("edgeanim.desk.filterFromPalette", () => desk.filter.ask()),
    on("edgeanim.project.filterFromPalette", () => project.filter.ask()),
    on("edgeanim.library.filterFromPalette", () => library.filter.ask()),
    on("edgeanim.game.filterFromPalette", () => gameFilter.ask()),
    // The book in EDGEanim's own side bar header (a menu only EDGEkit offers; the owner, 2026-12-22).
    on("edgeanim.openWiki", () => openWiki(Wiki.home)),
    on("edgeanim.wiki", () => openWiki(Wiki.views)),
    on("edgeanim.wiki.library", () => openWiki(Wiki.library)),
  );

  const connect = async () => {
    readAll();
    library.refresh();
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
          readAll();
        }),
        api.keys!.onDidChange((service) => service === "uthana" && void create.refresh()),
      );
    }
    watch();
    readAll();
    follow();
  };
  let settled = false;
  const started = connect()
    .catch((e) => {
      why ||= words(e);
      fail(e);
    })
    .finally(() => {
      settled = true;
      void create.refresh();
      void ask();
      void offerGameApp().catch((e) => log.appendLine(`Whether REDnode has the newest app for the game could not be told: ${words(e)}`));
    });
}
