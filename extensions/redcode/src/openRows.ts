// Which folders of a side bar view are open, kept by the view itself (found by EDGEfx, its efccda6, 2026-12-21).
// VS Code forgets a row's open or closed state once a Filter or a Search has taken the row out of the view: when the
// row comes back, after Clear the Filter or Clear the Search, it takes the state its TreeItem gives, as a new row
// does. So a view notes here what the modder opens and closes (TreeView.onDidExpandElement and
// onDidCollapseElement) and gives each folder its state back from here. A row only a filter or a search draws has
// no key, so the folders the filter opened by itself go back to what the modder had. No VS Code imports, so
// scripts/unit.mjs checks it, and EDGEanim bundles it as it bundles viewSearchFilter.ts.

/** What OpenRows.follow needs of a TreeView: its expand and collapse events. vscode.TreeView fits it. */
export interface ExpandEvents<T> {
  onDidExpandElement(listener: (e: { readonly element: T }) => unknown): { dispose(): unknown };
  onDidCollapseElement(listener: (e: { readonly element: T }) => unknown): { dispose(): unknown };
}

export class OpenRows {
  /** The keys whose state is not the view's default: the open ones where folders start closed, the closed ones where they start open. */
  private readonly differ = new Set<string>();

  /** openAtFirst: whether the view's folders start open, as EDGEanim's Desk and Library do. */
  constructor(readonly openAtFirst = false) {}

  /** Notes a row the modder opened or closed. No key (a row only a filter or a search draws) notes nothing. */
  note(key: string | undefined, open: boolean): void {
    if (key === undefined) return;
    if (open === this.openAtFirst) this.differ.delete(key);
    else this.differ.add(key);
  }

  /** Whether the folder is open, as the modder left it, or as the view starts. */
  isOpen(key: string): boolean {
    return this.differ.has(key) !== this.openAtFirst;
  }

  /** Follows a view's expand and collapse events, keyed by keyOf (undefined for rows not to keep). Dispose it with the view. */
  follow<T>(view: ExpandEvents<T>, keyOf: (row: T) => string | undefined): { dispose(): void } {
    const subs = [view.onDidExpandElement((e) => this.note(keyOf(e.element), true)), view.onDidCollapseElement((e) => this.note(keyOf(e.element), false))];
    return { dispose: () => subs.forEach((s) => s.dispose()) };
  }
}
