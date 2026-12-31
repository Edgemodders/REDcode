// Lips from a voice (docs/design/made-lines.md, W4): NVIDIA's Audio2Face-3D, running in a container on the modder's
// PC, turns a WAV into ARKit's face shapes, some 60 frames a second, and arkit.ts turns those into the game's lip sync
// tracks. This file is the call: gRPC over Node's own http2, with the few protobuf messages it needs written here,
// so nothing is installed for it. The container itself is audio2faceServer.ts's. Nothing leaves the PC.
// The message shapes are those of NVIDIA's nvidia_ace 1.2.0 (services.a2f_controller.v1). No VS Code imports.

import * as http2 from "node:http2";
import { arkitClip, type ArkitOptions, type ShapeFrame } from "./arkit";
import { LipsyncError, sampleTrack, type LipsyncClip } from "./lines";

/** What Audio2Face is given: mono, 16-bit, at this rate, as NVIDIA advises. */
const Rate = 16000;

// ---- Protobuf, the little of it this needs.

const varint = (n: number): Buffer => {
  const out: number[] = [];
  while (n > 127) {
    out.push((n % 128) | 128);
    n = Math.floor(n / 128);
  }
  return Buffer.from([...out, n]);
};
const bytesField = (id: number, data: Buffer) => Buffer.concat([varint(id * 8 + 2), varint(data.length), data]);
const intField = (id: number, n: number) => Buffer.concat([varint(id * 8), varint(n)]);

interface Field {
  id: number;
  wire: number;
  /** Wire 0. */
  int: number;
  /** Wires 1, 2 and 5: the raw bytes. */
  data: Buffer;
}

/** A message's fields, in order. Throws on bytes that are not a message. */
function* fieldsOf(b: Buffer): Generator<Field> {
  let at = 0;
  const readVarint = () => {
    let n = 0;
    let scale = 1;
    for (;;) {
      if (at >= b.length) throw new LipsyncError("Audio2Face's answer was cut short.");
      const v = b[at++];
      n += (v & 127) * scale;
      if (v < 128) return n;
      scale *= 128;
    }
  };
  while (at < b.length) {
    const tag = readVarint();
    const wire = tag % 8;
    const field: Field = { id: Math.floor(tag / 8), wire, int: 0, data: Buffer.alloc(0) };
    if (wire === 0) field.int = readVarint();
    else {
      const size = wire === 1 ? 8 : wire === 5 ? 4 : wire === 2 ? readVarint() : -1;
      if (size < 0 || at + size > b.length) throw new LipsyncError("Audio2Face's answer was not in the form REDcode knows.");
      field.data = b.subarray(at, at + size);
      at += size;
    }
    yield field;
  }
}

/** What one AnimationDataStream message brings: the shapes' names, frames of them, or how it went. */
export interface FaceMessage {
  names?: string[];
  frames?: { time: number; values: number[] }[];
  status?: { code: number; message: string };
}

/** Reads one answer message. */
export function readFaceMessage(b: Buffer): FaceMessage {
  const out: FaceMessage = {};
  for (const f of fieldsOf(b)) {
    if (f.id === 1) {
      // AnimationDataStreamHeader.skel_animation_header.blend_shapes
      for (const h of fieldsOf(f.data)) if (h.id === 2) out.names = [...fieldsOf(h.data)].filter((n) => n.id === 1).map((n) => n.data.toString("utf8"));
    } else if (f.id === 2) {
      // AnimationData.skel_animation.blend_shape_weights: a time and a packed list of floats.
      out.frames = [];
      for (const a of fieldsOf(f.data)) {
        if (a.id !== 1) continue;
        for (const w of fieldsOf(a.data)) {
          if (w.id !== 1) continue;
          let time = 0;
          const values: number[] = [];
          for (const v of fieldsOf(w.data)) {
            if (v.id === 1 && v.wire === 1) time = v.data.readDoubleLE(0);
            else if (v.id === 2) for (let i = 0; i + 4 <= v.data.length; i += 4) values.push(v.data.readFloatLE(i));
          }
          out.frames.push({ time, values });
        }
      }
    } else if (f.id === 4) {
      out.status = { code: 0, message: "" };
      for (const s of fieldsOf(f.data)) {
        if (s.id === 1) out.status.code = s.int;
        else if (s.id === 2) out.status.message = s.data.toString("utf8");
      }
    }
  }
  return out;
}

/** A map of names to floats, as protobuf writes one: an entry a name. */
const floatMap = (id: number, values: Record<string, number>) =>
  Buffer.concat(
    Object.entries(values).map(([name, v]) => {
      const value = Buffer.alloc(5);
      value[0] = 2 * 8 + 5;
      value.writeFloatLE(v, 1);
      return bytesField(id, Buffer.concat([bytesField(1, Buffer.from(name)), value]));
    }),
  );

