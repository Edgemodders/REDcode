// The Theme and Ad Editors' heavy work with PNG files: painting the game's background at full size takes seconds, so it runs
// in a thread of its own (dist/themePaint.js) and the editor stays quick. No VS Code imports.

import * as fs from "node:fs";
import * as path from "node:path";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { drawCut, type CutJob } from "./adCuts";
import type { SheetPicture } from "./adSheet";
import type { Rgb } from "./oklab";
import type { MainKey, ThemeColors } from "./themeColors";
import { pixelShift, repaint, shiftTable, type Rect } from "./themeRecolor";
import { fit, linesOf, paintBackdrop, putInto, shrink, straighten, type Backdrop, type Pixels } from "./backdrop";

interface PngModule {
  PNG: { sync: { read(bytes: Buffer): Pixels; write(png: Pixels, options?: { deflateLevel?: number }): Buffer }; new (options: { width: number; height: number }): Pixels & { data: Buffer } };
}
const pngjs = (): PngModule => require("pngjs") as PngModule;

export interface PaintOut {
  /** The PNG to write. */
  file: string;
  width: number;
  height: number;
  bright?: number;
  /** A part of an atlas: the sheet it goes into, and where. */
  sheet?: { file: string; left: number; top: number };
}

export type PaintJob =
  | { do: "shrink"; from: string; to: string; width: number; height: number }
  | { do: "paint"; backdrop: Backdrop; game: string; picture?: string; outs: PaintOut[] }
  /** The game's red pictures in a theme's colors. */
  | { do: "recolor"; mains: Partial<Record<MainKey, Rgb>>; colors: ThemeColors; outs: { from: string; file: string; parts: Rect[] }[] }
  /** The pictures of a copy of one of the game's ads. */
  | { do: "cuts"; cuts: CutJob[] }
  /** Puts pictures on one sheet and writes it in sizes of 1, 1/2 and 1/3. */
  | { do: "sheet"; width: number; height: number; edge: number; pictures: (SheetPicture & { from: string })[]; files: readonly [string, string, string] };

const read = (file: string): Pixels => pngjs().PNG.sync.read(fs.readFileSync(file));
function write(file: string, p: Pixels): void {
  const { PNG } = pngjs(), png = new PNG({ width: p.width, height: p.height });
  png.data.set(p.data);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, PNG.sync.write(png, { deflateLevel: 1 }));
}

export function runPaint(job: PaintJob): void {
  if (job.do === "shrink") {
    const p = read(job.from);
    return write(job.to, shrink(p, ...fit(p.width, p.height, job.width, job.height)));
  }
  if (job.do === "cuts") {
    const sheets = new Map<string, Pixels>();
    const sheet = (file: string): Pixels => {
      let p = sheets.get(file);
      if (!p) sheets.set(file, (p = read(file)));
      return p;
    };
    return job.cuts.forEach((c) => write(c.to, drawCut(c, sheet)));
  }
  if (job.do === "recolor") {
    const shift = pixelShift(job.mains, job.colors), table = shift && shiftTable(shift, 33);
    for (const o of job.outs) {
      const p = read(o.from);
      if (table) for (const at of apart(o.parts)) repaint(p, at, table);
      straighten(p);
      write(o.file, p);
    }
    return;
  }
  if (job.do === "sheet") {
    const sheet: Pixels = { width: job.width, height: job.height, data: new Uint8Array(job.width * job.height * 4) };
    for (const p of job.pictures) putInto(sheet, shrink(read(p.from), p.width, p.height), p.left, p.top, job.edge);
    return job.files.forEach((file, i) => write(file, i ? shrink(sheet, job.width / (i + 1), job.height / (i + 1)) : sheet));
  }
  const game = read(job.game), picture = job.picture ? read(job.picture) : undefined, lines = job.backdrop.lines > 0 ? linesOf(game) : undefined;
  for (const o of job.outs) {
    const p = paintBackdrop(job.backdrop, o.width, o.height, { game, lines, picture, bright: o.bright });
    if (!o.sheet) write(o.file, p);
    else {
      const sheet = read(o.sheet.file);
      straighten(sheet);
      putInto(sheet, p, o.sheet.left, o.sheet.top);
      write(o.file, sheet);
    }
  }
}

/** Parts that lie inside another are painted once, with that one. */
const apart = (parts: readonly Rect[]): Rect[] => {
  const holds = (a: Rect, b: Rect) => a.x <= b.x && a.y <= b.y && a.x + a.w >= b.x + b.w && a.y + a.h >= b.y + b.h;
  return parts.filter((p, i) => !parts.some((o, k) => k !== i && holds(o, p) && (!holds(p, o) || k < i)));
};

/** Runs a job in a thread of its own. `script` is this file's bundle. */
export function paintAside(script: string, job: PaintJob): Promise<void> {
  return new Promise((done, fail) => {
    const worker = new Worker(script, { workerData: job });
    let said = false;
    worker.once("message", (error: string | null) => {
      said = true;
      if (error) fail(new Error(error));
      else done();
    });
    worker.once("error", fail);
    worker.once("exit", (code) => {
      if (!said) fail(new Error(`The picture could not be painted (code ${code}).`));
    });
  });
}

if (!isMainThread && parentPort && (workerData as PaintJob | undefined)?.do) {
  try {
    runPaint(workerData as PaintJob);
    parentPort.postMessage(null);
  } catch (e) {
    parentPort.postMessage(e instanceof Error ? e.message : String(e));
  }
}
