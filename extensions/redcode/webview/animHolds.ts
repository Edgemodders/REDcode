// The Holds part of the Pair tab (docs/design/pair-mode.md, PM3): a hand of either person kept on a place of the other's
// body for a stretch of the clip. The view works them live; the pair keeps them; Make for Game writes them into the clips.

import type { PairMark } from "../../../packages/anim-core/src/pairData";
import type { HoldHand, HoldPoint, PairHold } from "../../../packages/anim-core/src/pairHold";
import { el } from "./viewerKit";

export interface HoldsHost {
  /** The two people's clip names, the leader first, and which one is open here. */
  names(): [string, string];
  holds(): PairHold[];
  endAsBegan(): number | undefined;
  marks(): PairMark[];
  /** The named places on a person's body. */
  points(who: 0 | 1): HoldPoint[];
  /** Asks for a click on a person's body; null when it is given up. */
  mark(who: 0 | 1): Promise<HoldPoint | null>;
  now(): number;
  seek(t: number): void;
  seconds(): number;
  /** How far each hold's palm stays from its place over its stretch, at worst, and when. */
  reach(holds: PairHold[]): { miss: number; at: number }[];
  say(message: string): void;
  /** Keeps a change of the holds or the end. */
  change(next: { holds?: PairHold[]; endAsBegan?: number | null; marks?: PairMark[] }): void;
}

const HandName: Record<HoldHand, string> = { RightHand: "right hand", LeftHand: "left hand" };
const r2 = (n: number) => Math.round(n * 100) / 100;
const Marked = "(click)";

