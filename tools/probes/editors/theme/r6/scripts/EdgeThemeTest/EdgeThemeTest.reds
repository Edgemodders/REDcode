// TH0 of docs/design/theme-editor.md, second round (the first, 2026-12-31: the font by script worked, the colors by script
// did not). Three ways to other colors, each with colors of its own, so a look says which of them work:
//   red things violet     the game's list of colors, replaced by a changed copy in the archive (build.mjs)
//   blue things lime      the same list changed by this script as it loads
//   F9: orange and white  a theme of our own in that list, laid over everything as Johnny's scenes do it; F9 again takes it off
// A line in the main menu and in the Esc menu says what the script saw. The main font's Medium and Regular are a pixel font
// of our own path, given to the family as it loads. A test, not a mod: it is taken out of the game after the run.

module EdgeThemeTest

public class EdgeThemeTest extends ScriptableService {
  private let m_on: Bool;
  private let m_keys: Int32;
  private let m_loads: Int32;
  private let m_changed: Int32;
  private let m_kept: Int32;

  private cb func OnLoad() {
    let target: ref<CallbackSystemTarget> = ResourceTarget.Path(r"base\\gameplay\\gui\\common\\main_colors.inkstyle");
    GameInstance.GetCallbackSystem().RegisterCallback(n"Resource/PostLoad", this, n"OnColors").AddTarget(target);
    let font: ref<CallbackSystemTarget> = ResourceTarget.Path(r"base\\gameplay\\gui\\fonts\\raj\\raj.inkfontfamily");
    GameInstance.GetCallbackSystem().RegisterCallback(n"Resource/PostLoad", this, n"OnFont").AddTarget(font);
    GameInstance.GetCallbackSystem().RegisterCallback(n"Input/Key", this, n"OnKey");
  }

  private cb func OnColors(event: ref<ResourceEvent>) {
    this.Paint(event.GetResource() as inkStyleResource);
  }

  private cb func OnFont(event: ref<ResourceEvent>) {
    let family: ref<inkFontFamilyResource> = event.GetResource() as inkFontFamilyResource;
    if !IsDefined(family) {
      return;
    };
    let styles: array<inkFontStyle> = family.fontStyles;
    let i: Int32 = 0;
    while i < ArraySize(styles) {
      if Equals(styles[i].styleName, n"Medium") || Equals(styles[i].styleName, n"Regular") {
        styles[i].font = ResourceRef.FromPath(r"edge\\theme_test\\pixel.fnt");
      };
      i += 1;
    };
    family.fontStyles = styles;
  }

  private cb func OnKey(event: ref<KeyInputEvent>) {
    if Equals(event.GetKey(), EInputKey.IK_F9) && Equals(event.GetAction(), EInputAction.IACT_Press) {
      this.m_keys += 1;
      this.m_on = !this.m_on;
      let ui: ref<UISystem> = GameInstance.GetUISystem(GetGameInstance());
      if this.m_on {
        ui.SetGlobalThemeOverride(n"EdgeTest");
      } else {
        ui.ClearGlobalThemeOverride();
      };
    };
  }

  private final func Paint(colors: ref<inkStyleResource>) {
    if !IsDefined(colors) {
      return;
    };
    this.m_loads += 1;
    let lime: HDRColor = HDRColor(0.5, 1.2, 0.1, 1.0);
    let styles: array<inkStyle> = colors.styles;
    let i: Int32 = 0;
    while i < ArraySize(styles) {
      if Equals(styles[i].styleID, n"MainColors") && Equals(styles[i].state, n"Default") {
        let list: array<inkStyleProperty> = styles[i].properties;
        let k: Int32 = 0;
        while k < ArraySize(list) {
          if this.IsBlue(list[k].propertyPath) {
            list[k].value = ToVariant(lime);
            this.m_changed += 1;
          };
          k += 1;
        };
        styles[i].properties = list;
      };
      i += 1;
    };
    colors.styles = styles;
    // Read again from the resource: whether the change is really in it.
    let again: array<inkStyle> = colors.styles;
    i = 0;
    while i < ArraySize(again) {
      if Equals(again[i].styleID, n"MainColors") && Equals(again[i].state, n"Default") {
        for one in again[i].properties {
          if this.IsBlue(one.propertyPath) && FromVariant<HDRColor>(one.value).Green > 1.19 && FromVariant<HDRColor>(one.value).Blue < 0.2 {
            this.m_kept += 1;
          };
        };
      };
      i += 1;
    };
  }

  private final func IsBlue(path: CName) -> Bool {
    return Equals(path, n"MainColors.Blue") || Equals(path, n"MainColors.ActiveBlue") || Equals(path, n"MainColors.PanelBlue");
  }

  public final func Line() -> String {
    return "EDGE THEME TEST   colors loaded: " + IntToString(this.m_loads) + "   changed: " + IntToString(this.m_changed) + "   kept: " + IntToString(this.m_kept) + "   F9 heard: " + IntToString(this.m_keys) + "   theme: " + BoolToString(this.m_on);
  }
}

@addMethod(inkGameController)
protected final func EdgeThemeLine() -> Void {
  let service: ref<EdgeThemeTest> = GameInstance.GetScriptableServiceContainer().GetService(n"EdgeThemeTest.EdgeThemeTest") as EdgeThemeTest;
  let line: ref<inkText> = new inkText();
  line.SetName(n"edge_theme_test");
  line.SetFontFamily("base\\gameplay\\gui\\fonts\\raj\\raj.inkfontfamily");
  line.SetFontSize(44);
  line.SetFitToContent(true);
  line.SetMargin(inkMargin(1500.0, 1950.0, 0.0, 0.0));
  line.SetTintColor(HDRColor(1.0, 1.0, 1.0, 1.0));
  line.SetText(IsDefined(service) ? service.Line() : "EDGE THEME TEST   no service");
  line.Reparent(this.GetRootCompoundWidget());
}

@wrapMethod(SingleplayerMenuGameController)
protected cb func OnInitialize() -> Bool {
  let done: Bool = wrappedMethod();
  this.EdgeThemeLine();
  return done;
}

@wrapMethod(PauseMenuGameController)
protected cb func OnInitialize() -> Bool {
  let done: Bool = wrappedMethod();
  this.EdgeThemeLine();
  return done;
}
