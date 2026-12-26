// The LocKeys view (C5 V4): the game's on-screen texts, read offline through REDbridge 0.10.0's loc.*
// methods, with the open project's own onscreens entries over them. A Search finds texts by LocKey,
// secondary key or words, and its hits stay in the view; a Filter narrows those hits by the exact words
// typed. Each hit copies its LocKey or goes into the project's onscreens file.
// A hover shows the text behind LocKey#... in tweak, YAML, JSON, Lua and Redscript files.
// See docs/design/view.md, V4.

import * as vscode from "vscode";
import type { BridgeClient } from "./bridgeClient";
import type { LocEntry } from "./types";
import { showViewInput } from "./viewInputBox";
import { emptyText, num, viewMessage, viewWord, wordFilter, type ViewState, type WordFilter } from "./viewSearchFilter";

export type LocNode = { kind: "entry"; entry: LocEntry } | { kind: "note"; text: string };

/** Results a search asks for. */
const SearchCap = 500;

/** The language texts are shown in (redcode.loc.language). */
export function locLanguage(): string {
  return vscode.workspace.getConfiguration("redcode").get<string>("loc.language", "en-us") || "en-us";
}

/** How a mod refers to the entry: LocKey#<number>, or LocKey#<secondary key> for an entry with no number. */
export function locKeyOf(e: LocEntry): string {
  return `LocKey#${e.key !== "0" ? e.key : (e.secondaryKey ?? e.key)}`;
}

/** The text an entry shows: the female variant, or the male one when that is all there is. */
export function locTextOf(e: LocEntry): string {
  return e.female || e.male;
}

