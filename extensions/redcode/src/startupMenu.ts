// The look of the main menu in the Startup Editor (docs/design/startup-editor.md, SU2 and SU4): the script that puts the
// modder's own video behind the game's menu and hides or changes its panel and its logo, and the menu itself for the
// preview, out of what src/adRead.ts reads of its file. No imports of Node.

import { OwnPictures } from "./adPreview";
import type { AdFile } from "./adTypes";
import type { MenuPart, MenuPartName, MenuParts, StartupMenu } from "./startupTypes";

/** The main menu's own file. */
export const MenuWidget = "base\\gameplay\\gui\\fullscreen\\main_menu\\singleplayer_menu.inkwidget";
/** The menu is drawn at this size, whatever the screen's. */
const Screen = { w: 3840, h: 2160 };
export const MenuStrength = 0.7;

/** How large the video is behind the menu: over all of it, its edges past the screen's, or whole inside it. */
export function menuSize(m: Pick<StartupMenu, "w" | "h" | "fit">): [number, number] {
  const k = (m.fit ? Math.min : Math.max)(Screen.w / m.w, Screen.h / m.h);
  return [Math.round(m.w * k), Math.round(m.h * k)];
}

/** The game's copy of a video with more dots than the menu shows is made smaller. */
export function menuVideoSize(m: Pick<StartupMenu, "w" | "h">): { size?: [number, number] } {
  const k = Math.max(Screen.w / m.w, Screen.h / m.h), to = (n: number) => Math.round((n * k) / 8) * 8;
  return k < 0.95 ? { size: [to(m.w), to(m.h)] } : {};
}

/** The parts that are changed, and no others. */
export const menuParts = ({ menu, panel, logo, song }: MenuParts): MenuParts => ({ ...(menu ? { menu } : {}), ...(panel ? { panel } : {}), ...(logo ? { logo } : {}), ...(song ? { song } : {}) });

/** Where a new picture goes: a panel over the whole height where the game's is, a logo where the game's is. */
export function partPlace(part: MenuPartName, w: number, h: number): { x: number; y: number; size: number } {
  if (part === "logo") return { x: 735, y: 540, size: Math.round(Math.min(1050, (340 * w) / h)) };
  const size = Math.round(Math.min(Screen.w, (Screen.h * w) / h));
  return { x: size > 1470 ? Math.round(size / 2) : 735, y: Screen.h / 2, size };
}

/** What makes up the panel. The soft shadow under it stays, so the menu's lines can be read on any video. */
const Panel = ["bgmain", "codeBLock", "tex", "bg2", "fullbg", "fullbg2", "fluffLayer", "inkImageWidget62", "textCode2"];
/** One of them that no animation of the game changes. */
const PanelPlace = "bg2";
/** The logo with Phantom Liberty and without. A band of the panel lies in both boxes. */
const Logos = ["Logo_Base", "Logo_EP1"];
const LogoToo = "logoDist6";
/** An empty box of the game's over the logos and under the menu's lines. */
const LogoPlace = "delete--frlr";

const float = (n: number): string => (Number.isInteger(n) ? `${n}.0` : String(Math.round(n * 1000) / 1000));

/** The mod's own files that the script shows. */
export interface MenuFiles {
  video: string;
  atlas: string;
  /** A picture's name in the atlas. */
  part(file: string): string;
}
const path = (p: string): string => `r"${p.replace(/\\/g, "\\\\")}"`;

/** Whether the menu's look needs the script: its music has one of its own. */
export const changesMenu = ({ menu, panel, logo }: MenuParts): boolean => !!(menu || panel || logo);

