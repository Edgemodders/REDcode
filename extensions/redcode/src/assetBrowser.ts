// The Game Assets view: the archive folder tree, one level per request to the bridge, with Search and
// Filter (the owner's rule of 2026-12-20, EDGEweb's CLAUDE.md "Search and Filter in the tools' side bar
// views"). Search decides what is in the view: game files by loose words, and clothing items by in-game
// name or TweakDB id (REDcode issue #28), each item with its meshes under it. Filter narrows whatever
// the view shows, the whole tree or the hits, by exactly what was typed in the path (an item's name or id
// too). The header line and the empty text are viewSearchFilter.ts's, which every side bar view shares.

import * as path from "node:path";
import * as vscode from "vscode";
import { folderChildren, indexFiles, itemPasses, searchWords, type FileIndex, type SearchWords } from "./assetHits";
import type { BridgeClient } from "./bridgeClient";
import { meshesByBody, type ItemEntry, type ItemIndex } from "./itemSearch";
import { claimsForFile, type FileClaim } from "./opens";
import { OpenRows } from "./openRows";
import { isGameTexture } from "./textureViewer";
import { compileFilter, type TreeFilter } from "./treeFilter";
import { count, emptyText, num, viewHeader, viewWord, type ViewState } from "./viewSearchFilter";
import type { GameFileInfo } from "./types";

/** The rows the commands take: a folder or a file, in the plain tree, the filtered one or the hits. */
export type AssetNode =
  | { kind: "folder"; path: string; name: string; files: number; scope?: string }
  | { kind: "file"; file: GameFileInfo; scope?: string; detail?: string };

/** The search's own rows: the Items and Files groups, an item, an item's body, and a note (loading, more, empty). */
type HitRow =
  | { kind: "group"; which: "items" | "files"; label: string }
  | { kind: "item"; item: ItemEntry }
  | { kind: "body"; item: ItemEntry; body: Body }
  | { kind: "note"; id: string; label: string; icon: string; tooltip?: string };

export type AssetRow = AssetNode | HitRow;

type Body = "feminine" | "masculine" | "any";
const BodyNames: Record<Body, string> = { feminine: "Feminine", masculine: "Masculine", any: "Any body" };

/** The most files a filter or a search reads from the bridge; a narrower pattern finds the rest. */
const FileCap = 5000;
/** Up to this many files, the folders of a filtered tree or of the hits open by themselves. */
const ExpandUpTo = 300;
/** The item hits a search keeps, in edgemat-core's order (whole-phrase hits first). */
const MaxItems = 20;
/** Letters a search needs: shorter ones match too much of 580,000 files. */
const SearchMin = 3;

/** An item's meshes for each body, as file rows. The files are bare (no archive or size): only their paths are known. */
interface ItemMeshes {
  bodies: { body: Body; files: { file: GameFileInfo; appearances: string[] }[] }[];
  warnings: string[];
}

interface FilterState {
  filter: TreeFilter;
  /** Over the whole game: the files the bridge found for the filter's longest fragment, narrowed by the filter. Undefined while it reads. */
  files?: GameFileInfo[];
  index?: FileIndex;
  /** When the bridge stopped at the cap: how many paths it looked through, of how many. */
  capped?: { looked: number; total: number };
  /** Over the whole game the filter needs two letters besides * and ?. */
  tooShort?: boolean;
  error?: string;
  /** While the bridge reads the files, so a refresh does not ask twice. */
  reading?: boolean;
}

interface SearchState {
  words: SearchWords;
  tooShort?: boolean;
  /** Undefined while the bridge reads. */
  files?: GameFileInfo[];
  capped?: { looked: number; total: number };
  /** How many items matched, and the first MaxItems of them; undefined while the item names load. */
  itemsFound?: number;
  items?: ItemEntry[];
  itemsFailed?: string;
  meshes: Map<string, ItemMeshes | "reading" | { error: string }>;
  error?: string;
}

const bareFile = (name: string): GameFileInfo => ({ name, archive: "", size: 0, hash: "" });

export class AssetBrowser implements vscode.TreeDataProvider<AssetRow> {
  private readonly changed = new vscode.EventEmitter<AssetRow | undefined>();
  readonly onDidChangeTreeData = this.changed.event;
  private filterState: FilterState | undefined;
  private searchState: SearchState | undefined;
  /** The view, for its header (TreeView.message). */
  view?: vscode.TreeView<AssetRow>;
  /** The plain tree's open folders, so one a filter or a search hid comes back open after Clear (VS Code forgets it). */
  private readonly opened = new OpenRows();

