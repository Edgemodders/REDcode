// The Pair tab of REDcode's animation view (docs/design/pair-mode.md, PM1): a second person beside a made clip, where
// they stand from each other, and the handles that place them. The view (animViewer.ts) draws the person on its own
// clock; the host (src/animPairs.ts) keeps the pair in the project.

import * as THREE from "three";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { inversePlace, placeMatrix, placeOf, tidyPlace, type PairMark, type PairPlace } from "../../../packages/anim-core/src/pairData";
import type { EditStep } from "./animEdit";
import type { AnimsViewState, BodyData } from "./animViewer";
import type { DeformGraph } from "./deformGraph";
import { holdsSection } from "./animHolds";
import type { HoldPoint, PairHold } from "../../../packages/anim-core/src/pairHold";
import { el } from "./viewerKit";

/** The pair as the host keeps it (src/animPairs.ts PairInfo). */
export interface PairInfo {
  id: string;
  name: string;
  me: 0 | 1;
  people: { name: string; rig: string; who: string; seconds: number; gone: boolean }[];
  place: PairPlace;
  holds?: PairHold[];
  /** End as It Began, in seconds. */
  endAsBegan?: number;
  marks?: PairMark[];
  /** Made for the game, and whether a clip or the place changed since. */
  game?: "current" | "changed";
  /** The same move on each body it has, which person changes, and whether there is a body left to add. */
  bodies: { id: string; label: string; clip: string }[];
  changes: 0 | 1;
  more: boolean;
  /** This body's clip came from this one, which was applied since. */
  behind?: string;
  /** Just made for this body: holds on named places go onto its skin. */
  refit?: boolean;
}

export interface PairPerson {
  glb: ArrayBuffer;
  rig: string;
  name: string;
  steps: EditStep[];
  draft: boolean;
  body?: BodyData;
  /** The body's deformation graph: its muscle and twist helpers. */
  deform?: DeformGraph;
  bodyNote?: string;
}

/** What the Pair tab changes: where they stand, the holds, and the end. */
export type PairShape = { place: PairPlace; holds: PairHold[]; endAsBegan: number | null; marks: PairMark[] };

export interface PairSource {
  info(): Promise<PairInfo | null>;
  add(): Promise<PairInfo | null>;
  /** The other person's clip as it is now; withBody: the body's meshes too. */
  person(withBody: boolean): Promise<PairPerson>;
  /** Where they stand, what holds and how it ends, kept in the project. */
  change(next: PairShape): Promise<PairInfo>;
  lead(): Promise<PairInfo>;
  open(state: AnimsViewState): Promise<unknown>;
  /** The same move with the other person on another body, by its id; without one, a new body is asked for. */
  body(id?: string): Promise<PairInfo | null>;
  /** The other person's clip made again from the one it came from. */
  match(): Promise<PairInfo>;
  /** Make for Game (PM2): files a native mod plays. */
  game(): Promise<PairInfo>;
  remove(): Promise<boolean>;
}

export interface PairView {
  scene: THREE.Scene;
  camera: THREE.Camera;
  dom: HTMLElement;
  controls: OrbitControls;
  /** This clip's length. */
  seconds(): number;
  state(): AnimsViewState;
  /** Draws the person at this matrix; the same person again keeps their body when the person has none. */
  show(person: PairPerson, matrix: number[]): Promise<void>;
  /** Moves the drawn person. */
  move(matrix: number[]): void;
  hide(): void;
  /** The pair's holds, worked into the poses from now on; none for a pair that is gone. */
  hold(pair: { place: PairPlace; me: 0 | 1; holds: PairHold[] } | null): void;
  /** How far each hold's palm stays from its place, at worst, and when. */
  reach(holds: PairHold[]): { miss: number; at: number }[];
  /** The named places on this clip's person, or the other's. */
  points(mine: boolean): HoldPoint[];
  /** The next click on that person's body, or null when given up. */
  mark(mine: boolean): Promise<HoldPoint | null>;
  now(): number;
  seek(t: number): void;
  /** The person's length as drawn, or undefined. */
  shownSeconds(): number | undefined;
  /** Fits the view to both. */
  frame(): void;
  /** The other person's steps changed, for the timeline's read-only lanes. */
  lanes(): void;
  /** What the view waits on, over the stage with a spinner; null takes it away. */
  busy(text: string | null): void;
  say(message: string, plain?: boolean): void;
}