/** The script. `own` is the mod's folder in the game, which keeps its names apart from another mod's. */
export function menuScript(own: string, files: MenuFiles, { menu, panel, logo }: MenuParts): string {
  const out = [
    `// The look of the main menu, written by REDcode's Startup Editor. Apply writes it again.
module EdgeStartup.${/^\d/.test(own) ? `m_${own}` : own}

func FindPart(menu: ref<inkCompoundWidget>, name: CName) -> ref<inkWidget> {
  let i: Int32 = 0;
  while i < menu.GetNumChildren() {
    let part: ref<inkWidget> = menu.GetWidgetByIndex(i);
    if Equals(part.GetName(), name) {
      return part;
    };
    let inside: ref<inkCompoundWidget> = part as inkCompoundWidget;
    if IsDefined(inside) {
      let found: ref<inkWidget> = FindPart(inside, name);
      if IsDefined(found) {
        return found;
      };
    };
    i += 1;
  };
  return null;
}

func HidePart(menu: ref<inkCompoundWidget>, name: CName) -> Void {
  let part: ref<inkWidget> = FindPart(menu, name);
  if IsDefined(part) {
    part.SetVisible(false);
  };
}
`,
  ];
  const picture = (p: MenuPart | undefined) => (p?.kind === "picture" ? p : undefined), pictures = [panel, logo].some(picture);
  if (menu || picture(panel))
    out.push(`// The game's animations find the menu's parts by their number, so none may move up: a box takes the part's place, and holds
// it, hidden, and what is ours.
func BoxFor(menu: ref<inkCompoundWidget>, name: CName) -> ref<inkCanvas> {
  let i: Int32 = 0;
  while i < menu.GetNumChildren() {
    let part: ref<inkWidget> = menu.GetWidgetByIndex(i);
    if Equals(part.GetName(), name) {
      let box: ref<inkCanvas> = new inkCanvas();
      box.SetName(n"${own}_menu_box");
      box.SetSize(Vector2(${float(Screen.w)}, ${float(Screen.h)}));
      box.Reparent(menu, i);
      part.SetVisible(false);
      part.Reparent(box);
      return box;
    };
    let inside: ref<inkCompoundWidget> = part as inkCompoundWidget;
    if IsDefined(inside) {
      let found: ref<inkCanvas> = BoxFor(inside, name);
      if IsDefined(found) {
        return found;
      };
    };
    i += 1;
  };
  return null;
}
`);
  if (pictures)
    out.push(`func PutPicture(box: ref<inkCompoundWidget>, part: CName, at: Vector2, size: Vector2) -> Void {
  let image: ref<inkImage> = new inkImage();
  image.SetName(n"${own}_menu_picture");
  image.SetAtlasResource(${path(files.atlas)});
  image.SetTexturePart(part);
  image.SetAnchor(inkEAnchor.TopLeft);
  image.SetAnchorPoint(Vector2(0.5, 0.5));
  image.SetMargin(inkMargin(at.X, at.Y, 0.0, 0.0));
  image.SetSize(size);
  image.Reparent(box);
}
`);
  const put = (p: MenuPart | undefined, box: string): string => {
    const own = picture(p);
    return own ? `PutPicture(${box}, n"${files.part(own.file)}", Vector2(${float(own.x)}, ${float(own.y)}), Vector2(${float(own.size)}, ${float((own.size * own.h) / own.w)}));` : "";
  };
  const calls: string[] = [];
  if (menu) {
    const [w, h] = menuSize(menu);
    out.push(`func PutMenuVideo(menu: ref<inkCompoundWidget>) -> Void {
  let box: ref<inkCanvas> = BoxFor(menu, n"bganim");
  if !IsDefined(box) {
    return;
  };
  box.SetAnchor(inkEAnchor.Centered);
  box.SetAnchorPoint(Vector2(0.5, 0.5));
  let video: ref<inkVideo> = new inkVideo();
  video.SetName(n"${own}_menu_video");
  video.SetSize(Vector2(${float(w)}, ${float(h)}));
  video.SetAnchor(inkEAnchor.Centered);
  video.SetAnchorPoint(Vector2(0.5, 0.5));
  video.SetOpacity(${float(menu.strength)});
  video.SetVideoPath(${path(files.video)});
  video.SetLoop(true);
  video.Reparent(box);
  video.Play();
  // The game lays the loading screen of the newest save over its menu video.
  HidePart(menu, n"backgroundContainer");
}
`);
    calls.push("PutMenuVideo(menu);");
  }
  if (panel) {
    const mine = put(panel, "box");
    out.push(`func ChangePanel(menu: ref<inkCompoundWidget>) -> Void {
${mine ? `  let box: ref<inkCanvas> = BoxFor(menu, n"${PanelPlace}");
  if !IsDefined(box) {
    return;
  };
  ${mine}
` : ""}${Panel.filter((n) => !mine || n !== PanelPlace).map((n) => `  HidePart(menu, n"${n}");
`).join("")}}
`);
    calls.push("ChangePanel(menu);");
  }
  if (logo) {
    const mine = put(logo, "box");
    out.push(`func HideLogo(menu: ref<inkCompoundWidget>, name: CName) -> Void {
  let logo: ref<inkCompoundWidget> = FindPart(menu, name) as inkCompoundWidget;
  if !IsDefined(logo) {
    return;
  };
  let i: Int32 = 0;
  while i < logo.GetNumChildren() {
    let part: ref<inkWidget> = logo.GetWidgetByIndex(i);
    // The panel's.
    if NotEquals(part.GetName(), n"fullbg") && NotEquals(part.GetName(), n"fullbg2") {
      part.SetVisible(false);
    };
    i += 1;
  };
}

func ChangeLogo(menu: ref<inkCompoundWidget>) -> Void {
${mine ? `  let box: ref<inkCompoundWidget> = FindPart(menu, n"${LogoPlace}") as inkCompoundWidget;
  if !IsDefined(box) {
    return;
  };
  ${mine}
` : ""}  HidePart(menu, n"${LogoToo}");
${Logos.map((n) => `  HideLogo(menu, n"${n}");
`).join("")}}
`);
    calls.push("ChangeLogo(menu);");
  }
  out.push(`@wrapMethod(SingleplayerMenuGameController)
protected cb func OnInitialize() -> Bool {
  let done: Bool = wrappedMethod();
  let menu: ref<inkCompoundWidget> = this.GetRootCompoundWidget();
${calls.map((c) => `  ${c}
`).join("")}  return done;
}
`);
  return out.join("\n");
}

