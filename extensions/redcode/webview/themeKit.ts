// Small pieces of the Theme Editor's page.

import type { Rgb } from "../src/oklab";
import { el } from "./viewerKit";

export const hexOf = (c: Rgb): string => `#${c.map((n) => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, "0")).join("")}`;
export const rgbOf = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;
/** A box for a color as #rrggbb, or #rgb. What is no color goes back to the one it had. */
export function hexField(now: () => Rgb, take: (c: Rgb) => void): HTMLInputElement {
  const text = el("input");
  text.type = "text";
  text.spellcheck = false;
  text.value = hexOf(now());
  text.title = "Red, green and blue as #rrggbb";
  text.setAttribute("aria-label", "Color as #rrggbb");
  text.addEventListener("change", () => {
    const h = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(text.value.trim())?.[1];
    if (h) take(rgbOf(`#${h.length === 3 ? [...h].map((c) => c + c).join("") : h}`));
    text.value = hexOf(now());
  });
  return text;
}
export const percent = (n: number): string => `${Math.round(n * 100)}%`;

export function slider(label: string, tip: string, value: number, [min, max]: [number, number], take: (n: number) => void, settled: () => void): HTMLElement {
  const l = el("label", "", label), i = el("input"), n = el("span", "themevalue", percent(value)), line = el("span", "themeslide");
  l.title = tip;
  i.type = "range";
  i.min = String(min);
  i.max = String(max);
  i.step = "0.01";
  i.value = String(value);
  i.addEventListener("input", () => {
    n.textContent = percent(Number(i.value));
    take(Number(i.value));
  });
  i.addEventListener("change", settled);
  line.append(i, n);
  l.append(line);
  return l;
}
