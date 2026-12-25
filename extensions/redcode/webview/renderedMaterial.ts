// EDGEmat's rendered materials as three.js materials, for the mesh viewer and the sector view (REDcode #6,
// #42's glass and glow, and #43's live shader). Every field is optional: an older EDGEmat sends no opacity,
// emissive or live, and the material is as before.

import * as THREE from "three";

/** EDGEmat's per-pixel material (REDcode #43), its images as base64 PNG. */
export interface LiveMaps {
  /** The contract's version: a `live` of another version is ignored and the baked maps are drawn. */
  version: number;
  /**
   * GLSL ES 3.0 declarations, every uniform it uses included, and one function:
   * void edgematSurface(vec2 uv, inout vec4 color, inout float roughness, inout float metalness, inout vec3 normal);
   */
  glsl: string;
  /** sampler2DArray uniforms by name: one PNG per layer, all of one size. */
  arrays: Record<string, { layers: string[]; colour: boolean; repeat: boolean }>;
  /** sampler2D uniforms by name. */
  textures?: Record<string, { png: string; colour: boolean; repeat: boolean }>;
  /** float, vec2 to vec4 and float array uniforms by name. */
  uniforms: Record<string, number | number[]>;
}

/** Baked PBR maps for a material, as base64 PNG, from EDGEmat through the host. */
export interface RenderedMaps {
  baseColor?: string;
  normal?: string;
  roughness?: string;
  metalness?: string;
  /** 0 to 1: see-through, with baseColor as the tint (glass). */
  opacity?: number;
  /** The glow's colour, black where it does not glow. */
  emissive?: string;
  /** How bright the glow is (1 at the dimmest glow the game shows). */
  emissiveIntensity?: number;
  fidelity?: "approximate" | "checked";
  /** EDGEmat's shader: drawn per pixel in place of the baked maps, which stay as the fallback. */
  live?: LiveMaps;
  /** 0 to 1: a lacquer over the paint, as a car body's coat (REDcode #46). */
  clearcoat?: number;
  /** Where the coat is: white on the coated layers (three.js reads its red channel). Everywhere when absent. */
  clearcoatMap?: string;
  /** The lacquer's roughness, small (about 0.03). */
  clearcoatRoughness?: number;
  /** The lacquer's own colour over the paint, facing the camera and at a low angle, each 0 to 1 as the game's material has it; `bias` is the power it turns by. */
  coatTint?: { facing: number[]; grazing: number[]; bias: number };
  /** Grey, where the material shows: white shows, black is clear (a mesh decal, REDcode #48). */
  alphaMap?: string;
  /** A patch lying on the surface beneath it (a mesh decal, #48): drawn over that surface without flicker. */
  decal?: boolean;
}

/** How far a decal is pulled toward the camera in depth, so it wins over the surface it lies on (#48). */
const DecalOffset = { factor: -1, units: -4 };
/** Pixels below this alpha are not drawn at all, so a decal's clear parts leave nothing behind (#48). */
const DecalAlphaTest = 0.01;
/** A cut-out shows where its alpha is over this (REDcode #50). */
const CutOutAlphaTest = 0.5;

/** The line of three.js's physical material that lays the coat over the paint. */
const CoatOverPaint = "outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc )";

/**
 * How the game finishes coated paint, as the owner matched it by eye with sliders against the Type-66 Avenger in the
 * game (2026-12-17: "exactly like the game"). The game's shader was not read.
 */
const PaintFinish = {
  /**
   * Paint this rough is a full mirror (the Avenger's silver, 0.22 in EDGEmat's map). Rougher paint keeps the rest of
   * its roughness, so a satin or a burnt look (0.87) does not turn to chrome; how those look in the game is not checked.
   */
  mirror: 0.22,
  /**
   * What the coat reflects facing the camera: the owner's value over paint as bright as that silver, down to a plain
   * lacquer's over dark paint. In the owner's picture the purple stripe is about a third as bright as the silver beside
   * it under the same sky, which is plain lacquer; with one value for both, dark paint looked washed out.
   */
  reflection: { bright: 0.27, dark: 0.04, silver: 0.5 },
  /** How much of the coat's own colour shows. */
  tint: 0.33,
  /** The power the colour turns by, over the material's own `bias`. */
  turn: 2.59,
};