// --- the preview --------------------------------------------------------------------------------------------------

type Json = Record<string, unknown>;
type Tree = Json & { name: string; children?: { children: Tree[] } };

/** What stands over the video in the menu while it waits: not its windows, notices and buttons for one player. */
const Shown = ["shadowBlob", "bgmain", "codeBLock", "tex", "bg2", "Logo_Base", "logoDist6", "Logo_EP1", "mainListVert", "fluffLayer", "inkImageWidget62", "textCode2"];
/** The menu's lines come from the game's scripts. In English here. */
const Lines = ["CONTINUE", "NEW GAME", "LOAD GAME", "SETTINGS", "CREDITS", "QUIT GAME"];
export const MenuItem = "menu";
export const MenuVideoName = "menu_video";

const named = (t: Tree, name: string): Tree | undefined => (t.name === name ? t : (t.children?.children ?? []).map((c) => named(c, name)).find(Boolean));

/** The logo's second pictures flash up line by line and are gone: not in a still menu. */
const passing = (t: Tree): boolean => ((t.effects as { $type?: string }[] | undefined) ?? []).some((e) => e.$type === "inkScanlineWipeEffect");
const settle = (t: Tree): void => {
  if (!t.children) return;
  t.children.children = t.children.children.filter((c) => !passing(c));
  t.children.children.forEach(settle);
};

/** The menu as one drawing, with the modder's video behind it, and their panel and logo. */
export function menuPicture(file: AdFile, { menu, panel, logo }: MenuParts): AdFile {
  const root = structuredClone(file.items.Root?.root) as Tree | undefined, line = file.items.PauseButtonItem?.root as Tree | undefined;
  if (!root?.children) throw new Error("The game's main menu has another make than REDcode knows.");
  // Its picture is there only with Phantom Liberty, and then the menu has the other logo.
  const more = named(root, "fullbg2") as (Tree & { textureAtlas?: { DepotPath?: unknown } }) | undefined, sheet = String((more?.textureAtlas?.DepotPath as { $value?: unknown } | undefined)?.$value ?? more?.textureAtlas?.DepotPath ?? "");
  const liberty = !!sheet && Object.keys(file.parts).some((k) => k.startsWith(sheet));
  root.children.children = root.children.children.filter((c) => Shown.includes(c.name) && c.name !== (liberty ? "Logo_Base" : "Logo_EP1"));
  settle(root);
  const list = named(root, "mainListVert");
  if (list && line)
    list.children = {
      children: Lines.map((text) => {
        const own = structuredClone(line), label = named(own, "label");
        if (label) label.text = text;
        // It only keeps the line's width: the game draws no frame there.
        const size = named(own, "minSize");
        if (size) size.opacity = 0;
        return own;
      }),
    };
  const like = root.children.children[0]!.layout as Json, none = { left: 0, top: 0, right: 0, bottom: 0 };
  const own = (anchor: string, left: number, top: number, w: number, h: number, more: Json): Tree =>
    ({ visible: 1, opacity: 1, size: { X: w, Y: h }, layout: { ...like, anchor, anchorPoint: { X: 0.5, Y: 0.5 }, margin: { ...none, left, top }, padding: none, HAlign: "Fill", VAlign: "Fill" }, tintColor: { Red: 1, Green: 1, Blue: 1, Alpha: 1 }, effects: [], ...more }) as unknown as Tree;
  const picture = (p: MenuPart, name: string): Tree[] =>
    p.kind === "picture" ? [own("TopLeft", p.x, p.y, p.size, (p.size * p.h) / p.w, { $type: "inkImageWidget", name, textureAtlas: { DepotPath: OwnPictures }, texturePart: p.file, contentHAlign: "Fill", contentVAlign: "Fill" })] : [];
  const parts = root.children, boxes = parts.children.filter((c) => Logos.includes(c.name) && c.children);
  if (logo) {
    for (const b of boxes) b.children!.children = b.children!.children.filter((c) => Panel.includes(c.name));
    parts.children = parts.children.filter((c) => c.name !== LogoToo);
    parts.children.splice(parts.children.findIndex((c) => c.name === "mainListVert"), 0, ...picture(logo, "menu_logo"));
  }
  if (panel) {
    for (const b of boxes) b.children!.children = b.children!.children.filter((c) => !Panel.includes(c.name));
    parts.children.splice(parts.children.findIndex((c) => c.name === PanelPlace), 0, ...picture(panel, "menu_panel"));
    parts.children = parts.children.filter((c) => !Panel.includes(c.name));
  }
  if (menu) parts.children.unshift(own("Centered", 0, 0, ...menuSize(menu), { $type: "inkVideoWidget", name: MenuVideoName, opacity: menu.strength, videoResource: { DepotPath: MenuVideoName } }));
  return { ...file, items: { [MenuItem]: { root } }, sequences: [] };
}
