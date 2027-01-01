// Reads .ttf and .otf files and makes their text larger or smaller (docs/design/theme-editor.md, TH3b). The Theme
// Editor's page and its host both use it: no imports of Node.

/** What a font says of itself. Lengths are parts of the text's size: 1 is as high as the size. */
export interface FontFacts {
  family: string;
  style: string;
  /** 100 to 900; 400 is a usual text's, 700 a bold one's. */
  weight: number;
  italic: boolean;
  /** "ttf" for outlines as TrueType has them, "otf" for the other kind, whatever the file is called. */
  kind: "ttf" | "otf";
  /** A font with all its weights in one file: the game shows only the one it starts with. */
  variable: boolean;
  /** Whether its size can be changed. */
  sizes: boolean;
  license: string;
  /** Its maker says that it must not go into a file of somebody else's. */
  locked: boolean;
}

export interface FontFile extends FontFacts {
  has(letter: string): boolean;
  /** How wide a text is, letter by letter. Letters it does not have count as its empty one. */
  width(text: string): number;
}

interface Table {
  at: number;
  size: number;
  entry: number;
}
const isWin = (platform: number): boolean => platform === 3 || platform === 0;

function tablesOf(v: DataView): { tables: Map<string, Table>; kind: "ttf" | "otf" } {
  const mark = v.byteLength >= 12 ? v.getUint32(0) : 0;
  if (mark === 0x74746366) throw new Error("holds several fonts in one file (.ttc), which the game does not take. Choose a .ttf or an .otf.");
  if (mark === 0x774f4646 || mark === 0x774f4632) throw new Error("is a web font (.woff), which the game does not take. Choose a .ttf or an .otf.");
  if (mark !== 0x00010000 && mark !== 0x74727565 && mark !== 0x4f54544f) throw new Error("is not a font the game takes. Choose a .ttf or an .otf.");
  const tables = new Map<string, Table>(), n = v.getUint16(4);
  for (let i = 0; i < n; i++) {
    const entry = 12 + i * 16, name = String.fromCharCode(...[0, 1, 2, 3].map((k) => v.getUint8(entry + k))), at = v.getUint32(entry + 8), size = v.getUint32(entry + 12);
    if (at + size > v.byteLength) throw new Error("ends too early: the file is damaged.");
    tables.set(name, { at, size, entry });
  }
  for (const t of ["head", "hhea", "hmtx", "maxp", "cmap", "name"]) if (!tables.has(t)) throw new Error("is damaged: a part that every font has is missing.");
  return { tables, kind: tables.has("glyf") ? "ttf" : "otf" };
}

/** The glyph of each letter. */
function lettersOf(v: DataView, at: number): Map<number, number> {
  let best: { at: number; format: number; rank: number } | undefined;
  for (let i = 0, n = v.getUint16(at + 2); i < n; i++) {
    const platform = v.getUint16(at + 4 + i * 8), kind = v.getUint16(at + 6 + i * 8), to = at + v.getUint32(at + 8 + i * 8), format = v.getUint16(to);
    if (!isWin(platform) || (format !== 4 && format !== 12)) continue;
    // One of symbols only, last.
    const rank = platform === 3 && kind === 0 ? 0 : format === 12 ? 2 : 1;
    if (!best || rank > best.rank) best = { at: to, format, rank };
  }
  const out = new Map<number, number>();
  if (!best) return out;
  const t = best.at;
  if (best.format === 12) {
    for (let i = 0, n = v.getUint32(t + 12); i < n; i++) {
      const g = t + 16 + i * 12, from = v.getUint32(g), to = v.getUint32(g + 4), glyph = v.getUint32(g + 8);
      for (let c = from; c <= to && c <= 0x10ffff && c - from < 0x10000; c++) out.set(c, glyph + c - from);
    }
    return out;
  }
  const n = v.getUint16(t + 6) / 2, ends = t + 14, starts = ends + n * 2 + 2, deltas = starts + n * 2, ranges = deltas + n * 2;
  for (let i = 0; i < n; i++) {
    const end = v.getUint16(ends + i * 2), start = v.getUint16(starts + i * 2), delta = v.getUint16(deltas + i * 2), range = v.getUint16(ranges + i * 2);
    for (let c = start; c <= end && c !== 0xffff; c++) {
      const at2 = ranges + i * 2 + range + (c - start) * 2, g = range ? (at2 + 2 <= v.byteLength ? v.getUint16(at2) : 0) : c;
      const glyph = range && !g ? 0 : (g + delta) & 0xffff;
      if (glyph) out.set(c, glyph);
    }
  }
  return out;
}

