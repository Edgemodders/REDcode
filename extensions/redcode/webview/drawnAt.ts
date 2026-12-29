// A click goes to what is seen: a part that draws nothing at that spot is passed over (REDcode issue #65, from
// EDGEmat, whose dumpster has a part wearing chunk_invisible.mi in front of its graffiti).

import * as THREE from "three";

interface Pixels {
  w: number;
  h: number;
  data: ArrayLike<number>;
}

/** Enough to tell a hole from a leaf, and at most 4 MB a map, which only a clicked cut-out needs. */
const MostPixels = 1024;
const pixels = new WeakMap<object, Pixels | null>();

/** A texture's pixels, RGBA in rows as its image has them; null when they cannot be read. Kept for the next click. */
function pixelsOf(t: THREE.Texture): Pixels | null {
  const image = t.image as { width?: number; height?: number; data?: ArrayLike<number> } | null;
  if (!image?.width || !image.height) return null;
  const known = pixels.get(image);
  if (known !== undefined) return known;
  let p: Pixels | null = null;
  try {
    if (image.data) {
      if (image.data.length >= image.width * image.height * 4) p = { w: image.width, h: image.height, data: image.data };
    } else {
      const k = Math.min(1, MostPixels / Math.max(image.width, image.height));
      const w = Math.max(1, Math.round(image.width * k));
      const h = Math.max(1, Math.round(image.height * k));
      const ctx = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(image as unknown as CanvasImageSource, 0, 0, w, h);
        p = { w, h, data: ctx.getImageData(0, 0, w, h).data };
      }
    }
  } catch {
    // An image the page may not read: its part stays clickable everywhere.
  }
  pixels.set(image, p);
  return p;
}

/** One channel (0 red to 3 alpha) of a texture where the ray hit, 0 to 1; 1 when it cannot be told. */
function valueAt(t: THREE.Texture, channel: number, hit: THREE.Intersection): number {
  const uv = t.channel === 1 ? hit.uv1 : t.channel === 0 ? hit.uv : undefined;
  const p = uv && pixelsOf(t);
  if (!uv || !p) return 1;
  if (t.matrixAutoUpdate) t.updateMatrix();
  // Wraps, and turns over a texture that is stored the other way up, so y counts the image's rows.
  const at = t.transformUv(uv.clone());
  const x = Math.min(p.w - 1, Math.max(0, Math.floor(at.x * p.w)));
  const y = Math.min(p.h - 1, Math.max(0, Math.floor(at.y * p.h)));
  return p.data[(y * p.w + x) * 4 + channel] / 255;
}

/** Whether the part hit shows anything at that spot, by the same alpha test the picture is drawn with. */
export function drawnAt(hit: THREE.Intersection): boolean {
  const of = (hit.object as THREE.Mesh).material;
  const m = (Array.isArray(of) ? of[hit.face?.materialIndex ?? 0] : of) as THREE.MeshStandardMaterial | undefined;
  if (!m || !(m.alphaTest > 0)) return true;
  let alpha = m.opacity;
  if (m.map) alpha *= valueAt(m.map, 3, hit);
  if (m.alphaMap) alpha *= valueAt(m.alphaMap, 1, hit);
  return alpha >= m.alphaTest;
}
