// The Library view (REDcode issue #23, docs/design/library-view.md): the EDGE Library's folders and
// items, as EDGEfab's view shows them, with Add to Project for REDcode's own kinds and Refresh Project
// from Library. Reading the Library and writing the project's came-from note are library.ts.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { addItemToProject, listLibraryFolder, planAddToProject, projectLibraryState, readLibraryRoot, type AddToProjectPlan, type LibraryItem } from "./library";
import { OpenRows } from "./openRows";
import { showViewInput } from "./viewInputBox";
import { emptyText, viewMessage, viewWord, wordFilter, type WordFilter } from "./viewSearchFilter";

export type LibraryNode =
  | { kind: "folder"; dir: string }
  | { kind: "item"; item: LibraryItem }
  | { kind: "model"; file: string }
  | { kind: "line"; label: string; description?: string; icon?: string };

/** What the view needs from the rest of REDcode. */
export interface LibraryHost {
  /** The open project, or undefined. */
  project(): { name: string; dir: string } | undefined;
  /** Opens a file on disk in REDcode's editor, as a project file opens. */
  openFile(file: string): Promise<void>;
  /** Shows the project's files again, and selects one. */
  projectChanged(select?: string): Promise<void>;
  log(line: string): void;
}

/** Words for a kind, as EDGEfab says them. */
const KindWords: Record<string, string> = {
  mesh: "a game mesh",
  ent: "an entity",
  app: "an appearance file",
  mi: "a material instance",
  mlsetup: "a multilayer setup",
  xbm: "a texture",
  prop: "a prop",
  sound: "a sound",
  quickhack: "a quickhack",
  bake: "a Library bake",
  weathering: "a weathering recipe",
};

/** EDGEwave, whose Library commands take a sound item's folder (#45, EDGEwave 514c758). */
const EdgewaveId = "edgemodders.edgewave";
const edgewaveInstalled = () => !!vscode.extensions.getExtension(EdgewaveId);

/**
 * `redcode.hasLibrary`, which the welcome, the title bar and the palette's Filter the Library... go by. Set at
 * activation and at each refresh too, not only when the view draws, so the palette has it before the side bar opens.
 */
const markLibrary = (root = readLibraryRoot()) => void vscode.commands.executeCommand("setContext", "redcode.hasLibrary", !!root);

export class LibraryTree implements vscode.TreeDataProvider<LibraryNode> {
  private readonly changed = new vscode.EventEmitter<LibraryNode | undefined>();
  readonly onDidChangeTreeData = this.changed.event;
  view: vscode.TreeView<LibraryNode> | undefined;
  /** The Filter: items and models whose path under the Library, name or main file has every typed word. */
  private filter: WordFilter | undefined;
  /** Whether a folder holds a match somewhere below, worked out once per filter and refresh. */
  private holds = new Map<string, boolean>();
  private root: string | undefined;
  /**
   * The folders and items the modder left open. VS Code forgets a row once the filter hid it, and the filter opens every
   * folder by itself, so after Clear the Filter each comes back as the modder had it.
   */
  private readonly opened = new OpenRows();

  /** Follows the modder opening and closing folders and items, under a filter too. */
  followOpen(view: vscode.TreeView<LibraryNode>): vscode.Disposable {
    return this.opened.follow(view, (node) => this.openKey(node));
  }

  private openKey(node: LibraryNode): string | undefined {
    return node.kind === "folder" ? `dir:${node.dir}` : node.kind === "item" ? `item:${node.item.dir}` : undefined;
  }

  /** A row with children: as the modder left it; filtered, a folder is open but for one the modder shut under the filter. */
  private state(node: LibraryNode, filtered: boolean): vscode.TreeItemCollapsibleState {
    const key = this.openKey(node) ?? "";
    return (filtered ? this.opened.isOpenNarrowed(key, true) : this.opened.isOpen(key)) ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed;
  }

  refresh(): void {
    this.holds.clear();
    markLibrary();
    this.changed.fire(undefined);
  }

  get filterText(): string | undefined {
    return this.filter?.text;
  }

  /** Narrows the tree in place, keeping its folders; an empty text clears it. */
  setFilter(text: string): void {
    this.filter = wordFilter(text);
    this.opened.narrow(!!this.filter);
    void vscode.commands.executeCommand("setContext", "redcode.libraryFiltered", !!this.filter);
    if (this.view) {
      const state = this.filter ? { filter: { words: this.filter.text } } : {};
      this.view.message = viewMessage(state);
      this.view.description = viewWord(state);
    }
    this.refresh();
  }

