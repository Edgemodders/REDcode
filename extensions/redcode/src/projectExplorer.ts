// The Project view: WolvenKit's source folders and their files, read from disk.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { folderIcon, iconFor } from "./assetBrowser";
import { madeClipOf } from "./library";
import { isExportable, isImportable, sourceFolderOf } from "./modkit";
import { OpenRows } from "./openRows";
import { compileFilter, type TreeFilter } from "./treeFilter";
import { emptyText, num, viewHeader, viewWord, type ViewState } from "./viewSearchFilter";
import { OptionalFolders, ProjectFolders, type ProjectFolderKey, type ProjectInfo } from "./project";

export type ProjectNode =
  | { kind: "project"; dir: string }
  | { kind: "root"; key: ProjectFolderKey; dir: string }
  | { kind: "folder"; dir: string }
  | { kind: "file"; file: string };

/** A row of the view: a node, or the one row that says the filter left nothing (under the project). */
export type ProjectRow = ProjectNode | { kind: "empty"; text: string };

const RootLabels: Record<ProjectFolderKey, string> = {
  archive: "Archive",
  raw: "Raw",
  resources: "Resources",
  customSounds: "Custom Sounds",
  scenes: "Scenes",
  packed: "Packed",
};

const RootHints: Record<ProjectFolderKey, string> = {
  archive: "Game files added to the project. Packed into the mod archive.",
  raw: "Exported files (glTF, PNG, JSON) and imports waiting to go back in.",
  resources: "Scripts, tweaks and other files copied into the game folder as they are.",
  customSounds: "REDmod custom sounds: the WAVs that source/resources/info.json names. A REDmod pack copies them into the mod.",
  scenes: "EDGEbuilder scenes (<name>.scene.json), arranged in the game. Not packed: EDGEbuilder bakes them into a sector.",
  packed: "Build output: the mod as the game loads it.",
};

export class ProjectExplorer implements vscode.TreeDataProvider<ProjectRow> {
  private readonly changed = new vscode.EventEmitter<ProjectRow | undefined>();
  readonly onDidChangeTreeData = this.changed.event;

  /** The filter, the matching files and the folders on the way to them, all as lower-case full paths. */
  private filtered: { filter: TreeFilter; files: Set<string>; folders: Set<string> } | undefined;

  /** The view, for its header (TreeView.message): the Project view has Filter only, as nothing beyond names is there to search. */
  view?: vscode.TreeView<ProjectRow>;

  /**
   * Which roots and folders are open, kept in the workspace so the tree comes back as it was after a reload. Keys are
   * the items' ids (root:archive, dir:<lower-case path>); a root is open unless it says false, a folder shut unless true.
   */
  private open: Record<string, boolean>;
  /** The folders shut and opened while the filter is on, which else opens every one. */
  private readonly narrowed = new OpenRows();

  constructor(
    private readonly getProject: () => ProjectInfo | undefined,
    private readonly state?: vscode.Memento,
  ) {
    this.open = state?.get<Record<string, boolean>>(ProjectExplorer.OpenKey) ?? {};
  }

  private static readonly OpenKey = "redcode.projectTreeOpen";

  /** Remembers a root or folder opened or shut (the tree view's expand and collapse events), under a filter too. */
  remember(node: ProjectRow, isOpen: boolean): void {
    if (node.kind === "empty") return;
    const id = node.kind === "root" ? `root:${node.key}` : node.kind === "folder" ? `dir:${node.dir.toLowerCase()}` : undefined;
    if (!id) return;
    this.narrowed.note(id, isOpen);
    if (node.kind === "root" ? isOpen : !isOpen) delete this.open[id];
    else this.open[id] = isOpen;
    void this.state?.update(ProjectExplorer.OpenKey, this.open);
  }


  refresh(): void {
    // Files come and go: a filter is matched again on every refresh.
    if (this.filtered) this.match(this.filtered.filter);
    this.changed.fire(undefined);
    this.updateHeader();
  }

  get filter(): { pattern: string; matches: number } | undefined {
    return this.filtered && { pattern: this.filtered.filter.pattern, matches: this.filtered.files.size };
  }

  /** Filters the tree to files whose path in the project matches pattern. An empty pattern clears it. */
  setFilter(pattern: string): { pattern: string; matches: number } | undefined {
    const filter = compileFilter(pattern);
    if (filter) this.match(filter);
    else this.filtered = undefined;
    this.narrowed.narrow(!!filter);
    this.changed.fire(undefined);
    this.updateHeader();
    return this.filter;
  }

