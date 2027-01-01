// Where the pieces of a game UI file (.inkwidget) stand on the screen, worked out from its CR2W JSON: the widget tree
// becomes a flat list of pictures, rectangles, texts and masks in drawing order, each with its own matrix. No VS Code
// imports: the Perk Trees editor (docs/design/perk-trees.md) and the unit checks use it.
//
// The rule, read from the game's files: a canvas puts a child at a point of itself (the anchor), moved by the child's
// margin, and holds it there by a point of the child (the anchor point). A flex or a panel gives the child a slot and
// aligns it inside. The list of a canvas is drawn from its end ("Backward"): its first child is on top.

export interface InkPoint {
  X: number;
  Y: number;
}
export interface InkMargin {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export type Matrix = [number, number, number, number, number, number];

/** A property that takes its value from a style, such as `PerkCellBase.iconColor`. */
export interface InkBindings {
  tintColor?: string;
  opacity?: string;
  fontSize?: string;
  fontStyle?: string;
}

/** The game's screen font (Raj): how far its letters stand above the line, and a line's height, of the font's size. */
export const FontLine = { ascent: 0.93, height: 1.276 };

export interface InkDrawable {
  /** With `InkOptions.full`, "group" and "end" stand around what is drawn together and then changed by effects or cut by a mask. */
  kind: "image" | "rect" | "text" | "mask" | "gradient" | "circle" | "shape" | "border" | "video" | "group" | "end";
  /** The widget's handle in its file, so that a controller's reference finds it. */
  id: string;
  name: string;
  /** From the widget's own box (0,0 to w,h) to the picture. */
  m: Matrix;
  w: number;
  h: number;
  atlas?: string;
  part?: string;
  nineSlice?: true;
  /** Borders of its own that keep their size, instead of the atlas's. */
  grid?: { left: number; top: number; right: number; bottom: number };
  /** "Horizontal", "Vertical" or "Both". */
  mirror?: string;
  /** Red, green, blue and alpha, display values that may go over 1. */
  tint: [number, number, number, number];
  opacity: number;
  /** What the widgets around it take from its opacity. */
  around: number;
  bind?: InkBindings;
  /** Text: the point it is held by, as a share of its own size, and its alignment across and down. */
  /** `row`: it stands in this row with others, each as wide as its letters, so only the page can part them. */
  text?: { value: string; key?: string; size: number; weight?: string; ax: number; ay: number; row?: string; family?: string; align?: string; down?: string };
  /** A gradient's two colors; the angle in degrees. */
  gradient?: { from: InkColor; to: InkColor; angle: number; round?: true };
  /** A shape's corners, in the widget's own box. */
  points?: [number, number][];
  thickness?: number;
  /** A video's file. */
  video?: string;
  /** A group's: the effects that are on, in order, and the mask that cuts it. A mask of the group's own box when `part` is not there. */
  effects?: InkEffectOn[];
  mask?: InkDrawable;
  invert?: true;
  /** Hidden in the file, and kept because the caller asked for it: by itself only, or by a widget around it. */
  hidden?: "self" | "around";
  /** What the caller called the widget it is in, or itself (InkOptions.tag). */
  tag?: string;
}

export type InkColor = [number, number, number, number];
/** An effect as its file has it, such as `{ $type: "inkLinearWipeEffect", angle: 90, transition: 0 }`. */
export type InkEffectOn = Record<string, unknown>;

type Json = Record<string, unknown>;

/** A `$value` box (CName, ResourcePath and the like) as its plain value. */
export function plain(v: unknown): unknown {
  return v && typeof v === "object" && "$value" in (v as Json) ? (v as Json).$value : v;
}
const str = (v: unknown): string => String(plain(v) ?? "");

/** The handles of a CR2W JSON, so that a `HandleRefId` finds what it points at. */
export class InkHandles {
  private readonly byId = new Map<string, Json>();
  private readonly idOf = new Map<Json, string>();

  constructor(root: unknown) {
    const stack: unknown[] = [root];
    while (stack.length) {
      const o = stack.pop();
      if (Array.isArray(o)) {
        for (const v of o) if (v && typeof v === "object") stack.push(v);
      } else if (o && typeof o === "object") {
        const j = o as Json;
        if (typeof j.HandleId === "string" && j.Data && typeof j.Data === "object") {
          this.byId.set(j.HandleId, j.Data as Json);
          this.idOf.set(j.Data as Json, j.HandleId);
        }
        for (const v of Object.values(j)) if (v && typeof v === "object") stack.push(v);
      }
    }
  }

