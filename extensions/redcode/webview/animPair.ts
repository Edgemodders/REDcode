// The Pair tab of REDcode's animation view (docs/design/pair-mode.md, PM1): a second person beside a made clip, where
// they stand from each other, and the handles that place them. The view (animViewer.ts) draws the person on its own
// clock; the host (src/animPairs.ts) keeps the pair in the project.

import * as THREE from "three";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { inversePlace, placeMatrix, placeOf, tidyPlace, type PairPlace } from "../../../packages/anim-core/src/pairData";
import type { EditStep } from "./animEdit";
import type { AnimsViewState, BodyData } from "./animViewer";
import type { DeformGraph } from "./deformGraph";
import { el } from "./viewerKit";

/** The pair as the host keeps it (src/animPairs.ts PairInfo). */
export interface PairInfo {
  id: string;
  name: string;
  me: 0 | 1;
  people: { name: string; rig: string; who: string; seconds: number; gone: boolean }[];
  place: PairPlace;
  /** Made for the game, and whether a clip or the place changed since. */
  game?: "current" | "changed";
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

export interface PairSource {
  info(): Promise<PairInfo | null>;
  add(): Promise<PairInfo | null>;
  /** The other person's clip as it is now; withBody: the body's meshes too. */
  person(withBody: boolean): Promise<PairPerson>;
  place(place: PairPlace): Promise<PairInfo>;
  lead(): Promise<PairInfo>;
  open(state: AnimsViewState): Promise<unknown>;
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
  /** The person's length as drawn, or undefined. */
  shownSeconds(): number | undefined;
  /** Fits the view to both. */
  frame(): void;
  /** The other person's steps changed, for the timeline's read-only lanes. */
  lanes(): void;
  say(message: string, plain?: boolean): void;
}

export interface PairPanel {
  box: HTMLElement;
  /** Reads the pair again: at first, and when the host says it changed. */
  refresh(first?: boolean): Promise<void>;
  /** The other person for the timeline: their name, length and steps. */
  other(): { name: string; who: string; seconds: number; steps: EditStep[]; leads: boolean } | null;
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
  /** The places before each change, for Undo. */
  const before: PairPlace[] = [];

  /** The other person in this clip's space: the pair's place, or the way back when the second person's clip is open. */
  const shownPlace = (p: PairInfo) => (p.me === 0 ? p.place : inversePlace(p.place));
  const other = () => (pair ? pair.people[1 - pair.me] : undefined);

