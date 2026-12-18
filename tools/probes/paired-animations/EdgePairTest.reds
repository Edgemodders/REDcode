// P2, a finisher on demand (docs/design/paired-animations.md): starts one of the game's own finishers, V and an NPC in a
// pair of workspots, from script and outside a fight. Look at an NPC within 4 m and press:
//   Up arrow  the fists finisher (the game's entry knocks the NPC out)
//   Down arrow  the strong arms finisher
// P3 and P6, with EdgePairTest3.archive (build-pair-test.mjs), from a list of our own (edge_tests\pair\edge_pairs.es), so no
// file of the game is replaced. The list and its workspots are loaded ahead of time:
//   Page Up     Edge_FistCopy: the fist finisher copied under our own names and files, with no knockout
//   Page Down   Edge_Handshake: a handshake made from the game's quest clips
// It shows on screen, in the game's warning line, and in CET's log when CET runs: the frames until each is in the workspot, how far each was moved, how
// far apart they stand, and when each is let go. It leaves out what the game's own finisher does around the pair: no
// leap, no fake hit, no mark for death. A test: take it out of r6/scripts afterwards. Needs Codeware, for the keys.
module EdgePairTest

public class PairTestSystem extends ScriptableSystem {
  private let m_target: wref<NPCPuppet>;
  private let m_frames: Int32;
  private let m_start: Float;
  private let m_v: Vector4;
  private let m_npc: Vector4;
  private let m_vIn: Bool;
  private let m_npcIn: Bool;
  private let m_vOut: Bool;
  private let m_npcOut: Bool;
  private let m_running: Bool;
  private let m_files: array<ref<ResourceToken>>;
  private let m_why: String;

  private func OnAttach() -> Void {
    GameInstance.GetCallbackSystem().RegisterCallback(n"Input/Key", this, n"OnKeyInput");
    this.Load();
  }

  // Our list and its four workspots, held in memory so that a move can start at once.
  private func Load() -> Void {
    let depot: ref<ResourceDepot> = GameInstance.GetResourceDepot();
    ArrayClear(this.m_files);
    ArrayPush(this.m_files, depot.LoadResource(r"edge_tests\\pair\\edge_pairs.es"));
    ArrayPush(this.m_files, depot.LoadResource(r"edge_tests\\pair\\player_fist.workspot"));
    ArrayPush(this.m_files, depot.LoadResource(r"edge_tests\\pair\\npc_fist.workspot"));
    ArrayPush(this.m_files, depot.LoadResource(r"edge_tests\\pair\\player_handshake.workspot"));
    ArrayPush(this.m_files, depot.LoadResource(r"edge_tests\\pair\\npc_handshake.workspot"));
  }

  private func Loaded() -> Bool {
    let i: Int32 = 0;
    while i < ArraySize(this.m_files) {
      if !IsDefined(this.m_files[i]) || !this.m_files[i].IsLoaded() {
        this.m_why = s"file \(i + 1) of \(ArraySize(this.m_files)) is not loaded (failed \(IsDefined(this.m_files[i]) && this.m_files[i].IsFailed())): press again in a second";
        this.Load();
        return false;
      }
      i += 1;
    }
    return ArraySize(this.m_files) > 0;
  }

  // One of our entries from our own list; any other from the game's.
  private func Effect(entry: CName, player: ref<PlayerPuppet>) -> ref<EffectInstance> {
    this.m_why = "no such entry in the list";
    let system: ref<EffectSystem> = GameInstance.GetGameEffectSystem(this.GetGameInstance());
    if Equals(entry, n"Edge_FistCopy") || Equals(entry, n"Edge_Handshake") {
      if !this.Loaded() {
        return null;
      }
      let own: EffectRef;
      own.set = ResourceRef.FromPath(r"edge_tests\\pair\\edge_pairs.es");
      own.tag = entry;
      return system.CreateEffect(own, player);
    }
    return system.CreateEffectStatic(n"playFinisher", entry, player);
  }

  private cb func OnKeyInput(evt: ref<KeyInputEvent>) -> Void {
    if NotEquals(evt.GetAction(), EInputAction.IACT_Press) {
      return;
    }
    if Equals(evt.GetKey(), EInputKey.IK_Up) {
      this.Play(n"Wea_Fists");
    }
    if Equals(evt.GetKey(), EInputKey.IK_Down) {
      this.Play(n"Cyb_StrongArms");
    }
    if Equals(evt.GetKey(), EInputKey.IK_PageUp) {
      this.Play(n"Edge_FistCopy");
    }
    if Equals(evt.GetKey(), EInputKey.IK_PageDown) {
      this.Play(n"Edge_Handshake");
    }
  }

  private func Say(text: String) -> Void {
    ModLog(n"EdgePairTest", text);
    // ModLog reaches only CET's log; the game's own warning line shows it on screen too.
    let shown: SimpleScreenMessage;
    shown.isShown = true;
    shown.duration = 8.0;
    shown.message = "EdgePairTest: " + text;
    GameInstance.GetBlackboardSystem(this.GetGameInstance()).Get(GetAllBlackboardDefs().UI_Notifications).SetVariant(GetAllBlackboardDefs().UI_Notifications.WarningMessage, ToVariant(shown), true);
  }

