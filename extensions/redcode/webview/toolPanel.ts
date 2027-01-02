// Tools' buttons and sections in the sector view (REDcode issue #35, docs/design/sector-plugins.md, P4): a tool's
// actions on the view's bar and on the picked thing, and its own rows in the Tools tab, which can be a tree. The tool
// gives them as data (src/toolPanel.ts checks it); a press goes back to it.

import type { PageSectorSection, PageSelect, SectorActionsMessage, SectorSectionMessage } from "../src/sectorTools";
import { overlayItemOf } from "../../../packages/world-view/src/page";
import { el } from "./viewerKit";

/** The thing picked now, for which actions it gets and which row shows it. */
export interface PickedNow {
  id: string;
  sector?: string;
  entry?: number;
  copy?: number;
  mesh?: string;
  appearance?: string;
  /** The node's class. */
  class?: string;
  /** Its entry places more than this one. */
  copies?: boolean;
}

type Row = NonNullable<PageSectorSection["rows"]>[number];

/** What a row stands for, as one string; and every string a picked thing answers to. */
const keyOfSelect = (t: PageSelect): string =>
  ("overlay" in t ? `o|${t.overlay}|${t.item}` : "mesh" in t ? `m|${t.mesh}|${t.appearance ?? ""}` : `n|${t.sector}#${t.entry}${t.copy === undefined ? "" : `.${t.copy}`}`).toLowerCase();
const keysOfPicked = (p: PickedNow): string[] => {
  const item = overlayItemOf(p.id);
  if (item) return [`o|${item.overlay}|${item.item}`.toLowerCase()];
  const own = `n|${p.sector}#${p.entry}`;
  // The nearest match first: this copy, then its entry, then its mesh.
  return [...(p.copy === undefined ? [] : [`${own}.${p.copy}`]), own, ...(p.mesh ? [`m|${p.mesh}|${p.appearance ?? ""}`, `m|${p.mesh}|`] : [])].map((k) => k.toLowerCase());
};

interface Section {
  name: string;
  data: PageSectorSection;
  box: HTMLElement;
  /** The modder's own folding, by row. */
  open: Map<string, boolean>;
  children: Map<string | undefined, Row[]>;
  byId: Map<string, Row>;
}

