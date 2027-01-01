// The screens of the Theme Editor's preview (docs/design/theme-editor.md, TH2 and TH3), put together from the game's own
// files, which src/themeRead.ts opens. The game's scripts fill these screens while it runs: which lines the menu has, what
// is in the inventory, how much health there is, the map. That part is ours, and stands in for a moment of play.

type Json = Record<string, unknown>;
export type Tree = Json & { name: string; children?: { children: Tree[] } };
/** One state for all of an item, or a state for a widget and what is in it, by the widget's name. */
export type States = string | Readonly<Record<string, string>>;
export type Trees = (file: string, name: string, states?: States) => Tree;

const Gui = "base\\gameplay\\gui\\";
export const Files = {
  pause: `${Gui}fullscreen\\pause_menu\\pause_menu.inkwidget`,
  health: `${Gui}widgets\\healthbar\\playerhealthbar.inkwidget`,
  quest: `${Gui}widgets\\quests\\quest_tracker.inkwidget`,
  ammo: `${Gui}widgets\\ammo_counter\\ammo_counter.inkwidget`,
  map: `${Gui}widgets\\minimap\\minimap.inkwidget`,
  hub: `${Gui}fullscreen\\hub_menu\\new_hub.inkwidget`,
  inventory: `${Gui}fullscreen\\inventory\\inventory_screen.inkwidget`,
  slots: `${Gui}common\\components\\slots.inkwidget`,
  cyberware: `${Gui}fullscreen\\ripperdoc\\ripperdoc.inkwidget`,
  character: `${Gui}fullscreen\\perks\\new_perks.inkwidget`,
  city: `${Gui}fullscreen\\world_map\\world_map.inkwidget`,
  pin: `${Gui}fullscreen\\world_map\\mappins\\default_mappin.inkwidget`,
} as const;

/** The name of the picture behind the pause screens, which the page paints itself. */
export const BackdropFilm = "theme backdrop";

export const themeScreens = (tree: Trees): Record<string, { root: Json }> =>
  Object.fromEntries(Object.entries({ menu, hud, inventory, cyberware, character, map }).map(([id, make]) => [id, { root: make(tree) }]));

export const inside = (t: Tree): Tree[] => t.children?.children ?? [];
const named = (t: Tree | undefined, ...names: string[]): Tree | undefined => {
  const find = (w: Tree, name: string): Tree | undefined => (w.name === name ? w : inside(w).map((c) => find(c, name)).find(Boolean));
  return names.reduce<Tree | undefined>((w, name) => w && find(w, name), t);
};
const each = (t: Tree, take: (t: Tree) => void): void => {
  take(t);
  inside(t).forEach((c) => each(c, take));
};
/** Takes widgets out, by name, wherever they are. */
const without = (t: Tree, ...names: string[]): void => {
  if (t.children) t.children.children = inside(t).filter((c) => !names.includes(c.name));
  inside(t).forEach((c) => without(c, ...names));
};
/** Leaves of a tree only some widgets, and what leads to them. */
const only = (t: Tree, ...keep: (Tree | undefined)[]): boolean => {
  if (keep.includes(t)) return true;
  const way = inside(t).filter((c) => only(c, ...keep));
  if (t.children) t.children.children = way;
  return way.length > 0;
};
const write = (t: Tree | undefined, name: string, text: string): void => {
  const w = named(t, name);
  if (w) Object.assign(w, { text, visible: 1 });
};
const show = (t: Tree | undefined, name: string, opacity = 1): void => {
  const w = named(t, name);
  if (w) Object.assign(w, { visible: 1, opacity });
};
const fill = (t: Tree | undefined, children: Tree[]): void => {
  if (t) t.children = { children };
};
const picture = (t: Tree | undefined, atlas: string, part: string): void => {
  if (t) Object.assign(t, { textureAtlas: { DepotPath: atlas }, texturePart: part, visible: 1 });
};

