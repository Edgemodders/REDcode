// S1, new strikes for V and a kick in the third person (docs/research/strike-animations.md). With EdgeStrikeTest.archive and
// its .xl from build-strike-test.mjs, and fists up:
//   Left arrow      the style on or off (the switch edge_style; it also puts V's fists up): the first two attacks of a
//                   combo become a two-handed swing and a kick of ours
//   [               starts the kick as a strike, with no attack button
//   ]               the kick as a workspot, the view pulled back behind V and back into V's head
//   \               only the view: back for 3 seconds, then in again
// It shows on screen, in the game's warning line, and in CET's log when CET runs. A test: take it out afterwards. Needs Codeware (the keys, and
// the object at V's feet that carries the camera) and ArchiveXL.
module EdgeStrikeTest

public class StrikeTestSystem extends ScriptableSystem {
  public let kickNext: Bool;
  private let m_asked: Float;
  private let m_style: Bool;
  private let m_device: EntityID;
  private let m_busy: Bool;
  private let m_start: Float;
  private let m_frames: Int32;
  private let m_in: Bool;
  private let m_kick: Bool;
  private let m_returning: Bool;
  private let m_bodyOff: Bool;
  private let m_at: Vector4;

  public static func Get(game: GameInstance) -> ref<StrikeTestSystem> {
    return GameInstance.GetScriptableSystemsContainer(game).Get(n"EdgeStrikeTest.StrikeTestSystem") as StrikeTestSystem;
  }

  private func OnAttach() -> Void {
    GameInstance.GetCallbackSystem().RegisterCallback(n"Input/Key", this, n"OnKeyInput");
  }

  private cb func OnKeyInput(evt: ref<KeyInputEvent>) -> Void {
    if NotEquals(evt.GetAction(), EInputAction.IACT_Press) || !IsDefined(GetPlayer(this.GetGameInstance())) {
      return;
    }
    switch evt.GetKey() {
      case EInputKey.IK_Left:
        this.Style();
        break;
      case EInputKey.IK_LeftBracket:
        this.kickNext = true;
        this.m_asked = this.Now();
        this.Say("the kick asked for as a strike");
        let check: ref<StrikeTestKickCheck> = new StrikeTestKickCheck();
        check.system = this;
        GameInstance.GetDelaySystem(this.GetGameInstance()).DelayCallback(check, 1.0, false);
        break;
      case EInputKey.IK_RightBracket:
        this.Outside(true);
        break;
      case EInputKey.IK_Backslash:
        this.Outside(false);
        break;
      default:
        break;
    }
  }

  public func Say(text: String) -> Void {
    ModLog(n"EdgeStrikeTest", text);
    // ModLog reaches only CET's log; the game's own warning line shows it on screen too.
    let shown: SimpleScreenMessage;
    shown.isShown = true;
    shown.duration = 8.0;
    shown.message = "EdgeStrikeTest: " + text;
    GameInstance.GetBlackboardSystem(this.GetGameInstance()).Get(GetAllBlackboardDefs().UI_Notifications).SetVariant(GetAllBlackboardDefs().UI_Notifications.WarningMessage, ToVariant(shown), true);
  }

  private func Now() -> Float {
    return EngineTime.ToFloat(GameInstance.GetSimTime(this.GetGameInstance()));
  }

  private func Body() -> String {
    return Equals(GetPlayer(this.GetGameInstance()).GetResolvedGenderName(), n"Male") ? "man" : "woman";
  }

  private func Style() -> Void {
    let player: ref<PlayerPuppet> = GetPlayer(this.GetGameInstance());
    this.m_style = !this.m_style;
    AnimationControllerComponent.SetAnimWrapperWeightOnOwnerAndItems(player, n"edge_style", this.m_style ? 1.0 : 0.0);
    if this.m_style {
      let request: ref<EquipmentSystemWeaponManipulationRequest> = new EquipmentSystemWeaponManipulationRequest();
      request.requestType = EquipmentManipulationAction.RequestFists;
      request.owner = player;
      GameInstance.GetScriptableSystemsContainer(this.GetGameInstance()).Get(n"EquipmentSystem").QueueRequest(request);
      this.Device(player);
    }
    this.Say(s"style \(this.m_style ? "on" : "off") for V's body (\(this.Body()))");
  }

