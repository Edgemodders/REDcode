// An ad made here as the drawing of the game's own ads takes one (webview/adDraw.ts), so what the editor shows goes the
// same way as what the game's files say. No imports of Node.

import { adShape, type Ad, type AdShapeId } from "./ads";
import type { AdFile } from "./adTypes";
import { partKey } from "./inkTypes";
import { effectValues, type InkItem, type InkNode, type Json, type Rgb } from "./inkWrite";

const point = (X: number, Y: number): Json => ({ X, Y });
const tint = (c: Rgb): Json => ({ Red: c[0], Green: c[1], Blue: c[2], Alpha: c[3] ?? 1 });

/** A node of ours as src/adRead.ts keeps a widget of the game's. */
export function previewWidget(n: InkNode): Json {
  const base: Json = {
    name: n.name,
    size: point(n.w, n.h),
    layout: { anchor: "TopLeft", anchorPoint: point(0, 0), margin: { left: n.x, top: n.y, right: 0, bottom: 0 }, HAlign: "Fill", VAlign: "Fill" },
    renderTransform: { rotation: n.rotation ?? 0, scale: point(...(n.scale ?? [1, 1])), shear: point(...(n.shear ?? [0, 0])), translation: point(0, 0) },
    renderTransformPivot: point(0.5, 0.5),
    opacity: n.opacity ?? 1,
    visible: 1,
    tintColor: tint(n.tint ?? [1, 1, 1]),
    effects: (n.effects ?? []).map((e) => ({ $type: `ink${e.type}Effect`, effectName: e.name, isEnabled: 1, ...effectValues(e) })),
    fitToContent: 0,
  };
  const depot = (path: string): Json => ({ DepotPath: path });
  switch (n.kind) {
    case "canvas":
      return { ...base, $type: "inkCanvasWidget", childOrder: "Backward", children: { children: n.children.map(previewWidget) } };
    case "rectangle":
      return { ...base, $type: "inkRectangleWidget" };
    case "gradient":
      return { ...base, $type: "inkGradientWidget", gradientMode: "Linear", angle: n.angle, startColor: tint(n.from), endColor: tint(n.to) };
    case "image":
      return { ...base, $type: "inkImageWidget", textureAtlas: depot(n.atlas), texturePart: n.part, contentHAlign: "Fill", contentVAlign: "Fill" };
    case "video":
      return { ...base, $type: "inkVideoWidget", videoResource: depot(n.video) };
    case "text":
      return { ...base, $type: "inkTextWidget", text: n.text, fontFamily: depot(n.font), fontSize: Math.round(n.size), fontStyle: n.style, textHorizontalAlignment: n.align, textVerticalAlignment: "Center" };
  }
}

/** The editor knows a picture by its file's name. */
export const OwnPictures = "own";
export const ownPart = (file: string): string => partKey(OwnPictures, file);

/** One shape of an ad, to be drawn. */
export function previewShape(ad: Ad, shape: AdShapeId): { file: Pick<AdFile, "items" | "sequences" | "parts">; item: string } {
  const { item, sequence } = adShape(ad, "ad", shape, { atlas: OwnPictures, part: (file) => file, video: (l) => l.id });
  return { item: item.name, file: { items: { [item.name]: { root: previewItem(item), plays: sequence.name } }, sequences: [sequence], parts: {} } };
}
const previewItem = (item: InkItem): Json => previewWidget({ kind: "canvas", name: item.name, x: 0, y: 0, w: item.size[0], h: item.size[1], children: item.children });
