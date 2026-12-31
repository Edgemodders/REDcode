// Writes the game's interface files from plain descriptions: a widget library (.inkwidget), its animations
// (.inkanim) and a picture sheet (.inkatlas), as the WolvenKit JSON that REDbridge's cr2w.fromJson takes.
// No VS Code imports and no Node ones: the editors' pages, their hosts and the game tests all use it.

export type Json = Record<string, unknown>;
export type Vec2 = readonly [number, number];
/** Red, green, blue and, when it is not 1, alpha; 1 is full, and more than 1 glows. */
export type Rgb = readonly [number, number, number, number?];

const cname = (v: string): Json => ({ $type: "CName", $storage: "string", $value: v });
const resource = (path: string, flags = "Soft"): Json => ({ DepotPath: path ? { $type: "ResourcePath", $storage: "string", $value: path } : { $type: "ResourcePath", $storage: "uint64", $value: "0" }, Flags: flags });
const vec = (v: Vec2): Json => ({ $type: "Vector2", X: v[0], Y: v[1] });
const margin = (left = 0, top = 0, right = 0, bottom = 0): Json => ({ $type: "inkMargin", bottom, left, right, top });
export const hdr = (c: Rgb): Json => ({ $type: "HDRColor", Alpha: c[3] ?? 1, Blue: c[2], Green: c[1], Red: c[0] });

/** The whole of a CR2W file around its root chunk. */
export function cr2w(root: Json): string {
  return JSON.stringify({ Header: { WKitJsonVersion: "0.0.9", GameVersion: 2500, DataType: "CR2W" }, Data: { Version: 195, BuildVersion: 0, RootChunk: root, EmbeddedFiles: [] } });
}

export type InkEffect =
  | { type: "Glitch"; name: string; intensity: number; size: Vec2 }
  | { type: "LinearWipe"; name: string; angle: number; transition: number }
  | { type: "LightSweep"; name: string; angle: number; width: number; intensity: number; position: Vec2 }
  | { type: "BoxBlur"; name: string; intensity: number; dimension: "Horizontal" | "Vertical" };

/** An effect's own values, by the names its file has for them. */
export function effectValues(e: InkEffect): Json {
  switch (e.type) {
    case "Glitch":
      return { intensity: e.intensity, offsetX: 0, offsetY: 0, sizeX: e.size[0], sizeY: e.size[1] };
    case "LinearWipe":
      return { angle: e.angle, transition: e.transition };
    case "LightSweep":
      return { positionX: e.position[0], positionY: e.position[1], angle: e.angle, width: e.width, intensity: e.intensity };
    case "BoxBlur":
      return { samples: 10, intensity: e.intensity, blurDimension: e.dimension };
  }
}

interface InkBase {
  name: string;
  /** The left top corner in the parent, before the scale and the turn, which go around the middle. */
  x: number;
  y: number;
  w: number;
  h: number;
  opacity?: number;
  /** Degrees, clockwise. */
  rotation?: number;
  scale?: Vec2;
  shear?: Vec2;
  tint?: Rgb;
  effects?: InkEffect[];
}
export type InkNode = InkBase &
  (
    | { kind: "canvas"; children: InkNode[] }
    | { kind: "image"; atlas: string; part: string }
    | { kind: "rectangle" }
    | { kind: "gradient"; from: Rgb; to: Rgb; angle: number }
    | { kind: "video"; video: string; loop: boolean }
    | { kind: "text"; text: string; font: string; style: string; size: number; align: "Left" | "Center" | "Right"; tracking?: number; lineHeight?: number }
  );

export interface InkItem {
  name: string;
  size: Vec2;
  /** Front first, as the game's own ads have them: the animations name a child by its place in this list. */
  children: InkNode[];
  /** The sequence that plays over and over, for an ad. */
  advert?: { animation: string; light: Rgb };
}

/** Builds one item twice, as the game's files hold it: once plain and once with the editor's own data. */
class ItemWriter {
  constructor(
    private next: number,
    private readonly editorData: boolean,
  ) {}
  get handle(): number {
    return this.next;
  }
  private make(data: Json): Json {
    return { HandleId: String(this.next++), Data: data };
  }

  private effect(e: InkEffect): Json {
    return this.make({ $type: `ink${e.type}Effect`, effectName: cname(e.name), isEnabled: 1, ...effectValues(e) });
  }

