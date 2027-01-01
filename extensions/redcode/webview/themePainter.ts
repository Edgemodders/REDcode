// Draws the game's screens in a theme's colors, the few pictures too that are red themselves (docs/design/theme-editor.md,
// TH3). Those are repainted on the graphics card, with the same table of colors that Apply paints the files with.

import { partKey } from "../src/inkTypes";
import { RedSheets, type ShiftTable } from "../src/themeRecolor";
import { AdPainter } from "./adDraw";
import { Fullscreen, type Tex } from "./inkDraw";

// The game keeps a color already multiplied by its opacity, in display values, and a texture reads as linear light.
const Recolor = `#version 300 es
precision highp float; precision highp sampler3D; uniform sampler2D tex; uniform sampler3D table; uniform float steps; out vec4 o;
vec3 shown(vec3 c) { return mix(1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, c * 12.92, lessThanEqual(c, vec3(.0031308))); }
vec3 light(vec3 c) { return mix(pow((max(c, 0.) + .055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(.04045))); }
void main() {
  vec4 c = texelFetch(tex, ivec2(gl_FragCoord.xy), 0);
  if (c.a <= 0. || dot(c.rgb, vec3(1.)) <= 0.) { o = c; return; }
  vec3 at = sqrt(clamp(shown(c.rgb) / c.a, 0., 1.));
  o = vec4(light(texture(table, (at * (steps - 1.) + .5) / steps).rgb * c.a), c.a);
}`;

const isRed = (key: string): boolean => RedSheets.some((s) => (s.parts === "all" ? key.startsWith(partKey(s.atlas, "")) : s.parts.some((p) => key === partKey(s.atlas, p))));

/** The fonts of a theme, by `fontKey`: the page's name for one of the modder's, and how large its text is. */
export type ShownFonts = ReadonlyMap<string, { face?: string; size: number }>;

export class ThemePainter extends AdPainter {
  private fonts: ShownFonts = new Map();
  private faces = "";
  private readonly recolor = this.program(Recolor, Fullscreen);
  private readonly frame = this.gl.createFramebuffer()!;
  private readonly table = this.gl.createTexture()!;
  /** The red pictures as the game has them. */
  private readonly plain = new Map<string, Tex>();

  use(fonts: ShownFonts): void {
    const faces = [...fonts].map(([key, f]) => `${key} ${f.face ?? ""}`).join();
    if (faces !== this.faces) this.forgetLetters();
    this.faces = faces;
    this.fonts = fonts;
  }
  sizeOf(key: string): number {
    return this.fonts.get(key)?.size ?? 1;
  }
  protected override family(key: string): string {
    return this.fonts.get(key)?.face ?? super.family(key);
  }
  override textSize(text: string, key: string, size: number): { w: number; h: number } {
    return super.textSize(text, key, size * this.sizeOf(key));
  }

  /** Shows the red pictures as a theme has them, or without a table as the game does. */
  shift(table: ShiftTable | undefined): void {
    const { gl, parts, plain } = this;
    for (const [key, own] of plain) {
      const now = parts.get(key);
      if (now && now !== own) gl.deleteTexture(now.tex);
      parts.set(key, own);
    }
    if (!table) return;
    const { steps } = table, bytes = new Uint8Array(steps ** 3 * 4).fill(255), blend = gl.isEnabled(gl.BLEND);
    for (let i = 0; i < steps ** 3; i++) for (let k = 0; k < 3; k++) bytes[i * 4 + k] = Math.round(table.data[i * 3 + k]! * 255);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_3D, this.table);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, steps, steps, steps, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, side, gl.CLAMP_TO_EDGE);
    for (const [key, part] of [...parts]) {
      if (!isRed(key)) continue;
      plain.set(key, part);
      const made = this.texture(part.w, part.h, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, part.w, part.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null));
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made.tex, 0);
      gl.viewport(0, 0, part.w, part.h);
      gl.disable(gl.BLEND);
      gl.useProgram(this.recolor);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, part.tex);
      gl.uniform1i(gl.getUniformLocation(this.recolor, "tex"), 0);
      gl.uniform1i(gl.getUniformLocation(this.recolor, "table"), 2);
      gl.uniform1f(gl.getUniformLocation(this.recolor, "steps"), steps);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
      gl.bindTexture(gl.TEXTURE_2D, made.tex);
      gl.generateMipmap(gl.TEXTURE_2D);
      parts.set(key, made);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (blend) gl.enable(gl.BLEND);
  }
}