const box = { X: 1, Y: 1 };
/** A widget of our own. `at`: where it is held in what is around it, and by which point of itself. */
function made(type: string, name: string, size: [number, number], more: Json = {}, at: { anchor?: string; point?: [number, number]; margin?: [number, number, number, number] } = {}): Tree {
  const [left, top, right, bottom] = at.margin ?? [0, 0, 0, 0], none = { left: 0, top: 0, right: 0, bottom: 0 };
  return {
    $type: `ink${type}Widget`,
    name,
    size: { X: size[0], Y: size[1] },
    visible: 1,
    opacity: 1,
    tintColor: { Red: 1, Green: 1, Blue: 1, Alpha: 1 },
    effects: [],
    layout: { anchor: at.anchor ?? "TopLeft", anchorPoint: { X: at.point?.[0] ?? 0, Y: at.point?.[1] ?? 0 }, margin: { left, top, right, bottom }, padding: none, HAlign: "Fill", VAlign: "Fill" },
    renderTransform: { rotation: 0, scale: box, shear: { X: 0, Y: 0 }, translation: { X: 0, Y: 0 } },
    renderTransformPivot: { X: 0.5, Y: 0.5 },
    ...more,
  };
}
const screen = (children: Tree[]): Tree => made("Canvas", "Root", [3840, 2160], { childOrder: "Forward", children: { children } });
const rgb = (Red: number, Green: number, Blue: number, Alpha = 1) => ({ Red, Green, Blue, Alpha });
const takes = (color: string) => ({ propertyManager: { bindings: [{ propertyName: "tintColor", stylePath: color }] } });
/** Night over a street, for the game's world. */
const world = (): Tree[] => [
  made("Gradient", "sky", [3840, 1500], { startColor: rgb(0.1, 0.12, 0.17), endColor: rgb(0.34, 0.32, 0.36), angle: 0, gradientMode: "Linear" }),
  ...([[0, 520, 560, 0.1], [520, 760, 420, 0.14], [900, 380, 380, 0.11], [1240, 900, 620, 0.17], [1820, 640, 300, 0.12], [2080, 960, 540, 0.18], [2580, 420, 420, 0.12], [2960, 700, 380, 0.15], [3300, 300, 540, 0.1]] as const).map(([x, y, w, light], i) =>
    made("Rectangle", `house${i}`, [w, 1500 - y], { tintColor: rgb(light, light * 1.02, light * 1.15) }, { margin: [x, y, 0, 0] }),
  ),
  made("Gradient", "street", [3840, 660], { startColor: rgb(0.2, 0.19, 0.2), endColor: rgb(0.08, 0.08, 0.1), angle: 0, gradientMode: "Linear" }, { margin: [0, 1500, 0, 0] }),
];

// --- the menu and the HUD -----------------------------------------------------------------------------------------

/** The menu's lines come from the game's scripts. In English here. */
const Lines = ["CONTINUE", "SAVE GAME", "LOAD GAME", "SETTINGS", "PHOTO MODE", "QUIT TO MAIN MENU"];

function menu(tree: Trees): Tree {
  const root = tree(Files.pause, "Root");
  without(root, "GogPanel", "EmporiumFeaturesButton", "inputHorizontal", "button_hints", "quickSaveCanvas", "gameVersionCanvas", "fluff_container", "Logo_Base");
  // The logo's second pictures flash up line by line and are gone: not in a still menu.
  each(root, (t) => {
    if (t.children) t.children.children = inside(t).filter((c) => !((c.effects as { $type?: string }[] | undefined) ?? []).some((e) => e.$type === "inkScanlineWipeEffect"));
  });
  const list = named(root, "mainListVert");
  if (list)
    list.children = {
      children: Lines.map((text, i) => {
        const line = tree(Files.pause, "PauseButtonItem", i === 1 ? "Hover" : "Default");
        write(line, "label", text);
        without(line, "blocked_bg", "blocked_frame", "blocked_icon", "blocked_fluff");
        // It only keeps the line's width: the game draws no frame there.
        const wide = named(line, "minSize");
        if (wide) wide.opacity = 0;
        if (i === 1) ["bg", "frame", "fluff"].forEach((n) => show(line, n));
        return line;
      }),
    };
  show(root, "expansionNotification");
  write(root, "title", "A notice");
  write(root, "text", "Notices and questions have this look.");
  return screen([...world(), made("Rectangle", "shade", [3840, 2160], { tintColor: rgb(0, 0, 0), opacity: 0.5 }), root]);
}

