// The TweakDB view (C5 V3): the game's TweakDB as shipped, read offline through REDbridge 0.8.0's
// tweakdb.* methods. Record types with their counts, each opening to its records grouped by the
// first part of the path; a Filter on record paths (REDbridge's tweakdb.search, which matches exactly
// that: every typed word in the path, any case); a hover on record paths in YAML and
// .tweak files. The first TweakDB call loads it in the bridge, about 12 s, so the view says so.
// See docs/design/view.md, V3.

import * as vscode from "vscode";
import type { BridgeClient } from "./bridgeClient";
import { flatIs, matchKey, readClaims, readFileClaims, type FileClaim, type TweakClaim, type TweakMatch } from "./opens";
import { OpenRows } from "./openRows";
import { mainFlats, shortType, shortValue } from "./tweakYaml";
import type { TweakRecordFull, TweakTypes } from "./types";
import { showViewInput } from "./viewInputBox";
import { num, viewMessage, viewWord, wordFilter } from "./viewSearchFilter";

export interface TweakRef {
  id: string;
  path: string | null;
  type: string;
}

export type TweakNode =
  | { kind: "type"; type: string; count: number; records?: TweakRef[] }
  | { kind: "group"; type: string; prefix: string; records: TweakRef[] }
  | { kind: "record"; ref: TweakRef; claims?: TweakClaim[] }
  | { kind: "note"; text: string };

/** Records a group shows; past this, the filter narrows. */
const GroupCap = 2000;
/** Results the filter asks for. */
const FilterCap = 5000;

/** TweakDB through the bridge, cached for as long as the bridge process runs. */
export class TweakDb {
  private types: Promise<TweakTypes> | undefined;
  private byType = new Map<string, Promise<TweakRef[]>>();
  private records = new Map<string, Promise<TweakRecordFull | undefined>>();
  private matching = new Map<string, Promise<Set<string>>>();
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidLoad = this.changed.event;
  loaded = false;

  constructor(private readonly getBridge: () => BridgeClient | undefined) {}

  bridge(): BridgeClient {
    const b = this.getBridge();
    if (!b?.running) throw new Error("The REDbridge process is not running.");
    return b;
  }

  /** Forgets everything, for a restarted bridge. */
  reset(): void {
    this.types = undefined;
    this.byType.clear();
    this.records.clear();
    this.matching.clear();
    this.loaded = false;
  }

  allTypes(): Promise<TweakTypes> {
    this.types ??= this.bridge()
      .tweakTypes()
      .then((t) => {
        this.loaded = true;
        this.changed.fire();
        return t;
      })
      .catch((e) => {
        this.types = undefined;
        throw e;
      });
    return this.types;
  }

  /** The records of exactly this type, in pages; tweakdb.records includes subtypes, which other nodes show. */
  recordsOf(type: string): Promise<TweakRef[]> {
    let p = this.byType.get(type);
    if (!p) {
      p = (async () => {
        const out: TweakRef[] = [];
        for (let offset = 0; ; offset += 20000) {
          const page = await this.bridge().tweakRecords({ type, offset, limit: 20000 });
          out.push(...page.items.filter((r) => r.type === type).map((r) => ({ id: r.id, path: r.path, type: r.type })));
          if (offset + page.items.length >= page.total || page.items.length === 0) break;
        }
        return out;
      })();
      p.catch(() => this.byType.delete(type));
      this.byType.set(type, p);
    }
    return p;
  }

  /** The ids of the records a claim matches: its type with subtypes, and the flat's value when it names one. */
  idsMatching(m: TweakMatch): Promise<Set<string>> {
    const key = matchKey(m);
    let p = this.matching.get(key);
    if (!p) {
      p = (async () => {
        const ids = new Set<string>();
        for (let offset = 0; ; offset += 20000) {
          const page = await this.bridge().tweakRecords({ type: m.type, ...(m.flat ? { flats: [m.flat] } : {}), offset, limit: 20000 });
          for (const r of page.items) if (!m.flat || flatIs(r.flats?.[m.flat], m.is)) ids.add(r.id);
          if (offset + page.items.length >= page.total || page.items.length === 0) break;
        }
        return ids;
      })();
      p.catch(() => this.matching.delete(key));
      this.matching.set(key, p);
    }
    return p;
  }

  /** One record with its flats and LocKey text, or undefined when there is none at that path. */
  record(pathOrId: string): Promise<TweakRecordFull | undefined> {
    let p = this.records.get(pathOrId);
    if (!p) {
      p = this.bridge()
        .tweakRecord(pathOrId, true)
        .catch((e: Error) => {
          if (/No TweakDB record/.test(e.message)) return undefined;
          this.records.delete(pathOrId);
          throw e;
        });
      this.records.set(pathOrId, p);
    }
    return p;
  }
}

