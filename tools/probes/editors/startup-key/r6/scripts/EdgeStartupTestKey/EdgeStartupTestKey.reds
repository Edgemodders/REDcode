// SU0 of docs/design/startup-editor.md: whether a script can pass the "press any key" screen, by asking for the main
// menu half a second after the screen opens. Once per start of the game, so it cannot go round and round. A test, not
// a mod: it is taken out of the game after the run.

module EdgeStartupTestKey

public class EdgeStartupTestKey extends ScriptableService {
  private let m_done: Bool;

  public final static func First() -> Bool {
    let me: ref<EdgeStartupTestKey> = GameInstance.GetScriptableServiceContainer().GetService(n"EdgeStartupTestKey.EdgeStartupTestKey") as EdgeStartupTestKey;
    if !IsDefined(me) || me.m_done {
      return false;
    };
    me.m_done = true;
    return true;
  }
}

public class EdgeStartupTestKeyLater extends DelayCallback {
  public let screen: wref<EngagementScreenGameController>;

  public func Call() -> Void {
    if IsDefined(this.screen) {
      this.screen.GetSystemRequestsHandler().GotoMainMenu();
    };
  }
}

@wrapMethod(EngagementScreenGameController)
protected cb func OnInitialize() -> Bool {
  let done: Bool = wrappedMethod();
  if EdgeStartupTestKey.First() {
    let later: ref<EdgeStartupTestKeyLater> = new EdgeStartupTestKeyLater();
    later.screen = this;
    GameInstance.GetDelaySystem(GetGameInstance()).DelayCallback(later, 0.5, false);
  };
  return done;
}
