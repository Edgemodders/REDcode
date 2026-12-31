// The Ad Editor's button, used by every part of its page.

import { el } from "./viewerKit";

export const button = (label: string, title: string, click: () => void, cls = ""): HTMLButtonElement => {
  const b = el("button", cls, label);
  b.type = "button";
  b.title = title;
  b.addEventListener("click", click);
  return b;
};
