// Which folders of a side bar view are open, kept by the view itself (found by EDGEfx, its efccda6, 2026-12-21).
// VS Code forgets a row's open or closed state once a Filter or a Search has taken the row out of the view: when the
// row comes back, after Clear the Filter or Clear the Search, it takes the state its TreeItem gives, as a new row
// does. So a view notes here what the modder opens and closes (TreeView.onDidExpandElement and
// onDidCollapseElement) and gives each folder its state back from here.
//
// While a filter or a search is on, the view opens folders by itself so the matches show. One the modder shuts then
// stays shut, whatever they type next and after Clear too (the owner's rule for every EDGE tool, 2026-12-25), and one
// they open stays open. VS Code sends those events only for what the modder does, never for a row drawn open (tried
// in VS Code 2026-12-25), so the folders the filter opened by itself go back to what the modder had. No VS Code
// imports, so scripts/unit.mjs checks it, and EDGEanim bundles it as it bundles viewSearchFilter.ts.

/** What OpenRows.follow needs of a TreeView: its expand and collapse events. vscode.TreeView fits it. */
export interface ExpandEvents<T> {
  onDidExpandElement(listener: (e: { readonly element: T }) => unknown): { dispose(): unknown };
  onDidCollapseElement(listener: (e: { readonly element: T }) => unknown): { dispose(): unknown };
}

export class OpenRows {
  /** The keys whose state is not the view's default: the open ones where folders start closed, the closed ones where they start open. */
  private readonly differ = new Set<string>();
  /** What the modder opened and shut since the filter or the search came on; undefined with neither on. */
  private byHand: Map<string, boolean> | undefined;

  /** openAtFirst: whether the view's folders start open, as EDGEanim's Desk and Library do. */
  constructor(readonly openAtFirst = false) {}

  /** Says whether a filter or a search is on, before the view is drawn again. Off forgets which rows were shut under it. */
  narrow(on: boolean): void {
    if (!on) this.byHand = undefined;
    else this.byHand ??= new Map();
  }

  /** Notes a row the modder opened or closed. A row with no key notes nothing. */
  note(key: string | undefined, open: boolean): void {
    if (key === undefined) return;
    this.byHand?.set(key, open);
    if (open === this.openAtFirst) this.differ.delete(key);
    else this.differ.add(key);
  }

  /** Whether the folder is open, as the modder left it, or as the view starts. */
  isOpen(key: string): boolean {
    return this.differ.has(key) !== this.openAtFirst;
  }

  /** The same while a filter or a search is on: as the modder left it since then, else as the view opens it by itself. */
  isOpenNarrowed(key: string, byItself: boolean): boolean {
    return this.byHand?.get(key) ?? byItself;
  }

  /** Follows a view's expand and collapse events, keyed by keyOf (undefined for rows not to keep). Dispose it with the view. */
  follow<T>(view: ExpandEvents<T>, keyOf: (row: T) => string | undefined): { dispose(): void } {
    const subs = [view.onDidExpandElement((e) => this.note(keyOf(e.element), true)), view.onDidCollapseElement((e) => this.note(keyOf(e.element), false))];
    return { dispose: () => subs.forEach((s) => s.dispose()) };
  }
}
