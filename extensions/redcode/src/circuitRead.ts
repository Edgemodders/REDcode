// Reads a circuit picture of the game's perk screens (docs/design/perk-trees.md, PT3): where its two ends are, which way
// they point, its way through the picture, and where the picture can be made longer or shorter without showing. All the
// game's circuits are ribbons of five thin lines, straight or at 45 degrees, with a plug at each end. No imports.

/** An end: the tip of its plug, and the way it points, one of eight, of length 1. */
export interface CircuitEnd {
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** The wide plug, which the game puts on its larger cells. */
  wide?: true;
}
export interface Circuit {
  /** The picture's `partKey`. */
  part: string;
  w: number;
  h: number;
  ends: [CircuitEnd, CircuitEnd];
  /** Columns that are all the same, from and to: the picture can change its width there. */
  across?: [number, number];
  /** The same for its rows and height. */
  down?: [number, number];
  /** The ribbon's middle, from the first end to the second. */
  path: [number, number][];
  /** It has small print beside the ribbon, which must not be turned or mirrored. */
  print?: true;
}

const Lit = 40;
/** The lines and the pads of a plug stand closer than twice this; the small print stands further off. */
const Near = 5;

/** `alpha`: a byte for each pixel, row by row. Undefined: it is not one ribbon with two ends. */
export function readCircuit(part: string, alpha: Uint8Array, w: number, h: number): Circuit | undefined {
  const lit = (i: number) => alpha[i] > Lit;
  // Everything within reach of a lit pixel is the ribbon.
  const wide = new Uint8Array(w * h), rows = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!lit(y * w + x)) continue;
      for (let k = Math.max(0, x - Near); k <= Math.min(w - 1, x + Near); k++) rows[y * w + k] = 1;
    }
  for (let y = 0; y < h; y++) for (let k = Math.max(0, y - Near); k <= Math.min(h - 1, y + Near); k++) for (let x = 0; x < w; x++) if (rows[k * w + x]) wide[y * w + x] = 1;

  const from = (start: number): { far: number; dist: Int32Array; seen: number[] } => {
    const dist = new Int32Array(w * h).fill(-1), seen = [start];
    dist[start] = 0;
    for (let n = 0; n < seen.length; n++) {
      const i = seen[n], x = i % w, y = (i - x) / w;
      for (const [dx, dy] of Steps) {
        const [nx, ny] = [x + dx, y + dy], at = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || !wide[at] || dist[at] >= 0) continue;
        dist[at] = dist[i] + 1;
        seen.push(at);
      }
    }
    return { far: seen[seen.length - 1], dist, seen };
  };
  // The ribbon is the largest of what hangs together.
  const done = new Uint8Array(w * h);
  let ribbon: number[] = [], all = 0;
  for (let i = 0; i < wide.length; i++) {
    if (!wide[i] || done[i]) continue;
    const { seen } = from(i), own = seen.filter(lit);
    for (const s of seen) done[s] = 1;
    all += own.length;
    if (own.length > ribbon.length) ribbon = own;
  }
  if (ribbon.length < 50) return undefined;
  const rest = all - ribbon.length;
  // Two ribbons in one picture are a decoration only.
  if (rest > ribbon.length * 0.5) return undefined;

  const one = from(from(ribbon[0]).far), a = from(one.far), ends = [one.far, a.far].map((i) => endAt(ribbon, w, i % w, Math.floor(i / w))) as [CircuitEnd, CircuitEnd];
  const size = Math.max(...ribbon.map((i) => a.dist[i])), steps = Math.max(1, Math.round(size / 12));
  const sums = Array.from({ length: steps }, () => [0, 0, 0]);
  for (const i of ribbon) {
    const s = sums[Math.min(steps - 1, Math.floor((a.dist[i] / (size + 1)) * steps))];
    s[0] += i % w;
    s[1] += Math.floor(i / w);
    s[2]++;
  }
  const middle = sums.slice(1, -1).filter((s) => s[2]).map((s): [number, number] => [s[0] / s[2], s[1] / s[2]]).filter(([x, y]) => ends.every((e) => Math.hypot(x - e.x, y - e.y) > 22));
  // Only where the ribbon runs: beside it the picture is empty, and a change there would move nothing.
  const cols = new Uint8Array(w), lines = new Uint8Array(h);
  for (const i of ribbon) {
    cols[i % w] = 1;
    lines[Math.floor(i / w)] = 1;
  }
  const across = same(w, (x, k) => (cols[x] ? differ(h, (y) => alpha[y * w + x] - alpha[y * w + k]) : 255)), down = same(h, (y, k) => (lines[y] ? differ(w, (x) => alpha[y * w + x] - alpha[k * w + x]) : 255));
  // A corner stands where the straight lines end, not within them: or a longer picture would bend before its end.
  const edge = (v: number, band: [number, number] | undefined): number => (band && v > band[0] && v < band[1] ? (v - band[0] < band[1] - v ? band[0] : band[1]) : v);
  const path = straighten([[ends[0].x, ends[0].y], ...middle, [ends[1].x, ends[1].y]], 6).map(([x, y], i, p): [number, number] => (i && i < p.length - 1 ? [edge(Math.round(x), across), edge(Math.round(y), down)] : [Math.round(x), Math.round(y)]));
  return {
    part,
    w,
    h,
    ends,
    ...(across ? { across } : {}),
    ...(down ? { down } : {}),
    path,
    ...(rest > 30 ? { print: true as const } : {}),
  };
}
// Straight steps and slanted ones alike: the two ends of a ribbon are far apart by any count.
const Steps = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/**
 * The end near a pixel at a corner of its plug. A plug is flat across its way, so only a way whose first few pixels are as
 * wide as a plug can be it, the wider the likelier; and behind the plug the five lines lie along the way, so across it they stand in sharp rows.
 */
