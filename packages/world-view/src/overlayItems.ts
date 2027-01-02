// What a tool draws over the world (REDcode issue #35, docs/design/sector-plugins.md, P1 to P3): points, boxes,
// volumes, frustums and meshes in the game's own axes and metres, and looks for the sectors' own things, checked here.
// All but the meshes are turned into the lines and faces the page half draws (src/overlays.ts); the meshes are drawn
// as the sectors' are (src/page.ts). No imports: the host half and the page half both use it, and so do the unit checks.

/** A place in the game's world axes, in metres: Z is up. */
export interface GamePoint {
  x: number;
  y: number;
  z: number;
}

interface OverlayItemBase {
  /** Unique in its overlay; it comes back in a pick. */
  id: string;
  /** Drawn beside the item, at the same size from any distance. */
  label?: string;
  /** "#rrggbb"; the overlay's colour when not given. */
  colour?: string;
  /** What the modder may do to it with the view's handles once it is picked; none when not given. */
  handles?: HandleMode[];
}

/** What the handles do: a point and a frustum have no size to scale. */
export type HandleMode = "move" | "turn" | "scale";

/** A spot: a pin at any distance, or a ring on the ground. */
export interface OverlayPoint extends OverlayItemBase {
  kind: "point";
  position: GamePoint;
  /** Degrees, as the game's own yaw: 0 looks along +Y, and it grows counterclockwise seen from above. Draws an arrow. */
  yaw?: number;
  /** "pin" when not given. */
  shape?: "pin" | "ring";
}

/** A box: a decal's, a collider's, a prop's. */
export interface OverlayBox extends OverlayItemBase {
  kind: "box";
  /** Its middle. */
  position: GamePoint;
  /** Its whole length along its own X, Y and Z. */
  size: GamePoint;
  yaw?: number;
  /** A full turn as a quaternion, in place of yaw. */
  rotation?: { i: number; j: number; k: number; r: number };
}

/** An area with walls: a trigger area. */
export interface OverlayVolume extends OverlayItemBase {
  kind: "volume";
  /** Its floor, corner by corner, 3 to 256 of them; not closed (the last joins the first). */
  outline: GamePoint[];
  /** How far up it goes from its floor. */
  height: number;
}

/** What a camera sees: a shot. */
export interface OverlayFrustum extends OverlayItemBase {
  kind: "frustum";
  position: GamePoint;
  yaw: number;
  /** Degrees, up is positive. 0 when not given. */
  pitch?: number;
  /** Degrees. 0 when not given. */
  roll?: number;
  /** Degrees from the top to the bottom of the picture, as the game's cameras count it. */
  fov: number;
  /** Width by height; 16 by 9 when not given. */
  aspect?: number;
  /** How far it is drawn, in metres; 3 when not given. */
  length?: number;
}

/** A mesh standing in the world: an object of a scene, a prop. */
export interface OverlayMesh extends OverlayItemBase {
  kind: "mesh";
  /** A game path to a .mesh, or a file on disk: a .mesh or a .glb. */
  mesh: string;
  /** The first of the mesh's appearances when not given. */
  appearance?: string;
  /** Where the mesh's own middle point stands. */
  position: GamePoint;
  yaw?: number;
  /** A full turn as a quaternion, in place of yaw. */
  rotation?: { i: number; j: number; k: number; r: number };
  /** 1 when not given; one number, or one along each of its own X, Y and Z. */
  scale?: number | GamePoint;
}

export type OverlayItem = OverlayPoint | OverlayBox | OverlayVolume | OverlayFrustum | OverlayMesh;

/** How one of a sector's own things is drawn while an overlay shows. A look only: nothing is written. */
export interface OverlayNode {
  /** The sector's game path. */
  sector: string;
  /** Its node data entry. */
  entry: number;
  /** One copy of an instanced mesh; all of them when not given. */
  copy?: number;
  /** "ghost": see-through, and still picked by a click. "hide": not drawn. "highlight": in a colour. */
  look: "ghost" | "hide" | "highlight";
  /** For ghost (a pale red when not given) and highlight (the overlay's colour when not given). */
  colour?: string;
  /** Only while the entry still draws this mesh: an entry's number can name another thing after a game patch. */
  mesh?: string;
  /** Only while the entry is still of this class; for a thing with no mesh, the one way to tell. */
  class?: string;
}

/**
 * A game mesh's materials on every copy of it, while the overlay shows: as they are in the game, as a changed copy of
 * the file has them, or those of another of its appearances. Its shape stays the game's. A look only: nothing is
 * written.
 */
