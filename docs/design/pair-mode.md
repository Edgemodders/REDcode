---
title: The pair mode
---

# The pair mode in EDGEanim

Agreed with the owner on 2026-12-18, with all four recommendations. PM1 to PM3 are built, and PM2 and PM3 passed in the game on 2026-12-18 (the owner); PM1's own test passed by EDGEweb's script on 2026-12-24. PM4 passed in the game on 2026-12-20. It turns the last section of [Paired animations](paired-animations.html) into a plan, now that the game tests have shown which files a pair needs.

**The goal:** a modder makes two people move together (a throw, a counter, a handshake) in REDcode's animation view, presses one button, and gets files a native mod can play.

**What the modder does:** open V's clip, press **Add a Person**, put the other person in place, edit both on one timeline, hold their hands together where they touch, and press **Make for Game**.

## What the game tests settled

| Found (2026-12-18, in the game) | What the pair mode does about it |
|---|---|
| A mod can add its own pair, with its own clips and no knockout | **Make for Game** writes a pair in that shape |
| A mod can keep its pairs in a file of its own, loaded ahead of time | **Make for Game** writes that file, and the sample script loads it |
| The partner is placed by one offset from V | The place set in the view is saved as that offset |
| The game loads one file for each animation set listed. One short, and it crashes | Checked before anything is saved |
| V's clip must end on the pose it began with, or the screen flashes | A warning, and **End as It Began** to fix it |
| Hands from two separate clips miss each other by about 10 cm | **Hold Together** |
| The game has separate clips for each body size | One pair, with a clip for each body it supports |

## What you see

| Part | What it does |
|---|---|
| **Add a Person** | Puts a second person in the view: V or an NPC, man, woman or big man, with a clip of their own or a standing pose |
| Placing | Drag the person over the floor and turn them. Distance, side and facing are also numbers |
| The timeline | Each person has a heading with their own tracks under it. Both run on one clock. Click a person, in the view or on the timeline, to edit them |
| **Hold Together** | Pick a hand, then the place it should stay on the other person (a hand, wrist, shoulder, neck or waist), and drag the stretch of time |
| **Eyes** | V's own view, as today, with the other person in it. This is where a throw is judged |
| **Action Camera** | One camera for the pair, as AC1 made it |
| Contact marks | A mark on the timeline for the moment of a hit or a grab, with a name. The mod's script reads it to do damage or play a sound |

## Hold Together

Today a pin keeps a hand at a fixed spot. Hold Together keeps it at a spot on the other person, which moves.

1. The leader moves as their clip says.
2. The holding arm bends so that the hand stays on the other person. Either person can hold, and both can at once (see Hold points). The hand's turn can be kept or follow too.
3. It blends in and out, like a pin.
4. When the arm cannot reach, the view says by how many centimetres and at what time. The modder moves the person closer or shortens the stretch.

**Other body sizes:** the same pair on a big man starts from the same motion by its rotations, and Hold Together then brings the hands back to the right spot. So a pair is edited once, and each body needs only a look and small fixes.

### Hold points: marked places on a body (agreed 2026-12-18)

The owner raised this on 2026-12-18: to grab or grapple, a hand needs a place on the other body to attach to, such as the arm or the shoulder. Agreed the same day; nothing is built yet but the test P7.

**What the game has** (read from its files and scripts on 2026-12-18, not tried in the game):

