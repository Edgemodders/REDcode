// Small things the mesh viewer, the animation view and the sector view share.

import * as THREE from "three";
import { BrightnessSteps, type LightSettings, type Stage, type Surroundings } from "../../../packages/world-view/src/stage";

export type { LightSettings } from "../../../packages/world-view/src/stage";

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export function cssColour(name: string, fallback: string): THREE.Color {
  const v = getComputedStyle(document.body).getPropertyValue(name).trim();
  try {
    return new THREE.Color(v || fallback);
  } catch {
    return new THREE.Color(fallback);
  }
}

/**
 * The Light control (REDcode issue #31): how bright, and Fixed light, which keeps the light where it is
 * while the view turns, so a material's shine shows moving. Then what shiny things reflect: the room or
 * outdoors, which follows what the view suggests until the modder picks. onChange keeps the choices for the window.
 */
export function lightControls(stage: Stage, onChange?: (s: LightSettings) => void): HTMLElement[] {
  const now = stage.settings;
  const brightness = el("select");
  brightness.title = "How bright the light is";
  for (const s of BrightnessSteps) {
    const o = el("option", "", `Light ${s}×`);
    o.value = String(s);
    brightness.appendChild(o);
  }
  // The nearest step to what was kept.
  const nearest = BrightnessSteps.reduce((a, b) => (Math.abs(b - now.brightness) < Math.abs(a - now.brightness) ? b : a));
  brightness.value = String(nearest);
  const fixed = el("button", now.mode === "fixed" ? "on" : "", "Fixed light");
  fixed.title = "Keep the light where it is while you turn the view, to see how shine moves; off, it comes from over your shoulder";
  brightness.addEventListener("change", () => {
    stage.set({ brightness: Number(brightness.value) });
    onChange?.(stage.settings);
  });
  fixed.addEventListener("click", () => {
    const on = !fixed.classList.contains("on");
    fixed.classList.toggle("on", on);
    stage.set({ mode: on ? "fixed" : "camera" });
    onChange?.(stage.settings);
  });
  const around = el("select");
  around.title = "What shiny things reflect: a soft white room, or a street with sky, towers and ground. Car paint starts outdoors, until you pick";
  for (const [value, label] of [["room", "Room"], ["outdoors", "Outdoors"]]) {
    const o = el("option", "", label);
    o.value = value;
    around.appendChild(o);
  }
  around.value = stage.surroundings;
  stage.onSurroundings = (s) => (around.value = s);
  around.addEventListener("change", () => {
    stage.set({ surroundings: around.value as Surroundings });
    onChange?.(stage.settings);
  });
  return [brightness, fixed, around];
}

/** What a side panel's drawer needs to know. */
export interface SideDrawerOptions {
  /** Which view's drawer it is: open or closed is kept for each. */
  view: "anim" | "mesh" | "sector" | "perks" | "startup" | "theme" | "ads";
  /** What the closed drawer says when the panel has no tabs. */
  name: string;
  width?: number;
  onWidth?: (width: number | undefined) => void;
}

export interface SideDrawer {
  /** For what the modder asked to see in the panel. */
  open(): void;
}

/** The drawers closed on this page: a view built again (after Apply) keeps its own, whatever another tab did since. */
const closedHere = new Map<string, boolean>();
/** Dragged narrower than this, the panel closes. */
const DrawerCloses = 70;

/**
 * The splitter between a 3D view and its side panel, which slides away like a drawer (the owner, 2026-12-24). Drag to
 * size the panel (the width goes to onWidth when the drag ends), double-click for the default width; its arrow, P or a
 * drag to the edge closes it. Closed, a strip stays at the edge with the tabs' names: a click on one opens it there.
 */
