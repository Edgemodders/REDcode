// Simple motions on a model a tool opened (REDcode issue #68, for EDGEfab's Add Motion): a part, or the whole model,
// spins, swings, bobs or slides in the 3D view, so the modder sees the loop the game will play. The tool gives the
// motions through REDcodeApi (setModelMotions) and keeps them; the view only plays them.
//
// The pure parts: checking what a tool gives, how far on each motion is, and where that puts a piece. No VS Code and no
// three.js imports, so scripts/unit.mjs checks it through dist/modelMotions.js.

export type MotionKind = "spin" | "swing" | "bob" | "slide";
export const MotionKinds: readonly MotionKind[] = ["spin", "swing", "bob", "slide"];

export type Triple = [number, number, number];

/** One motion of a piece. Everything is in the file's own space: the GLB scene's, Y up, in metres. */
export interface ModelMotion {
  kind: MotionKind;
  /** The axis it turns about (spin, swing) or moves along (bob, slide). Any length but zero. */
  axis: Triple;
  /** spin: degrees a second. The others: times a second, there and back. 0 or more. */
  speed: number;
  /** swing: degrees each way. bob and slide: metres each way. Needed for those three. */
  amount?: number;
  /** spin and swing: the point it turns about; the file's origin without one. */
  pivot?: Triple;
  /** spin: the other way round. The others start the other way. */
  reverse?: boolean;
}

/** What setModelMotions takes. */
export interface ModelMotions {
  /** The whole model, its moving parts carried along. */
  whole?: ModelMotion[];
  /** By the part's material name, as in setModelMaterials: every submesh and level of detail that wears it. */
  parts?: Record<string, ModelMotion[]>;
}

/** At most this many motions on one piece. */
export const MaxMotions = 8;
/** At most this many parts with motions. */
export const MaxMovingParts = 256;

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function triple(v: unknown, where: string): Triple {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(finite)) throw new Error(`${where} is a list of three numbers`);
  return [v[0], v[1], v[2]];
}

/** One motion, checked and copied; throws with which field is wrong. Fields this REDcode does not know are left out. */
export function checkMotion(motion: unknown, where: string): ModelMotion {
  if (!motion || typeof motion !== "object" || Array.isArray(motion)) throw new Error(`${where} is an object`);
  const m = motion as Record<string, unknown>;
  if (!MotionKinds.includes(m.kind as MotionKind)) throw new Error(`${where}.kind is one of ${MotionKinds.join(", ")}`);
  const kind = m.kind as MotionKind;
  const axis = triple(m.axis, `${where}.axis`);
  if (!(Math.hypot(...axis) > 0)) throw new Error(`${where}.axis has no direction: one of its numbers must not be 0`);
  if (!finite(m.speed) || m.speed < 0) throw new Error(`${where}.speed is a number, 0 or more`);
  const out: ModelMotion = { kind, axis, speed: m.speed };
  if (kind !== "spin") {
    if (!finite(m.amount)) throw new Error(`${where}.amount is a number (${kind === "swing" ? "degrees" : "metres"} each way)`);
    out.amount = m.amount;
  }
  if (m.pivot !== undefined && m.pivot !== null) out.pivot = triple(m.pivot, `${where}.pivot`);
  if (m.reverse !== undefined && m.reverse !== null) {
    if (typeof m.reverse !== "boolean") throw new Error(`${where}.reverse is true or false`);
    if (m.reverse) out.reverse = true;
  }
  return out;
}

function checkList(list: unknown, where: string): ModelMotion[] {
  if (!Array.isArray(list)) throw new Error(`${where} is a list of motions`);
  if (list.length > MaxMotions) throw new Error(`${where} has at most ${MaxMotions} motions`);
  return list.map((m, i) => checkMotion(m, `${where}[${i}]`));
}

/** What setModelMotions was given, checked whole before anything changes: null when nothing in it moves. */
export function checkModelMotions(motions: unknown): ModelMotions | null {
  if (motions === null) return null;
  if (!motions || typeof motions !== "object" || Array.isArray(motions)) throw new Error("setModelMotions takes an object with whole and parts, or null");
  const m = motions as Record<string, unknown>;
  const out: ModelMotions = {};
  if (m.whole !== undefined && m.whole !== null) {
    const whole = checkList(m.whole, "setModelMotions: whole");
    if (whole.length) out.whole = whole;
  }
  if (m.parts !== undefined && m.parts !== null) {
    if (typeof m.parts !== "object" || Array.isArray(m.parts)) throw new Error("setModelMotions: parts is an object of material name to a list of motions");
    const entries = Object.entries(m.parts as Record<string, unknown>);
    if (entries.length > MaxMovingParts) throw new Error(`setModelMotions: at most ${MaxMovingParts} parts`);
    const parts: [string, ModelMotion[]][] = [];
    for (const [name, list] of entries) {
      if (!name || name.length > 500) throw new Error("setModelMotions: a material name is 1 to 500 characters");
      const checked = checkList(list, `setModelMotions: ${name}`);
      if (checked.length) parts.push([name, checked]);
    }
    if (parts.length) out.parts = Object.fromEntries(parts);
  }
  return out.whole || out.parts ? out : null;
}

/** How far on each motion of a piece is, in rounds (a spin's turns, the others' times there and back). */
export type Phases = number[];

/**
 * The phases a piece goes on with after its motions were replaced: a motion of the same kind in the same place keeps its
 * own, so the piece does not jump while the modder drags a speed; any other starts at rest.
 */
export function carryPhases(before: ModelMotion[] | undefined, phases: Phases | undefined, after: ModelMotion[]): Phases {
  return after.map((m, i) => (before?.[i]?.kind === m.kind ? (phases?.[i] ?? 0) : 0));
}

/** Moves the phases on by some seconds, kept within one round so a long look loses no precision. */
export function advance(motions: ModelMotion[], phases: Phases, seconds: number): Phases {
  return motions.map((m, i) => {
    const rounds = (m.kind === "spin" ? m.speed / 360 : m.speed) * seconds * (m.reverse ? -1 : 1);
    return ((phases[i] ?? 0) + rounds) % 1;
  });
}

/** A 4 by 4 matrix, column by column, as three.js and WebGL keep it. */
export type Matrix = number[];

export function multiply(a: Matrix, b: Matrix): Matrix {
  const out = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return out;
}

/** One motion at its phase: a turn about its axis through its pivot, or a move along its axis. A phase of 0 is at rest. */
export function motionMatrix(m: ModelMotion, phase: number): Matrix {
  const length = Math.hypot(...m.axis);
  const [x, y, z] = m.axis.map((v) => v / length);
  const wave = Math.sin(phase * 2 * Math.PI);
  if (m.kind === "bob" || m.kind === "slide") {
    const d = wave * (m.amount ?? 0);
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x * d, y * d, z * d, 1];
  }
  const angle = m.kind === "spin" ? phase * 2 * Math.PI : (wave * (m.amount ?? 0) * Math.PI) / 180;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  const turn = [t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0, t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0, t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0];
  // The pivot stays where it is: what the turn alone would move it by is taken back.
  const [px, py, pz] = m.pivot ?? [0, 0, 0];
  const moved = [0, 1, 2].map((r) => turn[r] * px + turn[4 + r] * py + turn[8 + r] * pz);
  return [...turn, px - moved[0], py - moved[1], pz - moved[2], 1];
}

/** A piece's motions together, the first the outermost: a bob then a spin turns while it floats. */
export function pieceMatrix(motions: ModelMotion[], phases: Phases): Matrix {
  return motions.map((m, i) => motionMatrix(m, phases[i] ?? 0)).reduce(multiply, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}