  constructor(
    private readonly getBridge: () => BridgeClient | undefined,
    private readonly items: ItemIndex,
    private readonly log: (line: string) => void = () => undefined,
    /** The types of files other tools open, for a file's Open In... (src/opens.ts). */
    private readonly claims: () => readonly FileClaim[] = () => [],
  ) {}

  refresh(): void {
    this.opened.narrow(!!this.filterState || !!this.searchState);
    this.changed.fire(undefined);
    this.updateHeader();
  }

  /** Follows the modder opening and closing rows, the filtered tree's and the hits' too. */
  followOpen(view: vscode.TreeView<AssetRow>): vscode.Disposable {
    return this.opened.follow(view, (row) => this.openKey(row));
  }

  private openKey(row: AssetRow): string | undefined {
    if (row.kind === "folder") return row.path.toLowerCase();
    if (row.kind === "group") return `group:${row.which}`;
    if (row.kind === "item") return `item:${row.item.id}`;
    return row.kind === "body" ? `item:${row.item.id}:${row.body}` : undefined;
  }

  /** A hit's or a filtered folder's state: as the modder left it since the filter or search came on, else as given. */
  private narrowed(row: AssetRow, byItself: boolean): vscode.TreeItemCollapsibleState {
    return this.opened.isOpenNarrowed(this.openKey(row) ?? "", byItself) ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed;
  }

  /**
   * Draws the view again, and reads again what the filter or the search could not read: the bridge was
   * down or restarting, or the read failed. The Refresh button and a bridge that comes back call it.
   */
  reload(): void {
    const s = this.searchState;
    // With the bridge down, setSearch would clear the search: it waits for the bridge's own reload.
    if (s && !s.tooShort && (s.error || s.itemsFailed) && this.getBridge()?.running) {
      void this.setSearch(s.words.query);
      return;
    }
    this.refresh();
    const f = this.filterState;
    if (!s && f && !f.files && !f.tooShort && !f.reading) {
      f.error = undefined;
      void this.readFilterFiles();
    }
  }

  get filterPattern(): string {
    return this.filterState?.filter.pattern ?? "";
  }

  get searchQuery(): string {
    return this.searchState?.words.query ?? "";
  }

  /**
   * The files the view narrows to, for a folder's Add to Project and Extract: the hit files under the
   * filter, or the filtered files; undefined for the plain tree.
   */
  shownFiles(): GameFileInfo[] | undefined {
    const s = this.searchState;
    if (s) return (s.files ?? []).filter((f) => !this.filterState || this.filterState.filter.test(f.name));
    return this.filterState?.files;
  }

  // ---- filter -----------------------------------------------------------------------------

  /**
   * Narrows the view to what matches pattern; an empty pattern clears the filter and keeps the hits. Over
   * the hits this is local; over the whole game the bridge searches for the pattern's longest plain fragment
   * (at most FileCap paths) and the full pattern narrows those.
   */
  async setFilter(pattern: string): Promise<void> {
    const filter = compileFilter(pattern);
    this.filterState = filter && { filter };
    this.refresh();
    // Over the hits the filter is local; over the whole game it reads the files once.
    if (filter && !this.searchState) await this.readFilterFiles();
  }

  /**
   * The filter's files over the whole game, read from the bridge (the plain tree's filter). With the bridge
   * down it reads nothing, and reload() reads when the bridge is back.
   */
  private async readFilterFiles(): Promise<void> {
    const state = this.filterState;
    const bridge = this.getBridge();
    if (!state || state.reading || !bridge?.running) return;
    if (state.filter.seed.length < 2) {
      // Over 580,000 files, the search needs something to look for besides wildcards.
      state.tooShort = true;
      this.refresh();
      return;
    }
    state.reading = true;
    try {
      const hits = await bridge.search(state.filter.seed, FileCap);
      if (this.filterState !== state) return; // a newer keystroke won
      state.files = hits.items.filter((f) => state.filter.test(f.name));
      state.index = indexFiles(state.files);
      state.capped = hits.total > hits.items.length ? { looked: hits.items.length, total: hits.total } : undefined;
    } catch (e) {
      state.error = e instanceof Error ? e.message : String(e);
    } finally {
      state.reading = false;
    }
    if (this.filterState === state) this.refresh();
  }

  // ---- search -----------------------------------------------------------------------------