/** The records and game files other tools open (the open contract, src/opens.ts, REDcode issue #22), read from every installed extension. */
export class TweakClaims {
  private list: TweakClaim[] = [];
  /** The types of game files other tools open (issue #70). */
  files: readonly FileClaim[] = [];

  constructor(
    private readonly db: TweakDb,
    private readonly log: (line: string) => void,
  ) {
    this.reload();
  }

  /** Reads the claims again, after extensions were installed or removed. */
  reload(): void {
    const said = (m: string) => this.log(`Open contract: ${m}`);
    this.list = readClaims(vscode.extensions.all, said);
    this.files = readFileClaims(vscode.extensions.all, said);
  }

  get all(): readonly TweakClaim[] {
    return this.list;
  }

  /** The claims on each record, by record id; records no tool claims are left out. A claim whose type the bridge refuses is logged and skipped. */
  async of(refs: readonly { id: string }[]): Promise<Map<string, TweakClaim[]>> {
    const out = new Map<string, TweakClaim[]>();
    for (const claim of this.list) {
      let ids: Set<string>;
      try {
        ids = await this.db.idsMatching(claim.tweakdb);
      } catch (e) {
        this.log(`Open contract: ${claim.extension}'s claim on ${claim.tweakdb.type}: ${(e as Error).message}`);
        continue;
      }
      for (const r of refs) {
        if (!ids.has(r.id)) continue;
        const list = out.get(r.id) ?? [];
        if (!list.some((c) => c.extension === claim.extension && c.command === claim.command)) list.push(claim);
        out.set(r.id, list);
      }
    }
    return out;
  }
}

export class TweakTree implements vscode.TreeDataProvider<TweakNode> {
  private readonly changed = new vscode.EventEmitter<TweakNode | undefined>();
  readonly onDidChangeTreeData = this.changed.event;
  private filtered: { text: string; total: number; byType: Map<string, TweakRef[]> } | undefined;
  view: vscode.TreeView<TweakNode> | undefined;
  /** The whole tree's open types and groups, so one the filter hid comes back open after Clear the Filter (VS Code forgets it). */
  private readonly opened = new OpenRows();

  constructor(
    private readonly db: TweakDb,
    private readonly claims: TweakClaims,
  ) {}

  refresh(): void {
    this.changed.fire(undefined);
  }

  /** Follows the modder opening and closing types and groups, under a filter too. */
  followOpen(view: vscode.TreeView<TweakNode>): vscode.Disposable {
    return this.opened.follow(view, (node) => (node.kind === "type" ? `type:${node.type}` : node.kind === "group" ? `group:${node.type}:${node.prefix}` : undefined));
  }

  /** A type or group as the modder left it; filtered, open but for one they shut under the filter. */
  private state(key: string, filtered = false): vscode.TreeItemCollapsibleState {
    return (filtered ? this.opened.isOpenNarrowed(key, true) : this.opened.isOpen(key)) ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed;
  }

  get filter(): string | undefined {
    return this.filtered?.text;
  }

  /** The text last typed, so an answer for an older keystroke is dropped. */
  private typed = "";
  /** A note after the header: a filter too short to run, or one that failed. */
  private note: string | undefined;

  /** The Filter... button and Clear the Filter. */
  commands(): vscode.Disposable[] {
    return [
      vscode.commands.registerCommand("redcode.filterTweakDB", () => this.filterInput()),
      vscode.commands.registerCommand("redcode.filterTweakDBOn", () => this.filterInput()),
      vscode.commands.registerCommand("redcode.clearTweakDBFilter", () => this.applyFilter("")),
      // The palette's way in, named for the view since a bare "Filter..." there says nothing; it shows the view first.
      vscode.commands.registerCommand("redcode.filterTweakDBFromPalette", async () => {
        await vscode.commands.executeCommand("redcode.tweakdb.focus");
        this.filterInput();
      }),
    ];
  }

  private filterInput(): void {
    try {
      this.db.bridge();
    } catch {
      void vscode.window.showWarningMessage('REDcode: the bridge is not running, so TweakDB cannot be filtered. Run "REDcode: Restart REDbridge".');
      return;
    }
    showViewInput({
      title: "Filter TweakDB",
      placeholder: "Words of a record path: jacket, quadra type66, Items.Preset (empty clears the filter)",
      prompt: "Record paths with every word, in any order, any case. The first filter loads TweakDB, about 12 s. Enter or click away keeps the filter.",
      value: this.filtered?.text ?? "",
      delay: 350,
      apply: (text) => this.applyFilter(text),
    });
  }

