// Draws pieces of the game's interface files as the game does, for the editors that show them (Perk Trees, the Ad
// Editor). The game mixes its pictures in linear light (measured on its own screen, 2026-12-30: the faint red of a
// locked perk is right only so), which a 2D canvas cannot, so this is WebGL.

import { FontLine, type Matrix } from "../src/inkLayout";
import type { InkPart, Rgba } from "../src/inkTypes";

/** What of the screen shows: the point of the screen at the canvas's corner, and pixels per unit. */
export interface InkView {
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
export const Fullscreen = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`;
// The finished picture, from linear light to the screen's.
const Finish = `#version 300 es
precision highp float; uniform sampler2D tex; out vec4 o;
void main() {
  vec3 c = texelFetch(tex, ivec2(gl_FragCoord.xy), 0).rgb;
  o = vec4(mix(1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, c * 12.92, lessThanEqual(c, vec3(.0031308))), 1.);
}`;

export const linear = (v: number): number => (v <= 0.04045 ? Math.max(0, v) / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

export interface Tex {
  tex: WebGLTexture;
  w: number;
  h: number;
  letters?: boolean;
}
export type Box = [number, number, number, number];
/** What is drawn into, in linear light: the canvas's own picture, or a part of it on its own. */
export interface Target {
  frame: WebGLFramebuffer;
  tex: WebGLTexture | null;
  w: number;
  h: number;
}

/** Mixes the game's pictures, plain boxes and letters in linear light, into the canvas. */
export class InkPainter {
  protected readonly gl: WebGL2RenderingContext;
  protected readonly quad: WebGLProgram;
  protected readonly finish: WebGLProgram;
  protected readonly at = new Map<string, WebGLUniformLocation | null>();
  protected readonly parts = new Map<string, Tex>();
  protected readonly letters = new Map<string, Tex>();
  protected readonly pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  protected readonly whole: Target;
  protected view: InkView = { x: 0, y: 0, k: 1 };

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error("This window has no WebGL 2, which this page draws with.");
    this.gl = gl;
    this.quad = this.program(Fragment, Vertex);
    this.finish = this.program(Finish, Fullscreen);
    this.whole = this.target();
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  }

  protected target(): Target {
    return { frame: this.gl.createFramebuffer()!, tex: null, w: 0, h: 0 };
  }

  protected program(fragment: string, vertex: string): WebGLProgram {
    const gl = this.gl;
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
  }

  protected uniform(name: string): WebGLUniformLocation | null {
    if (!this.at.has(name)) this.at.set(name, this.gl.getUniformLocation(this.quad, name));
    return this.at.get(name)!;
  }

  protected texture(w: number, h: number, upload: () => void): Tex {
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
  take(art: { parts: Record<string, InkPart> }, texture: number, image: ImageBitmap): void {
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

  /** The page's name for the font of a text that asks for this weight. */
  protected family(weight: string): string {
    return weight;
  }
  protected font(weight: string, size: number): string {
    return `${size}px "${this.family(weight)}", Bahnschrift, "Segoe UI", sans-serif`;
  }
  /** For when a font has come: letters drawn before it are in another. */
  forgetLetters(): void {
    for (const t of this.letters.values()) this.gl.deleteTexture(t.tex);
    this.letters.clear();
  }
  /** How wide a text is, in the screen's units. */
  protected width(text: string, weight: string, size: number): number {
    this.pen.font = this.font(weight, 100);
    return (this.pen.measureText(text).width * size) / 100;
  }

  /** A text's letters, white, as sharp as the view shows them. */
  protected written(text: string, weight: string, size: number, scale: number): Tex | undefined {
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

  protected paint(m: Matrix, box: Box, tex: Tex | undefined, uv: Box, tint: Rgba, alpha: number, mask?: { tex: Tex; box: Box }): void {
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

  /** A picture in its widget's box: whole, mirrored, or with borders that keep their size. */
  protected picture(m: Matrix, d: { w: number; h: number; mirror?: string }, tex: Tex, slice: InkPart["slice"], tint: Rgba, alpha: number, mask?: { tex: Tex; box: Box }): void {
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

  protected begin(view: InkView, target: Target, width: number, height: number, edge?: { w: number; h: number }): void {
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
  protected end(): void {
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
}

export const Same: Matrix = [1, 0, 0, 1, 0, 0];

export const join = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];
