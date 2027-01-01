// The overlays drawn (overlayItems.ts has their items and shapes): one set of lines and one of faces per overlay,
// so thousands of items cost two draws, seen faintly through what stands before them; pins and labels on a canvas of
// their own over the view, at one size from any distance, the nearest first where they would cover each other.

import * as THREE from "three";
import { overlayItemId, overlayItemOf, shapeOf, type ItemShape, type Overlay, type OverlayChange, type OverlayItem, type OverlayMesh } from "./overlayItems";

interface Entry {
  uid: string;
  item: OverlayItem;
  shape: ItemShape;
  anchor: THREE.Vector3;
  /** A mesh drawn by the view itself: its box in the world, and no lines here. */
  box?: THREE.Box3;
}

interface Drawn {
  id: string;
  visible: boolean;
  colour: string | undefined;
  entries: Map<string, Entry>;
  group: THREE.Group;
  lines?: THREE.BufferGeometry;
  faces?: THREE.BufferGeometry;
}

export interface OverlayHit {
  id: string;
  point: THREE.Vector3;
}

export interface Overlays {
  set(id: string, overlay: Overlay): void;
  change(id: string, change: OverlayChange): void;
  remove(id: string): void;
  item(uid: string): OverlayItem | undefined;
  boxOf(uid: string): THREE.Box3 | undefined;
  /** What shows and is drawn here, with its box: a pin or a ring by the spot it stands on. */
  boxes(): [string, THREE.Box3][];
  /** The meshes that came, or went, are drawn by the view, or stood in for, from now on. */
  meshChanged(mesh: string): void;
  /** An overlay's whole box, of what it holds. */
  boxOfAll(id: string): THREE.Box3 | undefined;
  highlight(ids: Set<string>, colourOf: (id: string) => THREE.Color): void;
  /** What is under the cursor: a pin, a label or a line within a few pixels. */
  pickNear(x: number, y: number): OverlayHit | null;
  /** A box's or an area's face, for a click that met nothing else; not from inside it. */
  pickFace(ray: THREE.Ray): OverlayHit | null;
  /** Draws the pins and labels when the camera or an overlay changed; once a frame. */
  draw(): void;
  dispose(): void;
}

const LineReach = 5;
const MaxLabels = 300;
const MaxPins = 3000;

/** A bright colour of an overlay's own, from its id. */
export function overlayColour(id: string): string {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  return `#${new THREE.Color().setHSL(((h >>> 0) % 360) / 360, 0.75, 0.62).getHexString()}`;
}

export interface OverlaysHost {
  canvas: HTMLCanvasElement;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Where a mesh item stands once the view draws it; undefined while its mesh is not there. */
  meshBox?(item: OverlayMesh): THREE.Box3 | undefined;
  /** The item with the handles on it: its label would cover them. */
  handled?(): string | null;
}

