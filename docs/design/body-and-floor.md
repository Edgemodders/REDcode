---
title: Her own body and the floor
---

# Her own body and the floor

Draft 0.1 for the owner, 2026-12-21. Nothing is built. It answers five questions a modder asked about EDGEanim on 2026-12-21, for fights and scenes where V is hurt or down:

1. Can V end lying on the ground and stay there?
2. Does a pair work on a hostile NPC in the middle of a fight, and can V be the one moved?
3. Does a 95-second imported clip work?
4. Can V's hand stay on her own body, such as holding a wound while she moves?
5. Can hands, hips and head be kept from floating above or sinking into the ground?

Today's answers, from the code and the tests on record:

| Question | Today |
|---|---|
| 1. End lying down | The clip can (End as It Began is a switch, and Make for Game only warns), but the game takes V back to standing when the pair ends. Freeze holds V's last pose in a workspot; inside a pair, untested |
| 2. A fight | Untested: every pair test ran out of combat. V can be the one thrown: one clip must be V's, but who moves whom is only what the clips show |
| 3. 95 seconds | Only Create's **New** stops at 60 s. Imports have no limit in the code; one that long is untested in the editor and in the game |
| 4. A hand on her own body | Not built: Hold Together aims only at the other person, and Pin keeps a limb still in the world |
| 5. The floor | Only the feet: their contacts are found and offered a Pin. Nothing else is kept on the floor |

Two of these are things to build (4 and 5). Three are questions only the game can answer (1, 2, 3), and their answers decide whether anything more needs building.

## What to build

### B1 Hold on her own body

A hand held on a place on the same body, for as long as the modder says, while the body moves: a hand pressed to a wound in the side, a hand on her own knee as she gets up, both hands on her head.

- **Where:** a new edit step, **Hold**, in the Edit tab and on the timeline, for any clip, a pair's or one alone. In a pair, Hold Together keeps doing the other person; Hold is the same body.
- **Places:** the hold points the pair mode has (shoulders, upper arms, head), and new ones for a body's own reach: the belly, each side under the ribs, the chest, each hip, each thigh, each knee. Each is a bone, a spot on it and the way out of the body, as `HoldPoint` is.
- **How:** the same two-bone solver as Hold Together, run every frame with the place's position on this frame of the same clip, the palm on the surface (a few centimetres out along the point's direction), Palm flat and Twist as there, blends in and out.
- **What it says:** a hand that cannot reach (the place is behind the back, or the arm is too short for it on this frame) is reported with the time, as Hold Together reports one that stays short.
- **In the game:** the hold is baked into the clip when it is applied, so the game plays it as any clip. No live correction (the game's arm IK works on another body; on V's own, untested and not needed while the clip carries it).

### B2 The floor

Hands, knees, elbows, hips and head kept on the floor where they touch it, and never under it.

- **The floor:** the clip's ground: height 0 of the clip, where its feet stand, with an offset for a clip made on a step or a slope.
- **B2a A report first:** the Edit tab's Feet section grows into **Floor**: for each joint, the stretches where it is under the floor by more than 1 cm, and those where it rests near it (within 3 cm, barely moving) but floats. Nothing is changed. It shows the size of the problem in real clips before any fix is chosen.
- **B2b Keep above the floor:** a step, **Floor**, over a stretch of time, with the joints it minds:
  - **Hands, feet, knees, elbows:** bent onto the floor by the limb's own joints, as Pin does, when they would go under it.
  - **Hips and head:** they have no limb to bend, so the whole body is lifted by the least that brings the lowest minded joint onto the floor (recommended), with the limbs already on the floor kept there. Bending the spine instead is harder and can come later if lifting looks wrong.
  - **Resting:** a minded joint within 3 cm of the floor and barely moving is put on it, so a lying body neither floats nor sinks.

## What to try in the game

Short tests, in the test project PairGame, each with its own archive named in its steps and taken out at the end.

| Test | What it answers | How |
|---|---|---|
| T1 Down and staying down | Question 1 | A pair whose V clip ends lying down with a **Freeze**: does the game hold V there until the pair ends, and what happens then? Then the same with the mod's script putting V in the game's downed state at the end (to be found in the game's scripts first) |
| T2 In a fight | Question 2 | A pair started on a hostile NPC who is fighting V: does it start, does the NPC stay in it, and does the fight go on after? Also a pair where V is the one thrown |
| T3 A long clip | Question 3 | A 95-second clip imported, edited (one Move, one Hold), applied and played on V in the game |

T1 decides whether staying down needs a feature (a "stay down" end in Make for Game) or only a line in the docs. T2 is also the planned test "three pairs in a row" from [Paired animations](paired-animations.html), done in a fight.

## Order (recommended)

1. **T3**, then **T1**: cheap, and T1 may change what is built.
2. **B1**, Hold on her own body: the most asked for, and it reuses Hold Together's solver.
3. **B2a**, the floor report, then **B2b** on what it shows.
4. **T2** with the martial arts mod's own script, as the fight it is for.

## For the owner to decide

1. **B1 for every clip, not only pairs.** Recommended: yes, a wound is held in a clip of one person as often as in a pair.
2. **The floor is the clip's height 0, with an offset.** Recommended: yes. Reading the real ground of a place in the game is the game's business, not the clip's.
3. **Hips and head under the floor: lift the whole body.** Recommended: lift first, as it is simple and never breaks a pose; bend the spine only if lifting looks wrong in real clips.
4. **Staying down: test before building.** Recommended: run T1 first, and build a "stay down" end only if the Freeze does not hold V in a pair.