/** A car body's coat (#46), kept on the material for its shader. */
interface Coat {
  facing: THREE.Vector3;
  grazing: THREE.Vector3;
  bias: number;
}

/** True when the material is drawn with a coat, as car paint is. */
export function isCoated(m: THREE.Material): boolean {
  return !!(m.userData as { coat?: Coat }).coat;
}

/**
 * Car paint under its coat (#46): the paint as smooth as the game shows it, a coat that reflects more than plain
 * lacquer, and the coat's two colours, one facing the camera and another at a low angle (the Avenger's blue).
 */
function finishCoat(m: THREE.MeshStandardMaterial, shader: THREE.WebGLProgramParametersWithUniforms): void {
  const coat = (m.userData as { coat?: Coat }).coat;
  if (!coat) return;
  shader.uniforms.coatFacing = { value: coat.facing };
  shader.uniforms.coatGrazing = { value: coat.grazing };
  shader.uniforms.coatTurn = { value: coat.bias * PaintFinish.turn };
  const f = (n: number) => n.toFixed(4);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <clearcoat_pars_fragment>", "#include <clearcoat_pars_fragment>\nuniform vec3 coatFacing;\nuniform vec3 coatGrazing;\nuniform float coatTurn;")
    .replace(
      "#include <lights_physical_fragment>",
      `#include <lights_physical_fragment>
	float paintRoughness = max( ( roughnessFactor - ${f(PaintFinish.mirror)} ) / ${f(1 - PaintFinish.mirror)}, 0.0525 );
	material.roughness = mix( material.roughness, min( paintRoughness + geometryRoughness, 1.0 ), material.clearcoat );
	float paintShine = clamp( dot( material.specularColor, vec3( 0.2126, 0.7152, 0.0722 ) ) / ${f(PaintFinish.reflection.silver)}, 0.0, 1.0 );
	material.clearcoatF0 = vec3( mix( ${f(PaintFinish.reflection.dark)}, ${f(PaintFinish.reflection.bright)}, paintShine ) );`,
    )
    .replace(
      CoatOverPaint,
      `outgoingLight *= mix( vec3( 1.0 ), mix( coatFacing, coatGrazing, pow( 1.0 - dotNVcc, coatTurn ) ), material.clearcoat * ${f(PaintFinish.tint)} );\n\t\t${CoatOverPaint}`,
    );
}

/** A colour of three numbers, each held to 0 to 1; undefined when it is not one. */
function tintOf(v: unknown): THREE.Vector3 | undefined {
  if (!Array.isArray(v) || v.length < 3 || v.some((n) => typeof n !== "number" || !Number.isFinite(n))) return undefined;
  const [x, y, z] = v.map((n: number) => Math.min(1, Math.max(0, n)));
  return new THREE.Vector3(x, y, z);
}

/** A texture from a base64 PNG, in sRGB for colour maps; null for none. */
export type TextureOf = (png: string | undefined, colour: boolean) => Promise<THREE.Texture | null>;

/** The live material's version this REDcode draws. */
export const LiveVersion = 1;

