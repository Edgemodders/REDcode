// EDGEmat, the EDGE material editor, when it is installed (REDcode issue #6). The mesh viewer asks it
// for renderable materials and shows them; without it, the viewer keeps flat colours or a GLB's own
// textures. Found at runtime and never imported: the interface copies the shape EDGEmat proposed in
// the issue (apiVersion 1, built in EDGEmat's M4). Unverified until EDGEmat ships it.

import * as vscode from "vscode";

export const EDGEmatId = "edgemodders.edgemat";

export interface RenderedMaterial {
  /** Baked PBR maps in the mesh's UV space, as PNG bytes. */
  baseColor?: Uint8Array;
  normal?: Uint8Array;
  roughness?: Uint8Array;
  metalness?: Uint8Array;
  /** 0 to 1, for glass and other see-through materials; baseColor is then the tint (REDcode #42). */
  opacity?: number;
  /** PNG, the glow's colour in the mesh's UV space, black where it does not glow (REDcode #42). */
  emissive?: Uint8Array;
  /** How bright the glow is: EDGEmat sends 2 ** (EmissiveEV - 1), so 1 at the dimmest glow the game shows. */
  emissiveIntensity?: number;
  fidelity: "approximate" | "checked";
  /** EDGEmat's per-pixel material as a shader (REDcode #43); the baked maps above stay as the fallback. */
  live?: LiveMaterial;
  /** 0 to 1: a lacquer over the paint, as on a car body (REDcode #46). */
  clearcoat?: number;
  /** PNG, where the coat is: white on the coated layers (#46). Everywhere when absent. */
  clearcoatMap?: Uint8Array;
  /** The lacquer's roughness, small (#46). */
  clearcoatRoughness?: number;
  /** The paint's colour flop, linear 0 to 1 (#46). Passed on, not drawn yet. */
  coatTint?: { facing: number[]; grazing: number[]; bias: number };
  /** PNG, grey: where the material shows, white shows and black is clear (a mesh decal, #48). */
  alphaMap?: Uint8Array;
  /** A patch drawn over the surface beneath it (a mesh decal, #48). */
  decal?: boolean;
}

/** EDGEmat's layered material as GLSL plus its images and numbers (REDcode #43, contract version 1). */
export interface LiveMaterial {
  /** The contract's version; REDcode ignores a `live` it does not know and draws the baked maps. */
  version: number;
  /** GLSL ES 3.0 declarations (its uniforms included) and `void edgematSurface(vec2 uv, inout vec4 color, inout float roughness, inout float metalness, inout vec3 normal)`. */
  glsl: string;
  /** sampler2DArray uniforms by name: PNGs of one size each. */
  arrays: Record<string, { layers: Uint8Array[]; colour: boolean; repeat: boolean }>;
  /** sampler2D uniforms by name. */
  textures?: Record<string, { png: Uint8Array; colour: boolean; repeat: boolean }>;
  /** float, vec2 to vec4 and float array uniforms by name. */
  uniforms: Record<string, number | number[]>;
}

/** EDGEmat's change event: `uniforms`, by material, when only a live material's numbers changed (REDcode #43). */
export interface MaterialsChange {
  mesh?: string;
  materials: string[];
  uniforms?: Record<string, Record<string, number | number[]>>;
}

export interface EDGEmatApi {
  apiVersion: 1;
  /** Renderable materials for a mesh as one appearance shows it, keyed by material name. */
  renderMaterials(req: { mesh: string; appearance?: string; materials?: string[] }): Promise<Record<string, RenderedMaterial>>;
  /** Fires when a material the viewer shows changed, such as while a setup is being edited. */
  onDidChangeMaterials: vscode.Event<MaterialsChange>;
}