/** Escapes Markdown in game text for a hover or tooltip. */
const md = (s: string) => s.replace(/[\\`*_[\]<>#|]/g, "\\$&").replace(/\r?\n/g, "  \n");

function entryMarkdown(e: LocEntry): vscode.MarkdownString {
  const m = new vscode.MarkdownString(undefined, true);
  m.appendMarkdown(`**${locKeyOf(e)}**${e.secondaryKey && e.key !== "0" ? ` · \`${md(e.secondaryKey)}\`` : ""} · ${e.source === "ep1" ? "Phantom Liberty" : e.source === "project" ? `project, ${md(e.file ?? "")}` : "base game"}\n\n`);
  if (e.female && e.male && e.female !== e.male) {
    m.appendMarkdown(`*female* ${md(e.female)}\n\n*male* ${md(e.male)}`);
  } else {
    m.appendMarkdown(md(locTextOf(e)) || "*(empty)*");
  }
  return m;
}

/** True when every typed word is in the entry's LocKey, its secondary key or its text (either variant). */
export function locEntryMatches(f: WordFilter, e: LocEntry): boolean {
  return f.test(locKeyOf(e), e.secondaryKey, e.female, e.male);
}

export class LocTree implements vscode.TreeDataProvider<LocNode> {
  private readonly changed = new vscode.EventEmitter<LocNode | undefined>();
  readonly onDidChangeTreeData = this.changed.event;
  private results: { query: string; total: number; items: LocEntry[] } | undefined;
  /** The Filter over the search's hits; it stays when the search is cleared or run again. */
  private filter: WordFilter | undefined;
  view: vscode.TreeView<LocNode> | undefined;

  constructor(
    private readonly getBridge: () => BridgeClient | undefined,
    private readonly projectDir: () => string | undefined,
  ) {}

  bridge(): BridgeClient {
    const b = this.getBridge();
    if (!b?.running) throw new Error("The REDbridge process is not running.");
    return b;
  }

  /** The words of the search the view stands for: the one with hits, or the one that failed. */
  get query(): string | undefined {
    return this.results?.query ?? this.failed?.query;
  }

  refresh(): void {
    this.changed.fire(undefined);
  }

  /** Searches in the current language; an empty query clears the results. */
  async search(query: string): Promise<void> {
    const q = query.trim();
    this.typed = q;
    this.failed = undefined;
    if (!q) {
      this.results = undefined;
      this.showSummary();
      this.refresh();
      return;
    }
    try {
      const r = await vscode.window.withProgress({ location: { viewId: "redcode.lockeys" }, title: "Searching LocKeys" }, () => this.bridge().locSearch(q, locLanguage(), SearchCap, this.projectDir()));
      if (this.typed !== q) return; // a newer search won
      this.results = { query: q, total: r.total, items: r.items };
    } catch (e) {
      if (this.typed !== q) return;
      // The hits of an earlier search go: the header names the search that failed, never an older one.
      this.results = undefined;
      this.failed = { query: q, why: e instanceof Error ? e.message : String(e) };
    }
    this.showSummary();
    this.refresh();
  }

  /** The words of the search last asked for, so an answer for an older one is dropped. */
  private typed = "";
  /** The last search, when it has no answer, and why: for the header, the box's words and a run again. */
  private failed: { query: string; why: string } | undefined;

  /** Runs the search again, after a language change or a save of the project's onscreens. */
  async rerun(): Promise<void> {
    const q = this.query;
    if (q) await this.search(q);
  }

  /** The Filter... button and Clear the Filter, and the palette's ways in, named for the view. */
  commands(): vscode.Disposable[] {
    const filterInput = async () => {
      await vscode.commands.executeCommand("redcode.lockeys.focus");
      showViewInput({
        title: "Filter LocKeys",
        placeholder: "Words of the LocKey, the secondary key or the text (empty clears the filter)",
        prompt: "Narrows the search's hits to those with every word, in any order, any case. Enter or click away keeps the filter.",
        value: this.filter?.text ?? "",
        delay: 150,
        apply: (text) => this.setFilter(text),
      });
    };
    return [
      vscode.commands.registerCommand("redcode.filterLocKeys", filterInput),
      vscode.commands.registerCommand("redcode.filterLocKeysOn", filterInput),
      vscode.commands.registerCommand("redcode.clearLocKeysFilter", () => this.setFilter("")),
      // A bare "Search..." or "Filter..." says nothing in the palette: these carry the view's name and show it first.
      vscode.commands.registerCommand("redcode.searchLocKeysFromPalette", () => vscode.commands.executeCommand("redcode.searchLocKeys")),
      vscode.commands.registerCommand("redcode.filterLocKeysFromPalette", filterInput),
    ];
  }

  /** Narrows the hits shown; an empty text clears it. The search is not run again. */
  setFilter(text: string): void {
    this.filter = wordFilter(text);
    this.showSummary();
    this.refresh();
  }

  private shown(): LocEntry[] {
    const items = this.results?.items ?? [];
    const f = this.filter;
    return f ? items.filter((e) => locEntryMatches(f, e)) : items;
  }

  private showSummary(): void {
    void vscode.commands.executeCommand("setContext", "redcode.lockeysSearched", !!(this.results || this.failed));
    void vscode.commands.executeCommand("setContext", "redcode.lockeysFiltered", !!this.filter);
    if (!this.view) return;
    const r = this.results;
    this.view.description = viewWord(this.state(), locLanguage());
    this.view.message = viewMessage(this.state(), {
      notes: [r && r.total > r.items.length ? `the first ${num(r.items.length)} shown; add words to the search to see the rest` : undefined],
    });
  }

  private state(): ViewState {
    const r = this.results;
    const f = this.failed;
    const search = r ? { words: r.query, found: r.total, held: r.items.length } : f ? { words: f.query, note: `failed: ${f.why}` } : undefined;
    return { ...(search ? { search } : {}), ...(this.filter ? { filter: { words: this.filter.text } } : {}) };
  }

  getTreeItem(node: LocNode): vscode.TreeItem {
    if (node.kind === "note") {
      const item = new vscode.TreeItem(node.text, vscode.TreeItemCollapsibleState.None);
      item.iconPath = new vscode.ThemeIcon("info");
      return item;
    }
    const e = node.entry;
    const text = locTextOf(e).replace(/\s+/g, " ").trim();
    const item = new vscode.TreeItem(text.length > 120 ? `${text.slice(0, 117)}…` : text || "(empty)", vscode.TreeItemCollapsibleState.None);
    item.id = `${e.source}:${e.key}:${e.secondaryKey ?? ""}:${e.file ?? ""}`;
    item.description = locKeyOf(e) + (e.source === "project" ? " · project" : e.source === "ep1" ? " · PL" : "");
    item.tooltip = entryMarkdown(e);
    item.iconPath = new vscode.ThemeIcon(e.source === "project" ? "edit" : "symbol-string");
    item.contextValue = e.source === "project" ? "locEntryProject" : "locEntry";
    item.command = { command: "redcode.openLocEntry", title: "Open", arguments: [node] };
    return item;
  }

  getChildren(node?: LocNode): LocNode[] {
    // With no search the view shows its welcome; a search that shows nothing says which of the two emptied it, in one row.
    if (node || !this.results) return [];
    const shown = this.shown();
    if (shown.length === 0) return [{ kind: "note", text: emptyText(this.state()) ?? "" }];
    return shown.map((entry): LocNode => ({ kind: "entry", entry }));
  }
}

/** Hover on LocKey#... : the text in the current language, the project's own when it has one. */
export class LocHover implements vscode.HoverProvider {
  constructor(
    private readonly getBridge: () => BridgeClient | undefined,
    private readonly projectDir: () => string | undefined,
  ) {}

  async provideHover(document: vscode.TextDocument, position: vscode.Position): Promise<vscode.Hover | undefined> {
    const range = document.getWordRangeAtPosition(position, /LocKey#[\w\-.]+/);
    const b = this.getBridge();
    if (!range || !b?.running) return undefined;
    const key = document.getText(range);
    let entry: LocEntry | null | undefined;
    try {
      entry = (await b.locGet([key], locLanguage(), this.projectDir()))[key];
    } catch {
      return undefined;
    }
    const m = entry ? entryMarkdown(entry) : new vscode.MarkdownString(`**${md(key)}** has no text in ${locLanguage()}.`);
    // Trusted for the Search link; the game's text has its Markdown characters escaped.
    m.isTrusted = true;
    m.appendMarkdown(`\n\n[Search in LocKeys](command:redcode.searchLocKeys?${encodeURIComponent(JSON.stringify([key]))})`);
    return new vscode.Hover(m, range);
  }
}
