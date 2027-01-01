// PT4 of docs/design/perk-trees.md: a mod's own script beside the perk screens the editor wrote (build.mjs makes them).
//   F7           opens EDGE Screen, while playing or in a menu
//   Ctrl+F7      gives it 5 points
//   F8           opens EDGE Hidden, which has no button on the Character screen
// A line on the screen says each perk that is bought or given back. Pay Day does nothing by itself: this script pays.
// A test, not a mod: it is taken out of the game after the run.

module EdgePerkScreenTest

import EdgePerkScreens.edge_perk_screen_test.*

public class EdgePerkScreenTest extends ScriptableService {
  private cb func OnLoad() {
    GameInstance.GetCallbackSystem().RegisterCallback(n"Input/Key", this, n"OnKey");
    GameInstance.GetCallbackSystem().RegisterCallback(n"EdgePerkScreens.edge_perk_screen_test.PerkChanged", this, n"OnPerk");
  }

  private cb func OnKey(event: ref<KeyInputEvent>) {
    if NotEquals(event.GetAction(), EInputAction.IACT_Press) {
      return;
    };
    if Equals(event.GetKey(), EInputKey.IK_F8) {
      Perks.Open(n"edge_hidden");
    };
    if Equals(event.GetKey(), EInputKey.IK_F7) {
      if event.IsControlDown() {
        Perks.GivePoints(n"edge_screen", 5);
        this.Say("EDGE Screen has " + IntToString(Perks.Points(n"edge_screen")) + " points");
      } else {
        Perks.Open(n"edge_screen");
      };
    };
  }

  private cb func OnPerk(event: ref<PerkChanged>) {
    let player: ref<PlayerPuppet> = GetPlayer(GetGameInstance());
    this.Say(NameToString(event.screen) + " " + NameToString(event.perk) + " " + IntToString(event.level));
    if Equals(event.perk, n"pay_day") && event.level == 1 && IsDefined(player) {
      GameInstance.GetTransactionSystem(player.GetGame()).GiveItem(player, MarketSystem.Money(), 100);
    };
  }

  private final func Say(text: String) -> Void {
    let message: SimpleScreenMessage;
    message.isShown = true;
    message.duration = 5.0;
    message.message = text;
    GameInstance.GetBlackboardSystem(GetGameInstance()).Get(GetAllBlackboardDefs().UI_Notifications).SetVariant(GetAllBlackboardDefs().UI_Notifications.OnscreenMessage, ToVariant(message), true);
    FTLog("[EDGE Perk Screen Test] " + text);
  }
}