  private widget(n: InkBase, type: string, parent: string | undefined, own: (id: string) => Json): Json {
    const id = String(this.next++);
    const data: Json = {
      $type: type,
      affectsLayoutWhenHidden: 0,
      backendData: this.editorData ? this.make({ $type: "inkWidgetBackendData", boundLibraryItemName: cname("None"), isHiddenInEditor: 0, isLocked: 0, owner: { HandleRefId: id } }) : null,
      canSupportFocus: 0,
      effects: (n.effects ?? []).map((e) => this.effect(e)),
      fitToContent: 0,
      isInteractive: 0,
      layout: {
        $type: "inkWidgetLayout",
        HAlign: "Fill",
        VAlign: "Fill",
        anchor: "TopLeft",
        anchorPoint: vec([0, 0]),
        margin: margin(n.x, n.y),
        padding: margin(),
        sizeCoefficient: 1,
        sizeRule: "Fixed",
      },
      logicController: null,
      name: cname(n.name),
      opacity: n.opacity ?? 1,
      parentWidget: parent === undefined ? null : { HandleRefId: parent },
      propertyManager: null,
      renderTransform: { $type: "inkUITransform", rotation: n.rotation ?? 0, scale: vec(n.scale ?? [1, 1]), shear: vec(n.shear ?? [0, 0]), translation: vec([0, 0]) },
      renderTransformPivot: vec([0.5, 0.5]),
      secondaryControllers: [],
      size: vec([n.w, n.h]),
      state: cname("Default"),
      style: null,
      tintColor: hdr(n.tint ?? [1, 1, 1]),
      userData: [],
      visible: 1,
    };
    return { HandleId: id, Data: { ...data, ...own(id) } };
  }

  private compound(children: readonly InkNode[]): (id: string) => Json {
    return (id) => ({
      childMargin: margin(),
      childOrder: "Backward",
      children: this.make({ $type: "inkMultiChildren", children: children.map((c) => this.node(c, id)) }),
    });
  }

  private node(n: InkNode, parent: string): Json {
    switch (n.kind) {
      case "canvas":
        return this.widget(n, "inkCanvasWidget", parent, this.compound(n.children));
      case "rectangle":
        return this.widget(n, "inkRectangleWidget", parent, () => ({}));
      case "gradient":
        return this.widget(n, "inkGradientWidget", parent, () => ({ gradientMode: "Linear", angle: n.angle, startColor: hdr(n.from), endColor: hdr(n.to) }));
      case "video":
        return this.widget(n, "inkVideoWidget", parent, () => ({ videoResource: resource(n.video), loop: n.loop ? 1 : 0 }));
      case "image":
        return this.widget(n, "inkImageWidget", parent, () => ({
          contentHAlign: "Fill",
          contentVAlign: "Fill",
          externalDynamicTexture: cname("None"),
          horizontalTileCrop: 0,
          mirrorType: "NoMirror",
          nineSliceScale: margin(),
          textureAtlas: resource(n.atlas),
          texturePart: cname(n.part),
          tileHAlign: "Left",
          tileType: "NoTile",
          tileVAlign: "Top",
          useExternalDynamicTexture: 0,
          useNineSliceScale: 0,
          verticalTileCrop: 0,
        }));
      case "text":
        return this.widget(n, "inkTextWidget", parent, () => ({
          aligmentConverted: 0,
          contentHAlign: "Fill",
          contentVAlign: "Fill",
          font: null,
          fontFamily: resource(n.font),
          fontSize: Math.round(n.size),
          fontStyle: cname(n.style),
          justification: n.align,
          letterCase: "OriginalCase",
          lineHeightPercentage: n.lineHeight ?? 1,
          localizationString: { unk1: "0", value: "" },
          lockFontInGame: 0,
          scrollDelay: 30,
          scrollTextSpeed: 0.2,
          text: n.text,
          textHorizontalAlignment: n.align,
          textIdKey: cname("None"),
          textOverflowPolicy: "None",
          textVerticalAlignment: "Center",
          tracking: n.tracking ?? 0,
          wrappingInfo: { $type: "textWrappingInfo", autoWrappingEnabled: 0, forceMinimumWidthToWrappingAtPosition: 0, wrappingAtPosition: 0, wrappingPolicy: "Default" },
        }));
    }
  }

  /** A node to go into a file that is there already, under one of its widgets. */
  inside(n: InkNode, parent: string): Json {
    return this.node(n, parent);
  }

  instance(item: InkItem): Json {
    const color = (c: Rgb): Json => ({ $type: "Color", Alpha: 255, Blue: byte(c[2]), Green: byte(c[1]), Red: byte(c[0]) });
    const root = this.widget({ name: item.name, x: 0, y: 0, w: item.size[0], h: item.size[1] }, "inkCanvasWidget", undefined, (id) => ({
      ...this.compound(item.children)(id),
      proxyWidget: null,
      logicController: item.advert ? this.make({ $type: "inkAnimatedAdvertController", animName: cname(item.advert.animation), audioMetadataName: cname("None"), loopType: "Cycle" }) : null,
      secondaryControllers: item.advert ? [this.make({ $type: "gameuiAdvertLightColorPickerController", audioMetadataName: cname("None"), lightColor: color(item.advert.light) })] : [],
      userData: [this.make({ $type: "inkRootWidgetIdentifier" })],
    }));
    return { $type: "inkWidgetLibraryItemInstance", gameController: null, rootResolution: "UltraHD_3840_2160", rootWidget: root };
  }
}
const byte = (n: number) => Math.max(0, Math.min(255, Math.round(n * 255)));

