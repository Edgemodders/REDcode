// EDGEmat's rendered materials as three.js materials, for the mesh viewer and the sector view (REDcode #6, and
// #42's glass and glow). Every field is optional: an older EDGEmat sends no opacity or emissive, and the
// material is as before.

import * as THREE from "three";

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
}

/** A texture from a base64 PNG, in sRGB for colour maps; null for none. */
export type TextureOf = (png: string | undefined, colour: boolean) => Promise<THREE.Texture | null>;

/** The material for one rendered material. */
export async function renderedMaterial(r: RenderedMaps, texture: TextureOf): Promise<THREE.MeshStandardMaterial> {
  const m = new THREE.MeshStandardMaterial({
    map: await texture(r.baseColor, true),
    normalMap: await texture(r.normal, false),
    roughnessMap: await texture(r.roughness, false),
    metalnessMap: await texture(r.metalness, false),
    roughness: 1,
    metalness: r.metalness ? 1 : 0,
    side: THREE.DoubleSide,
  });
  if (typeof r.opacity === "number" && r.opacity < 1) {
    // Glass: drawn after the solid parts, and not hiding what is behind it.
    m.transparent = true;
    m.opacity = Math.max(0, r.opacity);
    m.depthWrite = false;
  }
  const glow = await texture(r.emissive, true);
  if (glow) {
    // Lit or not, the glow shows: it does not go dark with the light turned down.
    m.emissiveMap = glow;
    m.emissive = new THREE.Color(0xffffff);
    m.emissiveIntensity = typeof r.emissiveIntensity === "number" && r.emissiveIntensity > 0 ? r.emissiveIntensity : 1;
  }
  return m;
}