/** The material for one rendered material. */
export async function renderedMaterial(r: RenderedMaps, texture: TextureOf): Promise<THREE.MeshStandardMaterial> {
  const params: THREE.MeshStandardMaterialParameters = {
    map: await texture(r.baseColor, true),
    normalMap: await texture(r.normal, false),
    roughnessMap: await texture(r.roughness, false),
    metalnessMap: await texture(r.metalness, false),
    roughness: 1,
    metalness: r.metalness ? 1 : 0,
    side: THREE.DoubleSide,
  };
  // A coat (#46) needs three.js's physical material, which is the standard one with more on top: the live
  // shader (#43) hooks the same chunks in both, so a coated material can be live too.
  const coat = typeof r.clearcoat === "number" && r.clearcoat > 0 ? Math.min(1, r.clearcoat) : 0;
  const m: THREE.MeshStandardMaterial = coat
    ? new THREE.MeshPhysicalMaterial({
        ...params,
        clearcoat: coat,
        clearcoatMap: await texture(r.clearcoatMap, false),
        clearcoatRoughness: typeof r.clearcoatRoughness === "number" ? Math.min(1, Math.max(0, r.clearcoatRoughness)) : 0.03,
      })
    : new THREE.MeshStandardMaterial(params);
  if (coat) {
    const bias = r.coatTint?.bias;
    m.userData.coat = { facing: tintOf(r.coatTint?.facing) ?? new THREE.Vector3(1, 1, 1), grazing: tintOf(r.coatTint?.grazing) ?? new THREE.Vector3(1, 1, 1), bias: typeof bias === "number" && bias > 0 ? bias : 1 } satisfies Coat;
    asBaked(m);
  }
  if (typeof r.opacity === "number" && r.opacity < 1) {
    // Glass: drawn after the solid parts, and not hiding what is behind it.
    m.transparent = true;
    m.opacity = Math.max(0, r.opacity);
    m.depthWrite = false;
  }
  const alpha = await texture(r.alphaMap, false);
  if (alpha && r.decal === true) {
    // A decal's shape: blended at its soft edges; three draws see-through materials after the solid ones, so
    // the surface beneath is always there first.
    m.alphaMap = alpha;
    m.transparent = true;
    m.depthWrite = false;
    m.alphaTest = DecalAlphaTest;
  } else if (alpha) {
    // A cut-out (hair cards, leaves, a fence, REDcode #50): drawn where the map is over half, not blended, so it
    // writes depth like a solid part. Blended without depth, a mesh's cards drew in the order of its triangles and
    // its parts, not by distance: Takemura's dark scalp covered the hair in front of it (EDGEweb, 2026-12-10).
    // Both sides are drawn, as for every rendered material.
    m.alphaMap = alpha;
    m.alphaTest = CutOutAlphaTest;
    m.alphaToCoverage = true;
  }
  if (r.decal === true) {
    m.polygonOffset = true;
    m.polygonOffsetFactor = DecalOffset.factor;
    m.polygonOffsetUnits = DecalOffset.units;
    // A solid decal (no alphaMap) is drawn with the solid parts, in any order, so it keeps writing depth: the
    // offset alone keeps it in front of the surface.
  }
  const glow = await texture(r.emissive, true);
  if (glow) {
    // Lit or not, the glow shows: it does not go dark with the light turned down.
    m.emissiveMap = glow;
    m.emissive = new THREE.Color(0xffffff);
    m.emissiveIntensity = typeof r.emissiveIntensity === "number" && r.emissiveIntensity > 0 ? r.emissiveIntensity : 1;
  }
  if (r.live && r.live.version === LiveVersion && typeof r.live.glsl === "string" && r.live.glsl.includes("edgematSurface")) {
    try {
      await makeLive(m, r.live);
    } catch (e) {
      // An image that does not decode: the baked maps stay.
      report(`EDGEmat's live material could not be set up, so its baked maps are shown: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return m;
}

// ---- the live shader (REDcode #43) ----

interface LiveState {
  key: string;
  uniforms: Record<string, THREE.IUniform>;
  textures: THREE.Texture[];
  failed: boolean;
}

/** Live materials by the key written into their shader, so a shader that fails can be traced to them. */
const byKey = new Map<string, Set<THREE.MeshStandardMaterial>>();
let report: (line: string) => void = (line) => console.warn(line);

/** True when the material runs EDGEmat's shader (not fallen back to the baked maps). */
export function isLive(m: THREE.Material): boolean {
  const s = (m.userData as { live?: LiveState }).live;
  return !!s && !s.failed;
}

/**
 * Sets a live material's numbers without building it again (EDGEmat's `onDidChangeMaterials` with
 * `uniforms`), so a slider drag redraws at once. False when the material is not live or does not declare
 * one of the names: then ask for the materials again.
 */
export function setLiveUniforms(m: THREE.Material, values: Record<string, number | number[]>): boolean {
  const s = (m.userData as { live?: LiveState }).live;
  if (!s || s.failed) return false;
  for (const name of Object.keys(values)) if (!(name in s.uniforms)) return false;
  for (const [name, v] of Object.entries(values)) s.uniforms[name].value = Array.isArray(v) ? [...v] : v;
  return true;
}

/** Frees a live material's own textures (the material itself is the caller's to dispose). */
export function disposeLive(m: THREE.Material): void {
  const s = (m.userData as { live?: LiveState }).live;
  if (!s) return;
  for (const t of s.textures) t.dispose();
  s.textures = [];
  byKey.get(s.key)?.delete(m as THREE.MeshStandardMaterial);
}

/**
 * Catches shaders that do not compile: a live material whose shader fails goes back to its baked maps, and
 * the GLSL error goes to `log` (REDcode's output channel), for EDGEmat to fix. Other shaders' errors are
 * written to the console as three does. Call once per renderer.
 */
export function watchShaderErrors(renderer: THREE.WebGLRenderer, log: (line: string) => void): void {
  report = log;
  renderer.debug.checkShaderErrors = true;
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    const source = gl.getShaderSource(fs) ?? "";
    const key = /\/\/ edgemat-live (\S+)/.exec(source)?.[1];
    const logs = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter((x) => x && x.trim()).join("\n");
    if (!key || !byKey.has(key)) {
      console.error(`three.js: a shader did not compile\n${logs}`);
      return;
    }
    log(`EDGEmat's live material did not compile, so its baked maps are shown:\n${logs.trim()}`);
    for (const m of byKey.get(key) ?? []) fallBack(m);
    byKey.delete(key);
  };
}

// The colour before any light: read last, so it holds for three's own materials, EDGEmat's live ones and coats alike.
THREE.ShaderChunk.opaque_fragment = `#ifdef REDCODE_COLOUR_ONLY
	outgoingLight = diffuseColor.rgb;
#endif
${THREE.ShaderChunk.opaque_fragment}`;

/** Colour only (REDcode issue #56): the colour as the maps have it, with no light, shine, shadow or glow, to hold beside another picture. */
export function setColourOnly(m: THREE.Material, on: boolean): void {
  if ((m.defines?.REDCODE_COLOUR_ONLY !== undefined) === on) return;
  const defines = { ...m.defines };
  if (on) defines.REDCODE_COLOUR_ONLY = "";
  else delete defines.REDCODE_COLOUR_ONLY;
  m.defines = defines;
  m.toneMapped = !on;
  m.needsUpdate = true;
}

/** The material without the live shader: three.js's own, with a car body's finish when it has a coat. */
function asBaked(m: THREE.MeshStandardMaterial): void {
  const coated = isCoated(m);
  m.onBeforeCompile = (shader) => finishCoat(m, shader);
  m.customProgramCacheKey = () => (coated ? "edgemat-baked-coat" : "edgemat-baked");
}

function fallBack(m: THREE.MeshStandardMaterial): void {
  const s = (m.userData as { live?: LiveState }).live;
  if (!s || s.failed) return;
  s.failed = true;
  asBaked(m);
  m.needsUpdate = true;
}

/** A short, stable key for a shader's text. */
function hashOf(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16);
}

async function pixelsOf(b64: string, size?: { w: number; h: number }): Promise<{ w: number; h: number; data: Uint8ClampedArray }> {
  const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  const w = size?.w ?? bitmap.width;
  const h = size?.h ?? bitmap.height;
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return { w, h, data: ctx.getImageData(0, 0, w, h).data };
}

function sampled(t: THREE.Texture, colour: boolean, repeat: boolean): THREE.Texture {
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** The layers as one array texture. Rows run top to bottom, as the PNGs and the glTF UVs do (no flip). */
async function arrayTexture(spec: { layers: string[]; colour: boolean; repeat: boolean }): Promise<THREE.DataArrayTexture> {
  if (!spec.layers.length) throw new Error("an array with no layers");
  const first = await pixelsOf(spec.layers[0]);
  const layer = first.w * first.h * 4;
  const data = new Uint8Array(layer * spec.layers.length);
  data.set(first.data, 0);
  for (let i = 1; i < spec.layers.length; i++) data.set((await pixelsOf(spec.layers[i], first)).data, i * layer);
  const t = new THREE.DataArrayTexture(data, first.w, first.h, spec.layers.length);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  return sampled(t, spec.colour, spec.repeat) as THREE.DataArrayTexture;
}

async function planeTexture(spec: { png: string; colour: boolean; repeat: boolean }): Promise<THREE.DataTexture> {
  const p = await pixelsOf(spec.png);
  const t = new THREE.DataTexture(new Uint8Array(p.data), p.w, p.h, THREE.RGBAFormat, THREE.UnsignedByteType);
  return sampled(t, spec.colour, spec.repeat) as THREE.DataTexture;
}

/** A flat normal, so three keeps the tangent frame the shader's normal is turned by. */
function flatNormal(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.needsUpdate = true;
  return t;
}

const TangentMapRead = "vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;";

async function makeLive(m: THREE.MeshStandardMaterial, live: LiveMaps): Promise<void> {
  const textures: THREE.Texture[] = [];
  const uniforms: Record<string, THREE.IUniform> = {};
  for (const [name, spec] of Object.entries(live.arrays ?? {})) {
    const t = await arrayTexture(spec);
    textures.push(t);
    uniforms[name] = { value: t };
  }
  for (const [name, spec] of Object.entries(live.textures ?? {})) {
    const t = await planeTexture(spec);
    textures.push(t);
    uniforms[name] = { value: t };
  }
  for (const [name, v] of Object.entries(live.uniforms ?? {})) uniforms[name] = { value: Array.isArray(v) ? [...v] : v };
  if (!m.normalMap) {
    const flat = flatNormal();
    textures.push(flat);
    m.normalMap = flat;
  }
  const key = hashOf(live.glsl);
  const state: LiveState = { key, uniforms, textures, failed: false };
  m.userData.live = state;
  let set = byKey.get(key);
  if (!set) byKey.set(key, (set = new Set()));
  set.add(m);

  const normalChunk = THREE.ShaderChunk.normal_fragment_maps.replace(TangentMapRead, "vec3 mapN = edgematNormal;");
  const coated = isCoated(m);
  m.customProgramCacheKey = () => `edgemat-live-${key}${coated ? "-coat" : ""}`;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <uv_pars_vertex>", "#include <uv_pars_vertex>\nvarying vec2 vEdgematUv;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\n\tvEdgematUv = uv;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <uv_pars_fragment>", `#include <uv_pars_fragment>\nvarying vec2 vEdgematUv;\n// edgemat-live ${key}\n${live.glsl}\n`)
      // After three's own colour, roughness and metal reads (the baked maps): EDGEmat's surface replaces them.
      .replace(
        "#include <metalnessmap_fragment>",
        "#include <metalnessmap_fragment>\n\tvec3 edgematNormal = vec3( 0.0, 0.0, 1.0 );\n\tedgematSurface( vEdgematUv, diffuseColor, roughnessFactor, metalnessFactor, edgematNormal );",
      )
      .replace("#include <normal_fragment_maps>", normalChunk);
    finishCoat(m, shader);
  };
  m.needsUpdate = true;
}
