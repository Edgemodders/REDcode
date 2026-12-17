---
title: Gesture kit notes
---

# Gesture kit notes: one-hand moves on V without a workspot

A fellow modder sent us a small kit (2026-12-16) that shows how their mod plays its own first-person hand moves. These are our notes on it, kept for later. The kit itself is not in this repo. Its author allows reuse, adapting and sharing of its original code.

| Mark | Meaning |
|---|---|
| **Checked** | We read it in game 2.51's files or scripts |
| **Their finding** | They saw it in their own game. We have not tried it |

## The idea

V has a state for short hand animations, used by the game for lift buttons, a C4 charge and a knife throw. A script sends an event with a number, and the number is a row in a table that names the clip. A mod can add a row and a clip of its own.

| Piece | What it is | Status |
|---|---|---|
| `AdHocAnimationEvent` | The event: `animationIndex`, `animationDuration`, `useBothHands`, `unequipWeapon` | Checked |
| `ad_hoc_animations.csv` | The table in `base\animations\anim_motion_database`. The game has 6 rows: `gesture_01` to `gesture_04`, `gesture_01` again and `knockdown_takedown` | Checked |
| ArchiveXL's `animations:` | Adds the mod's set to V's entity, on the `root` component | Checked in ArchiveXL's source |
| `AdHocAnimationEvents` | The state's enter and exit, which a mod can wrap to know when the move really starts and ends | Checked |

**What it is good for:** a spell, a push, a wave or a button press with one hand, while the other hand keeps its weapon. With `unequipWeapon` off, the held item, its magazine and the spare ammunition were unchanged in six of their recorded moves (their finding).

**Its limits**
- Only one at a time: a new request waits or is refused until the last one ends.
- It does no damage. The mod decides what the move hits.
- The table is one file. Two mods that each add a row replace each other's, and a row number can mean another mod's clip.
- Their writer covers the left arm only.

Compare [New strike animations](strike-animations.html), which needs no shared table.

## Starting a move and timing its hit

Their script is a good pattern for any move that a button starts:

1. **Check that V's hands are free** before asking: the upper body state, the weapon states, and no melee, takedown, consumable, gadget, scanner or left-hand use. These are all in the player state blackboard.
2. **Asking is not starting.** Spend nothing and hit nothing until the state's `OnEnter` runs with your own number and length.
3. **Start the clock at `OnEnter`,** not at the key press. The hit's moment is a time after the start. It is a timer, not an event in the clip.
4. **Give each request its own object.** A late timer then cannot trigger a newer move.
5. **A cancelled move sends no hit.** If the state ends before the hit's moment, drop it.
6. **Never force the game's state off** when it seems stuck. Find out why.

Two clocks are in use: the delay system and engine time. They can differ in slow motion or while paused (their finding).

## Writing an arm clip for V

| Rule | Why | Status |
|---|---|---|
| Use V's own skeleton, not the NPC one | NPC clips do not play on V | Checked earlier by us |
| Write the hand's target and the elbow's direction too (`Torso_World_LeftArm_Hand_IK_JNT`, `Torso_World_LeftArm_PoleVector_JNT`) | Without them a set loaded, but the arm never showed | Their finding. Ours: the game's clips move these bones, and anim-core writes them for all of V's 81 control bones |
| Place them from the finished arm, relative to `Spine3`, in every frame | So the hand goes where the pose says | Their method |
| Keep a bend in the elbow on the first frame | A straight arm gives no elbow direction | Their finding |
| Write the bones in rising order | With two thumb bones out of order, the hand showed as a fist | Their finding |
| End the clip on the pose the game returns to | Ending at the hit makes the return snap | Their advice |
| V's skeleton has 152 joints and 23 tracks | The writer stops if these differ | Their number |

**To count the hit's time from a frame:** (hit frame - first frame) / frames a second. Frame 10 of a clip that starts on frame 1, at 30 a second, is 0.3 s.

## Finding a fault

Work from the first missing sign, not from the picture:

| Sign | Look at |
|---|---|
| No "asked" line | The key, the focus, the script's compile log |
| "Busy" | Which of the hand checks said no |
| Asked, never started | The number, other mods that wrap the same functions |
| Started, but no arm or a wrong pose | Which table won, the clip's name, V's body, ArchiveXL's log, and the arm's control bones |
| Right pose, wrong time | Frame numbers, the rate, the clip's real length |

"Started" only says the state began. It does not say that the right clip was found or that the arm was seen.

## What it says about our tools

| Their words | Now |
|---|---|
| In REDcode 0.10.17, **Add a Clip from GLB** offers only the NPC skeletons | It offers V (man) and V (woman) since 0.10.18 |
| An ordinary import gave a set that loaded but showed no arm | REDcode writes V's control bones for clips it makes. An `.anims.glb` re-imported by hand keeps whatever the file holds |

## Ideas worth taking

- **A gesture as a kind of clip** in EDGEanim: one arm, with the hit's moment marked, saved with the numbers a script needs.
- **The hit's moment on the timeline**, written into the clip's record and the sample script.
- **A shared table keeper**, if we ever use the gesture table: one tool that gathers every mod's rows. The same clash happens with other game tables.