  // A second after [: no attack started, so the request goes.
  public func KickCheck() -> Void {
    if this.kickNext {
      this.kickNext = false;
      this.Say("no attack started within a second of [: are V's fists up (left arrow)?");
    }
  }

  // The kick as a strike: called when the attack state sends its numbers to V's animations.
  public func Sent(kicked: Bool, number: Int32) -> Void {
    this.Say(kicked ? s"the kick sent as a strike, \(this.Now() - this.m_asked) s after the key: look down to see the legs" : s"a strike sent, number \(number)");
  }

  private func Device(player: ref<PlayerPuppet>) -> ref<GameObject> {
    let system: ref<DynamicEntitySystem> = GameInstance.GetDynamicEntitySystem();
    if system.IsManaged(this.m_device) {
      return system.GetEntity(this.m_device) as GameObject;
    }
    let spec: ref<DynamicEntitySpec> = new DynamicEntitySpec();
    spec.templatePath = ResRef.FromString("edge_tests\\strike\\" + this.Body() + "\\device.ent");
    spec.position = player.GetWorldPosition();
    spec.orientation = player.GetWorldOrientation();
    spec.persistState = false;
    spec.persistSpawn = false;
    spec.alwaysSpawned = true;
    spec.spawnInView = true;
    spec.active = true;
    this.m_device = system.CreateEntity(spec);
    return null;
  }

  private func Camera() -> ref<CameraComponent> {
    let device: ref<Entity> = GameInstance.GetDynamicEntitySystem().GetEntity(this.m_device);
    return IsDefined(device) ? device.FindComponentByType(n"gameCameraComponent") as CameraComponent : null;
  }

  private func Outside(kick: Bool) -> Void {
    let game: GameInstance = this.GetGameInstance();
    let player: ref<PlayerPuppet> = GetPlayer(game);
    if this.m_busy && this.Now() - this.m_start < 10.0 {
      return;
    }
    let device: ref<GameObject> = this.Device(player);
    let camera: ref<CameraComponent> = this.Camera();
    if !IsDefined(device) || !IsDefined(camera) {
      this.Say(s"not ready: the camera's object \(IsDefined(device)), its camera \(IsDefined(camera)). Press again in a second");
      return;
    }
    this.m_busy = true;
    this.m_kick = kick;
    this.m_in = false;
    this.m_returning = false;
    this.m_bodyOff = false;
    this.m_frames = 0;
    this.m_start = this.Now();
    this.m_at = player.GetWorldPosition();
    let turn: EulerAngles;
    turn.Yaw = Vector4.ToRotation(player.GetWorldForward()).Yaw;
    GameInstance.GetTeleportationFacility(game).Teleport(device, this.m_at, turn);
    this.Say(kick ? "the kick in the third person" : "the view only");
    this.Next();
  }

  private func Next() -> Void {
    let tick: ref<StrikeTestTick> = new StrikeTestTick();
    tick.system = this;
    GameInstance.GetDelaySystem(this.GetGameInstance()).DelayCallbackNextFrame(tick);
  }

