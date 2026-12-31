// PT0 of docs/design/perk-trees.md: a small perk screen made in redscript, and a report on V's own
// perks. A test, not a mod: it is taken out of the game after the run.
//
// EDGE PERK TEST, a button on the game's attributes screen, opens six perks joined by the game's own
// circuits. Points and bought levels are its own and are kept in the save. The lines at the bottom
// say what the save holds for V's Body perks, for the test of a brand new perk.
//
// Needs Codeware (its popup and its hub button).

module EdgePerkTest

import Codeware.UI.*

public class EdgePerkTestSystem extends ScriptableSystem {
  private persistent let m_levels: array<Int32>;

  public final static func Get() -> ref<EdgePerkTestSystem> {
    return GameInstance.GetScriptableSystemsContainer(GetGameInstance()).Get(n"EdgePerkTest.EdgePerkTestSystem") as EdgePerkTestSystem;
  }

  public final func Points() -> Int32 {
    let left: Int32 = 5;
    let i: Int32 = 0;
    while i < ArraySize(this.m_levels) {
      left -= this.m_levels[i];
      i += 1;
    };
    return left;
  }

  public final func Level(perk: Int32) -> Int32 {
    return perk >= 0 && perk < ArraySize(this.m_levels) ? this.m_levels[perk] : 0;
  }

  public final func Buy(perk: Int32) -> Void {
    if this.Points() < 1 || this.Level(perk) > 0 {
      return;
    };
    while ArraySize(this.m_levels) <= perk {
      ArrayPush(this.m_levels, 0);
    };
    this.m_levels[perk] = 1;
  }

  public final func Reset() -> Void {
    ArrayClear(this.m_levels);
  }
}

// What the save holds for V's perks, read from the game's own list.
@addMethod(PlayerDevelopmentData)
public final func EdgePerkTestReport() -> String {
  let bought: String = "";
  let odd: String = "";
  let i: Int32 = 0;
  while i < ArraySize(this.m_attributesData) {
    let perks: array<SNewPerk> = this.m_attributesData[i].unlockedPerks;
    let j: Int32 = 0;
    while j < ArraySize(perks) {
      let number: Int32 = EnumInt(perks[j].type);
      let entry: String = "  " + IntToString(number) + ":" + IntToString(perks[j].currLevel);
      if number > 188 || number <= 0 {
        odd += entry;
      } else {
        if perks[j].currLevel > 0 && Equals(this.m_attributesData[i].type, gamedataAttributeDataType.BodyAttributeData) {
          bought += entry;
        };
      };
      j += 1;
    };
    i += 1;
  };
  return "BODY PERKS BOUGHT (number:level)" + (Equals(bought, "") ? "  none" : bought) + "\nNEW OR UNKNOWN PERKS IN THE SAVE" + (Equals(odd, "") ? "  none" : odd);
}

public class EdgePerkTestScreen extends InMenuPopup {
  private let m_system: ref<EdgePerkTestSystem>;
  private let m_canvas: wref<inkCanvas>;
  private let m_points: wref<inkText>;
  private let m_report: wref<inkText>;
  private let m_cells: array<wref<inkCompoundWidget>>;
  private let m_wires: array<wref<inkWidget>>;
  private let m_hovered: Int32;

  public final static func Show(requester: ref<inkGameController>) -> Void {
    let screen: ref<EdgePerkTestScreen> = new EdgePerkTestScreen();
    screen.Open(requester);
  }

  // The perk each perk needs: 0 needs none.
  private final func Needs(perk: Int32) -> Int32 {
    switch perk {
      case 0: return -1;
      case 1: return 0;
      case 2: return 1;
      case 3: return 0;
      case 4: return 0;
      case 5: return 3;
    };
    return -1;
  }

