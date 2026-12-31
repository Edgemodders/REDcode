---
title: Ad Editor
---

# Ad Editor

Asked for by the owner on 2026-12-31 and agreed the same day, with all three recommendations. Nothing is built yet. The facts come from the game's files (game 2.5); nothing has been tried in the game yet.

**The goal:** one editor in REDcode, **REDcode: Open Ad Editor**, that makes new ads for the game's billboards and screens and changes the game's own: layers of pictures and text on a timeline, with slides, fades and blends.

## What the game does

- An ad is a flat drawing with layers, as the owner guessed: an `.inkwidget` file with pictures, text and shapes, and an `.inkanim` file that moves them.
- The game has 325 ads and about 23,000 screens in the world that show them.
- One ad holds a drawing for each **shape** of screen, up to nine: square, 4:3, 16:9, 21:9 and 3.3:1, and the tall kind of each. The usual size is 1024 pixels on the long side.
- A screen in the world names its shape and either one ad or a **group** (22 of them, most for a district), from which the game picks. How it picks is not known.
- Most words in the game's ads are pictures. Real text is in 5 files.
- What the game's 907 ad animations use, most used first: slide, fade, grow, turn, an effect (glitch, wipe, a light passing over, blur), size, slant, color. Half run 9 seconds or less, the longest 62. They all loop.
- Video in an ad is rare: 11 files.
- From far away the game shows a **baked picture** of many billboards, made once and stored with the city. An ad that takes the place of another can still show the old picture from afar.
- Vending machines use the same kind of ads, in shapes of their own. TVs and lifts do not.

## What a modder sees

A tab with the ad in the middle, the timeline under it, the layers' settings on the right.

**Start**

- **New Ad**: pick the shapes. An empty ad opens in the first of them.
- **Open a Game Ad**: a list of the game's ads with a picture of each and a Filter. It opens as a copy.

**The picture**

1. **Add**: **Picture**, **Text**, **Shape** (a box, a line, a gradient), later **Video**.
2. Click a thing to select it, drag to move it, corners to size it, a handle to turn it. It snaps to edges and middles. The arrow keys move it by a pixel.
3. The shapes are buttons above the picture. Work in one, and REDcode lays the others out from it: backgrounds fill, the rest keeps its size and its place from the nearest edge. Something moved by hand in one shape stays put there. **All Shapes** shows them side by side, playing.

**The timeline**

It looks and works like EDGEanim's: the same rows, colors, keys and dragging, the same time marker and splitters. It is new code underneath, since EDGEanim's is made for bones.

1. Each layer is a track. The top track is in front. Drag a track up or down to change that. The eye hides it.
2. A bar on the track shows when the layer is there. Drag its ends.
3. **Move** on a track adds a clip: **Slide**, **Fade**, **Grow**, **Turn**, **Slant**, **Color**, **Wipe**, **Glitch**, **Light** or **Blur**. Or put the time marker somewhere and drag the thing in the picture: that makes the clip.
4. **Blending goes by itself.** A clip starts from how its layer looks at that moment, so nothing jumps. Where two layers overlap in time, the upper one fades in over what shows through from the layers below. Both can be taken off or made longer.
5. Each clip has the easings EDGEanim has: smooth, straight, in, out, overshoot, hold.
6. The end marker sets the length. **Loop** blends the end back into the start.

**Text** can use the game's fonts and stay text. Text in any other font on the PC becomes a picture when the ad is made.

**Where it shows**

| Choice | What it does |
|---|---|
| **In the City** | The ad joins the game's own in the districts picked |
| **Instead of** | It takes the place of one of the game's ads everywhere |
| **On This Screen** | One billboard, picked in the sector view, shows only this ad. A later stage |

**Apply** writes the ad into the project. Pack and install as always.

## How it works

| Part | Way |
|---|---|
| The ad | One file of our own in the project (`.redcode-ad.json`), from which REDcode makes the game's files. The editor opens that file again as it was left |
| The game's files | One `.inkwidget` with a drawing per shape, one `.inkanim` with an animation per shape, one atlas in three sizes with all the pictures |
| The timeline | Worked out to plain steps from one value to the next, the only kind the game's own ads use. Each step says what it moves, from what, to what, when and with which easing |
| In the City | TweakXL: new records for the ad and its shapes, added to the districts' groups. No game file is replaced |
| Instead of | The same paths as the game's ad |
| Drawing | The drawing part Perk Trees has, shared by all these editors. It learns time, gradients, the effects and the game's other fonts |

## Stages

| Stage | What | Done when |
|---|---|---|
| AD0 | Tests in the game with files made by a script: an ad of ours in a district's group; one with all the usual moves; a game ad replaced, seen from near and far | We know that new ads show up, and what is seen from afar |
| AD1 | The game's ads play in the editor | Ten of the game's ads look the same in REDcode as in the game |
| AD2 | A still ad: layers, pictures, text, shapes, **In the City** and **Instead of** | An ad made in REDcode hangs in Watson |
| AD3 | The timeline, with every clip but the effects | A moving ad plays the same in REDcode and in the game |
| AD4 | The effects, then video over RAD Video Tools as in the [Startup Editor](startup-editor.html) | |
| AD5 | **On This Screen** from the sector view, and vending machines | |

## Agreed

| # | Question | Agreed |
|---|---|---|
| 1 | Draw in one shape and let REDcode lay out the others, to be put right by hand? | Yes. Nine separate drawings would keep most people from making an ad for more than one kind of screen |
| 2 | Should a new ad join the game's own, so TweakXL is needed in the player's game, with **Instead of** as the other way? | Yes. Then nothing of the game's is lost, and many ad mods work together |
| 3 | Leave video for a later stage? | Yes. The game hardly uses it in ads, and pictures with moves cover what the owner described |

## Not checked

- Anything in the game.
- How the game picks an ad from a group, and so how often a new one is seen.
- Whether anything can be done about the baked pictures seen from afar.
- Each drawing is stored twice in its file. Which one the game reads is not known, so REDcode writes both.