function hud(tree: Trees): Tree {
  const place = (t: Tree, name: string, size: [number, number], anchor: string, point: [number, number], margin: [number, number, number, number]) => made("Canvas", name, size, { childOrder: "Forward", children: { children: [t] } }, { anchor, point, margin });

  const health = tree(Files.health, "RootVert");
  without(health, "full_frame", "absolute_position", "absolute_position_damage_preview", "use_feedback", "Progressbar_Change_Flash", "overshield_bar_holder", "level_numer_increase", "level_up_arrow");
  write(health, "level_numer", "24");
  const ram = named(health, "barsContainer"), sized = (t: Tree, w: string, x: number) => {
    const s = named(t, w)?.size as { X: number } | undefined;
    if (s) s.X = x;
  };
  if (ram) ram.children = { children: Array.from({ length: 10 }, (_, i) => tree(Files.health, "quickhackBar", i < 7 ? "Unused" : "Used")) };
  // Some health is gone, and half of a level is won.
  sized(health, "full", 400);
  sized(health, "exp_bar_full", 260);

  const quest = tree(Files.quest, "Root");
  without(quest, "TrackedMappinTracker");
  const title = named(quest, "QuestName");
  if (title) Object.assign(title, { text: "The Long Way Home", ...takes("MainColors.ActiveYellow") });
  const goals = named(quest, "ObjectiveList");
  if (goals)
    goals.children = {
      children: ([["Follow the van.", "tracked_quest"], ["Talk to the driver.", "Default"]] as const).map(([text, state]) => {
        const goal = tree(Files.quest, "Objective", state);
        write(goal, "title", text);
        if (state === "Default") without(goal, "fill");
        return goal;
      }),
    };

  const ammo = tree(Files.ammo, "Root");
  without(ammo, "vehicle_container", "left_ammo_current", "left_ammo_all", "left_weapon_holder", "left_weapon_name", "additional_info");
  write(ammo, "right_ammo_current", "24");
  write(ammo, "right_ammo_all", "0180");

  const map = tree(Files.map, "Root");
  without(map, "maskedContainer", "glitchContainer", "Loading", "signallostContainer", "combatBorderHighlight", "autoDriveBorderHighlight", "courier_timer", "alternativeIconContainer");
  write(map, "locationText", "LITTLE CHINA");
  write(map, "timeText", "9:41 PM");
  write(map, "player_zone_text", "PUBLIC AREA");
  without(map, "timeNoConnectionText");
  const plate = named(map, "MiniMapContainer");
  if (plate) {
    const road = (x: number, y: number, w: number, h: number, turn = 0) => made("Rectangle", "road", [w, h], { ...takes("MiniMapStyle.RoadColor"), opacity: 0.3, renderTransform: { rotation: turn, scale: box, shear: { X: 0, Y: 0 }, translation: { X: 0, Y: 0 } } }, { margin: [x, y, 0, 0] });
    const house = (x: number, y: number, w: number, h: number) => [
      made("Rectangle", "floor", [w, h], { ...takes("MiniMapStyle.FloorColor"), opacity: 0.1 }, { margin: [x, y, 0, 0] }),
      made("Border", "wall", [w, h], { ...takes("MiniMapStyle.ExteriorWallColor"), opacity: 0.25, thickness: 2 }, { margin: [x, y, 0, 0] }),
    ];
    const ours = [made("Rectangle", "ground", [410, 410], { ...takes("ShadowBlob.BackgroundColour"), opacity: 0.75 }, { margin: [20, 20, 0, 0] }), road(195, 20, 54, 410), road(20, 300, 410, 40), road(249, 120, 181, 26), ...house(50, 60, 120, 90), ...house(60, 190, 100, 80), ...house(280, 180, 120, 90), ...house(290, 40, 90, 60), ...house(70, 360, 110, 60), ...house(290, 360, 120, 60)];
    // The list of the map is drawn from its end.
    plate.children!.children.push(...(plate.childOrder === "Backward" ? [...ours].reverse() : []));
    if (plate.childOrder !== "Backward") plate.children!.children.unshift(...ours);
  }
  return screen([
    ...world(),
    place(health, "health", [700, 200], "TopLeft", [0, 0], [80, 110, 0, 0]),
    place(map, "minimap", [450, 450], "TopRight", [1, 0], [0, 110, 110, 0]),
    place(quest, "quest", [680, 210], "TopRight", [1, 0], [0, 680, 110, 0]),
    place(ammo, "ammo", [1100, 200], "BottomRight", [1, 1], [0, 0, 79, 100]),
  ]);
}

