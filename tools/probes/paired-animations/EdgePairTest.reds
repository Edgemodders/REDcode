// P2, a finisher on demand (docs/design/paired-animations.md): starts one of the game's own finishers, V and an NPC in a
// pair of workspots, from script and outside a fight. Look at an NPC within 4 m and press:
//   Up arrow  the fists finisher (the game's entry knocks the NPC out)
//   Down arrow  the strong arms finisher
// P3 and P6, with EdgePairTest3.archive (build-pair-test.mjs), from a list of our own (edge_tests\pair\edge_pairs.es), so no
// file of the game is replaced. The list and its workspots are loaded ahead of time:
//   Page Up     Edge_FistCopy: the fist finisher copied under our own names and files, with no knockout
//   Page Down   Edge_Handshake: a handshake made from the game's quest clips
// P7, hands held on another body by the game's own arm IK while both play a pair (docs/design/pair-mode.md, Hold points):
//   End         Edge_Hold: both stand and sway, V's right hand on the other person's left shoulder from 1 s to 5.5 s
//   Delete      the same, and their right hand on V's left shoulder at the same time
//   Insert      the handshake, with V's hand sent to their palm during the shake
//   = (equals)  no animation and nobody else: V's right hand sent to V's own left shoulder for 4 s
// Its last line says how far each palm was from its point: before, and while held.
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
  private let m_holds: array<ref<PairHold>>;
  private let m_fresh: Bool;
  private let m_entry: CName;
  private let m_run: Int32;
  private let m_alone: Bool;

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
    ArrayPush(this.m_files, depot.LoadResource(r"edge_tests\\pair\\player_hold.workspot"));
    ArrayPush(this.m_files, depot.LoadResource(r"edge_tests\\pair\\npc_hold.workspot"));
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
    if Equals(entry, n"Edge_FistCopy") || Equals(entry, n"Edge_Handshake") || Equals(entry, n"Edge_Hold") {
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
    if Equals(evt.GetKey(), EInputKey.IK_End) {
      this.Play(n"Edge_Hold");
      this.Hold(true, n"LeftArm", new Vector3(-0.051, -0.037, 0.032), 1.0, 5.5);
    }
    if Equals(evt.GetKey(), EInputKey.IK_Delete) {
      this.Play(n"Edge_Hold");
      this.Hold(true, n"LeftArm", new Vector3(-0.051, -0.037, 0.032), 1.0, 5.5);
      this.Hold(false, n"LeftArm", new Vector3(-0.034, -0.023, 0.057), 1.0, 5.5);
    }
    if Equals(evt.GetKey(), EInputKey.IK_Equals) {
      this.Alone();
    }
    if Equals(evt.GetKey(), EInputKey.IK_Insert) {
      this.Play(n"Edge_Handshake");
      this.Hold(true, n"RightHand", new Vector3(-0.09, -0.025, 0.015), 1.7, 3.4);
    }
  }

  // The same hold with no pair: does the game take it at all?
  private func Alone() -> Void {
    let player: ref<PlayerPuppet> = GetPlayer(this.GetGameInstance());
    if !IsDefined(player) || this.m_running && this.Now() - this.m_start < 12.0 {
      return;
    }
    this.m_alone = true;
    this.m_running = true;
    this.m_start = this.Now();
    this.m_frames = 0;
    ArrayClear(this.m_holds);
    let hold: ref<PairHold> = new PairHold();
    hold.m_who = "V's hand, no animation";
    hold.m_slot = n"LeftArm";
    hold.m_offset = new Vector3(-0.034, -0.023, 0.057);
    hold.m_from = 0.5;
    hold.m_to = 4.5;
    hold.m_owner = player;
    hold.m_other = player;
    hold.m_hand = player.FindComponentByName(n"ItemAttachmentSlots") as SlotComponent;
    hold.m_body = hold.m_hand;
    ArrayPush(this.m_holds, hold);
    this.Watch();
  }

  // One hand held: V's right hand on a slot of the other person, or theirs on one of V's. The offset is in the slot's axes.
  private func Hold(byV: Bool, slot: CName, offset: Vector3, from: Float, to: Float) -> Void {
    if !this.m_fresh {
      return;
    }
    let player: ref<PlayerPuppet> = GetPlayer(this.GetGameInstance());
    let hold: ref<PairHold> = new PairHold();
    hold.m_who = byV ? "V's hand" : "their hand";
    hold.m_slot = slot;
    hold.m_offset = offset;
    hold.m_from = from;
    hold.m_to = to;
    if byV {
      hold.m_owner = player;
      hold.m_hand = player.FindComponentByName(n"ItemAttachmentSlots") as SlotComponent;
      hold.m_other = this.m_target;
      hold.m_body = this.m_target.GetSlotComponent();
    } else {
      hold.m_owner = this.m_target;
      hold.m_hand = this.m_target.GetSlotComponent();
      hold.m_other = player;
      hold.m_body = player.FindComponentByName(n"ItemAttachmentSlots") as SlotComponent;
    }
    ArrayPush(this.m_holds, hold);
  }

  private func Say(text: String) -> Void {
    ModLog(n"EdgePairTest", text);
    // ModLog reaches only CET's log; the game's own warning line shows it on screen too.
    let shown: SimpleScreenMessage;
    shown.isShown = true;
    shown.duration = ArraySize(this.m_holds) > 0 ? 20.0 : 8.0;
    shown.message = "EdgePairTest: " + text;
    GameInstance.GetBlackboardSystem(this.GetGameInstance()).Get(GetAllBlackboardDefs().UI_Notifications).SetVariant(GetAllBlackboardDefs().UI_Notifications.WarningMessage, ToVariant(shown), true);
  }

  private func Now() -> Float {
    return EngineTime.ToFloat(GameInstance.GetSimTime(this.GetGameInstance()));
  }

  private func Play(entry: CName) -> Void {
    let game: GameInstance = this.GetGameInstance();
    let player: ref<PlayerPuppet> = GetPlayer(game);
    this.m_fresh = false;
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
    if (Equals(entry, n"Edge_Handshake") || Equals(entry, n"Edge_Hold")) && (StrContains(build, "big") || StrContains(build, "fat") || StrContains(build, "massive") || StrContains(build, "child")) {
      this.Say(s"no clip for this person's build (\(build)): try another person");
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
    this.m_alone = false;
    this.m_fresh = true;
    this.m_entry = entry;
    ArrayClear(this.m_holds);
    let ran: Bool = effect.Run();
    if NotEquals(entry, n"Edge_Hold") {
      this.Say(s"\(entry) on \(NameToString(body.key)), \(distance) m away: run \(ran)");
    }
    this.Watch();
  }

  // Every look at the pair is asked for at the start, 12 seconds of them: one asked for from inside another is lost (found in
  // the kick test and again in P7-1 and P7-R1, 2026-12-18, where the watch ended after its first frame).
  private func Watch() -> Void {
    this.m_run += 1;
    let delays: ref<DelaySystem> = GameInstance.GetDelaySystem(this.GetGameInstance());
    let i: Int32 = 1;
    while i <= 240 {
      let tick: ref<PairTestTick> = new PairTestTick();
      tick.system = this;
      tick.run = this.m_run;
      delays.DelayCallback(tick, Cast<Float>(i) * 0.05, false);
      i += 1;
    }
  }

  public func Running(run: Int32) -> Bool {
    return this.m_running && run == this.m_run;
  }

  public func Tick() -> Void {
    let player: ref<PlayerPuppet> = GetPlayer(this.GetGameInstance());
    let spots: ref<WorkspotGameSystem> = GameInstance.GetWorkspotSystem(this.GetGameInstance());
    let at: Float = this.Now() - this.m_start;
    if !IsDefined(player) || !this.m_alone && !IsDefined(this.m_target) {
      this.LetGo();
      this.Say(s"V or the NPC is gone after \(at) s");
      this.m_running = false;
      return;
    }
    this.m_frames += 1;
    let v: Bool = spots.IsActorInWorkspot(player);
    let npc: Bool = !this.m_alone && spots.IsActorInWorkspot(this.m_target);
    if v && !this.m_vIn && !this.m_alone {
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
    let i: Int32 = 0;
    while i < ArraySize(this.m_holds) {
      this.m_holds[i].Watch(at);
      i += 1;
    }
    if this.m_vOut && this.m_npcOut && !this.m_alone || at > (this.m_alone ? 5.5 : 11.8) {
      this.m_running = false;
      this.LetGo();
      if ArraySize(this.m_holds) > 0 {
        let held: String = "";
        i = 0;
        while i < ArraySize(this.m_holds) {
          held = held + this.m_holds[i].Told();
          i += 1;
        }
        this.Say(held);
        return;
      }
      this.Say(s"done after \(at) s: V in \(this.m_vIn) out \(this.m_vOut), the NPC in \(this.m_npcIn) out \(this.m_npcOut), the NPC up \(ScriptedPuppet.IsActive(this.m_target))");
    }
  }

  private func LetGo() -> Void {
    let i: Int32 = 0;
    while i < ArraySize(this.m_holds) {
      this.m_holds[i].LetGo();
      i += 1;
    }
  }

  private func Report(what: String, at: Float) -> Void {
    if ArraySize(this.m_holds) > 0 || Equals(this.m_entry, n"Edge_Hold") {
      return;
    }
    let v: Vector4 = GetPlayer(this.GetGameInstance()).GetWorldPosition();
    let npc: Vector4 = this.m_target.GetWorldPosition();
    this.Say(s"\(what): frame \(this.m_frames), \(at) s; V moved \(Vector4.Distance(v, this.m_v)) m, the NPC \(Vector4.Distance(npc, this.m_npc)) m, \(Vector4.Distance(v, npc)) m apart");
  }
}

// A palm kept on a point of another body by the game's arm IK, as climbing keeps V's hands on a ledge, and how well it did.
// The point is measured from the slot itself.
public class PairHold extends IScriptable {
  public let m_who: String;
  public let m_owner: wref<GameObject>;
  public let m_other: wref<GameObject>;
  public let m_hand: ref<SlotComponent>;
  public let m_body: ref<SlotComponent>;
  public let m_slot: CName;
  public let m_offset: Vector3;
  public let m_from: Float;
  public let m_to: Float;
  private let m_event: ref<IKTargetAddEvent>;
  private let m_on: Bool;
  private let m_done: Bool;
  private let m_stage: Int32;
  private let m_before: Float;
  private let m_gap: Float;
  private let m_sum: Float;
  private let m_worst: Float;
  private let m_count: Int32;
  private let m_lost: Int32;
  private let m_first: Vector4;
  private let m_moved: Float;

  private func Place(slots: ref<SlotComponent>, slot: CName, offset: Vector3) -> Vector4 {
    let at: WorldTransform;
    let none: Vector4;
    if !IsDefined(slots) {
      return none;
    }
    if !slots.GetSlotTransform(slot, at) {
      return none;
    }
    return WorldPosition.ToVector4(WorldTransform.TransformPoint(at, new Vector4(offset.X, offset.Y, offset.Z, 1.0)));
  }

  private func Measure() -> Bool {
    // Where the game's own setting for the right arm puts the palm, from the wrist.
    let palm: Vector4 = this.Place(this.m_hand, n"RightHand", new Vector3(-0.09, -0.025, 0.015));
    let point: Vector4 = this.Place(this.m_body, this.m_slot, this.m_offset);
    if Vector4.IsZero(palm) || Vector4.IsZero(point) {
      this.m_gap = -1.0;
      return false;
    }
    this.m_gap = Vector4.Distance(palm, point);
    if this.m_on {
      this.m_moved = MaxF(this.m_moved, Vector4.Distance(point, this.m_first));
    } else {
      this.m_first = point;
    }
    return true;
  }

  public func Send() -> Void {
    this.m_event = new IKTargetAddEvent();
    this.m_event.bodyPart = n"ikRightArm";
    this.m_event.SetPositionProvider(IPositionProvider.CreateSlotPositionProvider(this.m_other, this.m_slot, this.m_offset));
    this.m_event.request.weightPosition = 1.0;
    this.m_event.request.weightOrientation = 0.0;
    this.m_event.request.transitionIn = 0.4;
    this.m_event.request.transitionOut = 0.4;
    this.m_owner.QueueEvent(this.m_event);
  }

  public func Watch(at: Float) -> Void {
    if this.m_done || at < this.m_from {
      return;
    }
    if !this.m_on {
      this.m_stage = 1;
      this.Measure();
      this.m_before = this.m_gap;
      this.m_on = true;
      this.m_stage = 2;
      this.Send();
      this.m_stage = 3;
      return;
    }
    if at >= this.m_to {
      this.m_stage = 5;
      this.LetGo();
      return;
    }
    // Once it has blended in.
    if at >= this.m_from + 0.6 {
      this.m_stage = 4;
      if !this.Measure() {
        this.m_lost += 1;
        return;
      }
      this.m_count += 1;
      this.m_sum += this.m_gap;
      this.m_worst = MaxF(this.m_worst, this.m_gap);
    }
  }

  public func LetGo() -> Void {
    if this.m_on && IsDefined(this.m_owner) {
      IKTargetRemoveEvent.QueueRemoveIkTargetRemoveEvent(this.m_owner, this.m_event);
    }
    this.m_on = false;
    this.m_done = true;
  }

  private func Cm(metres: Float) -> String {
    return FloatToStringPrec(metres * 100.0, 1) + " cm";
  }

  public func Told() -> String {
    if this.m_count == 0 {
      return this.m_who + ": not measured (stage " + IntToString(this.m_stage) + ", " + IntToString(this.m_lost) + " unread). ";
    }
    return this.m_who + ": " + this.Cm(this.m_before) + " from its point before, " + this.Cm(this.m_sum / Cast<Float>(this.m_count)) + " while held, " + this.Cm(this.m_worst) + " at worst; the point moved " + this.Cm(this.m_moved) + ". ";
  }
}

public class PairTestTick extends DelayCallback {
  public let system: wref<PairTestSystem>;
  public let run: Int32;

  public func Call() -> Void {
    if IsDefined(this.system) && this.system.Running(this.run) {
      this.system.Tick();
    }
  }
}
