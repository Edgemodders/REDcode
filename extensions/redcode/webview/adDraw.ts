// Draws an ad as the game does, at any moment of its animation (docs/design/ad-editor.md, AD1). The game's own ads and the
// ones made here go the same way: a widget tree, moved by its sequence (src/inkPlay.ts), laid out (src/inkLayout.ts) and
// painted. Masks and effects change a layer as one picture, so those are painted on their own first.
//
// The wipe, the mask and the color correction are worked out from the game's files. The glitch, the passing light and
// the blur are our own drawing of what the game's effects are named after: not yet compared with the game.

import { fontKey, type AdFile } from "../src/adTypes";
import { FontLine, InkHandles, inkDrawables, type InkDrawable, type InkEffectOn, type InkOptions, type Matrix } from "../src/inkLayout";
import { childrenOf, inkDown, InkPlay, wipeTurned } from "../src/inkPlay";
import { partKey, type InkPart, type Rgba } from "../src/inkTypes";
import { Fullscreen, InkPainter, linear, type InkView, type Target, type Tex } from "./inkDraw";

type Json = Record<string, unknown>;

/** One shape of an ad, ready to be drawn at any moment. */
export class AdScene {
  readonly play: InkPlay;
  readonly w: number;
  readonly h: number;
  private readonly root: Json;
  private readonly handles = new InkHandles(undefined);
  /** What another kind of screen asks of the layout beside. */
  protected readonly layout: Partial<InkOptions> = {};

  constructor(
    readonly file: Pick<AdFile, "items" | "sequences" | "parts">,
    readonly item: string,
  ) {
    const own = file.items[item];
    if (!own) throw new Error(`The file has no ${item}.`);
    this.root = structuredClone(own.root);
    const size = this.root.size as { X: number; Y: number };
    this.w = size.X;
    this.h = size.Y;
    this.play = new InkPlay(this.root, file.sequences.find((s) => s.name === own.plays));
  }
  get length(): number {
    return this.play.length;
  }
  /** A moment at which the ad is all there: the one its makers marked, else the middle. */
  get still(): number {
    const own = this.file.items[this.item]!;
    return this.file.sequences.find((s) => s.name === own.plays)?.still ?? this.length / 2;
  }
  /** The film an ad shows, which is not drawn here. */
  get video(): string | undefined {
    const find = (w: Json): string | undefined => {
      const own = w.$type === "inkVideoWidget" ? plainText((w.videoResource as Json | undefined)?.DepotPath ?? "") : "";
      return own || childrenOf(w).map(find).find(Boolean);
    };
    return find(this.root);
  }
  at(t: number, painter: AdPainter): InkDrawable[] {
    this.play.at(t);
    return inkDrawables(this.handles, this.root, {
      ...this.layout,
      full: true,
      partSize: (atlas, part) => this.file.parts[partKey(atlas, part)],
      textSize: (x) => painter.textSize(x.value, fontKey(x.family, x.weight), x.size),
    });
  }
}

const Gradient = `#version 300 es
precision highp float; uniform vec4 from, to; uniform vec2 dir; uniform bool around; uniform float alpha; in vec2 t; out vec4 o;
void main() {
  vec2 p = t - .5;
  float at = around ? max(abs(p.x), abs(p.y)) * 2. : dot(p, dir) / (abs(dir.x) + abs(dir.y)) + .5;
  vec4 c = mix(from, to, clamp(at, 0., 1.));
  o = vec4(c.rgb * c.a, c.a) * alpha;
}`;
const GradientVertex = `#version 300 es
uniform vec2 box, size, at; uniform vec4 mx; out vec2 t;
void main() {
  t = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 p = t * box, s = vec2(mx.x * p.x + mx.z * p.y, mx.y * p.x + mx.w * p.y) + at;
  gl_Position = vec4(s.x / size.x * 2. - 1., 1. - s.y / size.y * 2., 0., 1.);
}`;
const FlatVertex = `#version 300 es
in vec2 corner; uniform vec2 size; void main() { gl_Position = vec4(corner.x / size.x * 2. - 1., 1. - corner.y / size.y * 2., 0., 1.); }`;
const Flat = `#version 300 es
precision highp float; uniform vec4 color; out vec4 o; void main() { o = color; }`;