  /**
   * Puts the search's hits in the view: the game files whose path holds every word, and the clothing items
   * whose in-game name, id or slot does. An empty query clears the search and keeps the filter.
   */
  async setSearch(query: string): Promise<void> {
    const words = searchWords(query);
    const bridge = this.getBridge();
    if (!words || !bridge?.running) {
      this.searchState = undefined;
      this.refresh();
      // The filter goes back to narrowing the whole game, which it reads once (or reload() does, once the bridge is back).
      if (this.filterState && !this.filterState.files && !this.filterState.tooShort) await this.readFilterFiles();
      return;
    }
    const state: SearchState = { words, meshes: new Map() };
    this.searchState = state;
    if (words.query.replace(/\s/g, "").length < SearchMin) {
      state.tooShort = true;
      this.refresh();
      return;
    }
    // Item names: at once when loaded, else after the first load (about 15 s), which runs behind the view.
    const loaded = this.items.loaded(bridge);
    if (loaded) this.takeItems(state, loaded);
    else
      void this.items.load(bridge).then(
        (all) => {
          if (this.searchState !== state) return;
          this.takeItems(state, all);
          this.refresh();
        },
        (e) => {
          if (this.searchState !== state) return;
          state.itemsFailed = e instanceof Error ? e.message : String(e);
          this.log(`Search: item names could not be loaded: ${state.itemsFailed}`);
          this.refresh();
        },
      );
    this.refresh();
    try {
      // REDbridge's archive.search looks for one plain substring: the longest word, then every word narrows.
      const hits = await bridge.search(words.seed, FileCap);
      if (this.searchState !== state) return;
      state.files = hits.items.filter((f) => words.test(f.name));
      state.capped = hits.total > hits.items.length ? { looked: hits.items.length, total: hits.total } : undefined;
    } catch (e) {
      if (this.searchState !== state) return;
      state.error = e instanceof Error ? e.message : String(e);
      state.files = [];
    }
    this.refresh();
  }

  private takeItems(state: SearchState, all: ItemEntry[]): void {
    const hits = this.items.search(all, state.words.query);
    state.itemsFound = hits.length;
    state.items = hits.slice(0, MaxItems);
  }

  /** Reads an item's meshes once, when it is opened (about 1.75 s), kept with the search; the view is drawn again after. */
  private async readMeshes(s: SearchState, item: ItemEntry): Promise<void> {
    const bridge = this.getBridge();
    if (!bridge?.running || s.meshes.has(item.id)) return;
    s.meshes.set(item.id, "reading");
    try {
      const m = await this.items.meshes(bridge, item);
      const bodies = meshesByBody(m).map((g) => {
        const files: { file: GameFileInfo; appearances: string[] }[] = [];
        for (const x of g.meshes) {
          const had = files.find((y) => y.file.name.toLowerCase() === x.mesh.toLowerCase());
          if (had) had.appearances.push(x.appearance);
          else files.push({ file: bareFile(x.mesh), appearances: [x.appearance] });
        }
        return { body: g.body as Body, files };
      });
      for (const w of m.warnings) this.log(`Search: ${item.id}: ${w}`);
      s.meshes.set(item.id, { bodies, warnings: m.warnings });
    } catch (e) {
      s.meshes.set(item.id, { error: e instanceof Error ? e.message : String(e) });
    }
    if (this.searchState === s) this.refresh();
  }

  // ---- header -----------------------------------------------------------------------------

  /** The search and the filter as the header and the empty text name them. */
  private viewState(): ViewState {
    const out: ViewState = {};
    const s = this.searchState;
    if (s) {
      const notes: string[] = [];
      if (s.tooShort) notes.push(`give it at least ${SearchMin} letters`);
      else {
        if (!s.files) notes.push("reading the game's files");
        if (!s.items && !s.itemsFailed) notes.push("loading item names, about 15 s the first time");
        if (s.itemsFailed) notes.push("item names could not be loaded");
        if (s.capped) notes.push(`only the first ${num(s.capped.looked)} of ${num(s.capped.total)} paths with "${s.words.seed}" looked through`);
        if ((s.itemsFound ?? 0) > MaxItems) notes.push(`the first ${MaxItems} of ${count(s.itemsFound!, "item")} kept`);
        if (s.error) notes.push(`failed: ${s.error}`);
      }
      // A count only once both lists are read (or the item names failed): until then the brackets say what is still reading.
      const read = !s.tooShort && !!s.files && (!!s.items || !!s.itemsFailed);
      out.search = { words: s.words.query, found: read ? s.files!.length + (s.itemsFound ?? 0) : undefined, note: notes.join("; ") || undefined };
    }
    const f = this.filterState;
    if (f) {
      let note: string | undefined;
      let within: string | undefined;
      if (!s) {
        if (f.tooShort) note = "give it at least two letters besides * and ?, such as *.mesh or osprey";
        else if (f.error) note = `failed: ${f.error}`;
        else if (!f.files) note = "reading the game's files";
        else if (f.capped) {
          note = `only the first ${num(f.capped.looked)} of ${num(f.capped.total)} paths with "${f.filter.seed}" looked through; type more letters in a row to see the rest`;
          within = `in the first ${num(f.capped.looked)} paths with "${f.filter.seed}"`;
        }
      }
      out.filter = { words: f.filter.pattern, note, within };
    }
    return out;
  }