  getChildren(node?: LibraryNode): LibraryNode[] {
    if (!node) {
      const root = readLibraryRoot();
      this.root = root;
      markLibrary(root);
      if (!root) return [];
      if (!fs.existsSync(root)) return [{ kind: "line", label: "The Library's folder is missing", description: root, icon: "warning" }];
      const nodes = this.listing(root);
      if (nodes.length) return nodes;
      if (this.filter) return [{ kind: "line", label: emptyText({ filter: { words: this.filter.text } }) ?? "", icon: "info" }];
      return [{ kind: "line", label: "Empty so far", description: "Add to Library puts items here", icon: "info" }];
    }
    if (node.kind === "folder") return this.listing(node.dir);
    if (node.kind === "item") return itemLines(node.item);
    return [];
  }

  private listing(dir: string): LibraryNode[] {
    const l = listLibraryFolder(dir);
    const f = this.filter;
    return [
      ...l.folders.filter((d) => !f || this.holdsMatch(d, 0)).map((d): LibraryNode => ({ kind: "folder", dir: d })),
      ...l.items.filter((i) => !f || this.itemMatches(i)).map((i): LibraryNode => ({ kind: "item", item: i })),
      ...l.models.filter((m) => !f || this.modelMatches(m)).map((m): LibraryNode => ({ kind: "model", file: m })),
    ];
  }

  /** A path under the Library's root, as the filter reads it. */
  private relative(p: string): string {
    return this.root ? path.relative(this.root, p) : p;
  }

  private itemMatches(i: LibraryItem): boolean {
    return !!this.filter?.test(this.relative(i.dir), i.name, i.main);
  }

  private modelMatches(file: string): boolean {
    return !!this.filter?.test(this.relative(file));
  }

  private holdsMatch(dir: string, depth: number): boolean {
    const known = this.holds.get(dir);
    if (known !== undefined) return known;
    const l = listLibraryFolder(dir);
    const found = l.items.some((i) => this.itemMatches(i)) || l.models.some((m) => this.modelMatches(m)) || (depth < 16 && l.folders.some((d) => this.holdsMatch(d, depth + 1)));
    this.holds.set(dir, found);
    return found;
  }

  getTreeItem(node: LibraryNode): vscode.TreeItem {
    switch (node.kind) {
      case "folder": {
        // Filtered, the folders open, so the matches show, but for one the modder shut; the id changes with the filter, so
        // each takes its state from here.
        // Without it, each is as the modder left it (VS Code would bring it back shut after Clear the Filter).
        const t = new vscode.TreeItem(path.basename(node.dir), this.state(node, !!this.filter));
        if (this.filter) t.id = `f:${this.filter.text}:${node.dir}`;
        t.iconPath = vscode.ThemeIcon.Folder;
        t.contextValue = "libfolder";
        t.tooltip = node.dir;
        return t;
      }
      case "item": {
        const i = node.item;
        const t = new vscode.TreeItem(i.name, this.state(node, false));
        const other = i.tool && i.tool !== "REDcode" && i.tool !== "redcode-mcp" ? i.tool : undefined;
        t.description = [i.kind || "item", other].filter(Boolean).join(" · ");
        t.iconPath = new vscode.ThemeIcon(i.kind === "bake" ? "layers" : i.kind === "prop" ? "package" : i.kind === "weathering" ? "paintcan" : i.addable ? "file-symlink-file" : "archive");
        // A sound is EDGEwave's: with EDGEwave installed, its own commands add it to a project or put it on its Desk (#45).
        const sound = !i.addable && i.kind === "sound" && edgewaveInstalled();
        t.contextValue = i.addable ? "libitem.add" : sound ? "libitem.sound" : "libitem";
        const tip = new vscode.MarkdownString();
        tip.appendMarkdown(`**${i.name}**\n\n`);
        tip.appendText(`${i.kind || "item"}${i.version !== undefined ? `, version ${i.version}` : ""}${i.tool ? `, by ${i.tool}` : ""}\n`);
        if (i.main) tip.appendText(`${i.main}\n`);
        tip.appendText(path.dirname(i.dir));
        if (sound) tip.appendMarkdown("\n\n_Add to Project and Edit on the Desk go through EDGEwave._");
        else if (i.kind === "weathering") tip.appendMarkdown("\n\n_A recipe: EDGEfab puts it on a prop's part._");
        else if (!i.addable) tip.appendMarkdown(`\n\n_${i.kind === "bake" ? "EDGEbuilder" : i.kind === "sound" ? "EDGEwave" : other ?? "Its own tool"} adds it to a project._`);
        t.tooltip = tip;
        if (i.addable && i.main) t.command = { command: "redcode.library.open", title: "Open", arguments: [node] };
        return t;
      }
      case "model": {
        const t = new vscode.TreeItem(path.basename(node.file), vscode.TreeItemCollapsibleState.None);
        t.iconPath = new vscode.ThemeIcon("file-binary");
        t.contextValue = /\.(glb|gltf)$/i.test(node.file) ? "libmodel.glb" : "libmodel";
        t.tooltip = node.file;
        t.resourceUri = vscode.Uri.file(node.file);
        if (/\.(glb|gltf)$/i.test(node.file)) t.command = { command: "vscode.openWith", title: "Open", arguments: [vscode.Uri.file(node.file), "redcode.mesh"] };
        return t;
      }
      case "line": {
        const t = new vscode.TreeItem(node.label, vscode.TreeItemCollapsibleState.None);
        t.description = node.description;
        if (node.icon) t.iconPath = new vscode.ThemeIcon(node.icon);
        t.contextValue = "libline";
        return t;
      }
    }
  }
}

