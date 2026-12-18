---
title: The pair mode
---

# The pair mode in EDGEanim

Agreed with the owner on 2026-12-18, with all four recommendations. PM1 is being built. It turns the last section of [Paired animations](paired-animations.html) into a plan, now that the game tests have shown which files a pair needs.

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
2. The follower's arm bends so that their hand stays on the leader. The hand's turn can be kept or follow too.
3. It blends in and out, like a pin.
4. When the arm cannot reach, the view says by how many centimetres and at what time. The modder moves the person closer or shortens the stretch.

**Other body sizes:** the same pair on a big man starts from the same motion by its rotations, and Hold Together then brings the hands back to the right spot. So a pair is edited once, and each body needs only a look and small fixes.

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
| **PM4 Bodies and marks** | The other bodies, contact marks, the camera in the sample script | One throw on an average man, a woman and a big man |

Make for Game comes before Hold Together so that every later step can be seen in the game.

Each stage ends with a test in the game.

## Not in it

- More than two people. The files allow it, but nothing needs it yet.
- The rules that pick a move in a fight. Those belong to the combat mod.
- Strikes. They are single clips ([New strike animations](../research/strike-animations.html)).

## Decisions for the owner

1. **Who leads:** V by default, with the other person following V's hands, as in the game's finishers. A switch turns it round for moves done to V. Recommended.
2. **Order:** Make for Game before Hold Together. Recommended, for the reason above.
3. **First bodies:** V as a woman and as a man, with an average man, an average woman and a big man as partners. Recommended. The heavy and massive bodies come later, if a mod needs them.
4. **Before or after EDGEanim's own extension** ([E1 to E3](edgeanim-extension.html)): the pair mode first. Recommended, because the martial arts mod waits on it, and it is built inside the animation view, which the extension leaves as it is.