/** What a layer goes through: its own picture in, the changed one out. `uv` is a place in the widget's box, 0 to 1. */
const Change = `#version 300 es
precision highp float;
uniform sampler2D src, cut; uniform int kind; uniform vec2 size, box, at; uniform vec4 mx, inv, p, q; uniform bool sheet; out vec4 o;
vec2 toUv(vec2 s) { s -= at; return vec2(inv.x * s.x + inv.z * s.y, inv.y * s.x + inv.w * s.y) / box; }
vec4 look(vec2 uv) {
  vec2 l = uv * box, s = vec2(mx.x * l.x + mx.z * l.y, mx.y * l.x + mx.w * l.y) + at;
  return texture(src, vec2(s.x / size.x, 1. - s.y / size.y));
}
float noise(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  vec4 c = texelFetch(src, ivec2(gl_FragCoord.xy), 0);
  vec2 uv = toUv(vec2(gl_FragCoord.x, size.y - gl_FragCoord.y));
  if (kind == 1) { // wipe: p = direction, line, side
    float d = (dot((uv - .5) * box, p.xy) / dot(abs(p.xy), box) + .5 - p.z) * p.w;
    c *= clamp(d / max(fwidth(d), 1e-5) + .5, 0., 1.);
  } else if (kind == 2) { // light: p = direction, place; q = width, strength
    float d = abs(dot(uv - p.zw, p.xy)) / max(q.x * .5, 1e-4);
    float band = max(0., 1. - d);
    c.rgb += c.a * q.y * band * band * (3. - 2. * band);
  } else if (kind == 3) { // blur: p = direction and reach, samples
    vec4 sum = vec4(0.); float n = p.z;
    for (float i = 0.; i < n; i++) sum += look(uv + p.xy * (i / (n - 1.) - .5));
    c = sum / n;
  } else if (kind == 4) { // glitch: p = offset and size in the box, q = strength, moment
    vec2 g = (uv * box - p.xy) / max(p.zw, vec2(1.));
    if (all(greaterThanEqual(g, vec2(0.))) && all(lessThanEqual(g, vec2(1.)))) {
      float row = floor(uv.y * 23. + noise(q.y) * 7.), pick = noise(row + q.y * 17.);
      float push = pick > .55 ? (noise(row * 3. + q.y) - .5) * .16 * min(q.x, 4.) : 0., split = .006 * min(q.x, 6.);
      vec4 a = look(uv + vec2(push + split, 0.)), b = look(uv + vec2(push, 0.)), d = look(uv + vec2(push - split, 0.));
      c = vec4(a.r, b.g, d.b, max(b.a, max(a.a, d.a) * .8));
    }
  } else if (kind == 5) { // color: brightness, contrast, saturation
    vec3 v = c.a > 0. ? c.rgb / c.a : vec3(0.);
    v *= p.x; v = (v - .5) * p.y + .5; v = mix(vec3(dot(v, vec3(.2126, .7152, .0722))), v, p.z);
    c.rgb = max(v, 0.) * c.a;
  } else if (kind == 6) { // mask: the uv is the mask's own
    vec2 e = uv * (1. - uv), f = max(fwidth(uv), 1e-6);
    vec2 inside = clamp(min(uv, 1. - uv) / f + .5, 0., 1.);
    float a = inside.x * inside.y * (sheet ? texture(cut, uv).a : 1.);
    c *= p.x > 0. ? 1. - a : a;
  } else if (kind == 7) { // fill: color, how much of the layer's own color stays
    c.rgb = mix(p.rgb * c.a, c.rgb, p.w);
  }
  o = c;
}`;

const turned = (angle: number): [number, number] => [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];