function itemLines(i: LibraryItem): LibraryNode[] {
  const lines: LibraryNode[] = [];
  const words = KindWords[i.kind] ?? (i.kind ? `a ${i.kind}` : "an item");
  lines.push({ kind: "line", label: i.tool && i.tool !== "REDcode" && i.tool !== "redcode-mcp" ? `${words}, from ${i.tool}` : words, ...(i.main ? { description: i.main } : {}) });
  if (i.version !== undefined) lines.push({ kind: "line", label: `version ${i.version}` });
  return lines;
}

const fileOfLibrary = (node: LibraryNode): string | undefined => (node.kind === "folder" ? node.dir : node.kind === "item" ? node.item.dir : node.kind === "model" ? node.file : undefined);

/** The item's main file in its source/archive. */
function mainFileOf(item: LibraryItem): string | undefined {
  if (!item.main) return undefined;
  const f = path.join(item.dir, "source", "archive", ...item.main.split("\\"));
  return fs.existsSync(f) ? f : undefined;
}

/** Asks once before files the project has are replaced; true to go on. */
async function confirmClashes(clashes: string[], what: string): Promise<boolean> {
  if (!clashes.length) return true;
  const shown = clashes.slice(0, 10).map((f) => `  ${f}`).join("\n");
  const more = clashes.length > 10 ? `\n  and ${clashes.length - 10} more` : "";
  const answer = await vscode.window.showWarningMessage(
    `${what} would replace ${clashes.length === 1 ? "1 file" : `${clashes.length} files`} the project already has, which did not come from it.`,
    { modal: true, detail: `${shown}${more}\n\nA project's files are often your own edits.` },
    "Replace",
  );
  return answer === "Replace";
}