  protected func CreateContainer() {
    let root: ref<inkCompoundWidget> = this.GetRootCompoundWidget();
    root.SetAnchor(inkEAnchor.Centered);
    root.SetAnchorPoint(Vector2(0.5, 0.5));
    let canvas: ref<inkCanvas> = new inkCanvas();
    canvas.SetName(n"container");
    canvas.SetSize(Vector2(3840.0, 2160.0));
    canvas.SetAnchor(inkEAnchor.Centered);
    canvas.SetAnchorPoint(Vector2(0.5, 0.5));
    canvas.Reparent(root);
    this.m_canvas = canvas;
    this.m_container = canvas;
    this.SetContainerWidget(canvas);
    this.m_system = EdgePerkTestSystem.Get();
    this.m_hovered = -1;

    this.Text(n"title", "EDGE PERK TEST", 1920.0, 330.0, 90, n"MainColors.Red");
    this.m_points = this.Text(n"points", "", 1920.0, 440.0, 50, n"MainColors.Blue");
    this.m_report = this.Text(n"report", "", 1920.0, 1850.0, 38, n"MainColors.Blue");

    // The circuits first, so the perks lie over their ends. Places are centres on a 3840x2160 page.
    this.Wire(n"wire_CMile1_to_CPerk1_2", 1767.5, 1500.0, 96.0, 26.0);
    this.Wire(n"wire_CPerk1_1_to_CPerk1_3", 1568.0, 1500.0, 60.0, 26.0);
    this.Wire(n"wire_CMile1_to_CPerk1_1", 2072.0, 1500.0, 94.0, 26.0);
    this.Wire(n"wire_CMile2_CMile3", 1920.0, 1283.0, 34.0, 222.0);
    this.Wire(n"wire_CMile3_Master4", 2411.0, 1335.0, 496.0, 200.0);

    this.Cell(0, 1920.0, 1500.0, "milestone_cell", 224.0, 177.0, n"Body_Right_Milestone_1");
    this.Cell(1, 1660.0, 1500.0, "Perk_Cell", 133.0, 125.0, n"Body_Central_Perk_3_1");
    this.Cell(2, 1476.0, 1500.0, "Perk_Cell", 133.0, 125.0, n"athletics_area_06_perk3");
    this.Cell(3, 2180.0, 1500.0, "Perk_Cell", 133.0, 125.0, n"assassination_area_01_perk1");
    this.Cell(4, 1920.0, 1014.0, "master_cell", 316.0, 243.0, n"Body_Right_Milestone_1");
    this.Cell(5, 2745.0, 1150.0, "milestone_cell", 224.0, 177.0, n"Body_Central_Perk_3_1");

    let reset: ref<HubLinkButton> = HubLinkButton.Create();
    reset.SetName(n"reset");
    reset.SetText("Reset");
    reset.Reparent(canvas);
    reset.GetRootWidget().SetAnchor(inkEAnchor.TopLeft);
    reset.SetPosition(700.0, 1700.0);
    reset.RegisterToCallback(n"OnBtnClick", this, n"OnReset");

    let points: ref<HubLinkButton> = HubLinkButton.Create();
    points.SetName(n"givePoints");
    points.SetText("+10 perk points");
    points.Reparent(canvas);
    points.GetRootWidget().SetAnchor(inkEAnchor.TopLeft);
    points.SetPosition(3140.0, 1700.0);
    points.RegisterToCallback(n"OnBtnClick", this, n"OnGivePoints");
    this.Draw();
  }

  protected cb func OnInitialize() {
    super.OnInitialize();
    // The popup would close on the confirm key as well: here only Esc closes it.
    this.m_confirmAction = n"edge_perk_test_none";
  }

  private final func Text(name: CName, text: String, x: Float, y: Float, size: Int32, color: CName) -> ref<inkText> {
    let label: ref<inkText> = new inkText();
    label.SetName(name);
    label.SetFontFamily("base\\gameplay\\gui\\fonts\\raj\\raj.inkfontfamily");
    label.SetFontStyle(n"Semi-Bold");
    label.SetFontSize(size);
    label.SetStyle(r"base\\gameplay\\gui\\common\\main_colors.inkstyle");
    label.BindProperty(n"tintColor", color);
    label.SetHorizontalAlignment(textHorizontalAlignment.Center);
    label.SetFitToContent(true);
    label.SetAnchor(inkEAnchor.TopLeft);
    label.SetAnchorPoint(Vector2(0.5, 0.5));
    label.SetMargin(inkMargin(x, y, 0.0, 0.0));
    label.SetText(text);
    label.Reparent(this.m_canvas);
    return label;
  }

