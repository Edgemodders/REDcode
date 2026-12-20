// The Action Camera of a pair in the game (REDcode's docs/design/pair-mode.md, PM4): the camera keyed on V's clip, played by
// the mod's script. It is a camera on an empty object of the mod's own, put at V's feet as the pair starts: the view goes out
// of V's eyes into it and back. What the game asks of it was found with a kick (docs/design/paired-animations.md, S1,
// 2026-12-18): V's whole body has to be asked for while the view is outside, and every step is asked for at the start.
// Measured in the game on 2026-12-20, after the first run filmed from under the city: the camera has no parent in its
// object, so SetLocalPosition and SetLocalOrientation take places and turns of the world, not of the object; and a camera's
// field of view is top to bottom, as the editor's is (V's 80 in the settings, side to side, reads 51).

import type { Bridge } from "./game";
import type { ActionCamera } from "./timeline";

/* eslint-disable @typescript-eslint/no-explicit-any */
const EmptyObject = ["base", "quest", "minor_quests", "mq061", "entities", "mq061_empty_entity.ent"].join("\\");

/** The camera's object, from the game's own empty one. */
export async function cameraObject(bridge: Bridge): Promise<unknown> {
  const r = await bridge.request<any>("cr2w.toJson", { path: EmptyObject });
  const doc = JSON.parse(typeof r === "string" ? r : r.json);
  const made = await bridge.request<any>("cr2w.createInstance", { type: "gameCameraComponent" });
  const value = made.value ?? made.instance ?? made;
  const camera = typeof value === "string" ? JSON.parse(value) : value;
  const root = doc.Data.RootChunk;
  if (!root.compiledData?.Data?.Chunks?.length) throw new Error("the game's empty object is not the shape REDcode knows");
  Object.assign(camera, { name: { $type: "CName", $storage: "string", $value: "pair_camera" }, id: "5150002" });
  root.components = [camera];
  root.compiledData.Data.Chunks = [root.compiledData.Data.Chunks[0], JSON.parse(JSON.stringify(camera))];
  root.compiledData.Data.CruidDict = { 0: "0", 1: "5150002" };
  return doc;
}

const n = (v: number, by = 3) => v.toFixed(by);