export class AdPainter extends InkPainter {
  private readonly gradient = this.program(Gradient, GradientVertex);
  private readonly flat = this.program(Flat, FlatVertex);
  private readonly change = this.program(Change, Fullscreen);
  private readonly corners = this.gl.createBuffer()!;
  private readonly where = new Map<string, WebGLUniformLocation | null>();
  /** Pictures for groups, used again from frame to frame. */
  private readonly spare: Target[] = [];
  private moment = 0;
  /** The video layers' pictures of this moment, by the name their widget has for its file. */
  private readonly films = new Map<string, Tex>();

  /** Takes a video's picture as it is now, or a drawn one that stands for it. */
  film(name: string, from: HTMLVideoElement | HTMLCanvasElement | ImageBitmap): void {
    const gl = this.gl, [w, h] = from instanceof HTMLVideoElement ? [from.videoWidth, from.videoHeight] : [from.width, from.height], was = this.films.get(name);
    if (!w || !h) return;
    const put = () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, from);
    if (!was || was.w !== w || was.h !== h) {
      if (was) gl.deleteTexture(was.tex);
      this.films.set(name, this.texture(w, h, put));
      return;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, was.tex);
    put();
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  private set(program: WebGLProgram, name: string, ...v: number[]): void {
    const gl = this.gl, key = `${program === this.change ? "c" : program === this.flat ? "f" : "g"}.${name}`;
    if (!this.where.has(key)) this.where.set(key, gl.getUniformLocation(program, name));
    const at = this.where.get(key)!;
    if (v.length === 1) gl.uniform1f(at, v[0]!);
    else if (v.length === 2) gl.uniform2f(at, v[0]!, v[1]!);
    else gl.uniform4f(at, v[0]!, v[1]!, v[2]!, v[3]!);
  }
  private int(program: WebGLProgram, name: string, v: number): void {
    const key = `i.${name}`;
    if (!this.where.has(key)) this.where.set(key, this.gl.getUniformLocation(program, name));
    this.gl.uniform1i(this.where.get(key)!, v);
  }

  protected override family(key: string): string {
    return `REDcode ${key}`;
  }

  textSize(text: string, key: string, size: number): { w: number; h: number } {
    const lines = text.split("\n");
    return { w: Math.max(...lines.map((l) => this.width(l, key, size))), h: lines.length * size * FontLine.height };
  }

  /** Forgets the pictures of the file before: ads share few of them, and a list of ads would fill the graphics card. */
  clear(): void {
    for (const t of this.parts.values()) this.gl.deleteTexture(t.tex);
    this.parts.clear();
  }

