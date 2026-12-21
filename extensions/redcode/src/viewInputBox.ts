// The input a view's Filter... or Search... button opens: it starts with the current text, so it can be
// changed, applies as the modder types (after a short pause), and keeps what was typed when it closes. An
// empty input clears. A tree view cannot hold an input box itself, so this is VS Code's own way to type into one.

import * as vscode from "vscode";

export interface ViewInputOptions {
  title: string;
  placeholder: string;
  prompt: string;
  value: string;
  /** Milliseconds after the last key before apply runs. */
  delay: number;
  apply(text: string): Promise<void> | void;
}

export function showViewInput(o: ViewInputOptions): void {
  const input = vscode.window.createInputBox();
  input.title = o.title;
  input.placeholder = o.placeholder;
  input.prompt = o.prompt;
  input.value = o.value;
  let timer: NodeJS.Timeout | undefined;
  const run = (text: string) => void Promise.resolve(o.apply(text)).catch(() => undefined);
  input.onDidChangeValue((value) => {
    clearTimeout(timer);
    timer = setTimeout(() => run(value), o.delay);
  });
  input.onDidAccept(() => {
    clearTimeout(timer);
    run(input.value);
    input.hide();
  });
  input.onDidHide(() => input.dispose());
  input.show();
}
