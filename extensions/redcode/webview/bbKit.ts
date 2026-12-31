// The Ad Editor's button, used by every part of its page.

import { el } from "./viewerKit";

export const button = (label: string, title: string, click: () => void, cls = ""): HTMLButtonElement => {
  const b = el("button", cls, label);
  b.type = "button";
  b.title = title;
  b.addEventListener("click", click);
  return b;
};

/** Enter in a box takes what was typed and leaves the box, so that the next key is the page's: Ctrl+Z takes the value back
 *  instead of doing nothing in the box. A Filter keeps the cursor. */
export function enterLeaves(): void {
  document.addEventListener("keydown", (e) => {
    const t = e.target;
    if (e.key !== "Enter" || e.isComposing || !(t instanceof HTMLInputElement) || !/^(text|number)$/.test(t.type) || t.classList.contains("animfilter")) return;
    e.preventDefault();
    t.blur();
    // Taking the value can draw the boxes again, with the cursor back in the new one.
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
  });
}
