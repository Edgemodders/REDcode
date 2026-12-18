// Animations for the animation view (docs/design/animation.md, A1 and A2): an .anims exported to a .glb
// in REDcode's cache through REDbridge's project.export, with the rig as a skin and each animation as a
// glTF clip. Those files are large (233 MB and 1,246 clips for the largest in game 2.5), so the page
// never gets one whole: it gets the skeleton and the list, then one clip at a time, cut out here. A2
// adds the body the clips play on (a base body, or an entity's meshes) and root motion, through
// REDbridge 0.13.0's export options. No VS Code imports.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import type { BridgeClient } from "./bridgeClient";
import { cachedExport, type ExportSource } from "./exportCache";
import type { EntityExport } from "./types";

interface GlbAccessor {
  bufferView?: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
  max?: number[];
  min?: number[];
}

interface GlbBufferView {
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
}

interface GlbSampler {
  input: number;
  output: number;
  interpolation?: string;
}

interface GlbAnimation {
  name?: string;
  channels: { sampler: number; target: { node?: number; path: string } }[];
  samplers: GlbSampler[];
}

interface GlbJson {
  asset: unknown;
  scene?: number;
  scenes?: unknown[];
  nodes?: unknown[];
  skins?: { joints: number[]; skeleton?: number; name?: string }[];
  animations?: GlbAnimation[];
  accessors?: GlbAccessor[];
  bufferViews?: GlbBufferView[];
}

/** An animation as the list shows it. */
export interface AnimClipInfo {
  name: string;
  /** Seconds. */
  duration: number;
  /**
   * The most keys any track has. The export thins tracks (87 keys for 106 frames in the game's Trauma
   * Team clips), so this is a lower bound: the view takes numFrames from the file, as animFrames reads it.
   */
  frames: number;
  /** The file gives the clip root motion: it carries the whole rig through the scene. */
  rootMotion?: boolean;
}

/** An exported .anims .glb, read once: its JSON, and where its binary chunk starts in the file. */
export interface AnimsGlb {
  file: string;
  json: GlbJson;
  binOffset: number;
}

const ComponentBytes: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TypeCount: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const JsonChunk = 0x4e4f534a;
const BinChunk = 0x004e4942;

/**
 * The .glb for an .anims: WolvenKit writes <name>.anims.glb, again only when the source is newer. With
 * rootMotion, the root motion is on the Root node's channels (REDbridge 0.13.0); without it, Root holds
 * one key at the origin, so the rig plays in place.
 */
export async function animsGlbFor(bridge: BridgeClient, cacheRoot: string, source: ExportSource, rootMotion = false): Promise<{ glb: string; cached: boolean }> {
  const r = rootMotion
    ? // "rootmotion-s": REDbridge 0.17.0 writes spline root motion in seconds; older exports kept fractions of
      // the clip (WolvenKit issue 3304), so they are not reused.
      await cachedExport(bridge, cacheRoot, source, ".anims.glb", { rootMotion: true }, "glTF", "rootmotion-s")
    : // "b17": REDbridge 0.17.0 exports SIMD clips with sync joints right (REDbridge #20); older exports of
      // them collapsed the skeleton, so they are not reused.
      await cachedExport(bridge, cacheRoot, source, ".anims.glb", {}, "glTF", "b17");
  return { glb: r.file, cached: r.cached };
}

// ---- A2: a body on the rig ---------------------------------------------------------------------

const BS = "\\";
const gamePathOf = (...parts: string[]) => parts.join(BS);
const ManBase = gamePathOf("base", "characters", "base_entities", "man_base");
const WomanBase = gamePathOf("base", "characters", "base_entities", "woman_base");
const ManBig = gamePathOf("base", "characters", "base_entities", "man_big");
const Bodies = gamePathOf("base", "characters", "common", "base_bodies");
const Player = gamePathOf("base", "characters", "entities", "player");
const PlayerBodies = gamePathOf("base", "characters", "common", "player_base_bodies");

/** A base body for a rig: its mesh, and the rigs its skin is joined from. */
export interface BaseBody {
  mesh: string;
  /** More meshes on the same rigs, drawn with it: V's arms, a mesh of their own beside the torso and legs. */
  parts?: string[];
  /** Its head's meshes, which need the rig that has the face joints too. */
  head?: { meshes: string[]; rig: string };
  rigs: string[];
  label: string;
}

/**
 * The base body worn by a man's or a woman's base rig, or undefined for any other rig (a vehicle's, a
 * prop's), which keeps its bones alone. The body needs its deformations rig, which has its muscle and
 * twist bones; the base rig adds the six the clips drive that the deformations rig lacks (eyes, weapons,
 * Trajectory, reference_joint). Checked on game 2.5 with REDbridge 0.13.0: 71 of 71 animated bones for a
 * man's and a woman's clips.
 */