export function createToolPanel(o: {
  /** Where the bar's and the picked thing's buttons go. */
  bar: HTMLElement;
  picked: HTMLElement;
  act(tool: string, action: string, where: "bar" | "picked"): void;
  use(tool: string, row?: string, button?: string): void;
  select(thing: PageSelect): void;
  fly(thing: PageSelect): void;
  /** All that is selected, the picked one among them: made when it is asked for. */
  selected(): Iterable<PickedNow>;
  /** One of the tool's overlays names this thing in its nodes. */
  marked(tool: string, thing: PickedNow): boolean;
}) {
  const actions = new Map<string, SectorActionsMessage>();
  const sections = new Map<string, Section>();
  let picked: PickedNow | null = null;

  // ---- the bar: one button for a tool with one action, a menu for one with more ----
  let menu: HTMLElement | undefined;
  let menuOf: HTMLElement | undefined;
  const closeMenu = (focus = false) => {
    menu?.remove();
    menuOf?.setAttribute("aria-expanded", "false");
    if (focus) menuOf?.focus();
    menu = menuOf = undefined;
  };
  const onPress = (e: Event) => {
    if (menu && !menu.contains(e.target as Node) && !menuOf?.contains(e.target as Node)) closeMenu();
  };
  const onBlur = () => closeMenu();
  document.addEventListener("pointerdown", onPress, true);
  window.addEventListener("blur", onBlur);
  const openMenu = (from: HTMLElement, m: SectorActionsMessage) => {
    const own = el("div", "tlmenu");
    for (const a of m.actions.filter((x) => x.where === "bar")) {
      const b = el("button", "", a.label);
      b.title = a.title ?? "";
      b.addEventListener("click", () => {
        closeMenu(true);
        o.act(m.tool, a.id, "bar");
      });
      own.append(b);
    }
    own.addEventListener("keydown", (e) => {
      const all = [...own.querySelectorAll("button")];
      const at = all.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "Escape") closeMenu(true);
      else if (e.key === "ArrowDown") all[(at + 1) % all.length].focus();
      else if (e.key === "ArrowUp") all[(at + all.length - 1) % all.length].focus();
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    document.body.append(own);
    const at = from.getBoundingClientRect();
    own.style.left = `${Math.max(2, Math.min(at.left, innerWidth - own.offsetWidth - 2))}px`;
    own.style.top = `${at.bottom + own.offsetHeight + 2 <= innerHeight ? at.bottom + 2 : Math.max(2, at.top - own.offsetHeight - 2)}px`;
    menu = own;
    menuOf = from;
    from.setAttribute("aria-expanded", "true");
    own.querySelector("button")?.focus();
  };
  const byName = () => [...actions.values()].sort((a, b) => a.name.localeCompare(b.name));
  const drawBar = () => {
    closeMenu();
    o.bar.replaceChildren();
    for (const m of byName()) {
      const list = m.actions.filter((a) => a.where === "bar");
      if (!list.length) continue;
      const one = list.length === 1 ? list[0] : undefined;
      const b = el("button", "", one ? one.label : `${m.name} ▾`);
      b.title = one ? `${m.name}${one.title ? `: ${one.title}` : ""}` : `What ${m.name} does here: ${list.map((a) => a.label).join(", ")}`;
      if (!one) b.setAttribute("aria-haspopup", "menu");
      b.addEventListener("click", () => {
        if (one) return o.act(m.tool, one.id, "bar");
        if (menuOf === b) closeMenu();
        else openMenu(b, m);
      });
      o.bar.append(b);
    }
  };

  // ---- the picked thing's buttons ----
  type Action = SectorActionsMessage["actions"][number];
  /** Why an action is not for this class of thing, in the tool's words. */
  const whyNot = (a: Action, p: PickedNow): string | undefined => (a.not && p.class ? Object.entries(a.not).find(([c]) => c.toLowerCase() === p.class!.toLowerCase())?.[1] : undefined);
  const fits = (tool: string, action: Action, p: PickedNow): boolean => {
    if (action.where !== "picked") return false;
    const item = overlayItemOf(p.id);
    if (item) return (action.for === "items" || action.for === "all") && item.overlay.startsWith(`${tool}/`) && (action.overlay === undefined || item.overlay === `${tool}/${action.overlay}`);
    if (p.entry === undefined) return false;
    if (action.for === "items" || (action.for === "meshes" && !p.mesh)) return false;
    if (action.copies !== undefined && action.copies !== !!p.copies) return false;
    return action.marked === undefined || action.marked === o.marked(tool, p);
  };
  const anyFor = (tool: string, a: Action): boolean => {
    if (!whyNot(a, picked!)) return true;
    for (const p of o.selected()) if (fits(tool, a, p) && !whyNot(a, p)) return true;
    return false;
  };
  const drawPicked = () => {
    o.picked.replaceChildren();
    for (const m of picked ? byName() : []) {
      const list = m.actions.filter((a) => fits(m.tool, a, picked!));
      if (!list.length) continue;
      o.picked.append(el("span", "dim", m.name));
      for (const a of list) {
        const b = el("button", "linkbtn", a.label);
        // Greyed only when it can do none of what is selected.
        const why = anyFor(m.tool, a) ? undefined : whyNot(a, picked!);
        b.title = why ?? a.title ?? `${m.name}: ${a.label}`;
        b.disabled = !!why;
        b.addEventListener("click", () => o.act(m.tool, a.id, "picked"));
        o.picked.append(b);
      }
    }
    o.picked.hidden = !o.picked.childElementCount;
  };

  // ---- a tool's section ----
  const isOpen = (s: Section, r: Row) => s.open.get(r.id) ?? r.open === true;
  const button = (tool: string, b: { id: string; label: string }, row?: string) => {
    const x = el("button", "linkbtn", b.label);
    x.title = b.label;
    x.dataset.press = `${row ?? ""}|${b.id}`;
    x.addEventListener("click", (e) => {
      e.stopPropagation();
      o.use(tool, row, b.id);
    });
    return x;
  };
  const draw = (tool: string, s: Section) => {
    const { data, box } = s;
    // The keyboard stays on the button or the row it was on.
    const had = box.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.press : undefined;
    const out: HTMLElement[] = [];
    if (data.title) out.push(el("div", "toolsechead", data.title));
    if (data.text) out.push(el("div", "toolsectext", data.text));
    if (data.progress !== undefined) {
      const bar = el("div", "toolsecbar");
      const fill = el("div");
      fill.style.width = `${Math.round(data.progress * 100)}%`;
      bar.append(fill);
      out.push(bar);
    }
    if (data.buttons?.length) {
      const list = el("div", "toolsecbuttons");
      list.append(...data.buttons.map((b) => button(tool, b)));
      out.push(list);
    }
    const now = picked ? keysOfPicked(picked) : [];
    const add = (r: Row, depth: number) => {
      const under = s.children.get(r.id);
      const open = !!under && isOpen(s, r);
      const row = el("div", "ovrow toolsecrow");
      row.style.paddingLeft = `${6 + depth * 12}px`;
      row.dataset.row = r.id;
      row.dataset.press = `${r.id}|`;
      row.tabIndex = 0;
      row.title = `${r.label}${r.detail ? `\n${r.detail}` : ""}${r.thing ? "\nClick: select it. Double-click: fly to it" : ""}`;
      const fold = el("span", "toolfold", under ? (open ? "▾" : "▸") : "");
      const toggle = () => {
        s.open.set(r.id, !isOpen(s, r));
        draw(tool, s);
      };
      if (under)
        fold.addEventListener("click", (e) => {
          e.stopPropagation();
          toggle();
        });
      row.append(fold);
      if (r.busy) row.append(el("span", "makespin"));
      for (const c of r.swatches ?? []) {
        const sw = el("span", "toolswatch");
        sw.style.background = c;
        sw.title = c;
        row.append(sw);
      }
      row.append(el("span", "selname", r.label));
      if (r.detail) row.append(el("span", "dim toolsecdetail", r.detail));
      if (r.buttons?.length) {
        const acts = el("span", "ovacts");
        acts.append(...r.buttons.map((b) => button(tool, b, r.id)));
        row.append(acts);
      }
      const use = () => {
        // A row that only holds others folds at a click anywhere on it.
        if (under && !r.thing) toggle();
        if (r.thing) o.select(r.thing);
        o.use(tool, r.id);
      };
      row.addEventListener("click", use);
      if (r.thing) row.addEventListener("dblclick", () => o.fly(r.thing!));
      row.addEventListener("keydown", (e) => {
        if (e.target !== row) return;
        const rows = [...box.querySelectorAll<HTMLElement>(".toolsecrow")];
        const at = rows.indexOf(row);
        if (e.key === "Enter" || e.key === " ") use();
        else if (e.key === "ArrowDown") rows[at + 1]?.focus();
        else if (e.key === "ArrowUp") rows[at - 1]?.focus();
        else if (e.key === "ArrowRight" && under && !open) toggle();
        else if (e.key === "ArrowLeft" && open) toggle();
        else if (e.key === "ArrowLeft" && r.parent) rows.find((x) => x.dataset.row === r.parent)?.focus();
        else return;
        e.preventDefault();
        e.stopPropagation();
      });
      out.push(row);
      if (open) for (const x of under) add(x, depth + 1);
    };
    for (const r of s.children.get(undefined) ?? []) add(r, 0);
    box.replaceChildren(...out);
    mark(s, now);
    if (had !== undefined) [...box.querySelectorAll<HTMLElement>("[data-press]")].find((x) => x.dataset.press === had)?.focus({ preventScroll: true });
  };
  /** The row of what is picked, when the section has one: the nearest match. */
  const rowOf = (s: Section, now: string[]): Row | undefined => {
    for (const k of now) {
      const r = s.data.rows?.find((x) => x.thing && keyOfSelect(x.thing) === k);
      if (r) return r;
    }
    return undefined;
  };
  const mark = (s: Section, now: string[]): HTMLElement | undefined => {
    const r = now.length ? rowOf(s, now) : undefined;
    let at: HTMLElement | undefined;
    for (const x of s.box.querySelectorAll<HTMLElement>(".toolsecrow")) {
      const on = !!r && x.dataset.row === r.id;
      x.classList.toggle("current", on);
      if (on) at = x;
    }
    return at;
  };

  return {
    actions(m: SectorActionsMessage): void {
      if (m.actions.length) actions.set(m.tool, m);
      else actions.delete(m.tool);
      drawBar();
      drawPicked();
    },
    section(m: SectorSectionMessage): void {
      if (!m.section) {
        sections.delete(m.tool);
        return;
      }
      const s: Section = { name: m.name, data: m.section, box: sections.get(m.tool)?.box ?? el("div", "toolsection"), open: sections.get(m.tool)?.open ?? new Map(), children: new Map(), byId: new Map() };
      for (const r of m.section.rows ?? []) {
        s.byId.set(r.id, r);
        const list = s.children.get(r.parent);
        if (list) list.push(r);
        else s.children.set(r.parent, [r]);
      }
      for (const id of [...s.open.keys()]) if (!s.byId.has(id)) s.open.delete(id);
      sections.set(m.tool, s);
      draw(m.tool, s);
    },
    /** The tools with a section, and its element for the Tools tab. */
    sections: (): { tool: string; name: string; box: HTMLElement }[] => [...sections].map(([tool, s]) => ({ tool, name: s.name, box: s.box })),
    fits: (tool: string, action: string, p: PickedNow): boolean => {
      const a = actions.get(tool)?.actions.find((x) => x.id === action);
      return !!a && fits(tool, a, p) && !whyNot(a, p);
    },
    /** It would be for this thing, but the tool said it cannot do its class. */
    keptOut: (tool: string, action: string, p: PickedNow): boolean => {
      const a = actions.get(tool)?.actions.find((x) => x.id === action);
      return !!a && fits(tool, a, p) && !!whyNot(a, p);
    },
    /** What the tool marks has changed: the picked thing's buttons again. */
    marksChanged: () => drawPicked(),
    /** The selection changed round the picked thing: only a greyed button can come out otherwise. */
    selectionChanged(): void {
      if (picked && byName().some((m) => m.actions.some((a) => fits(m.tool, a, picked!) && whyNot(a, picked!)))) drawPicked();
    },
    /** What is picked now: its buttons, and its row, folded out and brought into sight. */
    pick(p: PickedNow | null): void {
      picked = p;
      drawPicked();
      const now = p ? keysOfPicked(p) : [];
      for (const [tool, s] of sections) {
        const r = now.length ? rowOf(s, now) : undefined;
        let folded = false;
        for (let up = r?.parent ? s.byId.get(r.parent) : undefined; up; up = up.parent ? s.byId.get(up.parent) : undefined) {
          if (isOpen(s, up)) continue;
          s.open.set(up.id, true);
          folded = true;
        }
        if (folded) draw(tool, s);
        mark(s, now)?.scrollIntoView({ block: "nearest" });
      }
    },
    dispose(): void {
      closeMenu();
      document.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("blur", onBlur);
    },
  };
}
