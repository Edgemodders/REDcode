// The handles on a tool's items (REDcode issue #35, docs/design/sector-plugins.md, P3): three.js's own, on a stand-in
// where the picked item stands. A drag moves, turns or scales every item it was given, drawn as it goes; the caller
// hears the start, each step, the end, or that Esc took it back. Ctrl goes in steps. What an item becomes is worked
// out in the game's axes by dragged() in overlayItems.ts.

import * as THREE from "three";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { dragged, gamePoint, gameTurn, overlayItemOf, poseOf, tilts, toView, turnToView, type HandleDrag, type HandleMode, type ItemPose, type OverlayItem } from "./overlayItems";

export interface HandledItem {
  overlay: string;
  item: OverlayItem;
}

export interface HandleEvent {
  phase: "start" | "step" | "end" | "cancel";
  mode: HandleMode;
  /** As they stand now; on cancel, as they were. */
  items: HandledItem[];
  /** What the drag did, for a line of words. */
  drag: HandleDrag;
}

export interface Handles {
  /** Handles on an item, by its id in the view, that take these along (the item's own among them or not); null for none. */
  show(id: string | null, mode?: HandleMode, along?: string[]): void;
  readonly mode: HandleMode;
  /** A drag is under way. */
  readonly dragging: boolean;
  /** Ends a drag and puts its items back; false when there is none. */
  cancel(): boolean;
  onChange(cb: (e: HandleEvent) => void): () => void;
}

export interface HandlesHost {
  canvas: HTMLCanvasElement;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  item(id: string): OverlayItem | undefined;
  /** Draws items anew where they stand now. */
  draw(items: HandledItem[]): void;
  /** The camera's own mouse, held off while a handle has the pointer. */
  orbit(on: boolean): void;
}

const Step = { move: 0.25, turn: 15, scale: 0.1 };
const Least = 0.01;
/** The mouse's travel, in pixels, that makes a thing twice as large. */
const Double = 80;

/** What a change puts on an item while it is dragged: all but where it stands, which the drag has. */
const placeKeys = ["position", "yaw", "pitch", "roll", "rotation", "size", "scale", "outline", "height"] as const;

const noRoll = (item: OverlayItem): item is Extract<OverlayItem, { kind: "frustum" }> => item.kind === "frustum" && item.roll === undefined;