  private borrow(w: number, h: number): Target {
    const gl = this.gl, t = this.spare.pop() ?? this.target();
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame);
    if (t.w !== w || t.h !== h) {
      gl.deleteTexture(t.tex);
      Object.assign(t, { tex: gl.createTexture(), w, h });
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.SRGB8_ALPHA8, w, h);
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
      for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    }
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return t;
  }

  /** The matrix of a piece in the canvas's pixels. */
  private onCanvas(m: Matrix): Matrix {
    const { k, x, y } = this.view;
    return [m[0] * k, m[1] * k, m[2] * k, m[3] * k, (m[4] - x) * k, (m[5] - y) * k];
  }

  /** Draws the ad at a moment, `t` in seconds, into the canvas. */
  draw(scene: AdScene, t: number, view?: InkView): void {
    const { width, height } = this.canvas;
    this.moment = Math.floor(t * 18);
    this.begin(view ?? { x: 0, y: 0, k: width / scene.w }, this.whole, width, height, scene);
    const stack: { target: Target; group: InkDrawable }[] = [];
    const list = scene.at(t, this);
    for (const d of list) {
      if (d.kind === "group") stack.push({ target: this.borrow(width, height), group: d });
      else if (d.kind === "end") {
        const { target, group } = stack.pop()!;
        this.finishGroup(target, group, stack[stack.length - 1]?.target ?? this.whole);
      } else this.piece(scene, d);
    }
    this.end();
  }

  private piece(scene: AdScene, d: InkDrawable): void {
    const alpha = Math.max(0, Math.min(1, d.opacity * d.around));
    if (alpha <= 0) return;
    const { gl } = this;
    switch (d.kind) {
      case "rect":
        this.paint(d.m, [0, 0, d.w, d.h], undefined, [0, 0, 1, 1], d.tint, alpha);
        break;
      case "image": {
        const key = partKey(d.atlas ?? "", d.part ?? ""), tex = this.parts.get(key);
        if (tex) this.picture(d.m, d, tex, d.nineSlice ? (scene.file.parts[key] as InkPart).slice : undefined, d.tint, alpha);
        break;
      }
      case "video": {
        const film = this.films.get(d.video ?? "");
        if (film) this.picture(d.m, d, film, undefined, d.tint, alpha);
        break;
      }
      case "text": {
        const x = d.text!, key = fontKey(x.family ?? "", x.weight ?? ""), h = x.size * FontLine.height;
        const lines = x.value.split("\n"), top = (d.h - lines.length * h) * (x.down === "Center" ? 0.5 : x.down === "Bottom" ? 1 : 0);
        lines.forEach((line, i) => {
          const tex = this.written(line, key, x.size, this.view.k * Math.hypot(d.m[2], d.m[3])), w = this.width(line, key, x.size);
          const left = x.align === "Center" ? (d.w - w) / 2 : x.align === "Right" ? d.w - w : 0;
          if (tex) this.paint(d.m, [left, top + i * h, w, h], tex, [0, 0, 1, 1], d.tint, alpha);
        });
        break;
      }
      case "gradient": {
        const m = this.onCanvas(d.m), g = d.gradient!, p = this.gradient;
        gl.useProgram(p);
        const color = (c: Rgba): [number, number, number, number] => [linear(c[0]) * linear(d.tint[0]), linear(c[1]) * linear(d.tint[1]), linear(c[2]) * linear(d.tint[2]), c[3] * d.tint[3]];
        this.set(p, "box", d.w, d.h);
        this.set(p, "size", this.canvas.width, this.canvas.height);
        this.set(p, "at", m[4], m[5]);
        this.set(p, "mx", m[0], m[1], m[2], m[3]);
        this.set(p, "from", ...color(g.from));
        this.set(p, "to", ...color(g.to));
        this.set(p, "dir", ...inkDown(g.angle));
        this.set(p, "alpha", alpha);
        this.int(p, "around", g.round ? 1 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.useProgram(this.quad);
        break;
      }
      case "circle": {
        const n = 48, points = Array.from({ length: n }, (_, i): [number, number] => [(d.w / 2) * (1 + Math.cos((i / n) * 2 * Math.PI)), (d.h / 2) * (1 + Math.sin((i / n) * 2 * Math.PI))]);
        this.fan(d, points, alpha);
        break;
      }
      case "shape":
        this.fan(d, d.points ?? [], alpha);
        break;
      case "border": {
        const s = Math.min(d.thickness ?? 1, d.w / 2, d.h / 2);
        for (const b of [[0, 0, d.w, s], [0, d.h - s, d.w, s], [0, s, s, d.h - 2 * s], [d.w - s, s, s, d.h - 2 * s]] as const) this.paint(d.m, [...b], undefined, [0, 0, 1, 1], d.tint, alpha);
        break;
      }
    }
  }

  private fan(d: InkDrawable, points: readonly [number, number][], alpha: number): void {
    if (points.length < 3) return;
    const { gl } = this, m = this.onCanvas(d.m);
    gl.useProgram(this.flat);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points.flatMap(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]])), gl.STREAM_DRAW);
    const at = gl.getAttribLocation(this.flat, "corner");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    this.set(this.flat, "size", this.canvas.width, this.canvas.height);
    const a = alpha * d.tint[3];
    this.set(this.flat, "color", linear(d.tint[0]) * a, linear(d.tint[1]) * a, linear(d.tint[2]) * a, a);
    gl.drawArrays(gl.TRIANGLE_FAN, 0, points.length);
    gl.disableVertexAttribArray(at);
    gl.useProgram(this.quad);
  }

  /** Puts a group's picture through its effects and its mask, then onto what lies below it. */
  private finishGroup(target: Target, group: InkDrawable, below: Target): void {
    const { gl } = this, passes: (() => void)[] = [];
    const p = this.change;
    const box = (d: InkDrawable) => {
      const m = this.onCanvas(d.m), det = m[0] * m[3] - m[1] * m[2] || 1e-9;
      this.set(p, "box", Math.max(d.w, 1e-3), Math.max(d.h, 1e-3));
      this.set(p, "at", m[4], m[5]);
      this.set(p, "mx", m[0], m[1], m[2], m[3]);
      this.set(p, "inv", m[3] / det, -m[1] / det, -m[2] / det, m[0] / det);
    };
    for (const e of group.effects ?? []) {
      const set = this.effect(e);
      if (set) passes.push(() => (box(group), set()));
    }
    const mask = group.mask;
    if (mask)
      passes.push(() => {
        const cut = this.parts.get(partKey(mask.atlas ?? "", mask.part ?? ""));
        box(mask);
        this.int(p, "kind", 6);
        this.int(p, "sheet", cut ? 1 : 0);
        this.set(p, "p", mask.invert ? 1 : 0, 0, 0, 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, cut?.tex ?? null);
      });
    if (!passes.length) passes.push(() => this.int(p, "kind", 0));
    let from = target;
    passes.forEach((pass, i) => {
      const last = i === passes.length - 1;
      let to = below;
      if (last) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, below.frame);
        gl.enable(gl.BLEND);
      } else {
        to = this.borrow(target.w, target.h);
        gl.disable(gl.BLEND);
      }
      gl.useProgram(p);
      this.int(p, "src", 0);
      this.int(p, "cut", 1);
      this.set(p, "size", target.w, target.h);
      pass();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, from.tex);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.spare.push(from);
      from = to;
    });
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.enable(gl.BLEND);
    gl.useProgram(this.quad);
  }

  /** The settings of an effect, or nothing for one that does nothing now. */
  private effect(e: InkEffectOn): (() => void) | undefined {
    const p = this.change, n = (k: string) => Number(e[k]) || 0;
    switch (e.$type) {
      case "inkLinearWipeEffect": {
        const [x, y] = inkDown(n("angle")), flip = wipeTurned(n("angle"));
        return () => {
          this.int(p, "kind", 1);
          this.set(p, "p", flip ? -x : x, flip ? -y : y, n("transition"), flip ? -1 : 1);
        };
      }
      case "inkLightSweepEffect":
        if (!n("intensity")) return undefined;
        return () => {
          this.int(p, "kind", 2);
          this.set(p, "p", ...turned(n("angle")), n("positionX"), n("positionY"));
          this.set(p, "q", n("width"), n("intensity"), 0, 0);
        };
      case "inkBoxBlurEffect":
        if (!n("intensity")) return undefined;
        return () => {
          const across = plainText(e.blurDimension) !== "Vertical";
          this.int(p, "kind", 3);
          this.set(p, "p", across ? n("intensity") : 0, across ? 0 : n("intensity"), Math.max(2, Math.min(48, n("samples"))), 0);
        };
      case "inkGlitchEffect":
        if (!n("intensity")) return undefined;
        return () => {
          this.int(p, "kind", 4);
          this.set(p, "p", n("offsetX"), n("offsetY"), n("sizeX"), n("sizeY"));
          this.set(p, "q", n("intensity"), this.moment % 97, 0, 0);
        };
      case "inkColorCorrectionEffect":
        return () => {
          this.int(p, "kind", 5);
          this.set(p, "p", n("brightness"), n("contrast"), n("saturation"), 0);
        };
      default:
        return undefined;
    }
  }
}
const plainText = (v: unknown): string => String((v as { $value?: string } | undefined)?.$value ?? v);
