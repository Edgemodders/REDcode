// Hand poses from the game's own clips (REDcode's docs/design/animation-timeline.md, Hand poses, TL10; the
// Animation Editor's AE4). Only references ship: a set, a clip and a moment per pose, body and hand. The hand's
// turns are read from the modder's own game when a pose is used, as the rule on game data asks.
//
// Found by tools/probes/hand-poses/probe.mjs (2026-12-02): the photo mode sets hold the game's preset hands, the
// same turns in the man's and the woman's sets. The fist is one preset (the middle joints about 66 degrees, the
// tips 67, the thumb's base 44); the game has no clean pointing hand. The phone grip is the crowd's phone clip with
// the phone out.

import { exportGame, rigFor, type Bridge, type Rig } from "./game";
import { clipOf } from "./glb";
import { framesOf } from "./edit";

export type HandSide = "Left" | "Right";
export type HandPoseId = "fist" | "relaxed" | "open" | "phone";
export type HandBody = "man" | "woman";

/** Where a pose is in the game: a clip of a set, at a moment in seconds. */
export interface HandPoseRef {
  set: string;
  clip: string;
  at: number;
}

const BS = "\\";
const photo = (body: HandBody, kind: "idle" | "action") =>
  ["base", "animations", "ui", "photomode", `photomode__${body === "man" ? "male" : "female"}__${kind}.anims`].join(BS);
const crowd = (body: HandBody) => {
  const who = body === "man" ? "male" : "female";
  return ["base", "animations", "npc", "generic_characters", `${who}_average`, "interactive_scene", `generic_${who}_average__stand__2h_on_sides__01.anims`].join(BS);
};

export interface HandPose {
  id: HandPoseId;
  label: string;
  /** The pose for a body and hand, or undefined when the game has none for that hand. */
  ref(body: HandBody, side: HandSide): HandPoseRef | undefined;
}

export const HandPoses: HandPose[] = [
  // action_hook_punch holds both hands as fists, the game's fist preset.
  { id: "fist", label: "Fist", ref: (body) => ({ set: photo(body, "action"), clip: "action_hook_punch", at: 0 }) },
  // Fingers curled more from the index to the pinky, the thumb resting.
  { id: "relaxed", label: "Relaxed", ref: (body, side) => (side === "Right" ? { set: photo(body, "idle"), clip: "idle_posing_02", at: 0 } : { set: photo(body, "action"), clip: "action__handgun", at: 0 }) },
  { id: "open", label: "Open", ref: (body, side) => (side === "Right" ? { set: photo(body, "idle"), clip: "idle_cigarette_03", at: 0 } : { set: photo(body, "idle"), clip: "idle_stand_01", at: 0 }) },
  // The crowd's phone clip at 13 s, the phone out since 4.1 s (phone_on at frame 124): the right hand only.
  { id: "phone", label: "Phone grip", ref: (body, side) => (side === "Right" ? { set: crowd(body), clip: "stand__2h_on_sides__01__wait_long__01", at: 13 } : undefined) },
];

export const handPose = (id: string) => HandPoses.find((p) => p.id === id);

const Fingers = ["Thumb", "Index", "Middle", "Ring", "Pinky"];

/**
 * A hand's bones on a rig, by name: the five InHand bones (the thumb's base among them) and every finger joint, 19 on
 * man_base and woman_base and V's skeletons; with the wrist (`<side>Hand`) first when asked.
 */
export function handBones(names: string[], side: HandSide, wrist = false): string[] {
  const has = new Set(names);
  const out = wrist && has.has(`${side}Hand`) ? [`${side}Hand`] : [];
  for (const f of Fingers) {
    for (const n of [`${side}InHand${f}`, `${side}Hand${f}1`, `${side}Hand${f}2`, `${side}Hand${f}3`]) if (has.has(n)) out.push(n);
  }
  return out;
}

/** The body whose poses suit a rig: the woman's for woman_base and V's female skeleton, else the man's. */
export function handBodyOf(rig: Rig | string | undefined): HandBody {
  const r = typeof rig === "string" ? rigFor(rig) : rig;
  const id = r?.madeOn ?? r?.id ?? (typeof rig === "string" ? rig.toLowerCase() : "");
  return /woman/.test(id) ? "woman" : "man";
}

/**
 * A pose's turns on a hand, read from the game through REDbridge (the set exported once into cacheDir): each bone's
 * local rotation [x, y, z, w] at the pose's moment, the wrist's included, for the caller to take or leave out.
 */
export async function readHandPose(bridge: Bridge, cacheDir: string, id: HandPoseId, body: HandBody, side: HandSide): Promise<{ ref: HandPoseRef; bones: Record<string, number[]> }> {
  const pose = handPose(id);
  if (!pose) throw new Error(`No hand pose ${id}`);
  const ref = pose.ref(body, side);
  if (!ref) throw new Error(`The game has no ${pose.label.toLowerCase()} for the ${side.toLowerCase()} hand`);
  const file = await exportGame(bridge, cacheDir, ref.set, ".anims.glb", {}, "anims");
  const f = framesOf(clipOf(file, ref.clip));
  const i = Math.max(0, Math.min(f.count - 1, Math.round(ref.at * f.fps)));
  const bones: Record<string, number[]> = {};
  for (const b of handBones([...f.rot.keys()], side, true)) bones[b] = [...f.rot.get(b)![i]];
  if (Object.keys(bones).length < 10) throw new Error(`${ref.clip} has no ${side.toLowerCase()} hand to read`);
  return { ref, bones };
}