export function createHandles(o: HandlesHost): Handles & {
  /** The pointer is on a handle, or drags one: a press there is the handles', not the view's. */
  readonly over: boolean;
  /** The item the handles stand on, while they show. */
  readonly on: string | null;
  /** An overlay changed: the handles go where their item is now, or away with it. */
  changed(): void;
  /** An item set while it is dragged: as given, standing where the drag has it. The same item when none has it. */
  held(id: string, item: OverlayItem): OverlayItem;
  hide(on: boolean): void;
  dispose(): void;
} {
  let controls: TransformControls | undefined;
  const grip = new THREE.Object3D();
  let id: string | null = null;
  let along: string[] = [];
  let mode: HandleMode = "move";
  let hidden = false;
  let attached = false;
  let drag: { from: ItemPose; start: Map<string, OverlayItem>; last: HandleDrag; told: boolean } | null = null;
  /** Where the mouse was pressed; a press that hardly moves is no drag. */
  let pressed: { x: number; y: number } | null = null;
  /** Where the mouse was pressed and where it is, and whether Ctrl is down. */
  let mouse = { from: { x: 0, y: 0 }, x: 0, y: 0, ctrl: false };
  /** Which way on the screen, right and down, makes a thing larger by the handle that was pressed. */
  let grows = { x: 1, y: -1 };
  const listeners = new Set<(e: HandleEvent) => void>();

  /** How the handles were turned when a drag began: an item turns by what they turned since. */
  const was = new THREE.Quaternion();
  const poseNow = (from: ItemPose): ItemPose => {
    const by = grip.quaternion.clone().multiply(was.clone().invert());
    return { position: gamePoint(grip.position.toArray()), turn: gameTurn(by.multiply(new THREE.Quaternion(...turnToView(from.turn))).toArray()) };
  };
  const sit = (item: OverlayItem) => {
    // A camera without a roll turns about the way up, whatever its pitch: a pan stays a pan.
    const at = poseOf(noRoll(item) ? { ...item, pitch: 0 } : item);
    grip.position.set(...toView(at.position));
    grip.quaternion.set(...turnToView(at.turn)).normalize();
    was.copy(grip.quaternion);
    grip.scale.set(1, 1, 1);
    grip.updateMatrixWorld();
  };
  /** The dragged items, those its tool has not taken out meanwhile. */
  const itemsAs = (as: (item: OverlayItem) => OverlayItem): HandledItem[] =>
    [...drag!.start].filter(([uid]) => o.item(uid)).map(([uid, item]) => ({ overlay: overlayItemOf(uid)!.overlay, item: as(item) }));
  const itemsNow = () => itemsAs((item) => dragged(item, drag!.last));
  const itemsBefore = () => itemsAs((item) => item);
  const tell = (phase: HandleEvent["phase"], items: HandledItem[], last: HandleDrag) => {
    const e: HandleEvent = { phase, mode: last.mode, items, drag: last };
    for (const l of [...listeners]) l(e);
  };
  const onScreen = (p: THREE.Vector3) => {
    const r = o.canvas.getBoundingClientRect();
    const v = p.clone().project(o.camera);
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  };
  /** Along an arm, on the side that was pressed; off the middle for two arms; right and up for the middle. */
  const growsBy = (axis: string | null) => {
    if (!axis || axis.length === 3) return { x: Math.SQRT1_2, y: -Math.SQRT1_2 };
    const middle = onScreen(grip.position);
    const press = { x: mouse.from.x - middle.x, y: mouse.from.y - middle.y };
    let to = press;
    if (axis.length === 1) {
      const arm = new THREE.Vector3(axis === "X" ? 1 : 0, axis === "Y" ? 1 : 0, axis === "Z" ? 1 : 0).applyQuaternion(grip.quaternion);
      const tip = onScreen(grip.position.clone().addScaledVector(arm, grip.position.distanceTo(o.camera.position) * 0.05));
      to = { x: tip.x - middle.x, y: tip.y - middle.y };
      if (to.x * press.x + to.y * press.y < 0) to = { x: -to.x, y: -to.y };
    }
    const far = Math.hypot(to.x, to.y);
    return far < 1 ? { x: Math.SQRT1_2, y: -Math.SQRT1_2 } : { x: to.x / far, y: to.y / far };
  };
  const begin = () => {
    const item = id ? o.item(id) : undefined;
    if (!id || !item) return;
    grows = growsBy(controls?.axis ?? null);
    const from = poseOf(item);
    const start = new Map([[id, item]]);
    for (const uid of along) {
      const other = o.item(uid);
      if (other?.handles?.includes(mode)) start.set(uid, other);
    }
    drag = { from, start, last: { mode, from, to: from, scale: { x: 1, y: 1, z: 1 } }, told: false };
  };
  const step = () => {
    if (!drag || (!drag.told && pressed)) return;
    if (!drag.told) {
      drag.told = true;
      tell("start", itemsBefore(), drag.last);
    }
    // The view's X, Y and Z are the game's X, Z and Y. Never through nothing and out the other side.
    const s = grip.scale;
    // By how far the mouse went: three.js divides by how far off the middle it was pressed, and turns things inside out.
    if (mode === "scale") {
      const by = (mouse.x - mouse.from.x) * grows.x + (mouse.y - mouse.from.y) * grows.y;
      const f = 2 ** (by / Double);
      const to = mouse.ctrl ? Math.max(Step.scale, Math.round(f / Step.scale) * Step.scale) : f;
      const has = (a: string) => (controls?.axis?.includes(a) ? to : 1);
      s.set(has("X"), has("Y"), has("Z"));
    }
    const at = (v: number) => Math.max(Least, v);
    drag.last = { mode, from: drag.from, to: mode === "scale" ? drag.from : poseNow(drag.from), scale: { x: at(s.x), y: at(s.z), z: at(s.y) } };
    const items = itemsNow();
    o.draw(items);
    tell("step", items, drag.last);
  };
  const end = (keep: boolean) => {
    if (!drag) return;
    const items = keep ? itemsNow() : itemsBefore();
    const { last, told } = drag;
    drag = null;
    if (!keep && told) o.draw(items);
    const item = id ? o.item(id) : undefined;
    if (item) sit(item);
    if (told) tell(keep ? "end" : "cancel", items, last);
  };
  const cancel = () => {
    if (!drag || !controls) return false;
    end(false);
    controls.dragging = false;
    controls.axis = null;
    return true;
  };

  const attach = () => {
    const item = id && !hidden ? o.item(id) : undefined;
    if (!item) {
      if (drag) end(false);
      if (attached && controls) {
        controls.dragging = false;
        controls.detach();
        controls.disconnect();
        // three.js gives the canvas its touch scrolling back; the view turns with it.
        o.canvas.style.touchAction = "none";
        o.scene.remove(grip, controls.getHelper());
        o.orbit(true);
      }
      attached = false;
      return;
    }
    if (!controls) {
      controls = new TransformControls(o.camera, o.canvas);
      controls.disconnect();
      controls.setSize(0.9);
      // Up is the game's Z, blue, and its Y green: three.js's own up is Y.
      const paints = new Set<THREE.MeshBasicMaterial>();
      controls.getHelper().traverse((x) => {
        const m = (x as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
        if (m?.color) paints.add(m);
      });
      for (const m of paints) {
        const hex = m.color.getHex();
        if (hex === 0x00ff00) m.color.setHex(0x3b7cff);
        else if (hex === 0x0000ff) m.color.setHex(0x33dd55);
      }
      controls.addEventListener("dragging-changed", (e) => {
        o.orbit(!e.value);
        if (e.value) begin();
        else end(true);
      });
      controls.addEventListener("objectChange", step);
    }
    if (!attached) {
      o.scene.add(grip, controls.getHelper());
      controls.connect();
      attached = true;
    }
    sit(item);
    controls.attach(grip);
    controls.setMode(mode === "move" ? "translate" : mode === "turn" ? "rotate" : "scale");
    controls.setSpace(mode === "move" ? "world" : "local");
    // One that stands level turns about the way up only; a camera with no roll of its own is not given one.
    const level = mode === "turn" && !tilts(item);
    controls.showX = !level;
    controls.showY = true;
    controls.showZ = !level && !(mode === "turn" && noRoll(item));
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Control" && controls) snap(e.type === "keydown");
  };
  const snap = (on: boolean) => {
    if (!controls) return;
    controls.setTranslationSnap(on ? Step.move : null);
    controls.setRotationSnap(on ? THREE.MathUtils.degToRad(Step.turn) : null);
  };
  // Ctrl pressed or let go while another window had the keyboard shows in the next move of the mouse.
  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    snap(e.ctrlKey);
    mouse = { ...mouse, x: e.clientX, y: e.clientY, ctrl: e.ctrlKey };
    if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) >= 3) pressed = null;
  };
  const onDown = (e: PointerEvent) => {
    pressed = { x: e.clientX, y: e.clientY };
    mouse = { from: pressed, x: e.clientX, y: e.clientY, ctrl: e.ctrlKey };
  };
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKey);
  o.canvas.addEventListener("pointermove", onMove, { capture: true });
  o.canvas.addEventListener("pointerdown", onDown, { capture: true });
  const onLost = () => {
    // The pointer went away in the middle of a drag (another window came up): what it did stays.
    if (!drag || !controls) return;
    controls.dragging = false;
    controls.axis = null;
  };
  o.canvas.addEventListener("pointercancel", onLost);

  return {
    show(next, how = mode, others = []) {
      if (next === id && how === mode && attached === (next !== null && !hidden)) {
        along = others;
        return;
      }
      cancel();
      id = next;
      mode = how;
      along = others;
      attach();
    },
    get mode() {
      return mode;
    },
    get dragging() {
      return !!drag;
    },
    get over() {
      return attached && !!controls && (controls.dragging || controls.axis !== null);
    },
    get on() {
      return attached ? id : null;
    },
    cancel,
    changed() {
      if (!id) return;
      const item = o.item(id);
      if (!item) {
        id = null;
        attach();
      } else if (!drag) attach();
    },
    held(uid, item) {
      const start = drag?.start.get(uid);
      if (!start) return item;
      if (start.kind !== item.kind) {
        drag!.start.delete(uid);
        return item;
      }
      const kept = { ...item } as Record<string, unknown>;
      for (const k of placeKeys) {
        delete kept[k];
        const was = (start as unknown as Record<string, unknown>)[k];
        if (was !== undefined) kept[k] = was;
      }
      drag!.start.set(uid, kept as unknown as OverlayItem);
      return dragged(kept as unknown as OverlayItem, drag!.last);
    },
    hide(on) {
      if (on === hidden) return;
      hidden = on;
      attach();
    },
    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    dispose() {
      listeners.clear();
      id = null;
      attach();
      controls?.dispose();
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      o.canvas.removeEventListener("pointermove", onMove, { capture: true });
      o.canvas.removeEventListener("pointerdown", onDown, { capture: true });
      o.canvas.removeEventListener("pointercancel", onLost);
    },
  };
}