export function baseBodyFor(rig: string): BaseBody | undefined {
  const body = bodyFor(rig);
  return body && { ...body, ...(BaseHeads[body.build] ? { head: headOf(body.build) } : {}) };
}

/**
 * The game's plain heads, one for each build, skin and eyes, and the rig that has their face joints: so V's view shows how
 * much of it another person's face fills (the owner, 2026-12-18), and a hand can be held on a head. The face joints all
 * hang from Head, by face_root_JNT.
 */
const BaseHeads: Record<string, { files: string[]; rig: string[] }> = {
  ma: { files: ["h0_000_ma_c__basehead", "he_000_ma_c__basehead"], rig: ["ma", "h0_000_ma_c__basehead", "h0_000_ma_c__basehead_skeleton.rig"] },
  wa: { files: ["h0_000_wa__basehead", "he_000_wa__basehead"], rig: ["wa", "h0_000_wa_c__basehead", "h0_000_wa_c__basehead_skeleton.rig"] },
  mb: { files: ["h0_000_mb_c__basehead", "he_000_mb_c__basehead"], rig: ["mb", "h0_000_mb_c__basehead", "h0_000_mb_c__basehead_skeleton.rig"] },
  pma: { files: ["h0_000_pma_c__basehead", "he_000_pma_c__basehead"], rig: ["player_base_heads", "player_man_average", "h0_000_pma_c__basehead", "h0_000_pma_c__basehead_skeleton.rig"] },
  pwa: { files: ["h0_000_pwa_c__basehead", "he_000_pwa_c__basehead"], rig: ["pwa", "h0_000_pwa_c__basehead", "h0_000_pwa_c__basehead_skeleton.rig"] },
};
const headOf = (build: string): { meshes: string[]; rig: string } => {
  const heads = gamePathOf("base", "characters", "head");
  return { meshes: BaseHeads[build].files.map((f) => gamePathOf(heads, build, `h0_000_${build}_c__basehead`, `${f}.mesh`)), rig: gamePathOf(heads, ...BaseHeads[build].rig) };
};

function bodyFor(rig: string): (BaseBody & { build: string }) | undefined {
  const r = rig.toLowerCase();
  if (r === gamePathOf(ManBase, "man_base.rig")) {
    return { mesh: gamePathOf(Bodies, "man_average", "t0_000_ma_base__full.mesh"), rigs: [rig, gamePathOf(ManBase, "deformations_rigs", "man_base_deformations.rig")], label: "Base male body", build: "ma" };
  }
  if (r === gamePathOf(WomanBase, "woman_base.rig")) {
    return { mesh: gamePathOf(Bodies, "woman_average", "t0_000_wa_base__full.mesh"), rigs: [rig, gamePathOf(WomanBase, "deformations_rigs", "woman_base_deformations.rig")], label: "Base female body", build: "wa" };
  }
  if (r === gamePathOf(ManBig, "man_big.rig")) {
    return { mesh: gamePathOf(Bodies, "man_big", "t0_000_mb_base__full.mesh"), rigs: [rig, gamePathOf(ManBig, "deformations_rigs", "man_big_deformations.rig")], label: "Base big male body", build: "mb" };
  }
  // V's skeletons (Probe E, 2026-11-29): V's bodies skin to the NPC deformations rigs beside them (268 joints).
  // V's arms are meshes of their own, the left and the right as the game's a0_000_p*a_base__full.ent has them: the
  // torso and legs alone left the view armless (the owner, 2026-12-01).
  if (r === gamePathOf(Player, "player_man_skeleton.rig")) {
    return {
      mesh: gamePathOf(PlayerBodies, "player_man_average", "t0_000_pma_base__full.mesh"),
      parts: ["l", "r"].map((s) => gamePathOf(PlayerBodies, "player_man_average", "arms_hq", `a0_000_pma_base_hq__${s}.mesh`)),
      rigs: [rig, gamePathOf(ManBase, "deformations_rigs", "man_base_deformations.rig")],
      label: "V's male body",
      build: "pma",
    };
  }
  if (r === gamePathOf(Player, "player_woman_skeleton.rig")) {
    return {
      mesh: gamePathOf(PlayerBodies, "player_female_average", "t0_000_pwa_base__full.mesh"),
      parts: ["l", "r"].map((s) => gamePathOf(PlayerBodies, "player_female_average", "arms_hq", `a0_000_pwa_base_hq__${s}.mesh`)),
      rigs: [rig, gamePathOf(WomanBase, "deformations_rigs", "woman_base_deformations.rig")],
      label: "V's female body",
      build: "pwa",
    };
  }
  return undefined;
}