export function createOverlays(o: OverlaysHost): Overlays {
  const drawn = new Map<string, Drawn>();
  let highlighted = new Set<string>();
  let highlightColour: (id: string) => THREE.Color = () => new THREE.Color(1, 1, 1);

  // Transparent only to be drawn in order: after its dark edges.
  const line = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true });
  // A bright line on a bright floor needs an edge, as the pins have. A line is one pixel wide whatever is asked, so the
  // edge is the same lines again, dark, one pixel to each side.
  const pixel = new THREE.Vector2();
  const edges = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([x, y]) => {
    const m = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false });
    const shift = new THREE.Vector2(x, y);
    m.onBeforeCompile = (shader) => {
      shader.uniforms.edgeShift = { value: shift };
      shader.uniforms.edgePixel = { value: pixel };
      shader.vertexShader = `uniform vec2 edgeShift;\nuniform vec2 edgePixel;\n${shader.vertexShader}`.replace("#include <project_vertex>", "#include <project_vertex>\n\tgl_Position.xy += edgeShift * edgePixel * gl_Position.w;");
    };
    return m;
  });
  const lineBehind = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.3, depthFunc: THREE.GreaterDepth, depthWrite: false });
  const face = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });

  // ---- the pins and labels ----
  let flat: HTMLCanvasElement | undefined;
  let changed = true;
  let seenCamera = "";
  /** What was drawn last, for picking: the nearest first. */
  let spots: { uid: string; x0: number; y0: number; x1: number; y1: number }[] = [];
  const flatCanvas = () => {
    if (!flat) {
      flat = document.createElement("canvas");
      flat.style.cssText = "position:absolute;pointer-events:none;display:block";
      o.canvas.insertAdjacentElement("afterend", flat);
    }
    return flat;
  };

  const colourOf = (d: Drawn, e: Entry) => (highlighted.has(e.uid) ? `#${highlightColour(e.uid).getHexString()}` : (e.item.colour ?? d.colour ?? overlayColour(d.id)));

  const colour = (d: Drawn) => {
    const c = new THREE.Color();
    for (const which of ["lines", "faces"] as const) {
      const attribute = d[which]?.getAttribute("color") as THREE.BufferAttribute | undefined;
      if (!attribute) continue;
      let at = 0;
      for (const e of d.entries.values()) {
        c.set(colourOf(d, e));
        for (let n = e.shape[which].length / 3; n > 0; n--) attribute.setXYZ(at++, c.r, c.g, c.b);
      }
      attribute.needsUpdate = true;
    }
    changed = true;
  };

  const empty = (d: Drawn) => {
    d.group.clear();
    d.lines?.dispose();
    d.faces?.dispose();
    d.lines = d.faces = undefined;
  };

  const rebuild = (d: Drawn) => {
    empty(d);
    for (const which of ["lines", "faces"] as const) {
      let n = 0;
      for (const e of d.entries.values()) n += e.shape[which].length;
      if (!n) continue;
      const all = new Float32Array(n);
      let at = 0;
      for (const e of d.entries.values()) {
        all.set(e.shape[which], at);
        at += e.shape[which].length;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(all, 3));
      g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n), 3));
      d[which] = g;
      const around = which === "lines" ? edges.map((m) => new THREE.LineSegments(g, m)) : [];
      for (const p of around) p.onBeforeRender = (renderer) => void renderer.getDrawingBufferSize(pixel).set(2 / pixel.x, 2 / pixel.y);
      const parts = which === "lines" ? [...around, new THREE.LineSegments(g, line), new THREE.LineSegments(g, lineBehind)] : [new THREE.Mesh(g, face)];
      for (const p of parts) {
        p.frustumCulled = false;
        p.renderOrder = p.material === line || p.material === lineBehind || p.material === face ? 2 : 1;
        d.group.add(p);
      }
    }
    d.group.visible = d.visible;
    colour(d);
  };

  const entryFor = (overlay: string, item: OverlayItem): Entry => {
    const box = item.kind === "mesh" ? o.meshBox?.(item) : undefined;
    if (box) {
      const top = box.getCenter(new THREE.Vector3()).setY(box.max.y);
      return { uid: overlayItemId(overlay, item.id), item, shape: { lines: [], faces: [], anchor: [top.x, top.y, top.z] }, anchor: top, box };
    }
    const shape = shapeOf(item);
    return { uid: overlayItemId(overlay, item.id), item, shape, anchor: new THREE.Vector3(...shape.anchor) };
  };

  const find = (uid: string) => {
    const at = overlayItemOf(uid);
    return at ? drawn.get(at.overlay)?.entries.get(at.item) : undefined;
  };

  const boxFor = (e: Entry) => {
    if (e.box) return e.box.clone();
    // A spot is framed with its surroundings, and stands in the middle whichever way its arrow points.
    if (e.item.kind === "point") return new THREE.Box3(e.anchor.clone(), e.anchor.clone()).expandByScalar(2);
    return new THREE.Box3().setFromArray(e.shape.lines);
  };

  const v = new THREE.Vector3();
  /** A place on the view, in pixels from its corner; null when it is behind the camera. */
  const onScreen = (p: THREE.Vector3): { x: number; y: number; z: number } | null => {
    v.copy(p).applyMatrix4(o.camera.matrixWorldInverse);
    const z = -v.z;
    if (z <= o.camera.near) return null;
    v.applyMatrix4(o.camera.projectionMatrix);
    return { x: ((v.x + 1) / 2) * o.canvas.clientWidth, y: ((1 - v.y) / 2) * o.canvas.clientHeight, z };
  };

  const shown = () => [...drawn.values()].filter((d) => d.visible);

  const api: Overlays = {
    set(id, overlay) {
      const old = drawn.get(id);
      const d: Drawn = old ?? { id, visible: true, colour: undefined, entries: new Map(), group: new THREE.Group() };
      if (!old) {
        drawn.set(id, d);
        o.scene.add(d.group);
      }
      d.visible = overlay.visible !== false;
      d.colour = overlay.colour;
      d.entries = new Map(overlay.items.map((item) => [item.id, entryFor(id, item)]));
      rebuild(d);
    },
    change(id, change) {
      const d = drawn.get(id);
      if (!d) return;
      if (change.visible !== undefined) d.visible = change.visible;
      if (change.colour !== undefined) d.colour = change.colour;
      for (const x of change.remove ?? []) d.entries.delete(x);
      for (const item of change.set ?? []) d.entries.set(item.id, entryFor(id, item));
      if (change.remove?.length || change.set?.length) rebuild(d);
      else {
        d.group.visible = d.visible;
        colour(d);
      }
    },
    remove(id) {
      const d = drawn.get(id);
      if (!d) return;
      empty(d);
      o.scene.remove(d.group);
      drawn.delete(id);
      changed = true;
    },
    item: (uid) => find(uid)?.item,
    boxOf(uid) {
      const e = find(uid);
      return e && boxFor(e);
    },
    boxes() {
      const out: [string, THREE.Box3][] = [];
      for (const d of shown()) for (const e of d.entries.values()) if (!e.box) out.push([e.uid, e.item.kind === "point" ? new THREE.Box3(e.anchor.clone(), e.anchor.clone()) : boxFor(e)]);
      return out;
    },
    meshChanged(mesh) {
      const key = mesh.toLowerCase();
      for (const d of drawn.values()) {
        let any = false;
        for (const [id, e] of d.entries) {
          if (e.item.kind !== "mesh" || e.item.mesh.toLowerCase() !== key) continue;
          d.entries.set(id, entryFor(d.id, e.item));
          any = true;
        }
        if (any) rebuild(d);
      }
    },
    boxOfAll(id) {
      const d = drawn.get(id);
      if (!d?.entries.size) return undefined;
      const b = new THREE.Box3();
      for (const e of d.entries.values()) b.union(boxFor(e));
      return b;
    },
    highlight(ids, of) {
      const before = highlighted;
      highlighted = new Set([...ids].filter((id) => overlayItemOf(id)));
      highlightColour = of;
      if (!before.size && !highlighted.size) return;
      const touched = new Set([...before, ...highlighted].map((id) => overlayItemOf(id)?.overlay));
      for (const d of drawn.values()) if (touched.has(d.id)) colour(d);
    },
    pickNear(x, y) {
      const rect = o.canvas.getBoundingClientRect();
      const px = x - rect.left;
      const py = y - rect.top;
      const spot = spots.find((s) => px >= s.x0 && px <= s.x1 && py >= s.y0 && py <= s.y1);
      if (spot) {
        const e = find(spot.uid);
        if (e) return { id: e.uid, point: e.anchor.clone() };
      }
      let best: { hit: OverlayHit; far: number; z: number } | null = null;
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      for (const d of shown()) {
        for (const e of d.entries.values()) {
          const l = e.shape.lines;
          for (let i = 0; i < l.length; i += 6) {
            const p = onScreen(a.fromArray(l, i));
            const q = onScreen(b.fromArray(l, i + 3));
            if (!p || !q) continue;
            const dx = q.x - p.x;
            const dy = q.y - p.y;
            const long = dx * dx + dy * dy;
            const t = long ? Math.min(1, Math.max(0, ((px - p.x) * dx + (py - p.y) * dy) / long)) : 0;
            const far = Math.hypot(px - p.x - dx * t, py - p.y - dy * t);
            if (far > LineReach) continue;
            const z = p.z + (q.z - p.z) * t;
            if (!best || z < best.z || (z === best.z && far < best.far)) best = { hit: { id: e.uid, point: a.clone().lerp(b, t) }, far, z };
          }
        }
      }
      return best?.hit ?? null;
    },
    pickFace(ray) {
      let best: OverlayHit | null = null;
      let bestD = Infinity;
      const [a, b, c, hit] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      for (const d of shown()) {
        for (const e of d.entries.values()) {
          const f = e.shape.faces;
          let count = 0;
          let near = Infinity;
          const point = new THREE.Vector3();
          for (let i = 0; i < f.length; i += 9) {
            if (!ray.intersectTriangle(a.fromArray(f, i), b.fromArray(f, i + 3), c.fromArray(f, i + 6), false, hit)) continue;
            count++;
            const far = hit.distanceTo(ray.origin);
            if (far < near) {
              near = far;
              point.copy(hit);
            }
          }
          // An odd number of walls ahead: the camera stands inside it, where every click would be the area's. A volume
          // has a floor and no roof, so looking up out of one meets nothing and looking down into one meets its floor.
          const inside = e.item.kind === "box" ? count % 2 === 1 : e.item.kind === "volume" && e.item.height > 0 && insideVolume(e.item.outline, e.item.height, ray.origin);
          if (count && !inside && near < bestD) {
            bestD = near;
            best = { id: e.uid, point };
          }
        }
      }
      return best;
    },
    draw() {
      o.camera.updateMatrixWorld();
      const w = o.canvas.clientWidth;
      const h = o.canvas.clientHeight;
      const now = [...o.camera.matrixWorldInverse.elements, ...o.camera.projectionMatrix.elements, w, h, o.canvas.offsetLeft, o.canvas.offsetTop].join(",");
      if (!changed && now === seenCamera) return;
      const list = shown().filter((d) => d.entries.size);
      const any = list.length > 0;
      if (!any && !flat) {
        changed = false;
        seenCamera = now;
        return;
      }
      changed = false;
      seenCamera = now;
      const c = flatCanvas();
      const ratio = window.devicePixelRatio || 1;
      if (c.width !== Math.round(w * ratio) || c.height !== Math.round(h * ratio)) {
        c.width = Math.round(w * ratio);
        c.height = Math.round(h * ratio);
      }
      Object.assign(c.style, { left: `${o.canvas.offsetLeft}px`, top: `${o.canvas.offsetTop}px`, width: `${w}px`, height: `${h}px` });
      const g = c.getContext("2d");
      spots = [];
      if (!g) return;
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.clearRect(0, 0, w, h);
      const seen: { d: Drawn; e: Entry; x: number; y: number; z: number }[] = [];
      for (const d of list) {
        for (const e of d.entries.values()) {
          if (e.item.kind !== "point" && !e.item.label) continue;
          const s = onScreen(e.anchor);
          if (s && s.x > -200 && s.x < w + 200 && s.y > -20 && s.y < h + 20) seen.push({ d, e, ...s });
        }
      }
      // The selected first, then the nearest: they keep their labels.
      seen.sort((a, b) => Number(highlighted.has(b.e.uid)) - Number(highlighted.has(a.e.uid)) || a.z - b.z);
      seen.length = Math.min(seen.length, MaxPins);
      g.font = `12px ${getComputedStyle(o.canvas).fontFamily || "sans-serif"}`;
      g.textBaseline = "middle";
      const labels: typeof spots = [];
      const glyphs: (() => void)[] = [];
      const handled = o.handled?.();
      for (const s of seen) {
        const { item, uid } = s.e;
        const ink = colourOf(s.d, s.e);
        const pin = item.kind === "point" && item.shape !== "ring";
        let left = s.x + 7;
        let mid = s.y;
        if (pin) {
          mid = s.y - 14;
          left = s.x + 9;
          glyphs.push(() => {
            g.beginPath();
            g.moveTo(s.x, s.y);
            g.arc(s.x, s.y - 14, 6, Math.PI * 0.85, Math.PI * 0.15);
            g.closePath();
            g.fillStyle = ink;
            g.fill();
            g.strokeStyle = "rgba(0,0,0,.7)";
            g.stroke();
          });
          spots.push({ uid, x0: s.x - 7, y0: s.y - 21, x1: s.x + 7, y1: s.y + 2 });
        } else if (item.kind === "point") {
          glyphs.push(() => {
            g.beginPath();
            g.arc(s.x, s.y, 3, 0, Math.PI * 2);
            g.fillStyle = ink;
            g.fill();
            g.strokeStyle = "rgba(0,0,0,.7)";
            g.stroke();
          });
          spots.push({ uid, x0: s.x - 5, y0: s.y - 5, x1: s.x + 5, y1: s.y + 5 });
        }
        if (!item.label || uid === handled || labels.length >= MaxLabels) continue;
        const text = item.label.length > 60 ? `${item.label.slice(0, 59)}…` : item.label;
        const wide = g.measureText(text).width + 8;
        if (item.kind !== "point") left = s.x - wide / 2;
        const box = { uid, x0: left, y0: mid - 8, x1: left + wide, y1: mid + 8 };
        if (labels.some((l) => l.x0 < box.x1 && l.x1 > box.x0 && l.y0 < box.y1 && l.y1 > box.y0)) continue;
        labels.push(box);
        glyphs.push(() => {
          g.fillStyle = "rgba(8,11,16,.78)";
          g.fillRect(box.x0, box.y0, wide, 16);
          g.fillStyle = ink;
          g.fillText(text, box.x0 + 4, mid + 0.5);
        });
      }
      // The nearest drawn last, over the rest; and picked first.
      for (const f of glyphs.reverse()) f();
      spots = [...labels, ...spots];
    },
    dispose() {
      for (const d of drawn.values()) {
        empty(d);
        o.scene.remove(d.group);
      }
      drawn.clear();
      for (const m of [line, lineBehind, face, ...edges]) m.dispose();
      flat?.remove();
    },
  };
  return api;
}

/** A view's place (Y up) inside an area: over its outline from above, between its floor and its roof. */
function insideVolume(outline: readonly { x: number; y: number; z: number }[], height: number, p: THREE.Vector3): boolean {
  const [x, y, z] = [p.x, -p.z, p.y];
  const floor = Math.min(...outline.map((q) => q.z));
  const roof = Math.max(...outline.map((q) => q.z)) + height;
  if (z < floor || z > roof) return false;
  let inside = false;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    if (a.y > y !== b.y > y && x < a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)) inside = !inside;
  });
  return inside;
}