  private func Now() -> Float {
    return EngineTime.ToFloat(GameInstance.GetSimTime(this.GetGameInstance()));
  }

  private func Play(entry: CName) -> Void {
    let game: GameInstance = this.GetGameInstance();
    let player: ref<PlayerPuppet> = GetPlayer(game);
    if !IsDefined(player) {
      return;
    }
    if this.m_running && this.Now() - this.m_start < 15.0 {
      this.Say("still watching the last one");
      return;
    }
    let target: ref<NPCPuppet> = GameInstance.GetTargetingSystem(game).GetLookAtObject(player, false, false) as NPCPuppet;
    if !IsDefined(target) {
      this.Say("no NPC in view");
      return;
    }
    let distance: Float = Vector4.Distance(player.GetWorldPosition(), target.GetWorldPosition());
    if distance > 4.0 || !ScriptedPuppet.IsActive(target) {
      this.Say(s"not started: the NPC is \(distance) m away, or not up");
      return;
    }
    // The handshake has clips for an average man and woman only.
    let build: String = StrLower(NameToString(target.GetBodyType()));
    if Equals(entry, n"Edge_Handshake") && (StrContains(build, "big") || StrContains(build, "fat") || StrContains(build, "massive") || StrContains(build, "child")) {
      this.Say(s"no handshake clip for this person's build (\(build)): try another person");
      return;
    }
    let effect: ref<EffectInstance> = this.Effect(entry, player);
    if !IsDefined(effect) {
      this.Say(s"\(entry) did not start: \(this.m_why)");
      return;
    }
    // As the game does before a finisher: the clips that fit this body.
    let body: ref<AnimWrapperWeightSetter> = new AnimWrapperWeightSetter();
    body.key = target.GetBodyType();
    body.value = 1.0;
    player.QueueEvent(body);
    EffectData.SetVector(effect.GetSharedData(), GetAllBlackboardDefs().EffectSharedData.position, target.GetWorldPosition());
    EffectData.SetEntity(effect.GetSharedData(), GetAllBlackboardDefs().EffectSharedData.entity, target);
    this.m_target = target;
    this.m_frames = 0;
    this.m_start = this.Now();
    this.m_v = player.GetWorldPosition();
    this.m_npc = target.GetWorldPosition();
    this.m_vIn = false;
    this.m_npcIn = false;
    this.m_vOut = false;
    this.m_npcOut = false;
    this.m_running = true;
    let ran: Bool = effect.Run();
    this.Say(s"\(entry) on \(NameToString(body.key)), \(distance) m away: run \(ran)");
    this.Next();
  }

  private func Next() -> Void {
    let tick: ref<PairTestTick> = new PairTestTick();
    tick.system = this;
    GameInstance.GetDelaySystem(this.GetGameInstance()).DelayCallbackNextFrame(tick);
  }

  public func Tick() -> Void {
    let player: ref<PlayerPuppet> = GetPlayer(this.GetGameInstance());
    let spots: ref<WorkspotGameSystem> = GameInstance.GetWorkspotSystem(this.GetGameInstance());
    let at: Float = this.Now() - this.m_start;
    if !IsDefined(player) || !IsDefined(this.m_target) {
      this.Say(s"V or the NPC is gone after \(at) s");
      this.m_running = false;
      return;
    }
    this.m_frames += 1;
    let v: Bool = spots.IsActorInWorkspot(player);
    let npc: Bool = spots.IsActorInWorkspot(this.m_target);
    if v && !this.m_vIn {
      this.m_vIn = true;
      this.Report("V in the workspot", at);
    }
    if npc && !this.m_npcIn {
      this.m_npcIn = true;
      this.Report("the NPC in the workspot", at);
    }
    if this.m_vIn && !v && !this.m_vOut {
      this.m_vOut = true;
      this.Report("V let go", at);
    }
    if this.m_npcIn && !npc && !this.m_npcOut {
      this.m_npcOut = true;
      this.Report("the NPC let go", at);
    }
    if this.m_vOut && this.m_npcOut || at > 12.0 {
      this.Say(s"done after \(at) s: V in \(this.m_vIn) out \(this.m_vOut), the NPC in \(this.m_npcIn) out \(this.m_npcOut), the NPC up \(ScriptedPuppet.IsActive(this.m_target))");
      this.m_running = false;
      return;
    }
    this.Next();
  }

  private func Report(what: String, at: Float) -> Void {
    let v: Vector4 = GetPlayer(this.GetGameInstance()).GetWorldPosition();
    let npc: Vector4 = this.m_target.GetWorldPosition();
    this.Say(s"\(what): frame \(this.m_frames), \(at) s; V moved \(Vector4.Distance(v, this.m_v)) m, the NPC \(Vector4.Distance(npc, this.m_npc)) m, \(Vector4.Distance(v, npc)) m apart");
  }
}

public class PairTestTick extends DelayCallback {
  public let system: wref<PairTestSystem>;

  public func Call() -> Void {
    if IsDefined(this.system) {
      this.system.Tick();
    }
  }
}