  // A picture of the game's own perk atlas, coloured by the game's own perk style.
  private final func Part(parent: ref<inkCompoundWidget>, name: CName, part: CName, x: Float, y: Float, w: Float, h: Float, color: CName, opacity: CName) -> ref<inkImage> {
    let image: ref<inkImage> = new inkImage();
    image.SetName(name);
    image.SetAtlasResource(r"base\\gameplay\\gui\\fullscreen\\perks\\perks_new.inkatlas");
    image.SetTexturePart(part);
    image.SetStyle(r"base\\gameplay\\gui\\fullscreen\\perks\\new_perks_style.inkstyle");
    image.BindProperty(n"tintColor", color);
    if NotEquals(opacity, n"None") {
      image.BindProperty(n"opacity", opacity);
    };
    image.SetAnchor(inkEAnchor.TopLeft);
    image.SetAnchorPoint(Vector2(0.5, 0.5));
    image.SetMargin(inkMargin(x, y, 0.0, 0.0));
    if w > 0.0 {
      image.SetSize(Vector2(w, h));
    } else {
      image.SetFitToContent(true);
    };
    image.Reparent(parent);
    return image;
  }

  private final func Wire(part: CName, x: Float, y: Float, w: Float, h: Float) -> Void {
    ArrayPush(this.m_wires, this.Part(this.m_canvas, part, part, x, y, w, h, n"PerkWire.wireColor", n"None"));
  }

  private final func Cell(perk: Int32, x: Float, y: Float, kind: String, size: Float, icon: Float, picture: CName) -> Void {
    let cell: ref<inkCanvas> = new inkCanvas();
    let c: Float = size * 0.5;
    cell.SetName(StringToName("cell" + IntToString(perk)));
    cell.SetSize(Vector2(size, size));
    cell.SetAnchor(inkEAnchor.TopLeft);
    cell.SetAnchorPoint(Vector2(0.5, 0.5));
    cell.SetMargin(inkMargin(x, y, 0.0, 0.0));
    cell.SetStyle(r"base\\gameplay\\gui\\fullscreen\\perks\\new_perks_style.inkstyle");
    cell.SetInteractive(true);
    cell.Reparent(this.m_canvas);
    this.Part(cell, n"glow", Equals(kind, "Perk_Cell") ? n"cell_glow" : StringToName(kind + "_glow"), c, c, 0.0, 0.0, n"PerkCellBase.foregroundColor", n"PerkCellBase.GlowOpacity");
    this.Part(cell, n"outer_bg", StringToName(kind + "_outer_bg"), c, c, 0.0, 0.0, n"PerkCellBase.backgroundColorOuter", n"None");
    this.Part(cell, n"outer_fg", StringToName(kind + "_outer_fg"), c, c, 0.0, 0.0, n"PerkCellBase.foregroundColor", n"PerkCellBase.foregroundOpacity");
    this.Part(cell, n"inner_bg", StringToName(kind + "_inner_bg"), c, c, 0.0, 0.0, n"PerkCellBase.backgroundColorInner", n"None");
    let image: ref<inkImage> = this.Part(cell, n"icon", picture, c, c, icon, icon, n"PerkCellBase.iconColor", n"PerkCellBase.iconOpacity");
    image.SetAtlasResource(r"base\\gameplay\\gui\\common\\icons\\perks\\perks_icons.inkatlas");
    image.SetTexturePart(picture);
    this.Part(cell, n"inner_fg", StringToName(kind + "_inner_fg"), c, c, 0.0, 0.0, n"PerkCellBase.foregroundColorInner", n"PerkCellBase.foregroundColorInnerOpacity");
    this.Part(cell, n"lock", n"ico_lock", c, c, 0.0, 0.0, n"PerkCellBase.iconLockColor", n"PerkCellBase.lockedIconOpacity");
    cell.RegisterToCallback(n"OnRelease", this, n"OnCellRelease");
    cell.RegisterToCallback(n"OnEnter", this, n"OnCellEnter");
    cell.RegisterToCallback(n"OnLeave", this, n"OnCellLeave");
    ArrayPush(this.m_cells, cell);
  }

  // Bought, ready to buy, or not reachable yet: the same three looks the game's circuits have.
  private final func Ready(perk: Int32) -> Bool {
    return this.Needs(perk) < 0 || this.m_system.Level(this.Needs(perk)) > 0;
  }

