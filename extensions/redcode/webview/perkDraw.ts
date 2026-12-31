// Draws a perk screen as the game does (docs/design/perk-trees.md, PT1): the game's own cells, circuits, icons and font,
// in the colours their styles give them. The game mixes its pictures in linear light (measured on its own screen,
// 2026-12-30: the faint red of a locked perk is right only so), which a 2D canvas cannot, so this is WebGL.

import type { InkDrawable, Matrix } from "../src/inkLayout";
import { lineOffset, tierLook, type TreeLook } from "../src/perkState";
import { fontFamily, FontLine, partKey, styled, type CellPiece, type PerkArt, type PerkScreen, type PerkTree, type Rgba } from "../src/perkTypes";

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

/** What of the screen shows: the point of the screen at the canvas's corner, and pixels per unit. */
export interface PerkView {
  x: number;
  y: number;
  k: number;
}

const Vertex = `#version 300 es
uniform vec4 box, uv; uniform vec4 mx; uniform vec2 at, size; uniform vec4 maskUv; out vec2 t, k;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 p = box.xy + c * box.zw;
  vec2 s = vec2(mx.x * p.x + mx.z * p.y, mx.y * p.x + mx.w * p.y) + at;
  t = uv.xy + c * uv.zw; k = maskUv.xy + p * maskUv.zw;
  gl_Position = vec4(s.x / size.x * 2. - 1., 1. - s.y / size.y * 2., 0., 1.);
}`;
// The game's pictures hold their colours already multiplied by their alpha (checked on all five, 2026-12-30), so only the
// tint's alpha is still to be put in; `letters` are plain white with an alpha.
const Fragment = `#version 300 es
precision highp float; uniform sampler2D tex, mask; uniform vec4 tint; uniform bool plain, masked, letters; in vec2 t, k; out vec4 o;
void main() {
  vec4 c = plain ? vec4(1.) : texture(tex, t);
  if (letters) c.rgb *= c.a;
  float a = tint.a;
  if (masked) a *= any(lessThan(k, vec2(0.))) || any(greaterThan(k, vec2(1.))) ? 0. : texture(mask, k).a;
  o = vec4(c.rgb * tint.rgb * a, min(c.a * a, 1.));
}`;
// The finished picture, from linear light to the screen's.
const Finish = `#version 300 es
precision highp float; uniform sampler2D tex; out vec4 o;
void main() {
  vec3 c = texelFetch(tex, ivec2(gl_FragCoord.xy), 0).rgb;
  o = vec4(mix(1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, c * 12.92, lessThanEqual(c, vec3(.0031308))), 1.);
}`;

