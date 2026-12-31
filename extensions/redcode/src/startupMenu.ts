// The Startup Editor's menu video (docs/design/startup-editor.md, SU2): the script that puts the modder's own video behind
// the game's main menu, and the menu itself for the preview, out of what src/adRead.ts reads of its file. No imports of Node.

import type { AdFile } from "./adTypes";
import type { StartupMenu } from "./startupTypes";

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

const float = (n: number): string => (Number.isInteger(n) ? `${n}.0` : String(Math.round(n * 1000) / 1000));

/**
 * The script. `own` is the mod's folder in the game, which keeps its names apart from another mod's.
 *
 * The game's animations find the parts of the menu by their number, so none may move up: a box takes the place of the
 * game's video, and holds that one and ours.
 */
export function menuScript(own: string, video: string, menu: StartupMenu): string {
  const [w, h] = menuSize(menu), name = `${own}_menu_video`;
  return `// The main menu's video, written by REDcode's Startup Editor. Apply writes it again.
module EdgeStartup.${/^\d/.test(own) ? `m_${own}` : own}

func PutMenuVideo(menu: ref<inkCompoundWidget>) -> Bool {
  let i: Int32 = 0;
  while i < menu.GetNumChildren() {
    let part: ref<inkWidget> = menu.GetWidgetByIndex(i);
    if Equals(part.GetName(), n"bganim") {
      let box: ref<inkCanvas> = new inkCanvas();
      box.SetName(n"${name}_box");
      box.SetSize(Vector2(${float(Screen.w)}, ${float(Screen.h)}));
      box.SetAnchor(inkEAnchor.Centered);
      box.SetAnchorPoint(Vector2(0.5, 0.5));
      box.Reparent(menu, i);
      part.SetVisible(false);
      part.Reparent(box);
      let video: ref<inkVideo> = new inkVideo();
      video.SetName(n"${name}");
      video.SetSize(Vector2(${float(w)}, ${float(h)}));
      video.SetAnchor(inkEAnchor.Centered);
      video.SetAnchorPoint(Vector2(0.5, 0.5));
      video.SetOpacity(${float(menu.strength)});
      video.SetVideoPath(r"${video.replace(/\\/g, "\\\\")}");
      video.SetLoop(true);
      video.Reparent(box);
      video.Play();
      return true;
    };
    let inside: ref<inkCompoundWidget> = part as inkCompoundWidget;
    if IsDefined(inside) && PutMenuVideo(inside) {
      return true;
    };
    i += 1;
  };
  return false;
}

// The game lays the loading screen of the newest save over its menu video.
func HideSaveScreen(menu: ref<inkCompoundWidget>) -> Bool {
  let i: Int32 = 0;
  while i < menu.GetNumChildren() {
    let part: ref<inkWidget> = menu.GetWidgetByIndex(i);
    if Equals(part.GetName(), n"backgroundContainer") {
      part.SetVisible(false);
      return true;
    };
    let inside: ref<inkCompoundWidget> = part as inkCompoundWidget;
    if IsDefined(inside) && HideSaveScreen(inside) {
      return true;
    };
    i += 1;
  };
  return false;
}

@wrapMethod(SingleplayerMenuGameController)
protected cb func OnInitialize() -> Bool {
  let done: Bool = wrappedMethod();
  let menu: ref<inkCompoundWidget> = this.GetRootCompoundWidget();
  if PutMenuVideo(menu) {
    HideSaveScreen(menu);
  };
  return done;
}
`;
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

/** The menu as one drawing, with the modder's video behind it. */
export function menuPicture(file: AdFile, menu: StartupMenu | undefined): AdFile {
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
  if (menu) {
    const [w, h] = menuSize(menu), like = root.children.children[0]!;
    const layout = { ...(like.layout as Json), anchor: "Centered", anchorPoint: { X: 0.5, Y: 0.5 }, margin: { left: 0, top: 0, right: 0, bottom: 0 }, padding: { left: 0, top: 0, right: 0, bottom: 0 }, HAlign: "Fill", VAlign: "Fill" };
    root.children.children.unshift({ $type: "inkVideoWidget", name: MenuVideoName, visible: 1, opacity: menu.strength, size: { X: w, Y: h }, layout, tintColor: { Red: 1, Green: 1, Blue: 1, Alpha: 1 }, effects: [], videoResource: { DepotPath: MenuVideoName } } as unknown as Tree);
  }
  return { ...file, items: { [MenuItem]: { root } }, sequences: [] };
}