/** How the face moves, as NVIDIA's own sample client asks for its Claire. Every amount is said, also a plain 1: one
 *  left out falls back to the container's own, and its JawOpen is 3. The sample's made-up emotions (joy, then fear)
 *  are left out: the voice's own are used. */
const FaceSettings = { upperFaceStrength: 1, upperFaceSmoothing: 0.001, lowerFaceStrength: 1.25, lowerFaceSmoothing: 0.006, faceMaskLevel: 0.6, faceMaskSoftness: 0.0085, skinStrength: 1, eyelidOpenOffset: 0, lipOpenOffset: 0, tongueStrength: 1.3, tongueHeightOffset: 0, tongueDepthOffset: 0 };
const ShapeAmounts = {
  JawForward: 0.7, JawLeft: 0.2, JawRight: 0.2, MouthFunnel: 1.2, MouthPucker: 1.2, MouthLeft: 0.2, MouthRight: 0.2, MouthSmileLeft: 0.8, MouthSmileRight: 0.8,
  MouthFrownLeft: 0.4, MouthFrownRight: 0.4, MouthDimpleLeft: 0.7, MouthDimpleRight: 0.7, MouthStretchLeft: 0.1, MouthStretchRight: 0.1, MouthRollLower: 0.9, MouthRollUpper: 0.5,
  MouthShrugLower: 0.9, MouthShrugUpper: 0.4, MouthPressLeft: 0.8, MouthPressRight: 0.8, MouthLowerDownLeft: 0.8, MouthLowerDownRight: 0.8, MouthUpperUpLeft: 0.8, MouthUpperUpRight: 0.8,
  CheekPuff: 0.2, NoseSneerLeft: 0.8, NoseSneerRight: 0.8, TongueOut: 0, JawOpen: 1, MouthClose: 1,
  EyeBlinkLeft: 1, EyeBlinkRight: 1, EyeSquintLeft: 1, EyeSquintRight: 1, EyeWideLeft: 1, EyeWideRight: 1, EyeLookDownLeft: 0, EyeLookDownRight: 0, EyeLookInLeft: 0, EyeLookInRight: 0, EyeLookOutLeft: 0, EyeLookOutRight: 0, EyeLookUpLeft: 0, EyeLookUpRight: 0,
  BrowDownLeft: 1, BrowDownRight: 1, BrowInnerUp: 1, BrowOuterUpLeft: 1, BrowOuterUpRight: 1, CheekSquintLeft: 1, CheekSquintRight: 1,
  TongueTipUp: 1, TongueTipDown: 1, TongueTipLeft: 1, TongueTipRight: 1, TongueRollUp: 1, TongueRollDown: 1, TongueRollLeft: 1, TongueRollRight: 1, TongueUp: 1, TongueDown: 1, TongueLeft: 1, TongueRight: 1, TongueIn: 1, TongueStretch: 1, TongueWide: 1, TongueNarrow: 1,
};

/** The messages that send a voice: its header, a second of sound at a time, and the end. */
export function voiceMessages(samples: Int16Array, rate = Rate): Buffer[] {
  // AudioHeader: PCM is 0, which protobuf leaves out.
  const header = Buffer.concat([intField(2, 1), intField(3, rate), intField(4, 16)]);
  const out = [bytesField(1, Buffer.concat([bytesField(1, header), bytesField(2, floatMap(1, FaceSettings)), bytesField(4, floatMap(1, ShapeAmounts))]))];
  for (let at = 0; at < samples.length; at += rate) {
    const part = samples.subarray(at, at + rate);
    const b = Buffer.alloc(part.length * 2);
    part.forEach((v, i) => b.writeInt16LE(v, i * 2));
    out.push(bytesField(2, bytesField(1, b)));
  }
  out.push(bytesField(3, Buffer.alloc(0)));
  return out;
}

// ---- The voice.