  private updateHeader(): void {
    if (this.view) {
      const state = this.viewState();
      this.view.message = viewHeader(state);
      this.view.description = viewWord(state);
    }
    void vscode.commands.executeCommand("setContext", "redcode.assetsFiltered", !!this.filterState);
    void vscode.commands.executeCommand("setContext", "redcode.assetsSearched", !!this.searchState);
  }

  // ---- rows -------------------------------------------------------------------------------

  /** A part of an id that changes with the search and the filter, so VS Code does not reuse an old row's open state. */
  private idBase(): string {
    return `${this.searchState ? `s:${this.searchState.words.query}:` : ""}${this.filterState ? `f:${this.filterState.filter.pattern}:` : ""}`;
  }

  private note(id: string, label: string, icon = "info", tooltip?: string): HitRow {
    return { kind: "note", id, label, icon, tooltip };
  }

  /** A folder's rows in an indexed list of files. */
  private indexed(index: FileIndex, folderPath: string, scope: string): AssetNode[] {
    const c = folderChildren(index, folderPath);
    return [
      ...c.folders.map((r): AssetNode => ({ kind: "folder", path: r.path, name: r.name, files: r.files, scope })),
      ...c.files.map((file): AssetNode => ({ kind: "file", file, scope })),
    ];
  }

  /** The hits under the filter: the files by path, the items by in-game name or TweakDB id. */
  private shownHits(s: SearchState): { files: GameFileInfo[]; items: ItemEntry[] } {
    const f = this.filterState?.filter;
    return { files: (s.files ?? []).filter((x) => !f || f.test(x.name)), items: (s.items ?? []).filter((item) => itemPasses(f, item)) };
  }

  private hitsIndex?: { files: GameFileInfo[]; index: FileIndex };
  /** The shown hit files by folder, kept while the list is the same. */
  private hitIndex(files: GameFileInfo[]): FileIndex {
    const same = this.hitsIndex && this.hitsIndex.files.length === files.length && this.hitsIndex.files.every((x, i) => x === files[i]);
    if (!same) this.hitsIndex = { files, index: indexFiles(files) };
    return this.hitsIndex!.index;
  }

  private searchRoot(s: SearchState): AssetRow[] {
    if (s.tooShort) return [this.note("short", `Give the search at least ${SearchMin} letters.`)];
    const { files, items } = this.shownHits(s);
    const rows: AssetRow[] = [];
    if (!s.items && !s.itemsFailed) rows.push(this.note("loading-items", "Loading item names", "loading~spin", "The first time for a game version takes about 15 seconds. Files come when they are loaded."));
    if (items.length) rows.push({ kind: "group", which: "items", label: `Items (${num(items.length)})` });
    if (!s.files) rows.push(this.note("loading-files", "Searching the game's files", "loading~spin"));
    else if (files.length) rows.push({ kind: "group", which: "files", label: `Files (${num(files.length)})` });
    if (!rows.length) {
      const text = emptyText(this.viewState());
      if (text) rows.push(this.note("empty", text));
    }
    return rows;
  }

  private filterRoot(f: FilterState): AssetRow[] {
    if (f.tooShort) return [this.note("short", "Give the filter at least two letters besides * and ?, such as *.mesh or osprey.")];
    if (f.error) return [this.note("error", `The filter failed: ${f.error}`, "error")];
    if (!f.files) return [this.note("loading-files", "Searching the game's files", "loading~spin")];
    if (!f.files.length) {
      // Capped: 'Nothing matches the filter "f" in the first 5,000 paths with "seed".', and how to see the rest.
      const text = emptyText(this.viewState())! + (f.capped ? " Type more letters in a row." : "");
      return [this.note("empty", text)];
    }
    return this.indexed(f.index!, "", "filter");
  }