/** A body as the animation view gets it: the .glb, and what it is. */
export interface BodyGlb {
  glb: string;
  cached: boolean;
  label: string;
  /** What was put on the skeleton or left out, for an entity; empty for a base body. */
  notes: string[];
  /** The .glb of each of the base body's parts. */
  parts?: string[];
}

/** A body as the page gets it: the .glb and its parts' in base64. */
export function bodyPayload(body: BodyGlb): { data: string; label: string; notes: string[]; parts?: string[] } {
  const read = (file: string) => fs.readFileSync(file).toString("base64");
  return { data: read(body.glb), label: body.label, notes: body.notes, ...(body.parts?.length ? { parts: body.parts.map(read) } : {}) };
}

/** A base body skinned on its rigs, without materials (one character with them writes about 940 files). */
export async function baseBodyGlb(bridge: BridgeClient, cacheRoot: string, body: BaseBody): Promise<BodyGlb> {
  const r = await cachedExport(bridge, cacheRoot, { gamePath: body.mesh }, ".glb", { rigs: body.rigs, meshMaterials: false }, "glTF", "rigged");
  const parts: string[] = [];
  const notes: string[] = [];
  let cached = r.cached;
  const pieces = [...(body.parts ?? []).map((mesh) => ({ mesh, rigs: body.rigs, variant: "rigged" })), ...(body.head?.meshes ?? []).map((mesh) => ({ mesh, rigs: [...body.rigs, body.head!.rig], variant: "rigged-head" }))];
  for (const { mesh: part, rigs, variant } of pieces) {
    try {
      const p = await cachedExport(bridge, cacheRoot, { gamePath: part }, ".glb", { rigs, meshMaterials: false }, "glTF", variant);
      parts.push(p.file);
      cached &&= p.cached;
    } catch (err) {
      notes.push(`Left out ${part.split("\\").pop()}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { glb: r.file, cached, label: body.label, notes, ...(parts.length ? { parts } : {}) };
}

/**
 * An entity in one appearance, every mesh on one skeleton, without materials. The bridge's account of
 * what went in is kept beside the .glb, since a cached export does not ask the bridge again.
 */
export async function entityBodyGlb(bridge: BridgeClient, cacheRoot: string, source: ExportSource, appearance = "default"): Promise<BodyGlb> {
  const variant = `app-${crypto.createHash("sha1").update(appearance.toLowerCase()).digest("hex").slice(0, 10)}`;
  const r = await cachedExport(bridge, cacheRoot, source, ".ent.glb", { appearance, meshMaterials: false }, "glTF", variant);
  const side = `${r.file}.entity.json`;
  let entity: EntityExport | undefined;
  if (r.result?.entity) {
    entity = r.result.entity;
    fs.writeFileSync(side, JSON.stringify(entity));
  } else {
    try {
      entity = JSON.parse(fs.readFileSync(side, "utf8")) as EntityExport;
    } catch {
      // an export from before the account was kept
    }
  }
  const name = (source.gamePath ?? source.file ?? "").split(/[\\/]/).pop() ?? "";
  const notes: string[] = [];
  if (entity) {
    notes.push(`${entity.meshes.length.toLocaleString()} meshes on ${entity.joints.toLocaleString()} joints`);
    for (const x of entity.leftOut ?? []) notes.push(`Left out ${x.component ?? x.mesh ?? "a component"}${x.why ? `: ${x.why}` : ""}`);
  }
  return { glb: r.file, cached: r.cached, label: `${name}, ${entity?.appearance ?? appearance}`, notes };
}

/** Reads a .glb's JSON and finds its binary chunk, without reading the binary. */
export function readAnimsGlb(file: string): AnimsGlb {
  const fd = fs.openSync(file, "r");
  try {
    const head = Buffer.alloc(20);
    fs.readSync(fd, head, 0, 20, 0);
    if (head.toString("latin1", 0, 4) !== "glTF") throw new Error(`${file} is not a .glb`);
    if (head.readUInt32LE(16) !== JsonChunk) throw new Error(`${file}: its first chunk is not JSON`);
    const jsonLength = head.readUInt32LE(12);
    const text = Buffer.alloc(jsonLength);
    fs.readSync(fd, text, 0, jsonLength, 20);
    const json = JSON.parse(text.toString("utf8")) as GlbJson;
    let binOffset = -1;
    const next = 20 + jsonLength;
    if (next + 8 <= fs.fstatSync(fd).size) {
      const bin = Buffer.alloc(8);
      fs.readSync(fd, bin, 0, 8, next);
      if (bin.readUInt32LE(4) === BinChunk) binOffset = next + 8;
    }
    return { file, json, binOffset };
  } finally {
    fs.closeSync(fd);
  }
}

/** The file's animations, in their order: the index is what animsClip takes. */
export function animsList(glb: AnimsGlb): AnimClipInfo[] {
  const accessors = glb.json.accessors ?? [];
  return (glb.json.animations ?? []).map((a, i) => {
    let duration = 0;
    let frames = 0;
    for (const s of a.samplers) {
      const input = accessors[s.input];
      if (!input) continue;
      duration = Math.max(duration, input.max?.[0] ?? 0);
      frames = Math.max(frames, input.count);
    }
    return { name: a.name ?? `Animation ${i}`, duration, frames };
  });
}

/** A .glb from JSON and an optional binary chunk, each padded to four bytes as the format wants. */
function writeGlb(json: unknown, bin?: Buffer): Buffer {
  const text = Buffer.from(JSON.stringify(json), "utf8");
  const jsonPad = (4 - (text.length % 4)) % 4;
  const jsonLength = text.length + jsonPad;
  const binPad = bin ? (4 - (bin.length % 4)) % 4 : 0;
  const binLength = bin ? bin.length + binPad : 0;
  const total = 12 + 8 + jsonLength + (bin ? 8 + binLength : 0);
  const out = Buffer.alloc(total);
  out.write("glTF", 0, "latin1");
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(total, 8);
  out.writeUInt32LE(jsonLength, 12);
  out.writeUInt32LE(JsonChunk, 16);
  text.copy(out, 20);
  out.fill(0x20, 20 + text.length, 20 + jsonLength);
  if (bin) {
    const at = 20 + jsonLength;
    out.writeUInt32LE(binLength, at);
    out.writeUInt32LE(BinChunk, at + 4);
    bin.copy(out, at + 8);
  }
  return out;
}

/** The skeleton alone: the nodes, and the skin that marks them as bones. No animations and no binary. */
export function animsSkeleton(glb: AnimsGlb): Buffer {
  const { asset, scene, scenes, nodes, skins } = glb.json;
  return writeGlb({ asset, scene, scenes, nodes, skins: (skins ?? []).map((s) => ({ joints: s.joints, ...(s.skeleton !== undefined ? { skeleton: s.skeleton } : {}) })) });
}

/** One animation as its own .glb: the same nodes, and only that animation's keys. */
export function animsClip(glb: AnimsGlb, index: number): Buffer {
  const animation = glb.json.animations?.[index];
  if (!animation) throw new Error(`No animation ${index} in ${glb.file}`);
  if (glb.binOffset < 0) throw new Error(`${glb.file} has no binary chunk`);
  const accessors = glb.json.accessors ?? [];
  const views = glb.json.bufferViews ?? [];
  const newAccessors: GlbAccessor[] = [];
  const newViews: GlbBufferView[] = [];
  const parts: Buffer[] = [];
  let length = 0;
  const seen = new Map<number, number>();
  const fd = fs.openSync(glb.file, "r");
  try {
    const take = (old: number): number => {
      const known = seen.get(old);
      if (known !== undefined) return known;
      const accessor = accessors[old];
      const view = accessor?.bufferView !== undefined ? views[accessor.bufferView] : undefined;
      if (!accessor || !view) throw new Error(`${glb.file}: accessor ${old} has no data`);
      // Only this accessor's own bytes: several may share one large buffer view.
      const element = (ComponentBytes[accessor.componentType] ?? 0) * (TypeCount[accessor.type] ?? 0);
      if (!element) throw new Error(`${glb.file}: accessor ${old} has an unknown type`);
      const stride = view.byteStride ?? element;
      const bytes = stride * (accessor.count - 1) + element;
      const data = Buffer.alloc(bytes);
      fs.readSync(fd, data, 0, bytes, glb.binOffset + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0));
      const pad = (4 - (length % 4)) % 4;
      if (pad) {
        parts.push(Buffer.alloc(pad));
        length += pad;
      }
      const at = newAccessors.length;
      newViews.push({ byteOffset: length, byteLength: bytes, ...(view.byteStride ? { byteStride: view.byteStride } : {}) });
      newAccessors.push({ ...accessor, bufferView: at, byteOffset: 0 });
      parts.push(data);
      length += bytes;
      seen.set(old, at);
      return at;
    };
    const samplers = animation.samplers.map((s) => ({ ...s, input: take(s.input), output: take(s.output) }));
    const bin = Buffer.concat(parts, length);
    const { asset, scene, scenes, nodes } = glb.json;
    return writeGlb(
      {
        asset,
        scene,
        scenes,
        nodes,
        animations: [{ ...animation, samplers }],
        accessors: newAccessors,
        bufferViews: newViews.map((v) => ({ buffer: 0, ...v })),
        buffers: [{ byteLength: bin.length }],
      },
      bin,
    );
  } finally {
    fs.closeSync(fd);
  }
}