export function holdsSection(host: HoldsHost): { box: HTMLElement; draw: (busy: boolean) => void } {
  const box = el("div", "pairholds");
  /** What the next hold is made of, kept while the tab is drawn again. */
  let whose = "0:RightHand";
  let place = "left shoulder, top";
  let marking = false;

  const pick = (title: string, options: [string, string][], value: string, set: (v: string) => void) => {
    const s = el("select");
    s.title = title;
    for (const [v, label] of options) {
      const o = el("option", "", label);
      o.value = v;
      s.append(o);
    }
    s.value = options.some(([v]) => v === value) ? value : (options[0]?.[0] ?? "");
    s.addEventListener("change", () => set(s.value));
    return s;
  };
  const number = (label: string, title: string, value: number, step: number, set: (v: number) => void, unit: string) => {
    const wrap = el("label", "pairnumber");
    wrap.title = title;
    const i = el("input");
    i.type = "number";
    i.step = String(step);
    i.value = String(value);
    i.addEventListener("change", () => {
      const v = Number(i.value);
      if (i.value.trim() === "" || !Number.isFinite(v)) i.value = String(value);
      else set(v);
    });
    wrap.append(document.createTextNode(label), i, el("span", "dim", unit));
    return wrap;
  };
  const check = (label: string, title: string, on: boolean, set: (v: boolean) => void) => {
    const wrap = el("label", "pairnumber");
    wrap.title = title;
    const i = el("input");
    i.type = "checkbox";
    i.checked = on;
    i.addEventListener("change", () => set(i.checked));
    wrap.append(i, document.createTextNode(label));
    return wrap;
  };
  const row = (...kids: HTMLElement[]) => {
    const r = el("div", "pairrow");
    r.append(...kids);
    return r;
  };

  const draw = (busy: boolean): void => {
    const names = host.names();
    const holds = host.holds();
    const [who, hand] = whose.split(":") as [string, HoldHand];
    const by = Number(who) as 0 | 1;
    const on = (1 - by) as 0 | 1;
    const head = el("div", "label", "Hold Together");
    head.title = "A hand kept on a place of the other person's body while both move. It is worked into the animations by Make for Game; the animations themselves stay as they are";
    const out: HTMLElement[] = [head];

    const points = host.points(on);
    const whoPick = pick("Whose hand holds", [0, 1].flatMap((p) => (["RightHand", "LeftHand"] as HoldHand[]).map((h) => [`${p}:${h}`, `${names[p]}: ${HandName[h]}`] as [string, string])), whose, (v) => {
      whose = v;
      draw(busy);
    });
    const placePick = pick(`Where on ${names[on]}`, [...points.map((p) => [p.name, p.name] as [string, string]), [Marked, "Click on the body…"]], place, (v) => (place = v));
    place = placePick.value;
    const add = el("button", marking ? "on" : "", marking ? "Click on the body" : "Hold");
    add.title = `Hold: from the time marker, for a second. Its hand goes to the place on ${names[on]} and stays there while both move`;
    add.disabled = busy;
    add.addEventListener("click", () => void hold());
    const hold = async () => {
      let point = points.find((p) => p.name === place);
      if (place === Marked) {
        marking = true;
        draw(busy);
        const got = await host.mark(on).finally(() => (marking = false));
        if (!got) return draw(busy);
        point = got;
      }
      if (!point) return;
      const named = point.name;
      const from = r2(Math.min(host.now(), Math.max(0, host.seconds() - 0.2)));
      // Pressed twice: the hand is there already.
      const there = host.holds().find((x) => x.by === by && x.hand === hand && x.point.name === named && x.point.bone === point!.bone && from >= x.from - 1e-6 && from <= x.to);
      if (there && place !== Marked) return host.say(`${names[by]}'s ${HandName[hand]} is already on the ${named} at this moment. Change From and To to hold longer`);
      const h: PairHold = { id: `h${Date.now().toString(36)}`, by, hand, point, from, to: r2(Math.min(host.seconds(), from + 1)), blend: 0.3, flat: true };
      host.change({ holds: [...host.holds(), h] });
    };
    out.push(row(whoPick, placePick), row(add));

    const reach = holds.length ? host.reach(holds) : [];
    holds.forEach((h, i) => {
      const set = (patch: Partial<PairHold>) => {
        const next = { ...h, ...patch };
        next.from = r2(Math.max(0, next.from));
        next.to = r2(Math.max(next.from, next.to));
        next.blend = r2(Math.max(0.03, next.blend));
        host.change({ holds: host.holds().map((x) => (x.id === h.id ? next : x)) });
      };
      const line = el("div", "pairhold");
      const title = el("div", "pairperson");
      const what = el("span", "name", `${names[h.by]}'s ${HandName[h.hand]}`);
      title.title = `${names[h.by]}'s ${HandName[h.hand]} on ${names[1 - h.by]}'s ${h.point.name}. Click to go there`;
      title.addEventListener("click", () => host.seek(h.from));
      const gone = el("button", "", "×");
      gone.title = "Let go: takes this hold out (Undo brings it back)";
      gone.disabled = busy;
      gone.addEventListener("click", (e) => {
        e.stopPropagation();
        host.change({ holds: host.holds().filter((x) => x.id !== h.id) });
      });
      title.append(what, el("span", "dim", `on the ${h.point.name}`), gone);
      line.append(
        title,
        row(
          number("From", "Seconds: the palm is on its place from here", h.from, 0.05, (v) => set({ from: v, to: Math.max(v, h.to) }), "s"),
          number("To", "Seconds: the palm leaves its place here", h.to, 0.05, (v) => set({ to: v }), "s"),
          number("Blend", "Seconds to get there before, and to come away after", h.blend, 0.05, (v) => set({ blend: v }), "s"),
        ),
        row(
          check("Palm flat", "The palm lies flat on the body. Off, the hand keeps the turn its animation gives it", h.flat, (v) => set({ flat: v })),
          number("Twist", "Degrees: turns the hand on the spot, so the fingers point another way", h.twist ?? 0, 5, (v) => set({ twist: v || undefined }), "°"),
        ),
      );
      const clash = holds.find((x) => x.id !== h.id && x.by === h.by && x.hand === h.hand && x.from < h.to && x.to > h.from);
      if (clash) line.append(el("div", "warn", `The same hand is on the ${clash.point.name} in that time too: it can only be in one place.`));
      const r = reach[i];
      if (r && r.miss > 0.005) line.append(el("div", "warn", `${(r.miss * 100).toFixed(0)} cm out of reach at ${r.at.toFixed(2)} s: stand them closer, or shorten it.`));
      out.push(line);
    });
    const end = host.endAsBegan();
    out.push(row(check("End as It Began", "Both animations come back to their first pose over their last 0.4 s. A paired animation in the game has no blend at its end, so V's view jumps when an animation stops elsewhere", !!end, (v) => host.change({ endAsBegan: v ? 0.4 : null }))));
    // ---- marks: moments the mod's script is told ----
    const marksHead = el("div", "label", "Marks");
    marksHead.title = "Moments with a name, such as a hit or a grab. In the game, your mod's script is told each one as the move reaches it, to do damage or play a sound";
    const nameOf = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30);
    const newName = el("input");
    newName.type = "text";
    newName.placeholder = "hit";
    newName.title = "Its name, as the script gets it: hit, grab, release";
    const put = el("button", "", "Add Mark");
    put.title = "Adds a mark at the time marker";
    put.disabled = busy;
    const addMark = () => host.change({ marks: [...host.marks(), { id: `m${Date.now().toString(36)}`, name: nameOf(newName.value) || "hit", at: r2(host.now()) }].sort((a, b) => a.at - b.at) });
    put.addEventListener("click", addMark);
    newName.addEventListener("keydown", (e) => e.key === "Enter" && addMark());
    out.push(marksHead, row(newName, put));
    for (const m of host.marks()) {
      const set = (patch: Partial<PairMark>) => host.change({ marks: host.marks().map((x) => (x.id === m.id ? { ...x, ...patch } : x)).sort((a, b) => a.at - b.at) });
      const name = el("input");
      name.type = "text";
      name.value = m.name;
      name.title = "Its name, as the script gets it";
      name.addEventListener("change", () => (nameOf(name.value) ? set({ name: nameOf(name.value) }) : (name.value = m.name)));
      const go = el("button", "", "Go");
      go.title = "Puts the time marker there";
      go.addEventListener("click", () => host.seek(m.at));
      const gone = el("button", "", "×");
      gone.title = "Takes this mark out (Undo brings it back)";
      gone.disabled = busy;
      gone.addEventListener("click", () => host.change({ marks: host.marks().filter((x) => x.id !== m.id) }));
      out.push(row(name, number("At", "Seconds from the start", m.at, 0.05, (v) => set({ at: r2(Math.max(0, Math.min(v, host.seconds()))) }), "s"), go, gone));
    }
    box.replaceChildren(...out);
  };
  return { box, draw };
}