  /** Narrows the tree to records whose path has every typed word; an empty text clears it. */
  async applyFilter(text: string): Promise<void> {
    const f = wordFilter(text);
    this.typed = f?.text ?? "";
    this.note = undefined;
    try {
      if (!f) {
        this.filtered = undefined;
      } else if (f.text.replace(/\s/g, "").length < 2) {
        this.note = "Give the filter at least two letters.";
        this.showHeader();
        return;
      } else {
        await this.loadWithProgress();
        // tweakdb.search: every word in the record's path, any case (REDbridge's BridgeApi.TweakDB.cs), so a Filter as it is.
        const r = await this.db.bridge().tweakSearch(f.text, undefined, FilterCap);
        if (this.typed !== f.text) return; // a newer keystroke won
        const byType = new Map<string, TweakRef[]>();
        for (const item of r.items) {
          const list = byType.get(item.type) ?? [];
          list.push({ id: item.id, path: item.path, type: item.type });
          byType.set(item.type, list);
        }
        this.filtered = { text: f.text, total: r.total, byType };
      }
    } catch (e) {
      this.note = `Filter failed: ${e instanceof Error ? e.message : String(e)}`;
    }
    this.opened.narrow(!!this.filtered);
    void vscode.commands.executeCommand("setContext", "redcode.tweakdbFiltered", !!this.filtered);
    this.showHeader();
    this.refresh();
  }

  /** The header: the filter, what the cap left out, an empty list's reason. */
  private showHeader(): void {
    if (!this.view) return;
    const f = this.filtered;
    const shown = f ? [...f.byType.values()].reduce((n, l) => n + l.length, 0) : 0;
    const state = f ? { filter: { words: f.text } } : {};
    this.view.description = viewWord(state);
    this.view.message = viewMessage(state, {
      empty: !!f && f.total === 0,
      notes: [f && f.total > shown ? `the first ${num(shown)} of ${num(f.total)} records shown; add words to see the rest` : undefined, this.note],
    });
  }

  /** The first load takes about 12 s in the bridge: show it in the view rather than look frozen. */
  async loadWithProgress(): Promise<TweakTypes> {
    if (this.db.loaded) return this.db.allTypes();
    if (this.view) this.view.message = "Loading TweakDB from the game, about 12 seconds the first time…";
    try {
      return await vscode.window.withProgress({ location: { viewId: "redcode.tweakdb" }, title: "Loading TweakDB" }, () => this.db.allTypes());
    } finally {
      this.showHeader();
    }
  }

  getTreeItem(node: TweakNode): vscode.TreeItem {
    switch (node.kind) {
      case "type": {
        const item = new vscode.TreeItem(shortType(node.type), this.state(`type:${node.type}`, !!node.records));
        item.id = `${this.filtered ? `f:${this.filtered.text}:` : ""}type:${node.type}`;
        item.description = num(node.count);
        item.tooltip = `${node.type}\n${num(node.count)} records`;
        item.iconPath = new vscode.ThemeIcon("symbol-class");
        item.contextValue = "tweakType";
        return item;
      }
      case "group": {
        const item = new vscode.TreeItem(node.prefix, this.state(`group:${node.type}:${node.prefix}`));
        item.id = `group:${node.type}:${node.prefix}`;
        item.description = num(node.records.length);
        item.iconPath = new vscode.ThemeIcon("folder", new vscode.ThemeColor("redcode.folder"));
        return item;
      }
      case "record": {
        const label = node.ref.path ?? node.ref.id;
        const item = new vscode.TreeItem(this.filtered || !node.ref.path ? label : label.slice(label.indexOf(".") + 1), vscode.TreeItemCollapsibleState.None);
        item.id = `${this.filtered ? `f:${this.filtered.text}:` : ""}record:${node.ref.id}`;
        item.description = node.ref.path ? undefined : "unnamed";
        item.tooltip = `${label}\n${node.ref.type}\n${node.ref.id}`;
        item.iconPath = new vscode.ThemeIcon("symbol-field");
        item.contextValue = "tweakRecord";
        item.command = { command: "redcode.openTweakRecord", title: "Open Record", arguments: [node.ref.path ?? node.ref.id] };
        // A record another tool claims opens in that tool on a click; Open Record stays in the menu.
        const claim = node.claims?.[0];
        if (claim) {
          item.contextValue = "tweakRecord.claimed";
          item.command = { command: claim.command, title: `Open in ${claim.title}`, arguments: [node.ref.path ?? node.ref.id] };
          item.tooltip += `\nClick opens it in ${claim.title}`;
        }
        return item;
      }
      case "note": {
        const item = new vscode.TreeItem(node.text, vscode.TreeItemCollapsibleState.None);
        item.iconPath = new vscode.ThemeIcon("info");
        return item;
      }
    }
  }