  // ---- the handles on the floor ----
  const stand = new THREE.Object3D();
  let handles: TransformControls | undefined;
  let from: PairPlace | undefined;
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
          if (e.value) from = pair?.place;
          else if (from && pair) void keep(pair.place, from);
        });
        handles.addEventListener("objectChange", () => {
          if (!pair || !handles?.dragging) return;
          stand.updateMatrix();
          const shown = placeOf(stand.matrix.elements);
          pair = { ...pair, place: tidyPlace(pair.me === 0 ? shown : inversePlace(shown)) };
          view.move(placeMatrix(shownPlace(pair)));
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
  /** Keeps a place in the project, the one before it for Undo. */
  const keep = async (place: PairPlace, was?: PairPlace) => {
    if (!pair) return;
    if (was && JSON.stringify(was) === JSON.stringify(place)) return;
    if (was) before.push(was);
    pair = { ...pair, place };
    view.move(placeMatrix(shownPlace(pair)));
    if (mode) standAt(placeMatrix(shownPlace(pair)));
    fill();
    try {
      await api.place(place);
    } catch (e) {
      view.say(`The place was not kept: ${words(e)}`);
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
  const undoButton = button("Undo", "Undo the last change of place", () => {
    const was = before.pop();
    if (was) void keep(was);
  });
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
      void keep(tidyPlace({ ...pair.place, [key]: v }), pair.place);
    });
    wrap.append(document.createTextNode(label), input, el("span", "dim", key === "turn" ? "°" : "m"));
    return { key, wrap, input };
  });
  const fill = () => {
    if (!pair) return;
    for (const n of numbers) if (document.activeElement !== n.input || handles?.dragging) n.input.value = String(pair.place[n.key]);
    undoButton.disabled = before.length === 0;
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
    void api.open({ ...s, camera: move(s.camera), target: move(s.target), view: "orbit" }).catch((e) => view.say(words(e)));
  };

  const draw = () => {
    const out: HTMLElement[] = [el("div", "label", "Pair")];
    if (!pair) {
      const add = button(busy || "Add a Person", "A second person in this view: standing still with a new clip to edit, or with another made clip of this project", () =>
        void doing("Adding…", async () => {
          const made = await api.add();
          if (made) await refresh(true);
        }),
      );
      add.disabled = !!busy;
      out.push(el("div", "dim", "Two people who move together: a handshake, a throw, a counter. Each has a clip of their own, and both play on one clock."), row(add));
      box.replaceChildren(...out);
      return;
    }
    pair.people.forEach((p, i) => {
      const me = i === pair!.me;
      const line = el("div", `pairperson${me ? " self" : ""}`);
      line.title = `${p.name}\n${p.who}${p.gone ? "\nNot in the project any more" : ""}${i === 0 ? "\nLeads: the other person is placed from them" : ""}`;
      line.append(el("span", "name", p.name), el("span", "dim", `${p.who}${i === 0 ? ", leads" : ""}`));
      if (me) line.append(el("span", "dim", "this clip"));
      else {
        const edit = button("Edit", "Edit: opens this person's clip in its own tab, seen from the same place at the same moment", openOther);
        edit.disabled = p.gone || !!busy;
        line.append(edit);
      }
      out.push(line);
    });
    const [lead, second] = pair.people;
    const head = el("div", "label", `${second.name}'s place`);
    head.title = `Where ${second.name} stands from ${lead.name}. Kept in the project as you change it`;
    for (const b of [moveButton, turnButton]) b.disabled = !person || !!busy;
    const what = other()!;
    moveButton.title = `Move: drag ${what.name} over the floor in the view`;
    turnButton.title = `Turn: drag the ring at ${what.name}'s feet to turn them`;
    out.push(head, row(...numbers.slice(0, 2).map((n) => n.wrap)), row(...numbers.slice(2).map((n) => n.wrap)), row(moveButton, turnButton, undoButton));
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
        before.length = 0;
        if (mode) setMode(mode);
      }),
    );
    const apart = button("Take Apart", "Take the pair apart: both clips stay, and where they stand from each other is forgotten (asks first)", () =>
      void doing("…", async () => {
        if (await api.remove()) await refresh();
      }),
    );
    for (const b of [swap, apart]) b.disabled = !!busy;
    out.push(row(swap, apart));
    const game = button("Make for Game", "Make for Game: writes this pair into the project as files a mod plays in the game, and a script with the call. Nothing of the game is replaced. The clips go in as applied", () =>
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

  const refresh = async (first = false): Promise<void> => {
    const mine = ++asking;
    const had = person;
    const hadId = pair?.id;
    let next: PairInfo | null;
    try {
      next = await api.info();
    } catch (e) {
      problem = words(e);
      next = null;
    }
    if (mine !== asking) return;
    // A place being dragged here wins over what another tab says.
    if (handles?.dragging) return;
    pair = next;
    if (!pair || other()!.gone) {
      problem = pair ? `${other()!.name} is not in the project any more.` : "";
      person = undefined;
      before.length = 0;
      setMode(null);
      view.hide();
      view.lanes();
      draw();
      return;
    }
    const matrix = placeMatrix(shownPlace(pair));
    try {
      const same = !!had && hadId === pair.id && had.rig === other()!.rig;
      const got = await api.person(!same);
      if (mine !== asking) return;
      await view.show(same ? { ...got, body: undefined, bodyNote: had.bodyNote } : got, matrix);
      person = { ...got, body: undefined, bodyNote: same ? had.bodyNote : got.bodyNote };
      problem = "";
      if (first) view.frame();
    } catch (e) {
      if (mine !== asking) return;
      problem = `${other()!.name} could not be shown: ${words(e)}`;
      person = undefined;
      view.hide();
    }
    if (mode) setMode(mode);
    view.lanes();
    draw();
  };
  draw();

  return {
    box,
    refresh,
    other: () => {
      const o = other();
      return pair && person && o ? { name: o.name, who: o.who, seconds: view.shownSeconds() ?? o.seconds, steps: person.steps, leads: pair.me === 1 } : null;
    },
    open: openOther,
    over: () => !!mode && !!handles?.axis,
    left: () => setMode(null),
    dispose: () => {
      handles?.detach();
      handles?.dispose();
    },
  };
}