const Wrapper = "WolvenKit.RED4.Archive.Buffer.CR2WWrapper, WolvenKit.RED4, Version=10.0.0.0, Culture=neutral, PublicKeyToken=null";
const Package = "WolvenKit.RED4.Archive.Buffer.RedPackage, WolvenKit.RED4, Version=10.0.0.0, Culture=neutral, PublicKeyToken=null";

/** The first handle number that is free in a file. */
export function freeHandle(file: unknown): number {
  let top = -1;
  const stack = [file];
  while (stack.length) {
    const o = stack.pop();
    if (!o || typeof o !== "object") continue;
    const id = (o as Json).HandleId;
    if (typeof id === "string") top = Math.max(top, Number(id));
    stack.push(...Object.values(o));
  }
  return top + 1;
}

/**
 * Puts a node in front of everything in one item of a file of the game's own, in both of the item's copies. The paths
 * of the file's animations then count one more at their start. The node stands in the middle of the screen.
 */
export function insertFront(file: Json, item: number, node: InkNode, resources: readonly string[]): void {
  type Handle = { HandleId: string; Data: Json };
  const root = (file.Data as Json).RootChunk as Json, it = (root.libraryItems as Json[])[item]!;
  const plain = (((it.package as Json).Data as Json).File as Json).RootChunk as Json, full = (((it.packageData as Json).Data as Json).Chunks as Json[])[0]!;
  [plain, full].forEach((copy, i) => {
    const top = copy.rootWidget as Handle, writer = new ItemWriter(freeHandle(file), i === 1);
    const made = writer.inside(node, top.HandleId) as Handle;
    Object.assign(made.Data.layout as Json, { anchor: "Centered", anchorPoint: vec([0.5, 0.5]) });
    ((top.Data.children as Handle).Data.children as unknown[]).unshift(made);
  });
  (root.externalDependenciesForInternalItems as unknown[]).push(...resources.map((r) => resource(r)));
}

/** A node and all in it, larger or smaller: places, sizes and letters. */
export function scaled(n: InkNode, k: number): InkNode {
  const base = { ...n, x: n.x * k, y: n.y * k, w: n.w * k, h: n.h * k, effects: n.effects?.map((e) => (e.type === "Glitch" ? { ...e, size: [e.size[0] * k, e.size[1] * k] as Vec2 } : e)) };
  if (base.kind === "canvas") return { ...base, children: base.children.map((c) => scaled(c, k)) };
  return base.kind === "text" ? { ...base, size: base.size * k } : base;
}

/** A widget library: one item per screen or shape, with an empty Root in front as in the game's own files. */
export function widgetLibrary(o: { items: InkItem[]; animations?: string; atlases: string[] }): string {
  let handle = 0;
  const items = [{ name: "Root", size: [3840, 2160] as Vec2, children: [] } as InkItem, ...o.items].map((item, i) => {
    const plain = new ItemWriter(handle, false);
    const first = plain.instance(item);
    const full = new ItemWriter(plain.handle, true);
    const second = full.instance(item);
    handle = full.handle;
    return {
      $type: "inkWidgetLibraryItem",
      name: cname(item.name),
      package: { Flags: 0, Type: Wrapper, Data: { File: { Version: 195, BuildVersion: 0, RootChunk: first, EmbeddedFiles: [] } } },
      packageData: { BufferId: String(i), Flags: 7471104, Type: Package, Data: { Version: 4, Sections: 7, CruidIndex: 0, CruidDict: {}, Chunks: [second] } },
    };
  });
  return cr2w({
    $type: "inkWidgetLibraryResource",
    animationLibraryResRef: resource(o.animations ?? ""),
    cookingPlatform: "PLATFORM_PC",
    externalDependenciesForInternalItems: o.atlases.map((a) => resource(a)),
    externalLibraries: [],
    libraryItems: items,
    rootDefinitionIndex: 0,
    rootResolution: "UltraHD_3840_2160",
    sequences: [],
    version: "Default",
  });
}