const linear = (v: number): number => (v <= 0.04045 ? Math.max(0, v) / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

interface Tex {
  tex: WebGLTexture;
  w: number;
  h: number;
  letters?: boolean;
}
type Box = [number, number, number, number];
/** What is drawn into, in linear light: the canvas's own picture, or a perk's for the panel. */
interface Target {
  frame: WebGLFramebuffer;
  tex: WebGLTexture | null;
  w: number;
  h: number;
}

export class PerkPainter {
  private readonly gl: WebGL2RenderingContext;
  private readonly quad: WebGLProgram;
  private readonly finish: WebGLProgram;
  private readonly at = new Map<string, WebGLUniformLocation | null>();
  private readonly parts = new Map<string, Tex>();
  private readonly letters = new Map<string, Tex>();
  private readonly pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  private readonly whole: Target;
  private readonly single: Target;
  private view: PerkView = { x: 0, y: 0, k: 1 };

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error("This window has no WebGL 2, which the Perk Trees page draws with.");
    this.gl = gl;
    const program = (fragment: string, vertex: string): WebGLProgram => {
      const p = gl.createProgram()!;
      for (const [kind, text] of [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
      ] as const) {
        const s = gl.createShader(kind)!;
        gl.shaderSource(s, text);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "A shader did not build.");
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "A shader did not link.");
      return p;
    };
    this.quad = program(Fragment, Vertex);
    this.finish = program(Finish, "#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }");
    const target = (): Target => ({ frame: gl.createFramebuffer()!, tex: null, w: 0, h: 0 });
    this.whole = target();
    this.single = target();
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  }

  private uniform(name: string): WebGLUniformLocation | null {
    if (!this.at.has(name)) this.at.set(name, this.gl.getUniformLocation(this.quad, name));
    return this.at.get(name)!;
  }

  private texture(w: number, h: number, upload: () => void): Tex {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    upload();
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { tex, w, h };
  }

  /**
   * Takes the parts cut from one of the art's `textures`; the picture is not needed afterwards. Each part gets a texture
   * of its own, so its neighbours never show at its edge. The picture must keep its bytes as they are (no alpha multiplied in on the way).
   */
  take(art: PerkArt, texture: number, image: ImageBitmap): void {
    const gl = this.gl;
    for (const [key, p] of Object.entries(art.parts)) {
      if (p.texture !== texture || p.w <= 0 || p.h <= 0 || p.x + p.w > image.width || p.y + p.h > image.height) continue;
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, p.x);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, p.y);
      this.parts.set(key, this.texture(p.w, p.h, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, p.w, p.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, image)));
    }
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
  }

  private font(weight: string, size: number): string {
    return `${size}px "${fontFamily(weight)}", Bahnschrift, "Segoe UI", sans-serif`;
  }
  /** How wide a text is, in the screen's units. */
  private width(text: string, weight: string, size: number): number {
    this.pen.font = this.font(weight, 100);
    return (this.pen.measureText(text).width * size) / 100;
  }

  /** A text's letters, white, as sharp as the view shows them. */
  private written(text: string, weight: string, size: number, scale: number): Tex | undefined {
    const px = Math.max(4, Math.min(400, Math.round(size * scale)));
    const key = `${weight}|${px}|${text}`;
    const known = this.letters.get(key);
    if (known) return known;
    const { gl, pen } = this;
    const w = Math.ceil(this.width(text, weight, px));
    if (!w) return undefined;
    if (this.letters.size > 400) {
      for (const t of this.letters.values()) gl.deleteTexture(t.tex);
      this.letters.clear();
    }
    pen.canvas.width = w;
    pen.canvas.height = Math.ceil(px * FontLine.height);
    pen.font = this.font(weight, px);
    pen.fillStyle = "#fff";
    pen.fillText(text, 0, px * FontLine.ascent);
    const made = this.texture(w, pen.canvas.height, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, pen.canvas));
    made.letters = true;
    this.letters.set(key, made);
    return made;
  }

  private paint(m: Matrix, box: Box, tex: Tex | undefined, uv: Box, tint: Rgba, alpha: number, mask?: { tex: Tex; box: Box }): void {
    const { gl, view } = this;
    gl.uniform4f(this.uniform("mx"), m[0] * view.k, m[1] * view.k, m[2] * view.k, m[3] * view.k);
    gl.uniform2f(this.uniform("at"), (m[4] - view.x) * view.k, (m[5] - view.y) * view.k);
    gl.uniform4f(this.uniform("box"), ...box);
    gl.uniform4f(this.uniform("uv"), ...uv);
    gl.uniform4f(this.uniform("tint"), linear(tint[0]), linear(tint[1]), linear(tint[2]), alpha * tint[3]);
    gl.uniform1i(this.uniform("plain"), tex ? 0 : 1);
    gl.uniform1i(this.uniform("masked"), mask ? 1 : 0);
    gl.uniform1i(this.uniform("letters"), tex?.letters ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex?.tex ?? null);
    if (mask) {
      gl.uniform4f(this.uniform("maskUv"), -mask.box[0] / mask.box[2], -mask.box[1] / mask.box[3], 1 / mask.box[2], 1 / mask.box[3]);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, mask.tex.tex);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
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
      const slice = d.nineSlice ? parts[key]?.slice : undefined;
      if (slice) {
        // Borders larger than the box shrink together.
        const kx = Math.min(1, d.w / (slice.left + slice.right || 1));
        const ky = Math.min(1, d.h / (slice.top + slice.bottom || 1));
        const u = [0, slice.left, tex.w - slice.right, tex.w];
        const v = [0, slice.top, tex.h - slice.bottom, tex.h];
        const x = [0, slice.left * kx, d.w - slice.right * kx, d.w];
        const y = [0, slice.top * ky, d.h - slice.bottom * ky, d.h];
        for (let i = 0; i < 3; i++) {
          for (let j = 0; j < 3; j++) {
            if (x[i + 1] <= x[i] || y[j + 1] <= y[j]) continue;
            this.paint(m, [x[i], y[j], x[i + 1] - x[i], y[j + 1] - y[j]], tex, [u[i] / tex.w, v[j] / tex.h, (u[i + 1] - u[i]) / tex.w, (v[j + 1] - v[j]) / tex.h], tint, alpha, mask);
          }
        }
        return;
      }
      const [fx, fy] = [/Horizontal|Both/.test(d.mirror ?? ""), /Vertical|Both/.test(d.mirror ?? "")];
      this.paint(m, [0, 0, d.w, d.h], tex, [fx ? 1 : 0, fy ? 1 : 0, fx ? -1 : 1, fy ? -1 : 1], tint, alpha, mask);
    }
  }

  private begin(view: PerkView, target: Target, width: number, height: number, edge?: { w: number; h: number }): void {
    const gl = this.gl;
    gl.disable(gl.SCISSOR_TEST);
    this.view = view;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
    if (target.w !== width || target.h !== height) {
      gl.deleteTexture(target.tex);
      Object.assign(target, { tex: gl.createTexture(), w: width, h: height });
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, target.tex);
      // An sRGB target: WebGL mixes into it in linear light by itself.
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.SRGB8_ALPHA8, Math.max(1, width), Math.max(1, height));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.tex, 0);
    }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    // Nothing shows past the screen's edge: the red line of a full level stands above it.
    if (edge) {
      const [x, y] = [Math.round(-view.x * view.k), Math.round(-view.y * view.k)];
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x, height - y - Math.round(edge.h * view.k), Math.max(0, Math.round(edge.w * view.k)), Math.max(0, Math.round(edge.h * view.k)));
    } else gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.quad);
    gl.uniform2f(this.uniform("size"), width, height);
    gl.uniform1i(this.uniform("tex"), 0);
    gl.uniform1i(this.uniform("mask"), 1);
  }

  /** Shows the whole's picture. */
  private end(): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.finish);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.whole.tex);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, null);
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

const Same: Matrix = [1, 0, 0, 1, 0, 0];

const join = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];

function letter(art: PerkArt, d: InkDrawable, state: string): { size: number; weight: string } {
  const size = styled(art.style, d.bind?.fontSize, state);
  const weight = styled(art.style, d.bind?.fontStyle, state);
  return { size: typeof size === "number" ? size : (d.text?.size ?? 35), weight: typeof weight === "string" ? weight : (d.text?.weight ?? "Medium") };
}

/** The place at a point of the screen. */
export function placeAt(scene: PerkScene, x: number, y: number): string | undefined {
  for (const p of [...scene.screen.places].reverse()) {
    if (!scene.look.cells.has(p.slot)) continue;
    const [a, b, c, d, e, f] = p.m;
    const det = a * d - b * c;
    const px = (d * (x - e) - c * (y - f)) / det;
    const py = (a * (y - f) - b * (x - e)) / det;
    if (px >= 0 && py >= 0 && px <= p.w && py <= p.h) return p.slot;
  }
  return undefined;
}
