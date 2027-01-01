// The settings of the main menu's panel and logo (docs/design/startup-editor.md, SU4): the game's own, none, or a picture
// of the modder's own, which is dragged in the preview (webview/startup.ts).

import { partPlace } from "../src/startupMenu";
import type { MenuPart, MenuPartName } from "../src/startupTypes";
import { button } from "./bbKit";
import { el } from "./viewerKit";

export type PartPicture = Extract<MenuPart, { kind: "picture" }>;
type Place = Pick<PartPicture, "x" | "y" | "size">;

export interface PartHost {
  choose(): void;
  /** None: back to the game's own. */
  set(part: MenuPart | undefined): void;
  /** One step of Undo for as long as `what` stays the same. */
  change(what: string, place: Partial<Place>): void;
}

const Says = {
  panel: { title: "Menu Panel", about: "The red band behind the menu's lines, with its small signs.", hide: "No band. The menu's lines keep a soft shadow, so they can be read on any video" },
  logo: { title: "Menu Logo", about: "The game's name over the menu.", hide: "No logo" },
} as const;
/** As far as src/startupProject.ts takes them. */
const Limits = { x: [0, 3840], y: [0, 2160], size: [20, 7680] } as const;
export const inLimits = (k: keyof Place, v: number): number => Math.round(Math.max(Limits[k][0], Math.min(Limits[k][1], v)));

/** The form, and what puts its numbers right while the picture is dragged. */
export function partForm(name: MenuPartName, part: MenuPart | undefined, trouble: string | undefined, host: PartHost): { box: HTMLElement; tell(p: PartPicture): void } {
  const { title, about, hide } = Says[name], box = el("div", "startform"), kinds = el("div", "starttools");
  const kind = (words: string, tip: string, on: boolean, take: () => void) => {
    const b = button(words, tip, take, on ? "on" : "");
    b.setAttribute("aria-pressed", String(on));
    kinds.append(b);
  };
  kind("Game's Own", "As the game has it", !part, () => host.set(undefined));
  kind("Hide", hide, part?.kind === "none", () => host.set({ kind: "none" }));
  kind("Picture...", "A picture of yours in its place: a PNG with see-through parts works best. One can be dropped on this page too", part?.kind === "picture", () => host.choose());
  box.append(el("h2", "", title), el("p", "", about), kinds);
  let tell = (_: PartPicture): void => undefined;
  if (part?.kind === "picture") {
    const numbers = el("div", "startnumbers"), boxes: [keyof Place, HTMLInputElement][] = [];
    for (const [k, label, tip] of [["x", "Across", "Where its middle is, from the left. The menu is 3840 wide"], ["y", "Down", "Where its middle is, from the top. The menu is 2160 high"], ["size", "Width", "How wide it is drawn. Its height follows"]] as const) {
      const l = el("label", "", label), i = el("input");
      Object.assign(i, { type: "number", min: String(Limits[k][0]), max: String(Limits[k][1]), step: "10" });
      i.value = String(part[k]);
      i.addEventListener("change", () => {
        if (i.value !== "" && Number.isFinite(Number(i.value))) host.change(k, { [k]: inLimits(k, Number(i.value)) });
      });
      l.title = tip;
      l.append(i);
      numbers.append(l);
      boxes.push([k, i]);
    }
    tell = (p) => {
      for (const [k, i] of boxes) i.value = String(p[k]);
    };
    const tools = el("div", "starttools");
    tools.append(button("Fit", `Back to where the game's ${name} is`, () => host.change("fit", partPlace(name, part.w, part.h))));
    box.append(el("p", "", `${part.name}, ${part.w} x ${part.h}. Drag it in the picture to move it.`), ...(trouble ? [el("p", "warn", trouble)] : []), numbers, tools);
  }
  if (part) box.append(el("p", "dim", "Players need redscript, as most mods do. No game file is replaced, and the pause menu stays as it is."));
  return { box, tell };
}