// --- the pause screens --------------------------------------------------------------------------------------------

/** The hub's screens, in the order of its line. */
const Tabs = ["CYBERWARE", "INVENTORY", "MAP", "CHARACTER", "JOURNAL"] as const;
/** What lies above a pause screen: the hub's line with its screens, V's level and money. */
function hubLine(tree: Trees, name: (typeof Tabs)[number]): Tree {
  const tab = "new_menu_element17", top = named(tree(Files.hub, "Root"), "topPanels")!;
  without(top, "previousZeroSize", "nextZeroSize", "zero_size_holder", "centralLine");
  fill(
    named(top, "label_container"),
    Tabs.map((text) => {
      const t = named(tree(Files.hub, "Root", text === name ? { [tab]: "Selected" } : "Default"), tab)!;
      write(t, "txtValue", text);
      if (text === name) Object.assign(named(t, "line") ?? {}, takes("MainColors.ActiveBlue"));
      return t;
    }),
  );
  const bar = (holder: string, value: string, share: number) => {
    const t = named(top, holder);
    write(t, "value", value);
    const part = (n: string, k: number) => {
      const layout = named(t, "barWrapper", n)?.layout as Json | undefined;
      if (layout) layout.sizeCoefficient = k;
    };
    part("bar", share);
    part("spacer", 1 - share);
  };
  bar("level_holder", "24", 0.6);
  bar("cred_holder", "31", 0.35);
  write(named(top, "weight_holder"), "value", "182/320");
  write(named(top, "credit_holder"), "value", "48,250");
  return top;
}
/** A screen of the hub, over the menu background. */
const pauseScreen = (tree: Trees, name: (typeof Tabs)[number], ...content: Tree[]): Tree => screen([made("Video", "backdrop", [3840, 2160], { videoResource: { DepotPath: BackdropFilm } }), ...content, hubLine(tree, name)]);

type Quality = "Common" | "Uncommon" | "Rare" | "Epic" | "Legendary";
interface Thing {
  /** The number of the game's sheet of item pictures, and the picture's name there. */
  icon: readonly [number, string];
  quality: Quality;
  /** What stands at its foot: the rounds of a weapon, or how many there are. */
  count?: string;
  /** A weapon's kind. */
  kind?: string;
}
/** Marks that a cell has for moments that are not shown here. */
const Moments = ["upgradeCanvas", "backgroundHover", "backgroundEquippedHover", "backgroundIconic", "transmog", "transmogControls", "itemFallbackIcon", "errorIndicator", "perkWrapper", "rightContainer", "backgroundBlueprint", "blueprintIcon", "requirementsWrapper", "selectedFrame", "selectedFrame2", "lockedIcon", "wardrobeIcon", "wardrobeIconDisabled", "equipped_feedback", "texture_top_masked", "switchToPrimaryContainer", "switchToSecondaryContainer", "weaponParts", "dualWieldWrapper", "backgroundEmptyFrame", "progressBarRoot", "itemMods", "hud"];
const Equipped = ["backgroundEquipped", "backgroundEquippedLines", "frameEquipped", "backgroundEquippedFrame", "equippedMarker"];

/** A cell of the inventory with what V wears in it, or an empty one. */
function cell(tree: Trees, kind: "weaponDisplay" | "itemDisplay" | "outfitDisplay", thing?: Thing): Tree {
  const t = tree(Files.slots, kind, thing ? { rarity: thing.quality } : "Default");
  without(t, ...Moments);
  if (!thing) {
    without(t, "itemIcon", "rarity", "ammoContainer", "weaponTypeContainer", "cyberwareEmptyIcon", ...Equipped);
    return t;
  }
  without(t, "emptyItemLines", "itemEmptyIcon", "cyberwareEmptyIcon", "rarityEmpty", "frame");
  const icon = named(t, "itemIcon");
  picture(icon, `${Gui}common\\icons\\items\\item_icons${thing.icon[0]}.inkatlas`, thing.icon[1]);
  // The picture has its own colors: the rarity's is for the ones that have no picture yet.
  if (icon) Object.assign(icon, { tintColor: rgb(1, 1, 1), propertyManager: undefined });
  if (thing.count) write(named(t, "ammoContainer"), "label", thing.count);
  else without(t, "ammoContainer");
  if (thing.kind) write(named(t, "weaponTypeContainer"), "label", thing.kind);
  return t;
}