| Found | Where |
|---|---|
| The average man, the average woman and the big man have the same named spots: head, chest, hips, upper arms, forearms, hands, legs, feet and both sides | The slot components of `man_base.ent`, `woman_base.ent` and `man_big.ent`. V's first person body has fewer, with no forearms or sides |
| The game pins V's hands to a ledge while climbing, by arm IK | `IKTargetAddEvent` on `ikLeftArm` and `ikRightArm`, in `locomotionTransitions.swift`. Both chains are in V's `player_base.animgraph` |
| The target of that IK can be a named spot on another person, with an offset, and it can blend in and out | `IPositionProvider.CreateSlotPositionProvider(entity, slot, offset)`, `SetEntityOrientationTarget`, and the request's weights and transitions |
| NPCs have the same two arm chains. Whether they run while a workspot plays is not known | `humanoid.animgraph`, read by the REDnode session (REDnode's `docs/world.md`, Hand IK on another body) |

**The proposal:** a hold point is a name, one of the game's spots, and an offset from it with a direction for the palm: "right shoulder, top", "left wrist", "collar". REDcode comes with a set for each body, and a modder adds their own by clicking on the body in the view. A point is marked for each body size, because the surface of a big man's shoulder is further from the bone.

The same point then serves twice:

1. **In the clip:** Hold Together bends the arm to the point and writes it into the keys. This works without any game IK.
2. **In the game:** Make for Game writes the point into the sample script, which asks the game's own arm IK to keep the hand there. That would correct the last centimetres for another body size.

**Both move, and both can hold** (the owner, 2026-12-18). A ledge stays still for V's hands; another person does not. They sway, and their own hands may be on V at the same time. So:

| Case | In the clip | In the game, live |
|---|---|---|
| A hand on someone who moves | Exact. Both motions are known, so the arm is worked out on every frame against where the point is on that frame | The hand follows the point, perhaps one frame late (not known) |
| Each holds the other's shoulder, chest or neck | Exact. Bending an arm does not move the body it hangs from, so the two holds do not affect each other | The same, if both people's arms can be driven |
| Each holds the other's arm, or a handshake | The two arms affect each other, so they are worked out together in a few rounds until both hands sit. For one shared grip, one hand leads and the other follows | Likely to shake or drift: each hand would chase the other. One hand is driven, never both |

So the clip carries the holds, in both directions, and the live part is only a small correction for another body size. A hold is kept as who holds, with which hand, which point, from when to when, and the blends; a pair can have several at once, from either person.

**P7, the game test that decides the second part:** three cases with `IKTargetAddEvent`: V's hand on the shoulder of a person who moves, that person's hand on V's shoulder at the same time, and the handshake with one hand driven. **It passed on 2026-12-18** ([Hands held on another body](../testing.html#hands-held-on-another-body-p7)): the hold works inside a paired animation, in first person, for V's arm and the other person's, and for both at once. Two lessons: a point needs the palm's direction as well as its place, or the hand turns as it likes; and the offsets have to be checked against the body's surface (the shoulder's put the hand nearer the neck). The owner, the same day: the mod's own animations will be made so that the hands meet where they should, so the clip carries the hold and the live correction is an extra, off unless a mod asks for it. The questions were: does it work inside a paired animation and in first person, does the hand keep up or trail a moving spot, and does it work on an NPC's arms? If it does not, the first part stands alone.

**REDnode's IK spike, 2026-12-21** (REDnode 0.102.1, IK spike 0.1.6, in the owner's game; REDnode's `docs/world.md`, "IK spike: results"), for the live correction when a mod asks for it:
- A right hand held the other person's `LeftArm` slot (the game's hit slots; there is no left shoulder slot) within 5 to 9 cm while that person moved, through `IKTargetAddEvent.SetEntityTarget` with weightPosition 1. V held a head in first person.
- A slot is the bone's joint, inside the body, so a hand held there sits inside the arm. `SetEntityTarget`'s offset is in the slot's own frame: about 12 cm toward the holder, worked out once at the grab, puts the palm on the surface and follows the bone. So a hold point's offset (above) maps onto that offset, in the slot's frame.
- Pulling away straightens the arm; the spike lets go past 0.8 m from the holder's shoulder. 0.4 m between centres leaves the arm bent.
- Facing each other, a right hand goes straight to the other's left shoulder; to their right one it crosses the chest, and IK passes through bodies. So a hold across the body needs the clip to carry it, not the IK alone.
- Not working yet: grab points of our own. An `entSlotComponent` given at spawn answers false from `GetSlotTransform` for every slot, while the game's own `Item_Attachment_Slot` bound the same way resolves (unverified why; perhaps an index built only for components loaded from a file). Until that is solved, a live hold uses the game's own slots with an offset.