export type InkMode = "EasyIn" | "EasyOut" | "EasyInOut" | "EasyOutIn";
export type InkCurve = "Linear" | "Quadratic" | "Qubic" | "Quartic" | "Quintic" | "Sinusoidal" | "Exponential" | "Elastic" | "Circular" | "Back";
interface InkStepBase {
  start: number;
  duration: number;
  mode: InkMode;
  curve: InkCurve;
}
export type InkStep = InkStepBase &
  (
    | { what: "Transparency" | "Rotation"; from: number; to: number }
    | { what: "Translation" | "Scale" | "Shear" | "Size"; from: Vec2; to: Vec2 }
    | { what: "Color"; from: Rgb; to: Rgb }
    /** Plays a video widget's video from its start. `silent`: it does not keep time with its sound, as in the game's own ads. */
    | { what: "Video"; silent?: true }
    | { what: "Effect"; effect: InkEffect["type"]; name: string; param: string; from: number; to: number }
  );
export interface InkSequence {
  name: string;
  /** Each target is a child by its place in its parent's list, from the item's root; [] is the root. */
  targets: { path: number[]; steps: InkStep[] }[];
}

export function animLibrary(sequences: readonly InkSequence[]): string {
  return cr2w({ $type: "inkanimAnimationLibraryResource", cookingPlatform: "PLATFORM_PC", sequences: sequenceList(sequences, 0) });
}

/** The sequences as a library holds them, with handles from `next` on, to go beside others in one file. */
export function sequenceList(sequences: readonly InkSequence[], next: number): Json[] {
  const make = (data: () => Json): Json => {
    const HandleId = String(next++);
    return { HandleId, Data: data() };
  };
  const value = (s: InkStep, v: number | Vec2 | Rgb): unknown => (typeof v === "number" ? v : s.what === "Color" ? hdr(v as Rgb) : vec(v as Vec2));
  const step = (i: InkStep): Json => ({
    $type: `inkanim${i.what}Interpolator`,
    duration: i.duration,
    startDelay: i.start,
    interpolationDirection: "FromTo",
    interpolationMode: i.mode,
    interpolationType: i.curve,
    isAdditive: 0,
    useRelativeDuration: 0,
    ...(i.what === "Video"
      ? { startValue: 0, endValue: 0, allowSkipBackward: 1, audioEvent: cname("None"), retriggerAudioOnLoop: 0, synchronizeToAudio: i.silent ? 0 : 1 }
      : { startValue: value(i, i.from), endValue: value(i, i.to) }),
    ...(i.what === "Rotation" ? { goShortPath: 0 } : {}),
    ...(i.what === "Effect" ? { effectType: i.effect, effectName: cname(i.name), paramName: cname(i.param) } : {}),
  });
  return sequences.map((s) =>
    make(() => ({
      $type: "inkanimSequence",
      name: cname(s.name),
      definitions: s.targets.map((t) => make(() => ({ $type: "inkanimDefinition", events: [], interpolators: t.steps.map((i) => make(() => step(i))) }))),
      targets: s.targets.map((t) => make(() => ({ $type: "inkanimSequenceTargetInfo", path: t.path }))),
    })),
  );
}

/** A font file (.ttf or .otf) as the game keeps one: the file itself inside a small wrapper. */
export function fontFile(base64: string): string {
  return cr2w({ $type: "rendFont", cookingPlatform: "PLATFORM_PC", fontBuffer: { BufferId: "0", Flags: 7471104, Bytes: base64 } });
}

/** Where a part lies on its sheet, each side from 0 to 1. */
export interface AtlasPart {
  name: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** A picture sheet with its parts, in the three sizes the game picks from: the full one, 1080p and 720p. */
export function atlasFile(textures: readonly [string, string, string], parts: readonly AtlasPart[]): string {
  const dynamic = { $type: "inkDynamicTextureSlot", parts: [], texture: resource("") };
  return cr2w({
    $type: "inkTextureAtlas",
    activeTexture: "StaticTexture",
    cookingPlatform: "PLATFORM_PC",
    dynamicTexture: resource(""),
    dynamicTextureSlot: dynamic,
    isSingleTextureMode: 1,
    parts: [],
    slices: [],
    slots: {
      Elements: textures.map((texture) => ({
        $type: "inkTextureSlot",
        slices: [],
        texture: resource(texture),
        parts: parts.map((p) => ({
          $type: "inkTextureAtlasMapper",
          clippingRectInPixels: { $type: "Rect", bottom: 0, left: 0, right: 0, top: 0 },
          clippingRectInUVCoords: { $type: "RectF", Bottom: p.bottom, Left: p.left, Right: p.right, Top: p.top },
          partName: cname(p.name),
        })),
      })),
    },
    texture: resource(""),
    textureResolution: "UltraHD_3840_2160",
  });
}