  private final func Draw() -> Void {
    let perk: Int32 = 0;
    while perk < ArraySize(this.m_cells) {
      let over: Bool = perk == this.m_hovered;
      let state: CName;
      if this.m_system.Level(perk) > 0 {
        state = over ? n"FullyInvestedHover" : n"FullyInvested";
      } else {
        if this.Ready(perk) {
          state = over ? n"Hover" : n"Default";
        } else {
          state = over ? n"LockedHover" : n"Locked";
        };
      };
      this.SetLook(this.m_cells[perk], state);
      perk += 1;
    };
    let ends: array<Int32> = [1, 2, 3, 4, 5];
    let i: Int32 = 0;
    while i < ArraySize(this.m_wires) {
      if this.m_system.Level(ends[i]) > 0 {
        this.m_wires[i].SetState(n"Bought");
      } else {
        this.m_wires[i].SetState(this.Ready(ends[i]) ? n"Available" : n"Default");
      };
      i += 1;
    };
    this.m_points.SetText("POINTS " + IntToString(this.m_system.Points()));
    let data: ref<PlayerDevelopmentData> = PlayerDevelopmentSystem.GetData(this.GetPlayer());
    this.m_report.SetText(IsDefined(data) ? data.EdgePerkTestReport() : "NO PERK DATA");
  }

  private final func SetLook(cell: ref<inkCompoundWidget>, state: CName) -> Void {
    cell.SetState(state);
    let i: Int32 = 0;
    while i < cell.GetNumChildren() {
      cell.GetWidgetByIndex(i).SetState(state);
      i += 1;
    };
  }

  private final func PerkOf(evt: ref<inkPointerEvent>) -> Int32 {
    let i: Int32 = 0;
    while i < ArraySize(this.m_cells) {
      if Equals(evt.GetCurrentTarget().GetName(), this.m_cells[i].GetName()) {
        return i;
      };
      i += 1;
    };
    return -1;
  }

  protected cb func OnCellRelease(evt: ref<inkPointerEvent>) -> Bool {
    let perk: Int32 = this.PerkOf(evt);
    if evt.IsAction(n"click") && perk >= 0 && this.Ready(perk) {
      this.m_system.Buy(perk);
      this.Draw();
    };
  }

  protected cb func OnCellEnter(evt: ref<inkPointerEvent>) -> Bool {
    this.m_hovered = this.PerkOf(evt);
    this.Draw();
  }

  protected cb func OnCellLeave(evt: ref<inkPointerEvent>) -> Bool {
    this.m_hovered = -1;
    this.Draw();
  }

  protected cb func OnReset(widget: wref<inkWidget>) -> Bool {
    this.m_system.Reset();
    this.Draw();
  }

  // The game's own perk points, so the tests of the game's trees can buy what they need.
  protected cb func OnGivePoints(widget: wref<inkWidget>) -> Bool {
    let request: ref<AddDevelopmentPoints> = new AddDevelopmentPoints();
    request.Set(this.GetPlayer(), 10, gamedataDevelopmentPointType.Primary);
    PlayerDevelopmentSystem.GetInstance(this.GetPlayer()).QueueRequest(request);
  }
}

// The button, above the game's own SKILLS button on the attributes screen.
@addField(NewPerksCategoriesGameController)
private let m_edgePerkTestButton: ref<HubLinkButton>;

@wrapMethod(NewPerksCategoriesGameController)
protected cb func OnInitialize() -> Bool {
  let result: Bool = wrappedMethod();
  let parent: ref<inkCompoundWidget> = inkWidgetRef.Get(this.m_skillsScreenButton).GetParentWidget() as inkCompoundWidget;
  if IsDefined(parent) {
    this.m_edgePerkTestButton = HubLinkButton.Create();
    this.m_edgePerkTestButton.SetName(n"edgePerkTest");
    this.m_edgePerkTestButton.SetText("EDGE perk test");
    this.m_edgePerkTestButton.Reparent(parent, this);
    this.m_edgePerkTestButton.GetRootWidget().SetAnchor(inkEAnchor.TopLeft);
    this.m_edgePerkTestButton.SetPosition(3390.0, 1690.0);
    this.m_edgePerkTestButton.RegisterToCallback(n"OnBtnClick", this, n"OnEdgePerkTest");
  };
  return result;
}

@addMethod(NewPerksCategoriesGameController)
protected cb func OnEdgePerkTest(widget: wref<inkWidget>) -> Bool {
  EdgePerkTestScreen.Show(this);
}
