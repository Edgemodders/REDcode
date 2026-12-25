// Two or four views at once in the animation view (V2, the owner, 2026-12-24; docs/design/animation-timeline.md, More
// than one view). The main view stays as it is: posing, aiming and keying happen there. The others show the same moment
// from cameras of their own, drawn by the main view's renderer first and copied into their panes, so nothing is loaded
// twice and an edit not applied yet shows in all of them.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { el } from "./viewerKit";

/** The main view's own kinds; a pane has these and the three fixed sides. */
export type MainKind = "orbit" | "eyes" | "shot";
export type PaneKind = MainKind | "front" | "side" | "top";

/** A pane as it was left: its kind, and for one the modder turns or slides, where its camera stands. */
export interface PaneState {
  kind: PaneKind;
  camera?: number[];
  target?: number[];
  zoom?: number;
}

export interface ViewsHost {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  /** The main view's element, moved into the grid with the panes. */
  stage: HTMLElement;
  /** The kinds this animation has: Eyes on V's skeletons, Action with a timeline. */
  kinds(): MainKind[];
  main: {
    kind(): MainKind;
    set(kind: MainKind): void;
    /** The orbit camera, kept aside or not. */
    camera(): { position: number[]; target: number[]; fov: number };
    setCamera(position: number[], target: number[]): void;
  };
  /** What a view is fitted to. */
  bounds(): { centre: THREE.Vector3; radius: number };
  /** Draws through V's eyes or the Action Camera into the renderer; false: there is no such camera at this moment. */
  drawOwn(kind: "eyes" | "shot", camera: THREE.PerspectiveCamera, frame: HTMLElement): boolean;
  /** Draws a view from outside, V's head on and her eye camera shown. */
  drawOutside(camera: THREE.Camera): void;
}

export interface Views {
  /** The grid the main view and the panes are in. */
  box: HTMLElement;
  /** 1 View, 2 Views, 4 Views: for the bar. */
  pick: HTMLSelectElement;
  /** Draws every pane; before the main view, whose picture the canvas keeps. */
  draw(): void;
  /** The view was fitted: the panes are too. */
  fit(): void;
  /** With root motion the cameras go with the body. */
  moveBy(by: THREE.Vector3): void;
  state(): PaneState[];
  dispose(): void;
}

const Labels: Record<PaneKind, string> = { orbit: "Orbit", eyes: "Eyes", shot: "Action", front: "Front", side: "Side", top: "Top" };
const Titles: Record<PaneKind, string> = {
  orbit: "Drag to turn, right-drag to slide, wheel to zoom",
  eyes: "What V sees. Aim and key it with Eyes in the main view",
  shot: "The Action Camera. Key it in the main view: Orbit, then Key Camera",
  front: "From the front: drag to slide, wheel to zoom",
  side: "From the person's right: drag to slide, wheel to zoom",
  top: "From above, the front at the top: drag to slide, wheel to zoom",
};
/** Where a fixed side stands from what it shows, and its up. A person faces -Z. */
const Sides: Record<"front" | "side" | "top", { from: THREE.Vector3; up: THREE.Vector3 }> = {
  front: { from: new THREE.Vector3(0, 0, -1), up: new THREE.Vector3(0, 1, 0) },
  side: { from: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0) },
  top: { from: new THREE.Vector3(0, 1, 0), up: new THREE.Vector3(0, 0, -1) },
};
const isSide = (k: PaneKind): k is keyof typeof Sides => k in Sides;
const StoreName = "redcode.animViews";

interface Pane {
  kind: PaneKind;
  box: HTMLElement;
  canvas: HTMLCanvasElement;
  pen: CanvasRenderingContext2D;
  pick: HTMLSelectElement;
  frame: HTMLElement;
  note: HTMLElement;
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  controls?: OrbitControls;
}