function namesOf(v: DataView, at: number): (id: number) => string {
  const text = at + v.getUint16(at + 4), n = v.getUint16(at + 2);
  return (id) => {
    let other = "";
    for (let i = 0; i < n; i++) {
      const r = at + 6 + i * 12;
      if (v.getUint16(r + 6) !== id || !isWin(v.getUint16(r))) continue;
      const from = text + v.getUint16(r + 10), size = v.getUint16(r + 8);
      if (from + size > v.byteLength) continue;
      let s = "";
      for (let k = 0; k + 1 < size; k += 2) s += String.fromCharCode(v.getUint16(from + k));
      s = s.replace(/[\0-\x1f\x7f]+/g, " ").trim();
      if (v.getUint16(r + 4) === 0x409) return s;
      other ||= s;
    }
    return other;
  };
}

/** Whether an .otf's outlines carry a scale of their own, which would go against a changed size. */
function ownScale(v: DataView, at: number): boolean {
  const index = (p: number): { first: number; size: number; next: number } => {
    const n = v.getUint16(p);
    if (!n) return { first: p + 2, size: 0, next: p + 2 };
    const w = v.getUint8(p + 2), off = (i: number) => {
      let o = 0;
      for (let k = 0; k < w; k++) o = o * 256 + v.getUint8(p + 3 + i * w + k);
      return o;
    };
    const base = p + 2 + (n + 1) * w;
    return { first: base + off(0), size: off(1) - off(0), next: base + off(n) };
  };
  const top = index(index(at + v.getUint8(at + 2)).next);
  for (let p = top.first; p < top.first + top.size; ) {
    const b = v.getUint8(p);
    if (b === 12) {
      if (v.getUint8(p + 1) === 7) return true;
      p += 2;
    } else if (b === 30) {
      do p++;
      while (p < v.byteLength && (v.getUint8(p) & 15) !== 15 && v.getUint8(p) >> 4 !== 15);
      p++;
    } else p += b <= 21 ? 1 : b === 28 ? 3 : b === 29 ? 5 : b >= 247 ? 2 : 1;
  }
  return false;
}

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Reads a font. The message of what it throws goes on after the file's name. */
export function readFont(bytes: Uint8Array): FontFile {
  try {
    return read(viewOf(bytes));
  } catch (e) {
    throw e instanceof RangeError ? new Error("is damaged and cannot be read.") : e;
  }
}
function read(v: DataView): FontFile {
  const { tables, kind } = tablesOf(v), t = (name: string) => tables.get(name)!;
  const em = v.getUint16(t("head").at + 18), wide = v.getUint16(t("hhea").at + 34), widths = t("hmtx").at, letters = lettersOf(v, t("cmap").at), name = namesOf(v, t("name").at);
  if (!em || !wide || !letters.size) throw new Error("has no letters that the game could show.");
  const os2 = tables.get("OS/2"), sel = os2 ? v.getUint16(os2.at + 62) : 0, rights = os2 ? v.getUint16(os2.at + 8) : 0;
  return {
    family: name(16) || name(1) || "Font",
    style: name(17) || name(2) || "Regular",
    weight: os2 ? v.getUint16(os2.at + 4) : 400,
    italic: !!(sel & 1),
    kind,
    variable: tables.has("fvar"),
    sizes: kind === "ttf" || (tables.has("CFF ") && !ownScale(v, t("CFF ").at)),
    license: name(13),
    locked: (rights & 15) === 2,
    has: (letter) => letters.has(letter.codePointAt(0)!),
    width: (text) => [...text].reduce((n, c) => n + v.getUint16(widths + 4 * Math.min(letters.get(c.codePointAt(0)!) ?? 0, wide - 1)), 0) / em,
  };
}

const sum = (v: DataView, at: number, size: number): number => {
  let n = 0;
  for (let p = at; p < at + size; p += 4) {
    let w = 0;
    for (let k = 0; k < 4; k++) w = w * 256 + (p + k < at + size ? v.getUint8(p + k) : 0);
    n = (n + w) >>> 0;
  }
  return n;
};

/** The font with all its text so many times as large. A font counts its lengths in units, so many to the text's size: with
 *  fewer of them everything in it is larger, wherever it is used. */
export function sizedFont(bytes: Uint8Array, scale: number): Uint8Array {
  // Not `slice`: a Buffer's own shares its bytes, and the same font can go into two places at two sizes.
  const out = Uint8Array.from(bytes), v = viewOf(out), { tables } = tablesOf(v), head = tables.get("head")!;
  const em = v.getUint16(head.at + 18), now = Math.max(16, Math.min(16384, Math.round(em / scale)));
  if (now === em) return out;
  v.setUint16(head.at + 18, now);
  // The file's sums over itself, which some readers check.
  v.setUint32(head.at + 8, 0);
  v.setUint32(head.entry + 4, sum(v, head.at, head.size));
  v.setUint32(head.at + 8, (0xb1b0afba - sum(v, 0, v.byteLength)) >>> 0);
  return out;
}