export interface OverlayMeshLook {
  /** The mesh's game path. */
  mesh: string;
  /** Only the copies in this appearance; all of them when not given. */
  appearance?: string;
  /** A changed copy of the mesh on disk, in its game folders (...\base\...\name.mesh): its materials show. */
  file?: string;
  /** The appearance they all wear; each its own when not given. */
  wears?: string;
}

/** An overlay: a tool's list of items, drawn and hidden as one. */
export interface Overlay {
  /** Its line in the view's list. */
  title: string;
  items: OverlayItem[];
  /** The sectors' own things it ghosts, hides or highlights. Where overlays differ, hide wins over ghost, ghost over highlight. */
  nodes?: OverlayNode[];
  /** Materials on every copy of a game mesh. The view's owner renders them, and hands them over with dressMesh. */
  meshes?: OverlayMeshLook[];
  /** The colour of items that name none; one made from the overlay's id when not given. */
  colour?: string;
  /** true when not given. */
  visible?: boolean;
}

/** A change to an overlay: items set are added, or replace the ones with their ids. */
export interface OverlayChange {
  title?: string;
  colour?: string;
  visible?: boolean;
  set?: OverlayItem[];
  /** Ids to take out. */
  remove?: string[];
  /** The whole list anew; [] for none. */
  nodes?: OverlayNode[];
  /** The whole list anew, each rendered again; [] for none. */
  meshes?: OverlayMeshLook[];
}

/** At most this many items in one overlay. */
export const MaxOverlayItems = 20000;
/** And this many of the sectors' things. */
export const MaxOverlayNodes = 20000;
/** And this many meshes with other materials: each is rendered. */
export const MaxMeshLooks = 64;
const MaxOutline = 256;
/** The world is a few tens of kilometres across; anything past this is a mistake. */
const MaxCoordinate = 1e6;

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function numberIn(v: unknown, where: string, min: number, max: number): number {
  if (!finite(v) || v < min || v > max) throw new Error(`${where} is a number from ${min} to ${max}`);
  return v;
}

function angle(v: unknown, where: string): number {
  if (!finite(v)) throw new Error(`${where} is a number of degrees`);
  return v;
}

export function checkPoint(v: unknown, where: string): GamePoint {
  const p = (v ?? {}) as Record<string, unknown>;
  for (const k of ["x", "y", "z"]) if (!finite(p[k]) || Math.abs(p[k] as number) > MaxCoordinate) throw new Error(`${where} is ${v === undefined ? "missing: give " : ""}{ x, y, z } in the game's metres`);
  return { x: p.x as number, y: p.y as number, z: p.z as number };
}

export function checkColour(v: unknown, where: string): string | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string" || !/^#[0-9a-f]{6}$/i.test(v)) throw new Error(`${where} is a colour as "#rrggbb"`);
  return v.toLowerCase();
}

export function checkText(v: unknown, where: string, max: number): string {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new Error(`${where} is a string of 1 to ${max} characters`);
  return v;
}

function checkRotation(v: unknown, where: string): { i: number; j: number; k: number; r: number } {
  const q = (v ?? {}) as Record<string, unknown>;
  const n = [q.i, q.j, q.k, q.r];
  if (!n.every(finite) || Math.hypot(...(n as number[])) < 1e-6) throw new Error(`${where} is a quaternion { i, j, k, r }`);
  return { i: q.i as number, j: q.j as number, k: q.k as number, r: q.r as number };
}

/** Whether a mesh is named by a file on disk, not by its game path. */
export const isMeshFile = (mesh: string): boolean => /^([a-z]:[\\/]|[\\/])/i.test(mesh);