export function sideSplitter(body: HTMLElement, side: HTMLElement, options: SideDrawerOptions): SideDrawer {
  const splitter = el("div", "meshsplitter");
  const handle = el("button", "drawerhandle") as HTMLButtonElement;
  const names = el("div", "drawernames");
  splitter.append(handle, names);
  side.before(splitter);
  const set = (w: number | undefined) => (w === undefined ? body.style.removeProperty("--side") : body.style.setProperty("--side", `${Math.round(w)}px`));
  const clamp = (w: number) => Math.min(Math.max(140, w), Math.max(140, body.clientWidth - 200));
  if (typeof options.width === "number" && options.width > 0) set(options.width);

  // ---- closed: the strip and its names ----
  const storeName = `redcode.sideClosed.${options.view}`;
  let closed = false;
  let named = "";
  const tabs = () => [...side.querySelectorAll<HTMLButtonElement>(".sidetabs:not([hidden]) > .sidetab:not([hidden])")];
  const drawNames = () => {
    const list = tabs();
    const now = JSON.stringify(list.map((t) => [t.textContent, t.title, t.classList.contains("on")]));
    if (now === named && names.childElementCount) return;
    named = now;
    names.replaceChildren(
      ...(list.length ? list : [null]).map((t) => {
        const b = el("button", t?.classList.contains("on") ? "on" : "", t?.textContent ?? options.name) as HTMLButtonElement;
        b.title = t ? `Open the panel on ${t.textContent}. ${t.title}` : `Show the panel (P)`;
        b.addEventListener("click", () => {
          close(false);
          t?.click();
        });
        return b;
      }),
    );
  };
  // A tab can come while the drawer is closed (a tool's own section): the strip names it too.
  const observer = new MutationObserver(drawNames);
  const shut = (to: boolean) => {
    closed = to;
    body.classList.toggle("drawerclosed", to);
    side.hidden = to;
    handle.textContent = to ? "\u2039" : "\u203a";
    handle.title = to ? "Show the panel (P)" : "Hide the panel (P)";
    handle.setAttribute("aria-label", to ? "Show the panel" : "Hide the panel");
    handle.setAttribute("aria-expanded", String(!to));
    splitter.title = to ? "Click or drag to show the panel" : "Drag to resize the panel, or to the edge to hide it; double-click for the default width";
    observer.disconnect();
    if (!to) return;
    named = "";
    drawNames();
    observer.observe(side, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "class"] });
  };
  const close = (to: boolean) => {
    if (to === closed) return;
    // The keyboard was in the panel: it goes to the view, not nowhere.
    const had = to && side.contains(document.activeElement);
    shut(to);
    if (had) (side.parentElement!.querySelector<HTMLElement>(".meshstage[tabindex]") ?? handle).focus({ preventScroll: true });
    keep();
  };
  const keep = () => {
    closedHere.set(options.view, closed);
    try {
      localStorage.setItem(storeName, closed ? "1" : "");
    } catch {
      // Not kept.
    }
  };
  let wasClosed = closedHere.get(options.view);
  try {
    wasClosed ??= localStorage.getItem(storeName) === "1";
  } catch {
    // Open.
  }
  shut(wasClosed ?? false);
  handle.addEventListener("click", () => close(!closed));

  // ---- P, wherever this view has the keyboard ----
  const key = (e: KeyboardEvent) => {
    if (!body.isConnected) return document.removeEventListener("keydown", key);
    if (e.key.toLowerCase() !== "p" || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.repeat || e.defaultPrevented || !body.offsetWidth) return;
    const t = e.target as HTMLElement;
    if (t !== document.body && !body.parentElement?.contains(t)) return;
    if (t.closest("input, textarea, select, [contenteditable]")) return;
    e.preventDefault();
    close(!closed);
  };
  document.addEventListener("keydown", key);

  // ---- the drag ----
  splitter.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    splitter.setPointerCapture(e.pointerId);
    splitter.classList.add("active");
    document.body.classList.add("resizing");
    const wasShut = closed;
    const before = body.style.getPropertyValue("--side");
    let w: number | undefined;
    const move = (ev: PointerEvent) => {
      if (w === undefined && Math.abs(ev.clientX - e.clientX) < 4) return;
      const asked = body.getBoundingClientRect().right - ev.clientX - splitter.offsetWidth / 2;
      w = clamp(asked);
      if (asked < DrawerCloses !== closed) shut(asked < DrawerCloses);
      if (!closed) set(w);
    };
    const up = () => {
      splitter.removeEventListener("pointermove", move);
      splitter.removeEventListener("pointerup", up);
      splitter.removeEventListener("pointercancel", up);
      splitter.classList.remove("active");
      document.body.classList.remove("resizing");
      // A click on the closed drawer opens it.
      if (w === undefined) return void (wasShut && close(false));
      // Closed by the drag: it opens again as wide as it was before.
      if (closed) before ? body.style.setProperty("--side", before) : set(undefined);
      else options.onWidth?.(Math.round(w));
      keep();
    };
    splitter.addEventListener("pointermove", move);
    splitter.addEventListener("pointerup", up);
    splitter.addEventListener("pointercancel", up);
  });
  splitter.addEventListener("dblclick", (e) => {
    if (closed || (e.target as HTMLElement).closest("button")) return;
    set(undefined);
    options.onWidth?.(undefined);
  });
  return { open: () => close(false) };
}

/** A button drawn as a 16 px line icon in the text colour; the title names it and says what it does. */
export const iconButton = (shapes: string, title: string) => {
  const b = el("button", "icon");
  b.title = title;
  b.setAttribute("aria-label", title.split(":")[0]);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  // Each shape: "path d" or "circle cx cy r" or "rect x y w h", separated by "|".
  for (const shape of shapes.split("|")) {
    const [kind, ...v] = shape.trim().split(" ");
    const e = document.createElementNS("http://www.w3.org/2000/svg", kind);
    if (kind === "path") e.setAttribute("d", v.join(" "));
    else if (kind === "circle") ["cx", "cy", "r"].forEach((k, i) => e.setAttribute(k, v[i]));
    else if (kind === "rect") ["x", "y", "width", "height"].forEach((k, i) => e.setAttribute(k, v[i]));
    if (v.includes("dashed")) e.setAttribute("stroke-dasharray", "2 1.6");
    if (v.includes("filled")) e.setAttribute("fill", "currentColor");
    svg.appendChild(e);
  }
  b.appendChild(svg);
  return b;
};