  private async itemChildren(s: SearchState, item: ItemEntry, body?: Body): Promise<AssetRow[]> {
    await this.readMeshes(s, item);
    const m = s.meshes.get(item.id);
    if (!m || m === "reading") return [this.note(`${item.id}:reading`, "Reading its meshes", "loading~spin")];
    if ("error" in m) return [this.note(`${item.id}:error`, "Its meshes could not be read", "error", m.error)];
    // An item the filter keeps (by its name or id) shows every mesh it wears.
    const shown = m.bodies.filter((b) => b.files.length);
    if (!shown.length) return [this.note(`${item.id}:none`, "No meshes found for this item", "info", m.warnings.join("; ") || undefined)];
    const fileRows = (b: (typeof shown)[number]) =>
      b.files.map((x): AssetNode => ({ kind: "file", file: x.file, scope: `item:${item.id}:${b.body}`, detail: `${BodyNames[b.body]}, appearance ${x.appearances.join(", ")}` }));
    if (body) return fileRows(shown.find((b) => b.body === body) ?? { body, files: [] });
    if (shown.length === 1) return fileRows(shown[0]);
    return shown.map((b): HitRow => ({ kind: "body", item, body: b.body }));
  }

  getTreeItem(node: AssetRow): vscode.TreeItem {
    const base = this.idBase();
    switch (node.kind) {
      case "note": {
        const item = new vscode.TreeItem(node.label, vscode.TreeItemCollapsibleState.None);
        item.id = `${base}note:${node.id}`;
        item.iconPath = new vscode.ThemeIcon(node.icon);
        item.tooltip = node.tooltip ?? node.label;
        return item;
      }
      case "group": {
        const item = new vscode.TreeItem(node.label, this.narrowed(node, true));
        item.id = `${base}group:${node.which}`;
        item.iconPath = new vscode.ThemeIcon(node.which === "items" ? "tag" : "files");
        item.tooltip = node.which === "items" ? "Clothing items by in-game name or TweakDB id, each with the meshes it wears" : "Game files whose path holds every word";
        item.contextValue = "searchGroup";
        return item;
      }
      case "item": {
        const it = node.item;
        const item = new vscode.TreeItem(it.name ?? it.id, this.narrowed(node, false));
        item.id = `${base}item:${it.id}`;
        item.description = [it.name ? it.id : "", it.slot].filter(Boolean).join("  ");
        item.tooltip = `${it.name ? `${it.name}\n` : ""}${it.id}${it.slot ? `\nSlot: ${it.slot}` : ""}\nOpen it to see the meshes it wears.`;
        item.iconPath = new vscode.ThemeIcon("tag");
        item.contextValue = "searchItem";
        return item;
      }
      case "body": {
        const item = new vscode.TreeItem(BodyNames[node.body], this.narrowed(node, true));
        item.id = `${base}item:${node.item.id}:${node.body}`;
        item.iconPath = new vscode.ThemeIcon("person");
        item.contextValue = "searchBody";
        return item;
      }
      case "folder": {
        // The plain tree's as the modder left them; the filtered tree's and the hits' open when they are few, but for
        // the ones the modder shut.
        const plain = this.opened.isOpen(node.path.toLowerCase()) ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed;
        const item = new vscode.TreeItem(node.name, node.scope ? this.narrowed(node, this.openFolders()) : plain);
        // Filtered, searched and plain folders differ in their children, so their ids must too.
        item.id = `${node.scope ? `${base}${node.scope}:` : ""}${node.path.toLowerCase()}`;
        item.description = num(node.files);
        item.tooltip = `${node.path}\n${num(node.files)} files`;
        item.iconPath = folderIcon();
        item.contextValue = "assetFolder";
        return item;
      }
      case "file": {
        const f = node.file;
        const item = new vscode.TreeItem(path.basename(f.name), vscode.TreeItemCollapsibleState.None);
        if (node.scope) item.id = `${base}${node.scope}:${f.name.toLowerCase()}`;
        item.description = node.detail ?? `${num(f.size)} B`;
        item.tooltip = f.archive ? `${f.name}\n${f.archive}\n${num(f.size)} bytes, hash ${f.hash}` : `${f.name}${node.detail ? `\n${node.detail}` : ""}`;
        item.iconPath = iconFor(f.name);
        if (isGameTexture(f.name)) {
          item.contextValue = "assetFile.texture";
          item.command = { command: "redcode.openTexture", title: "Open Texture", arguments: [node] };
        } else {
          // Other extensions' menus match the kind, as in the Project view (REDcode issue #15, docs/api.md).
          // A file of another type that a tool opens is .claimed, for Open In... (issue #70); the kinds above keep
          // their name, as released menus match it whole, and the context key redcode.claimedKinds says which are claimed.
          item.contextValue = "assetFile" + (/\.(mesh|mlsetup|mltemplate)$/i.exec(f.name)?.[0].toLowerCase() ?? (claimsForFile(f.name, this.claims()).length ? ".claimed" : ""));
          item.command = { command: "redcode.openAssetInEditor", title: "Open in Editor", arguments: [node] };
        }
        return item;
      }
    }
  }