function endAt(ribbon: readonly number[], w: number, fx: number, fy: number): CircuitEnd {
  const own = ribbon.map((i): [number, number] => [i % w, Math.floor(i / w)]).filter(([x, y]) => Math.hypot(x - fx, y - fy) < 46), q = Math.SQRT1_2;
  let best: CircuitEnd | undefined, most = -1;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [q, q], [q, -q], [-q, q], [-q, -q]]) {
    const along = own.map(([x, y]) => x * dx + y * dy), tip = Math.max(...along);
    const sides = (deep: number) => {
      const s = own.filter((_, i) => along[i] > tip - deep).map(([x, y]) => -x * dy + y * dx);
      return [Math.min(...s), Math.max(...s)];
    };
    const [a, b] = sides(5), flat = b - a >= 20 && b - a <= 39 && tip - (fx * dx + fy * dy) < 20;
    const count = new Map<number, number>();
    // Behind the plug, whose own lines run both ways.
    const body = own.filter((_, i) => along[i] < tip - 17);
    for (const [x, y] of body) {
      const n = Math.round(-x * dy + y * dx);
      count.set(n, (count.get(n) ?? 0) + 1);
    }
    const sharp = ([...count.values()].reduce((s, v) => s + v * v, 0) / Math.max(1, body.length)) * (flat ? b - a : 0.01);
    if (sharp <= most) continue;
    most = sharp;
    const [c, d] = sides(12), side = (c + d) / 2, r = (v: number) => Math.round(v * 2) / 2;
    best = { x: r(tip * dx - side * dy + 0.5), y: r(tip * dy + side * dx + 0.5), dx, dy, ...(d - c > 30 ? { wide: true as const } : {}) };
  }
  return best!;
}
const differ = (n: number, by: (i: number) => number): number => {
  let most = 0;
  for (let i = 0; i < n; i++) most = Math.max(most, Math.abs(by(i)));
  return most;
};
/** The longest run of lines that are all like its first. */
function same(n: number, off: (i: number, first: number) => number): [number, number] | undefined {
  let best: [number, number] = [0, 0];
  for (let i = 0; i < n; ) {
    let k = i + 1;
    while (k < n && off(i, i) <= 24 && off(k, i) <= 24) k++;
    if (k - i > best[1] - best[0]) best = [i, k];
    i = k - i > 1 ? k : i + 1;
  }
  return best[1] - best[0] >= 6 ? best : undefined;
}

/** The corners of a line of points (Douglas and Peucker's way). */
function straighten(points: [number, number][], most: number): [number, number][] {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points[points.length - 1]], size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let far = 0, at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = Math.abs((points[i][0] - a[0]) * (b[1] - a[1]) - (points[i][1] - a[1]) * (b[0] - a[0])) / size;
    if (d > far) [far, at] = [d, i];
  }
  return far <= most ? [a, b] : [...straighten(points.slice(0, at + 1), most).slice(0, -1), ...straighten(points.slice(at), most)];
}
