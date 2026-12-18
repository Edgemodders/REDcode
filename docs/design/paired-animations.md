---
title: Paired animations
---

# Paired animations

Agreed with the owner on 2026-12-17, with all three recommendations. P2 (a finisher of the game's started from a native script) passed in the game on 2026-12-18 ([testing](../testing.html#paired-animations-a-finisher-on-demand-p2)). S1 (new strikes and the kick seen from outside) passed on 2026-12-18 too, after two fixes to the view's return. P3 (finisher entries of our own, with our own clips and no knockout, a handshake among them) passed on 2026-12-18: the game's fast route is open to mods. P1 (starting the handshake from a dialog choice) was dropped the same day: our choice never showed, and the mod does not need it ([testing](../testing.html#our-own-finisher-entries-and-a-handshake-p3-p1)).

**The goal:** two people play clips made for each other (a handshake, a throw, a counter), started by a script at any moment, with no pause or hitch. Each slides and blends into the starting pose, and V gets the normal camera back at the end. The first use is a handshake. The use that sets the limits is the owner's martial arts mod, where rules pick the next move during a fight. That mod is native game script (redscript), not a REDnode mod (the owner, 2026-12-17), so a pair must play with no REDnode installed.

**The proposal:** follow the way the game's own fights work. Strikes are ordinary melee attacks. Throws, grabs and finishers are pairs.

## Where each part belongs

| Layer | Where | What it does |
|---|---|---|
| Make | EDGEanim (in REDcode's animation editor) | Two clips edited together, where each person stands, when the hands touch. Saved as plain game files: the clips, two workspots and the script that starts them |
| Play | The game's own script | One call: these two people, this pair, now. It handles the slide, the start and the way out |
| Use | A mod's own script; EDGEdirector and EDGEquest | A combat mod calls it when its rules say so. A scene puts a pair on its timeline |

REDnode is not needed to play a pair. EDGEdirector and EDGEanim's preview in the game can start the same files through REDnode.

EDGEdirector can get the same look in a fixed scene by placing two people and timing two clips. A fight has no timeline, so a combat mod should not need EDGEdirector.

## What the game does

Read from game 2.51's files on 2026-12-17, through REDbridge 0.24.0. Nothing was tried in the game.

### Three ways two people line up

| | Takedowns | V's finishers | Handshakes |
|---|---|---|---|
| Workspots | One each | One each | One each |
| What links them | The same slot name in both, and a position offset | A list, `base\gameplay\strike\finisher.es`, that names both workspots and the clips | Nothing in the workspots. Probably the quest scene places and times them (its scenes were not opened) |
| Example | `player_instant_takedown.workspot` and `enemy_instant_takedown.workspot`, slot `TakedownMassiveTarget` | `player_finisher.workspot` and `npc_finisher.workspot`, clips `finisher_melee_fist_01` and `_02` | `q116__player__stand__hand_shake__01.workspot` |

- **A takedown clip carries its partner's place.** `mb_sumo_takedown_sync` is in V's set and the enemy's, 4.13 s long in both, with a `syncTrajectory` track that says where the other one is. The three handshake sets that were read have no such track.
- **The game makes clips per body.** V's takedowns have separate sets for average men, big men and women.

### V's finishers are the closest match

All 31 entries in `finisher.es` have the same settings:

| Setting | Value | Meaning |
|---|---|---|
| `pivotSettings` | `AttackerStandsStill_TargetSlidesAndRotates` | V's view does not drift. The enemy is moved into place |
| `attackerIsMaster` | on | V leads |
| `attackerBlendTime`, `targetBlendTime` | 0 | No added blend time |
| `attackerPlaybackDelay`, `targetPlaybackDelay` | 0 | Both start at once |

V's finisher states in the game's scripts are a leap to the target, the attack and the end (`FinisherLeapToTarget`, `FinisherAttack`, `FinisherEnd`), and the name is picked by weapon and by front or back (`GetFinisherNameBasedOnWeapon`).

### How a fight picks the next animation

| | An NPC | V |
|---|---|---|
| Who picks | A tree of choosers in TweakDB (668 selectors, 770 composites, 486 sequences) over 5,712 actions | The melee state: combo, strong, block, crouch, jump, sprint and more. A combo counts its attacks |
| On what | Conditions on each action. One punch of the Animals boss asks: was my last attack a different one, and is the target past 3 m? | The button, the state and the number in the combo |
| What it names | An animation feature (`Combo01MeleeAttackLight01`), the times of each phase, and a slide | An attack record (`FistsAttacks.FistsComboAttack1`) with its times: start 0.1 s, and the next attack may begin from 0.4 s |
| Getting into reach | The action's slide: at most 5 m, ending 1 m from the target, at 2 m/s, turning at 180 degrees a second | An impulse forward, and an aim assist |
| Crowding | Tickets: `Tickets.Sync` allows one at a time | None found |

So the game never puts a strike in a workspot. It uses workspots only where two bodies must touch.

### How the game's scripts start a pair

Read in the game's decompiled scripts.

- **A finisher starts with three lines:** `CreateEffectStatic(n"playFinisher", <entry>, V)`, the target set on it, and `Run()`. Knocking out or killing is separate: the entry's effector (`Effectors.PlayerFistsFinisher` is `Unconscious`) and the script's own `MarkForDeath`. So an entry of ours with no effector should do no harm (**unverified**).
- **A weapon's tag can name its entry.** The game goes through the weapon's tags, and the first that is an entry's name is the finisher it plays. A mod's weapon could have its own finisher that way.
- **The body dumping takedowns pair three:** V, the NPC and the container, with `PlayInDevice` and `PlayNpcInWorkspot` given the same sync name and slide time.
- **The slide** is 0.8 s for a finisher or takedown picked from its prompt, and 0.3 s for one that starts by itself.

### A workspot's loading handles

Each rig's entry in a workspot's `finalAnimsets` lists its animation sets twice: in `animations` (`gameplay`, then `cinematics`) and in `loadingHandles`. The two must match, one handle for each set in that order. With one handle too few the game reads past the list and crashes (P3-1, 2026-12-18). EDGEanim's pair mode must check this before it saves.

### A pair ends where it began

The game's finishers have no blend at their end. They need none: V's first-person view and hands are in exactly the same place in the last frame as in the first. A clip that stops anywhere else makes the view jump in one frame, which shows as a flash (the test's handshake, 2026-12-18: 14 cm and 22 degrees). So the pair mode ends V's clip on its first pose, or adds a blend there, and warns when the two differ.

### Where the partner stands

Read from the fist finisher's two workspots: each entry has a **sync offset**, the partner's place and turn from the one who leads (the fist finisher: 0.78 m in front, turned to face V). So a pair of our own needs no partner tracks in its clips: the offset places the partner, and the clips are made for that offset. EDGEanim's pair mode saves it with the pair. The test's handshake put the hands about 10 cm off by measurement, and the owner saw them not quite meet: **Hold Together** in the pair mode is what closes that gap.

### A mod's own list

Passed in the game on 2026-12-18 ([P6](../testing.html#a-list-of-pairs-of-our-own-p6)). A mod keeps its entries in an `.es` file of its own and replaces nothing. The script fills an `EffectRef` (`set`: `ResourceRef.FromPath` with the mod's file; `tag`: the entry), and calls `CreateEffect` in place of `CreateEffectStatic`. Those two fields are open to script through Codeware, so such a mod needs Codeware. `ResourceDepot.LoadResource` loads the list and its workspots when the save loads.

## What to build from that

1. **A strike** is an NPC action or a V attack record, with a clip of our own in place of the game's. A mod can add its own strikes without replacing the game's, through an animation set with a switch: [New strike animations](../research/strike-animations.html) (**not yet tried in the game**, probe S1).
2. **A pair** is a finisher: two workspots and a shared clip name, with the NPC sliding into place and V standing still.
3. **The rules** are small records in the game's shape: conditions (distance, facing, the last move, the enemy's state), a weight and a cooldown. The mod's script reads them and picks, inside the game, in the same frame.

### Two ways to play a pair

Both are native.

| | The script starts two workspots | The game's finisher list |
|---|---|---|
| How | The script calls the game's workspot system for each person (`PlayInDevice` for V, `PlayNpcInWorkspot` for the NPC). Both calls take a shared slot name and a slide time | Our own entry in a list like `finisher.es`, started as the game starts a finisher |
| Known | The calls exist. REDnode has played our own workspots on V and on NPCs with `PlayInDeviceSimple` | The game does it in every finisher |
| Not known | V and an NPC close enough to touch, the slot name and the slide. Whether a new person's T pose at the first play (about a second, seen through REDnode) comes here too | Whether a mod can add an entry and start it. Whether it can be made harmless: the game's entries end in a finisher effect |
| Best for | Handshakes and scenes, and fights if it starts cleanly | Fights, if it opens up to mods |

The delays measured through REDnode (about 200 ms to start on an NPC, 70 ms for a jump) include its trip in and out of the game, so they do not tell how fast script is. P1 measures that.

What EDGEanim makes is the same for both: two clips and two workspots.

## The view for kicks

The owner's idea (2026-12-17): when a kick drops V's head a lot, the view pulls back into the third person, shows V kick, and goes back into V's head at the end.

**What is proven:** S1 played a kick this way in the game on 2026-12-18: out, the kick, and back into V's head by itself. Before it, on 2026-11-29 a camera on an object of our own showed V from outside, with V's whole body and head, while V played a clip. Turning both off gave first person back. That ran through REDnode (its `docs/world.md`, V as an actor: test results). The same calls are in the game's own script language, so a native mod can use them.

| Part | How |
|---|---|
| V's whole body, with a head | The game's own event: `ActivateTPPRepresentationEvent`, and `DeactivateTPPRepresentationEvent` to end it |
| The camera | A `gameCameraComponent` on an object of ours at V's feet. `Activate` and `Deactivate` take a blend time; the game's security cameras use it with 1 s |
| The kick | A workspot, since it moves the whole body. The same object can carry it |

**The shape of one kick:** out in about 0.2 s as V winds up, the kick seen from behind the right shoulder, and in over 0.25 s as the leg comes back. The numbers are a first guess for the test.

**To solve after the test**
- **A wall behind V:** check the way back first, and come in closer or pick the other shoulder.
- **The head as the view goes through it:** switch the whole body off just before the view arrives, or come in over the shoulder.
- **Always with a clip:** V's whole body with nothing animating it stands in an odd pose (a lean, or a crouch with a phone at the ear, seen in S1). So the outside view goes with a clip, and a workspot is ended by the script, since one with no exit holds V after its last clip.
- **Time it at the start:** S1's first version turned the view back from a check run every frame, which stopped early. Each step is now timed when the kick starts.
- **The first time:** V's whole body may need a moment to load. A mod can switch it on once, out of sight, before the fight.
- **In EDGEanim: the Action Camera** (the owner's name, 2026-12-18), a lane of the Animation Timeline, built as AC1 the same day ([the design](animation-timeline.html#the-action-camera-the-owner-2026-12-18)): keys drawn with the kick, the glides out of V's eyes and back, and the camera kept in the clip's record for the game.

Throws and finishers can use the same view.

## The pair mode in EDGEanim

Its own page: [The pair mode](pair-mode.html), draft 1 of 2026-12-18.

## Tests

| Test | What it does | What it answers |
|---|---|---|
| **P1 Handshake** | A small redscript mod. Walk up to an NPC and press a key. The NPC slides into place, both shake hands and let go. Repeated from several slightly wrong positions | The delay in frames, the gap between the hands, the T pose, any hitch, and the camera at the end. The key stands in for the dialog choice, so one thing is tested at a time |
| **P2 A finisher on demand** | The same mod starts one of the game's own fist finishers | Whether script can start the game's route outside a fight |
| **P3 A finisher of ours** | P2 with our own entry and clips, and no damage | Whether that route is open to mods |
| **P4 Three in a row** | Three pairs, each picked by a rule as the last one ends | Whether it holds up in a fight |
| **P5 The choice** | A real dialog choice, **Handshake**, on the NPC | Part of P1 if it goes in easily: the EDGEspace jack-in spike (`JackInSpike.reds`) already puts a choice of its own in the game's dialog list from native script |
| **P6 A list of our own** | P3's entries in a file of the mod's, started with `CreateEffect` and a reference Codeware fills | Whether a mod needs to replace the game's `finisher.es` at all. Two mods that replace it clash |

P2 goes first, since it is the smaller and decides how P1 starts its pair. P3 follows P2.

## Decisions for the owner

1. **Where it lives:** EDGEanim makes the pair as plain game files, native script plays it, and any tool or mod uses it. Recommended.
2. **Who moves:** the NPC slides and V stands still, as in the game's finishers. Recommended for handshakes and fights.
3. **Order:** P2 and P1 first, before any of the pair mode is built. Recommended, since P2 decides how fights are played.