const wear = (sheet: number, name: string, quality: Quality): Thing => ({ icon: [sheet, name], quality });

function inventory(tree: Trees): Tree {
  const root = tree(Files.inventory, "Root", { HyperlinkButton_Backpack: "Hover" }), all = named(root, "default_wrapper")!;
  only(root, all);
  all.children!.children = inside(all).filter((c) => ["weaponsContainer", "headContainer", "chestContainer", "legsContainer", "outfitContainer", "cyberware_slots", "quickslots", "menuLinks"].includes(c.name));
  without(all, "HyperlinkButton_Cyberware", "Description");
  const labels: Record<string, string> = { weaponsContainer: "WEAPONS", headContainer: "HEAD", chestContainer: "UPPER BODY", legsContainer: "LOWER BODY", outfitContainer: "OUTFIT", cyberware_slots: "CYBERWARE", quickslots: "QUICK ACCESS" };
  for (const [group, text] of Object.entries(labels)) write(named(all, group), "label", text);
  write(all, "label_stats", "RELATED");
  fill(named(all, "weaponGrid"), [
    cell(tree, "weaponDisplay", { icon: [4, "weapon_Preset_Base_Lexington_None__Default"], quality: "Epic", count: "180", kind: "PISTOL" }),
    cell(tree, "weaponDisplay", { icon: [4, "weapon_Preset_Katana_Default_None__Default"], quality: "Legendary", kind: "KATANA" }),
    cell(tree, "weaponDisplay"),
  ]);
  const one = (grid: string, thing?: Thing, kind: "itemDisplay" | "outfitDisplay" = "itemDisplay") => fill(named(all, grid), [cell(tree, kind, thing)]);
  one("headGrid", wear(4, "clothing_player_head_item_h1_cap_06_old_02__Male_TPP_", "Common"));
  one("faceGrid", wear(4, "clothing_player_face_item_f1_glasses_06_basic_01__Female_TPP_", "Uncommon"));
  one("outerChestGrid", wear(4, "clothing_player_outer_torso_item_t2_jacket_09_old_01__Female_TPP_", "Rare"));
  one("innerChestGrid", wear(4, "clothing_player_inner_torso_item_t1_undershirt_03_basic_02__Male_", "Common"));
  one("legsGrid", wear(4, "clothing_player_legs_item_l1_pants_01_basic_01__Male_", "Rare"));
  one("feetGrid", wear(4, "clothing_player_feet_item_s1_boots_10_old_02__Male_", "Uncommon"));
  one("outfitGrid", undefined, "outfitDisplay");
  fill(
    named(all, "slots"),
    ([["cw_eyes_4eye", "Rare"], ["cw_frontalcortex_memoryreplenishment", "Epic"], ["cw_nervoussystem_painducer", "Uncommon"], ["cw_system_arasakacyberdeck", "Legendary"]] as const).map(([name, quality]) => cell(tree, "itemDisplay", wear(6, name, quality))),
  );
  one("consumableGrid");
  fill(named(all, "quickslotGrid"), [cell(tree, "itemDisplay", { icon: [6, "grenade_incendiary_homing_2_militech"], quality: "Rare", count: "3" })]);
  // The game adds the wardrobe's button while it runs, a copy of the others.
  const stats = named(all, "HyperlinkButton_Stats");
  if (stats)
    each(all, (t) => {
      if (inside(t).includes(stats)) t.children!.children = inside(t).flatMap((c) => (c === stats ? [c, { ...structuredClone(c), name: "HyperlinkButton_Wardrobe" }] : [c]));
    });
  // The button the mouse is on has a frame of its own.
  for (const [name, text, part, on] of [["Backpack", "BACKPACK", "ico_backpack", true], ["Crafting", "CRAFTING", "ico_cafting", false], ["Stats", "STATS", "ico_stats_hub", false], ["Wardrobe", "WARDROBE", "ico_wardrobe_hub", false]] as const) {
    const b = named(all, `HyperlinkButton_${name}`);
    write(b, "txtValue", text);
    picture(named(b, "image"), `${Gui}fullscreen\\hub_menu\\hub_atlas.inkatlas`, part);
    if (b && !on) without(b, "hoverFrames");
  }
  return pauseScreen(tree, "INVENTORY", root);
}

