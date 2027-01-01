// Draws a perk screen as the game does (docs/design/perk-trees.md, PT1): the game's own cells, circuits, icons and font,
// in the colours their styles give them, with the painter in inkDraw.ts.

import type { InkDrawable, Matrix } from "../src/inkLayout";
import { lineOffset, tierLook, type TreeLook } from "../src/perkState";
import { fontFamily, FontLine, partKey, styled, type CellPiece, type PerkArt, type PerkScreen, type PerkTree, type Rgba } from "../src/perkTypes";
import { InkPainter, join, Same, type Box, type InkView, type Target } from "./inkDraw";
export type PerkView = InkView;

export interface PerkScene {
  art: PerkArt;
  screen: PerkScreen;
  tree: PerkTree;
  look: TreeLook;
  /** V's level in the attribute, for the red line and the tiers' texts. */
  level: number;
  /** The icons' parts by their UIIcon record, and the screen's texts by LocKey. */
  icons: Record<string, string>;
  texts: Record<string, string>;
  /** Places by slot. */
  hover?: string;
  selected?: string;
}

export class PerkPainter extends InkPainter {
  private readonly single: Target = this.target();

  protected override family(weight: string): string {
    return fontFamily(weight);
  }

  private piece(scene: PerkScene, base: Matrix, d: CellPiece, state: string, over: { part?: string; text?: string; dx?: number } = {}): void {
    const { style, parts } = scene.art;
    const bound = styled(style, d.bind?.opacity, state);
    // Some styles say 1.5: the game takes 1 (a bought Relic perk's icon, measured).
    const alpha = Math.min(1, typeof bound === "number" ? bound : d.opacity) * d.around;
    if (alpha <= 0) return;
    const colour = styled(style, d.bind?.tintColor, state);
    const tint = Array.isArray(colour) ? colour : d.tint;
    const m = join(base, d.m);
    if (d.kind === "rect") this.paint(m, [0, 0, d.w, d.h], undefined, [0, 0, 1, 1], tint, alpha);
    else if (d.kind === "text" && d.text) {
      const text = (over.text ?? (d.text.key ? (scene.texts[d.text.key] ?? "") : d.text.value)).toUpperCase();
      const { size, weight } = letter(scene.art, d, state);
      const tex = this.written(text, weight, size, this.view.k * Math.hypot(m[2], m[3]));
      if (!tex) return;
      const w = this.width(text, weight, size);
      const h = size * FontLine.height;
      this.paint(m, [d.text.ax * (d.w - w) + (over.dx ?? 0), d.text.ay * (d.h - h), w, h], tex, [0, 0, 1, 1], tint, alpha);
    } else if (d.kind === "image") {
      const key = over.part ?? partKey(d.atlas ?? "", d.part ?? "");
      const tex = this.parts.get(key);
      if (!tex) return;
      const cut = d.mask?.atlas && d.mask.part ? this.parts.get(partKey(d.mask.atlas, d.mask.part)) : undefined;
      const mask = d.mask && cut ? { tex: cut, box: [d.mask.m[4] - d.m[4], d.mask.m[5] - d.m[5], d.mask.w, d.mask.h] as Box } : undefined;
      this.picture(m, d, tex, d.grid ?? (d.nineSlice ? parts[key]?.slice : undefined), tint, alpha, mask);
    }
  }

  draw(scene: PerkScene, view: PerkView): void {
    this.begin(view, this.whole, this.canvas.width, this.canvas.height, scene.screen);
    const { screen, look, level } = scene;
    const offset = screen.marks.length ? lineOffset(screen.marks, level) : { line: 0, button: 0 };
    const next = screen.marks.find((m) => m.level > level)?.level;
    const short = scene.tree.short;
    // What the game writes into a text of its own; none for a text that says what its file says.
    const said = (d: InkDrawable): string | undefined => {
      if (!d.text || d.text.key) return undefined;
      const [tag, i] = (d.tag ?? "").split(":");
      if (tag === "asks") return d.name === "attribute" ? short : String(screen.marks[Number(i) + 1]?.level ?? "");
      if (tag !== "button") return undefined;
      return { req_lvl_current: String(level), req_lvl_required: String(next), separator: "/" }[d.name] ?? short;
    };
    // "15 / 20" is a row of texts, each as wide as its letters: the file's own gaps between them are in their places. The
    // game leaves a little more between them, measured on its screens: 4 in "15 / 20", 8 in "BODY 20".
    const rows = new Map<string, InkDrawable[]>();
    for (const p of screen.pieces) {
      const row = "piece" in p ? p.piece.text?.row : undefined;
      if (row && "piece" in p) rows.set(row, [...(rows.get(row) ?? []), p.piece]);
    }
    const shift = new Map<InkDrawable, number>();
    for (const row of rows.values()) {
      row.sort((a, b) => a.m[4] - b.m[4]);
      const wide = row.map((d) => {
        const { size, weight } = letter(scene.art, d, "Default");
        return this.width((said(d) ?? d.text!.value).toUpperCase(), weight, size);
      });
      const gap = row[0].tag?.startsWith("asks") ? 8 : 4;
      let x = -(wide.reduce((a, b) => a + b, 0) + gap * (row.length - 1)) / 2;
      row.forEach((d, i) => {
        shift.set(d, x + wide[i] / 2);
        x += wide[i] + gap;
      });
    }
    for (const p of screen.pieces) {
      if ("place" in p) {
        this.place(scene, p.place);
        continue;
      }
      const d = p.piece;
      const [tag, i] = (d.tag ?? "").split(":");
      const over = { text: said(d), dx: shift.get(d) };
      if (tag === "wire") {
        const wire = look.wires.get(d.id);
        if (wire) this.piece(scene, Same, d, wire);
      } else if (tag === "line") this.piece(scene, [1, 0, 0, 1, 0, offset.line], d, "Default");
      else if (tag === "button") {
        // At level 20 nothing is left to raise, and the game shows no next step.
        if (next !== undefined) this.piece(scene, [1, 0, 0, 1, 0, offset.button], d, "Default", over);
      } else if (tag === "tier" || tag === "asks") {
        const t = tierLook(screen.marks, Number(i), level);
        if (tag === "tier" || t.asks) this.piece(scene, Same, d, t.state, over);
      } else this.piece(scene, Same, d, "Default");
    }
    this.end();
  }