/** @param restored the panes of the view this one is built again from (after Apply); else the layout used last. */
export function animViews(host: ViewsHost, restored?: PaneState[]): Views {
  const box = el("div", "animviews");
  const mainName = el("div", "animmainname", "Main view");
  mainName.title = "Pose, aim and key here. The other views show the same moment";
  mainName.hidden = true;
  host.stage.append(mainName);
  box.append(host.stage);
  const panes: Pane[] = [];
  const offered = (): PaneKind[] => ["orbit", ...host.kinds().filter((k) => k !== "orbit"), "front", "side", "top"];

  const setKind = (p: Pane, kind: PaneKind, was?: PaneState) => {
    p.kind = kind;
    p.pick.value = kind;
    p.box.title = "";
    p.canvas.title = Titles[kind];
    p.controls?.dispose();
    p.controls = undefined;
    p.frame.hidden = kind !== "eyes";
    p.note.hidden = true;
    p.camera = isSide(kind) ? new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 1000) : new THREE.PerspectiveCamera(45, 1, 0.01, 1000);
    if (kind === "eyes" || kind === "shot") return;
    // The controls take the camera's up as it is when they are made.
    if (isSide(kind)) p.camera.up.copy(Sides[kind].up);
    p.controls = new OrbitControls(p.camera, p.canvas);
    p.controls.enableDamping = false;
    if (isSide(kind)) {
      p.controls.enableRotate = false;
      p.controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    }
    fitPane(p);
    if (was?.camera && was.target) {
      p.camera.position.fromArray(was.camera);
      p.controls.target.fromArray(was.target);
      if (was.zoom) p.camera.zoom = was.zoom;
      p.camera.updateProjectionMatrix();
      p.controls.update();
    }
  };

  /** The whole animation in the pane; a side keeps its direction, an orbit is seen from the front, where the main one starts behind. */
  const fitPane = (p: Pane) => {
    if (!p.controls) return;
    const { centre, radius } = host.bounds();
    const c = p.camera;
    if (isSide(p.kind)) {
      const o = c as THREE.OrthographicCamera;
      o.userData.half = radius * 1.05;
      o.zoom = 1;
      o.near = 0.01;
      o.far = radius * 200;
      o.position.copy(centre).addScaledVector(Sides[p.kind].from, radius * 100);
    } else {
      const distance = radius / Math.sin((45 * Math.PI) / 360);
      (c as THREE.PerspectiveCamera).near = Math.max(0.001, distance / 1000);
      (c as THREE.PerspectiveCamera).far = distance * 100;
      c.position.copy(centre).add(new THREE.Vector3(-1, 0.6, -1).normalize().multiplyScalar(distance));
    }
    p.controls.target.copy(centre);
    size(p);
    p.controls.update();
  };

  /** A pane's picture is the main view's size: the grid's cells are the same, but for a rounded pixel. */
  const size = (p: Pane) => {
    const aspect = (host.stage.clientWidth || 1) / (host.stage.clientHeight || 1);
    const c = p.camera;
    if (c instanceof THREE.PerspectiveCamera) c.aspect = aspect;
    else {
      const half = (c.userData.half as number) ?? 1;
      // The whole of it on a narrow pane too.
      const h = aspect >= 1 ? half : half / aspect;
      c.top = h;
      c.bottom = -h;
      c.left = -h * aspect;
      c.right = h * aspect;
    }
    c.updateProjectionMatrix();
  };

  const stateOf = (p: Pane): PaneState =>
    p.controls ? { kind: p.kind, camera: p.camera.position.toArray(), target: p.controls.target.toArray(), zoom: p.camera.zoom } : { kind: p.kind };

  /** The pane's view becomes the main one, and the main one's goes into the pane. */
  const swap = (p: Pane) => {
    const from = host.main.kind();
    const cam = host.main.camera();
    const back: PaneState = from === "orbit" ? { kind: "orbit", camera: cam.position, target: cam.target } : { kind: from };
    if (p.kind === "eyes" || p.kind === "shot") host.main.set(p.kind);
    else {
      host.main.set("orbit");
      const target = p.controls!.target.clone();
      const at = p.camera.position.clone();
      if (isSide(p.kind)) {
        // The main view has no flat picture: the same side, as far away as shows the same height.
        const o = p.camera as THREE.OrthographicCamera;
        at.copy(target).addScaledVector(Sides[p.kind].from, (o.top / o.zoom) / Math.tan((cam.fov * Math.PI) / 360));
        // Straight down, an orbit has no front: a hair behind keeps the front at the top.
        if (p.kind === "top") at.z += 0.001;
      }
      host.main.setCamera(at.toArray(), target.toArray());
    }
    setKind(p, back.kind, back);
    keep();
  };

  const makePane = (state: PaneState): Pane => {
    const pane = el("div", "animother");
    const canvas = el("canvas") as HTMLCanvasElement;
    const head = el("div", "animpanehead");
    const pick = el("select") as HTMLSelectElement;
    pick.title = "What this view shows";
    for (const k of offered()) {
      const o = el("option", "", Labels[k]) as HTMLOptionElement;
      o.value = k;
      pick.append(o);
    }
    const toMain = el("button", "", "Swap") as HTMLButtonElement;
    toMain.title = "Swap: this view becomes the main one, where you pose and key, and the main one's comes here";
    head.append(pick, toMain);
    const frame = el("div", "animeyeframe");
    const note = el("div", "animshotnote", "No Action Camera keys yet");
    note.hidden = true;
    pane.append(canvas, frame, note, head);
    box.append(pane);
    const p: Pane = { kind: state.kind, box: pane, canvas, pen: canvas.getContext("2d", { alpha: false })!, pick, frame, note, camera: new THREE.PerspectiveCamera() };
    pick.addEventListener("change", () => {
      setKind(p, pick.value as PaneKind);
      keep();
    });
    toMain.addEventListener("click", () => swap(p));
    // The timeline's keys go on working after a drag here.
    canvas.addEventListener("pointerdown", () => host.stage.focus({ preventScroll: true }));
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    setKind(p, offered().includes(state.kind) ? state.kind : "front", state);
    return p;
  };

  const pick = el("select", "animcount") as HTMLSelectElement;
  pick.title = "How many views to show at once. The main view is where you pose and key; each of the others picks its own camera: Orbit, V's Eyes, the Action Camera, Front, Side or Top";
  for (const [n, label] of [[1, "1 View"], [2, "2 Views"], [4, "4 Views"]] as const) {
    const o = el("option", "", label) as HTMLOptionElement;
    o.value = String(n);
    pick.append(o);
  }
  /** What the panes show when nothing is kept: first what the main view does not. */
  const usual = (): PaneKind[] => {
    const eyes: PaneKind[] = host.kinds().includes("eyes") ? [host.main.kind() === "eyes" ? "orbit" : "eyes"] : [];
    return [...eyes, "front", "side", "top"];
  };
  /** The kinds picked for the panes, kept past a smaller count so a larger one brings them back. */
  let kinds: PaneKind[] = [];
  const setCount = (n: number, states: PaneState[] = []) => {
    while (panes.length > n - 1) {
      const p = panes.pop()!;
      p.controls?.dispose();
      p.box.remove();
    }
    while (panes.length < n - 1) {
      const i = panes.length;
      panes.push(makePane(states[i] ?? { kind: kinds[i] ?? usual()[i] }));
    }
    pick.value = String(n);
    mainName.hidden = n === 1;
    box.classList.toggle("many", n > 1);
    box.classList.toggle("four", n === 4);
    shape();
  };
  const keep = () => {
    panes.forEach((p, i) => (kinds[i] = p.kind));
    try {
      localStorage.setItem(StoreName, JSON.stringify({ count: panes.length + 1, kinds }));
    } catch {
      // Not kept.
    }
  };
  pick.addEventListener("change", () => {
    setCount(Number(pick.value));
    keep();
  });
  /** Two views side by side on a wide view, one over the other on a tall one. */
  const shape = () => box.classList.toggle("tall", panes.length === 1 && box.clientWidth < box.clientHeight * 1.2);
  const observer = new ResizeObserver(shape);
  observer.observe(box);

  let kept: { count?: number; kinds?: PaneKind[] } = {};
  try {
    kept = JSON.parse(localStorage.getItem(StoreName) ?? "{}") as typeof kept;
  } catch {
    // The usual ones.
  }
  if (Array.isArray(kept.kinds)) kinds = kept.kinds.filter((k) => k in Labels);
  let started = false;
  /** On the first drawn frame: the kinds and what to fit to are known then. */
  const start = () => {
    started = true;
    const n = restored ? restored.length + 1 : kept.count ?? 1;
    if (n === 2 || n === 4) setCount(n, restored);
  };

  return {
    box,
    pick,
    draw: () => {
      if (!started) start();
      if (!panes.length) return;
      const from = host.renderer.domElement;
      for (const p of panes) {
        if (p.canvas.width !== from.width || p.canvas.height !== from.height) {
          p.canvas.width = from.width;
          p.canvas.height = from.height;
        }
        size(p);
        if (p.kind === "eyes" || p.kind === "shot") {
          const shown = host.drawOwn(p.kind, p.camera as THREE.PerspectiveCamera, p.frame);
          if (p.note.hidden !== shown) p.note.hidden = shown;
          if (!shown) {
            p.pen.fillStyle = "#000";
            p.pen.fillRect(0, 0, p.canvas.width, p.canvas.height);
            continue;
          }
        } else host.drawOutside(p.camera);
        // In the same task as the drawing, so the renderer's picture is still there.
        p.pen.drawImage(from, 0, 0);
      }
    },
    fit: () => panes.forEach(fitPane),
    moveBy: (by) =>
      panes.forEach((p) => {
        if (!p.controls) return;
        p.camera.position.add(by);
        p.controls.target.add(by);
        p.controls.update();
      }),
    state: () => (started ? panes.map(stateOf) : restored ?? []),
    dispose: () => {
      observer.disconnect();
      panes.forEach((p) => p.controls?.dispose());
    },
  };
}