/** The groups of cyberware: where each stands, its name, what is in it, and whether it lies left of V. */
const Implants: readonly (readonly [string, string, boolean, readonly (readonly [number, string, Quality] | undefined)[]])[] = [
  ["frontalAnchor", "FRONTAL CORTEX", true, [[6, "cw_frontalcortex_memoryreplenishment", "Epic"], [6, "cw_frontalcortex_fastaccessmemory", "Rare"], undefined]],
  ["armsAnchor", "ARMS", true, [undefined]],
  ["skeletonAnchor", "SKELETON", true, [[7, "cw_skeleton_proximityreducer", "Uncommon"], [7, "cw_skeleton_enhancedtissue", "Rare"]]],
  ["nervousAnchor", "NERVOUS SYSTEM", true, [[6, "cw_nervoussystem_painducer", "Uncommon"], [7, "cw_nervoussystem_reflexrecorder", "Epic"], undefined]],
  ["integumentaryAnchor", "INTEGUMENTARY SYSTEM", true, [[6, "cw_integumentary_opticalcamo", "Legendary"], undefined, undefined]],
  ["systemAnchor", "OPERATING SYSTEM", false, [[6, "cw_cyberdeck_arasaka", "Legendary"]]],
  ["OcularNew", "FACE", false, [[6, "cw_eyes_4eye", "Rare"]]],
  ["handsAnchorNew", "HANDS", false, [[7, "cw_hands_powergrip", "Common"], undefined]],
  ["cardiovascularAnchor", "CIRCULATORY SYSTEM", false, [[7, "cw_circulatory_bloodpump", "Rare"], [6, "cw_circulatory_tyrosineinjector", "Uncommon"], [7, "cw_circulatory_healthmonitor", "Common"]]],
  ["legsAnchor", "LEGS", false, [[6, "cw_legs_boostedtendons", "Rare"]]],
];

function cyberware(tree: Trees): Tree {
  const bars = 50, used = 31, top = 38;
  const root = tree(Files.cyberware, "Root", { currentCapacityLabel: "Safe_Default", currentArmorLabel: "Armor_Mid" }), all = named(root, "wrapper")!;
  all.children!.children = inside(all).filter((c) => Implants.some(([anchor]) => c.name === anchor));
  only(root, all, named(root, "capacity_bar"), named(root, "armor_bar"));
  for (const [anchor, name, left, things] of Implants) {
    const grid = tree(Files.cyberware, left ? "CWInventoryMiniGridRight" : "CWInventoryMiniGridLeft"), cells = named(grid, "grid");
    write(grid, "label", name);
    without(grid, "NEW");
    fill(cells, things.map((x) => cell(tree, "itemDisplay", x && wear(...x))));
    if (cells) cells.wrappingWidgetCount = things.length;
    fill(named(all, anchor), [grid]);
  }
  // The two meters: bars from the foot up as far as V has some, and the longest where the number stands. The style gives them
  // their opacity, none to the rest.
  const meter = (which: string, bar: string, on: string, opacity: number, wide: number, slope: number, at: number) => {
    const t = named(root, which);
    show(root, which);
    fill(
      named(t, "barsContainer"),
      Array.from({ length: bars }, (_, i) => {
        const b = tree(Files.cyberware, bar, on), line = named(b, "bar"), near = i - (at - 4);
        without(b, "highlight");
        if (line) Object.assign(line, { opacity: i < at ? opacity : 0, renderTransform: { rotation: 0, scale: { X: wide + (near >= 0 && i < at ? near * near * slope : 0), Y: 1 }, shear: { X: 0, Y: 0 }, translation: { X: 0, Y: 0 } } });
        return b;
      }),
    );
    return t;
  };
  const down = (t: Tree | undefined, name: string, at: number) => {
    const m = (named(t, name)?.layout as Json | undefined)?.margin as { top: number } | undefined;
    if (m) m.top = (bars - at) * 18;
  };
  const capacity = meter("capacity_bar", "CapacityMeterBar", "Safe_Default", 0.7, 1, 0.075, used), armor = meter("armor_bar", "ArmorMeterBar", "Armor_Mid", 0.6, 1.63, 0.25, 22);
  for (const t of [capacity, armor]) if (t) without(t, "thresholdLine", "overchargeBox", "costCapacityLabel", "costArmorLabel", "capacityHoverArea", "armorHoverArea", "mask");
  if (armor) without(armor, "maxCapacityLabel");
  down(capacity, "currentCapacityLabel", used);
  down(capacity, "maxCapacityLabel", top);
  down(armor, "currentArmorLabel", 22);
  write(named(capacity, "currentCapacityLabel"), "labelText", "186");
  write(named(capacity, "maxCapacityLabel"), "labelText", "228");
  write(named(armor, "currentArmorLabel"), "labelText", "214");
  return pauseScreen(tree, "CYBERWARE", root);
}