/** The script's part: the keys of each entry, and the camera that plays them. */
export function cameraScript(name: string, file: string, cameras: { entry: string; camera: ActionCamera }[]): { classes: string; fields: string; methods: string } {
  const keys = cameras.map(
    ({ entry, camera }) =>
      `    if Equals(entry, n"${entry}") {\n      this.m_glideIn = ${n(camera.glideIn, 2)};\n      this.m_glideOut = ${n(camera.glideOut, 2)};\n${camera.keys
        .map((k) => `      this.CameraKey(${n(k.at, 2)}, new Vector4(${k.position.map((v) => n(v)).join(", ")}, 0.0), new Vector4(${k.target.map((v) => n(v)).join(", ")}, 0.0), ${n(k.fov ?? 45, 1)});\n`)
        .join("")}    }\n`,
  );
  return {
    classes: `
// The Action Camera's clock.
public class ${name}PairCameraTick extends DelayCallback {
  public let system: wref<${name}PairSystem>;
  public let run: Int32;
  public let last: Bool;

  public func Call() -> Void {
    if IsDefined(this.system) {
      this.system.CameraTick(this.run, this.last);
    }
  }
}
`,
    fields: `  // The Action Camera: its keys, from V's feet (right, ahead, up), and what it is doing.
  private let m_at: array<Float>;
  private let m_from: array<Vector4>;
  private let m_to: array<Vector4>;
  private let m_fov: array<Float>;
  private let m_glideIn: Float;
  private let m_glideOut: Float;
  private let m_run: Int32;
  private let m_start: EngineTime;
  private let m_last: Float;
  private let m_object: EntityID;
  private let m_origin: Vector4;
  private let m_facing: Quaternion;
  private let m_lens: ref<CameraComponent>;
  private let m_step: Int32;
`,
    methods: `
  // The keys of each pair's Action Camera, as they were in REDcode.
  private func CameraKeys(entry: CName) -> Void {
    ArrayClear(this.m_at);
    ArrayClear(this.m_from);
    ArrayClear(this.m_to);
    ArrayClear(this.m_fov);
${keys.join("")}  }

  private func CameraKey(at: Float, from: Vector4, to: Vector4, fov: Float) -> Void {
    ArrayPush(this.m_at, at);
    ArrayPush(this.m_from, from);
    ArrayPush(this.m_to, to);
    ArrayPush(this.m_fov, fov);
  }

  // Since the start. Taken away before it becomes a Float: in a long save the game's clock is too large for one to keep the
  // frames apart, and the camera would move in jerks.
  private func Passed() -> Float {
    return EngineTime.ToFloat(GameInstance.GetSimTime(this.GetGameInstance()) - this.m_start);
  }

  // Puts the camera's object at V's feet and asks for every step now: one asked for later, from inside a step, can be lost.
  private func StartCamera(entry: CName, player: ref<PlayerPuppet>) -> Void {
    this.RemoveCamera();
    this.CameraKeys(entry);
    let count: Int32 = ArraySize(this.m_at);
    if count == 0 {
      return;
    }
    this.m_origin = player.GetWorldPosition();
    this.m_facing = player.GetWorldOrientation();
    let spec: ref<DynamicEntitySpec> = new DynamicEntitySpec();
    spec.templatePath = r"${file.split("\\").join("\\\\")}";
    spec.position = this.m_origin;
    spec.orientation = this.m_facing;
    spec.persistState = false;
    spec.persistSpawn = false;
    spec.alwaysSpawned = true;
    spec.spawnInView = true;
    spec.active = true;
    this.m_object = GameInstance.GetDynamicEntitySystem().CreateEntity(spec);
    this.m_start = GameInstance.GetSimTime(this.GetGameInstance());
    this.m_last = -1.0;
    let end: Float = this.m_at[count - 1] + this.m_glideOut + 0.1;
    // More steps than the game draws frames; of those in one frame only the first does anything. Fewer in a long move.
    let rate: Float = end > 15.0 ? 120.0 : 240.0;
    let steps: Int32 = CeilF(end * rate);
    let i: Int32 = 1;
    while i <= steps {
      this.AskCamera(Cast<Float>(i) / rate, false);
      i += 1;
    }
    this.AskCamera(end + 0.4, true);
  }

  private func AskCamera(at: Float, last: Bool) -> Void {
    let tick: ref<${name}PairCameraTick> = new ${name}PairCameraTick();
    tick.system = this;
    tick.run = this.m_run;
    tick.last = last;
    GameInstance.GetDelaySystem(this.GetGameInstance()).DelayCallback(tick, at, true);
  }

  public func CameraTick(run: Int32, last: Bool) -> Void {
    let player: ref<PlayerPuppet> = GetPlayer(this.GetGameInstance());
    if run != this.m_run || !IsDefined(player) {
      return;
    }
    if last {
      this.RemoveCamera();
      return;
    }
    if this.m_step == 4 {
      return;
    }
    if !IsDefined(this.m_lens) {
      // The object is there a few frames after it was asked for.
      let object: ref<Entity> = GameInstance.GetDynamicEntitySystem().GetEntity(this.m_object);
      if IsDefined(object) {
        this.m_lens = object.FindComponentByType(n"gameCameraComponent") as CameraComponent;
      }
      if !IsDefined(this.m_lens) {
        return;
      }
    }
    let t: Float = this.Passed();
    if t == this.m_last {
      return;
    }
    this.m_last = t;
    let count: Int32 = ArraySize(this.m_at);
    let first: Float = this.m_at[0];
    let end: Float = this.m_at[count - 1];
    this.PlaceCamera(t);
    if this.m_step == 0 {
      // Once in its place, so the view does not start from somewhere else.
      this.m_step = 1;
    } else {
      if this.m_step == 1 && t >= first - this.m_glideIn && t < end + 0.1 {
        player.QueueEvent(new ActivateTPPRepresentationEvent());
        this.m_lens.Activate(MaxF(first - t, MinF(this.m_glideIn, 0.1)), false);
        this.m_step = 2;
      } else {
        if this.m_step == 2 && t >= end {
          this.m_lens.Deactivate(this.m_glideOut, false);
          this.m_step = 3;
        } else {
          if this.m_step == 3 && t >= end + this.m_glideOut {
            this.StopCamera();
          }
        }
      }
    }
  }

  // Between two keys the camera goes from one to the next, slowly out of the one and into the other. The keys are from V's
  // feet, as V stood and faced at the start; the camera is placed in the world.
  private func PlaceCamera(t: Float) -> Void {
    let count: Int32 = ArraySize(this.m_at);
    let b: Int32 = 0;
    while b < count - 1 && this.m_at[b] <= t {
      b += 1;
    }
    let a: Int32 = this.m_at[b] > t ? Max(b - 1, 0) : b;
    let span: Float = this.m_at[b] - this.m_at[a];
    let u: Float = span > 0.001 ? ClampF((t - this.m_at[a]) / span, 0.0, 1.0) : 0.0;
    u = u * u * (3.0 - 2.0 * u);
    let from: Vector4 = this.m_from[a] + (this.m_from[b] - this.m_from[a]) * u;
    let to: Vector4 = this.m_to[a] + (this.m_to[b] - this.m_to[a]) * u;
    this.m_lens.SetLocalPosition(this.m_origin + Quaternion.Transform(this.m_facing, from));
    this.m_lens.SetLocalOrientation(Quaternion.BuildFromDirectionVector(Quaternion.Transform(this.m_facing, to - from), new Vector4(0.0, 0.0, 1.0, 0.0)));
    this.m_lens.SetFOV(this.m_fov[a] + (this.m_fov[b] - this.m_fov[a]) * u);
  }

  // The view back in V's eyes, whatever it was doing. Call it to end the Action Camera early. The camera's object stays until
  // the last step, so it does not go while the view may still be leaving it.
  public func StopCamera() -> Void {
    let player: ref<PlayerPuppet> = GetPlayer(this.GetGameInstance());
    if IsDefined(this.m_lens) && (this.m_step == 2 || this.m_step == 3) {
      if this.m_step == 2 {
        this.m_lens.Deactivate(0.0, false);
      }
      if IsDefined(player) {
        player.QueueEvent(new DeactivateTPPRepresentationEvent());
      }
    }
    this.m_step = 4;
  }

  private func RemoveCamera() -> Void {
    this.StopCamera();
    if GameInstance.GetDynamicEntitySystem().IsManaged(this.m_object) {
      GameInstance.GetDynamicEntitySystem().DeleteEntity(this.m_object);
    }
    this.m_object = new EntityID();
    this.m_lens = null;
    this.m_step = 0;
    this.m_run += 1;
  }
`,
  };
}
