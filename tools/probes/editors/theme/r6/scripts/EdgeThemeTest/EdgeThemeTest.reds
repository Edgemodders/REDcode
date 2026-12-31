// TH0 of docs/design/theme-editor.md: the game's list of colors changed by script as it loads, and changed again in
// the running game with F9: violet and lime, then lime and orange, then violet and lime again. A test, not a mod: it
// is taken out of the game after the run.

module EdgeThemeTest

public class EdgeThemeTest extends ScriptableService {
  private let m_turn: Int32;

  private cb func OnLoad() {
    let target: ref<CallbackSystemTarget> = ResourceTarget.Path(r"base\\gameplay\\gui\\common\\main_colors.inkstyle");
    GameInstance.GetCallbackSystem().RegisterCallback(n"Resource/PostLoad", this, n"OnColors").AddTarget(target);
    GameInstance.GetCallbackSystem().RegisterCallback(n"Input/Key", this, n"OnKey");
  }

  private cb func OnColors(event: ref<ResourceEvent>) {
    this.Paint(event.GetResource() as inkStyleResource);
  }

  private cb func OnKey(event: ref<KeyInputEvent>) {
    if Equals(event.GetKey(), EInputKey.IK_F9) && Equals(event.GetAction(), EInputAction.IACT_Press) {
      this.m_turn = 1 - this.m_turn;
      let token: ref<ResourceToken> = GameInstance.GetResourceDepot().LoadResource(r"base\\gameplay\\gui\\common\\main_colors.inkstyle");
      token.RegisterCallback(this, n"OnAgain");
    };
  }

  private cb func OnAgain(token: ref<ResourceToken>) {
    let colors: ref<inkStyleResource> = token.GetResource() as inkStyleResource;
    this.Paint(colors);
    colors.RefreshResource();
  }

  private final func Paint(colors: ref<inkStyleResource>) {
    if !IsDefined(colors) {
      return;
    };
    let first: HDRColor = this.m_turn == 0 ? HDRColor(0.75, 0.2, 1.3, 1.0) : HDRColor(0.5, 1.2, 0.1, 1.0);
    let second: HDRColor = this.m_turn == 0 ? HDRColor(0.5, 1.2, 0.1, 1.0) : HDRColor(1.3, 0.55, 0.0, 1.0);
    let styles: array<inkStyle> = colors.styles;
    let i: Int32 = 0;
    while i < ArraySize(styles) {
      if Equals(styles[i].styleID, n"MainColors") && Equals(styles[i].state, n"Default") {
        let list: array<inkStyleProperty> = styles[i].properties;
        let k: Int32 = 0;
        while k < ArraySize(list) {
          switch list[k].propertyPath {
            case n"MainColors.Red":
            case n"MainColors.ActiveRed":
            case n"MainColors.PanelRed":
              list[k].value = ToVariant(first);
              break;
            case n"MainColors.Blue":
            case n"MainColors.ActiveBlue":
            case n"MainColors.PanelBlue":
              list[k].value = ToVariant(second);
          };
          k += 1;
        };
        styles[i].properties = list;
      };
      i += 1;
    };
    colors.styles = styles;
  }
}