function character(tree: Trees): Tree {
  const root = tree(Files.character, "Root", { reflexes: "Hovered" }), all = named(root, "attributes_canvas")!;
  all.children!.children = inside(all).filter((c) => c.name !== "johnny");
  root.children!.children = inside(root).filter((c) => c === all || c.name === "master_BG");
  without(all, "reset", "titlePanel", "superplus", "locked", "colliderShape", "inkBorderWidget22");
  const icons = `${Gui}common\\icons\\attributes_icons.inkatlas`;
  for (const [name, text, value, atlas, part] of [
    ["reflexes", "REFLEXES", "12", icons, "ico_ref"],
    ["body", "BODY", "6", icons, "ico_body"],
    ["intelligence", "INTELLIGENCE", "15", icons, "ico_int"],
    ["technical_ability", "TECHNICAL ABILITY", "9", icons, "ico_tech"],
    ["cool", "COOL", "4", icons, "ico_cool"],
    ["espionage", "RELIC", "3", `${Gui}fullscreen\\perks\\atlas_perks.inkatlas`, "ico_atrib_relic"],
  ] as const) {
    const t = named(all, name);
    write(t, "name", text);
    write(t, "value", value);
    picture(named(t, "attributeIcon"), atlas, part);
    // Only the attribute the mouse is on has bright wires.
    Object.assign(named(t, "connection") ?? {}, { ...takes("MainColors.Red"), opacity: 0.3 });
  }
  // The relic has no level, and its own blue.
  const relic = named(all, "espionage");
  if (relic) {
    without(relic, "value");
    for (const n of ["name", "attributeIcon"]) Object.assign(named(relic, n) ?? {}, takes("MainColors.RelicColor"));
  }
  write(all, "level_label", "Level");
  write(all, "level_value", "24");
  for (const [row, value, text] of [["valueWrapper1", "2", "Attribute Points Available"], ["valueWrapper2", "3", "Perk Points Available"], ["valueWrapper3", "1", "Relic Points Available"]] as const) {
    const t = named(all, row);
    write(t, "value", value);
    write(t, "desc", text);
  }
  write(all, "skillsScreenLabel", "SKILL PROGRESSION");
  write(all, "skillsScreenResetLabel", "RESET ATTRIBUTES");
  return pauseScreen(tree, "CHARACTER", root);
}

// --- the world map ------------------------------------------------------------------------------------------------