  /** What a handle or a reference holds; undefined for an empty one. */
  get(v: unknown): Json | undefined {
    if (!v || typeof v !== "object") return undefined;
    const j = v as Json;
    if (typeof j.HandleRefId === "string") return this.byId.get(j.HandleRefId);
    if (typeof j.HandleId === "string") return j.Data as Json | undefined;
    return j;
  }

  /** The handle of a widget, "" for one that has none. */
  id(widget: Json): string {
    return this.idOf.get(widget) ?? "";
  }

  /** The widget an `inkWidgetReference` points at, by its handle. */
  refId(ref: unknown): string | undefined {
    const w = ref && typeof ref === "object" ? ((ref as Json).widget as Json | null) : undefined;
    if (!w) return undefined;
    return (w.HandleRefId ?? w.HandleId) as string | undefined;
  }

  children(widget: Json): Json[] {
    const list = (this.get(widget.children) as { children?: unknown[] } | undefined)?.children ?? [];
    return list.map((c) => this.get(c)).filter((c): c is Json => !!c);
  }

  /** A widget's controller, of the class given. */
  controller(widget: Json, type: string): Json | undefined {
    const own = [widget.logicController, ...((widget.secondaryControllers as unknown[] | undefined) ?? [])];
    return own.map((c) => this.get(c)).find((c) => c?.$type === type);
  }
}

export const identity: Matrix = [1, 0, 0, 1, 0, 0];
/** a, then b in a's space. */
export function times(a: Matrix, b: Matrix): Matrix {
  return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
}

const Anchors: Record<string, [number, number]> = {
  TopLeft: [0, 0],
  TopCenter: [0.5, 0],
  TopRight: [1, 0],
  CenterLeft: [0, 0.5],
  Centered: [0.5, 0.5],
  CenterRight: [1, 0.5],
  BottomLeft: [0, 1],
  BottomCenter: [0.5, 1],
  BottomRight: [1, 1],
};

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Layout {
  anchor: string;
  anchorPoint: InkPoint;
  margin: InkMargin;
  HAlign: string;
  VAlign: string;
  /** "Stretch": it shares what is left of its panel with the others of that kind, by `sizeCoefficient`. */
  sizeRule?: string;
  sizeCoefficient?: number;
}

/** Where a canvas of pw by ph puts a child of w by h. A child held at a side takes only that side's margin, but one held
 *  at the middle of the bottom takes the top's too (both measured on the game's perk screen). */
export function canvasBox(l: Pick<Layout, "anchor" | "anchorPoint" | "margin">, w: number, h: number, pw: number, ph: number): Box {
  const m = l.margin;
  const fillX = l.anchor === "Fill" || /^(Top|Bottom|Center)Fill/.test(l.anchor);
  const fillY = l.anchor === "Fill" || /^(Left|Right|Center)FillVer/.test(l.anchor);
  const side = /^(Right|Bottom)/.test(l.anchor) ? 1 : /^Center/.test(l.anchor) ? 0.5 : 0;
  const [ax, ay] = Anchors[l.anchor] ?? [fillX ? 0 : side, fillY ? 0 : side];
  return {
    x: fillX ? m.left : ax * pw + (ax === 1 ? 0 : m.left) - (ax === 0 ? 0 : m.right) - l.anchorPoint.X * w,
    y: fillY ? m.top : ay * ph + (ay === 1 && l.anchor !== "BottomCenter" ? 0 : m.top) - (ay === 0 ? 0 : m.bottom) - l.anchorPoint.Y * h,
    w: fillX ? pw - m.left - m.right : w,
    h: fillY ? ph - m.top - m.bottom : h,
  };
}

const along = (align: string, from: number, room: number, size: number): [number, number] => {
  if (align === "Fill") return [from, room];
  if (align === "Center") return [from + (room - size) / 2, size];
  return align === "Right" || align === "Bottom" ? [from + room - size, size] : [from, size];
};

/** Where a flex or a panel's slot puts a child: aligned in the slot, less the margin. */
export function slotBox(l: Pick<Layout, "HAlign" | "VAlign" | "margin">, w: number, h: number, slot: Box): Box {
  const m = l.margin;
  const [x, bw] = along(l.HAlign, slot.x + m.left, slot.w - m.left - m.right, w);
  const [y, bh] = along(l.VAlign, slot.y + m.top, slot.h - m.top - m.bottom, h);
  return { x, y, w: bw, h: bh };
}

export interface InkOptions {
  /** A part's size in its picture, in pixels. */
  partSize(atlas: string, part: string): { w: number; h: number } | undefined;
  /** Widgets to list although the file hides them, by handle. */
  keep?: ReadonlySet<string>;
  /** Called for each widget before its pieces; true leaves its pieces out (the caller takes them itself). `at` is where
   *  the widget's own box lies, and how many pieces lie below it. */
  enter?(widget: Json, id: string, at: { m: Matrix; w: number; h: number; hidden: boolean; index: number }): boolean | void;
  /** Everything an ad can hold: gradients, shapes, videos, and groups for masks and effects. Without it only pictures, boxes,
   *  texts and masks are listed, and the caller sees to the masks. */
  full?: true;
  /** Panels with all the game does in them: a margin for every child, children that share what is left, grids, hidden children
   *  that keep their room, a "Backward" one filled from its end, and what gives a panel no size of its own. Without it as Perk Trees and the ads were checked against the game. */
  panels?: true;
  /** How large a text is, for `full`. */
  textSize?(text: { value: string; family: string; weight: string; size: number }): { w: number; h: number };
  /** A name for a widget, which every piece in it gets as its `tag`. */
  tag?(id: string): string | undefined;
}

/** A widget and all in it as pieces, the lowest first. `size` is the box the root is given, else its own size. */
export function inkDrawables(handles: InkHandles, root: Json, options: InkOptions, at: Matrix = identity, size?: { w: number; h: number }): InkDrawable[] {
  const out: InkDrawable[] = [];
  const kind = (w: Json) => String(w.$type).replace(/^ink|Widget$/g, "");
  const layoutOf = (w: Json) => w.layout as unknown as Layout;
  const isFit = (w: Json) => w.fitToContent === 1 || w.fitToContent === true;
  const shown = (w: Json) => w.visible !== 0 && w.visible !== false;
  /** Whether a child takes room in a panel. */
  const counts = (c: Json, w: Json) => shown(c) || !!w.affectsLayoutWhenHidden || (!!options.panels && !!c.affectsLayoutWhenHidden);
  /** A child's margin in a panel or a grid. */
  const marginIn = (c: Json, w: Json): InkMargin => {
    const m = layoutOf(c).margin, each = options.panels && (w.childMargin as InkMargin | undefined);
    return each ? { left: m.left + each.left, top: m.top + each.top, right: m.right + each.right, bottom: m.bottom + each.bottom } : m;
  };
  /** What a child adds to its panel's size. A frame that fills a flex takes its size and gives none, and so does a box that
   *  shares what is left. */
  const sizeIn = (c: Json, k: string): { w: number; h: number } => {
    const s = measure(c), l = layoutOf(c);
    if (!options.panels) return s;
    if (k === "Flex") return kind(c) === "Image" && c.useNineSliceScale ? { w: l.HAlign === "Fill" ? 0 : s.w, h: l.VAlign === "Fill" ? 0 : s.h } : s;
    return l.sizeRule === "Stretch" && !isFit(c) && kind(c) !== "Flex" ? { w: 0, h: 0 } : s;
  };
  const inOrder = <T>(list: T[], w: Json): T[] => (options.panels && str(w.childOrder) === "Backward" ? list.reverse() : list);
  /** A grid's cells: all as large as the largest child. */
  const gridOf = (w: Json) => {
    const kids = inOrder(handles.children(w).filter((c) => counts(c, w)), w), wrap = Math.max(1, Number(w.wrappingWidgetCount) || 0), rows = str(w.orientation) === "Horizontal";
    let cw = 0, ch = 0;
    for (const c of kids) {
      const s = measure(c), m = marginIn(c, w);
      cw = Math.max(cw, s.w + m.left + m.right);
      ch = Math.max(ch, s.h + m.top + m.bottom);
    }
    const lines = Math.ceil(kids.length / wrap), inLine = Math.min(kids.length, wrap);
    return { kids, wrap, rows, cw, ch, w: cw * (rows ? inLine : lines), h: ch * (rows ? lines : inLine) };
  };

  /** A text in the letters the game draws it in. */
  const written = (w: Json): string => {
    const text = str(w.text), letters = str(w.letterCase);
    return letters === "UpperCase" ? text.toUpperCase() : letters === "LowerCase" ? text.toLowerCase() : text;
  };
  // A widget's own size, before its parent stretches it.
  const measure = (w: Json): { w: number; h: number } => {
    const s = w.size as InkPoint;
    const own = { w: s.X, h: s.Y };
    const k = kind(w);
    // A flex is as large as what it holds, whatever its size says (checked on a picture of the game: a cell's level plate).
    if (!isFit(w) && k !== "Flex") return own;
    if (k === "Image") return options.partSize(str((w.textureAtlas as Json | undefined)?.DepotPath), str(w.texturePart)) ?? own;
    // A fitted text's size is its letters', which only the page knows: it is held by its point instead.
    if (k === "Text" && options.textSize) return options.textSize({ value: written(w), family: depot(w.fontFamily), weight: str(w.fontStyle), size: Number(w.fontSize) || 0 });
    if (k === "Text") return { w: 0, h: (Number(w.fontSize) || 0) * FontLine.height };
    if (k === "VerticalPanel" || k === "HorizontalPanel" || k === "Flex") {
      let across = 0;
      let down = 0;
      for (const c of handles.children(w)) {
        if (!counts(c, w)) continue;
        const cs = sizeIn(c, k);
        const m = marginIn(c, w);
        const cw = cs.w + m.left + m.right;
        const ch = cs.h + m.top + m.bottom;
        across = k === "HorizontalPanel" ? across + cw : Math.max(across, cw);
        down = k === "VerticalPanel" ? down + ch : Math.max(down, ch);
      }
      return { w: across, h: down };
    }
    if (k === "UniformGrid" && options.panels) return gridOf(w);
    return own;
  };

  const place = (w: Json, box: Box, parent: Matrix, around: number, hidden: boolean, hold: [number, number], outer?: string) => {
    const id = handles.id(w);
    const tag = options.tag?.(id) ?? outer;
    const t = w.renderTransform as { rotation: number; scale: InkPoint; shear?: InkPoint; translation: InkPoint } | undefined;
    let m: Matrix = times(parent, [1, 0, 0, 1, box.x + (t?.translation.X ?? 0), box.y + (t?.translation.Y ?? 0)]);
    const shear = t?.shear;
    if (t && (t.rotation || t.scale.X !== 1 || t.scale.Y !== 1 || shear?.X || shear?.Y)) {
      const pivot = (w.renderTransformPivot as InkPoint | undefined) ?? { X: 0.5, Y: 0.5 };
      const px = pivot.X * box.w;
      const py = pivot.Y * box.h;
      const a = (t.rotation * Math.PI) / 180;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      let turned: Matrix = [c * t.scale.X, s * t.scale.X, -s * t.scale.Y, c * t.scale.Y, px, py];
      if (shear?.X || shear?.Y) turned = times(times([c, s, -s, c, px, py], [1, shear.Y, shear.X, 1, 0, 0]), [t.scale.X, 0, 0, t.scale.Y, 0, 0]);
      m = times(m, times(turned, [1, 0, 0, 1, -px, -py]));
    }
    const off = hidden || !shown(w);
    if (options.enter?.(w, id, { m, w: box.w, h: box.h, hidden: off, index: out.length })) return;
    const bind: InkBindings = {};
    for (const b of (handles.get(w.propertyManager)?.bindings as Json[] | undefined) ?? []) {
      const name = str(b.propertyName);
      if (name === "tintColor" || name === "opacity" || name === "fontSize" || name === "fontStyle") bind[name] = str(b.stylePath);
    }
    const opacity = Number(w.opacity ?? 1);
    const kept = options.keep?.has(id);
    const k = kind(w);
    // What is drawn together, to be changed as one picture: a widget's effects, and the mask that stands among its children.
    const effects = options.full ? ((w.effects as unknown[] | undefined) ?? []).map((e) => handles.get(e)).filter((e): e is Json => !!e && !!e.isEnabled && e.$type !== "inkCensorshipEffect") : [];
    const group = (mask?: InkDrawable): InkDrawable => ({ kind: "group", id, name: str(w.name), m, w: box.w, h: box.h, tint: [1, 1, 1, 1], opacity: 1, around: 1, effects, ...(mask ? { mask } : {}) });
    const end: InkDrawable = { kind: "end", id, name: "", m, w: 0, h: 0, tint: [1, 1, 1, 1], opacity: 1, around: 1 };
    if (Leaves.has(k) || (options.full && More.has(k))) {
      // What the file hides is left out, except what the game or the caller shows.
      if (!kept && (off || (opacity === 0 && !bind.opacity) || around === 0)) return;
      const d: InkDrawable = { kind: Leaves.get(k) ?? More.get(k)!, id, name: str(w.name), m, w: box.w, h: box.h, tint: colorOf(w.tintColor), opacity, around };
      if (k === "Gradient") d.gradient = { from: colorOf(w.startColor), to: colorOf(w.endColor), angle: Number(w.angle) || 0, ...(str(w.gradientMode) === "Rectangular" ? { round: true } : {}) };
      if (k === "QuadShape") d.points = ((w.vertexList as InkPoint[] | undefined) ?? []).map((p) => [p.X, p.Y]);
      if (k === "Video") d.video = depot(w.videoResource);
      if (k === "Border") d.thickness = Number(w.thickness) || 1;
      if (k === "Mask" && (w.invertMask === 1 || w.invertMask === true)) d.invert = true;
      if (Object.keys(bind).length) d.bind = bind;
      if (off) d.hidden = hidden ? "around" : "self";
      if (tag) d.tag = tag;
      if (k === "Image" || k === "Mask") {
        d.atlas = str((w.textureAtlas as Json | undefined)?.DepotPath);
        d.part = str(w.texturePart);
        if (w.useNineSliceScale === 1 || w.useNineSliceScale === true) d.nineSlice = true;
        // A picture that is not to fill its widget keeps its own size there, held at a side or the middle.
        const own = d.nineSlice || k === "Mask" ? undefined : options.partSize(d.atlas, d.part);
        if (own && own.w > 0 && own.h > 0) {
          const along = (align: string, has: number, size: number, start: string, end: string): [number, number] =>
            align === start ? [0, size] : align === end ? [has - size, size] : align === "Center" ? [(has - size) / 2, size] : [0, has];
          const [x, pw] = along(str(w.contentHAlign), box.w, own.w, "Left", "Right");
          const [y, ph] = along(str(w.contentVAlign), box.h, own.h, "Top", "Bottom");
          if (x || y || pw !== box.w || ph !== box.h) {
            d.m = times(m, [1, 0, 0, 1, x, y]);
            d.w = pw;
            d.h = ph;
          }
        }
        const mirror = str(w.mirrorType);
        if (mirror && mirror !== "NoMirror") d.mirror = mirror;
      }
      if (k === "Text") {
        const loc = w.localizationString as { value?: unknown } | undefined;
        const key = str(loc?.value);
        d.text = { value: written(w), size: Number(w.fontSize) || 0, ax: hold[0], ay: hold[1] };
        if (key.startsWith("LocKey#")) d.text.key = key;
        const weight = str(w.fontStyle);
        if (weight && weight !== "None") d.text.weight = weight;
        if (options.full) Object.assign(d.text, { family: depot(w.fontFamily), align: str(w.textHorizontalAlignment), down: str(w.textVerticalAlignment) });
      }
      if (effects.length) out.push(group(), d, end);
      else out.push(d);
      return;
    }
    const inside = around * opacity;
    // Nothing in it can show unless something in it is kept.
    if ((off || inside === 0) && !options.keep?.size && !options.enter) return;
    const kids = handles.children(w);
    const boxes = kids.map((c): [Json, Box, [number, number]] => {
      const l = layoutOf(c);
      const s = measure(c);
      if (k === "Flex") return [c, slotBox(l, s.w, s.h, { x: 0, y: 0, w: box.w, h: box.h }), holdOf(l)];
      return [c, canvasBox(l, s.w, s.h, box.w, box.h), [l.anchorPoint.X, l.anchorPoint.Y]];
    });
    if (k === "VerticalPanel" || k === "HorizontalPanel") {
      const down = k === "VerticalPanel";
      const list = inOrder(kids.map((c, i) => ({ c, i, s: measure(c), l: layoutOf(c), margin: marginIn(c, w) })).filter(({ c }) => counts(c, w)), w);
      const room = ({ s, margin: m }: (typeof list)[number]) => (down ? s.h + m.top + m.bottom : s.w + m.left + m.right);
      const share = ({ l }: (typeof list)[number]) => (options.panels && l.sizeRule === "Stretch" ? (l.sizeCoefficient ?? 1) : 0);
      const all = list.reduce((n, x) => n + share(x), 0), left = Math.max(0, (down ? box.h : box.w) - list.reduce((n, x) => n + (share(x) ? 0 : room(x)), 0));
      let along2 = 0;
      for (const x of list) {
        const long = share(x) ? (left * share(x)) / all : room(x), l = { ...x.l, margin: x.margin };
        boxes[x.i] = [x.c, slotBox(l, x.s.w, x.s.h, down ? { x: 0, y: along2, w: box.w, h: long } : { x: along2, y: 0, w: long, h: box.h }), holdOf(l)];
        along2 += long;
      }
    }
    if (k === "UniformGrid" && options.panels) {
      const g = gridOf(w);
      g.kids.forEach((c, i) => {
        const line = Math.floor(i / g.wrap), at = i % g.wrap, s = measure(c), l = { ...layoutOf(c), margin: marginIn(c, w) };
        boxes[kids.indexOf(c)] = [c, slotBox(l, s.w, s.h, { x: (g.rows ? at : line) * g.cw, y: (g.rows ? line : at) * g.ch, w: g.cw, h: g.ch }), holdOf(l)];
      });
    }
    if (str(w.childOrder) === "Backward") boxes.reverse();
    // A mask cuts everything beside it; its own opacity says nothing (most of the game's have 0.01).
    const cut = options.full ? boxes.find(([c]) => kind(c) === "Mask" && shown(c)) : undefined;
    let mask: InkDrawable | undefined;
    if (cut) {
      const before = out.length;
      place({ ...cut[0], opacity: 1 }, cut[1], m, 1, false, cut[2], tag);
      mask = out.splice(before)[0];
    }
    const together = !!mask || effects.length > 0;
    if (together) out.push(group(mask));
    for (const [c, b, h2] of boxes) {
      if (options.full && kind(c) === "Mask") continue;
      const from = out.length;
      place(c, b, m, inside, off, h2, tag);
      const text = k === "HorizontalPanel" && out.length === from + 1 && kind(c) === "Text" && isFit(c) ? out[from].text : undefined;
      if (text) text.row = id;
    }
    if (together) out.push(end);
  };

  const own = measure(root);
  place(root, { x: 0, y: 0, w: size?.w ?? own.w, h: size?.h ?? own.h }, at, 1, false, [0, 0]);
  return out;
}

/** The widgets that are drawn, and the ones only `full` lists. */
const Leaves = new Map<string, InkDrawable["kind"]>([
  ["Image", "image"],
  ["Rectangle", "rect"],
  ["Text", "text"],
  ["Mask", "mask"],
]);
const More = new Map<string, InkDrawable["kind"]>([
  ["Gradient", "gradient"],
  ["Circle", "circle"],
  ["QuadShape", "shape"],
  ["Border", "border"],
  ["Video", "video"],
]);
const depot = (v: unknown): string => str((v as Json | undefined)?.DepotPath);
const colorOf = (v: unknown): InkColor => {
  const c = v as { Red: number; Green: number; Blue: number; Alpha: number } | undefined;
  return c ? [c.Red, c.Green, c.Blue, c.Alpha] : [1, 1, 1, 1];
};
const Holds: Record<string, number> = { Left: 0, Top: 0, Center: 0.5, Fill: 0.5, Right: 1, Bottom: 1 };
const holdOf = (l: Layout): [number, number] => [Holds[l.HAlign] ?? 0, Holds[l.VAlign] ?? 0];