  /** The header line ('Filter: "<words>"') and the context key that shows Clear the Filter. */
  private updateHeader(): void {
    const state: ViewState = this.filtered ? { filter: { words: this.filtered.filter.pattern } } : {};
    if (this.view) {
      this.view.message = viewHeader(state);
      this.view.description = viewWord(state);
    }
    void vscode.commands.executeCommand("setContext", "redcode.projectFiltered", !!this.filtered);
  }

  private match(filter: TreeFilter): void {
    const project = this.getProject();
    const files = new Set<string>();
    const folders = new Set<string>();
    if (project) {
      for (const key of Object.keys(ProjectFolders) as ProjectFolderKey[]) {
        const pending = [path.join(project.dir, ProjectFolders[key])];
        while (pending.length > 0) {
          const dir = pending.pop()!;
          let entries: fs.Dirent[];
          try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
          } catch {
            continue;
          }
          for (const e of entries) {
            const full = path.join(dir, e.name);
            if (e.isDirectory()) pending.push(full);
            else if (filter.test(path.relative(project.dir, full))) {
              files.add(full.toLowerCase());
              for (let d = path.dirname(full); d.length > project.dir.length; d = path.dirname(d)) folders.add(d.toLowerCase());
            }
          }
        }
      }
    }
    this.filtered = { filter, files, folders };
  }

  getTreeItem(node: ProjectRow): vscode.TreeItem {
    if (node.kind === "empty") {
      const item = new vscode.TreeItem(node.text, vscode.TreeItemCollapsibleState.None);
      item.id = `empty:${this.filtered?.filter.pattern ?? ""}`;
      item.iconPath = new vscode.ThemeIcon("info");
      item.tooltip = node.text;
      return item;
    }
    // Stable ids, so reveal() can find a node built fresh from a path.
    if (node.kind === "project") {
      const project = this.getProject();
      const item = new vscode.TreeItem(project?.name ?? path.basename(node.dir), vscode.TreeItemCollapsibleState.Expanded);
      item.id = "project";
      item.description = project ? `${project.modName}${project.version ? ` ${project.version}` : ""}` : undefined;
      item.tooltip = project ? `${project.file}${project.author ? `\n${project.author}` : ""}` : node.dir;
      item.iconPath = folderIcon("package");
      item.contextValue = "project";
      item.resourceUri = vscode.Uri.file(node.dir);
      return item;
    }
    if (node.kind === "root") {
      const item = new vscode.TreeItem(RootLabels[node.key], this.open[`root:${node.key}`] === false ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.Expanded);
      item.id = `root:${node.key}`;
      item.description = `${num(countFiles(node.dir))} files`;
      item.tooltip = `${RootHints[node.key]}\n${node.dir}`;
      item.iconPath = folderIcon(node.key === "packed" ? "package" : "folder-library");
      item.contextValue = "projectRoot" + this.tags(node.dir, true);
      return item;
    }
    if (node.kind === "folder") {
      // Filtered, the folders on the way to matches are open, but for one the modder shut; the id differs so VS Code
      // does not reuse the old state.
      const key = `dir:${node.dir.toLowerCase()}`;
      const open = this.filtered ? this.narrowed.isOpenNarrowed(key, true) : !!this.open[key];
      const item = new vscode.TreeItem(path.basename(node.dir), open ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed);
      item.id = `${this.filtered ? `f:${this.filtered.filter.pattern}:` : ""}dir:${node.dir.toLowerCase()}`;
      item.iconPath = folderIcon();
      item.contextValue = "projectFolder" + this.tags(node.dir, true);
      item.resourceUri = vscode.Uri.file(node.dir);
      return item;
    }
    const item = new vscode.TreeItem(path.basename(node.file), vscode.TreeItemCollapsibleState.None);
    item.id = `file:${node.file.toLowerCase()}`;
    item.iconPath = iconFor(node.file);
    // Textures open in the viewer on click, so they alone get the "Open in CR2W Editor" entry. Models get
    // "Edit in Blender"; the tree sets no resourceExtname for its items, so menus match the kind here.
    // Other extensions match .sound (EDGEwave) and .mlsetup (EDGEmat) for their entries; see docs/api.md.
    const kind = ProjectExplorer.Kinds.find(([re]) => re.test(node.file))?.[1] ?? "";
    // A made clip's record (REDcode issue #39): Add to Library makes the clip's anim item from it.
    const project = this.getProject();
    const clip = project && /\.edgefab\.json$/i.test(node.file) && madeClipOf(project.dir, node.file) ? ".clip" : "";
    item.contextValue = "projectFile" + kind + this.tags(node.file, false) + clip;
    item.resourceUri = vscode.Uri.file(node.file);
    item.tooltip = node.file;
    item.command = { command: "redcode.openProjectFile", title: "Open", arguments: [node] };
    return item;
  }

  /** The kind part of a project file's contextValue: "projectFile" + kind + tags. Other extensions' menus match it. */
  private static readonly Kinds: [RegExp, string][] = [
    [/\.xbm$/i, ".texture"],
    // A .mesh is a model too, with its own tag so an entry can leave GLB files out (REDcode issue #15).
    [/\.mesh$/i, ".model.mesh"],
    [/\.(glb|gltf)$/i, ".model"],
    [/\.(wem|wav|ogg|opus|mp3|flac)$/i, ".sound"],
    [/\.mlsetup$/i, ".mlsetup"],
    [/\.mltemplate$/i, ".mltemplate"],
  ];

  /** ".export" for what Export takes (under source/archive), ".archive" for the other files there, ".import" for what Import takes (under source/raw). Menus match on these. */
  private tags(p: string, folder: boolean): string {
    const project = this.getProject();
    const where = project ? sourceFolderOf(project, p) : undefined;
    if (where === "archive" && (folder || isExportable(p))) return ".export";
    if (where === "archive") return ".archive";
    if (where === "raw" && (folder || isImportable(p))) return ".import";
    return "";
  }

  getChildren(node?: ProjectRow): ProjectRow[] {
    const project = this.getProject();
    if (!project) {
      return [];
    }
    if (!node) {
      return [{ kind: "project", dir: project.dir }];
    }
    if (node.kind === "project") {
      const roots = (Object.keys(ProjectFolders) as ProjectFolderKey[])
        .map((key): ProjectNode => ({ kind: "root", key, dir: path.join(project.dir, ProjectFolders[key]) }))
        .filter((r) => r.kind !== "root" || !OptionalFolders.includes(r.key) || fs.existsSync(r.dir));
      if (!this.filtered) return roots;
      // Filtered, a root without matches is left out, and a filter that leaves nothing says so in one row.
      const shown = roots.filter((r) => r.kind === "root" && this.filtered!.folders.has(r.dir.toLowerCase()));
      return shown.length ? shown : [{ kind: "empty", text: emptyText({ filter: { words: this.filtered.filter.pattern } })! }];
    }
    if (node.kind === "file" || node.kind === "empty") {
      return [];
    }
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(node.dir, { withFileTypes: true });
    } catch {
      return [];
    }
    entries.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name));
    const f = this.filtered;
    return entries
      .filter((e) => !f || (e.isDirectory() ? f.folders : f.files).has(path.join(node.dir, e.name).toLowerCase()))
      .map((e): ProjectNode => (e.isDirectory() ? { kind: "folder", dir: path.join(node.dir, e.name) } : { kind: "file", file: path.join(node.dir, e.name) }));
  }

  /** The parent of a node, which TreeView.reveal needs to expand the way down to it. */
  getParent(node: ProjectRow): ProjectNode | undefined {
    if (node.kind === "empty") {
      const project = this.getProject();
      return project ? { kind: "project", dir: project.dir } : undefined;
    }
    if (node.kind === "project") {
      return undefined;
    }
    if (node.kind === "root") {
      const project = this.getProject();
      return project ? { kind: "project", dir: project.dir } : undefined;
    }
    return this.nodeFor(path.dirname(node.kind === "file" ? node.file : node.dir));
  }

  /** The node for a path inside the project: the project itself, a root, a folder or a file. */
  nodeFor(p: string): ProjectNode | undefined {
    const project = this.getProject();
    if (!project) {
      return undefined;
    }
    const full = path.resolve(p);
    if (full.toLowerCase() === path.resolve(project.dir).toLowerCase()) {
      return { kind: "project", dir: project.dir };
    }
    for (const key of Object.keys(ProjectFolders) as ProjectFolderKey[]) {
      const dir = path.resolve(project.dir, ProjectFolders[key]);
      if (full.toLowerCase() === dir.toLowerCase()) {
        return { kind: "root", key, dir };
      }
      if (full.toLowerCase().startsWith(dir.toLowerCase() + path.sep)) {
        return isDirectory(full) ? { kind: "folder", dir: full } : { kind: "file", file: full };
      }
    }
    return undefined;
  }
}

function isDirectory(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function countFiles(dir: string): number {
  let n = 0;
  const pending = [dir];
  while (pending.length > 0) {
    const current = pending.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (e.isDirectory()) {
        pending.push(path.join(current, e.name));
      } else {
        n++;
      }
    }
  }
  return n;
}