  async getChildren(node?: TweakNode): Promise<TweakNode[]> {
    try {
      this.db.bridge();
    } catch {
      return [];
    }
    if (!node) {
      if (this.filtered) {
        return [...this.filtered.byType]
          .sort((a, b) => shortType(a[0]).localeCompare(shortType(b[0])))
          .map(([type, records]): TweakNode => ({ kind: "type", type, count: records.length, records }));
      }
      const types = await this.loadWithProgress();
      return types.types.slice().sort((a, b) => shortType(a.type).localeCompare(shortType(b.type))).map((t): TweakNode => ({ kind: "type", type: t.type, count: t.count }));
    }
    if (node.kind === "type") {
      const records = node.records ?? (await this.db.recordsOf(node.type));
      return this.withClaims(this.grouped(node.type, records, !!node.records));
    }
    if (node.kind === "group") return this.withClaims(this.capped(node.records));
    return [];
  }

  /** Record nodes with the tools that claim them, so a click opens the tool. */
  private async withClaims(nodes: TweakNode[]): Promise<TweakNode[]> {
    if (this.claims.all.length === 0) return nodes;
    const records = nodes.flatMap((n) => (n.kind === "record" ? [n.ref] : []));
    if (records.length === 0) return nodes;
    const claims = await this.claims.of(records);
    return nodes.map((n) => (n.kind === "record" && claims.has(n.ref.id) ? { ...n, claims: claims.get(n.ref.id) } : n));
  }

  /** Records under a type: grouped by the part of the path before the first dot when there are many. */
  private grouped(type: string, records: TweakRef[], flat: boolean): TweakNode[] {
    const sorted = records.slice().sort((a, b) => (a.path ?? "~" + a.id).localeCompare(b.path ?? "~" + b.id));
    if (flat || sorted.length <= 200) return this.capped(sorted);
    const groups = new Map<string, TweakRef[]>();
    for (const r of sorted) {
      const prefix = r.path ? r.path.slice(0, Math.max(0, r.path.indexOf(".")) || r.path.length) : "(unnamed)";
      const list = groups.get(prefix) ?? [];
      list.push(r);
      groups.set(prefix, list);
    }
    if (groups.size === 1) return this.capped(sorted);
    return [...groups].map(([prefix, list]): TweakNode => ({ kind: "group", type, prefix, records: list }));
  }

  private capped(records: TweakRef[]): TweakNode[] {
    const shown = records.slice(0, GroupCap).map((ref): TweakNode => ({ kind: "record", ref }));
    if (records.length > GroupCap) shown.push({ kind: "note", text: `${num(records.length - GroupCap)} more: ${this.filtered ? "add words to the filter" : "use the filter"} to see them` });
    return shown;
  }
}

/** Hover on record paths in YAML and .tweak files: the type and the main flats. Only once TweakDB is loaded, so a hover never starts the 12 s load. */
export class TweakHover implements vscode.HoverProvider {
  constructor(private readonly db: TweakDb) {}

  async provideHover(document: vscode.TextDocument, position: vscode.Position): Promise<vscode.Hover | undefined> {
    if (!this.db.loaded) return undefined;
    const range = document.getWordRangeAtPosition(position, /[A-Za-z_][\w]*(?:\.[\w$]+)+/);
    if (!range) return undefined;
    const path = document.getText(range);
    let record: TweakRecordFull | undefined;
    try {
      record = await this.db.record(path);
    } catch {
      return undefined;
    }
    if (!record) return undefined;
    const md = new vscode.MarkdownString(undefined, true);
    // Trusted for the Open record link; flat values have their Markdown characters escaped.
    md.isTrusted = true;
    md.appendMarkdown(`**${record.path}** · ${shortType(record.type)}\n\n`);
    for (const f of mainFlats(record)) md.appendMarkdown(`\`${f.name}\` ${shortValue(f.value).replace(/[\\`*_[\]<>]/g, "\\$&")}  \n`);
    md.appendMarkdown(`\n[Open record](command:redcode.openTweakRecord?${encodeURIComponent(JSON.stringify([record.path ?? record.id]))})`);
    return new vscode.Hover(md, range);
  }
}