export interface PairPanel {
  box: HTMLElement;
  /** Reads the pair again: at first, and when the host says it changed. */
  refresh(first?: boolean): Promise<void>;
  /** The other person for the timeline: their name, length and steps. */
  other(): { name: string; who: string; seconds: number; steps: EditStep[]; leads: boolean; holds: { label: string; from: number; to: number; blend: number }[]; marks: { name: string; at: number }[] } | null;
  /** From the other person's space into this one's, when the animation of this name is theirs (a position copied in their tab). */
  from(clip: string): number[] | null;
  /** The other person's clip in its own tab. */
  open(): void;
  /** Whether the pointer is over the placing handles. */
  over(): boolean;
  /** The Pair tab is left: the handles go. */
  left(): void;
  dispose(): void;
}

const words = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function pairPanel(api: PairSource, view: PairView): PairPanel {
  const box = el("div", "animpair");
  let pair: PairInfo | null = null;
  let person: PairPerson | undefined;
  let problem = "";
  let busy = "";
  let asking = 0;
  let mode: "translate" | "rotate" | null = null;
  /** The pair before each change, for Undo. */
  const before: PairShape[] = [];
  /** What each Undo took away, for Redo; a new change clears it. */
  const after: PairShape[] = [];
  /** The modder's last touch was on the pair (this tab, or its handles): Ctrl+Z is the pair's, not the timeline's. */
  let touched = false;
  /** The box a number or a name is being typed in and not entered yet: while it has the keyboard, Ctrl+Z is its own. */
  let typing: Element | null = null;
  /** Counts the changes made here, so an answer asked for before one is not taken for the pair as it is now. */
  let changes = 0;
  const shapeOf = (p: PairInfo): PairShape => ({ place: p.place, holds: p.holds ?? [], endAsBegan: p.endAsBegan ?? null, marks: p.marks ?? [] });
  const showHolds = () => view.hold(pair && person ? { place: pair.place, me: pair.me, holds: pair.holds ?? [] } : null);

  /** The other person in this clip's space: the pair's place, or the way back when the second person's clip is open. */
  const shownPlace = (p: PairInfo) => (p.me === 0 ? p.place : inversePlace(p.place));
  const other = () => (pair ? pair.people[1 - pair.me] : undefined);

  // ---- the handles on the floor ----
  const stand = new THREE.Object3D();
  let handles: TransformControls | undefined;
  let from: PairShape | undefined;
  const standAt = (m: number[]) => new THREE.Matrix4().fromArray(m).decompose(stand.position, stand.quaternion, stand.scale);
  const setMode = (to: typeof mode) => {
    mode = pair && person ? to : null;
    if (!mode) handles?.detach();
    else {
      if (!handles) {
        handles = new TransformControls(view.camera, view.dom);
        view.scene.add(stand, handles.getHelper());
        handles.setSpace("world");
        handles.addEventListener("dragging-changed", (e) => {
          view.controls.enabled = !e.value;
          if (e.value) from = pair ? shapeOf(pair) : undefined;
          else if (from && pair) void keep(shapeOf(pair), from);
        });
        handles.addEventListener("objectChange", () => {
          if (!pair || !handles?.dragging) return;
          stand.updateMatrix();
          const shown = placeOf(stand.matrix.elements);
          pair = { ...pair, place: tidyPlace(pair.me === 0 ? shown : inversePlace(shown)) };
          view.move(placeMatrix(shownPlace(pair)));
          showHolds();
          fill();
        });
      }
      standAt(placeMatrix(shownPlace(pair!)));
      // Over the floor, and about up: a person is not tilted or lifted by the handles (Up is a number).
      handles.setMode(mode);
      handles.showX = handles.showZ = mode === "translate";
      handles.showY = mode === "rotate";
      handles.attach(stand);
    }
    moveButton.classList.toggle("on", mode === "translate");
    turnButton.classList.toggle("on", mode === "rotate");
  };
  /** Keeps a change of the pair in the project, the one before it for Undo. */
  const keep = async (next: PairShape, was?: PairShape) => {
    if (!pair) return;
    if (was && JSON.stringify(was) === JSON.stringify(next)) return;
    if (was) {
      before.push(was);
      after.length = 0;
      touched = true;
    }
    changes++;
    pair = { ...pair, place: next.place, holds: next.holds, endAsBegan: next.endAsBegan ?? undefined, marks: next.marks };
    view.move(placeMatrix(shownPlace(pair)));
    if (mode) standAt(placeMatrix(shownPlace(pair)));
    showHolds();
    view.lanes();
    // Only what changed is drawn again, so a number being typed in keeps the cursor.
    fill();
    holds.draw(false);
    try {
      const now = await api.change(next);
      if (pair?.id === now.id && pair.game !== now.game) {
        pair = { ...pair, game: now.game };
        draw();
      }
    } catch (e) {
      view.say(`The change was not kept: ${words(e)}`);
    }
  };

  // ---- the controls ----
  const button = (label: string, title: string, run: () => void) => {
    const b = el("button", "", label);
    b.title = title;
    b.addEventListener("click", run);
    return b;
  };
  const moveButton = button("Move", "Move: drag the other person over the floor in the view", () => setMode(mode === "translate" ? null : "translate"));
  const turnButton = button("Turn", "Turn: drag the ring at the other person's feet to turn them", () => setMode(mode === "rotate" ? null : "rotate"));
  /** Moves one change from one list to the other and shows the pair as it was then. */
  const travel = (from: PairShape[], to: PairShape[], said: string) => {
    const next = from.pop();
    if (!next || !pair) return;
    to.push(shapeOf(pair));
    void keep(next);
    view.say(`${said} (${before.length} more to undo)`, true);
  };
  const undoButton = button("Undo", "Undo the last change here: the place, a hold, or the end (Ctrl+Z)", () => travel(before, after, "Undone"));
  const redoButton = button("Redo", "Redo what was undone (Ctrl+Y)", () => travel(after, before, "Redone"));
  const numbers = (Object.entries({
    forward: ["Ahead", "Metres ahead of the leader; below zero, behind them", 0.01],
    right: ["Side", "Metres to the leader's right; below zero, to their left", 0.01],
    up: ["Up", "Metres above the leader's floor; below zero, under it", 0.01],
    turn: ["Facing", "Degrees turned from the way the leader faces: 180 faces them, 0 looks the same way, 90 looks to the leader's left", 1],
  }) as [keyof PairPlace, [string, string, number]][]).map(([key, [label, title, step]]) => {
    const wrap = el("label", "pairnumber");
    wrap.title = title;
    const input = el("input");
    input.type = "number";
    input.step = String(step);
    input.addEventListener("change", () => {
      const v = Number(input.value);
      if (!pair || input.value.trim() === "" || !Number.isFinite(v)) return fill();
      void keep({ ...shapeOf(pair), place: tidyPlace({ ...pair.place, [key]: v }) }, shapeOf(pair));
    });
    wrap.append(document.createTextNode(label), input, el("span", "dim", key === "turn" ? "°" : "m"));
    return { key, wrap, input };
  });
  const fill = () => {
    if (!pair) return;
    for (const n of numbers) if (document.activeElement !== n.input || handles?.dragging) n.input.value = String(pair.place[n.key]);
    undoButton.disabled = before.length === 0;
    redoButton.disabled = after.length === 0;
  };
  const row = (...kids: HTMLElement[]) => {
    const r = el("div", "pairrow");
    r.append(...kids);
    return r;
  };
  const doing = async (what: string, run: () => Promise<unknown>) => {
    if (busy) return;
    busy = what;
    draw();
    try {
      await run();
    } catch (e) {
      if (!/cancel/i.test(words(e))) view.say(words(e));
    } finally {
      busy = "";
      draw();
    }
  };
  const openOther = () => {
    if (!pair || !person) return;
    // The same look from the other person's side: the camera goes from this clip's space into theirs.
    const into = new THREE.Matrix4().fromArray(placeMatrix(shownPlace(pair))).invert();
    const s = view.state();
    const move = (v: number[]) => new THREE.Vector3().fromArray(v).applyMatrix4(into).toArray();
    void api.open({ ...s, camera: move(s.camera), target: move(s.target), view: "orbit", panes: undefined }).catch((e) => view.say(words(e)));
  };

  const holds = holdsSection({
    names: () => [pair!.people[0].name, pair!.people[1].name],
    holds: () => pair?.holds ?? [],
    endAsBegan: () => pair?.endAsBegan,
    marks: () => pair?.marks ?? [],
    points: (who) => (person ? view.points(who === pair!.me) : []),
    mark: (who) => view.mark(who === pair!.me),
    now: () => view.now(),
    seek: (t) => view.seek(t),
    seconds: () => view.seconds(),
    reach: (list) => (person ? view.reach(list) : []),
    say: (message) => view.say(message, true),
    change: (next) => {
      if (!pair) return;
      const was = shapeOf(pair);
      void keep({ ...was, ...(next.holds ? { holds: next.holds } : {}), ...(next.marks ? { marks: next.marks } : {}), ...("endAsBegan" in next ? { endAsBegan: next.endAsBegan ?? null } : {}) }, was);
    },
  });

  const draw = () => {
    const out: HTMLElement[] = [el("div", "label", "Pair")];
    if (!pair) {
      const add = button(busy || "Add a Person", "A second person in this view: standing still with a new animation to edit, or with another animation of this project", () =>
        void doing("Adding…", async () => {
          const made = await api.add();
          if (made) await refresh(true);
        }),
      );
      add.disabled = !!busy;
      out.push(el("div", "dim", "Two people who move together: a handshake, a throw, a counter. Each has an animation of their own, and both play on one clock."), row(add));
      box.replaceChildren(...out);
      return;
    }
    pair.people.forEach((p, i) => {
      const me = i === pair!.me;
      const line = el("div", `pairperson${me ? " self" : ""}`);
      line.title = `${p.name}\n${p.who}${p.gone ? "\nNot in the project any more" : ""}${i === 0 ? "\nLeads: the other person is placed from them" : ""}`;
      line.append(el("span", "name", p.name), el("span", "dim", `${p.who}${i === 0 ? ", leads" : ""}`));
      if (me) line.append(el("span", "dim", "this animation"));
      else {
        const edit = button("Edit", "Edit: opens this person's animation in its own tab, seen from the same place at the same moment", openOther);
        edit.disabled = p.gone || !!busy;
        line.append(edit);
      }
      out.push(line);
    });
    // The same move with the other person on another body: which one is shown, and a new one.
    const changing = pair.people[pair.changes];
    const go = (id?: string) =>
      void doing(id ? "Loading…" : "Making…", async () => {
        const to = await api.body(id);
        if (!to) return;
        before.length = after.length = 0;
        await refresh();
      });
    const bodyPick = el("select");
    bodyPick.title = `Who ${pair.people[1 - pair.changes].name} does this with. Each body has an animation, a place and holds of its own, and a mod plays the one that fits`;
    for (const b of pair.bodies) bodyPick.append(new Option(b.label, b.id, false, b.id === pair.id));
    bodyPick.value = pair.id;
    bodyPick.disabled = pair.bodies.length < 2 || !!busy;
    bodyPick.addEventListener("change", () => go(bodyPick.value));
    const addBody = button("Add a Body", `Add a Body: the same move with a man, a woman or a big man. ${changing.name}'s motion is fitted to them, and the place, holds and marks come along`, () => go());
    addBody.disabled = !pair.more || !!busy;
    const bodyRow = row(bodyPick, addBody);
    bodyRow.classList.add("pairbody");
    out.push(el("div", "label", "With"), bodyRow);
    if (pair.behind) {
      const match = button("Match", `Match: fits ${pair.behind}'s motion to this body again. Changes made to ${changing.name} itself are kept, and done again on top`, () =>
        void doing("Matching…", async () => {
          await api.match();
          await refresh();
        }),
      );
      match.disabled = !!busy;
      out.push(el("div", "dim", `${pair.behind} changed since ${changing.name} was made from it.`), row(match));
    }
    const [lead, second] = pair.people;
    const head = el("div", "label", `${second.name}'s place`);
    head.title = `Where ${second.name} stands from ${lead.name}. Kept in the project as you change it`;
    for (const b of [moveButton, turnButton]) b.disabled = !person || !!busy;
    const what = other()!;
    moveButton.title = `Move: drag ${what.name} over the floor in the view`;
    turnButton.title = `Turn: drag the ring at ${what.name}'s feet to turn them`;
    out.push(head, row(...numbers.slice(0, 2).map((n) => n.wrap)), row(...numbers.slice(2).map((n) => n.wrap)), row(moveButton, turnButton, undoButton, redoButton));
    const theirs = view.shownSeconds();
    const mine = view.seconds();
    if (theirs !== undefined && Math.abs(theirs - mine) > 0.04) {
      out.push(el("div", "dim", theirs > mine ? `${what.name} is ${(theirs - mine).toFixed(2)} s longer: its end shows only in its own tab.` : `${what.name} is ${(mine - theirs).toFixed(2)} s shorter: it holds its last pose.`));
    }
    if (person?.draft) out.push(el("div", "dim", `${what.name} has changes not applied yet. They are shown here.`));
    if (problem) out.push(el("div", "error", problem));
    else if (person?.bodyNote) out.push(el("div", "dim", person.bodyNote));
    const swap = button("Swap Lead", `${second.name} leads instead, for a move done to V. Nobody moves in the view; the place is kept from the new leader`, () =>
      void doing("Swapping…", async () => {
        pair = await api.lead();
        before.length = after.length = 0;
        showHolds();
        if (mode) setMode(mode);
      }),
    );
    const apart = button("Take Apart", "Take the pair apart: both animations stay, and where they stand from each other is forgotten (asks first)", () =>
      void doing("…", async () => {
        if (await api.remove()) await refresh();
      }),
    );
    for (const b of [swap, apart]) b.disabled = !!busy;
    out.push(row(swap, apart));
    holds.draw(!person || !!busy);
    out.push(holds.box);
    const game = button("Make for Game", "Make for Game: writes this pair into the project as files a mod plays in the game, and a script with the call. Nothing of the game is replaced. The animations go in as applied, on every body, with the Action Camera of V's animation", () =>
      void doing("Making…", async () => {
        pair = await api.game();
      }),
    );
    game.disabled = !person || !!busy;
    const made = el("span", "dim", pair.game === "changed" ? "Changed since it was made" : pair.game ? "Made" : "");
    out.push(el("div", "label", "Game"), row(game, made));
    if (busy) out.push(el("div", "dim", busy));
    box.replaceChildren(...out);
    fill();
  };

  /** A new body: a hold on a named place goes where that place is on this body's skin. One marked by a click stays as it is. */
  const settle = async (p: PairInfo) => {
    const holds = (p.holds ?? []).map((h) => {
      const there = 1 - h.by === p.changes ? view.points(p.changes === p.me).find((x) => x.name === h.point.name && x.bone === h.point.bone) : undefined;
      return there ? { ...h, point: there } : h;
    });
    const got = await api.change({ ...shapeOf(p), holds });
    if (pair?.id === got.id) pair = got;
  };
  const refresh = async (first = false): Promise<void> => {
    const mine = ++asking;
    const had = person;
    const hadId = pair?.id;
    let next: PairInfo | null;
    try {
      let asked: number;
      do {
        asked = changes;
        next = await api.info();
      } while (asked !== changes && mine === asking);
    } catch (e) {
      problem = words(e);
      next = null;
    }
    if (mine !== asking) return;
    // A place being dragged here wins over what another tab says.
    if (handles?.dragging) return;
    // Changed in the other person's tab: Undo here puts the whole pair back, and what it holds is from before that.
    if (pair && next && JSON.stringify([pair.id, pair.me, shapeOf(pair)]) !== JSON.stringify([next.id, next.me, shapeOf(next)])) before.length = after.length = 0;
    pair = next;
    if (!pair || other()!.gone) {
      problem = pair ? `${other()!.name} is not in the project any more.` : "";
      person = undefined;
      before.length = after.length = 0;
      setMode(null);
      view.hold(null);
      view.hide();
      // They may have been loading still: that refresh stops without a word, as this one is newer.
      view.busy(null);
      view.lanes();
      draw();
      return;
    }
    try {
      const same = !!had && hadId === pair.id && had.rig === other()!.rig;
      if (!same) view.busy(`Loading ${other()!.name}…`);
      const got = await api.person(!same);
      if (mine !== asking) return;
      if (!same) view.busy(`Loading ${other()!.name}…`);
      await view.show(same ? { ...got, body: undefined, bodyNote: had.bodyNote } : got, placeMatrix(shownPlace(pair)));
      if (mine !== asking) {
        // Taken apart while they were being drawn: there was nobody to hide yet.
        if (!pair || other()!.gone) view.hide();
        return;
      }
      // They may have been moved while they were being drawn.
      view.move(placeMatrix(shownPlace(pair)));
      person = { ...got, body: undefined, bodyNote: same ? had.bodyNote : got.bodyNote };
      problem = "";
      if (pair.refit) await settle(pair);
      showHolds();
      if (first) view.frame();
    } catch (e) {
      if (mine !== asking) return;
      problem = `${other()!.name} could not be shown: ${words(e)}`;
      person = undefined;
      view.hold(null);
      view.hide();
    }
    view.busy(null);
    if (mode) setMode(mode);
    view.lanes();
    draw();
  };
  draw();

  // ---- Ctrl+Z and Ctrl+Y ----
  // Caught before the timeline and VS Code see them. A press on Hold draws the buttons again, so nothing in the tab has
  // the keyboard then: what counts is where the modder pressed last (the owner, 2026-12-18: Ctrl+Z did not undo a Hold).
  const pressed = (e: PointerEvent) => {
    if (handles?.axis) return;
    touched = box.contains(e.target as Node);
  };
  const key = (e: KeyboardEvent) => {
    if (!touched || box.hidden || !pair || !(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    const redo = k === "y" || (k === "z" && e.shiftKey);
    if ((k !== "z" && !redo) || (typing && typing === document.activeElement)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (redo) travel(after, before, "Redone");
    else if (before.length) travel(before, after, "Undone");
    else view.say("Nothing more to undo in the pair", true);
  };
  box.addEventListener("input", (e) => {
    const t = e.target as HTMLInputElement;
    typing = t.type === "number" || t.type === "text" ? t : null;
  });
  box.addEventListener("change", () => (typing = null));
  box.addEventListener("focusout", () => (typing = null));
  window.addEventListener("pointerdown", pressed, true);
  window.addEventListener("keydown", key, true);

  return {
    box,
    refresh,
    other: () => {
      const o = other();
      return pair && person && o ? { name: o.name, who: o.who, seconds: view.shownSeconds() ?? o.seconds, steps: person.steps, leads: pair.me === 1, holds: (pair.holds ?? []).map((h) => ({ label: `${pair!.people[h.by].name}'s ${h.hand === "RightHand" ? "right" : "left"} hand on the ${h.point.name}`, from: h.from, to: h.to, blend: h.blend })), marks: (pair.marks ?? []).map((m) => ({ name: m.name, at: m.at })) } : null;
    },
    from: (clip) => (pair && other()?.name === clip && pair.people[pair.me].name !== clip ? placeMatrix(shownPlace(pair)) : null),
    open: openOther,
    over: () => !!mode && !!handles?.axis,
    left: () => setMode(null),
    dispose: () => {
      window.removeEventListener("pointerdown", pressed, true);
      window.removeEventListener("keydown", key, true);
      handles?.detach();
      handles?.dispose();
    },
  };
}