## What is saved

In the project, beside the clips:

| File | What it holds |
|---|---|
| Each person's clip | A made clip like any other, with its own record and steps |
| `<pair>.pair.json` | Who is in it, which clip each plays, who leads, the partner's place, the holds, the contact marks and the Action Camera |

**Make for Game** writes, all under the mod's own folder:

| File | What it is |
|---|---|
| The clips | One animation set for each body |
| Two workspots | V's and the partner's, checked against the rules above |
| The mod's own list of pairs (`.es`) | One entry for each pair. It replaces no file of the game (P6, passed) |
| A sample script | One call that plays a pair on a target, with the contact marks and the camera. It needs Codeware, not REDnode |

## Stages

| Stage | What | Done when |
|---|---|---|
| **PM1 Two people** | Add a Person, placing, both timelines on one clock, `<pair>.pair.json` | The test's handshake opens as a pair and saves |
| **PM2 Make for Game** | The files above and their checks | A pair made in the view plays in the game |
| **PM3 Hold Together** | Holds, the reach warning, End as It Began | The handshake's hands meet in the game |
| **PM4 Bodies and marks** | In this order (the owner, 2026-12-18): heads on the view's bodies (built), contact marks (built), the other bodies (built), the camera in the sample script (built) | One throw on an average man, a woman and a big man |

Make for Game comes before Hold Together so that every later step can be seen in the game.

Each stage ends with a test in the game.

### PM1 as built (2026-12-18)

| Part | As built |
|---|---|
| **Add a Person** | In a new **Pair** tab on a made clip. It asks who: a man, a woman or V (man or woman) standing still, with a new clip as long as this one, or a made clip of the project that is in no pair yet. The big man is there since PM4 |
| Who leads | V, when only one of them is V. **Swap Lead** turns it round, and nobody moves in the view |
| Placing | **Move** drags over the floor, **Turn** turns, **Undo** takes back the last change. The four numbers are always the second person's place from the leader, in the game's axes, as a workspot's offset is. Each change is kept at once |
| The timeline | The other person's tracks are drawn under this clip's, to read. Each person is edited in their own clip's tab: a click on the name there, **Edit** in the Pair tab or a double-click on the person opens it, seen from the same place at the same moment |
| Changes across tabs | Steps not applied yet show on the person in the other tab too, a moment after each change |
| Two lengths | The open clip's length is the clock. A shorter partner holds its last pose, and the tab says when the partner is longer |
| What is saved | `source/raw/<mod>/pairs/<pair>.pair.json`: the two clips by id, the leader first, and the place. **Take Apart** deletes only that file |

The core is in anim-core (`pairData.ts`, `pair.ts`, `check:pair`), the host half in `src/animPairs.ts`, the tab in `webview/animPair.ts`. Checked in Chrome with the game test's handshake as two made clips: at 0.93 m ahead and 0.28 m to the side the hands meet as they did in the game.

### PM2 as built (2026-12-18)

**Make for Game** is a button in the Pair tab. It takes both clips as applied, and refuses while either has changes not applied. Everything goes into the project, and then **Pack and Install** is offered.

| File | What it is |
|---|---|
| `source/archive/<mod>/pairs/<pair>/v.anims`, `other.anims` | The two clips, both under the pair's name, since the game starts them by one name |
| `v.workspot`, `other.workspot` in the same folder | Made from the game's own finisher workspots, with the pair's place and the loading handles made again and read back |
| `source/archive/<mod>/pairs/<mod>.es` | The mod's list, one entry for each pair made |
| `source/resources/r6/scripts/<Mod>/<Mod>Pairs.reds` | The script. One call, `<Mod>PairSystem.Get(game).Play(n"<pair>", target)`, answers with nothing when it started, else why not. It holds the files in memory, and checks the other person's build by the game's name for it (`ManAverage`, `WomanAverage`) |
| `<Mod>PairsTry.reds` beside it | A trial key: look at someone and press / to play the pair made last. Once deleted, it is not made again |