/** EDGEmat's API, activating EDGEmat when it is installed but not yet running; undefined without it or with another apiVersion. Call it on a user's action, such as opening a mesh, not at startup. */
export async function findEdgemat(): Promise<EDGEmatApi | undefined> {
  const ext = vscode.extensions.getExtension<Partial<EDGEmatApi> | undefined>(EDGEmatId);
  if (!ext) return undefined;
  try {
    const api = ext.isActive ? ext.exports : await ext.activate();
    return api && api.apiVersion === 1 && typeof api.renderMaterials === "function" ? (api as EDGEmatApi) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * An image for the webview as base64: PNG bytes, or (from REDcodeApi.setModelMaterials, REDcode #62) a base64 string or
 * a data: URI of one. Anything else is no image.
 */
export function imageBase64(u: unknown): string | undefined {
  if (u instanceof Uint8Array) return u.length ? Buffer.from(u.buffer, u.byteOffset, u.byteLength).toString("base64") : undefined;
  if (u instanceof ArrayBuffer) return u.byteLength ? Buffer.from(u).toString("base64") : undefined;
  if (typeof u !== "string" || !u) return undefined;
  const s = u.startsWith("data:") ? u.replace(/^data:image\/[a-z+.-]+;base64,/i, "") : u;
  return /^[A-Za-z0-9+/]+={0,2}$/.test(s) ? s : undefined;
}

/** A rendered material for the webview: each map as base64 PNG. */
export function mapsForWebview(r: RenderedMaterial): Record<string, unknown> {
  const b64 = (u?: unknown) => imageBase64(u);
  const num = (n?: number) => (typeof n === "number" && Number.isFinite(n) ? n : undefined);
  const live = r.live && typeof r.live === "object" && typeof r.live.glsl === "string" ? r.live : undefined;
  return {
    live: live
      ? {
          version: live.version,
          glsl: live.glsl,
          arrays: Object.fromEntries(Object.entries(live.arrays ?? {}).map(([k, a]) => [k, { layers: (a.layers ?? []).map((l) => b64(l)), colour: !!a.colour, repeat: a.repeat !== false }])),
          textures: Object.fromEntries(Object.entries(live.textures ?? {}).map(([k, t]) => [k, { png: b64(t.png), colour: !!t.colour, repeat: t.repeat !== false }])),
          uniforms: live.uniforms ?? {},
        }
      : undefined,
    baseColor: b64(r.baseColor),
    normal: b64(r.normal),
    roughness: b64(r.roughness),
    metalness: b64(r.metalness),
    opacity: num(r.opacity),
    emissive: b64(r.emissive),
    emissiveIntensity: num(r.emissiveIntensity),
    clearcoat: num(r.clearcoat),
    clearcoatMap: b64(r.clearcoatMap),
    clearcoatRoughness: num(r.clearcoatRoughness),
    coatTint: r.coatTint && Array.isArray(r.coatTint.facing) && Array.isArray(r.coatTint.grazing) ? r.coatTint : undefined,
    alphaMap: b64(r.alphaMap),
    decal: r.decal === true ? true : undefined,
    fidelity: r.fidelity,
  };
}

const OpenMesh = "edgemat.openMesh";

/**
 * The mesh viewer's Open in EDGEmat (REDcode issue #13): the mesh on EDGEmat's Desk with that look open.
 * Without EDGEmat, offers to install it. Run on a click, so activating EDGEmat here is fine.
 */
export async function openInEdgemat(ref: { mesh: string; appearance?: string }, log: vscode.OutputChannel): Promise<{ desk?: string; mesh?: string } | undefined> {
  const ext = vscode.extensions.getExtension(EDGEmatId);
  if (!ext) {
    const pick = await vscode.window.showInformationMessage("Open in EDGEmat needs EDGEmat, the EDGE material editor.", "Install EDGEmat");
    if (pick) {
      try {
        await vscode.commands.executeCommand("workbench.extensions.installExtension", EDGEmatId);
      } catch {
        // Not on this marketplace yet: show the search, which says so or offers it.
        await vscode.commands.executeCommand("workbench.extensions.search", EDGEmatId);
      }
    }
    return undefined;
  }
  if (!ext.isActive) await ext.activate();
  if (!(await vscode.commands.getCommands(true)).includes(OpenMesh)) {
    void vscode.window.showWarningMessage(`EDGEmat ${String((ext.packageJSON as { version?: string }).version ?? "")} cannot open meshes from REDcode yet (no ${OpenMesh}). Update EDGEmat.`);
    return undefined;
  }
  log.appendLine(`Open in EDGEmat: ${JSON.stringify(ref)}`);
  // EDGEmat 0.3.4 and later answer { desk, mesh }: the Desk entry, and for a mesh its copy there (EDGEmat #17).
  const r = await vscode.commands.executeCommand<unknown>(OpenMesh, ref);
  return r && typeof r === "object" ? (r as { desk?: string; mesh?: string }) : undefined;
}

/**
 * The game path of the mesh a Desk entry's copy stands for: the copy's path ends in it, after
 * `...\desk\items\<id>\source\archive\` (EDGEmat #17). Undefined for any other file.
 */
export function deskCopyGamePath(file: string): string | undefined {
  const m = /[\\/]desk[\\/]items[\\/][^\\/]+[\\/]source[\\/]archive[\\/](.+\.mesh)$/i.exec(file);
  return m ? m[1].replace(/\//g, "\\").toLowerCase() : undefined;
}
