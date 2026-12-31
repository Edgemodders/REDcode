// Small pieces of the Theme Editor's page.

import type { Rgb } from "../src/oklab";
import { el } from "./viewerKit";

export const hexOf = (c: Rgb): string => `#${c.map((n) => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, "0")).join("")}`;
export const rgbOf = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;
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
