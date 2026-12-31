// Where an ad's pictures lie on the one sheet its file has (docs/design/ad-editor.md, AD2). The game wants the sheet in three
// sizes, 1, 1/2 and 1/3, so its sides divide by all of them, and each picture's border is repeated around it: in the
// smallest size there are still two pixels of it, and no neighbour shows at an edge. No imports: the checks use it alone.

export interface SheetPicture {
  /** The name the ad knows it by. */
  file: string;
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface Sheet {
  width: number;
  height: number;
  pictures: SheetPicture[];
}

export const SheetEdge = 6;
/** Pixels are packed in fours, and the sheet is cut to a half and a third. */
const Whole = 24;
const Largest = 4096;
const up = (n: number, to: number) => Math.ceil(n / to) * to;

/** How large a picture has to be on the sheet: what is drawn times the dots the largest screen has for it, and never larger than it is. */
export function sheetSize(own: { width: number; height: number }, drawn: { w: number; h: number }, dots = 2): { width: number; height: number } {
  const k = Math.min(1, Math.max((dots * drawn.w) / own.width, (dots * drawn.h) / own.height));
  return { width: Math.max(1, Math.round(own.width * k)), height: Math.max(1, Math.round(own.height * k)) };
}

/** Lays the pictures in rows, the tallest first, on the smallest sheet that holds them. */
export function packSheet(list: readonly { file: string; width: number; height: number }[]): Sheet {
  for (let k = 1; ; k *= 0.9) {
    const sized = list.map((p) => ({ file: p.file, width: Math.max(1, Math.round(p.width * k)), height: Math.max(1, Math.round(p.height * k)) })).sort((a, b) => b.height - a.height || b.width - a.width || (a.file < b.file ? -1 : 1));
    const widest = up(Math.max(1, ...sized.map((p) => p.width)) + 2 * SheetEdge, Whole);
    let best: Sheet | undefined;
    for (let width = widest; width <= Largest; width = up(width * 1.15 + 1, Whole)) {
      const s = rows(sized, width);
      if (s.height <= Largest && (!best || s.width * s.height < best.width * best.height)) best = s;
    }
    if (best) return best;
  }
}

function rows(list: readonly { file: string; width: number; height: number }[], width: number): Sheet {
  const pictures: SheetPicture[] = [];
  let left = 0, top = 0, tall = 0, wide = 0;
  for (const p of list) {
    const w = p.width + 2 * SheetEdge, h = p.height + 2 * SheetEdge;
    if (left + w > width) {
      top += tall;
      left = tall = 0;
    }
    pictures.push({ ...p, left: left + SheetEdge, top: top + SheetEdge });
    left += w;
    wide = Math.max(wide, left);
    tall = Math.max(tall, h);
  }
  return { width: up(Math.max(wide, 1), Whole), height: up(Math.max(top + tall, 1), Whole), pictures };
}
