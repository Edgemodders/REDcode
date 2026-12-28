// The Animation Timeline under REDcode's animation view (docs/design/animation-timeline.md, TL2 to TL4): a made
// clip's timeline steps as blocks on tracks, with the clip's other steps (layers, pins, keys, trim, loop) as marks,
// played live in the view while the modder works. The blocks are worked out by anim-core's evaluateTimeline, the
// same code Apply runs in Node.
//
// The lanes are drawn as EDGEwave's mix draws them (EDGEwave 0.3.0, webview/editor.ts drawMix and media/editor.css:
// a ruler, one lane per track, the selected one shaded with the accent bar at its left and its block outlined in the
// accent colour, a checkbox per lane), copied here per decision 6; trim, snap, split, blends, keys and jump ticks
// are added in the same look.

import { framesOfData, parseGlb } from "../../../packages/anim-core/src/clipData";
import type { Frames } from "../../../packages/anim-core/src/pose";
import { ActionCameraDefaults, evaluateTimeline, rigProfile, type LayerSource, type MoveKey, type RigProfile, type ShotKey, type TimelineStep, type Transition } from "../../../packages/anim-core/src/timeline";
import { skeletonOf } from "../../../packages/anim-core/src/pose";
import { moveOnText, isHold, moveText, sourceName, type EditInfo, type EditStep } from "./animEdit";
import { el } from "./viewerKit";

export interface TimelineHost {
  info: EditInfo;
  /** The steps, shared with the Edit panel (applied or not). */
  steps(): EditStep[];
  /** A change from the timeline: the whole list, waiting for Apply. */
  setSteps(next: EditStep[]): void;
  /** Applied steps differ from these. */
  dirty(): boolean;
  apply(): void;
  /** The clip as made (no source), or an animation block's clip, as a one-clip .glb. */
  clip(source?: LayerSource): Promise<ArrayBuffer>;
  now(): number;
  /** Puts the time marker at t; keep: playback goes on from there (Play Block's loop) instead of pausing. */
  seek(t: number, keep?: boolean): void;
  playing(): boolean;
  /** A block was selected on the timeline (its place in the Edit tab's list), or none: the Edit tab marks its step. */
  selected?(stepIndex: number | null): void;
  togglePlay(): void;
  /** Plays these frames in the view in place of the applied clip, or the applied clip again (null). */
  preview(frames: Frames | null): void;
  /** The Edit panel's step at this place, chosen. */
  chooseStep(index: number): void;
  /** The grabbed bone changed (TL4): the view puts its handles on it, or takes them away. */
  grabbed(bone: string | null, mode: "move" | "turn"): void;
  /** Says something in the status line: a problem, or with plain true, news that is not one. */
  say(message: string, plain?: boolean): void;
  /** The bones chosen in the Bones tab (TL10, choosing bones), in the rig's order; empty when none. */
  chosen?(): string[];
  /**
   * Copy and paste across clips (TL10): Ctrl+C and Ctrl+V go to the view, which decides what is copied (a block, a
   * pose, a motion) and keeps it with the host. Without them, a block is copied within this timeline.
   */
  copy?(): void;
  paste?(): void;
  /** A block was clicked: the block is what was selected last (Ctrl+C copies it, not the chosen bones). */
  picked?(): void;
  /** The range on the ruler (I and O, or Shift+drag): what a motion copy takes. */
  range?(): { from: number; to: number } | null;
  setRange?(r: { from: number; to: number } | null): void;
  /** I or O: the range's start or end at the time marker. */
  markRange?(end: "in" | "out"): void;
  /** The game clip search (src/clipIndex.ts, searchClips); missing when the clip index was never built. */
  clipSearch?(query: string): Promise<ClipSearch>;
  buildClipIndex?(): Promise<{ files: number; clips: number } | null>;
  openGameClip?(set: string, clip: string): Promise<unknown>;
  /** PS3: an item and a slot for an Equip mark (null: closed). */
  pickItem?(item?: string): Promise<{ item: string; slot: string } | null>;
  /** The pair mode (PM1): the other person, whose tracks are drawn under this clip's, to read; null on a clip alone. */
  other?(): { name: string; who: string; seconds: number; steps: EditStep[]; leads: boolean; holds: { label: string; from: number; to: number; blend: number }[]; marks: { name: string; at: number }[] } | null;
  /** Their clip in its own tab, to edit. */
  openOther?(): void;
}

/** PS3's Props lane: a mark that puts an item in a slot (equip) or takes one out (unequip). */
export type PropMark = Extract<TimelineStep, { step: "prop" }>;
/** PS4's view: V's camera on the head, and its look keys. */
export type ViewStep = Extract<TimelineStep, { step: "view" }>;

/** searchClips' answer as it crosses to the page (src/clipIndex.ts ClipHit). */
export interface ClipSearch {
  missing?: boolean;
  building?: boolean;
  total?: number;
  hits?: { set: string; clip: string; seconds: number; rig: string | null; fits: "same" | "person" | "other" }[];
}

/** A grabbed bone's place and turn at the time marker, as a move keys them; `scene`: the same in the animation's own space, for a hold. */
export interface GrabValue {
  place?: number[];
  turn?: number[];
  scene?: { place?: number[]; turn?: number[] };
}

export interface TimelinePanel {
  box: HTMLElement;
  /** The steps changed in the Edit panel: drawn and worked out again. */
  changed(): void;
  /** The steps are about to change elsewhere (the Edit tab): Undo comes back to them as they are now. */
  remember(): void;
  /** The time marker moved (a frame of playback, a scrub): drawn again. */
  tick(): void;
  /** The rig's profile, once the clip as made is read: which bones bend an arm or a leg. */
  profile(): RigProfile | undefined;
  /** Grabbing (TL4): a bone is picked in the 3D view. */
  grab(bone: string | null): void;
  /** A bone that ends a chain (a hand or a foot), which a click near it prefers. */
  isChain(bone: string): boolean;
  /** Whether a bone can be moved (a hand or foot by its arm or leg, the root or hips by sliding); the rest only turn. */
  canMove(bone: string): boolean;
  /** Move or Turn for the grabbed bone, as the W and E keys set it. */
  setGrabMode(mode: "move" | "turn"): void;
  /**
   * Several bones turned at once (Curl, the owner, 2026-11-26): a move on these bones at the time marker, found or made,
   * keyed with each bone's turn (its rotation from its parent, x y z w). Start, set as a slider moves, end: one Undo.
   */
  poseStart(bones: string[]): void;
  poseSet(turns: Record<string, number[]>): void;
  poseEnd(): void;
  /**
   * Add Clip (the Bones tab, the owner, 2026-11-26): whether a short move on a bone, with its blend, fits on the selected
   * track at the time marker; why not when it does not (no bone, no track, the marker inside a clip).
   */
  addClipRoom(bone: string | null): { ok: true } | { ok: false; why: string };
  /** Adds that move and its blend, selected; the bone stays grabbed to pose it. */
  addClip(bone: string): void;
  /** An animation block of another clip at the time marker, on a new track above the others (Use in Timeline). */
  addAnimation(source: LayerSource): void;
  /** Called after each drawing of the timeline: a change of its steps, its selection, or the time. */
  onDraw(cb: () => void): void;
  /** The Bones tab's chosen bones changed: the block's On list and the Add form offer them. */
  chosenChanged(): void;
  /**
   * A drag of the grabbed bone starts, goes on (with its new value at the time marker) and ends. `exact`: a position pasted
   * or typed, keyed where nothing above it on the timeline moves the bone away again. `onSelf`: a spot on this person's
   * own body, which the hand goes along with, where any other exact spot is one of the room.
   */
  grabStart(exact?: boolean, onSelf?: boolean): void;
  /** Whether the selected move keeps its hand or foot on a spot of the room while the body moves. */
  staysPut(): boolean;
  grabMove(value: GrabValue): void;
  grabEnd(): void;
  /**
   * Hold Here (the owner, 2026-12-24): the grabbed bone stays where it is from the time marker for a second, with a
   * blend after it; a hand or a foot on its spot in the animation's space, whatever the body does.
   */
  holdHere(value: GrabValue): void;
  /** The keys of the timeline, while the 3D view or the timeline has the keyboard: true when taken. */
  key(e: KeyboardEvent): boolean;
  /** The selected block, as in the list, or null (copy). */
  selectedBlock(): Block | null;
  /** The Edit tab's step at this place selected on the timeline, brought into view; not a block: nothing selected. */
  select(stepIndex: number): void;
  /** Paste (TL10): a block at the time marker on a free track, kept inside the clip: the length it was cut to, if cut. */
  pasteBlock(b: Block): number | undefined;
  /**
   * Paste a pose (decision 12): a move on these bones with one key, held from the time marker for a second, with a
   * blend in and out, kept inside the clip.
   */
  pastePose(turns: Record<string, number[]>): void;
  /** Paste a motion: an animation block of the source from `from`, `length` long, on these bones, at the time marker, kept inside the clip: the length it was cut to, if cut. */
  pasteMotion(source: LayerSource, from: number, length: number, bones: string[]): number | undefined;
  /** The Action Camera (PS2's Shot): its keys, by time (none: no Shot step). */
  shotKeys(): ShotKey[];
  /** A Shot key at the time marker with this camera, in place of one within a frame of it (one Undo). */
  keyShot(camera: Omit<ShotKey, "at">): void;
  /** The Shot lane shown even with no keys (the view is in Shot), or only when there are keys. */
  showShotLane(on: boolean): void;
  /** The Action Camera's glides out of V's eyes before its first key and back after its last, in seconds. */
  shotGlides(): { glideIn: number; glideOut: number };
  /** PS3: the Props lane's marks, by time: the view hangs each Equip's item on its slot's bone until the slot's next mark. */
  props(): PropMark[];
  /** PS4: the View step as the timeline has it now (applied or not), or undefined. */
  viewStep(): ViewStep | undefined;
  /** PS4: the camera on the head (Head in the bar), one Undo. */
  setViewFollow(on: boolean): void;
  /** PS4: a View key at the time marker with this look, in place of one within a frame of it (one Undo). */
  keyView(look: { yaw: number; pitch: number; roll?: number }): void;
  /**
   * The Camera track: a key at the time marker on the camera block there (a Look block made when there is none), with
   * this look and place, in place of one within a frame of it (one Undo).
   */
  keyCamera(look: { yaw: number; pitch: number; roll?: number; right?: number; up?: number; forward?: number }): void;
  /** The Camera track's steps as the timeline has them now, for Eyes; null when the clip has no camera block. */
  cameraSteps(): EditStep[] | null;
  /** An older View step (Head and View keys) turned into the Camera track: a block over the clip; whether it was. */
  upgradeView(): boolean;
  dispose(): void;
}

export type Block = Extract<TimelineStep, { step: "anim" | "move" | "blend" }>;
type Lane = { track: number; name: string; off: boolean };

const Fps = 30;
const Ruler = 18;
const LaneH = 32;
const Edge = 6;
/** The other person of a pair under the lanes: their heading, and their tracks' thinner lanes. */
const OtherHead = 18;
const OtherLane = 20;
const Transitions: Transition[] = ["smooth", "linear", "in", "out", "overshoot", "hold"];
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const r4 = (v: number[]) => v.map((x) => Math.round(x * 10000) / 10000);
const s2 = (t: number) => `${t.toFixed(2)} s`;
const isBlock = (s: EditStep): s is Block => s.step === "anim" || s.step === "move" || s.step === "blend";
const isTimeline = (s: EditStep): s is TimelineStep => ["anim", "move", "blend", "track", "line", "end", "shot", "prop", "view"].includes(s.step);
const lookText = (k: { yaw?: number; pitch?: number; roll?: number }) =>
  [k.pitch ? `${Math.abs(k.pitch).toFixed(0)}° ${k.pitch < 0 ? "down" : "up"}` : "", k.yaw ? `${Math.abs(k.yaw).toFixed(0)}° ${k.yaw > 0 ? "left" : "right"}` : "", k.roll ? `${k.roll.toFixed(0)}° tilt` : ""].filter(Boolean).join(", ") || "ahead";
/** A block on the Camera track (a move on V's camera). */
const isCam = (s: EditStep): boolean => s.step === "move" && "camera" in (s as Extract<TimelineStep, { step: "move" }>).on;
/** A camera block's name: Look, or Follow head with its amount (and its looks on top). */
const camLabel = (s: Extract<TimelineStep, { step: "move" }>) =>
  (s.follow?.amount ?? 0) > 0 ? `Follow head ${Math.round(s.follow!.amount * 100)}%${s.keys.length ? `, ${s.keys.length} look ${s.keys.length === 1 ? "key" : "keys"}` : ""}` : `Look${s.keys.length ? `, ${s.keys.length} ${s.keys.length === 1 ? "key" : "keys"}` : ""}`;
const shortItem = (item: string) => item.replace(/^Items\./, "");
const shortSlot = (slot: string) => slot.replace(/^AttachmentSlots\./, "");
/** A mark's slot: Equip's slot (the right hand when not given), or the slot Unequip empties. */
const markSlot = (m: PropMark) => (m.equip ? m.slot || "AttachmentSlots.WeaponRight" : m.unequip || m.slot || "AttachmentSlots.WeaponRight");
const markText = (m: PropMark) => (m.equip ? `Equip ${shortItem(m.equip)} on ${shortSlot(markSlot(m))}` : `Unequip ${shortSlot(markSlot(m))}`);
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

function css(name: string, fallback: string): string {
  return getComputedStyle(document.body).getPropertyValue(name).trim() || fallback;
}
const colours = () => ({
  accent: css("--accent", "#fcee0a"),
  cyan: css("--cyan", "#19f3ff"),
  red: css("--red", "#ff2a52"),
  dim: css("--dim", "#8a93a8"),
  line: css("--line", "#262c3d"),
  fg: css("--vscode-foreground", "#cccccc"),
  shade: css("--vscode-editorWidget-background", "rgba(128,128,128,.08)"),
  bg: css("--vscode-editor-background", "#0d1017"),
  font: css("--vscode-editor-font-family", "monospace"),
});