function checkMesh(v: unknown, where: string): string {
  const mesh = checkText(v, where, 1000).trim();
  if (isMeshFile(mesh) ? !/\.(mesh|glb)$/i.test(mesh) : !/\.mesh$/i.test(mesh)) throw new Error(`${where} is a game path to a .mesh, or the whole path of a .mesh or .glb file`);
  return isMeshFile(mesh) ? mesh : mesh.replace(/\//g, "\\");
}

/** An item, checked and copied; throws with what is wrong. */
export function checkItem(v: unknown, where = "item"): OverlayItem {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(`${where} is an object { kind, id, ... }`);
  const o = v as Record<string, unknown>;
  const base: OverlayItemBase = { id: checkText(o.id, `${where}.id`, 200) };
  if (o.label !== undefined && o.label !== null && o.label !== "") base.label = checkText(o.label, `${where}.label`, 200);
  const colour = checkColour(o.colour, `${where}.colour`);
  if (colour) base.colour = colour;
  if (o.handles !== undefined) {
    const modes: HandleMode[] = o.kind === "point" || o.kind === "frustum" ? ["move", "turn"] : ["move", "turn", "scale"];
    const asked = o.handles;
    if (!Array.isArray(asked) || asked.some((m) => !modes.includes(m as HandleMode))) throw new Error(`${where}.handles is a list of ${modes.map((m) => `"${m}"`).join(", ")}`);
    if (asked.length) base.handles = modes.filter((m) => asked.includes(m));
  }
  switch (o.kind) {
    case "point": {
      if (o.shape !== undefined && o.shape !== "pin" && o.shape !== "ring") throw new Error(`${where}.shape is "pin" or "ring"`);
      return { kind: "point", ...base, position: checkPoint(o.position, `${where}.position`), ...(o.yaw !== undefined ? { yaw: angle(o.yaw, `${where}.yaw`) } : {}), ...(o.shape ? { shape: o.shape } : {}) };
    }
    case "box": {
      const size = checkPoint(o.size, `${where}.size`);
      if (size.x < 0 || size.y < 0 || size.z < 0) throw new Error(`${where}.size is not below 0`);
      const out: OverlayBox = { kind: "box", ...base, position: checkPoint(o.position, `${where}.position`), size };
      if (o.rotation !== undefined) out.rotation = checkRotation(o.rotation, `${where}.rotation`);
      else if (o.yaw !== undefined) out.yaw = angle(o.yaw, `${where}.yaw`);
      return out;
    }
    case "volume": {
      if (!Array.isArray(o.outline) || o.outline.length < 3 || o.outline.length > MaxOutline) throw new Error(`${where}.outline is 3 to ${MaxOutline} places { x, y, z }`);
      return { kind: "volume", ...base, outline: o.outline.map((p, i) => checkPoint(p, `${where}.outline[${i}]`)), height: numberIn(o.height, `${where}.height`, 0, MaxCoordinate) };
    }
    case "frustum":
      return {
        kind: "frustum",
        ...base,
        position: checkPoint(o.position, `${where}.position`),
        yaw: angle(o.yaw, `${where}.yaw`),
        ...(o.pitch !== undefined ? { pitch: angle(o.pitch, `${where}.pitch`) } : {}),
        ...(o.roll !== undefined ? { roll: angle(o.roll, `${where}.roll`) } : {}),
        fov: numberIn(o.fov, `${where}.fov`, 1, 175),
        ...(o.aspect !== undefined ? { aspect: numberIn(o.aspect, `${where}.aspect`, 0.1, 10) } : {}),
        ...(o.length !== undefined ? { length: numberIn(o.length, `${where}.length`, 0.01, 1000) } : {}),
      };
    case "mesh": {
      const out: OverlayMesh = { kind: "mesh", ...base, mesh: checkMesh(o.mesh, `${where}.mesh`), position: checkPoint(o.position, `${where}.position`) };
      if (o.appearance !== undefined && o.appearance !== null && o.appearance !== "") out.appearance = checkText(o.appearance, `${where}.appearance`, 200);
      if (o.rotation !== undefined) out.rotation = checkRotation(o.rotation, `${where}.rotation`);
      else if (o.yaw !== undefined) out.yaw = angle(o.yaw, `${where}.yaw`);
      if (o.scale !== undefined) {
        const s = typeof o.scale === "number" ? { x: o.scale, y: o.scale, z: o.scale } : ((o.scale ?? {}) as Record<string, unknown>);
        for (const k of ["x", "y", "z"]) if (!finite(s[k]) || !s[k] || Math.abs(s[k] as number) > 10000) throw new Error(`${where}.scale is a number other than 0, or { x, y, z }`);
        out.scale = typeof o.scale === "number" ? o.scale : { x: s.x as number, y: s.y as number, z: s.z as number };
      }
      return out;
    }
    default:
      throw new Error(`${where}.kind is "point", "box", "volume", "frustum" or "mesh"`);
  }
}

/** A list of items, checked: no two alike, and not too many. */
export function checkItems(v: unknown, where = "items"): OverlayItem[] {
  if (!Array.isArray(v)) throw new Error(`${where} is a list of items`);
  if (v.length > MaxOverlayItems) throw new Error(`${where}: at most ${MaxOverlayItems} in one overlay`);
  const seen = new Set<string>();
  return v.map((x, i) => {
    const item = checkItem(x, `${where}[${i}]`);
    if (seen.has(item.id)) throw new Error(`${where}: two items have the id ${item.id}`);
    seen.add(item.id);
    return item;
  });
}

/** The sectors' things an overlay gives a look, checked. sector: the one meant where a thing names none. */
export function checkNodes(v: unknown, where = "nodes", sector?: string): OverlayNode[] {
  if (!Array.isArray(v)) throw new Error(`${where} is a list of { entry, look }`);
  if (v.length > MaxOverlayNodes) throw new Error(`${where}: at most ${MaxOverlayNodes} in one overlay`);
  return v.map((x, i) => {
    const at = `${where}[${i}]`;
    if (!x || typeof x !== "object" || Array.isArray(x)) throw new Error(`${at} is an object { entry, look }`);
    const o = x as Record<string, unknown>;
    const path = checkText(o.sector ?? sector, `${at}.sector`, 1000).replace(/\//g, "\\");
    if (!/\.streamingsector$/i.test(path)) throw new Error(`${at}.sector is a sector's game path`);
    const whole = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;
    if (!whole(o.entry)) throw new Error(`${at}.entry is a node data entry, 0 or more`);
    if (o.copy !== undefined && !whole(o.copy)) throw new Error(`${at}.copy is a copy's number, 0 or more`);
    if (o.look !== "ghost" && o.look !== "hide" && o.look !== "highlight") throw new Error(`${at}.look is "ghost", "hide" or "highlight"`);
    const colour = checkColour(o.colour, `${at}.colour`);
    return {
      sector: path,
      entry: o.entry,
      ...(o.copy !== undefined ? { copy: o.copy } : {}),
      look: o.look,
      ...(colour ? { colour } : {}),
      ...(o.mesh ? { mesh: checkText(o.mesh, `${at}.mesh`, 1000).replace(/\//g, "\\") } : {}),
      ...(o.class ? { class: checkText(o.class, `${at}.class`, 200) } : {}),
    };
  });
}

/** The meshes an overlay gives other materials, checked. */
export function checkMeshLooks(v: unknown, where = "meshes"): OverlayMeshLook[] {
  if (!Array.isArray(v)) throw new Error(`${where} is a list of { mesh }`);
  if (v.length > MaxMeshLooks) throw new Error(`${where}: at most ${MaxMeshLooks} in one overlay`);
  const seen = new Set<string>();
  return v.map((x, i) => {
    const at = `${where}[${i}]`;
    if (!x || typeof x !== "object" || Array.isArray(x)) throw new Error(`${at} is an object { mesh }`);
    const o = x as Record<string, unknown>;
    const mesh = checkMesh(o.mesh, `${at}.mesh`);
    if (isMeshFile(mesh)) throw new Error(`${at}.mesh is the mesh's game path; file is its changed copy on disk`);
    const named = (k: "appearance" | "wears") => (o[k] === undefined || o[k] === "" ? {} : { [k]: checkText(o[k], `${at}.${k}`, 200) });
    let file: string | undefined;
    if (o.file !== undefined) {
      file = checkText(o.file, `${at}.file`, 1000).trim();
      // What the copy names is looked for beside it, as in a project: so it has to stand at its game path.
      if (!isMeshFile(file) || !file.replace(/\//g, "\\").toLowerCase().endsWith(`\\${mesh.toLowerCase()}`)) throw new Error(`${at}.file is the whole path of a copy of the mesh, ending in its game path`);
    }
    const key = `${mesh}|${typeof o.appearance === "string" ? o.appearance : ""}`.toLowerCase();
    if (seen.has(key)) throw new Error(`${where}: ${mesh} is there twice for the same copies`);
    seen.add(key);
    return { mesh, ...named("appearance"), ...(file ? { file } : {}), ...named("wears") } as OverlayMeshLook;
  });
}

// ---- axes: the game's (X right, Y forward, Z up) and the view's (glTF: Y up) ----

type Vec = [number, number, number];
export const toView = (p: GamePoint): Vec => [p.x, p.z, p.y === 0 ? 0 : -p.y];
export const gamePoint = (v: readonly number[]): GamePoint => ({ x: v[0], y: v[2] === 0 ? 0 : -v[2], z: v[1] });

const Rad = Math.PI / 180;

/** The way a yaw and a pitch look, in the game's axes: yaw 0 is +Y, counterclockwise from above; pitch up is positive. */
export function lookAlong(yaw: number, pitch = 0): GamePoint {
  const c = Math.cos(pitch * Rad);
  return { x: -Math.sin(yaw * Rad) * c, y: Math.cos(yaw * Rad) * c, z: Math.sin(pitch * Rad) };
}

/** A direction's yaw (-180 to 180) and pitch, in the game's axes. */
export function anglesOf(d: GamePoint): { yaw: number; pitch: number } {
  const flat = Math.hypot(d.x, d.y);
  const yaw = flat < 1e-9 ? 0 : Math.atan2(-d.x, d.y) / Rad;
  return { yaw: yaw === 0 ? 0 : yaw, pitch: Math.atan2(d.z, flat) / Rad };
}

// ---- shapes: an item as lines and faces, in the view's axes ----

export interface ItemShape {
  /** Pairs of ends, three numbers each. */
  lines: number[];
  /** Triangles, three corners of three numbers each. */
  faces: number[];
  /** Where its label and its pin stand. */
  anchor: Vec;
}

/** A ring's radius, and how far over its place it is drawn so the floor there does not cover it, in metres. */
const Ring = 0.4;
const Lift = 0.08;

const add = (a: GamePoint, b: GamePoint, k = 1): GamePoint => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const cross = (a: GamePoint, b: GamePoint): GamePoint => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

function turned(p: GamePoint, q: { i: number; j: number; k: number; r: number }): GamePoint {
  const n = Math.hypot(q.i, q.j, q.k, q.r);
  const u = { x: q.i / n, y: q.j / n, z: q.k / n };
  const t = cross(u, p);
  const c = cross(u, t);
  return { x: p.x + 2 * ((q.r / n) * t.x + c.x), y: p.y + 2 * ((q.r / n) * t.y + c.y), z: p.z + 2 * ((q.r / n) * t.z + c.z) };
}

type Quat = { i: number; j: number; k: number; r: number };
const quatOf = (o: { yaw?: number; rotation?: Quat }): Quat => o.rotation ?? { i: 0, j: 0, k: Math.sin(((o.yaw ?? 0) * Rad) / 2), r: Math.cos(((o.yaw ?? 0) * Rad) / 2) };

/** Where a mesh stands, as a column-major 4x4 in the view's axes, as the host half's transformToGltf makes them. */
export function meshMatrix(item: OverlayMesh): number[] {
  const s = typeof item.scale === "number" ? { x: item.scale, y: item.scale, z: item.scale } : (item.scale ?? { x: 1, y: 1, z: 1 });
  const q = quatOf(item);
  // The view's X, Y and Z are the game's X, Z and -Y.
  const columns = [{ x: s.x, y: 0, z: 0 }, { x: 0, y: 0, z: s.z }, { x: 0, y: -s.y, z: 0 }].map((c) => [...toView(turned(c, q)), 0]);
  return [...columns.flat(), ...toView(item.position), 1];
}

// ---- moving: where an item stands, and the item somewhere else (the handles, src/handles.ts) ----

/** Where the handles stand: a place, and a turn as a quaternion, in the game's axes. */
export interface ItemPose {
  position: GamePoint;
  turn: Quat;
}

const conj = (q: Quat): Quat => ({ i: -q.i, j: -q.j, k: -q.k, r: q.r });
const mul = (a: Quat, b: Quat): Quat => ({
  i: a.r * b.i + a.i * b.r + a.j * b.k - a.k * b.j,
  j: a.r * b.j - a.i * b.k + a.j * b.r + a.k * b.i,
  k: a.r * b.k + a.i * b.j - a.j * b.i + a.k * b.r,
  r: a.r * b.r - a.i * b.i - a.j * b.j - a.k * b.k,
});
const aboutAxis = (x: number, y: number, z: number, degrees: number): Quat => {
  const s = Math.sin((degrees * Rad) / 2);
  return { i: x * s, j: y * s, k: z * s, r: Math.cos((degrees * Rad) / 2) };
};
/** Without the last digits that a turn there and back leaves: a tenth of a millimetre, a thousandth of a degree. */
const neat = (v: number, step: number): number => {
  const n = Math.round(v / step) * step;
  const short = Number(n.toFixed(6));
  return short === 0 ? 0 : short;
};
/** A place without the noise of its sums: to a tenth of a millimetre. */
export const neatPoint = (p: GamePoint): GamePoint => ({ x: neat(p.x, 1e-4), y: neat(p.y, 1e-4), z: neat(p.z, 1e-4) });
const neatAngle = (d: number): number => {
  const n = neat(d, 1e-3);
  return n <= -180 ? n + 360 : n > 180 ? n - 360 : n;
};

/** Where an item stands and how it is turned. An area stands in the middle of its corners, and has no turn of its own. */
export function poseOf(item: OverlayItem): ItemPose {
  const none = { i: 0, j: 0, k: 0, r: 1 };
  switch (item.kind) {
    case "volume":
      return { position: item.outline.reduce((a, p) => add(a, p, 1 / item.outline.length), { x: 0, y: 0, z: 0 }), turn: none };
    case "frustum":
      // Its roll leans it about the way it looks, clockwise as its camera sees it.
      return { position: { ...item.position }, turn: mul(mul(aboutAxis(0, 0, 1, item.yaw), aboutAxis(1, 0, 0, item.pitch ?? 0)), aboutAxis(0, 1, 0, item.roll ?? 0)) };
    case "point":
      return { position: { ...item.position }, turn: quatOf(item) };
    default:
      return { position: { ...item.position }, turn: quatOf(item) };
  }
}

/** Whether the handles may tilt it: a box or a mesh whose turn is given as a rotation, and a camera. Else it turns level. */
export const tilts = (item: OverlayItem): boolean => item.kind === "frustum" || ((item.kind === "box" || item.kind === "mesh") && !!item.rotation);

/** A turn's yaw: where it makes +Y look, or for one that looks straight up or down, where it puts +X. */
function yawOf(q: Quat): number {
  const f = turned({ x: 0, y: 1, z: 0 }, q);
  if (Math.hypot(f.x, f.y) > 1e-4) return anglesOf(f).yaw;
  const r = turned({ x: 1, y: 0, z: 0 }, q);
  return Math.atan2(r.y, r.x) / Rad;
}

/** What the handles did since a drag began: how far they went, how they turned, and how much longer along each own axis. */
export interface HandleDrag {
  mode: HandleMode;
  /** Where the handles stood when it began. */
  from: ItemPose;
  to: ItemPose;
  scale: GamePoint;
}

/**
 * An item as a drag leaves it, from how it was when the drag began. Several items go as one: each turns about the
 * handles, and each scales where it stands. Only what the drag changes is written: a move leaves yaw and rotation as
 * they were given, and a yaw stays a yaw.
 */
export function dragged(item: OverlayItem, d: HandleDrag): OverlayItem {
  if (d.mode === "scale") {
    const s = d.scale;
    // However often it is made smaller, it stays there to be made larger again.
    const least = (v: number) => (v && Math.abs(v) < 0.001 ? Math.sign(v) * 0.001 : neat(v, 1e-4));
    const times = (p: GamePoint): GamePoint => ({ x: least(p.x * s.x), y: least(p.y * s.y), z: least(p.z * s.z) });
    if (item.kind === "box") return { ...item, size: times(item.size) };
    if (item.kind === "mesh") {
      const now = item.scale ?? 1;
      const even = Math.abs(s.x - s.y) < 1e-9 && Math.abs(s.x - s.z) < 1e-9;
      return { ...item, scale: typeof now === "number" ? (even ? least(now * s.x) : times({ x: now, y: now, z: now })) : times(now) };
    }
    if (item.kind === "volume") {
      const at = poseOf(item).position;
      return { ...item, outline: item.outline.map((p) => neatPoint({ x: at.x + (p.x - at.x) * s.x, y: at.y + (p.y - at.y) * s.y, z: p.z })), height: least(item.height * s.z) };
    }
    return item;
  }
  const by = d.mode === "turn" ? mul(d.to.turn, conj(d.from.turn)) : { i: 0, j: 0, k: 0, r: 1 };
  const level = aboutAxis(0, 0, 1, yawOf(by));
  const old = poseOf(item);
  const off = { x: old.position.x - d.from.position.x, y: old.position.y - d.from.position.y, z: old.position.z - d.from.position.z };
  // What turns level goes round level too, so an area keeps its floor level.
  const turn = tilts(item) ? by : level;
  const moved = (p: GamePoint): GamePoint => neatPoint(add(d.to.position, turned({ x: p.x - d.from.position.x, y: p.y - d.from.position.y, z: p.z - d.from.position.z }, turn)));
  if (item.kind === "volume") return { ...item, outline: item.outline.map(moved) };
  // One that stands on the handles turns where it is: its place stays as it was given.
  const stays = d.mode === "turn" && Math.hypot(off.x, off.y, off.z) < 1e-6;
  const next: OverlayItem = { ...item, position: stays ? { ...item.position } : moved(item.position) };
  if (d.mode === "move") return next;
  const q = mul(turn, old.turn);
  if (next.kind === "frustum") {
    const look = anglesOf(turned({ x: 0, y: 1, z: 0 }, q));
    next.yaw = neatAngle(look.yaw);
    next.pitch = neatAngle(look.pitch);
    if (next.roll !== undefined) {
      const right = turned({ x: 1, y: 0, z: 0 }, q);
      const flat = { x: Math.cos(look.yaw * Rad), y: Math.sin(look.yaw * Rad), z: 0 };
      const up = cross(flat, turned({ x: 0, y: 1, z: 0 }, q));
      const dot = (a: GamePoint, b: GamePoint) => a.x * b.x + a.y * b.y + a.z * b.z;
      next.roll = neatAngle(Math.atan2(-dot(right, up), dot(right, flat)) / Rad);
    }
  } else if ((next.kind === "box" || next.kind === "mesh") && next.rotation) {
    const n = Math.hypot(q.i, q.j, q.k, q.r);
    next.rotation = { i: neat(q.i / n, 1e-6), j: neat(q.j / n, 1e-6), k: neat(q.k / n, 1e-6), r: neat(q.r / n, 1e-6) };
  } else next.yaw = neatAngle(yawOf(q));
  return next;
}

/** A turn in the view's axes, for three.js (x, y, z, w), and back. */
export const turnToView = (q: Quat): [number, number, number, number] => [q.i, q.k, -q.j, q.r];
export const gameTurn = (v: readonly number[]): Quat => ({ i: v[0], j: -v[2], k: v[1], r: v[3] });

/** How far a mesh's stand-in reaches while the mesh itself is not there, in metres. */
const StandIn = 0.25;

/** An item's lines and faces. A mesh's are a small box, drawn until its mesh is there. */
export function shapeOf(item: OverlayItem): ItemShape {
  if (item.kind === "mesh") return shapeOf({ kind: "box", id: item.id, position: { ...item.position, z: item.position.z + StandIn }, size: { x: StandIn * 2, y: StandIn * 2, z: StandIn * 2 }, rotation: quatOf(item) });
  const lines: number[] = [];
  const faces: number[] = [];
  const line = (a: GamePoint, b: GamePoint) => lines.push(...toView(a), ...toView(b));
  const face = (a: GamePoint, b: GamePoint, c: GamePoint) => faces.push(...toView(a), ...toView(b), ...toView(c));
  const loop = (list: GamePoint[]) => list.forEach((p, i) => line(p, list[(i + 1) % list.length]));
  switch (item.kind) {
    case "point": {
      const p = { ...item.position, z: item.position.z + Lift };
      const ring: GamePoint[] = [];
      for (let i = 0; i < 24; i++) ring.push({ x: p.x + Ring * Math.cos((i / 12) * Math.PI), y: p.y + Ring * Math.sin((i / 12) * Math.PI), z: p.z });
      loop(ring);
      if (item.shape === "ring") ring.forEach((a, i) => face(p, a, ring[(i + 1) % ring.length]));
      if (item.yaw !== undefined) {
        const f = lookAlong(item.yaw);
        const side = { x: -f.y, y: f.x, z: 0 };
        const tip = add(p, f, Ring * 2.2);
        line(p, tip);
        line(tip, add(add(p, f, Ring * 1.5), side, Ring * 0.4));
        line(tip, add(add(p, f, Ring * 1.5), side, -Ring * 0.4));
      }
      return { lines, faces, anchor: toView(item.position) };
    }
    case "box": {
      const h = { x: item.size.x / 2, y: item.size.y / 2, z: item.size.z / 2 };
      const q = quatOf(item);
      const c = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => add(item.position, turned({ x: n & 1 ? h.x : -h.x, y: n & 2 ? h.y : -h.y, z: n & 4 ? h.z : -h.z }, q)));
      for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) line(c[a], c[b]);
      for (const [a, b, d, e] of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) {
        face(c[a], c[b], c[d]);
        face(c[a], c[d], c[e]);
      }
      const top = c.reduce((a, b) => (b.z > a.z ? b : a));
      return { lines, faces, anchor: toView({ x: item.position.x, y: item.position.y, z: top.z }) };
    }
    case "volume": {
      const floor = item.outline;
      const roof = floor.map((p) => ({ ...p, z: p.z + item.height }));
      loop(floor);
      if (item.height > 0) loop(roof);
      floor.forEach((p, i) => {
        const j = (i + 1) % floor.length;
        if (item.height <= 0) return;
        line(p, roof[i]);
        face(p, floor[j], roof[j]);
        face(p, roof[j], roof[i]);
      });
      for (const [a, b, c] of triangles(floor)) face(floor[a], floor[b], floor[c]);
      const mid = roof.reduce((a, p) => add(a, p, 1 / roof.length), { x: 0, y: 0, z: 0 });
      return { lines, faces, anchor: toView(mid) };
    }
    case "frustum": {
      const f = lookAlong(item.yaw, item.pitch ?? 0);
      const right0 = { x: Math.cos(item.yaw * Rad), y: Math.sin(item.yaw * Rad), z: 0 };
      const up0 = cross(right0, f);
      const roll = (item.roll ?? 0) * Rad;
      const right = add({ x: right0.x * Math.cos(roll), y: right0.y * Math.cos(roll), z: 0 }, up0, -Math.sin(roll));
      const up = cross(right, f);
      const length = item.length ?? 3;
      const h = Math.tan((item.fov * Rad) / 2) * length;
      const w = h * (item.aspect ?? 16 / 9);
      const end = add(item.position, f, length);
      const corner = (x: number, y: number) => add(add(end, right, x * w), up, y * h);
      const c = [corner(-1, 1), corner(1, 1), corner(1, -1), corner(-1, -1)];
      loop(c);
      for (const p of c) line(item.position, p);
      // A small roof over the picture's top, to tell it from its bottom.
      const peak = add(add(end, up, h * 1.35), right, 0);
      line(add(add(end, up, h), right, -w * 0.3), peak);
      line(peak, add(add(end, up, h), right, w * 0.3));
      c.forEach((p, i) => face(item.position, p, c[(i + 1) % 4]));
      return { lines, faces, anchor: toView(item.position) };
    }
  }
}

/** An outline cut into triangles by clipping its ears, seen from above; a shape that crosses itself gives what it can. */
export function triangles(outline: readonly GamePoint[]): [number, number, number][] {
  const out: [number, number, number][] = [];
  const left = outline.map((_, i) => i);
  const turn = (a: GamePoint, b: GamePoint, c: GamePoint) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const area = outline.reduce((s, p, i) => s + p.x * outline[(i + 1) % outline.length].y - outline[(i + 1) % outline.length].x * p.y, 0);
  if (area < 0) left.reverse();
  while (left.length > 3) {
    let cut = -1;
    for (let i = 0; i < left.length && cut < 0; i++) {
      const [a, b, c] = [left[(i + left.length - 1) % left.length], left[i], left[(i + 1) % left.length]].map((n) => outline[n]);
      if (turn(a, b, c) <= 0) continue;
      const inside = left.some((n) => {
        const p = outline[n];
        return p !== a && p !== b && p !== c && turn(a, b, p) >= 0 && turn(b, c, p) >= 0 && turn(c, a, p) >= 0;
      });
      if (!inside) cut = i;
    }
    if (cut < 0) {
      // Straight or crossing: a corner with no area goes, or else the rest is given up.
      cut = left.findIndex((_, i) => Math.abs(turn(outline[left[(i + left.length - 1) % left.length]], outline[left[i]], outline[left[(i + 1) % left.length]])) < 1e-9);
      if (cut < 0) return out;
      left.splice(cut, 1);
      continue;
    }
    out.push([left[(cut + left.length - 1) % left.length], left[cut], left[(cut + 1) % left.length]]);
    left.splice(cut, 1);
  }
  if (left.length === 3) out.push([left[0], left[1], left[2]]);
  return out;
}

// ---- ids: an overlay's item beside the sectors' things, which are "<sector>#<entry>" ----

const OverlayPrefix = "overlay:";

/** The id an overlay's item has in the view: in picks, selections and flyTo. */
export const overlayItemId = (overlay: string, item: string): string => `${OverlayPrefix}${encodeURIComponent(overlay)}#${encodeURIComponent(item)}`;

/** An id's overlay and item, or null for a sector's thing. */
export function overlayItemOf(id: string): { overlay: string; item: string } | null {
  if (!id.startsWith(OverlayPrefix)) return null;
  const cut = id.indexOf("#");
  if (cut < 0) return null;
  try {
    return { overlay: decodeURIComponent(id.slice(OverlayPrefix.length, cut)), item: decodeURIComponent(id.slice(cut + 1)) };
  } catch {
    return null;
  }
}