/** A city of our own in the colors of the map's materials, seen from above and a little from the south. */
function city(): Tree[] {
  const out: Tree[] = [];
  // The same houses each time.
  let seed = 7;
  const next = (from: number, to: number): number => {
    seed = (seed * 48271) % 2147483647;
    return Math.round(from + (seed / 2147483647) * (to - from));
  };
  const plate = (name: string, color: string | undefined, x: number, y: number, w: number, h: number, opacity = 1, turn = 0) =>
    out.push(made("Rectangle", name, [w, h], { ...(color ? takes(color) : { tintColor: rgb(0, 0, 0) }), opacity, renderTransform: { rotation: turn, scale: box, shear: { X: 0, Y: 0 }, translation: { X: 0, Y: 0 } } }, { margin: [x, y, 0, 0] }));
  plate("ground", "CityMap.Ground", 0, 0, 3840, 2160);
  for (let x = 120; x < 3840; x += 240) plate("lines", "CityMap.GroundLines", x, 0, 3, 2160, 0.5);
  for (let y = 60; y < 2160; y += 240) plate("lines", "CityMap.GroundLines", 0, y, 3840, 3, 0.5);
  const road = (x: number, y: number, w: number, h: number, turn = 0) => {
    plate("road", "CityMap.Roads", x, y, w, h, 0.9, turn);
    if (w > h) for (const at of [y - 5, y + h]) turn || plate("edge", "CityMap.RoadEdges", x, at, w, 5);
    else for (const at of [x - 5, x + w]) plate("edge", "CityMap.RoadEdges", at, y, 5, h);
  };
  const across = [560, 980, 1420, 1830], down = [660, 1240, 1900, 2540, 3140];
  for (const y of across) road(0, y, 3840, 26);
  for (const x of down) road(x, 0, 26, 2160);
  road(-300, 1180, 4500, 34, -14);
  const rows = [180, ...across, 2160], columns = [0, ...down, 3840];
  for (let r = 1; r < rows.length; r++)
    for (let c = 1; c < columns.length; c++) {
      const left = columns[c - 1]! + 60, top = rows[r - 1]! + 60, wide = (columns[c]! - left - 30) / 3, high = (rows[r]! - top - 30) / 2;
      for (let i = 0; i < 6; i++) {
        const w = next(wide * 0.45, wide * 0.85), h = next(high * 0.35, high * 0.6), x = Math.round(left + (i % 3) * wide + next(0, wide * 0.12)), y = Math.round(top + Math.floor(i / 3) * high + next(0, high * 0.1)), side = next(16, 46);
        if (next(0, 9) === 0) continue;
        plate("shadow", undefined, x, y, w, h + side);
        plate("roof", "CityMap.Buildings", x, y, w, h, 0.55);
        plate("front", "CityMap.Buildings", x, y + h, w, side);
        plate("rim", "CityMap.BuildingEdges", x, y + h - 3, w, 3, 0.8);
      }
    }
  return out;
}

function map(tree: Trees): Tree {
  const root = tree(Files.city, "Root"), all = named(root, "Content")!, atlas = `${Gui}common\\icons\\mappin_icons.inkatlas`;
  all.children!.children = inside(all).filter((c) => ["vignette", "upperBg", "LocationAndGangsBar", "filterSelector", "Filters", "QuestContainer"].includes(c.name));
  only(root, all);
  without(all, "gangsContainer", "warning", "ButtonHints", "open_journal_button", "bk");
  for (const [name, text] of [["gameTime", "9:41 PM"], ["districtName", "WATSON"], ["subdistrictName", "LITTLE CHINA"], ["static", "FILTER"], ["questName", "The Long Way Home"], ["objective", "Talk to the driver."]] as const) write(all, name, text);
  write(named(all, "filterSelector"), "txtValue", "CUSTOM");
  // The quest's texts stand in the color of its line on the map.
  for (const n of ["questName", "objective"]) Object.assign(named(all, n) ?? {}, takes("MainColors.ActiveYellow"));
  fill(
    named(named(all, "Filters"), "List"),
    ([["JOBS", "Selected"], ["GIGS", "Hover"], ["SERVICES", "Selected"], ["FAST TRAVEL", "Default"], ["VEHICLES", "Default"]] as const).map(([text, state]) => {
      const line = tree(Files.city, "FiltersListItem", state);
      without(line, "warning_background");
      write(line, "FilterName", text);
      return line;
    }),
  );
  const pin = (state: string, part: string, x: number, y: number): Tree => {
    const t = tree(Files.pin, "Root", state), icon = named(t, "icon");
    without(t, "Arrow");
    picture(icon, atlas, part);
    return made("Canvas", "pin", [80, 80], { childOrder: "Forward", children: { children: [t] } }, { margin: [x - 40, y - 40, 0, 0] });
  };
  const way = (x: number, y: number, w: number, h: number) => made("Rectangle", "way", [w, h], takes("MainColors.ActiveYellow"), { margin: [x, y, 0, 0] });
  return screen([
    ...city(),
    way(1910, 1427, 10, 300),
    way(1910, 1427, 646, 10),
    way(2547, 987, 10, 450),
    way(2547, 987, 440, 10),
    pin("Quest", "quest", 2990, 960),
    pin("FastTravel", "fast_travel", 1490, 820),
    pin("ServicePoint", "gun", 1640, 1620),
    pin("ServicePoint", "clothes", 2250, 690),
    root,
    hubLine(tree, "MAP"),
  ]);
}
