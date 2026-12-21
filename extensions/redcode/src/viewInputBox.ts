// The input a view's Filter... or Search... button opens (the owner's rule of 2026-12-20): it starts with the
// current words, so they can be changed, applies them as the modder types (after a short pause) and at once on
// Enter, and keeps them when it closes; keys still waiting when it closes apply too, as the box says "click away
// keeps". An empty input clears. A tree view cannot hold an input box itself, so this is VS Code's own way to
// type into one. Every side bar view of REDcode's and EDGEanim's opens this one.

import * as vscode from "vscode";

export interface ViewInputOptions {
  title: string;
  placeholder: string;
  prompt: string;
  /** The words on now, so they can be changed. */
  value: string;
  /** Milliseconds after the last key before apply runs. */
  delay: number;
  apply(text: string): unknown;
}

export function showViewInput(o: ViewInputOptions): void {
  const input = vscode.window.createInputBox();
  input.title = o.title;
  input.placeholder = o.placeholder;
  input.prompt = o.prompt;
  input.value = o.value;
  let timer: NodeJS.Timeout | undefined;
  let applied = o.value.trim();
  const apply = (value: string) => {
    clearTimeout(timer);
    timer = undefined;
    if (value.trim() === applied) return;
    applied = value.trim();
    void Promise.resolve(o.apply(value)).catch(() => undefined);
  };
  input.onDidChangeValue((value) => {
    clearTimeout(timer);
    timer = setTimeout(() => apply(value), o.delay);
  });
  input.onDidAccept(() => {
    apply(input.value);
    input.hide();
  });
  input.onDidHide(() => {
    if (timer) apply(input.value);
    input.dispose();
  });
  input.show();
}
