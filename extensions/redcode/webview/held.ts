// What a release leaves out of this page (src/held.ts), as the page's body carries it.

import type { HeldPart } from "../src/held";

const parts = (document.body.dataset.held ?? "").split(" ");
export const isHeld = (part: HeldPart): boolean => parts.includes(part);