- V as a man and V as a woman both work from one clip, as their skeletons share their bones. The other person is on each body the pair was made for ([Bodies](#bodies-as-built-2026-12-18)).
- It warns when V's clip does not end on the pose it began in, and when the two clips differ by more than half a second.
- One of the two has to be V, as the game plays such a pair from V's side.
- The tab says when a clip or the place changed since the files were made. **Take Apart** takes the pair's game files out too.
- [Marks](#marks-as-built-2026-12-18) and the [Action Camera](#the-action-camera-in-the-script-as-built-2026-12-18) came with PM4. Not in the script: the live hand correction (P7 passed; it would be an extra for other body sizes, off by default).

### PM3 as built (2026-12-18)

| Part | As built |
|---|---|
| **Hold** | In the Pair tab, under Hold Together. Pick whose hand, pick the place on the other person, and press **Hold**: it holds from the time marker for a second. From, To, Blend and Twist are numbers; **Palm flat** off keeps the hand's own turn. Either person can hold, and several holds run at once |
| Places | Nineteen named ones on each body (shoulders, upper arms, forearms, wrists, waist, chest, belly, back, neck, palms), found on the body's own skin, so each body has its own. Or **Click on the body…** and click anywhere |
| The hand | The palm lies on the skin with the fingers running on from the arm, so the wrist bends as a wrist can |
| Where a hold lives | In the pair, not in a clip. What it asks of an arm depends on both people's motion, so it is worked out live in the view and written into both clips by **Make for Game**. Neither clip goes stale when the other is edited |
| Two arms that hold each other | Worked out in rounds until both settle |
| Out of reach | The hold says by how many centimetres and when, in the tab and again when the pair is made |
| **End as It Began** | One switch for both clips: their last 0.4 s come back to the first pose, V's camera too |
| The timeline | A bar for each hold under the other person's tracks, to read |

- A hold keeps its place as a bone, a point in that bone's axes and the way the skin faces. Marked places of the modder's own are kept with the hold; a list of them to use again is not built.
- The view's bodies had no heads, so Eyes did not show how much of V's view the other person's face fills (the owner found half a metre a little close in the game). Since the same day they have: the game's plain head for each build, skin and eyes, hung on the body by its face rig. V's own head is left out in Eyes. Ten places on a head and neck came with them.
- The core is anim-core's `pairHold.ts`, which the view and Make for Game both run; the view's side is `webview/pairBodies.ts` and `webview/animHolds.ts`.

### Marks as built (2026-12-18)

A mark is a name and a moment: **Add Mark** in the Pair tab puts one at the time marker. They show as flags on the timeline under the other person's tracks. **Make for Game** writes them into the script, which tells V each one as the move reaches it, and `end` when it is over:

```swift
import MyMod.Pairs.*

@addMethod(PlayerPuppet)
protected cb func OnMyModPair(evt: ref<MyModPairMark>) -> Bool {
  if Equals(evt.mark, n"hit") {
    // evt.pair is the move, evt.target the other person: do the damage, play the sound
  }
}
```

- The moments are asked for when the move starts and keep to slow motion as the move does.
- The trial key shows each mark on screen as it comes.
- A change of marks changes the script, so the game has to be started again for it; a change of holds or places does not.

### Bodies as built (2026-12-18)

**The big man** joins the average man, the average woman and V wherever REDcode makes a clip: New and Make in EDGEanim, the Make panel, a GLB, a game clip, Add a Person.

**Add a Body**, under **With** in the Pair tab, gives a pair the same move with someone of another build. It makes a clip for that body from the other person's clip, and brings the place, the holds, End as It Began and the marks along. The list beside it picks which body the view shows.

| Part | As built |
|---|---|
| The motion | The feet stand where they stood and the body goes where it went. The arms, legs and head point the way they pointed, and the fingers curl the same. The bone lengths, the height of the hips and the set of the back and shoulders are the new body's own |
| Holds | A hold on a named place moves to that place on the new body's skin. One marked by a click keeps its distance from the bone, so look at it. The palm is deeper on a bigger hand |
| What is shared | V's clip. A change to it is in the move with everyone. The place, holds and marks are each body's own from then on, for the small fixes |
| **Match** | When the first person's clip is applied again, the tab says which body is behind, and Match fits the new motion to it. That clip's own changes are kept and done again on top |
| **Make for Game** | Makes every body at once. A script still plays one name, and the person's build picks the clip: `ManAverage`, `WomanAverage` or `ManBig` |
| What is saved | Each body is a pair file of its own, with `of` naming the first one |

Checks: `check:pair-body` in anim-core, against the game's files. `ManBig` is in the game's own program beside the other two names, and a big man played it in the game on 2026-12-20 (the owner, B-7).

The man's and woman's clips were measured on the big man: the feet stay within 0.1 mm and the forearms point the same way exactly.

### The Action Camera in the script, as built (2026-12-18)

The [Action Camera](animation-timeline.html#the-action-camera-the-owner-2026-12-18) keyed on V's clip goes into the game with the pair. Make for Game writes its keys into the script, and the view leaves V's eyes and comes back as it does in the view's Action Camera.

| Part | As built |
|---|---|
| The camera | A camera on an empty object of the mod's own, `<mod>/pairs/camera.ent`, put at V's feet as the pair starts and taken away after it |
| Between keys | Place, aim and field of view go from key to key as in REDcode. Both fields of view are top to bottom, so the number goes over as it is (V's 80 in the settings is side to side and reads 51). The camera has no parent in its object, so the game takes its place and turn as the world's: the script works each one out from where V stood and faced at the start |
| Its clock | Time since the start, taken away before it becomes a Float: in a save with many hours the game's own clock keeps only 32 moments a second in one |
| V's body | Shown whole while the view is outside, as the game does for its own outside views |
| For a mod | `Play(pair, target, true)` keeps a pair in first person. `StopCamera()` ends the camera early and gives V their eyes back (not tried in the game yet). For ground that stands still: on a moving lift the camera stays where V was |
| With no camera keyed | The script has none of it |

It is V's clip that counts. When only the other person's clip has an Action Camera, Make for Game says so. A pair on several bodies uses the same camera for all of them.

S1 showed in the game that the view goes out and back this way with a camera that stands still. The first run of one that moves between keys (the owner, 2026-12-20) filmed from the world's origin, under the city: the place went over as V's own, and the field of view was turned into the one across. Both were measured in the running game the same day and put right. With that, the camera moving between keys passed in the game (the owner, B-5 to B-7), with an average woman and a big man.

## Not in it

- More than two people. The files allow it, but nothing needs it yet.
- The rules that pick a move in a fight. Those belong to the combat mod.
- Strikes. They are single clips ([New strike animations](../research/strike-animations.html)).

## Decisions for the owner

1. **Who leads:** V by default, with the other person following V's hands, as in the game's finishers. A switch turns it round for moves done to V. Recommended.
2. **Order:** Make for Game before Hold Together. Recommended, for the reason above.
3. **First bodies:** V as a woman and as a man, with an average man, an average woman and a big man as partners. Recommended. The heavy and massive bodies come later, if a mod needs them.
4. **Before or after EDGEanim's own extension** ([E1 to E3](edgeanim-extension.html)): the pair mode first. Recommended, because the martial arts mod waits on it, and it is built inside the animation view, which the extension leaves as it is.