export function timelinePanel(host: TimelineHost): TimelinePanel {
  const info = host.info;
  const box = el("div", "animtimeline");
  const grip = el("div", "tlgrip");
  grip.title = "Drag to give the timeline more or less height";
  const bar = el("div", "toolbar tlbar");
  const lanesBox = el("div", "tllanes");
  const checks = el("div", "tlchecks");
  const canvas = el("canvas") as HTMLCanvasElement;
  canvas.tabIndex = 0;
  lanesBox.append(checks, canvas);
  const status = el("div", "dim tlstatus", "Reading the unedited animation…");
  /** The Add form for another clip (a made one, or a game clip with its search), in its own row so a redraw keeps its focus. */
  const form = el("div", "toolbar tlbar tlform");
  const found = el("div", "tlfound");
  form.hidden = found.hidden = true;
  // Hide and Show at the bar's right end (the owner, 2026-12-20): more height for the view, with Apply, Undo and Redo kept.
  const foldButton = el("button", "tlfold") as HTMLButtonElement;
  let folded = false;
  const FoldKey = "redcode.timelineFolded";
  const fold = (to: boolean) => {
    // The keyboard goes with what is hidden or shown: on a hidden canvas it would be lost, and H would show nothing again.
    const hadKeys = to ? lanesBox.contains(document.activeElement) : document.activeElement === foldButton;
    folded = to;
    box.classList.toggle("folded", to);
    foldButton.textContent = to ? "Show" : "Hide";
    foldButton.title = to ? "Show the tracks again (H)" : "Hide the tracks, for more height in the view (H). Apply, Undo and Redo stay here";
    try {
      localStorage.setItem(FoldKey, to ? "1" : "");
    } catch {
      // Not kept.
    }
    if (hadKeys) (to ? foldButton : canvas).focus({ preventScroll: true });
  };
  foldButton.addEventListener("click", () => fold(!folded));
  foldButton.addEventListener("keydown", (e) => void key(e));
  try {
    fold(localStorage.getItem(FoldKey) === "1");
  } catch {
    fold(false);
  }
  box.append(grip, bar, foldButton, form, found, lanesBox, status);

  // ---- the state ----
  let base: Frames | undefined;
  let profile: RigProfile | undefined;
  let baseSeconds = info.seconds;
  const sources = new Map<string, Frames>();
  const reading = new Set<string>();
  let jumps: number[] = [];
  let error = "";
  let resultSeconds = info.seconds;
  /** The selected block (its place in the display list), and a key or a stretch of a move. */
  let sel: { index: number; key?: number; stretch?: number } | null = null;
  /** A question in the bar waiting for an answer (Trim Left's Move to Start), shown in place of the bar until then. */
  let question: (() => HTMLElement[]) | null = null;
  /** The note that a repeated clip keeps its start, said once. */
  let repeatNoted = false;
  /** Play Block: the selected block's stretch, played round and round until stopped (the owner, 2026-12-05). */
  let loopBlock: { s: number; e: number } | null = null;
  let selLane: number | null = null;
  /** onDraw's callers, told after each drawing (the Bones tab's Add Clip follows the time and the selected track). */
  const drawListeners: (() => void)[] = [];
  /** The bone grabbed in the 3D view (TL4), and how a drag changes it. */
  let grabbedBone: string | null = null;
  let grabMode: "move" | "turn" = "turn";
  const history: EditStep[][] = [];
  const future: EditStep[][] = [];
  let clipboard: Block | null = null;
  // The view: seconds per pixel and the time at the canvas's left edge.
  let spp = 0.01;
  let left = 0;
  /**
   * The modder zoomed or scrolled the time: until Fit, the view is theirs. Before that it follows the clip, fitting
   * again when the panel is resized (EDGEweb's V-R1: a new walk opened at about 100 s for its 56 s, fitted before the
   * panel had its width) or the clip grows past it (L4).
   */
  let byHand = false;
  let fitted = false;

  // ---- the display list: the steps, with the clip as made as a block when none is there yet ----
  const display = (): EditStep[] => {
    const steps = host.steps();
    if (steps.some((s) => s.step === "anim")) return steps;
    const tracks = steps.filter((s): s is Extract<TimelineStep, { track: number }> => isTimeline(s) && "track" in s).map((s) => s.track);
    const track = tracks.length ? Math.min(0, ...tracks) - 1 : 0;
    return [{ step: "anim", track, start: 0, length: r3(baseSeconds), clip: "base" }, ...steps];
  };
  const blocksOf = (list: EditStep[]) => list.map((s, index) => ({ s, index })).filter((x): x is { s: Block; index: number } => isBlock(x.s));
  /** One pass of a block: its length, or for an animation block with none, the rest of its clip. */
  const passOf = (b: Block): number => {
    if (b.step !== "anim" || b.length !== undefined) return b.length ?? 0;
    const f = b.clip && b.clip !== "base" ? sources.get(JSON.stringify(b.clip)) : base;
    return f ? (f.count - 1) / f.fps - (b.from ?? 0) : 1;
  };
  /** How many times an animation block plays in a row (Repeat, the owner, 2026-12-05); 1 for anything else. */
  const timesOf = (b: Block): number => (b.step === "anim" ? Math.max(1, Math.round(b.repeat ?? 1)) : 1);
  /** The time a block spans: one pass, times its repeat. */
  const lengthOf = (b: Block): number => passOf(b) * timesOf(b);
  /**
   * Repeat set on an animation block (the owner, 2026-12-05: an idle three times, then walking on): what starts at or
   * after its old end, on every track (its joins, the next clips, the end marker), moves by the time it gained or lost.
   */
  const setRepeat = (list: EditStep[], index: number, n: number) => {
    const s = list[index];
    if (!s || !isBlock(s) || s.step !== "anim") return;
    const oldEnd = endOf(s);
    if (n > 1) s.repeat = n;
    else delete s.repeat;
    const by = r3(endOf(s) - oldEnd);
    if (Math.abs(by) < 1e-6) return;
    list.forEach((x, i) => {
      if (i !== index && isBlock(x) && x.start >= oldEnd - 1e-3) x.start = r3(Math.max(0, x.start + by));
    });
    const e = endStep(list);
    if (e && e.at >= oldEnd - 1e-3) e.at = r3(Math.max(0, e.at + by));
  };
  /** A repeated block as one block per pass, back to back (before a cut inside it). */
  const unroll = (b: Block): Block[] => {
    const n = timesOf(b);
    if (n <= 1) return [b];
    const pass = passOf(b);
    return Array.from({ length: n }, (_, i) => {
      const c = clone(b) as Extract<Block, { step: "anim" }>;
      delete c.repeat;
      c.start = r3(b.start + i * pass);
      c.length = r3(pass);
      return c;
    });
  };
  const endOf = (b: Block) => b.start + lengthOf(b);
  const lanesOf = (list: EditStep[]): Lane[] => {
    const tracks = new Set<number>();
    for (const s of list) if (isTimeline(s) && "track" in s) tracks.add(s.track);
    return [...tracks]
      .sort((a, b) => b - a)
      .map((track) => {
        const t = list.find((s): s is Extract<TimelineStep, { step: "track" }> => s.step === "track" && s.track === track);
        return { track, name: t?.name ?? "", off: !!t?.off };
      });
  };
  const legacy = (list: EditStep[]) => list.map((s, index) => ({ s, index })).filter((x) => !isTimeline(x.s));
  const endStep = (list: EditStep[]) => list.find((s): s is Extract<TimelineStep, { step: "end" }> => s.step === "end");
  // ---- The Action Camera (PS2's Shot until 2026-12-18): a lane of its own under the tracks, keys only, no frame of the
  // clip changed; Apply keeps it in the record for the game, with its glides out of V's eyes and back ----
  const shotStep = (list: EditStep[]) => list.find((s): s is Extract<TimelineStep, { step: "shot" }> => s.step === "shot");
  /** The view is in Shot: the lane shows even before its first key. */
  let shotLaneWanted = false;
  const hasShotLane = (list: EditStep[]) => shotLaneWanted || !!shotStep(list)?.keys.length;
  /** The Shot lane's key the modder picked (its index by time), or -1. */
  let selShot = -1;
  const shotSorted = (list: EditStep[]) => [...(shotStep(list)?.keys ?? [])].sort((a, b) => a.at - b.at);

  // ---- PS3's Props lane: Equip and Unequip marks, under the Shot lane, written into the clip as the game's item
  // events on Apply ----
  /** The marks with their place in the step list, by time. */
  const propMarks = (list: EditStep[]) =>
    list
      .map((s, index) => ({ s, index }))
      .filter((x): x is { s: PropMark; index: number } => x.s.step === "prop")
      .sort((a, b) => a.s.at - b.s.at);
  const hasPropLane = (list: EditStep[]) => list.some((s) => s.step === "prop");
  /** The mark the modder picked (its place in the step list), or -1. */
  let selProp = -1;
  // ---- PS4's View lane: V's camera on the head (the step's follow) and look keys, worked out with V's control bones on Apply ----
  const viewStepOf = (list: EditStep[]) => list.find((s): s is ViewStep => s.step === "view");
  const hasViewLane = (list: EditStep[]) => {
    const v = viewStepOf(list);
    return !!v && (!!v.follow || !!v.keys?.length);
  };
  const viewSorted = (list: EditStep[]) => [...(viewStepOf(list)?.keys ?? [])].sort((a, b) => a.at - b.at);
  /** The View lane's key the modder picked (its index by time), or -1. */
  let selView = -1;
  /** What each slot holds just after t, from the marks: slot to item. */
  const heldAt = (list: EditStep[], t: number) => {
    const held = new Map<string, string>();
    for (const { s } of propMarks(list)) {
      if (s.at > t + 1e-6) break;
      if (s.equip) held.set(markSlot(s), s.equip);
      else held.delete(markSlot(s));
    }
    return held;
  };
  const clipEnd = (list: EditStep[]) => endStep(list)?.at ?? Math.max(0, ...blocksOf(list).map((b) => endOf(b.s)));

  /** The steps as they are now, for Undo. */
  const remember = () => {
    history.push(clone(display()));
    if (history.length > 100) history.shift();
    future.length = 0;
  };
  /** A change: the whole display list becomes the steps (the clip as made made real the first time), with an Undo. */
  const commit = (next: EditStep[], keepHistory = true) => {
    // Another change answers an open question (Trim Left's Move to Start) with no.
    question = null;
    if (keepHistory) remember();
    host.setSteps(next);
    redraw();
    schedule();
  };
  /** A working copy to change and commit. */
  const working = () => clone(display());

  // ---- working it out ----
  let pending = false;
  const schedule = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      evaluate();
    });
  };
  const readSource = (clip: LayerSource) => {
    const key = JSON.stringify(clip);
    if (sources.has(key) || reading.has(key)) return;
    reading.add(key);
    host.clip(clip).then(
      (bytes) => {
        sources.set(key, framesOfData(parseGlb(bytes), Fps));
        reading.delete(key);
        redraw();
        schedule();
      },
      (e) => {
        reading.delete(key);
        error = `Could not read ${sourceName(clip)}: ${e instanceof Error ? e.message : String(e)}`;
        showStatus();
      },
    );
  };
  const evaluate = () => {
    if (!base) return;
    const list = display();
    for (const b of blocksOf(list)) if (b.s.step === "anim" && b.s.clip && b.s.clip !== "base") readSource(b.s.clip);
    if (reading.size) {
      status.textContent = "Reading the clips' animations…";
      return;
    }
    try {
      const r = evaluateTimeline(base, list, { sources: (c) => sources.get(JSON.stringify(c)), profile });
      jumps = r.jumps;
      resultSeconds = (r.frames.count - 1) / r.frames.fps;
      error = "";
      const timeline = host.steps().some(isTimeline);
      host.preview(host.dirty() && timeline ? r.frames : null);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    redraw();
    showStatus();
  };
  const showStatus = () => {
    const list = display();
    const others = legacy(list).length;
    const parts: string[] = [];
    if (error) parts.push(error);
    else if (host.dirty()) parts.push(`Playing the timeline as changed${others ? `, without the ${others} other step${others === 1 ? "" : "s"} in the Steps lane (Apply puts them on top)` : ""}. Apply rebuilds the animation.`);
    else parts.push("As applied.");
    if (jumps.length) parts.push(`${jumps.length} jump${jumps.length === 1 ? "" : "s"} (red on the ruler: click one for a blend).`);
    if (grabbedBone) parts.push(`${grabbedBone} grabbed: drag its handles to key it at the time marker (${grabMode === "move" ? "W" : "E"}; W moves a hand or foot, E turns, Esc lets go).`);
    status.textContent = parts.join(" ");
    status.classList.toggle("tlerror", !!error);
  };

  host.clip().then(
    (bytes) => {
      base = framesOfData(parseGlb(bytes), Fps);
      baseSeconds = (base.count - 1) / base.fps;
      profile = rigProfile([...base.rot.keys()], skeletonOf(base.json.nodes));
      status.textContent = "";
      redraw();
      schedule();
    },
    (e) => {
      status.textContent = `Could not read the unedited animation: ${e instanceof Error ? e.message : String(e)}`;
    },
  );

  // ---- geometry ----
  const width = () => canvas.clientWidth || 1;
  const x = (t: number) => (t - left) / spp;
  const tAt = (px: number) => left + px * spp;
  const snapFrame = (t: number) => Math.round(t * Fps) / Fps;
  /** Snaps to frames, and to block edges, the time marker and the end within a few pixels; Alt holds it off. */
  const snap = (t: number, alt: boolean, skip?: number) => {
    if (alt) return Math.max(0, t);
    const list = display();
    const edges = [0, host.now(), clipEnd(list), ...blocksOf(list).filter((b) => b.index !== skip).flatMap((b) => [b.s.start, endOf(b.s)])];
    let best = snapFrame(t);
    let d = 6 * spp;
    for (const e of edges) if (Math.abs(e - t) < d) [best, d] = [e, Math.abs(e - t)];
    return Math.max(0, r3(best));
  };
  // ---- going block by block (the owner, 2026-12-05: a walk made for V has many clips back to back) ----
  /** Where blocks start and end (blends left out: they sit on the joins), the clip's start and end. */
  const boundaries = (): number[] => {
    const list = display();
    const ts = new Set<number>([0, r3(clipEnd(list))]);
    for (const { s } of blocksOf(list)) {
      if (s.step === "blend") continue;
      ts.add(r3(s.start));
      ts.add(r3(endOf(s)));
    }
    return [...ts].sort((a, b) => a - b);
  };
  /** The time marker to the next block boundary after it, or the one before. */
  const toBoundary = (way: 1 | -1) => {
    const t = host.now();
    const all = boundaries();
    const to = way > 0 ? all.find((b) => b > t + 1e-3) : [...all].reverse().find((b) => b < t - 1e-3);
    if (to === undefined) return host.say(way > 0 ? "No clip edge after the time marker" : "No clip edge before the time marker", true);
    host.seek(to);
    bringIntoView(to, to);
  };
  /** Scrolls time so a stretch shows, when it does not. */
  const bringIntoView = (s: number, e: number) => {
    const w = width();
    if (x(s) >= 0 && x(e) <= w) return;
    left = Math.max(0, s - (w * spp - Math.min(e - s, w * spp)) / 2);
  };
  /** The selected block's stretch for Play Block, or why there is none. */
  const selectedStretch = (): { s: number; e: number } | string => {
    const list = display();
    const s = sel ? list[sel.index] : undefined;
    if (!s || !isBlock(s)) return "Select a clip on the timeline to play it alone";
    return { s: s.start, e: endOf(s) };
  };
  /** Play Block on and off: the selected block round and round, from its start. */
  const playBlock = () => {
    if (loopBlock) {
      loopBlock = null;
      if (host.playing()) host.togglePlay();
      redraw();
      return;
    }
    const r = selectedStretch();
    if (typeof r === "string") return host.say(r);
    loopBlock = r;
    host.seek(r.s, true);
    if (!host.playing()) host.togglePlay();
    redraw();
  };
  /** A new block selected while Play Block runs: it plays that one instead. */
  const followLoop = () => {
    if (!loopBlock) return;
    const r = selectedStretch();
    if (typeof r === "string") {
      loopBlock = null;
      return;
    }
    loopBlock = r;
    host.seek(r.s, true);
  };
  /** The looping clip (the owner, 2026-12-05): the animation block marked loop, its start and end; none when no block is. */
  const loopOf = (list: EditStep[]): { index: number; s: number; e: number } | null => {
    const b = blocksOf(list).find((x) => x.s.step === "anim" && (x.s.loop || x.s.freeze));
    return b ? { index: b.index, s: b.s.start, e: endOf(b.s) } : null;
  };
  /**
   * Freeze on or off (the owner, 2026-12-06: the phone held still while the player works its apps): the clip plays up to
   * this block's end and holds its last pose; one block loops or freezes at most, so it takes any other's mark off.
   */
  const toggleFreeze = (index: number) => {
    const list = working();
    const s = list[index];
    if (!s || !isBlock(s) || s.step !== "anim") return;
    const on = !s.freeze;
    for (const { s: b } of blocksOf(list)) {
      if (b.step !== "anim") continue;
      delete b.freeze;
      if (on) {
        delete b.loop;
        delete b.loopBlend;
      }
    }
    if (on) {
      s.freeze = true;
      delete s.repeat;
    }
    sel = { index };
    commit(list);
    host.say(on ? `${s.clip && s.clip !== "base" ? sourceName(s.clip) : "The unedited clip"} freezes: the animation plays up to its end, then holds its last pose still; nothing after it plays` : "No clip freezes", true);
  };
  /** Loop This Clip on or off: one block loops at most, so marking one takes the mark off any other. */
  const toggleLoop = (index: number) => {
    const list = working();
    const s = list[index];
    if (!s || !isBlock(s) || s.step !== "anim") return;
    const on = !s.loop;
    for (const { s: b } of blocksOf(list)) {
      if (b.step !== "anim") continue;
      delete b.loop;
      if (on) delete b.freeze;
    }
    // A looping clip repeats anyway: one pass of it is what loops.
    // Its blend back starts at 0.4 s, so it goes round with no jump; 0 in the bar takes it away.
    if (on) {
      s.loop = true;
      delete s.repeat;
      s.loopBlend ??= Math.min(0.4, r3(passOf(s) / 2));
    } else delete s.loopBlend;
    sel = { index };
    commit(list);
    host.say(on ? `${s.clip && s.clip !== "base" ? sourceName(s.clip) : "The unedited clip"} loops: the animation plays up to its end, then it repeats; nothing after it plays` : "No clip loops", true);
  };
  /** The time at the last frame: a jump from near the end back to near the start is the view looping round. */
  let lastNow = 0;
  let lastPlaying = false;
  /** Each frame while Play Block runs: past the block's end (or before its start, the clip having looped), back to its start. */
  const keepLoop = () => {
    if (!loopBlock) return keepClipLoop();
    const t = host.now();
    if (!host.playing()) {
      // The view stopped at the clip's end (its Loop off), the last block playing: round again. Paused elsewhere, it stays.
      if (t >= loopBlock.e - 1 / Fps) {
        host.seek(loopBlock.s, true);
        host.togglePlay();
      }
      return;
    }
    if (t >= loopBlock.e - 0.5 / Fps || t < loopBlock.s - 1e-3) host.seek(loopBlock.s, true);
  };
  /**
   * The looping clip while the whole animation plays: past its end, back to its start, as the game plays the clip and
   * then its loop. The view's own Loop wrapping to 0 from there, or stopping at the end, goes back to it too.
   */
  const keepClipLoop = () => {
    const lp = loopOf(display());
    const t = host.now();
    const was = lastNow;
    const wasPlaying = lastPlaying;
    lastNow = t;
    lastPlaying = host.playing();
    if (!lp) return;
    // A frozen clip holds its last pose: playback that reaches its end stops there, as the game holds it.
    if ((display()[lp.index] as Extract<Block, { step: "anim" }>).freeze) {
      const atEnd = t >= lp.e - 1.5 / Fps;
      // Play pressed while parked on the frozen end: from the start again.
      if (host.playing() && !wasPlaying && atEnd) host.seek(0, true);
      // Only playback running forward into the end stops there (a Stop or a jump back is not a wrap: the owner's run,
      // 2026-12-06, where Stop and Play went straight back to the end).
      // seek without keep pauses by itself: a togglePlay after it started playback again at once, every frame, and the
      // view hung at the end (the owner's run, 2026-12-06).
      // It parks on the end frame itself, the one Apply holds. A frame before it, a pose set there was not the one the
      // game held: an older key on the last frame was (the owner's phone_ws_v, 2026-12-16, the phone 12 cm too high).
      else if (host.playing() && wasPlaying && atEnd && t >= was) host.seek(lp.e);
      return;
    }
    if (!host.playing()) {
      // Only playback that ran into the end goes round: a paused scrub to there stays paused.
      if (wasPlaying && t >= lp.e - 1 / Fps && t <= lp.e + 2 / Fps) {
        host.seek(lp.s, true);
        host.togglePlay();
      }
      return;
    }
    const wrapped = was >= lp.e - 3 / Fps && t < was - 0.5;
    if ((t >= lp.e - 1.5 / Fps && t < lp.e + 1) || wrapped) host.seek(lp.s, true);
  };
  /** The tooltip for what is under the pointer. */
  const tipFor = (hit: ReturnType<typeof hitAt>): string => {
    if (!hit) return "";
    if (hit.kind === "end") return "The animation's end: drag it to make the animation longer or shorter";
    if (hit.kind === "jump") return `The pose jumps at ${s2(hit.t)}: click to put a blend there`;
    if (hit.kind === "other") return hit.head ? "Edit this person: opens their animation in its own tab, seen from the same place at the same moment" : "The other person's tracks, to read: click their name to edit them";
    if (hit.kind === "ruler") return "Click or drag to move the time marker; Shift+drag marks a range (I and O at the marker)";
    if (hit.kind !== "block" && hit.kind !== "key") return "";
    const list = display();
    const s = list[hit.index];
    if (!s || !isBlock(s)) return "";
    const lane = lanesOf(list).find((l) => l.track === s.track);
    const where = `${lane?.name || `Track ${s.track}`}, ${s2(s.start)} to ${s2(endOf(s))} (${s2(lengthOf(s))})`;
    if (s.step === "anim") {
      const src = s.clip && s.clip !== "base" ? s.clip : undefined;
      const twins = blocksOf(list).filter((b) => b.s.step === "anim" && sourceKey(b.s) === sourceKey(s)).length;
      return [
        src ? sourceName(src) : "This animation, unedited",
        src && "game" in src ? src.game.set : src && "made" in src ? `The animation ${src.made}` : src && "file" in src ? src.file : "",
        where,
        `Plays its animation from ${s2(s.from ?? 0)} to ${s2((s.from ?? 0) + passOf(s))}${timesOf(s) > 1 ? `, ${timesOf(s)} times in a row (Repeat)` : ""}${s.loop ? `, then loops: nothing after it plays${(s.loopBlend ?? 0) > 0 ? `; its last ${s2(s.loopBlend!)} blend back into its start (the hatched end)` : ""}` : ""}${s.freeze ? ", then holds its last pose still: nothing after it plays" : ""}${s.mode === "add" ? ", added to what is below" : ""}${s.weight !== undefined && s.weight !== 1 ? `, weight ${s.weight}` : ""}${s.bones?.length ? `, on ${s.bones.length} ${s.bones.length === 1 ? "bone" : "bones"}` : s.group ? `, on ${s.group}` : ""}`,
        twins > 1 ? `${twins} clips play this animation: with one selected, the others are outlined` : "",
        "Click to select it; Play Clip plays it alone; [ and ] go to the clip edges",
      ].filter(Boolean).join("\n");
    }
    if (s.step === "blend") return [`Blend (${s.ease ?? "smooth"})`, where, "From what shows before it into what shows after it"].join("\n");
    if (isCam(s)) return [`Camera: ${camLabel(s)}`, where, "V's first person camera only. In Eyes, drag to aim, the wheel moves closer or further, then Key View keys it here"].join("\n");
    return [s.space === "scene" ? `${moveText(s)}: it keeps to its spot in the room while the body moves` : `Move: ${moveOnText(s.on)}`, where, `${s.keys.length} key${s.keys.length === 1 ? "" : "s"}${hit.kind === "key" ? `; key ${hit.key + 1}` : ""}`].join("\n");
  };
  const fit = () => {
    const total = Math.max(clipEnd(display()), resultSeconds, baseSeconds, 1);
    spp = (total * 1.08) / width();
    left = 0;
  };
  /** Which lane a y is in (by its place in the lanes), -1 on the ruler. The Steps lane, when there is one, is last. */
  /** How far the lanes are scrolled down: the ruler is drawn this far down the canvas, over them. */
  const scrollY = () => lanesBox.scrollTop;
  const laneAt = (y: number) => (y - scrollY() < Ruler ? -1 : Math.floor((y - Ruler) / LaneH));

  // ---- the pair's other person (PM1), read only ----
  /** Their tracks as their own timeline has them: the clip as made when nothing else plays. */
  const otherLanes = () => {
    const o = host.other?.();
    if (!o) return null;
    const tracks = lanesOf(o.steps);
    const steps = o.steps.some((s) => s.step === "anim") ? o.steps : [{ step: "anim", track: Math.min(1, ...tracks.map((t) => t.track)) - 1, start: 0, length: o.seconds, clip: "base" } as EditStep, ...o.steps];
    return { ...o, steps, tracks: lanesOf(steps), after: legacy(o.steps).length };
  };
  const otherTop = (rows: number) => Ruler + LaneH * Math.max(1, rows) + 4;
  const drawOther = (g: CanvasRenderingContext2D, k: ReturnType<typeof colours>, o: NonNullable<ReturnType<typeof otherLanes>>, top: number, w: number) => {
    g.fillStyle = k.shade;
    g.fillRect(0, top, w, OtherHead);
    g.fillStyle = k.fg;
    g.fillText(`${o.name}  ·  ${o.who}${o.leads ? ", leads" : ""}${o.after ? `  ·  ${o.after} more step${o.after === 1 ? "" : "s"}` : ""}  ·  click to edit`, 4, top + 12);
    o.tracks.forEach((lane, i) => {
      const y = top + OtherHead + OtherLane * i;
      g.fillStyle = k.line;
      g.fillRect(0, y + OtherLane - 1, w, 1);
      for (const { s } of blocksOf(o.steps).filter((b) => b.s.track === lane.track)) {
        // Their clips' own lengths are not read here: a block with none runs to their clip's end.
        const length = (s.length ?? Math.max(0.1, o.seconds - s.start)) * timesOf(s);
        const x0 = x(s.start);
        const x1 = Math.max(x0 + 3, x(s.start + length));
        g.globalAlpha = lane.off ? 0.12 : 0.3;
        g.fillStyle = k.dim;
        g.fillRect(x0, y + 3, x1 - x0, OtherLane - 6);
        g.globalAlpha = lane.off ? 0.35 : 1;
        g.save();
        g.beginPath();
        g.rect(x0, y, x1 - x0, OtherLane);
        g.clip();
        g.fillText(s.step === "anim" ? (s.clip && s.clip !== "base" ? sourceName(s.clip) : "unedited") : s.step === "blend" ? "" : isCam(s) ? camLabel(s) : isHold(s) ? moveText(s) : moveOnText(s.on), Math.max(x0 + 4, 4), y + 13);
        g.restore();
        g.globalAlpha = 1;
      }
    });
    // The holds between the two: full where the palm is on its place, thinner where it goes there and comes away.
    o.holds.forEach((h, i) => {
      const y = top + OtherHead + OtherLane * (o.tracks.length + (o.marks.length ? 1 : 0) + i);
      g.fillStyle = k.line;
      g.fillRect(0, y + OtherLane - 1, w, 1);
      g.fillStyle = k.cyan;
      g.globalAlpha = 0.2;
      g.fillRect(x(h.from - h.blend), y + 8, x(h.to + h.blend) - x(h.from - h.blend), OtherLane - 16);
      g.globalAlpha = 0.35;
      g.fillRect(x(h.from), y + 3, Math.max(2, x(h.to) - x(h.from)), OtherLane - 6);
      g.globalAlpha = 1;
      g.fillStyle = k.fg;
      g.fillText(h.label, Math.max(x(h.from) + 4, 4), y + 13);
    });
    // The marks the mod's script is told, on one lane: a flag and its name.
    if (o.marks.length) {
      const y = top + OtherHead + OtherLane * o.tracks.length;
      g.fillStyle = k.line;
      g.fillRect(0, y + OtherLane - 1, w, 1);
      // Two marks close together: the later name goes after the earlier one, not over it.
      let clear = -Infinity;
      const flags = o.marks.map((m) => Math.round(x(m.at))).sort((a, b) => a - b);
      for (const m of [...o.marks].sort((a, b) => a.at - b.at)) {
        const px = Math.round(x(m.at));
        g.fillStyle = k.accent;
        g.fillRect(px, y + 2, 1.5, OtherLane - 4);
        g.beginPath();
        g.moveTo(px, y + 2);
        g.lineTo(px + 7, y + 6);
        g.lineTo(px, y + 10);
        g.closePath();
        g.fill();
        g.fillStyle = k.fg;
        const wide = g.measureText(m.name).width;
        let at = Math.max(px + 10, clear);
        for (const f of flags) if (f > px && f < at + wide) at = Math.max(at, f + 10);
        g.fillText(m.name, at, y + 13);
        clear = at + wide + 8;
      }
    }
  };

  // ---- drawing ----
  /** Everything: the lanes, their checkboxes and the selected block's bar. */
  const redraw = () => {
    draw();
    syncChecks(lanesOf(display()));
    showBar();
  };
  /** The canvas only: for each frame of playback and each move of a drag. */
  const draw = () => {
    const list = display();
    const lanes = lanesOf(list);
    const steps = legacy(list);
    const shotRow = hasShotLane(list) ? 1 : 0;
    const propRow = hasPropLane(list) ? 1 : 0;
    const viewRow = hasViewLane(list) ? 1 : 0;
    const rows = lanes.length + shotRow + propRow + viewRow + (steps.length ? 1 : 0);
    const other = otherLanes();
    const h = other ? otherTop(rows) + OtherHead + OtherLane * (other.tracks.length + other.holds.length + (other.marks.length ? 1 : 0)) + 1 : Ruler + LaneH * Math.max(1, rows) + 1;
    canvas.style.height = `${h}px`;
    const w = width();
    if (!fitted && w > 1 && base) {
      fitted = true;
      fit();
    } else if (fitted && !byHand && w > 1 && clipEnd(list) * 1.02 > left + w * spp) fit(); // the clip grew past the view (EDGEweb's L4)
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const g = canvas.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const k = colours();
    g.font = `10px ${k.font}`;
    // Trim: what is cut away, shaded; a loop, a mark at the end.
    for (const { s } of steps) {
      if (s.step === "trim") {
        g.fillStyle = "rgba(0,0,0,.35)";
        if ((s.from ?? 0) > 0) g.fillRect(x(0), Ruler, x(s.from!) - x(0), h);
        if (s.to !== undefined) g.fillRect(x(s.to), Ruler, w, h);
      }
    }
    // The lanes, top first: the highest track wins.
    const blocks = blocksOf(list);
    const selected = sel ? list[sel.index] : undefined;
    const selKey = selected && isBlock(selected) ? sourceKey(selected) : "";
    // Play Block's stretch, shaded on the ruler and the lanes.
    if (loopBlock) {
      g.fillStyle = k.accent;
      g.globalAlpha = 0.08;
      g.fillRect(x(loopBlock.s), 0, x(loopBlock.e) - x(loopBlock.s), h);
      g.globalAlpha = 1;
    }
    const lp = loopOf(list);
    lanes.forEach((lane, i) => {
      const top = Ruler + LaneH * i;
      if (lane.track === selLane) {
        g.fillStyle = k.shade;
        g.fillRect(0, top, w, LaneH);
        g.fillStyle = k.accent;
        g.fillRect(0, top, 2, LaneH);
      }
      g.fillStyle = k.line;
      g.fillRect(0, top + LaneH - 1, w, 1);
      g.globalAlpha = lane.off ? 0.35 : 1;
      for (const b of blocks.filter((x) => x.s.track === lane.track)) drawBlock(g, k, b.s, b.index, top, selKey);
      g.globalAlpha = 1;
      g.fillStyle = lane.track === selLane ? k.accent : k.dim;
      g.fillText(lane.name || `Track ${lane.track}`, 4, top + 10);
    });
    // After the looping clip nothing plays: dimmed on every lane.
    if (lp && x(lp.e) < w) {
      g.fillStyle = "rgba(0,0,0,.45)";
      g.fillRect(Math.max(0, x(lp.e)), Ruler, w, LaneH * lanes.length);
    }
    // The Shot lane: the camera's keys as diamonds, the picked one lit.
    if (shotRow) {
      const top = Ruler + LaneH * lanes.length;
      g.fillStyle = k.line;
      g.fillRect(0, top + LaneH - 1, w, 1);
      g.fillStyle = selShot >= 0 ? k.accent : k.dim;
      const keys = shotSorted(list);
      const sh = shotStep(list);
      g.fillText(keys.length ? `Action Camera (glide in ${s2(sh?.glideIn ?? ActionCameraDefaults.glideIn)}, out ${s2(sh?.glideOut ?? ActionCameraDefaults.glideOut)})` : "Action Camera: in Orbit, place the view and press Key Camera", 4, top + 10);
      keys.forEach((key, i) => {
        g.strokeStyle = g.fillStyle = i === selShot ? k.accent : k.dim;
        diamond(g, x(key.at), top + LaneH / 2 + 4, 5, true);
      });
      if (keys.length > 1) {
        g.fillStyle = k.dim;
        g.fillRect(x(keys[0].at), top + LaneH / 2 + 4, x(keys[keys.length - 1].at) - x(keys[0].at), 1);
      }
    }
    // The Props lane: an Equip mark as a filled flag with the item's name, a bar while the slot holds it, an Unequip
    // mark as a hollow flag.
    if (propRow) {
      const top = Ruler + LaneH * (lanes.length + shotRow);
      g.fillStyle = k.line;
      g.fillRect(0, top + LaneH - 1, w, 1);
      g.fillStyle = selProp >= 0 ? k.accent : k.dim;
      g.fillText("Props (the game's item events)", 4, top + 10);
      const marks = propMarks(list);
      const end = clipEnd(list);
      marks.forEach(({ s, index }, i) => {
        const chosen = index === selProp;
        const x0 = x(s.at);
        const mid = top + LaneH / 2 + 4;
        g.strokeStyle = g.fillStyle = chosen ? k.accent : k.dim;
        if (s.equip) {
          // Held until the slot's next mark, else to the clip's end.
          const next = marks.slice(i + 1).find((m) => markSlot(m.s) === markSlot(s));
          const x1 = x(next ? next.s.at : end);
          g.globalAlpha = chosen ? 0.5 : 0.25;
          g.fillRect(x0, mid - 1, Math.max(0, x1 - x0), 3);
          g.globalAlpha = 1;
          g.beginPath();
          g.moveTo(x0, mid - 7);
          g.lineTo(x0 + 8, mid - 3);
          g.lineTo(x0, mid + 1);
          g.closePath();
          g.fill();
          g.fillRect(x0, mid - 7, 1.5, 13);
          const name = `${shortItem(s.equip)} › ${shortSlot(markSlot(s))}`;
          const room = Math.max(0, x1 - x0 - 14);
          if (room > 30) g.fillText(fitText(g, room, [name, shortItem(s.equip)]), x0 + 11, mid + 3);
        } else {
          g.beginPath();
          g.moveTo(x0 + 0.5, mid - 7);
          g.lineTo(x0 + 8, mid - 3);
          g.lineTo(x0 + 0.5, mid + 1);
          g.stroke();
          g.fillRect(x0, mid - 7, 1.5, 13);
        }
      });
    }
    // The View lane: the look keys as diamonds, the picked one lit; its name says whether the camera is on the head.
    if (viewRow) {
      const top = Ruler + LaneH * (lanes.length + shotRow + propRow);
      g.fillStyle = k.line;
      g.fillRect(0, top + LaneH - 1, w, 1);
      g.fillStyle = selView >= 0 ? k.accent : k.dim;
      const keys = viewSorted(list);
      g.fillText(`V's view${viewStepOf(list)?.follow ? ": on the head" : ""}${keys.length ? "" : " (in Eyes, drag to look and press Key View)"}`, 4, top + 10);
      keys.forEach((key, i) => {
        g.strokeStyle = g.fillStyle = i === selView ? k.accent : k.dim;
        diamond(g, x(key.at), top + LaneH / 2 + 4, 5, true);
      });
      if (keys.length > 1) {
        g.fillStyle = k.dim;
        g.fillRect(x(keys[0].at), top + LaneH / 2 + 4, x(keys[keys.length - 1].at) - x(keys[0].at), 1);
      }
    }
    // The clip's other steps, run after the timeline: drawn as marks, changed in the Edit tab.
    if (steps.length) {
      const top = Ruler + LaneH * (lanes.length + shotRow + propRow + viewRow);
      g.fillStyle = k.dim;
      g.fillText("Steps (after the timeline)", 4, top + 10);
      for (const { s, index } of steps) {
        const chosen = sel?.index === index;
        g.strokeStyle = chosen ? k.accent : k.dim;
        g.fillStyle = chosen ? k.accent : k.dim;
        if (s.step === "pin" || s.step === "layer") {
          const from = s.step === "pin" ? s.from : s.at ?? 0;
          const to = s.step === "pin" ? s.to : Math.max(from + 0.5, resultSeconds);
          g.strokeRect(x(from) + 0.5, top + 13.5, Math.max(2, x(to) - x(from) - 1), LaneH - 17);
          g.fillText(s.step === "pin" ? `Pin ${s.bone}` : `Layer ${sourceName(s.source)}`, Math.max(4, x(from) + 4), top + LaneH - 7);
        } else if (s.step === "key") diamond(g, x(s.at), top + LaneH / 2 + 4, 4, true);
        else if (s.step === "loop") g.fillText("⟲ loop", Math.max(4, x(resultSeconds) - 44), top + LaneH - 7);
      }
    }
    if (other) drawOther(g, k, other, otherTop(rows), w);
    // The end line and the time marker through the lanes.
    const end = clipEnd(list);
    g.fillStyle = k.dim;
    g.fillRect(Math.round(x(end)), Ruler, 1, h);
    g.fillStyle = k.accent;
    g.fillRect(Math.round(x(host.now())), 0, 1, h);
    // The ruler last, at the top of what shows: the lanes scroll under it (the owner, 2026-11-26).
    const ry = scrollY();
    g.save();
    g.translate(0, ry);
    g.fillStyle = k.bg;
    g.fillRect(0, 0, w, Ruler);
    // The range a motion copy takes (TL10: I and O, or Shift+drag on the ruler), cyan on the ruler.
    const range = host.range?.();
    if (range && range.to > range.from) {
      g.fillStyle = k.cyan;
      g.globalAlpha = 0.3;
      g.fillRect(x(range.from), 0, (range.to - range.from) / spp, Ruler);
      g.globalAlpha = 1;
      g.fillRect(x(range.from), 0, 1, Ruler);
      g.fillRect(x(range.to), 0, 1, Ruler);
    }
    // Seconds, with finer ticks as it zooms in.
    const step = [0.1, 0.25, 0.5, 1, 2, 5, 10, 30].find((s) => s / spp >= 60) ?? 60;
    g.fillStyle = k.dim;
    for (let t = Math.floor(left / step) * step; x(t) < w; t += step) {
      const px = Math.round(x(t));
      if (px < 0) continue;
      g.fillRect(px, Ruler - 6, 1, 6);
      g.fillText(step < 1 ? `${t.toFixed(2)}s` : `${Math.round(t)}s`, px + 3, 10);
      for (let m = 1; m < 5; m++) g.fillRect(Math.round(x(t + (step * m) / 5)), Ruler - 3, 1, 3);
    }
    if (1 / Fps / spp > 6) for (let f = Math.ceil(left * Fps); x(f / Fps) < w; f++) g.fillRect(Math.round(x(f / Fps)), Ruler - 2, 1, 2);
    g.fillStyle = k.line;
    g.fillRect(0, Ruler - 1, w, 1);
    // The looping clip's stretch, cyan along the ruler's foot, with ↻ at its end.
    if (lp) {
      g.fillStyle = k.cyan;
      g.globalAlpha = 0.5;
      g.fillRect(x(lp.s), Ruler - 3, x(lp.e) - x(lp.s), 3);
      g.globalAlpha = 1;
      g.fillText((list[lp.index] as Extract<Block, { step: "anim" }>).freeze ? "❚❚" : "↻", x(lp.e) + 3, Ruler - 5);
    }
    // The end marker, the jumps, the time marker's top.
    g.beginPath();
    g.moveTo(x(end) - 5, 0);
    g.lineTo(x(end) + 5, 0);
    g.lineTo(x(end), 8);
    g.closePath();
    g.fillStyle = endStep(list) ? k.accent : k.fg;
    g.fill();
    g.fillStyle = k.red;
    for (const j of jumps) {
      g.beginPath();
      g.moveTo(x(j) - 4, Ruler - 1);
      g.lineTo(x(j) + 4, Ruler - 1);
      g.lineTo(x(j), Ruler - 9);
      g.closePath();
      g.fill();
    }
    g.fillStyle = k.accent;
    g.fillRect(Math.round(x(host.now())), 0, 1, Ruler);
    g.restore();
    for (const cb of drawListeners) cb();
  };

  const diamond = (g: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: boolean) => {
    g.beginPath();
    g.moveTo(cx, cy - r);
    g.lineTo(cx + r, cy);
    g.lineTo(cx, cy + r);
    g.lineTo(cx - r, cy);
    g.closePath();
    if (fill) g.fill();
    else g.stroke();
  };

  /** The selected animation block's clip, so its other blocks (the same idle again in a walk) show where they are. */
  const sourceKey = (b: Block) => (b.step === "anim" ? JSON.stringify(b.clip && b.clip !== "base" ? b.clip : "base") : "");
  /** Inside a block's width: the first of these texts that fits, else nothing (the tooltip has it all). */
  const fitText = (g: CanvasRenderingContext2D, room: number, texts: string[]) => texts.find((t) => t && g.measureText(t).width <= room) ?? "";
  /** A clip's name in fewer characters: its last parts after "__", kept from the end, where game clips differ. */
  const shortNames = (name: string): string[] => {
    const parts = name.split("__");
    const out: string[] = [];
    for (let n = Math.min(parts.length - 1, 3); n >= 1; n--) out.push(`…${parts.slice(-n).join("__")}`);
    return out;
  };
  const drawBlock = (g: CanvasRenderingContext2D, k: ReturnType<typeof colours>, b: Block, index: number, top: number, selKey: string) => {
    const chosen = sel?.index === index;
    const x0 = x(b.start);
    const x1 = Math.max(x0 + 3, x(endOf(b)));
    const y0 = top + 12;
    const hgt = LaneH - 15;
    // Text stays inside its block (the owner, 2026-12-05: a walk's 17 clips back to back drew over one another).
    const clipText = (draw: () => void) => {
      g.save();
      g.beginPath();
      g.rect(x0, y0, x1 - x0, hgt);
      g.clip();
      draw();
      g.restore();
    };
    if (b.step === "anim") {
      g.fillStyle = k.cyan;
      g.globalAlpha *= 0.22;
      g.fillRect(x0, y0, x1 - x0, hgt);
      g.globalAlpha /= 0.22;
      g.fillStyle = chosen ? k.accent : k.fg;
      const name = b.clip && b.clip !== "base" ? sourceName(b.clip) : "unedited";
      const stretch = `${s2(b.from ?? 0)}–${s2((b.from ?? 0) + passOf(b))}`;
      const extra = `${b.mode === "add" ? " · add" : ""}${b.weight !== undefined && b.weight !== 1 ? ` · ${b.weight}` : ""}`;
      const tx = Math.max(x0 + 4, 4);
      // The looping clip says so first: ↻; a repeated one, ×N, its passes marked by thin lines.
      const times = timesOf(b);
      const lp = b.loop ? "↻ " : b.freeze ? "❚❚ " : times > 1 ? `×${times} ` : "";
      // The blend back, hatched inside the looping clip's end as a blend is.
      if (b.loop && (b.loopBlend ?? 0) > 0) {
        const bx = Math.max(x0, x(endOf(b) - b.loopBlend!));
        g.save();
        g.beginPath();
        g.rect(bx, y0, x1 - bx, hgt);
        g.clip();
        g.strokeStyle = k.dim;
        for (let px = bx - hgt; px < x1; px += 5) {
          g.beginPath();
          g.moveTo(px, y0 + hgt);
          g.lineTo(px + hgt, y0);
          g.stroke();
        }
        g.restore();
        g.fillStyle = chosen ? k.accent : k.fg;
      }
      if (times > 1) {
        g.fillStyle = k.cyan;
        for (let n = 1; n < times; n++) g.fillRect(Math.round(x(b.start + n * passOf(b))), y0 + 2, 1, hgt - 4);
        g.fillStyle = chosen ? k.accent : k.fg;
      }
      const text = fitText(g, x1 - tx - 3, [`${lp}${name} ${stretch}${extra}`, `${lp}${name}${extra}`, `${lp}${name}`, ...shortNames(name).map((n) => `${lp}${n}`), lp.trim()]);
      clipText(() => g.fillText(text, tx, y0 + hgt - 5));
    } else if (b.step === "blend") {
      g.save();
      g.beginPath();
      g.rect(x0, y0, x1 - x0, hgt);
      g.clip();
      g.strokeStyle = k.dim;
      for (let px = x0 - hgt; px < x1; px += 5) {
        g.beginPath();
        g.moveTo(px, y0 + hgt);
        g.lineTo(px + hgt, y0);
        g.stroke();
      }
      g.restore();
      g.fillStyle = chosen ? k.accent : k.fg;
      if (x1 - x0 > 40) g.fillText(b.ease ?? "smooth", x0 + 4, y0 + hgt - 5);
    } else {
      // A move: its stretches (the chosen one lit), its keys as diamonds.
      const keys = [...b.keys].sort((p, q) => p.at - q.at);
      g.fillStyle = k.fg;
      const on = isCam(b) ? camLabel(b) : isHold(b) ? moveText(b) : moveOnText(b.on);
      clipText(() => g.fillText(on, Math.max(x0 + 4, 4), y0 + 8));
      if (sel?.index === index && sel.stretch !== undefined) {
        const a = sel.stretch === 0 ? 0 : keys[sel.stretch - 1]?.at ?? 0;
        const z = keys[sel.stretch]?.at ?? b.length;
        g.fillStyle = k.accent;
        g.globalAlpha *= 0.2;
        g.fillRect(x(b.start + a), y0, x(b.start + z) - x(b.start + a), hgt);
        g.globalAlpha /= 0.2;
      }
      g.fillStyle = k.cyan;
      g.strokeStyle = k.cyan;
      g.beginPath();
      g.moveTo(x0, y0 + hgt - 4);
      g.lineTo(x1, y0 + hgt - 4);
      g.stroke();
      keys.forEach((key, i) => {
        const on = chosen && sel?.key === i;
        g.fillStyle = on ? k.accent : k.cyan;
        diamond(g, x(b.start + key.at), y0 + hgt - 4, on ? 5 : 4, true);
      });
    }
    // The same clip as the selected block, elsewhere on the timeline: a dashed outline in the accent.
    const twin = !chosen && selKey !== "" && sourceKey(b) === selKey;
    g.strokeStyle = chosen || twin ? k.accent : k.line;
    g.lineWidth = chosen ? 2 : 1;
    if (twin) g.setLineDash([4, 3]);
    g.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, hgt - 1);
    g.setLineDash([]);
    g.lineWidth = 1;
  };

  // ---- the lanes' checkboxes ----
  const syncChecks = (lanes: Lane[]) => {
    // A header the height of the ruler that stays at the top as the ruler does, so a lane's box scrolls under it with the lane.
    const head = el("div", "tlcheckhead");
    head.style.height = `${Ruler}px`;
    checks.replaceChildren(
      head,
      ...lanes.map((lane) => {
        const row = el("div", "");
        row.style.height = `${LaneH}px`;
        const boxIn = el("input") as HTMLInputElement;
        boxIn.type = "checkbox";
        boxIn.checked = !lane.off;
        boxIn.title = "In the animation: off, the track is left out (right-click a lane for Only This Track and All Tracks)";
        boxIn.addEventListener("change", () => setOff(lane.track, !boxIn.checked));
        row.append(boxIn);
        return row;
      }),
    );
  };
  const trackStep = (list: EditStep[], track: number) => {
    let t = list.find((s): s is Extract<TimelineStep, { step: "track" }> => s.step === "track" && s.track === track);
    if (!t) {
      t = { step: "track", track };
      list.push(t);
    }
    return t;
  };
  /** A track's own step goes when it says nothing, unless the track is empty: then it is what keeps the lane (New Track). */
  const tidyTrack = (list: EditStep[]) => list.filter((s) => s.step !== "track" || s.off || s.name || s.camera || !blocksOf(list).some((b) => b.s.track === s.track));
  /** Tracks from this number up go one higher, so the number is free for a new track there. */
  const makeRoom = (list: EditStep[], from: number) => {
    for (const s of list) if (isTimeline(s) && "track" in s && s.track >= from) s.track += 1;
  };
  /** Whether a block (and the blend that follows it) fits on a track at its own time, besides the steps left out. */
  const fitsOn = (list: EditStep[], s: Block, follower: Block | undefined, track: number, leave: number[]) => {
    const a = s.start;
    const z = follower ? Math.max(endOf(s), endOf(follower)) : endOf(s);
    return blocksOf(list).every((b) => leave.includes(b.index) || b.s.track !== track || endOf(b.s) <= a + 1e-6 || b.s.start >= z - 1e-6);
  };
  /**
   * A track a clip left stays as an empty lane until it is removed (the owner, 2026-11-26: tracks are the modder's, so a
   * clip moved or deleted off one does not take the track with it, nor shift the lanes under the pointer).
   */
  const keepTrack = (list: EditStep[], track: number) => {
    const used = list.some((s) => isTimeline(s) && "track" in s && s.track === track);
    if (!used) list.push({ step: "track", track });
  };
  /** The blend after a move or an animation (starting where it ends, on its track): it goes where its block goes. */
  const followerOf = (list: EditStep[], index: number): number => {
    const s = list[index];
    if (!s || !isBlock(s) || s.step === "blend") return -1;
    return list.findIndex((x, i) => i !== index && isTimeline(x) && x.step === "blend" && x.track === s.track && Math.abs(x.start - endOf(s)) < 1e-3);
  };
  const setOff = (track: number, off: boolean) => {
    const list = working();
    trackStep(list, track).off = off || undefined;
    commit(tidyTrack(list));
  };

  // ---- the selected block's bar ----
  const label = (text: string) => el("span", "dim", text);
  const num = (value: number, title: string, set: (v: number) => void, stepBy = 0.05) => {
    const i = el("input", "editnum") as HTMLInputElement;
    i.type = "number";
    i.step = String(stepBy);
    i.value = String(r3(value));
    i.title = title;
    i.addEventListener("change", () => {
      const v = Number(i.value);
      if (Number.isFinite(v)) set(v);
    });
    return i;
  };
  const choice = (options: [string, string][], value: string, title: string, set: (v: string) => void) => {
    const s = el("select") as HTMLSelectElement;
    s.title = title;
    for (const [v, l] of options) {
      const o = el("option", "", l);
      o.value = v;
      s.append(o);
    }
    s.value = value;
    s.addEventListener("change", () => set(s.value));
    return s;
  };
  const button = (text: string, title: string, run: () => void, on = false) => {
    const b = el("button", on ? "on" : "", text) as HTMLButtonElement;
    b.title = title;
    b.addEventListener("click", () => {
      run();
      // Back to the timeline, so its keys (Ctrl+Z, [ and ], S, Delete) work at once (EDGEweb's T-R2: Ctrl+Z after Move
      // to Start did nothing until the timeline was clicked). Not when the button put the focus in a field (Rename).
      const at = document.activeElement;
      if (!at || at === document.body || at === b || !at.isConnected) canvas.focus({ preventScroll: true });
    });
    return b;
  };
  /** Changes the selected step in a working copy and commits it. */
  const change = (fn: (s: EditStep, list: EditStep[]) => void) => {
    if (!sel) return;
    const list = working();
    const s = list[sel.index];
    if (!s) return;
    fn(s, list);
    commit(list);
  };
  /** The track a blend is added on, by name, or none selected. */
  const trackName = (track: number) => lanesOf(display()).find((l) => l.track === track)?.name || `Track ${track}`;
  const blendText = () => (selLane === null || selLane === undefined ? "Blend" : `Blend on ${trackName(selLane)}`);
  const addMenu = () => {
    const pick = choice(
      [["", "Add…"]],
      "",
      "Add a clip at the time marker, or a blend on the selected track. A clip from this animation, unedited, is the motion as it was before any step here; a save from Blender becomes the new unedited one",
      (v) => {
        pick.value = "";
        if (v === "move") addMove();
        else if (v === "blend") addBlend(host.now());
        else if (v === "anim-base") addAnim("base");
        else if (v === "anim-made") {
          if (!info.others.length) return host.say("The project has no other animations for this body");
          showAnimForm("made");
        } else if (v === "anim-game") showAnimForm("game");
      },
    );
    const group = (name: string, options: [string, string][]) => {
      const g = el("optgroup") as HTMLOptGroupElement;
      g.label = name;
      for (const [v, l] of options) {
        const o = el("option", "", l) as HTMLOptionElement;
        o.value = v;
        g.append(o);
      }
      pick.append(g);
    };
    group("Pose", [["move", "Move a Bone"], ["blend", blendText()]]);
    group("Add a clip from", [["anim-made", "Another Animation in My Project…"], ["anim-game", "A Game Animation…"], ["anim-base", "This Animation, Unedited"]]);
    pick.value = "";
    // As wide as its own word, not its longest entry.
    pick.style.width = "5.5em";
    return pick;
  };
  const closeForm = () => {
    form.replaceChildren();
    found.replaceChildren();
    form.hidden = found.hidden = true;
  };
  /** The Add form: a made clip from a list, or a game clip by its set and name, found by words (the clip index). */
  const showAnimForm = (kind: "made" | "game") => {
    closeForm();
    form.hidden = false;
    // TL10: with bones chosen in the Bones tab, the clip goes on them alone (on by default); untick for every bone.
    const chosen = host.chosen?.() ?? [];
    const onChosen = el("label", "tlcheck") as HTMLLabelElement;
    const onChosenBox = el("input") as HTMLInputElement;
    onChosenBox.type = "checkbox";
    onChosenBox.checked = chosen.length > 0;
    onChosen.title = `Play it on the bones chosen in the Bones tab only: ${chosen.join(", ")}. Off: on every bone`;
    onChosen.append(onChosenBox, document.createTextNode(` On ${chosen.length} chosen bone${chosen.length === 1 ? "" : "s"}`));
    const chosenPart = chosen.length ? [onChosen] : [];
    const add = (src: LayerSource | null) => {
      if (!src) return host.say("Name the animation");
      closeForm();
      addAnim(src, chosen.length && onChosenBox.checked ? chosen : undefined);
    };
    const cancel = button("Cancel", "", () => closeForm());
    if (kind === "made") {
      const made = choice(info.others.map((o): [string, string] => [o, o]), info.others[0] ?? "", "The animation", () => undefined);
      form.append(label("Animation"), made, ...chosenPart, button("Add", "Add it at the time marker on a new track", () => add(made.value ? { made: made.value } : null), true), cancel);
      return;
    }
    const find = el("input", "tlfind") as HTMLInputElement;
    const set = el("input", "tlset") as HTMLInputElement;
    const clip = el("input") as HTMLInputElement;
    find.placeholder = "find by words: fist, wave, sit, phone…";
    find.title = "Words in the animation's name or its set's path, any order; those for this body first, then other people's rigs";
    set.placeholder = "the game's .anims set, by game path";
    clip.placeholder = "the animation in it, by name";
    const ok = button("Add", "Add it at the time marker on a new track", () => add(set.value.trim() && clip.value.trim() ? { game: { set: set.value.trim(), clip: clip.value.trim() } } : null), true);
    form.append(label("Game animation"), ...(host.clipSearch ? [find] : []), set, clip, ...chosenPart, ok, cancel);
    let asked = 0;
    let wait: ReturnType<typeof setTimeout> | undefined;
    const search = async () => {
      const words = find.value.trim();
      const mine = ++asked;
      if (!words) {
        found.hidden = true;
        found.replaceChildren();
        return;
      }
      let r: ClipSearch;
      try {
        r = await host.clipSearch!(words);
      } catch (e) {
        r = {};
        host.say(String((e as Error)?.message ?? e));
      }
      if (mine !== asked || form.hidden) return;
      found.hidden = false;
      found.replaceChildren();
      if (r.missing) {
        const build = button(r.building ? "Reading…" : "Read Animations", "Reads every game .anims file's animation names, rigs and lengths through REDbridge: about two minutes, once for each game build. Kept in REDcode's cache; nothing is added to a project", () => {
          build.disabled = true;
          build.textContent = "Reading…";
          host.buildClipIndex!().then(
            (done) => {
              if (!done) {
                // Cancelled: the button again at once. A search now would wait for REDbridge, still on the batch it
                // was reading when Cancel came (EDGEweb's S8: Reading… for 11 s after Cancel).
                build.disabled = false;
                build.textContent = "Read Animations";
                return;
              }
              host.say(`Read ${done.clips.toLocaleString()} animations in ${done.files.toLocaleString()} files`, true);
              void search();
            },
            (e) => {
              host.say(String((e as Error)?.message ?? e));
              void search();
            },
          );
        }, true);
        build.disabled = !!r.building;
        found.append(el("div", "dim tlfoundnote", "To find animations by words, REDcode reads the game's 14,000 animation files once (about two minutes)."), build);
        return;
      }
      const hits = r.hits ?? [];
      if (!hits.length) {
        found.append(el("div", "dim tlfoundnote", "No game animation has all of those words in its name or path"));
        return;
      }
      const fitText = { same: "this rig", person: "a person's rig", other: "another rig" } as const;
      const fitTitle = {
        same: "On the same rig as this animation",
        person: "On another person's rig: the same bones by name, so it plays on this body",
        other: "On a rig whose bones differ (a face, a creature, a vehicle): only the bones both rigs have would move",
      } as const;
      for (const h of hits) {
        const row = el("div", `tlfoundrow ${h.fits}`);
        const name = el("span", "tlfoundname", h.clip);
        const where = el("span", "dim tlfoundset", h.set.split("\\").pop() ?? h.set);
        where.title = h.set;
        const fit = el("span", "tlfoundfit", fitText[h.fits]);
        fit.title = `${fitTitle[h.fits]}${h.rig ? `\n${h.rig}` : ""}`;
        const pick = () => {
          set.value = h.set;
          clip.value = h.clip;
          for (const other of found.querySelectorAll(".tlfoundrow.on")) other.classList.remove("on");
          row.classList.add("on");
        };
        row.addEventListener("click", pick);
        row.addEventListener("dblclick", () => add({ game: { set: h.set, clip: h.clip } }));
        row.title = "Click to choose it, double-click to add it";
        const open = host.openGameClip ? [button("Open", "Watch it in its own tab, on its own body; Use there brings it back to this timeline", () => void host.openGameClip!(h.set, h.clip))] : [];
        row.append(name, el("span", "dim tlfoundsecs", `${h.seconds.toFixed(2)} s`), fit, where, ...open, button("Add", "Add it at the time marker on a new track", () => add({ game: { set: h.set, clip: h.clip } })));
        found.append(row);
      }
      if ((r.total ?? 0) > hits.length) found.append(el("div", "dim tlfoundnote", `${hits.length} of ${r.total!.toLocaleString()} shown: add a word to narrow it`));
    };
    find.addEventListener("input", () => {
      clearTimeout(wait);
      wait = setTimeout(() => void search(), 250);
    });
    find.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeForm();
      e.stopPropagation();
    });
    (host.clipSearch ? find : set).focus();
  };
  const showBar = () => {
    if (question) {
      // Asked from a key or a menu: it has to be seen to be answered.
      if (folded) fold(false);
      bar.replaceChildren(...question());
      return;
    }
    bar.replaceChildren();
    const list = display();
    const apply = button("Apply", "Rebuild the animation from the timeline and the steps (Ctrl+S); the unedited one is kept", () => host.apply(), host.dirty());
    apply.disabled = !host.dirty();
    const undo = button("↶", "Undo on the timeline (Ctrl+Z)", () => undoStep());
    undo.disabled = !history.length;
    const redo = button("↷", "Redo on the timeline (Ctrl+Y)", () => redoStep());
    redo.disabled = !future.length;
    const fitButton = button("Fit", "Fit the whole animation in the timeline (Ctrl+wheel zooms; Shift+wheel scrolls time; the wheel scrolls the tracks when they do not all show)", () => {
      fit();
      byHand = false;
      redraw();
    });
    const prev = button("|◂", "The time marker to the clip edge before it ([)", () => toBoundary(-1));
    const next = button("▸|", "The time marker to the next clip edge (])", () => toBoundary(1));
    const loopIt = button(loopBlock ? "Stop Clip" : "Play Clip", loopBlock ? "Stop playing the clip alone" : "Play the selected clip alone, round and round; selecting another clip plays that one (B)", () => playBlock());
    if (loopBlock) loopIt.classList.add("on");
    for (const b of [apply, undo, redo]) b.classList.add("tlkeep");
    bar.append(el("span", "label tlkeep", "Timeline"), addMenu(), apply, undo, redo, fitButton, prev, loopIt, next);
    const s = sel ? list[sel.index] : undefined;
    const shot = shotStep(list);
    if (!s && selShot >= 0 && shot) {
      const glide = (which: "glideIn" | "glideOut", v: number) => {
        const l = working();
        const sh = shotStep(l);
        if (!sh) return;
        sh[which] = Math.min(3, Math.max(0, r3(v)));
        commit(l);
      };
      bar.append(
        el("span", "trackname", "Action Camera"),
        label("Glide in"),
        num(shot.glideIn ?? ActionCameraDefaults.glideIn, "Seconds the view takes to glide out of V's eyes to the first key, ending at it (0: it cuts)", (v) => glide("glideIn", v)),
        label("Glide out"),
        num(shot.glideOut ?? ActionCameraDefaults.glideOut, "Seconds the view takes to glide from the last key back into V's eyes, starting at it (0: it cuts)", (v) => glide("glideOut", v)),
        label(`Key ${selShot + 1} of ${shot.keys.length}: Apply keeps the camera in the animation's record for the game`),
      );
      return;
    }
    if (!s) {
      bar.append(label(grabbedBone ? `Grabbed ${grabbedBone}` : "Click a clip, or a part of the body to pose it"));
      if (grabbedBone) bar.append(...grabButtons());
      else if (selLane !== null && lanesOf(display()).some((l) => l.track === selLane)) {
        const lane = selLane;
        bar.append(button("Remove Track", `Take track ${lane} out, with everything on it (Delete; Undo brings it back)`, () => deleteTrack(lane)));
      }
      return;
    }
    if (!isTimeline(s)) {
      bar.append(label("A step of the Edit tab:"), el("span", "", stepLine(s)), button("Edit It", "Show it in the Edit tab's form", () => host.chooseStep(sel!.index - (list.length - host.steps().length))));
      return;
    }
    if (!isBlock(s)) return;
    const common = () => [
      label("Start"),
      num(s.start, "Where it starts, in seconds", (v) => change((x) => ((x as Block).start = Math.max(0, r3(v))))),
      label(timesOf(s) > 1 ? "Pass" : "Length"),
      num(passOf(s), timesOf(s) > 1 ? "How long one pass is, in seconds: the clip spans it times Repeat" : "How long it is, in seconds", (v) => change((x) => ((x as Block).length = Math.max(1 / Fps, r3(v))))),
    ];
    if (s.step === "anim") {
      bar.append(el("span", "trackname", s.clip && s.clip !== "base" ? sourceName(s.clip) : "Unedited"), ...common(),
        label("From"), num(s.from ?? 0, "Where in its animation it starts, in seconds: a cut piece keeps its frames", (v) => change((x) => ((x as Extract<Block, { step: "anim" }>).from = Math.max(0, r3(v)) || undefined))),
        label("On"), groupPick(s), modePick(s), label("Weight"), weightBox(s));
      // Repeat: this many times in a row, written into the clip (the owner, 2026-12-05). A looping clip repeats anyway.
      const repeat = num(timesOf(s), "How many times it plays in a row: written into the animation, so the game plays it the same; what comes after it moves along. Dragging its right edge sets it too", (v) => {
          const list = working();
          setRepeat(list, sel!.index, Math.max(1, Math.min(99, Math.round(v))));
          commit(list);
        },
        1,
      );
      repeat.min = "1";
      repeat.disabled = !!s.loop || !!s.freeze;
      const loopIt = button(s.loop ? "↻ Looping" : "Loop", s.loop ? "This clip loops: the animation plays up to its end, then it repeats; nothing after it plays. Click to stop it looping" : "Loop this clip: the animation plays up to its end, then it repeats, in REDcode and in the game; nothing after it plays (one clip loops or freezes at most)", () => toggleLoop(sel!.index));
      if (s.loop) loopIt.classList.add("on");
      const freezeIt = button(s.freeze ? "❚❚ Frozen" : "Freeze", s.freeze ? "This clip freezes: the animation plays up to its end, then holds its last pose still; nothing after it plays. Click to stop it freezing" : "Freeze at this clip's end: the animation plays up to its end, then holds its last pose still, in REDcode and in the game (for a device held while the player uses it); nothing after it plays", () => toggleFreeze(sel!.index));
      if (s.freeze) freezeIt.classList.add("on");
      bar.append(label("Repeat"), repeat, loopIt, freezeIt);
      // The looping clip's blend back: its last seconds ease into its own first frame (0: none).
      if (s.loop)
        bar.append(
          label("Blend back"),
          num(s.loopBlend ?? 0, "Its last this many seconds ease into its own first frame, so the loop goes round with no jump, in REDcode and in the game (0: none)", (v) =>
            change((x) => {
              const b = x as Extract<Block, { step: "anim" }>;
              const n = Math.max(0, Math.min(r3(v), r3(passOf(b) - 2 / Fps)));
              if (n > 0) b.loopBlend = n;
              else delete b.loopBlend;
            }),
          ),
        );
    } else if (s.step === "blend") {
      bar.append(el("span", "trackname", "Blend"), ...common(), label("Ease"),
        choice(Transitions.map((t): [string, string] => [t, t]), s.ease ?? "smooth", "How it runs", (v) => change((x) => ((x as Extract<Block, { step: "blend" }>).ease = v as Transition))));
    } else {
      const keys = [...s.keys].sort((p, q) => p.at - q.at);
      if (isCam(s)) {
        // A camera block: how much it follows the head and how smoothly; its looks are keyed in Eyes (Key View).
        const pct = num(Math.round((s.follow?.amount ?? 0) * 100), "How much of the head's turn and place the camera takes (0: none, a Look; 100: all of it)", (v) =>
          change((x) => {
            const m = x as Extract<Block, { step: "move" }>;
            const a = Math.max(0, Math.min(100, Math.round(v))) / 100;
            if (a > 0) m.follow = { amount: a, ...(m.follow?.smooth ? { smooth: m.follow.smooth } : {}) };
            else delete m.follow;
          }),
        );
        const smooth = num(s.follow?.smooth ?? 0, "Seconds the head's moves are averaged over, so its small sway drops out (Eyes shows it as it will be written on Apply)", (v) =>
          change((x) => {
            const m = x as Extract<Block, { step: "move" }>;
            const sm = Math.max(0, Math.min(3, r3(v)));
            if (!m.follow) m.follow = { amount: 0.4 };
            if (sm > 0) m.follow.smooth = sm;
            else delete m.follow.smooth;
          }),
        );
        smooth.disabled = !s.follow;
        bar.append(el("span", "trackname", `Camera: ${camLabel(s)}`), ...common(), label("Follow head %"), pct, label("Smooth"), smooth);
      } else bar.append(el("span", "trackname", moveText(s)), ...common(), modePick(s), label("Weight"), weightBox(s));
      const k = sel!.stretch ?? (sel!.key !== undefined ? sel!.key : undefined);
      if (k !== undefined && keys.length && k >= keys.length) {
        // After the last key (the owner, 2026-11-26: a click there seemed to do nothing): it holds, with no ease to set.
        const hold = el("span", "", `Segment after key ${keys.length}: holds it to the clip's end`);
        hold.title = "A move ends on its last pose. The blend after it carries it back into the motion; select the blend to set its ease";
        bar.append(hold);
      } else if (k !== undefined && keys.length) {
        const ease = Array.isArray(s.ease) ? s.ease[k] ?? s.ease[s.ease.length - 1] : s.ease;
        // A segment (the owner's word, 2026-11-26) in plain text, then "Ease" before its list as a blend's bar has it.
        const into = el("span", "", `Segment into key ${k + 1}`);
        into.title = k === 0 ? "This segment runs from the clip's left edge (the pose showing there) into its first key" : `This segment runs from key ${k} into key ${k + 1}`;
        bar.append(into, label("Ease"), choice(Transitions.map((t): [string, string] => [t, t]), ease ?? "smooth", "How this segment runs", (v) => setEase(k, v as Transition)));
      }
      if (sel!.key !== undefined) {
        bar.append(label("At"), num(keys[sel!.key]?.at ?? 0, "The key's time from the move's start", (v) => moveKey(sel!.key!, v)), button("Delete Key", "Take this key out (Delete)", () => deleteKey()));
      }
      bar.append(label(`${keys.length} key${keys.length === 1 ? "" : "s"}`));
      if (grabbedBone) bar.append(...grabButtons());
    }
    bar.append(button("Delete", "Take the clip out (Delete)", () => deleteSelected()));
  };
  const stepLine = (s: EditStep) => JSON.stringify(s).slice(0, 120);
  const grabButtons = () => {
    const chain = !!grabbedBone && !!profile?.chains[grabbedBone];
    const mv = button("Move", chain ? "Drag the hand or foot; the arm or leg bends (W)" : "Slide the bone (W)", () => setGrabMode("move"), grabMode === "move");
    const tn = button("Turn", "Turn the bone (E)", () => setGrabMode("turn"), grabMode === "turn");
    const go = button("Let Go", "Take the handles away (Esc)", () => panel.grab(null));
    return grabbedBone && canMove(grabbedBone) ? [mv, tn, go] : [tn, go];
  };
  /**
   * Moving makes sense for a hand or a foot (the arm or leg bends after it) and for the root or hips (the body
   * slides). A finger, the spine or the head only turns: sliding one pulls it off its parent (the owner, 2026-11-26).
   */
  const canMove = (bone: string) => profile?.kind === "rig" || !!profile?.chains[bone] || bone === profile?.root || /^(root|hips|pelvis|trajectory)$/i.test(bone);
  const setGrabMode = (m: "move" | "turn") => {
    if (m === "move" && grabbedBone && !canMove(grabbedBone)) m = "turn";
    grabMode = m;
    host.grabbed(grabbedBone, grabMode);
    showBar();
    showStatus();
  };
  const groupPick = (s: Extract<Block, { step: "anim" }>) => {
    const groups = Object.keys(profile?.groups ?? info.groups);
    const opts: [string, string][] = [["", "every bone"], ...groups.filter((g) => g !== "all").map((g): [string, string] => [g, g])];
    if (s.bones?.length) opts.unshift(["*", `${s.bones.length} bones, as given`]);
    // TL10: the bones chosen in the Bones tab, offered while some are chosen and they are not these already.
    const chosen = host.chosen?.() ?? [];
    const same = !!s.bones && s.bones.length === chosen.length && chosen.every((b) => s.bones!.includes(b));
    if (chosen.length && !same) opts.push(["chosen", `${chosen.length} chosen bone${chosen.length === 1 ? "" : "s"}`]);
    const pick = choice(opts, s.bones?.length ? "*" : s.group ?? "", "The bones it plays on: a named group, or the bones chosen in the Bones tab", (v) =>
      change((x) => {
        const a = x as Extract<Block, { step: "anim" }>;
        if (v === "*") return;
        delete a.bones;
        delete a.group;
        if (v === "chosen") a.bones = [...chosen];
        else if (v) a.group = v;
      }),
    );
    if (s.bones?.length) pick.title = `The bones it plays on: ${s.bones.join(", ")}`;
    return pick;
  };
  const modePick = (s: Extract<Block, { step: "anim" | "move" }>) =>
    choice([["replace", "Replace"], ["add", "Add"]], s.mode ?? "replace", "Replace puts its pose in place of what is below; Add puts its change on top", (v) => change((x) => ((x as Extract<Block, { step: "anim" | "move" }>).mode = v === "add" ? "add" : undefined)));
  const weightBox = (s: Extract<Block, { step: "anim" | "move" }>) =>
    num(s.weight ?? 1, "How much of it: 0 to 1, between what is below and its own pose", (v) => change((x) => ((x as Extract<Block, { step: "anim" | "move" }>).weight = Math.min(1, Math.max(0, v)) === 1 ? undefined : Math.min(1, Math.max(0, v)))), 0.1);

  // ---- making blocks ----
  /** A track whose lane is free from a to b, top first; else a new track above every other. */
  const freeTrack = (list: EditStep[], a: number, b: number, prefer?: number, above = -1): number => {
    const blocks = blocksOf(list);
    const free = (t: number) => blocks.every((x) => x.s.track !== t || endOf(x.s) <= a + 1e-6 || x.s.start >= b - 1e-6);
    if (prefer !== undefined && free(prefer)) return prefer;
    const lanes = lanesOf(list).map((l) => l.track);
    // Never the Camera track: a clip there moves V's camera, not the body.
    const camera = cameraTrackOf(list);
    for (const t of lanes) if (t !== camera && t > above && free(t)) return t;
    return lanes.length ? Math.max(...lanes) + 1 : 0;
  };
  /** The highest track that moves this bone (its whole arm or leg) between a and b: a pose of it goes above that, or it would not show. */
  const coverOf = (list: EditStep[], a: number, b: number, bone: string): number => {
    const limb = profile?.chains[bone]?.bones ?? [bone];
    const off = new Set(lanesOf(list).filter((l) => l.off).map((l) => l.track));
    const has = (names: string[] | undefined) => !!names && limb.some((n) => names.includes(n));
    const moves = (s: Block) =>
      s.step === "anim"
        ? s.bones?.length ? has(s.bones) : s.group && s.group !== "all" ? has(profile?.groups[s.group]) : true
        : s.step === "move" && !("camera" in s.on) && ("ik" in s.on ? has(profile?.chains[s.on.ik]?.bones) : "bones" in s.on ? has(s.on.bones) : has(profile?.groups[s.on.group]));
    return Math.max(-1, ...blocksOf(list).filter((x) => !off.has(x.s.track) && x.s.start < b - 1e-6 && endOf(x.s) > a + 1e-6 && moves(x.s)).map((x) => x.s.track));
  };
  const addAt = (list: EditStep[], s: Block) => {
    list.push(s);
    sel = { index: list.length - 1 };
    selLane = s.track;
  };
  /**
   * A blend on the Camera track: where two camera blocks meet near the marker, it takes the end of the earlier one and
   * eases into the later one; in a gap, it starts at the marker and ends at the next block at most. On another track it
   * would change nothing of the camera (EDGEweb's C6, 2026-12-06: it went on the track below).
   */
  const addCameraBlend = (list: EditStep[], track: number, t: number, length: number) => {
    const at = r3(Math.max(0, snapFrame(t)));
    const blocks = blocksOf(list)
      .filter((b) => b.s.track === track && b.s.step === "move")
      .sort((a, b) => a.s.start - b.s.start);
    const meets = blocks.findIndex((b, i) => i > 0 && Math.abs(endOf(blocks[i - 1].s) - b.s.start) < 1e-3 && Math.abs(b.s.start - at) <= 0.25);
    if (meets > 0) {
      const prev = blocks[meets - 1].s as Extract<Block, { step: "move" }>;
      const edge = blocks[meets].s.start;
      const l = r3(Math.min(length, prev.length - 2 / Fps));
      if (l < 2 / Fps) return host.say("The camera clip before this one is too short for a blend: make it longer first");
      prev.length = r3(prev.length - l);
      addAt(list, { step: "blend", track, start: r3(edge - l), length: l, ease: "smooth" });
      commit(list);
      return host.say(`Camera blend ${s2(edge - l)}–${s2(edge)}: the earlier clip's end eases into the next`, true);
    }
    if (blocks.some((b) => b.s.start <= at + 1e-6 && endOf(b.s) > at + 1e-6)) return host.say("For a camera blend, put the time marker where two camera clips meet, or in a gap between them");
    const next = blocks.find((b) => b.s.start >= at - 1e-6);
    const l = r3(Math.min(length, next ? next.s.start - at : length));
    if (l < 2 / Fps) return host.say("No room for a camera blend at the time marker");
    addAt(list, { step: "blend", track, start: at, length: l, ease: "smooth" });
    commit(list);
    host.say(`Camera blend ${s2(at)}–${s2(at + l)}`, true);
  };
  const addBlend = (t: number, length = 0.5, prefer?: number) => {
    const list = working();
    const cam = cameraTrackOf(list);
    if (cam !== undefined && (prefer ?? selLane) === cam) return addCameraBlend(list, cam, t, length);
    const start = Math.max(0, r3(t));
    const asked = prefer ?? selLane ?? undefined;
    const track = freeTrack(list, start, start + length, asked);
    addAt(list, { step: "blend", track, start, length, ease: "smooth" });
    commit(list);
    // It goes where there is room: say so when that is not the track it was asked for.
    if (asked !== undefined && asked !== track) host.say(`${trackName(asked)} has no room at ${s2(start)}: the blend went on ${trackName(track)}`, true);
  };
  const addAnim = (clip: "base" | LayerSource, bones?: string[]) => {
    const list = working();
    const start = r3(host.now());
    const f = clip === "base" ? base : undefined;
    const length = f ? (f.count - 1) / f.fps : 1;
    if (clip !== "base") readSource(clip);
    // On a new track above the others, as the button says: another clip's length is not known until it is read.
    const lanes = lanesOf(list).map((l) => l.track);
    const track = lanes.length ? Math.max(...lanes) + 1 : 0;
    // TL10: laid on the chosen bones when the form says so (a game clip's hand on this clip's hand).
    const block: Block = { step: "anim", track, start, clip, ...(clip === "base" ? { length: r3(length) } : {}), ...(bones?.length ? { bones: [...bones] } : {}) };
    addAt(list, block);
    commit(list);
  };
  /** Add Move: the grabbed bone, or the right hand; keyed by dragging the bone in the view. */
  const addMove = (bone = grabbedBone ?? (profile?.chains.RightHand ? "RightHand" : info.bones[0])) => {
    const list = working();
    const at = newMove(list, bone, host.now());
    commit(list);
    return at;
  };
  /**
   * Where a new move around t goes: 1 s either side with a 0.5 s Smooth blend after it (decision 9), kept inside the
   * clip as it ends now. Near the end, the move and its blend are cut to fit, the blend first: a pose keyed at 4.07 s
   * of a 4.97 s clip made it 5.57 s long (EDGEweb, 2026-12-03). At or past the end, the clip grows as before.
   */
  const moveSpan = (list: EditStep[], t: number) => {
    const start = r3(Math.max(0, snapFrame(t - 1)));
    let end = snapFrame(t + 1);
    let blend = 0.5;
    const clip = clipEnd(list);
    if (clip > t + 2 / Fps) {
      end = Math.min(end, Math.max(snapFrame(t + 1 / Fps), clip - blend));
      blend = Math.max(0, r3(clip - end));
      if (blend > 0.5) blend = 0.5;
    }
    const length = r3(Math.max(2 / Fps, end - start));
    return { start, length, blend: blend >= 1 / Fps ? blend : 0 };
  };
  /** A new move around t on a free track, with its blend after it (moveSpan). */
  const newMove = (list: EditStep[], bone: string, t: number) => {
    const { start, length, blend } = moveSpan(list, t);
    const track = freeTrack(list, start, start + length + blend, undefined, coverOf(list, start, start + length + blend, bone));
    const on = profile?.chains[bone] ? { ik: bone } : { bones: [bone] };
    const move: Block = { step: "move", track, start, length, on, keys: [] };
    if (blend) list.push({ step: "blend", track, start: r3(start + length), length: blend, ease: "smooth" });
    addAt(list, move);
    return list.length - 1;
  };
  /** A move on several bones (Curl's fingers, a hand pose), shaped as newMove's. */
  const newBonesMove = (list: EditStep[], bones: string[], t: number) => {
    const { start, length, blend } = moveSpan(list, t);
    const track = freeTrack(list, start, start + length + blend, undefined, Math.max(...bones.map((b) => coverOf(list, start, start + length + blend, b))));
    const move: Block = { step: "move", track, start, length, on: { bones: [...bones] }, keys: [] };
    if (blend) list.push({ step: "blend", track, start: r3(start + length), length: blend, ease: "smooth" });
    addAt(list, move);
    return list.length - 1;
  };
  let poseTarget: { index: number; list: EditStep[]; before: EditStep[] } | null = null;
  /** Add Clip's move and blend: a second and half a second, shorter when the next clip on the track is nearer. */
  const ClipLength = 1;
  const ClipBlend = 0.5;
  const clipPlan = (bone: string | null): { ok: false; why: string } | { ok: true; t: number; track: number; length: number; blend: number } => {
    if (!bone) return { ok: false, why: "Select a bone first: in this list or in the view" };
    const list = display();
    if (selLane === null || !lanesOf(list).some((l) => l.track === selLane)) return { ok: false, why: "Select a track first: click an empty part of it in the timeline" };
    const track = selLane;
    const t = Math.max(0, snapFrame(host.now()));
    const on = blocksOf(list).filter((b) => b.s.track === track);
    // Inside a clip: past its start, and more than half a frame before its end (a clip's end in seconds and the marker's
    // frame differ by rounding: 4.967 s against frame 149, 4.9667 s).
    const half = 0.5 / Fps;
    if (on.some((b) => b.s.start <= t + 1e-6 && endOf(b.s) > t + half)) return { ok: false, why: `No room at ${t.toFixed(2)} s on track ${track}: the time marker is inside a clip there` };
    const next = Math.min(Infinity, ...on.filter((b) => b.s.start > t).map((b) => b.s.start));
    const room = next - t;
    if (room < 4 / Fps) return { ok: false, why: `No room at ${t.toFixed(2)} s on track ${track}: the next clip starts right after the time marker` };
    const total = Math.min(ClipLength + ClipBlend, room);
    const length = r3(Math.max(2 / Fps, snapFrame((total * ClipLength) / (ClipLength + ClipBlend))));
    return { ok: true, t: r3(t), track, length, blend: r3(Math.max(0, total - length)) };
  };
  const deleteSelected = () => {
    if (!sel) return;
    const list = working();
    const s = list[sel.index];
    if (!s || !isTimeline(s)) return;
    // A camera clip takes its own eases with it; a blend shared with the camera clip next to it stays.
    const eases = isCam(s) ? [easeBefore(list, s as Block), list.findIndex((x) => isTimeline(x) && x.step === "blend" && x.track === (s as Block).track && Math.abs(x.start - endOf(s as Block)) < 2e-3)] : [];
    const last = eases.length ? (list[eases[1]] as Block | undefined) : undefined;
    if (last && blocksOf(list).some((b) => b.s.track === last.track && b.s.step === "move" && Math.abs(b.s.start - endOf(last)) < 2e-3)) eases.pop();
    const gone = new Set([sel.index, ...eases].filter((i) => i >= 0).map((i) => list[i]));
    for (const x of gone) list.splice(list.indexOf(x), 1);
    // Its track stays, empty, until it is removed.
    if ("track" in s) keepTrack(list, s.track);
    sel = null;
    commit(list);
  };
  const setEase = (k: number, e: Transition) =>
    change((x) => {
      const m = x as Extract<Block, { step: "move" }>;
      const n = m.keys.length;
      const now = Array.from({ length: n }, (_, i) => (Array.isArray(m.ease) ? m.ease[i] ?? m.ease[m.ease.length - 1] : m.ease) ?? "smooth");
      m.keys.sort((p, q) => p.at - q.at);
      now[Math.min(k, n - 1)] = e;
      m.ease = now.every((v) => v === now[0]) ? (now[0] === "smooth" ? undefined : now[0]) : now;
      if (m.ease === undefined) delete m.ease;
    });
  const moveKey = (k: number, at: number) =>
    change((x) => {
      const m = x as Extract<Block, { step: "move" }>;
      m.keys.sort((p, q) => p.at - q.at);
      if (m.keys[k]) m.keys[k].at = Math.max(0, Math.min(m.length, r3(at)));
    });
  const deleteKey = () => {
    if (!sel || sel.key === undefined) return;
    const k = sel.key;
    change((x) => {
      const m = x as Extract<Block, { step: "move" }>;
      m.keys.sort((p, q) => p.at - q.at);
      m.keys.splice(k, 1);
      if (Array.isArray(m.ease)) m.ease.splice(k, 1);
    });
    sel = { index: sel.index };
    redraw();
  };
  /** A move's keys from a on, timed from there; past the last key, that key at the start, so the pose it held goes on. */
  const keysFrom = (keys: MoveKey[], a: number): MoveKey[] => {
    const rest = keys.filter((k) => k.at > a);
    const held = [...keys].sort((p, q) => p.at - q.at).pop();
    return rest.length || !held ? rest.map((k) => ({ ...k, at: r3(k.at - a) })) : [{ ...clone(held), at: 0 }];
  };
  /** S: the selected block cut in two at the time marker; an animation block's second piece keeps its frames. */
  /**
   * A block cut in two at t, in place: it keeps the part before t and the part after is returned. An animation
   * block's second part keeps its frames (from moves on); a move's keys go to the side they are on.
   */
  const cutBlock = (s: Block, t: number): Block => {
    const len = lengthOf(s);
    const a = r3(t - s.start);
    let second: Block;
    if (s.step === "anim") second = { ...clone(s), start: r3(t), length: r3(len - a), from: r3((s.from ?? 0) + a) };
    else if (s.step === "blend") second = { ...clone(s), start: r3(t), length: r3(len - a) };
    else {
      second = { ...clone(s), start: r3(t), length: r3(len - a), keys: keysFrom(s.keys, a) };
      s.keys = s.keys.filter((k) => k.at <= a);
      delete s.ease;
      delete (second as Extract<Block, { step: "move" }>).ease;
    }
    s.length = a;
    return second;
  };
  const split = () => {
    if (!sel) return;
    const list = working();
    const s = list[sel.index];
    const t = snapFrame(host.now());
    if (!s || !isBlock(s) || t <= s.start + 1e-6 || t >= endOf(s) - 1e-6) return host.say("Put the time marker inside the selected clip to split it");
    // A repeated block is one block per pass first, and the pass under the marker is cut.
    const pieces = unroll(s);
    list.splice(sel.index, 1, ...pieces);
    const at = sel.index + pieces.findIndex((p) => t > p.start + 1e-6 && t < endOf(p) - 1e-6);
    if (at < sel.index) {
      sel = { index: sel.index };
      return commit(list);
    }
    list.splice(at + 1, 0, cutBlock(list[at] as Block, t));
    sel = { index: at + 1 };
    commit(list);
  };

  /**
   * Trim Left and Trim Right (the owner, 2026-12-05): everything on these tracks before (or after) the time marker
   * goes, a block the marker is inside cut there. On every track, Trim Right also brings the clip's end marker to it.
   * After Trim Left, the bar asks whether what is left moves to the start.
   */
  const trim = (tracks: number[] | "all", side: "left" | "right") => {
    const t = snapFrame(host.now());
    const list = working();
    const end = clipEnd(list);
    if (side === "left" && t <= 1e-6) return host.say("Put the time marker after the clip's start to trim to its left");
    if (side === "right" && t >= end - 1e-6) return host.say("Put the time marker before the clip's end to trim to its right");
    const on = (track: number) => tracks === "all" || tracks.includes(track);
    let changed = 0;
    const out: EditStep[] = [];
    // A repeated block the marker is inside: one block per pass first, so only the pass under it is cut.
    const flat = list.flatMap((s) => (isBlock(s) && on(s.track) && timesOf(s) > 1 && t > s.start + 1e-6 && t < endOf(s) - 1e-6 ? unroll(s) : [s]));
    for (const s of flat) {
      if (!isBlock(s) || !on(s.track)) {
        out.push(s);
        continue;
      }
      const a = s.start;
      const z = endOf(s);
      if (side === "left") {
        if (z <= t + 1e-6) changed++;
        else if (a >= t - 1e-6) out.push(s);
        else {
          out.push(cutBlock(s, t));
          changed++;
        }
      } else if (a >= t - 1e-6) changed++;
      else if (z <= t + 1e-6) out.push(s);
      else {
        cutBlock(s, t);
        out.push(s);
        changed++;
      }
    }
    // Every track trimmed on the right: the clip ends at the marker.
    if (side === "right" && tracks === "all") {
      const e = endStep(out);
      if (e) e.at = r3(t);
    }
    const where = tracks === "all" ? "every track" : tracks.length === 1 ? (lanesOf(list).find((l) => l.track === tracks[0])?.name || `track ${tracks[0]}`) : `${tracks.length} tracks`;
    if (!changed && !(side === "right" && tracks === "all")) return host.say(`Nothing on ${where} is ${side === "left" ? "before" : "after"} the time marker`, true);
    // A track left empty keeps its lane.
    for (const l of lanesOf(list)) if (on(l.track)) keepTrack(out, l.track);
    sel = null;
    commit(tidyTrack(out));
    host.say(`Trimmed ${where} ${side === "left" ? "before" : "after"} ${s2(t)}`, true);
    if (side === "left") askToStart(tracks, t, where);
  };
  /** After Trim Left: the bar asks whether what is left on those tracks moves to the start, by the time trimmed. */
  const askToStart = (tracks: number[] | "all", t: number, where: string) => {
    const on = (track: number) => tracks === "all" || tracks.includes(track);
    const move = () => {
      const list = working();
      for (const s of list) if (isBlock(s) && on(s.track)) s.start = r3(Math.max(0, s.start - t));
      if (tracks === "all") {
        const e = endStep(list);
        if (e) e.at = r3(Math.max(0, e.at - t));
      }
      commit(list);
      host.seek(0);
      host.say(`Moved what is left on ${where} to the start`, true);
    };
    // Kept in the bar until answered or the next change: a redraw (the Edit tab's own, after the trim) shows it again.
    question = () => [
      label(`Move what is left on ${where} to the start, ${s2(t)} earlier?`),
      button("Move to Start", "Everything left on the trimmed tracks moves earlier by the time trimmed, so it starts at 0 s (Undo puts it back)", () => {
        question = null;
        move();
      }, true),
      button("Leave It", "Keep it where it is", () => {
        question = null;
        showBar();
      }),
    ];
    showBar();
  };
  /**
   * Duplicate Track (the owner, 2026-12-05): a copy of a track and everything on it, just above it, turned off, so its
   * blocks are kept aside while the original is cut, and can be turned on or copied back later.
   */
  const duplicateTrack = (track: number) => {
    const list = working();
    const lane = lanesOf(list).find((l) => l.track === track);
    makeRoom(list, track + 1);
    const copies = list.filter((s): s is Block => isBlock(s) && s.track === track).map((s) => ({ ...clone(s), track: track + 1 }) as Block);
    list.push(...copies, { step: "track", track: track + 1, off: true, name: `${lane?.name || `Track ${track}`} (copy)` });
    sel = null;
    selLane = track + 1;
    commit(list);
    host.say(`Copied ${lane?.name || `track ${track}`} above it, turned off: tick its box to use it`, true);
  };
  const selectedBlock = (): Block | null => {
    const s = sel ? display()[sel.index] : undefined;
    return s && isBlock(s) ? clone(s) : null;
  };
  // Without a host to keep the copy, a block is copied within this timeline (TL3).
  const copy = () => {
    if (host.copy) return host.copy();
    clipboard = selectedBlock();
  };
  const paste = () => {
    if (host.paste) return host.paste();
    if (clipboard) pasteBlock(clipboard);
  };
  /**
   * A pasted block stays inside the clip, as a pasted pose and a new move do (EDGEweb's CP7 run, 2026-12-04: a 2 s
   * move pasted at 3.9 s grew a 4.97 s clip to 5.9 s with three jumps). Past the end it is cut to fit, and a move's
   * keys past its new end are left out (its last key kept, at the end, when none would be left). Returns the length
   * it was cut to, or undefined when it fitted. The end marker (▼) and the block's edge make room for more.
   */
  const fitInClip = (list: EditStep[], b: Block): number | undefined => {
    const room = r3(clipEnd(list) - b.start);
    if (room <= 0 || lengthOf(b) <= room + 0.5 / Fps) return undefined;
    const length = Math.max(r3(2 / Fps), room);
    b.length = length;
    if (b.step === "move" && b.keys?.length) {
      const kept = b.keys.filter((k) => k.at <= length + 1e-6);
      b.keys = kept.length ? kept : [{ ...b.keys[b.keys.length - 1], at: length }];
    }
    return length;
  };
  const pasteBlock = (b: Block): number | undefined => {
    const list = working();
    if (b.step === "anim" && b.clip && b.clip !== "base") readSource(b.clip);
    const start = r3(host.now());
    const pasted = { ...clone(b), start } as Block;
    const cut = fitInClip(list, pasted);
    const track = freeTrack(list, start, start + lengthOf(pasted), selLane ?? b.track);
    addAt(list, { ...pasted, track });
    commit(list);
    return cut;
  };
  /**
   * A pasted pose (decision 12): held a second from the time marker, with a quarter second blend in and out. Inside
   * the clip it stays inside, as a new move does (moveSpan): near the end the hold and the blend out are cut to fit.
   */
  const PoseHold = 1;
  const PoseBlend = 0.25;
  const pastePose = (turns: Record<string, number[]>) => {
    const bones = Object.keys(turns);
    if (!bones.length) return;
    const list = working();
    const t = r3(Math.max(0, snapFrame(host.now())));
    const blendIn = t >= 1 / Fps ? r3(Math.min(PoseBlend, t)) : 0;
    let length = PoseHold;
    let blendOut = PoseBlend;
    const room = clipEnd(list) - t;
    if (room > 2 / Fps && room < PoseHold + PoseBlend) {
      blendOut = room >= 4 / Fps ? snapFrame(room * (PoseBlend / (PoseHold + PoseBlend))) : 0;
      length = Math.max(2 / Fps, snapFrame(room - blendOut));
    }
    if (blendOut < 1 / Fps) blendOut = 0;
    const track = freeTrack(list, t - blendIn, t + length + blendOut, undefined, Math.max(...Object.keys(turns).map((b) => coverOf(list, t - blendIn, t + length + blendOut, b))));
    const [first, ...rest] = bones;
    const key: MoveKey = { at: 0, turn: r4(turns[first]) };
    if (rest.length) key.bones = Object.fromEntries(rest.map((b) => [b, { turn: r4(turns[b]) }]));
    if (blendIn) list.push({ step: "blend", track, start: r3(t - blendIn), length: blendIn, ease: "smooth" });
    if (blendOut) list.push({ step: "blend", track, start: r3(t + length), length: r3(blendOut), ease: "smooth" });
    addAt(list, { step: "move", track, start: t, length: r3(length), on: { bones: [...bones] }, keys: [key] });
    commit(list);
  };
  /** A pasted motion: the source's frames from `from`, on these bones only, on a new track above the others. */
  const pasteMotion = (src: LayerSource, from: number, length: number, bones: string[]): number | undefined => {
    const list = working();
    readSource(src);
    const lanes = lanesOf(list).map((l) => l.track);
    const track = lanes.length ? Math.max(...lanes) + 1 : 0;
    const block: Block = { step: "anim", track, start: r3(Math.max(0, snapFrame(host.now()))), clip: src, from: r3(from), length: r3(length), bones: [...bones] };
    const cut = fitInClip(list, block);
    addAt(list, block);
    commit(list);
    return cut;
  };
  const undoStep = () => {
    const prev = history.pop();
    if (!prev) return host.say("Nothing more to undo on the timeline", true);
    future.push(clone(display()));
    sel = null;
    commit(prev, false);
    // The line under the view said what was just done; it says it is undone now (EDGEweb's P5: it still read "deleted").
    host.say(`Undone (${history.length} more to undo)`, true);
  };
  const redoStep = () => {
    const next = future.pop();
    if (!next) return host.say("Nothing more to redo on the timeline", true);
    history.push(clone(display()));
    sel = null;
    commit(next, false);
    host.say(`Redone (${future.length} more to redo)`, true);
  };
  /** A blend at a jump: after the block that ends there, else before the one that starts there, on its lane when free. */
  const blendAtJump = (t: number) => {
    const list = display();
    const blocks = blocksOf(list);
    const ending = blocks.find((b) => Math.abs(endOf(b.s) - t) < 1.5 / Fps);
    const starting = blocks.find((b) => Math.abs(b.s.start - t) < 1.5 / Fps);
    if (ending) addBlend(endOf(ending.s), 0.5, ending.s.track);
    else if (starting) addBlend(Math.max(0, starting.s.start - 0.5), Math.min(0.5, starting.s.start), starting.s.track);
    else addBlend(t);
  };

  // ---- the lanes' menu ----
  let menu: HTMLElement | null = null;
  const closeMenu = () => {
    menu?.remove();
    menu = null;
  };
  /** Back to the timeline, so its keys work at once (EDGEweb's T-R2), unless what ran put the focus in a field. */
  const backToCanvas = () => {
    const at = document.activeElement;
    if (!at || at === document.body || !at.isConnected || at.closest(".tlmenu")) canvas.focus({ preventScroll: true });
  };
  /** A new menu: its items close it, run, and give the keys back to the timeline (EDGEweb's retest night, 2026-12-05). */
  const newMenu = () => {
    closeMenu();
    const m = el("div", "tlmenu");
    // The page's own menu (VS Code's Cut, Copy, Paste) not over it.
    m.addEventListener("contextmenu", (e) => e.preventDefault());
    menu = m;
    return (text: string, run: () => void, off = false) => {
      const b = el("button", "", text) as HTMLButtonElement;
      b.disabled = off;
      b.addEventListener("click", () => {
        closeMenu();
        run();
        backToCanvas();
      });
      m.append(b);
    };
  };
  const openMenu = (ev: MouseEvent, track: number, block?: number) => {
    const item = newMenu();
    const lanes = lanesOf(display());
    const i = lanes.findIndex((l) => l.track === track);
    // A clip's own: to the track above or below, a new one made when that one has no room.
    if (block !== undefined) {
      const b = display()[block];
      if (b && isBlock(b) && b.step === "anim") item(b.loop ? "Stop Looping This Clip" : "Loop This Clip", () => toggleLoop(block));
      if (b && isBlock(b) && b.step === "anim") item(b.freeze ? "Stop Freezing at This Clip's End" : "Freeze at This Clip's End", () => toggleFreeze(block));
      item("Move Clip Up", () => moveClip(block, "up"));
      item("Move Clip Down", () => moveClip(block, "down"));
      menu!.append(el("div", "tlmenusep"));
    }
    // Trim at the time marker (the owner, 2026-12-05): this track, or every track; a block under the marker is cut there.
    const at = s2(snapFrame(host.now()));
    item(`Trim Left (before ${at})`, () => trim([track], "left"));
    item(`Trim Right (after ${at})`, () => trim([track], "right"));
    item("Trim Left, All Tracks", () => trim("all", "left"));
    item("Trim Right, All Tracks", () => trim("all", "right"));
    menu!.append(el("div", "tlmenusep"));
    // What can be added at the time marker, together (the owner, 2026-12-24): the Camera track's own blocks, and a blend.
    if (cameraTrackOf(display()) === track) {
      item("Add Look Here", () => addCameraBlock("look"));
      item("Add Follow Head Here", () => addCameraBlock("follow"));
    }
    item("Add Blend Here", () => addBlend(host.now(), 0.5, track));
    menu!.append(el("div", "tlmenusep"));
    // The other tracks offer to make the Camera track.
    if (cameraTrackOf(display()) === undefined) {
      item("New Camera Track", () => {
        const list = working();
        selLane = ensureCameraTrack(list);
        commit(list);
        host.say("The Camera track moves V's first person camera only: right-click it for Add Look Here or Add Follow Head Here", true);
      });
    }
    item("Duplicate Track", () => duplicateTrack(track));
    item("New Track Above", () => newTrack(track, "above"));
    item("New Track Below", () => newTrack(track, "below"));
    item("Only This Track", () => {
      const list = working();
      for (const l of lanes) trackStep(list, l.track).off = l.track === track ? undefined : true;
      commit(tidyTrack(list));
    });
    item("All Tracks", () => {
      const list = working();
      for (const l of lanes) trackStep(list, l.track).off = undefined;
      commit(tidyTrack(list));
    });
    item("Move Up (wins over the one above)", () => swapTracks(track, lanes[i - 1].track), i <= 0);
    item("Move Down", () => swapTracks(track, lanes[i + 1].track), i >= lanes.length - 1);
    item("Rename…", () => renameTrack(track));
    // PS3: the first mark opens the Props lane under the tracks.
    if (host.pickItem) item("Equip an Item at the Marker…", () => void equipAt(host.now()));
    item("Remove Track", () => deleteTrack(track));
    placeMenu(ev);
  };
  /** The open menu at the pointer, kept inside the window. */
  const placeMenu = (ev: MouseEvent) => {
    if (!menu) return;
    menu.style.left = `${ev.clientX}px`;
    menu.style.top = `${ev.clientY}px`;
    document.body.append(menu);
    // Kept inside the window (EDGEweb's T-R4: 421 px tall from y 728 in a 909 px view, Duplicate Track and below off
    // the bottom): moved up or left as far as it needs, and scrolled when it is taller than the window.
    const r = menu.getBoundingClientRect();
    const room = window.innerHeight - 8;
    if (r.height > room) {
      menu.style.maxHeight = `${room}px`;
      menu.style.overflowY = "auto";
    }
    menu.style.top = `${Math.max(4, Math.min(ev.clientY, window.innerHeight - Math.min(r.height, room) - 4))}px`;
    menu.style.left = `${Math.max(4, Math.min(ev.clientX, window.innerWidth - r.width - 4))}px`;
  };
  /** The Action Camera lane's menu: its key's, and the whole camera's. */
  const openShotMenu = (ev: MouseEvent, key: number) => {
    const item = newMenu();
    item("Delete Camera Key", () => deleteShotKey(key), key < 0);
    item("Remove the Action Camera", () => {
      const list = working().filter((s) => s.step !== "shot");
      selShot = -1;
      commit(list);
      host.say("The Action Camera's keys are gone (Undo puts them back)", true);
    }, !shotStep(display()));
    placeMenu(ev);
  };
  /** A Shot key out, by its place in time; the step goes with its last key. */
  const deleteShotKey = (sorted: number) => {
    const list = working();
    const shot = shotStep(list);
    const k = shot ? shotSorted(list)[sorted] : undefined;
    if (!shot || !k) return;
    shot.keys = shot.keys.filter((x) => x.at !== k.at);
    selShot = -1;
    commit(shot.keys.length ? list : list.filter((s) => s.step !== "shot"));
    host.say(`Camera key at ${s2(k.at)} deleted (${shot.keys.length} left)`, true);
  };
  /** PS3: an Equip mark at t, its item and slot picked in VS Code (change: that mark's item and slot instead). */
  const equipAt = async (t: number, change?: number) => {
    if (!host.pickItem) return host.say("Items are picked through REDcode's host, which this page has not got");
    const old = change !== undefined ? (display()[change] as PropMark | undefined) : undefined;
    const picked = await host.pickItem(old?.equip);
    if (!picked) return;
    const list = working();
    const at = r3(Math.max(0, t));
    if (old && change !== undefined) {
      const m = list[change] as PropMark;
      m.equip = picked.item;
      m.slot = picked.slot;
      selProp = change;
    } else {
      list.push({ step: "prop", at, equip: picked.item, slot: picked.slot });
      selProp = list.length - 1;
    }
    commit(list);
    host.say(`Equip ${shortItem(picked.item)} on ${shortSlot(picked.slot)} at ${s2(old?.at ?? at)}: written into the animation as the game's item event on Apply`, true);
  };
  const unequipAt = (t: number, slot: string) => {
    const list = working();
    list.push({ step: "prop", at: r3(Math.max(0, t)), unequip: slot });
    selProp = list.length - 1;
    commit(list);
    host.say(`Unequip ${shortSlot(slot)} at ${s2(t)}`, true);
  };
  const deletePropMark = (index: number) => {
    const list = working();
    const m = list[index] as PropMark | undefined;
    if (!m || m.step !== "prop") return;
    selProp = -1;
    commit(list.filter((_, i) => i !== index));
    host.say(`${markText(m)} at ${s2(m.at)} deleted (Undo puts it back)`, true);
  };
  /** A View key out, by its place in time; the step goes when it has no keys left and is not on the head. */
  const deleteViewKey = (sorted: number) => {
    const list = working();
    const v = viewStepOf(list);
    const k = v ? viewSorted(list)[sorted] : undefined;
    if (!v || !k) return;
    v.keys = (v.keys ?? []).filter((x) => x.at !== k.at);
    if (!v.keys.length) delete v.keys;
    selView = -1;
    commit(v.keys || v.follow ? list : list.filter((s) => s.step !== "view"));
    host.say(`View key at ${s2(k.at)} deleted (${v.keys?.length ?? 0} left)`, true);
  };
  const setViewFollow = (on: boolean) => {
    const list = working();
    let v = viewStepOf(list);
    if (!v) {
      if (!on) return;
      v = { step: "view" };
      list.push(v);
    }
    if (on) v.follow = true;
    else delete v.follow;
    commit(v.follow || v.keys?.length ? list : list.filter((s) => s.step !== "view"));
    host.say(on ? "V's view follows the head: a move on the head and neck turns it (Apply writes it into the animation)" : "V's view no longer follows the head", true);
  };
  /** The View lane's menu: its key's, the head switch, and the whole lane. */
  const openViewMenu = (ev: MouseEvent, key: number) => {
    const item = newMenu();
    const v = viewStepOf(display());
    item("Delete View Key", () => deleteViewKey(key), key < 0);
    item(v?.follow ? "View Not on the Head" : "View on the Head", () => setViewFollow(!v?.follow));
    item("Remove V's View Steps", () => {
      selView = -1;
      commit(working().filter((s) => s.step !== "view"));
      host.say("V's view is back as the animation had it (Undo puts the steps back)", true);
    }, !v);
    placeMenu(ev);
  };
  /** The Props lane's menu: at the time clicked, and the mark's own. */
  const openPropMenu = (ev: MouseEvent, index: number, t: number) => {
    const item = newMenu();
    const at = Math.max(0, snap(t, false));
    item("Equip an Item Here…", () => void equipAt(at));
    const held = heldAt(display(), at);
    for (const [slot, what] of held) item(`Unequip ${shortSlot(slot)} Here (${shortItem(what)})`, () => unequipAt(at, slot));
    if (!held.size) item("Unequip Here", () => undefined, true);
    const m = index >= 0 ? (display()[index] as PropMark) : undefined;
    item("Change the Item…", () => void equipAt(m!.at, index), !m?.equip);
    item("Delete Mark", () => deletePropMark(index), !m);
    placeMenu(ev);
  };
  const renameTrack = (track: number) => {
    const input = el("input") as HTMLInputElement;
    input.value = lanesOf(display()).find((l) => l.track === track)?.name ?? "";
    input.placeholder = "the track's name";
    bar.replaceChildren(label(`Track ${track}`), input, button("OK", "", () => done(), true), button("Cancel", "", () => showBar()));
    const done = () => {
      const list = working();
      trackStep(list, track).name = input.value.trim() || undefined;
      commit(tidyTrack(list));
    };
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") done();
      if (e.key === "Escape") showBar();
    });
    input.focus();
  };
  /** A new, empty track just above or below one (the owner, 2026-11-26); the tracks over it move up a number. */
  // ---- the Camera track (the owner, 2026-12-06): one per clip, its blocks move V's first person camera only ----
  const cameraTrackOf = (list: EditStep[]) => list.find((s): s is Extract<TimelineStep, { step: "track" }> => s.step === "track" && !!s.camera)?.track;
  /** The Camera track's number, made on top of the others when the clip has none. */
  const ensureCameraTrack = (list: EditStep[]) => {
    const have = cameraTrackOf(list);
    if (have !== undefined) return have;
    const top = Math.max(-1, ...list.filter((s) => isTimeline(s) && "track" in s).map((s) => (s as { track: number }).track)) + 1;
    list.push({ step: "track", track: top, name: "Camera", camera: true });
    return top;
  };
  /** A camera block's room from t: up to the next camera block or the clip's end, 3 s at most, half a second at least. */
  const cameraRoom = (list: EditStep[], track: number, t: number) => {
    const next = Math.min(clipEnd(list), ...blocksOf(list).filter((b) => b.s.track === track && b.s.start > t + 1e-6).map((b) => b.s.start));
    return r3(Math.max(0.5, Math.min(3, next - t)));
  };
  // A new camera clip eases in before it and out after it (the owner, 2026-12-24: a Look jumped to its key and back):
  // half a second each, less where there is less room, as blends of their own that can be shortened or deleted.
  type CamMove = Extract<Block, { step: "move" }>;
  const EaseSeconds = 0.5;
  const besides = (list: EditStep[], m: CamMove) => blocksOf(list).filter((b) => b.s.track === m.track && b.s !== m);
  const easeIn = (list: EditStep[], m: CamMove) => {
    const before = Math.max(0, ...besides(list, m).filter((b) => endOf(b.s) <= m.start + 1e-3).map((b) => endOf(b.s)));
    const l = r3(Math.min(EaseSeconds, m.start - before));
    if (l >= 3 / Fps) list.push({ step: "blend", track: m.track, start: r3(m.start - l), length: l, ease: "smooth" });
  };
  /** Whether something already takes over where this camera clip ends: a blend, or another camera clip. */
  const easedOut = (list: EditStep[], m: CamMove) => besides(list, m).some((b) => Math.abs(b.s.start - endOf(m)) < 2e-3);
  /** shorten: a new clip gives up some of its length for the ease; one the modder has set keeps it. */
  const easeOut = (list: EditStep[], m: CamMove, shorten: boolean) => {
    const loop = loopOf(list);
    const held = !!loop && m.start < loop.e;
    const stop = held ? loop!.e : clipEnd(list.filter((s) => s !== m));
    const next = Math.min(stop, ...besides(list, m).filter((b) => b.s.start >= endOf(m) - 1e-3).map((b) => b.s.start));
    const room = next - m.start;
    // Up to where the animation freezes or loops: the look stays, as the last frame does.
    if (held && next === stop && m.length + EaseSeconds > room - 1e-3) {
      if (shorten && room > 0) m.length = r3(Math.max(m.length, room));
      return;
    }
    const last = Math.max(0, ...m.keys.map((k) => k.at));
    const least = Math.max(last + 1 / Fps, Math.min(0.5, room / 2));
    const length = shorten ? Math.min(m.length, Math.max(least, room - EaseSeconds)) : m.length;
    const out = r3(Math.min(EaseSeconds, room - length));
    if (out < 3 / Fps) return;
    m.length = r3(length);
    list.push({ step: "blend", track: m.track, start: r3(endOf(m)), length: out, ease: "smooth" });
  };
  /**
   * A key on the ease in or out of a camera clip (or right after it) belongs to that clip: the clip grows to the key and
   * its ease moves along. The clip's place in the list, or undefined when the key is by no ease.
   */
  const growLook = (list: EditStep[], track: number, now: number): number | undefined => {
    const on = blocksOf(list).filter((b) => b.s.track === track).map((b) => b.s);
    const blend = on.find((s): s is Extract<Block, { step: "blend" }> => s.step === "blend" && now >= s.start - 1e-6 && now <= endOf(s) + 2 / Fps);
    if (!blend) return undefined;
    const meets = (a: number, b: number) => Math.abs(a - b) < 2e-3;
    const cams = on.filter((s): s is CamMove => s.step === "move");
    const prev = cams.find((s) => meets(endOf(s), blend.start));
    const next = cams.find((s) => meets(s.start, endOf(blend)));
    const drop = () => void list.splice(list.indexOf(blend), 1);
    if (prev) {
      prev.length = r3(now - prev.start);
      if (next && endOf(blend) - now >= 2 / Fps) {
        const end = endOf(blend);
        blend.start = now;
        blend.length = r3(end - now);
      } else {
        drop();
        // It holds the new look a little before it eases out.
        if (!next) {
          const room = Math.min(clipEnd(list), ...besides(list, prev).filter((b) => b.s.start >= now - 1e-3).map((b) => b.s.start)) - now;
          prev.length = r3(prev.length + Math.max(0, Math.min(0.5, room - EaseSeconds)));
        }
      }
      return list.indexOf(prev);
    }
    if (!next || now >= next.start) return undefined;
    const by = r3(next.start - now);
    next.start = now;
    next.length = r3(next.length + by);
    for (const k of next.keys) k.at = r3(k.at + by);
    const before = Math.max(0, ...on.filter((s) => s !== blend && s !== next && endOf(s) <= now + 1e-3).map(endOf));
    const l = r3(Math.min(blend.length, now - before));
    if (l >= 3 / Fps) {
      blend.start = r3(now - l);
      blend.length = l;
    } else drop();
    return list.indexOf(next);
  };
  /** The ease into a camera clip, when it is that clip's alone (not a blend between two). */
  const easeBefore = (list: EditStep[], s: Block) => {
    if (!isCam(s)) return -1;
    const i = list.findIndex((x) => isTimeline(x) && x.step === "blend" && x.track === s.track && Math.abs(endOf(x) - s.start) < 2e-3);
    if (i < 0) return -1;
    return blocksOf(list).some((b) => b.s.track === s.track && b.s.step === "move" && Math.abs(endOf(b.s) - (list[i] as Block).start) < 2e-3) ? -1 : i;
  };
  /** Add Look Here or Add Follow Head Here: a camera block at the time marker. */
  const addCameraBlock = (kind: "look" | "follow", t = host.now()) => {
    const list = working();
    const track = ensureCameraTrack(list);
    const at = r3(Math.max(0, snapFrame(t)));
    if (blocksOf(list).some((b) => b.s.track === track && b.s.start <= at + 1e-6 && endOf(b.s) > at + 1e-6)) return host.say("A camera clip is already at the time marker: move the marker past it, or select it to change it");
    list.push({ step: "move", track, start: at, length: cameraRoom(list, track, at), on: { camera: true }, keys: [], ...(kind === "follow" ? { follow: { amount: 0.4, smooth: 0.3 } } : {}) });
    sel = { index: list.length - 1 };
    selLane = track;
    const made = list[list.length - 1] as Extract<Block, { step: "move" }>;
    easeIn(list, made);
    easeOut(list, made, true);
    commit(list);
    host.say(kind === "follow" ? "Follow head 40%: the camera takes 40% of the head's turn, its sway averaged over 0.3 s (set both in the bar)" : "A Look clip: in Eyes, drag to aim and use the wheel to move closer, then Key View keys it here", true);
  };
  const newTrack = (track: number, where: "above" | "below") => {
    const list = working();
    const at = where === "above" ? track + 1 : track;
    makeRoom(list, at);
    list.push({ step: "track", track: at });
    sel = null;
    selLane = at;
    commit(list);
  };
  /**
   * A clip to the track above or below (the owner, 2026-11-26): the next track that way when it has room at the
   * clip's time, else a new track made next to it. Its blend goes with it.
   */
  const moveClip = (index: number, way: "up" | "down") => {
    const list = working();
    const s = list[index];
    if (!s || !isBlock(s)) return;
    const fi = followerOf(list, index);
    const follower = fi >= 0 ? (list[fi] as Block) : undefined;
    const lanes = lanesOf(list);
    const li = lanes.findIndex((l) => l.track === s.track);
    const next = lanes[way === "up" ? li - 1 : li + 1];
    let target: number;
    if (next && fitsOn(list, s, follower, next.track, [index, fi])) target = next.track;
    else {
      // A new track next to it: above, one number higher; below, its own number, with it and the rest moved up.
      target = way === "up" ? s.track + 1 : s.track;
      makeRoom(list, target);
    }
    const from = s.track;
    s.track = target;
    if (follower) follower.track = target;
    keepTrack(list, from);
    sel = { index };
    selLane = target;
    commit(tidyTrack(list));
  };
  /** A lane dragged to another place in the order (top wins): the tracks keep their numbers, given out in the new order. */
  const reorderLane = (list: EditStep[], track: number, toIndex: number): number => {
    const lanes = lanesOf(list).map((l) => l.track);
    const order = lanes.filter((t) => t !== track);
    order.splice(Math.max(0, Math.min(order.length, toIndex)), 0, track);
    const map = new Map(order.map((t, i) => [t, lanes[i]]));
    for (const s of list) if (isTimeline(s) && "track" in s) s.track = map.get(s.track) ?? s.track;
    return map.get(track) ?? track;
  };
  /** A track and everything on it goes (the owner, 2026-11-26: no way to delete a track); Undo brings it back. */
  const deleteTrack = (track: number) => {
    const list = working().filter((s) => !(isTimeline(s) && "track" in s && s.track === track));
    sel = null;
    if (selLane === track) selLane = null;
    commit(list);
  };
  /** Two lanes trade places: the upper one wins. */
  const swapTracks = (a: number, b: number) => {
    const list = working();
    for (const s of list) if (isTimeline(s) && "track" in s) s.track = s.track === a ? b : s.track === b ? a : s.track;
    if (selLane === a) selLane = b;
    else if (selLane === b) selLane = a;
    commit(list);
  };
  document.addEventListener("pointerdown", (e) => {
    if (menu && !menu.contains(e.target as Node)) closeMenu();
  });
  // Escape closes an open menu (EDGEweb's retest night, 2026-12-05), and the keys go back to the timeline.
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || !menu) return;
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
      canvas.focus({ preventScroll: true });
    },
    true,
  );

  // ---- the mouse ----
  type Hit =
    | { kind: "ruler" }
    | { kind: "end" }
    | { kind: "jump"; t: number }
    | { kind: "lane"; track: number }
    | { kind: "block"; index: number; part: "body" | "left" | "right"; track: number }
    | { kind: "key"; index: number; key: number; track: number }
    | { kind: "step"; index: number }
    | { kind: "shot"; key: number }
    /** The pair's other person: their heading, or their tracks. */
    | { kind: "other"; head: boolean }
    /** The Props lane: a mark (its place in the step list) or -1, and the time under the pointer. */
    | { kind: "prop"; index: number; t: number }
    /** The View lane: a key (by time) or -1. */
    | { kind: "view"; key: number };
  const hitAt = (px: number, py: number): Hit | null => {
    const list = display();
    const lanes = lanesOf(list);
    // The ruler stays at the top of what shows, however far the lanes are scrolled.
    const ry = py - scrollY();
    if (ry < Ruler) {
      if (Math.abs(px - x(clipEnd(list))) < 6 && ry < 10) return { kind: "end" };
      const j = jumps.find((t) => Math.abs(px - x(t)) < 5);
      if (j !== undefined && ry > Ruler - 10) return { kind: "jump", t: j };
      return { kind: "ruler" };
    }
    const under = otherTop(lanes.length + (hasShotLane(list) ? 1 : 0) + (hasPropLane(list) ? 1 : 0) + (hasViewLane(list) ? 1 : 0) + (legacy(list).length ? 1 : 0));
    if (py >= under && host.other?.()) return { kind: "other", head: py < under + OtherHead };
    const li = laneAt(py);
    if (li === lanes.length && hasShotLane(list)) return { kind: "shot", key: shotSorted(list).findIndex((k) => Math.abs(px - x(k.at)) < 7) };
    const shotRow = hasShotLane(list) ? 1 : 0;
    if (li === lanes.length + shotRow && hasPropLane(list)) {
      // The nearest mark within reach of its flag (which points right of its time).
      let best = -1;
      let bestD = 9;
      for (const { s, index } of propMarks(list)) {
        const d = Math.abs(px - (x(s.at) + 3));
        if (d < bestD) [best, bestD] = [index, d];
      }
      return { kind: "prop", index: best, t: tAt(px) };
    }
    const propRow = hasPropLane(list) ? 1 : 0;
    if (li === lanes.length + shotRow + propRow && hasViewLane(list)) return { kind: "view", key: viewSorted(list).findIndex((k) => Math.abs(px - x(k.at)) < 7) };
    if (li >= lanes.length) {
      const t = tAt(px);
      const steps = legacy(list);
      const hit = steps.find(({ s }) =>
        s.step === "key" ? Math.abs(px - x(s.at)) < 6 : s.step === "pin" ? t >= s.from && t <= s.to : s.step === "layer" ? t >= (s.at ?? 0) : false,
      );
      return hit ? { kind: "step", index: hit.index } : null;
    }
    const lane = lanes[li];
    if (!lane) return null;
    const blocks = blocksOf(list).filter((b) => b.s.track === lane.track);
    for (const b of blocks) {
      if (b.s.step !== "move") continue;
      const keys = [...b.s.keys].sort((p, q) => p.at - q.at);
      const k = keys.findIndex((key) => Math.abs(px - x(b.s.start + key.at)) < 6);
      if (k >= 0 && py > Ruler + li * LaneH + LaneH / 2) return { kind: "key", index: b.index, key: k, track: lane.track };
    }
    // Where two blocks meet (a move and the blend after it), the one the pointer is inside wins: its edge is the
    // one taken, not the neighbour's within its 3 px margin.
    let near: Hit | null = null;
    for (const b of blocks) {
      const x0 = x(b.s.start);
      const x1 = x(endOf(b.s));
      if (px < x0 - 3 || px > x1 + 3) continue;
      const part = px - x0 < Edge && x1 - x0 > 3 * Edge ? "left" : x1 - px < Edge && x1 - x0 > 3 * Edge ? "right" : px >= x0 && px <= x1 ? "body" : null;
      if (!part) continue;
      const hit: Hit = { kind: "block", index: b.index, part, track: lane.track };
      if (px >= x0 && px <= x1) return hit;
      near ??= hit;
    }
    return near ?? { kind: "lane", track: lane.track };
  };

  let drag:
    | { kind: "scrub" }
    | { kind: "end"; before: EditStep[] }
    | { kind: "block"; index: number; part: "body" | "left" | "right"; x0: number; y0: number; mode: "time" | "lane" | null; orig: Block; list: EditStep[]; laneAt0: number; before: EditStep[]; follower?: number; /** The ease into a camera clip, which goes along with its start. */ leader?: number }
    | { kind: "key"; index: number; key: number; x0: number; orig: Block; list: EditStep[]; before: EditStep[] }
    /** Empty track space: a click moves the time marker; a drag up or down takes the track to another place in the order. */
    | { kind: "lane"; track: number; x0: number; y0: number; moved: boolean; at: number; before: EditStep[] }
    /** Shift+drag on the ruler: the range a motion copy takes (TL10). */
    | { kind: "range"; t0: number }
    /** A Shot key dragged in time (its index in the Shot step's own keys). */
    | { kind: "shot"; key: number; x0: number; at0: number; list: EditStep[]; before: EditStep[] }
    /** A Props mark dragged in time (its place in the step list). */
    | { kind: "prop"; index: number; x0: number; at0: number; list: EditStep[]; before: EditStep[] }
    /** A View key dragged in time (its index in the View step's own keys). */
    | { kind: "view"; key: number; x0: number; at0: number; list: EditStep[]; before: EditStep[] }
    | null = null;

  canvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const hit = hitAt(e.clientX - r.left, e.clientY - r.top);
    if (hit?.kind === "shot") {
      openShotMenu(e, hit.key);
      return;
    }
    if (hit?.kind === "prop") {
      selProp = hit.index;
      redraw();
      openPropMenu(e, hit.index, hit.t);
      return;
    }
    if (hit?.kind === "view") {
      openViewMenu(e, hit.key);
      return;
    }
    if (!hit || !("track" in hit)) return;
    // On a clip: it is selected, and the menu has its own Move Clip Up and Down.
    if (hit.kind === "block" || hit.kind === "key") {
      sel = { index: hit.index };
      selLane = hit.track;
      redraw();
      openMenu(e, hit.track, hit.index);
    } else openMenu(e, hit.track);
  });
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    canvas.focus({ preventScroll: true });
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    const hit = hitAt(px, py);
    if (!hit) return;
    if (hit.kind === "other") {
      if (hit.head) host.openOther?.();
      else host.say(`${host.other?.()?.name ?? "The other person"}'s tracks: click their name to edit them in their own tab`, true);
      return;
    }
    if (hit.kind !== "shot") selShot = -1;
    if (hit.kind !== "prop") selProp = -1;
    if (hit.kind !== "view") selView = -1;
    canvas.setPointerCapture(e.pointerId);
    switch (hit.kind) {
      case "view": {
        // A key: picked, the time marker on it, and dragged in time; the lane elsewhere: the time marker there.
        sel = null;
        selView = hit.key;
        if (hit.key < 0) {
          host.seek(Math.max(0, snap(tAt(px), e.altKey)));
          redraw();
          break;
        }
        const list = working();
        const keys = viewStepOf(list)!.keys!;
        const k = viewSorted(list)[hit.key];
        host.seek(k.at);
        host.say(`View key ${hit.key + 1} of ${keys.length}, at ${s2(k.at)}: ${lookText(k)}. Drag it in time, Delete takes it out`, true);
        drag = { kind: "view", key: keys.indexOf(keys.find((x) => x.at === k.at)!), x0: px, at0: k.at, list, before: clone(list) };
        redraw();
        break;
      }
      case "prop": {
        // A mark: picked, the time marker on it, and dragged in time; the lane elsewhere: the time marker there.
        sel = null;
        selProp = hit.index;
        if (hit.index < 0) {
          host.seek(Math.max(0, snap(tAt(px), e.altKey)));
          redraw();
          break;
        }
        const list = working();
        const m = list[hit.index] as PropMark;
        host.seek(m.at);
        host.say(`${markText(m)} at ${s2(m.at)}: drag it in time, Delete takes it out, right-click for more`, true);
        drag = { kind: "prop", index: hit.index, x0: px, at0: m.at, list, before: clone(list) };
        redraw();
        break;
      }
      case "ruler":
        if (e.shiftKey && host.setRange) {
          const t0 = Math.max(0, snap(tAt(px), e.altKey));
          drag = { kind: "range", t0 };
          host.setRange(null);
          break;
        }
        drag = { kind: "scrub" };
        canvas.style.cursor = "grabbing";
        host.seek(Math.max(0, snap(tAt(px), e.altKey)));
        break;
      case "end":
        drag = { kind: "end", before: clone(display()) };
        break;
      case "jump":
        blendAtJump(hit.t);
        break;
      case "lane": {
        sel = null;
        selLane = hit.track;
        const before = clone(display());
        drag = { kind: "lane", track: hit.track, x0: px, y0: py, moved: false, at: lanesOf(before).findIndex((l) => l.track === hit.track), before };
        redraw();
        break;
      }
      case "step":
        sel = { index: hit.index };
        redraw();
        break;
      case "shot": {
        // A key: picked, the time marker on it, and dragged in time; the lane elsewhere: the time marker there.
        sel = null;
        selShot = hit.key;
        if (hit.key < 0) {
          host.seek(Math.max(0, snap(tAt(px), e.altKey)));
          redraw();
          break;
        }
        const list = working();
        const keys = shotStep(list)!.keys;
        const at0 = shotSorted(list)[hit.key].at;
        const own = keys.findIndex((k) => k.at === at0);
        host.seek(at0);
        // The line under the view names the key picked (EDGEweb's S1 to S5 run: it kept the last Key Shot's words).
        host.say(`Camera key ${hit.key + 1} of ${keys.length}, at ${s2(at0)}: drag it in time, Delete takes it out`, true);
        drag = { kind: "shot", key: own, x0: px, at0, list, before: clone(list) };
        redraw();
        break;
      }
      case "block": {
        const list = working();
        sel = { index: hit.index };
        selLane = hit.track;
        host.picked?.();
        // The Edit tab marks the same step, and Play Block, when on, plays this block instead.
        host.selected?.(hit.index - (list.length - host.steps().length));
        followLoop();
        const s = list[hit.index] as Block;
        // A move's bone is selected in the view too, with its handles (the owner, 2026-11-26).
        if (s.step === "move") {
          const bone = "ik" in s.on ? s.on.ik : "bones" in s.on ? s.on.bones[0] : null;
          if (bone && bone !== grabbedBone) panel.grab(bone);
        }
        // A click on a move's stretch picks it, for its ease.
        if (s.step === "move" && hit.part === "body") {
          const at = tAt(px) - s.start;
          const keys = [...s.keys].sort((p, q) => p.at - q.at);
          const k = keys.findIndex((key) => key.at >= at);
          // Past the last key: the hold, lit as the other stretches are, so the click shows what it took.
          if (keys.length) sel.stretch = k < 0 ? keys.length : k;
        }
        // The blend after a move or an animation (starting where it ends, on its track) goes along with its end.
        const follower = s.step === "blend" ? -1 : list.findIndex((x, i) => i !== hit.index && isTimeline(x) && x.step === "blend" && x.track === s.track && Math.abs(x.start - endOf(s)) < 1e-3);
        const leader = easeBefore(list, s);
        drag = { kind: "block", index: hit.index, part: hit.part, x0: px, y0: py, mode: hit.part === "body" ? null : "time", orig: clone(s), list, laneAt0: laneAt(py), before: clone(list), ...(follower >= 0 ? { follower } : {}), ...(leader >= 0 ? { leader } : {}) };
        redraw();
        break;
      }
      case "key": {
        const list = working();
        sel = { index: hit.index, key: hit.key };
        selLane = hit.track;
        host.picked?.();
        const s = list[hit.index] as Extract<Block, { step: "move" }>;
        s.keys.sort((p, q) => p.at - q.at);
        host.seek(s.start + s.keys[hit.key].at);
        drag = { kind: "key", index: hit.index, key: hit.key, x0: px, orig: clone(s), list, before: clone(list) };
        redraw();
        break;
      }
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    if (!drag) {
      const hit = hitAt(px, py);
      // Empty track space takes the track (grab), as a clip's body takes the clip; on the ruler, the time marker can be
      // dragged (the owner, 2026-11-26).
      const onMarker = hit?.kind === "ruler" && Math.abs(px - x(host.now())) <= 5;
      canvas.style.cursor = !hit ? "default" : onMarker ? "grab" : hit.kind === "block" ? (hit.part === "body" ? "grab" : "ew-resize") : hit.kind === "lane" ? "grab" : hit.kind === "end" || hit.kind === "key" ? "ew-resize" : hit.kind === "jump" || (hit.kind === "other" && hit.head) ? "pointer" : "default";
      // What the pointer is over, in a tooltip: a block's clip, set and times (the owner, 2026-12-05).
      const tip = tipFor(hit);
      if (canvas.title !== tip) canvas.title = tip;
      return;
    }
    if (drag.kind === "scrub") canvas.style.cursor = "grabbing";
    if (drag.kind === "lane") {
      if (!drag.moved && Math.abs(py - drag.y0) < 4) return;
      drag.moved = true;
      canvas.style.cursor = "grabbing";
      const lanes = lanesOf(drag.before);
      const to = Math.max(0, Math.min(lanes.length - 1, laneAt(py)));
      if (to === drag.at) return;
      const list = clone(drag.before);
      selLane = reorderLane(list, drag.track, to);
      drag.at = to;
      host.setSteps(list);
      draw();
      syncChecks(lanesOf(list));
      schedule();
      return;
    }
    if (drag.kind === "scrub") return host.seek(Math.max(0, snap(tAt(px), e.altKey)));
    if (drag.kind === "range") {
      const t = Math.max(0, snap(tAt(px), e.altKey));
      host.setRange?.(Math.abs(t - drag.t0) < 1 / Fps ? null : { from: r3(Math.min(t, drag.t0)), to: r3(Math.max(t, drag.t0)) });
      return draw();
    }
    if (drag.kind === "end") {
      const list = display().filter((s) => s.step !== "end");
      const at = Math.max(1 / Fps, snap(tAt(px), e.altKey));
      host.setSteps([...list, { step: "end", at }]);
      draw();
      schedule();
      return;
    }
    if (drag.kind === "view") {
      const keys = viewStepOf(drag.list)!.keys!;
      const at = r3(Math.max(0, snap(drag.at0 + (px - drag.x0) * spp, e.altKey)));
      keys[drag.key].at = at;
      selView = [...keys].sort((a, b) => a.at - b.at).indexOf(keys[drag.key]);
      host.setSteps(clone(drag.list));
      host.seek(at);
      draw();
      return;
    }
    if (drag.kind === "prop") {
      const m = drag.list[drag.index] as PropMark;
      m.at = r3(Math.max(0, snap(drag.at0 + (px - drag.x0) * spp, e.altKey)));
      host.setSteps(clone(drag.list));
      host.seek(m.at);
      draw();
      return;
    }
    if (drag.kind === "shot") {
      const keys = shotStep(drag.list)!.keys;
      const at = r3(Math.max(0, snap(drag.at0 + (px - drag.x0) * spp, e.altKey)));
      keys[drag.key].at = at;
      selShot = [...keys].sort((a, b) => a.at - b.at).indexOf(keys[drag.key]);
      host.setSteps(clone(drag.list));
      host.seek(at);
      draw();
      return;
    }
    if (drag.kind === "key") {
      const s = drag.list[drag.index] as Extract<Block, { step: "move" }>;
      const o = drag.orig as Extract<Block, { step: "move" }>;
      const at = Math.max(0, Math.min(s.length, snap(s.start + o.keys[drag.key].at + (px - drag.x0) * spp, e.altKey) - s.start));
      s.keys[drag.key].at = r3(at);
      host.setSteps(clone(drag.list));
      host.seek(s.start + at);
      draw();
      schedule();
      return;
    }
    // A block: the first few pixels pick sideways (time) or up and down (the lane), as EDGEwave's mix does.
    if (!drag.mode) {
      const dx = Math.abs(px - drag.x0);
      const dy = Math.abs(py - drag.y0);
      if (dx < 4 && dy < 4) return;
      drag.mode = dy > dx ? "lane" : "time";
    }
    const s = drag.list[drag.index] as Block;
    const o = drag.orig;
    if (drag.mode === "lane") {
      // Only the clip moves (the owner, 2026-11-26), with its blend, and only onto a track with room at its time: no
      // track is made by a drag (Move Clip Up and Down make one).
      const lanes = lanesOf(display());
      const to = Math.max(0, Math.min(lanes.length - 1, laneAt(py)));
      const target = lanes[to]?.track;
      const fi = drag.follower;
      const follower = fi === undefined ? undefined : (drag.list[fi] as Block);
      if (target !== undefined && target !== s.track && fitsOn(drag.list, s, follower, target, [drag.index, fi ?? -1])) {
        const from = s.track;
        s.track = target;
        if (follower) follower.track = target;
        if (drag.leader !== undefined) (drag.list[drag.leader] as Block).track = target;
        keepTrack(drag.list, from);
        selLane = target;
        host.setSteps(clone(drag.list));
        draw();
        schedule();
      }
      return;
    }
    const dt = (px - drag.x0) * spp;
    const len = lengthOf(o);
    const times = timesOf(o);
    if (drag.part === "body") s.start = snap(o.start + dt, e.altKey, drag.index);
    else if (times > 1 && drag.part === "left") {
      // A repeated block's start stays: its passes would no longer be the same stretch.
      if (!repeatNoted) host.say("A repeated clip keeps its start: set Repeat to 1 to change where it starts", true);
      repeatNoted = true;
      return;
    } else if (times > 1) {
      // Its right edge sets how many times it plays, in whole passes; what comes after it moves along.
      const pass = passOf(o);
      const n = Math.max(1, Math.min(99, Math.round((o.start + len + dt - o.start) / pass)));
      const list = clone(drag.before);
      setRepeat(list, drag.index, n);
      host.setSteps(list);
      draw();
      schedule();
      return;
    } else if (drag.part === "left") {
      const start = Math.min(o.start + len - 1 / Fps, snap(o.start + dt, e.altKey, drag.index));
      const by = start - o.start;
      s.start = r3(start);
      s.length = r3(len - by);
      if (s.step === "anim") {
        const from = (o as Extract<Block, { step: "anim" }>).from ?? 0;
        (s as Extract<Block, { step: "anim" }>).from = r3(Math.max(0, from + by)) || undefined;
      }
      // A move's keys stay where they are in time.
      if (s.step === "move") s.keys = keysFrom((o as Extract<Block, { step: "move" }>).keys, by - 1e-6).map((k) => ({ ...k, at: Math.max(0, r3(k.at)) })).filter((k) => k.at <= s.length!);
    } else s.length = r3(Math.max(1 / Fps, snap(o.start + len + dt, e.altKey, drag.index) - s.start));
    // Its blend follows its end (not when only its start was dragged).
    const fi = drag.follower;
    const follower = fi === undefined ? undefined : (drag.list[fi] as Extract<Block, { step: "blend" }>);
    if (follower && drag.part !== "left") follower.start = r3(endOf(s));
    // No overlap on its lane: it stops at its neighbours.
    const moving = drag.index;
    const li = drag.leader;
    const lead = li === undefined ? undefined : (drag.list[li] as Extract<Block, { step: "blend" }>);
    const leadLength = li === undefined ? 0 : (drag.before[li] as Extract<Block, { step: "blend" }>).length;
    const others = blocksOf(drag.list).filter((b) => b.index !== moving && b.index !== fi && b.index !== li && b.s.track === s.track);
    const placeLead = () => {
      if (!lead) return;
      // Near the animation's start the ease in is as long as there is room for.
      const l = Math.max(1 / Fps, Math.min(leadLength, s.start));
      lead.length = r3(l);
      lead.start = r3(Math.max(0, s.start - l));
    };
    if (lead && s.start < 1 / Fps) {
      if (drag.part === "left") s.length = r3(lengthOf(s) - (1 / Fps - s.start));
      s.start = r3(1 / Fps);
      if (follower && drag.part !== "left") follower.start = r3(endOf(s));
    }
    placeLead();
    const overlaps = (x: Block) => others.some((b) => b.s.start < endOf(x) - 1e-6 && endOf(b.s) > x.start + 1e-6);
    const clash = overlaps(s) || (!!follower && overlaps(follower)) || (!!lead && overlaps(lead));
    if (clash) {
      Object.assign(s, clone(prevOk.get(drag.index) ?? o));
      if (follower) follower.start = r3(endOf(s));
      placeLead();
    } else prevOk.set(drag.index, clone(s));
    host.setSteps(clone(drag.list));
    draw();
    schedule();
  });
  const prevOk = new Map<number, Block>();
  const endDrag = (e?: PointerEvent) => {
    // A click on empty track space, not dragged: the time marker goes there.
    if (drag?.kind === "lane" && !drag.moved && e) host.seek(Math.max(0, snap(tAt(drag.x0), e.altKey)));
    if (drag?.kind === "lane" || drag?.kind === "scrub") canvas.style.cursor = "grab";
    if (drag?.kind === "shot") {
      const at = shotStep(drag.list)?.keys[drag.key]?.at;
      if (at !== undefined && Math.abs(at - drag.at0) > 1e-6) host.say(`Shot key moved to ${s2(at)}`, true);
    }
    if (drag?.kind === "view") {
      const at = viewStepOf(drag.list)?.keys?.[drag.key]?.at;
      if (at !== undefined && Math.abs(at - drag.at0) > 1e-6) host.say(`View key moved to ${s2(at)}`, true);
    }
    if (drag?.kind === "prop") {
      const m = drag.list[drag.index] as PropMark | undefined;
      if (m && Math.abs(m.at - drag.at0) > 1e-6) host.say(`${markText(m)} moved to ${s2(m.at)}`, true);
    }
    // One Undo for the whole drag: the list from before it.
    if (drag && drag.kind !== "scrub" && drag.kind !== "range" && JSON.stringify(drag.before) !== JSON.stringify(display())) {
      history.push(drag.before);
      if (history.length > 100) history.shift();
      future.length = 0;
      schedule();
    }
    drag = null;
    prevOk.clear();
    redraw();
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("dblclick", (e) => {
    const r = canvas.getBoundingClientRect();
    const hit = hitAt(e.clientX - r.left, e.clientY - r.top);
    // A double click on the end marker gives the end back to the last block.
    if (hit?.kind === "end") commit(display().filter((s) => s.step !== "end"));
  });
  canvas.addEventListener(
    "wheel",
    (e) => {
      // Up and down scroll the tracks when they do not all show (the owner, 2026-11-26: tracks fell out of view);
      // Shift, or a sideways wheel, scrolls time; Ctrl zooms. With every track in view, the wheel scrolls time as before.
      const overflows = lanesBox.scrollHeight > lanesBox.clientHeight + 1;
      if (!e.ctrlKey && !e.shiftKey && overflows && Math.abs(e.deltaY) > Math.abs(e.deltaX)) return;
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const at = tAt(e.clientX - r.left);
      if (e.ctrlKey) {
        spp = Math.min(1, Math.max(0.0005, spp * (e.deltaY > 0 ? 1.2 : 1 / 1.2)));
        left = Math.max(0, at - (e.clientX - r.left) * spp);
      } else left = Math.max(0, left + (e.deltaY + e.deltaX) * spp);
      byHand = true;
      redraw();
    },
    { passive: false },
  );
  // The ruler follows the scroll.
  lanesBox.addEventListener("scroll", () => draw());

  // ---- the height: the grip above the timeline, kept for the window ----
  let heightDrag: { y: number; h: number } | null = null;
  const HeightKey = "redcode.timelineHeight";
  try {
    const h = Number(localStorage.getItem(HeightKey));
    if (h > 60) lanesBox.style.height = `${h}px`;
  } catch {
    // No storage: the default height.
  }
  grip.addEventListener("pointerdown", (e) => {
    heightDrag = { y: e.clientY, h: lanesBox.offsetHeight };
    grip.setPointerCapture(e.pointerId);
  });
  grip.addEventListener("pointermove", (e) => {
    if (!heightDrag) return;
    const h = Math.max(60, Math.min(600, heightDrag.h - (e.clientY - heightDrag.y)));
    lanesBox.style.height = `${h}px`;
  });
  grip.addEventListener("pointerup", () => {
    heightDrag = null;
    try {
      localStorage.setItem(HeightKey, String(lanesBox.offsetHeight));
    } catch {
      // Not kept.
    }
  });
  const observer = new ResizeObserver(() => {
    // Hidden: there is nothing to fit to.
    if (!lanesBox.offsetWidth) return;
    if (fitted && !byHand) fit();
    redraw();
  });
  observer.observe(lanesBox);

  // ---- the keys ----
  const key = (e: KeyboardEvent): boolean => {
    const t = e.target as HTMLElement | null;
    const ctrl = e.ctrlKey || e.metaKey;
    // Sliders and checkboxes take no letters, so the keys still work after one was used (the time's, a track's). A list
    // takes letters, but not Ctrl+Z.
    if (t?.closest('input:not([type="range"], [type="checkbox"], [type="radio"]), textarea') || (t?.closest("select") && !ctrl)) return false;
    // Not VS Code's too: its own Undo would take back the tree's last edit, out of sight (EDGEweb, 2026-12-28).
    const run = (fn: () => void) => {
      e.preventDefault();
      e.stopPropagation();
      fn();
      return true;
    };
    if (ctrl && e.key.toLowerCase() === "z") return run(e.shiftKey ? redoStep : undoStep);
    if (ctrl && e.key.toLowerCase() === "y") return run(redoStep);
    if (!ctrl && !e.altKey && !e.shiftKey && !e.repeat && e.key.toLowerCase() === "h") return run(() => fold(!folded));
    // With the tracks hidden, no key changes a block that cannot be seen; the grabbed bone's two still work.
    if (folded && !(grabbedBone && /^[we]$/i.test(e.key))) return false;
    if (ctrl && e.key.toLowerCase() === "c") return run(copy);
    if (ctrl && e.key.toLowerCase() === "v") return run(paste);
    if (ctrl || e.altKey) return false;
    // Delete: the selected key, else the selected block, else the selected track (a click on an empty part of its lane).
    if (e.key === "Delete" || e.key === "Backspace") return run(() => (selView >= 0 && !sel ? deleteViewKey(selView) : selProp >= 0 && !sel ? deletePropMark(selProp) : selShot >= 0 && !sel ? deleteShotKey(selShot) : sel?.key !== undefined ? deleteKey() : sel ? deleteSelected() : selLane !== null ? deleteTrack(selLane) : undefined));
    if (e.key.toLowerCase() === "s") return run(split);
    if (e.key === "[" || e.key === "]") return run(() => toBoundary(e.key === "]" ? 1 : -1));
    if (e.key.toLowerCase() === "b") return run(playBlock);
    if ((e.key.toLowerCase() === "i" || e.key.toLowerCase() === "o") && host.markRange) return run(() => host.markRange!(e.key.toLowerCase() === "i" ? "in" : "out"));
    if (e.key.toLowerCase() === "w" && grabbedBone) return run(() => setGrabMode("move"));
    if (e.key.toLowerCase() === "e" && grabbedBone) return run(() => setGrabMode("turn"));
    if (e.key === "Escape" && grabbedBone) return run(() => panel.grab(null));
    return false;
  };
  canvas.addEventListener("keydown", (e) => {
    if (key(e)) return;
    if (e.code === "Space") {
      e.preventDefault();
      host.togglePlay();
    }
  });

  // ---- grabbing a bone in the view (TL4) ----
  /** The move a drag keys: the selected one, else one under the time marker that drives the bone, else a new one. */
  let grabTarget: { index: number; list: EditStep[]; before: EditStep[] } | null = null;
  const drives = (s: Block, bone: string) =>
    s.step === "move" && !("camera" in s.on) && ("ik" in s.on ? s.on.ik === bone : "bones" in s.on ? s.on.bones.includes(bone) : (profile?.groups[s.on.group] ?? []).includes(bone));
  const covers = (s: Block, t: number) => t >= s.start - 1e-6 && t <= endOf(s) + 1e-6;
  const findMove = (list: EditStep[], bone: string, t: number, forGrab = false): number => {
    // A hand's or a foot's own drag keys its arm's or leg's end, which only a move by IK holds; and a drag says where the
    // bone is, not a change on top, so a move set to Add is left alone.
    const chain = !!profile?.chains[bone];
    const takes = (s: Block) => drives(s, bone) && covers(s, t) && !(s.step === "move" && s.mode === "add") && (!forGrab || !chain || (s.step === "move" && "ik" in s.on));
    const chosen = sel ? list[sel.index] : undefined;
    if (chosen && isBlock(chosen) && takes(chosen)) return sel!.index;
    const lanes = lanesOf(list).map((l) => l.track);
    const hit = blocksOf(list)
      .filter((b) => takes(b.s))
      .sort((a, b) => lanes.indexOf(a.s.track) - lanes.indexOf(b.s.track))[0];
    return hit ? hit.index : -1;
  };
  const panel: TimelinePanel = {
    box,
    remember: () => {
      if (base) remember();
    },
    changed: () => {
      redraw();
      schedule();
    },
    tick: () => {
      keepLoop();
      draw();
    },
    select: (stepIndex) => {
      const list = display();
      const at = stepIndex + (list.length - host.steps().length);
      const s = list[at];
      if (!s || !isBlock(s)) {
        if (sel) {
          sel = null;
          redraw();
        }
        return;
      }
      sel = { index: at };
      selLane = s.track;
      followLoop();
      bringIntoView(s.start, endOf(s));
      redraw();
    },
    profile: () => profile,
    isChain: (bone) => !!profile?.chains[bone],
    canMove: (bone) => canMove(bone),
    setGrabMode: (mode) => setGrabMode(mode),
    addClipRoom: (bone) => {
      const p = clipPlan(bone);
      return p.ok ? { ok: true } : p;
    },
    addClip: (bone) => {
      const p = clipPlan(bone);
      if (!p.ok) return host.say(p.why);
      const list = working();
      const on = profile?.chains[bone] ? { ik: bone } : { bones: [bone] };
      if (p.blend >= 1 / Fps) list.push({ step: "blend", track: p.track, start: r3(p.t + p.length), length: p.blend, ease: "smooth" });
      addAt(list, { step: "move", track: p.track, start: p.t, length: p.length, on, keys: [] });
      commit(list);
      if (grabbedBone !== bone) panel.grab(bone);
      showStatus();
    },
    addAnimation: (src) => addAnim(src),
    selectedBlock,
    pasteBlock,
    pastePose,
    pasteMotion,
    onDraw: (cb) => {
      drawListeners.push(cb);
    },
    // The selected block's On list offers the chosen bones; an open Add form keeps the choice it was opened with.
    chosenChanged: () => showBar(),
    poseStart: (bones) => {
      if (!bones.length) return;
      const before = clone(display());
      const list = clone(before);
      const t = snapFrame(host.now());
      // A move at the time marker that already turns every one of these bones, else a new one.
      let index = findMove(list, bones[0], t);
      const found = index >= 0 ? list[index] : undefined;
      if (!found || found.step !== "move" || !("bones" in found.on) || !bones.every((b) => (found.on as { bones: string[] }).bones.includes(b))) index = newBonesMove(list, bones, t);
      sel = { index };
      poseTarget = { index, list, before };
    },
    poseSet: (turns) => {
      if (!poseTarget) return;
      const m = poseTarget.list[poseTarget.index] as Extract<Block, { step: "move" }>;
      if (!("bones" in m.on)) return;
      const on = m.on;
      const at = r3(Math.max(0, Math.min(m.length, snapFrame(host.now()) - m.start)));
      m.keys.sort((p, q) => p.at - q.at);
      let k = m.keys.findIndex((x) => Math.abs(x.at - at) < 0.5 / Fps);
      if (k < 0) {
        const key: MoveKey = { at };
        m.keys.push(key);
        m.keys.sort((p, q) => p.at - q.at);
        k = m.keys.indexOf(key);
        if (Array.isArray(m.ease)) m.ease.splice(k, 0, "smooth");
      }
      const key = m.keys[k];
      for (const [bone, turn] of Object.entries(turns)) {
        if (!on.bones.includes(bone)) on.bones.push(bone);
        if (bone === on.bones[0]) key.turn = r4(turn);
        else {
          key.bones = key.bones ?? {};
          key.bones[bone] = { ...(key.bones[bone] ?? {}), turn: r4(turn) };
        }
      }
      sel = { index: poseTarget.index, key: k };
      host.setSteps(clone(poseTarget.list));
      redraw();
      schedule();
    },
    poseEnd: () => {
      if (!poseTarget) return;
      if (JSON.stringify(poseTarget.list) !== JSON.stringify(poseTarget.before)) {
        history.push(poseTarget.before);
        future.length = 0;
      }
      poseTarget = null;
      redraw();
      showStatus();
    },
    grab: (bone) => {
      grabbedBone = bone;
      if (bone) grabMode = profile?.chains[bone] ? "move" : "turn";
      host.grabbed(bone, grabMode);
      showBar();
      showStatus();
    },
    grabStart: (exact = false, onSelf = false) => {
      if (!grabbedBone) return;
      const before = clone(display());
      const list = clone(before);
      const t = snapFrame(host.now());
      let index = findMove(list, grabbedBone, t, true);
      // Under a clip that moves the same arm or leg, its key would not show: a new one goes above, unless the modder
      // selected this one to drag.
      if (index >= 0 && (exact || sel?.index !== index) && (list[index] as Block).track < coverOf(list, t, t + 1 / Fps, grabbedBone)) index = -1;
      if (index < 0) {
        index = newMove(list, grabbedBone, t);
        // A position given in numbers is a spot in the room: the hand stays on it when the hips are moved closer after.
        if (exact && !onSelf && profile?.chains[grabbedBone]) (list[index] as Extract<Block, { step: "move" }>).space = "scene";
      }
      // The elbow keeps clear of the body from here on, on an arm move made before that too.
      const move = list[index] as Extract<Block, { step: "move" }>;
      if ("ik" in move.on && move.on.ik.endsWith("Hand")) move.elbow = "clear";
      sel = { index };
      grabTarget = { index, list, before };
    },
    staysPut: () => {
      const s = sel ? display()[sel.index] : undefined;
      return !!s && "space" in s && s.space === "scene";
    },
    grabMove: (value) => {
      if (!grabTarget || !grabbedBone) return;
      const m = grabTarget.list[grabTarget.index] as Extract<Block, { step: "move" }>;
      const at = r3(Math.max(0, Math.min(m.length, snapFrame(host.now()) - m.start)));
      const main = "ik" in m.on ? m.on.ik : "bones" in m.on ? m.on.bones[0] : grabbedBone;
      m.keys.sort((p, q) => p.at - q.at);
      let k = m.keys.findIndex((x) => Math.abs(x.at - at) < 0.5 / Fps);
      if (k < 0) {
        const key: MoveKey = { at };
        m.keys.push(key);
        m.keys.sort((p, q) => p.at - q.at);
        k = m.keys.indexOf(key);
        if (Array.isArray(m.ease)) m.ease.splice(k, 0, "smooth");
      }
      const key = m.keys[k];
      const v = m.space === "scene" ? value.scene ?? {} : value;
      const put = (into: { place?: MoveKey["place"]; turn?: MoveKey["turn"] }) => {
        if (v.place) into.place = r4(v.place);
        if (v.turn) into.turn = r4(v.turn);
      };
      if (grabbedBone === main) put(key);
      else {
        key.bones = key.bones ?? {};
        put((key.bones[grabbedBone] = key.bones[grabbedBone] ?? {}));
        if ("bones" in m.on && !m.on.bones.includes(grabbedBone)) m.on.bones.push(grabbedBone);
      }
      sel = { index: grabTarget.index, key: k };
      host.setSteps(clone(grabTarget.list));
      redraw();
      schedule();
    },
    grabEnd: () => {
      if (!grabTarget) return;
      if (JSON.stringify(grabTarget.list) !== JSON.stringify(grabTarget.before)) {
        history.push(grabTarget.before);
        future.length = 0;
      }
      grabTarget = null;
      redraw();
      showStatus();
    },
    holdHere: (value) => {
      const bone = grabbedBone;
      if (!bone || !canMove(bone)) return;
      const chain = !!profile?.chains[bone];
      const v = chain ? value.scene : value;
      if (!v?.place || !v.turn) return;
      const list = working();
      const t = r3(Math.max(0, snapFrame(host.now())));
      // A second, with half a second of blend after it, cut to what is left of the animation.
      const room = clipEnd(list) - t;
      if (room < 4 / Fps) return host.say("The animation ends here: move the time marker earlier, then Hold Here");
      const blend = r3(Math.min(0.5, room / 3));
      const length = r3(Math.min(1, room - blend));
      const track = freeTrack(list, t, t + length + blend, undefined, coverOf(list, t, t + length + blend, bone));
      list.push({ step: "blend", track, start: r3(t + length), length: blend, ease: "smooth" });
      addAt(list, { step: "move", track, start: t, length, on: chain ? { ik: bone } : { bones: [bone] }, ...(chain ? { space: "scene" as const } : {}), ...(chain && bone.endsWith("Hand") ? { elbow: "clear" as const } : {}), keys: [{ at: 0, place: r4(v.place), turn: r4(v.turn) }] });
      commit(list);
      host.say(`${bone} stays here from ${s2(t)} to ${s2(t + length)}: drag the right edge of its clip on ${trackName(track)} to hold it longer`, true);
    },
    key,
    props: () => propMarks(display()).map((m) => m.s),
    viewStep: () => viewStepOf(display()),
    keyCamera: (look) => {
      const list = working();
      const track = ensureCameraTrack(list);
      const now = r3(Math.max(0, snapFrame(host.now())));
      const on = blocksOf(list).filter((b) => b.s.track === track && b.s.step === "move" && b.s.start <= now + 1e-6);
      let index = on.find((b) => endOf(b.s) > now + 1e-6)?.index;
      // On the clip's last frame, or the frame a frozen clip holds, the block that ends there still plays: the key is its.
      const stop = Math.min(clipEnd(list), loopOf(list)?.e ?? Infinity);
      if (index === undefined && now >= stop - 0.5 / Fps) index = on.find((b) => endOf(b.s) >= now - 0.5 / Fps)?.index;
      const grown = index === undefined;
      if (index === undefined) index = growLook(list, track, now);
      const fresh = index === undefined;
      if (index === undefined) {
        list.push({ step: "move", track, start: now, length: cameraRoom(list, track, now), on: { camera: true }, keys: [] });
        index = list.length - 1;
      }
      const m = list[index] as Extract<Block, { step: "move" }>;
      const at = r3(Math.min(now - m.start, m.length));
      const r1 = (x?: number) => Math.round((x ?? 0) * 10) / 10;
      const r2 = (x?: number) => Math.round((x ?? 0) * 100) / 100;
      const turn = { yaw: r1(look.yaw), pitch: r1(look.pitch), ...(look.roll ? { roll: r1(look.roll) } : {}) };
      const place = { right: r2(look.right), up: r2(look.up), forward: r2(look.forward) };
      const key = { at, turn, ...(place.right || place.up || place.forward ? { place } : {}) };
      m.keys = [...m.keys.filter((k) => Math.abs(k.at - at) >= 1 / Fps - 1e-6), key].sort((a, b) => a.at - b.at);
      if (fresh) easeIn(list, m);
      // Only a clip made or grown by this key: an ease the modder took off a clip stays off.
      if (fresh || (grown && !easedOut(list, m))) easeOut(list, m, fresh);
      sel = { index: list.indexOf(m), key: m.keys.indexOf(key) };
      selLane = track;
      commit(list);
      const moved = place.forward ? `, ${Math.abs(place.forward).toFixed(2)} m ${place.forward > 0 ? "closer" : "back"}` : "";
      host.say(`Camera key at ${s2(now)}: ${lookText(turn)}${moved} (${m.keys.length} in this clip)`, true);
    },
    cameraSteps: () => {
      const list = display();
      const track = cameraTrackOf(list);
      if (track === undefined) return null;
      const steps = list.filter((s) => (s.step === "track" && s.track === track) || (isBlock(s) && s.track === track));
      return steps.some((s) => s.step === "move") ? steps : null;
    },
    upgradeView: () => {
      const list = working();
      const v = viewStepOf(list);
      if (!v || cameraTrackOf(list) !== undefined) return false;
      const track = ensureCameraTrack(list);
      const keys = (v.keys ?? []).map((k) => ({ at: k.at, turn: { yaw: k.yaw ?? 0, pitch: k.pitch ?? 0, ...(k.roll ? { roll: k.roll } : {}) } }));
      list.push({ step: "move", track, start: 0, length: r3(clipEnd(list)), on: { camera: true }, keys, ...(v.follow ? { follow: { amount: 1 } } : {}) });
      commit(list.filter((s) => s.step !== "view"));
      host.say("V's view keys are now a clip on the Camera track", true);
      return true;
    },
    setViewFollow,
    keyView: (look) => {
      const list = working();
      const at = r3(Math.max(0, host.now()));
      let v = viewStepOf(list);
      if (!v) {
        v = { step: "view" };
        list.push(v);
      }
      const r1 = (x: number) => Math.round(x * 10) / 10;
      const key = { at, yaw: r1(look.yaw), pitch: r1(look.pitch), ...(look.roll ? { roll: r1(look.roll) } : {}) };
      v.keys = [...(v.keys ?? []).filter((k) => Math.abs(k.at - at) >= 1 / Fps - 1e-6), key].sort((a, b) => a.at - b.at);
      selView = v.keys.findIndex((k) => k.at === at);
      commit(list);
      host.say(`View key at ${s2(at)}: ${lookText(key)} (${v.keys.length} in all). Eyes eases between them`, true);
    },
    shotKeys: () => shotSorted(display()),
    keyShot: (camera) => {
      const list = working();
      const at = r3(snapFrame(host.now()));
      let shot = shotStep(list);
      if (!shot) {
        shot = { step: "shot", keys: [] };
        list.push(shot);
      }
      // One key a frame: a key within a frame of the marker is replaced.
      shot.keys = [...shot.keys.filter((k) => Math.abs(k.at - at) >= 1 / Fps - 1e-6), { at, ...camera }].sort((a, b) => a.at - b.at);
      selShot = shot.keys.findIndex((k) => k.at === at);
      commit(list);
      host.say(`Camera key at ${s2(at)} (${shot.keys.length} in all): the Action view moves between them`, true);
    },
    shotGlides: () => {
      const sh = shotStep(display());
      return { glideIn: sh?.glideIn ?? ActionCameraDefaults.glideIn, glideOut: sh?.glideOut ?? ActionCameraDefaults.glideOut };
    },
    showShotLane: (on) => {
      if (shotLaneWanted === on) return;
      shotLaneWanted = on;
      redraw();
    },
    dispose: () => {
      observer.disconnect();
      closeMenu();
    },
  };
  redraw();
  return panel;
}