function requireProject(host: LibraryHost): { name: string; dir: string } | undefined {
  const p = host.project();
  if (!p) {
    void vscode.window.showInformationMessage("REDcode: open a REDcode project to add Library items to it.", "Open Folder").then((a) => {
      if (a) void vscode.commands.executeCommand("vscode.openFolder");
    });
  }
  return p;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The view's commands. */
export function registerLibraryView(context: vscode.ExtensionContext, host: LibraryHost, setUp: () => Promise<string | undefined>): LibraryTree {
  const tree = new LibraryTree();
  const view = vscode.window.createTreeView("redcode.library", { treeDataProvider: tree, showCollapseAll: true });
  tree.view = view;
  context.subscriptions.push(tree.followOpen(view));
  markLibrary();

  const addToProject = async (node?: LibraryNode) => {
    if (node?.kind !== "item") return;
    const p = requireProject(host);
    if (!p) return;
    const root = readLibraryRoot();
    if (!root) return;
    const plan = planAddToProject(node.item.dir, p.dir);
    if (!(await confirmClashes(plan.clashes, `Adding ${plan.item.name}`))) return;
    const r = addItemToProject(plan, root, p.dir);
    host.log(`Library: ${r.replaced ? "updated" : "added"} ${plan.item.name} (version ${plan.item.version ?? 1}) in ${p.name}: ${r.files} files${r.removed ? `, ${r.removed} earlier files removed` : ""}`);
    const main = plan.item.main && path.join(p.dir, "source", "archive", ...plan.item.main.split("\\"));
    await host.projectChanged(main && fs.existsSync(main) ? main : undefined);
    const a = await vscode.window.showInformationMessage(`REDcode: ${r.replaced ? "updated" : "added"} ${plan.item.name} in ${p.name}: ${plural(r.files, "file")}.`, "Pack and Play");
    if (a) await vscode.commands.executeCommand("redcode.packAndPlay");
  };

  const refreshProject = async () => {
    const p = requireProject(host);
    if (!p) return;
    const root = readLibraryRoot();
    if (!root) {
      void vscode.window.showInformationMessage("REDcode: no EDGE Library is set up yet.");
      return;
    }
    const states = projectLibraryState(p.dir, root);
    const missing = states.filter((s) => s.state === "missing");
    const newer = states.filter((s) => s.state === "newer" && s.item);
    const gone = missing.length ? ` Not in the Library any more: ${missing.map((m) => m.entry.path).join(", ")}.` : "";
    if (!states.length) {
      void vscode.window.showInformationMessage(`REDcode: ${p.name} has nothing REDcode added from the Library.`);
      return;
    }
    if (!newer.length) {
      void vscode.window.showInformationMessage(`REDcode: everything ${p.name} took from the Library is up to date.${gone}`);
      return;
    }
    const picked = await vscode.window.showQuickPick(
      newer.map((s) => ({ label: s.item!.name, description: `version ${s.entry.version} → ${s.item!.version ?? 1}`, detail: s.entry.path, picked: true, s })),
      { canPickMany: true, title: `Refresh ${p.name} from the Library`, placeHolder: "Items with a newer version in the Library" },
    );
    if (!picked?.length) return;
    const plans: AddToProjectPlan[] = picked.map((x) => planAddToProject(x.s.item!.dir, p.dir));
    if (!(await confirmClashes(plans.flatMap((pl) => pl.clashes), "Refreshing"))) return;
    let files = 0;
    for (const plan of plans) files += addItemToProject(plan, root, p.dir).files;
    host.log(`Library: refreshed ${plans.map((pl) => pl.item.name).join(", ")} in ${p.name}`);
    await host.projectChanged();
    void vscode.window.showInformationMessage(`REDcode: refreshed ${plural(plans.length, "item")} in ${p.name}: ${plural(files, "file")}.${gone}`);
  };

  const wrap = (fn: (node?: LibraryNode) => Promise<void>) => async (node?: LibraryNode) => {
    try {
      await fn(node);
    } catch (e) {
      void vscode.window.showErrorMessage(`REDcode: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const filterInput = async () => {
    await vscode.commands.executeCommand("redcode.library.focus");
    // With no Library set up there is nothing to filter: the view's own Set Up the Library... says what to do.
    if (!readLibraryRoot()) return;
    showViewInput({
      title: "Filter the Library",
      placeholder: "Words of an item's name or path: jacket, props chair (empty clears the filter)",
      prompt: "Items and models with every word in their name or path, in any order, any case; the folders stay. Enter or click away keeps the filter.",
      value: tree.filterText ?? "",
      delay: 150,
      apply: (text) => tree.setFilter(text),
    });
  };

  context.subscriptions.push(
    view,
    vscode.commands.registerCommand("redcode.library.refresh", () => tree.refresh()),
    vscode.commands.registerCommand("redcode.library.filter", filterInput),
    vscode.commands.registerCommand("redcode.library.filterOn", filterInput),
    // The palette's way in, named for the view; it shows the view first, as the button's does.
    vscode.commands.registerCommand("redcode.library.filterFromPalette", filterInput),
    vscode.commands.registerCommand("redcode.library.clearFilter", () => tree.setFilter("")),
    vscode.commands.registerCommand(
      "redcode.library.setUp",
      wrap(async () => {
        if (await setUp()) tree.refresh();
      }),
    ),
    vscode.commands.registerCommand("redcode.library.addToProject", wrap(addToProject)),
    vscode.commands.registerCommand("redcode.library.refreshProject", wrap(refreshProject)),
    vscode.commands.registerCommand(
      "redcode.library.open",
      wrap(async (node) => {
        if (node?.kind !== "item") return;
        const f = mainFileOf(node.item);
        if (!f) throw new Error(`${node.item.name}'s main file is not in its source/archive`);
        await host.openFile(f);
      }),
    ),
    // EDGEwave's sound items (#45): its own commands, given the item's folder. A folder that is not a sound item, or
    // is outside the Library, does nothing there.
    ...(
      [
        ["redcode.library.soundToProject", "edgewave.library.addToProject"],
        ["redcode.library.soundOnDesk", "edgewave.library.editOnDesk"],
      ] as const
    ).map(([ours, theirs]) =>
      vscode.commands.registerCommand(
        ours,
        wrap(async (node) => {
          if (node?.kind !== "item") return;
          if (!edgewaveInstalled()) throw new Error("EDGEwave is not installed: it adds sounds to a project and edits them on its Desk");
          await vscode.commands.executeCommand(theirs, node.item.dir);
        }),
      ),
    ),
    // EDGEwave installed or removed: the sound items' buttons follow.
    vscode.extensions.onDidChange(() => tree.refresh()),
    vscode.commands.registerCommand(
      "redcode.library.reveal",
      wrap(async (node) => {
        const f = node && fileOfLibrary(node);
        if (f) await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(f));
      }),
    ),
  );
  return tree;
}
