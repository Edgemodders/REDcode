---
title: Import an FBX
---

# Import an FBX in EDGEanim

Draft for the owner, 2026-12-20. Asked for by the owner the same day, to be built after the next release (REDcode 0.10.20 with EDGEanim 0.1.0). Nothing here is built but the probe.

**The goal:** a modder has an animation made for Unreal, as an `.fbx`. They press Import, pick the file, and it plays on V or an NPC. With two files of one recording, they get two people moving together.

## What the probe settled

The probe is `tools/probes/fbx-import`, on two real files: two actors of one recorded fight, on Unreal's Quinn skeleton.

| Question | Answer |
|---|---|
| Can it be read without Blender? | Yes. three.js, which REDcode already ships, has an FBX reader. On both files it gives the same place as Blender for every bone at every frame, in under a second |
| Does the motion survive on the game's people? | Yes. Poses and spacing match a render of the original. A foot was out of reach by 4.5 cm at worst |
| Do two actors stay together? | Yes, when both files share one space, as these do. Their places come from the files |
| What does not come out well? | What is wrong in the recording: feet that slide, bodies that pass into each other |
| Does it play in the game? | Not tried |

## What a modder sees

The button in **Create** that imports a GLB today takes both kinds: **Import an Animation...**, for `.glb` and `.fbx`.

1. Pick one file, or two that belong together.
2. Say who each is for: V, or an NPC's body. With two files, the first is V unless changed.
3. The animation opens. With two files, both people are in the view and the **Pair** tab is open.

| In the file | What happens |
|---|---|
| Unreal's skeleton (UE4's or UE5's mannequin) | Moved onto the game's people, as in the probe |
| The game's own skeleton (exported from Blender, say) | Taken as it is, as a GLB is today |
| Any other skeleton | Refused, with a message that names the skeletons it can read |
| Several animations in one file | It asks which |
| No animation | Refused, with a message that says so |

**The space between two people.** They start where the recording has them. **Move**, **Turn** and the number boxes in the Pair tab change it, as for any pair. It is one place for the whole clip, so moving someone closer at the start moves them closer all the way through.

**From a prompt.** An assistant can do the same with a new tool in redcode-mcp, `anim_import`.

## How it is put together

| Part | Where | What it does |
|---|---|---|
| The reader | `packages/anim-core` | FBX to plain numbers: every bone's place and turn, at rest and at each frame. Uses three.js's reader, kept in a file of its own that loads only when an FBX is picked |
| The move onto the game's people | `packages/anim-core` | The probe's `retarget.mjs`, tidied. A table for each skeleton says which bone is which |
| The button | `extensions/edgeanim` | The file picker, the questions, then the same path as a GLB: a clip on the Desk, or two clips and a pair |
| The tool | `packages/redcode-mcp` | `anim_import` |

It needs no new REDbridge and changes nothing in REDcode's editor.

Still to check while building: the rest pose as three.js gives it (only the moving frames were compared), the motion of an FBX on the game's own skeleton, and a file made for UE4's mannequin.

## Stages

| Stage | What | Done when |
|---|---|---|
| **F1** | The reader and the move in anim-core, with a check that makes its own small FBX | The fight comes out the same as from the probe |
| **F2** | The button, one file or two | A modder imports the fight by hand and sees it play |
| **F3** | In the game | The fight plays through **Make for Game** |
| **F4** | `anim_import` | An assistant does F2 from a prompt |
| **Later** | Mixamo's skeleton, then others modders ask for | |

F3 comes before F4 because a problem seen in the game can change the move itself.

## Not in this plan

- **Feet that slide.** The timeline's **Pin** holds a foot by hand today. Doing it by itself for a whole clip is a piece of work of its own, useful for every clip and not only these.
- **The snap at the end.** A pair that travels puts V back at the start when it ends in the game. **End as It Began** in the Pair tab helps a short move; a long one needs V moved by the script, which is its own game test.
- **Faces, cloth and the model in the file.** Only the body's motion is read.

## Decisions

| # | Question | Recommendation |
|---|---|---|
| 1 | One button for both kinds, or a second button for FBX? | **One.** A modder has a file and wants it in; the file says which kind it is |
| 2 | Two files at once make a pair? | **Yes.** It is the case that started this |
| 3 | Which skeletons first? | **Unreal's and the game's own.** Unreal's is tested; the game's own came through by way of Blender, and three.js finds its bones, but its motion was not compared. Mixamo's next, once there is a file to test with |
| 4 | Blender as a fallback for a file three.js cannot read? | **No, not at first.** Say what went wrong and suggest exporting a GLB from Blender. Add it if modders run into it |