  /** Whether folders in the filtered tree or the hits start open: when the files shown are few. */
  private openFolders(): boolean {
    const shown = this.shownFiles();
    return !!shown && shown.length <= ExpandUpTo;
  }

  async getChildren(node?: AssetRow): Promise<AssetRow[]> {
    const bridge = this.getBridge();
    if (!bridge?.running || node?.kind === "file" || node?.kind === "note") {
      return [];
    }
    const s = this.searchState;
    if (s) {
      if (!node) return this.searchRoot(s);
      if (node.kind === "group") {
        const hits = this.shownHits(s);
        if (node.which === "files") return this.indexed(this.hitIndex(hits.files), "", "files");
        return hits.items.map((item): HitRow => ({ kind: "item", item }));
      }
      if (node.kind === "item") return this.itemChildren(s, node.item);
      if (node.kind === "body") return this.itemChildren(s, node.item, node.body);
      return this.indexed(this.hitIndex(this.shownHits(s).files), node.path, "files");
    }
    if (node && node.kind !== "folder") return [];
    if (this.filterState) {
      if (!node) return this.filterRoot(this.filterState);
      return this.filterState.index ? this.indexed(this.filterState.index, node.path, "filter") : [];
    }
    const result = await bridge.tree(node?.path ?? "");
    return [
      ...result.folders.map((f): AssetNode => ({ kind: "folder", path: f.path, name: f.name, files: f.files })),
      ...result.files.map((file): AssetNode => ({ kind: "file", file })),
    ];
  }

  /** Every file under a folder, walking the tree through the bridge. */
  async collect(bridge: BridgeClient, folderPath: string, onProgress?: (count: number) => void): Promise<GameFileInfo[]> {
    const files: GameFileInfo[] = [];
    const pending = [folderPath];
    while (pending.length > 0) {
      const result = await bridge.tree(pending.shift()!);
      files.push(...result.files);
      pending.push(...result.folders.map((f) => f.path));
      onProgress?.(files.length);
    }
    return files;
  }
}

/** The folder icon in REDcode's views, colored by the theme's redcode.folder color. */
export function folderIcon(id = "folder"): vscode.ThemeIcon {
  return new vscode.ThemeIcon(id, new vscode.ThemeColor("redcode.folder"));
}

/** A VS Code icon by file type. The game has about 150 extensions; these are the common groups. */
export function iconFor(name: string): vscode.ThemeIcon {
  const ext = path.extname(name).toLowerCase();
  switch (ext) {
    case ".xbm": case ".dds": case ".inkatlas": case ".cubemap": case ".texarray": return new vscode.ThemeIcon("file-media");
    case ".mesh": case ".w2mesh": case ".morphtarget": case ".rig": return new vscode.ThemeIcon("symbol-structure");
    case ".ent": case ".app": return new vscode.ThemeIcon("symbol-class");
    case ".anims": case ".animgraph": return new vscode.ThemeIcon("run");
    case ".wem": case ".bnk": case ".opuspak": return new vscode.ThemeIcon("unmute");
    case ".inkwidget": case ".inkmenu": case ".inkstyle": return new vscode.ThemeIcon("layout");
    case ".scene": case ".quest": case ".questphase": case ".journal": return new vscode.ThemeIcon("type-hierarchy");
    case ".streamingsector": case ".streamingblock": return new vscode.ThemeIcon("globe");
    case ".mi": case ".mt": case ".mlsetup": case ".mltemplate": case ".mlmask": return new vscode.ThemeIcon("color-mode");
    case ".json": case ".csv": case ".xml": return new vscode.ThemeIcon("json");
    default: return vscode.ThemeIcon.File;
  }
}