/** A WAV as Audio2Face takes it: mono, 16-bit, 16 kHz. Reads 16, 24 and 32-bit PCM and 32-bit float. */
export function voiceSamples(wav: Buffer): Int16Array {
  let at = 12;
  let fmt: { tag: number; channels: number; rate: number; bits: number } | undefined;
  let data: Buffer | undefined;
  while (at + 8 <= wav.length && !data) {
    const id = wav.toString("latin1", at, at + 4);
    const size = wav.readUInt32LE(at + 4);
    if (id === "fmt ") {
      const tag = wav.readUInt16LE(at + 8);
      // WAVE_FORMAT_EXTENSIBLE holds the real tag at the start of its sub-format.
      fmt = { tag: tag === 0xfffe && size >= 26 ? wav.readUInt16LE(at + 32) : tag, channels: wav.readUInt16LE(at + 10), rate: wav.readUInt32LE(at + 12), bits: wav.readUInt16LE(at + 22) };
    }
    if (id === "data") data = wav.subarray(at + 8, at + 8 + size);
    at += 8 + size + (size % 2);
  }
  const width = (fmt?.bits ?? 0) / 8;
  const float = fmt?.tag === 3 && width === 4;
  if (wav.toString("latin1", 0, 4) !== "RIFF" || !fmt || !data || !fmt.channels || !fmt.rate || !(float || (fmt.tag === 1 && [2, 3, 4].includes(width))))
    throw new LipsyncError("The voice is not a WAV REDcode can read.");
  const { channels, rate } = fmt;
  const count = Math.floor(data.length / (width * channels));
  const mono = new Float64Array(count);
  const full = 2 ** (fmt.bits - 1);
  for (let i = 0; i < count; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      const o = (i * channels + c) * width;
      sum += float ? data.readFloatLE(o) : data.readIntLE(o, width) / full;
    }
    mono[i] = sum / channels;
  }
  // Resampled through a windowed sinc that also takes out what 16 kHz cannot hold.
  const step = rate / Rate;
  const cut = Math.min(1, 1 / step);
  const reach = 16 / cut;
  const length = Math.floor(count / step);
  const out = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    let v: number;
    if (step === 1) v = mono[i];
    else {
      const x = i * step;
      v = 0;
      for (let k = Math.max(0, Math.ceil(x - reach)); k <= Math.min(count - 1, Math.floor(x + reach)); k++) {
        const d = (x - k) * cut;
        const sinc = d === 0 ? 1 : Math.sin(Math.PI * d) / (Math.PI * d);
        v += mono[k] * cut * sinc * (0.5 + 0.5 * Math.cos((Math.PI * (x - k)) / reach));
      }
    }
    out[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
  }
  return out;
}

// ---- The call.

const Path = "/nvidia_ace.services.a2f_controller.v1.A2FControllerService/ProcessAudioStream";

/** A voice's face, frame by frame, from an Audio2Face on this PC at `port`. */
export function faceFromVoice(port: number, samples: Int16Array, options: { timeoutMs?: number } = {}): Promise<ShapeFrame[]> {
  return new Promise((resolve, reject) => {
    const session = http2.connect(`http://127.0.0.1:${port}`, { settings: { initialWindowSize: 1 << 24 } });
    let done = false;
    const finish = (error?: Error, frames?: ShapeFrame[]) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (error) {
        session.destroy();
        reject(error);
      } else {
        session.close();
        resolve(frames!);
      }
    };
    const fail = (what: string) => finish(new LipsyncError(what));
    const timer = setTimeout(() => fail("Audio2Face did not answer in time."), options.timeoutMs ?? 120000);
    session.on("error", (e) => fail(`Audio2Face did not answer: ${e.message}`));
    session.on("connect", () => session.setLocalWindowSize(1 << 24));
    const stream = session.request({ ":method": "POST", ":path": Path, "content-type": "application/grpc", te: "trailers" });
    let names: string[] = [];
    const frames: ShapeFrame[] = [];
    let status: FaceMessage["status"];
    let rest: Buffer = Buffer.alloc(0);
    let refused = "";
    const outcome = (h: http2.IncomingHttpHeaders) => {
      const code = h["grpc-status"];
      if (code !== undefined && String(code) !== "0") refused = decodeURIComponent(String(h["grpc-message"] ?? "")) || `gRPC status ${code}`;
    };
    stream.on("response", outcome);
    stream.on("trailers", outcome);
    stream.on("error", (e) => fail(`Audio2Face did not answer: ${e.message}`));
    stream.on("data", (chunk: Buffer) => {
      try {
        rest = rest.length ? Buffer.concat([rest, chunk]) : chunk;
        while (rest.length >= 5 && rest.length >= 5 + rest.readUInt32BE(1)) {
          const size = rest.readUInt32BE(1);
          const m = readFaceMessage(rest.subarray(5, 5 + size));
          rest = rest.subarray(5 + size);
          if (m.names) names = m.names;
          for (const f of m.frames ?? []) frames.push({ time: f.time, shapes: Object.fromEntries(names.map((n, i) => [n, f.values[i] ?? 0])) });
          if (m.status) status = m.status;
        }
      } catch (e) {
        finish(e instanceof Error ? e : new Error(String(e)));
      }
    });
    stream.on("end", () => {
      if (refused) return fail(`Audio2Face refused the voice: ${refused}`);
      // 0 success, 1 information, 2 warning, 3 error.
      if (status && status.code >= 3) return fail(`Audio2Face failed: ${status.message}`);
      if (!frames.length || !names.length) return fail("Audio2Face gave no face for this voice.");
      finish(undefined, frames);
    });
    for (const m of voiceMessages(samples)) {
      const head = Buffer.alloc(5);
      head.writeUInt32BE(m.length, 1);
      stream.write(Buffer.concat([head, m]));
    }
    stream.end();
  });
}