  public func Tick() -> Void {
    let game: GameInstance = this.GetGameInstance();
    let player: ref<PlayerPuppet> = GetPlayer(game);
    let camera: ref<CameraComponent> = this.Camera();
    if !IsDefined(player) || !IsDefined(camera) {
      this.m_busy = false;
      return;
    }
    let spots: ref<WorkspotGameSystem> = GameInstance.GetWorkspotSystem(game);
    let at: Float = this.Now() - this.m_start;
    let length: Float = this.m_kick ? 1.3 : 3.0;
    this.m_frames += 1;
    if this.m_frames == 1 {
      // One frame after the object moved to V's feet, so the view does not start from where it was.
      player.QueueEvent(new ActivateTPPRepresentationEvent());
      camera.SetFOV(GameInstance.GetCameraSystem(game).GetActiveCameraFOV());
      camera.Activate(0.2, false);
      if this.m_kick {
        spots.PlayInDeviceSimple(GameInstance.GetDynamicEntitySystem().GetEntity(this.m_device) as GameObject, player, false, n"edge_workspot", n"", n"", 0.0, WorkspotSlidingBehaviour.DontPlayAtResourcePosition, null);
      }
    }
    let inSpot: Bool = spots.IsActorInWorkspot(player);
    if inSpot && !this.m_in {
      this.m_in = true;
      this.Say(s"V in the kick: frame \(this.m_frames), \(at) s");
    }
    if at > length - 0.25 && !this.m_returning {
      this.m_returning = true;
      camera.Deactivate(0.25, false);
    }
    if at > length - 0.02 && !this.m_bodyOff {
      this.m_bodyOff = true;
      player.QueueEvent(new DeactivateTPPRepresentationEvent());
    }
    if at > length + 0.4 {
      if inSpot {
        spots.StopInDevice(player);
      }
      this.Say(s"done after \(at) s: V was in the kick \(this.m_in), still in it at the end \(inSpot), moved \(Vector4.Distance(player.GetWorldPosition(), this.m_at)) m");
      // As the camera test that worked did: the camera's object goes once the view is back, and a new one is made
      // at V's feet for the next time.
      GameInstance.GetDynamicEntitySystem().DeleteEntity(this.m_device);
      this.m_device = new EntityID();
      this.Device(player);
      this.m_busy = false;
      return;
    }
    this.Next();
  }
}

public class StrikeTestKickCheck extends DelayCallback {
  public let system: wref<StrikeTestSystem>;

  public func Call() -> Void {
    if IsDefined(this.system) {
      this.system.KickCheck();
    }
  }
}

public class StrikeTestTick extends DelayCallback {
  public let system: wref<StrikeTestSystem>;

  public func Call() -> Void {
    if IsDefined(this.system) {
      this.system.Tick();
    }
  }
}

// The key counts as the attack button for the state that starts a light attack.
@wrapMethod(MeleeTransition)
public final static func WantsToLightAttack(const stateContext: ref<StateContext>, const scriptInterface: ref<StateGameScriptInterface>) -> Bool {
  let test: ref<StrikeTestSystem> = StrikeTestSystem.Get(scriptInterface.executionOwner.GetGame());
  if IsDefined(test) && test.kickNext && !MeleeTransition.IsPlayingSyncedAnimation(scriptInterface) {
    return true;
  }
  return wrappedMethod(stateContext, scriptInterface);
}

// The attack's numbers on their way to V's animations: the kick's in place of the combo's.
@wrapMethod(MeleeAttackGenericEvents)
protected final func SendAnimationSlotData(stateContext: ref<StateContext>, scriptInterface: ref<StateGameScriptInterface>, const attackData: ref<MeleeAttackData>) -> Bool {
  let sent: Bool = wrappedMethod(stateContext, scriptInterface, attackData);
  let test: ref<StrikeTestSystem> = StrikeTestSystem.Get(scriptInterface.executionOwner.GetGame());
  if !IsDefined(test) {
    return sent;
  }
  if test.kickNext {
    test.kickNext = false;
    let slot: ref<AnimFeature_MeleeSlotData> = new AnimFeature_MeleeSlotData();
    slot.attackType = 0;
    slot.comboNumber = 1;
    slot.startupDuration = attackData.startupDuration;
    slot.activeDuration = attackData.activeDuration;
    slot.recoverDuration = attackData.recoverDuration;
    slot.activeHitDuration = attackData.activeHitDuration;
    slot.recoverHitDuration = attackData.recoverHitDuration;
    scriptInterface.SetAnimationParameterFeature(n"MeleeSlotData", slot);
    test.Sent(true, 1);
  } else {
    test.Sent(false, stateContext.GetIntParameter(n"meleeAttackNumber", true));
  }
  return sent;
}
