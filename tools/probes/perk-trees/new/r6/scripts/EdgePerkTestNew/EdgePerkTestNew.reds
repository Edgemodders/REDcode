// PT0 of docs/design/perk-trees.md: the name of a brand new perk, added to the game's list of perk
// names while the game starts. A test, not a mod: it is taken out of the game after the run.
//
// The number is what the test turns on. build.mjs writes this mod twice, with 900 and with 901: a
// perk bought under one and still bought under the other is kept in the save by its name.
//
// Needs Codeware (the list of names) and TweakXL (the perk's record).

module EdgePerkTestNew

public class EdgePerkTestNewName extends ScriptableService {
  private cb func OnInitialize() {
    EdgePerkTestNewName.Add();
  }

  public final static func Number() -> Int32 {
    return 900;
  }

  public final static func Add() -> Void {
    let names: ref<ReflectionEnum> = Reflection.GetEnum(n"gamedataNewPerkType");
    if !IsDefined(names) {
      return;
    };
    for name in names.GetConstants() {
      if Equals(name.GetName(), n"Body_EdgeProbe") {
        return;
      };
    }
    names.AddConstant(n"Body_EdgeProbe", Cast<Int64>(EdgePerkTestNewName.Number()));
  }
}

public class EdgePerkTestNewSystem extends ScriptableSystem {
  private final func OnPlayerAttach(request: ref<PlayerAttachRequest>) -> Void {
    EdgePerkTestNewName.Add();
    TweakDBManager.UpdateRecord(t"NewPerks.Body_EdgeProbe");
    // The game opens a perk only when an attribute goes up or the perk before it is bought, so a
    // save that has that perk already would never open the new one.
    let data: ref<PlayerDevelopmentData> = PlayerDevelopmentSystem.GetData(request.owner);
    if IsDefined(data) {
      data.UnlockFreeNewPerks(gamedataAttributeDataType.BodyAttributeData);
    };
  }
}