/** Audio2Face's amounts are for its own faces: at full strength they were "too extreme" on the game's (the owner,
 *  2026-11-21). These bring each pose near what the game's own clips reach (measured on 95 lines); closed lips
 *  close whole. The brows come with it; its eyes are left out, since it does not blink. */
export const VoiceLips: ArkitOptions = {
  gain: 0.65,
  mouthOnly: false,
  gains: { lips_together_up: 1.54, lips_together_dn: 1.54, lips_l_purse: 0.6, lips_r_purse: 0.6, lips_l_funnel: 0.6, lips_r_funnel: 0.6, lips_l_upper_raise: 0.35, lips_r_upper_raise: 0.35, lips_apart_dn: 0.5, tongue_mid_base_back: 0.5, eye_l_blink: 0, eye_r_blink: 0, eye_l_widen: 0, eye_r_widen: 0 },
};

/** Where the voice is silent for a fifth of a second or longer: from and to, in seconds. */
export function silences(samples: Int16Array): [number, number][] {
  const step = Rate / 50;
  const levels: number[] = [];
  for (let at = 0; at < samples.length; at += step) {
    const part = samples.subarray(at, at + step);
    let sum = 0;
    for (const v of part) sum += v * v;
    levels.push(Math.sqrt(sum / part.length));
  }
  // Quiet is measured against the line's own loud moments, so a whispered line is not one long silence.
  const loud = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.95)] ?? 0;
  const quiet = Math.max(30, Math.min(60, loud * 0.1), loud * 0.03);
  const out: [number, number][] = [];
  let from = -1;
  for (let n = 0; n <= levels.length; n++) {
    const silent = n < levels.length && levels[n] < quiet;
    if (silent && from < 0) from = n;
    if (!silent && from >= 0) {
      if (n - from >= 10) out.push([from / 50, Math.min(n / 50, samples.length / Rate)]);
      from = -1;
    }
  }
  return out;
}

const ease = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

/** The game's lines start and end at rest, brows too (44 of them measured), and are well open a tenth of a second in. */
export const edges = (time: number, seconds: number): number => Math.min(ease(time / 0.1), ease((seconds - time) / 0.1));

/** How much of the voice's lips to keep at a moment, 0 to 1. Audio2Face leaves the mouth hanging open in a pause; the
 *  game rests it as the sound ends and opens it a sixth of a second before the next (measured on 18 of its lines). */
export function speaking(quiet: [number, number][], time: number, seconds: number): number {
  let keep = 1;
  for (const [from, to] of quiet) {
    // At the line's own start and end there is no sound on the other side.
    const ending = from <= 0 ? 0 : 1 - ease((time - from + 0.05) / 0.12);
    const opening = to >= seconds ? 0 : ease((time - to + 0.2) / 0.15);
    keep = Math.min(keep, Math.max(ending, opening));
  }
  return keep;
}

/** A voice's lips, from its sound alone (`samples` as voiceSamples gives them), in the shape the tab, the head and
 *  writeLine read. Its keys are on the game's 30 frames a second. */
export async function voiceClip(port: number, samples: Int16Array, name: string): Promise<LipsyncClip> {
  if (samples.length < Rate / 10) throw new LipsyncError("The voice is too short to make lips from.");
  const seconds = samples.length / Rate;
  const clip = arkitClip(await faceFromVoice(port, samples), { ...VoiceLips, name, seconds });
  // Audio2Face answers 60 frames a second, and the game keeps 30.
  const frames = Math.floor(seconds * clip.fps);
  const quiet = silences(samples);
  const keep = Array.from({ length: frames + 1 }, (_, f) => speaking(quiet, f / clip.fps, seconds));
  for (const t of clip.tracks) {
    // The game's brows rest in a pause too, at about a third of what they do in speech.
    const rest = t.part === "brow" ? 0.35 : 0;
    const values = Array.from({ length: frames + 1 }, (_, f) => +(sampleTrack(t, f / clip.fps) * (rest + (1 - rest) * keep[f]) * edges(f / clip.fps, frames / clip.fps)).toFixed(4));
    Object.assign(t, { keys: values.flatMap((v, f) => [f / clip.fps, v]), min: Math.min(0, ...values), max: Math.max(0, ...values) });
  }
  return clip;
}