  /** How large a text of the screen is, in its units. */
  textSize(text: string, size: number): { w: number; h: number } {
    return { w: this.width(text.toUpperCase(), "Medium", size), h: size * FontLine.height };
  }

  private place(scene: PerkScene, index: number): void {
    const place = scene.screen.places[index];
    const at = scene.look.cells.get(place.slot);
    if (!at) return;
    const over = scene.hover === place.slot;
    this.cell(scene, place.m, index, over ? (at.state === "Default" ? "Hover" : `${at.state}Hover`) : at.state);
    if (scene.selected !== place.slot) return;
    // The editor's own mark, in cyan: a thin frame around the cell.
    const [w, h, gap, line] = [place.w, place.h, 14, Math.max(4, 2 / this.view.k)];
    const frame: Box[] = [
      [-gap, -gap, w + 2 * gap, line],
      [-gap, h + gap - line, w + 2 * gap, line],
      [-gap, -gap, line, h + 2 * gap],
      [w + gap - line, -gap, line, h + 2 * gap],
    ];
    for (const b of frame) this.paint(place.m, b, undefined, [0, 0, 1, 1], [0.1, 0.95, 1, 1], 1);
  }

  private cell(scene: PerkScene, base: Matrix, index: number, state: string): void {
    const place = scene.screen.places[index];
    const at = scene.look.cells.get(place.slot);
    if (!at) return;
    const perk = scene.tree.perks.find((p) => p.id === at.perk.id);
    for (const d of scene.screen.cells[place.cell]) {
      if (d.hidden === "around") continue;
      if (d.role === "icon") {
        const part = perk?.icon ? scene.icons[perk.icon] : undefined;
        if (part) this.piece(scene, base, d, state, { part });
      } else if (d.role === "lock") {
        if (at.locked) this.piece(scene, base, d, state);
      } else if (d.role === "points") {
        if (at.short) this.piece(scene, base, d, state, { text: String(at.perk.points) });
      } else if (d.role === "level") {
        if (!d.hidden) this.piece(scene, base, d, state, { text: `${at.level}/${at.perk.levels}` });
      } else this.piece(scene, base, d, state);
    }
  }

  /** One perk's cell on its own, filling `out`: for the panel. */
  drawCell(scene: PerkScene, slot: string, out: HTMLCanvasElement): void {
    const { gl } = this;
    const { width, height } = out;
    const index = scene.screen.places.findIndex((p) => p.slot === slot);
    const at = scene.look.cells.get(slot);
    const place = scene.screen.places[index];
    const k = place ? Math.min(width / place.w, height / place.h) / 1.1 : 1;
    this.begin({ x: 0, y: 0, k }, this.single, width, height);
    if (place && at) this.cell(scene, [1, 0, 0, 1, (width / k - place.w) / 2, (height / k - place.h) / 2], index, at.state);
    // The bytes of an sRGB picture are the screen's own colours, from the bottom row up.
    const bytes = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const picture = new ImageData(width, height);
    for (let y = 0; y < height; y++) picture.data.set(bytes.subarray((height - 1 - y) * width * 4, (height - y) * width * 4), y * width * 4);
    out.getContext("2d")!.putImageData(picture, 0, 0);
  }
}

function letter(art: PerkArt, d: InkDrawable, state: string): { size: number; weight: string } {
  const size = styled(art.style, d.bind?.fontSize, state);
  const weight = styled(art.style, d.bind?.fontStyle, state);
  return { size: typeof size === "number" ? size : (d.text?.size ?? 35), weight: typeof weight === "string" ? weight : (d.text?.weight ?? "Medium") };
}

/** The place at a point of the screen: one with a perk in it, or any (`empty`). */
export function placeAt(scene: PerkScene, x: number, y: number, empty = false): string | undefined {
  for (const p of [...scene.screen.places].reverse()) {
    if (!empty && !scene.look.cells.has(p.slot)) continue;
    const [a, b, c, d, e, f] = p.m;
    const det = a * d - b * c;
    const px = (d * (x - e) - c * (y - f)) / det;
    const py = (a * (y - f) - b * (x - e)) / det;
    if (px >= 0 && py >= 0 && px <= p.w && py <= p.h) return p.slot;
  }
  return undefined;
}
