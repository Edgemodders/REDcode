---
title: Ad Editor
---

# Ad Editor

Asked for by the owner on 2026-12-31 and agreed the same day, with all three recommendations. AD1, the game's ads playing in the editor, AD2, a still ad of one's own, AD3, its timeline, AD3b, one of the game's ads as a copy, AD4, the effects and video, and AD5, one screen that shows only this ad, are built; the test ads of AD0 are made and wait for the game. The facts come from the game's files (game 2.5); nothing has been tried in the game yet.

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
- About 30,700 screens: 23,266 are ad nodes in 2,729 sectors, 7,452 are devices in 1,622 sectors. In a sample of 90 sectors 15% of the ad nodes always show one ad and take none from a list. **In the City** never reaches those; **Instead of** and **On This Screen** do.
- Vending machines hardly use ads. Nearly all of the 7,900 have a printed front, a material of the machine's mesh; two looks have a screen. TVs and lifts use none.

## What a modder sees

A tab with the ad in the middle, the timeline under it, the layers' settings on the right.

**Start**

- **New Ad**: pick the shapes. An empty ad opens in the first of them.
- **Open a Game Ad**: a list of the game's ads with a picture of each and a Filter. It opens as a copy.

**The picture**

1. **Add**: **Picture**, **Text**, **Shape** (a box, a line, a gradient), **Video**.
2. Click a thing to select it, drag to move it, corners to size it, a handle to turn it. It snaps to edges and middles. The arrow keys move it by a pixel.
3. The shapes are buttons above the picture. Work in one, and REDcode lays the others out from it: backgrounds fill, the rest keeps its size and its place from the nearest edge. Something moved by hand in one shape stays put there. **All Shapes** shows them side by side, playing.

**The timeline**

It looks and works like EDGEanim's: the same rows, colors, keys and dragging, the same time marker and splitters. It is new code underneath, since EDGEanim's is made for bones.

1. Each layer is a track. The top track is in front. Drag a track up or down to change that. Its tick hides it.
2. A bar on the track shows when the layer is there. Drag its ends.
3. **Add Move** adds a clip: **Slide**, **Fade**, **Grow**, **Turn**, **Slant**, **Color**, **Wipe**, **Glitch**, **Light** or **Blur**. Or switch **Record** on, put the time marker somewhere and drag the thing in the picture: that makes the clip.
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
| The game's files | One `.inkwidget` with a drawing per shape, one `.inkanim` with an animation per shape, one atlas in three sizes with all the pictures, in `<mod>\ads` |
| The timeline | Worked out to plain steps from one value to the next, the only kind the game's own ads use. Each step says what it moves, from what, to what, when and with which easing |
| In the City | TweakXL: new records for the ad and its shapes, added to the districts' groups. No game file is replaced |
| Instead of | TweakXL too: the game's record for that ad points at our file. No game file is replaced, and two mods that replace different ads get on |
| Drawing | The drawing part Perk Trees has, shared by all these editors. It learns time, gradients, the effects and the game's other fonts |

## Stages

| Stage | What | Done when |
|---|---|---|
| AD0 | Tests in the game with files made by a script: an ad of ours in a district's group; one with all the usual moves; a game ad replaced, seen from near and far | We know that new ads show up, and what is seen from afar |
| AD1 | The game's ads play in the editor | Ten of the game's ads look the same in REDcode as in the game |
| AD2 | A still ad: layers, pictures, text, shapes, **In the City** and **Instead of** | An ad made in REDcode hangs in Watson |
| AD3 | The timeline, with every clip but the effects | A moving ad plays the same in REDcode and in the game |
| AD3b | One of the game's ads as a copy to change | The copy plays like the game's ad |
| AD4 | The effects, and video over RAD Video Tools as in the [Startup Editor](startup-editor.html) | A video of the modder's plays on a billboard |
| AD5 | **On This Screen**: near V, and from the sector view | One billboard shows our ad and its neighbor keeps the game's |

## AD1 as built

Built on 2026-12-31. **REDcode: Open Ad Editor** opens a tab with the game's own ads, to look at. Making ads came with AD2 and AD3.

| Part | How it is |
|---|---|
| The list | The 303 ads of the game's database that have a drawing, each with a small picture and a Filter. The first time takes about 20 seconds; the list, the ads looked at and the small pictures are kept until the game is updated |
| The picture | Any shape the ad has, playing, with **Pause**, a slider for the time marker, the ad's file and in how many of the game's lists it is |
| Drawing | Pictures, texts in the ad's own font, boxes, gradients, circles, shapes, lines and masks, mixed in linear light as Perk Trees does. One painter (`webview/inkDraw.ts`) for both; Perk Trees' six screens came out the same to the last pixel |
| Moving | `src/inkPlay.ts` plays the game's animation files: slide, fade, grow, turn, slant, size, color, and the effects' values |
| Effects | Wipe and color correction as worked out below. Glitch, light and blur are our own drawing of what they are named after |
| Video | 8 ads show a video. The page says which one and does not play it |

What the game's files say, found on the way:

- Before a value's first step the game must show what that step starts from, not what the file says, or most of its ads would flash at the start. The step's own delay counts from the start of the animation.
- A wipe at 0 degrees goes down, at 90 to the right, and its value runs from edge to edge of the layer at every angle. Up to 180 degrees it hides what lies behind its line, from 180 on what lies ahead. The cut letters of the Combat Cab ad fit together only so.
- A gradient at 0 degrees runs down from its first color, at 90 to the right.
- A mask cuts everything beside it in the same canvas. Its own opacity (often 0.01) says nothing.
- Many ads are in the game twice, still and moving, under two names. The moving ones pass through the still one's picture, to the last pixel for most, which is how the drawing was checked.

## AD2 as built

Built on 2026-12-31. The tab has two lists: **Yours**, the open project's ads, over **The game's ads**.

| Part | How it is |
|---|---|
| The ad | `source/ads/<name>.redcode-ad.json`, kept a moment after each change. A file from somebody else's project is cleaned as it is read (`src/adClean.ts`) |
| **New Ad** | Asks for a name. Drawn in 16:9, for all nine shapes; **Shapes** takes some off |
| Layers | **Picture**, **Text**, **Box** and **Gradient**. The top row is in front; drag a row, or Alt with an arrow key, to change that. **Hide** on each row |
| In the picture | Drag to move, corners and sides to size, the handle above to turn (Shift: steps of 15 degrees). It snaps to the edges and middles of the screen and of the other layers; Ctrl held stops that. Pictures and texts keep their form at the corners. Arrow keys move by a pixel, with Shift by ten. Undo, Redo, copy, paste, Ctrl+D |
| Text | The game's fonts, seven families with their styles. It stays text in the game |
| Pictures | Copied into `source/raw/ads`. Apply puts all of them on one sheet of at most 4096 pixels a side, each as large as it is drawn at most twice over, and writes the three sizes |
| See-through pictures | Go in as they are. WolvenKit's import mixes the edges in linear light, as the game draws, so they get no dark rim |
| **In the City** | A tick for each of the game's districts, all on for a new ad |
| **Instead of** | A list of the game's ads with a filter. It says when another ad of the project has one already |
| **Lamps** | The color a billboard's lamps take from the ad, by hand or from the picture |
| **Apply**, **Take Out**, **Delete** | As in the Theme Editor: only files Apply wrote are ever replaced or removed without a question |
| What draws it | The preview is made from the same description the game's files are written from (`src/adPreview.ts`) and drawn by the painter AD1 checked against the game's own ads |

Players need TweakXL. Not in yet:

- Fonts from the PC, made into pictures. A letter the game's font does not have shows nothing in the game.
- Vending machines. Their few ads have shapes of their own and are left out of **Instead of**. The printed fronts are materials, so they are EDGEmat's to change.

## AD3 as built

Built on 2026-12-31. The list of layers under the picture is now the left column of a timeline that looks like EDGEanim's. The code is new (`webview/adTimeline.ts`, its sums in `webview/adTime.ts`).

| Part | How it is |
|---|---|
| Tracks | One per layer, the top one in front. The bar shows when the layer is there. Under it each kind of move has a row of its own |
| **Add Move** | **Slide In from** and **Slide Out to** any side, **Slide**, **Grow**, **Turn**, **Slant**, **Fade**, **Color**. Also on a right-click on a track, at that moment. The effects came with AD4 |
| Sliding in and out | From just outside the screen, far enough for every shape the ad has. In at the bar's start, out at its end or before the way back begins |
| Dragging | Bars with their clips, their ends, their fades (the small triangles), clips and their ends, the ad's end, the loop. They snap to each other, the time marker and 0.05 s; Alt held stops that |
| Fades | A bar pulled away from the ad's start or end fades there by itself, half a second. Set it to 0 to take it off |
| **Loop** | The last seconds, in which every layer goes back to how it starts. The first move switches it on, one second |
| The picked clip | Its start, length, easing and values are at the right. Dragging, sizing or turning its layer in the picture changes the clip's end |
| **Record** | While it is on, dragging, sizing or turning a layer makes a clip that ends at the time marker, or changes the one there |
| No clip, no **Record** | A drag changes the layer's own place, and all its moves with it |
| Keys | Space plays. On the timeline Left and Right step 0.05 s, with Shift 0.5 s. Home, End. Delete takes off the picked clip, else the layer. Ctrl+C and Ctrl+V copy a clip to the time marker, on any layer |
| Playing | In one shape or in **All Shapes**, round and round as in the city |

**Record** is a small change from the plan, in which a drag always made a clip. With the marker anywhere but at the start, simply placing a layer would then have made it move.

Each step the game plays is worked out from the same clips as the preview (`src/ads.ts`, `adShape`). Checked over REDbridge 0.25.0: a moving ad's files, read back, draw the same as the editor in all nine shapes at 91 moments.

## AD3b as built

Built on 2026-12-31. **Edit a Copy**, at the top while one of the game's ads is shown, asks for a name and makes an ad of your own from it, in the project.

| Part | How it is |
|---|---|
| Layers | One for each thing the ad draws, with its name from the game's file. Texts stay texts, boxes stay boxes. Every picture is cut out of the game's sheet into `source/raw/ads` |
| What the editor has no layer for | Drawn as a picture: a circle, a drawn shape, a frame, a gradient that fades away, a picture cut by a mask that stands still, or by wipes that stand still when a part has more than one |
| Moves | The game's own steps become clips: slides, grows, turns, slants, fades, colors and the effects. A mover higher up in the game's file is worked into each layer it moves |
| Shapes | Every shape the game's ad has, each with its own places. The shape shown last becomes the ad's own. Many of the game's ads are staged anew for each shape, with other lengths and other moves: such a shape has its own time (below) |
| Where it shows | **Instead of** the game's ad, so the change is seen where the ad hangs. If another ad of the project has that place already, the copy joins the districts instead |
| What did not come along | Named in a message: films, masks that move, a second wipe that moves over the same part |
| Which ads | 215 of the game's 303. The others are for screens with a shape of their own, such as vending machines, and the button says so |

A moving ad of the game has many small clips: about 120 in the middle, 2,838 in the largest. A clip too narrow for its name shows a small sign for its kind.

The copy is worked out from what is drawn, not from the game's file: `src/adCopy.ts` plays the ad, finds where each thing stands longest and fits clips to how it moves; `src/adCuts.ts` makes the pictures. Checked for all 215 ads, in every shape, against the game's drawing at many moments: 176 are within 2 %, 203 within 10 %. Most of what is left is a few pixels in the middle of a fast move.

### A shape with its own time

Built the same day, after EDGEweb's run: a copy first had one timeline for all shapes, and the shapes other than its own showed figures missing or standing wrong. Of the game's 81 moving ads with several shapes, 34 even have shapes whose lengths differ by more than a tenth.

| Part | How it is |
|---|---|
| **Own Time** | A tick under the ad's settings in every shape but the ad's own. Ticked, the shape has its own length, loop, bars, fades and clips; what is changed there changes only there. Unticked, it follows the ad's own shape again |
| What stays shared | What a layer is: its picture or words, color, opacity, name and order. A change of those shows in every shape |
| New ads | Have it nowhere until it is ticked |
| Tracks | Only the layers that are in the shape in sight. **50 More** under the names shows the others too, in grey |
| **All Shapes** | Plays as long as the longest shape; the shorter ones go round meanwhile |

In the ad's file: `times` for each such shape, and `own` on a layer beside its `places`. `adIn` in `src/ads.ts` gives the ad as it runs in one shape, and `changeIn` puts a change back where it belongs; the editor's page works only through these two.

## AD4 as built: the effects

Built on 2026-12-31. In **Add Move**:

| Move | What it makes |
|---|---|
| **Wipe In**, **Wipe Out** | The layer is uncovered from its left side, or covered again. **Angle** sets the side. One angle for all wipes of a layer |
| **Glitch** | A burst of 0.4 seconds: two small clips, one that brings it and one that ends it, as the game's own ads do |
| **Light** | A leaning band of light passes over the layer once. **Lean** turns it. It does not pass back at the end of the ad |
| **Blur** | The layer is smeared sideways; the next **Blur** makes it sharp again |

How the game draws the glitch, the light and the blur is not known yet, so the preview's are our own drawing. The wipe is checked against the game's ads.

## AD4 as built: video

Built on 2026-12-31. A video is a layer like a picture: it is moved, sized, turned and cut off the same way, and takes every clip.

| Part | How it is |
|---|---|
| Adding one | **Video** under the picture, or an MP4 let go over the page (pictures too). An MP4, or a finished Bink video (`.bk2`). It is as large as fits the screen and goes behind the rest when it fills it. The first thing in an empty ad gives the ad its length |
| Its time | It starts with its bar and plays over and over until the bar ends. A bar that is shorter cuts it off |
| In the editor | The page plays the MP4 itself, at the time marker and while the ad plays, in every shape. A `.bk2` cannot be played there: a dark card says so. The small pictures show the middle of the video |
| No sound | As in the game's own video ads. It would be heard from every screen at once |
| **Apply** | Makes the game's Bink video from the MP4 with the modder's RAD Video Tools, without its sound, at twice the size it is drawn at, in five steps up to 1920 pixels. It goes to `<mod>\ads\<ad>`. One that is still right is not made again |
| In the files | An `inkVideoWidget`, and a video step in the animation, as in the game's own 11 files. Whether **over and over** works as it does here waits for the game |

**Edit a Copy** of a game ad with a video still leaves the video out and says so.

## AD5 as built: On This Screen

Built on 2026-12-31. One screen of the city shows only this ad, all the time. The screens beside it keep the game's.

| Part | How it is |
|---|---|
| **Pick a Screen** | In the ad's settings, with the game running. A list of the ad screens within 80 metres of V, nearest first: shape, distance, and what each shows in the game. One or more can be ticked. It uses the world index; without one, only the sector V stands in is looked at, and the list says so |
| **Show My Ad** | In a sector's 3D view: click a screen, and the button is in the **Links** row. It asks which of the project's ads, or makes a **New Ad** in that screen's shape, and opens the Ad Editor |
| The list | A row per screen with its shape and place. **Show** opens its sector with it selected, **Remove** gives it back to the game |
| Its shape | A screen's shape is written even when it is not ticked under **Shapes** |
| **Apply** | Needs REDbridge 0.25.0. Players need ArchiveXL as well as TweakXL |
| After a game update | A screen with a new number is found by its place. One that is gone is named, and Apply stops |

**How.** ArchiveXL can take a thing out of a sector but not change which ad it shows. So the game's screen goes, and an exact copy stands in its place, in one small sector of the mod's own (`src/adScreens.ts`, over REDbridge's `sector.build`). The copy names our ad: `enableOverride` and `adOverrideTDBID`, as the game's own fixed screens do. For about one device in eight only its template names the ad, so those get a template of the mod's own.

**Part numbers.** What a sector says of a device's parts is matched to the template's parts by their numbers (`CruidDict`). Two things follow, both found in the game on 2026-12-31 (AD-5): REDbridge 0.25.0 gives a copy's parts new numbers, so REDcode puts the original ones back; and one of the game's own stands has a number its template does not have, so the game never reads the ad named there. Such a screen gets a template of the mod's own, and the lists say what its template shows.

**What it refuses.** A screen another ad of the project has. A screen in a sector the project has its own copy of: ArchiveXL checks how many things a sector has before it takes one out. The ad can be named in that copy by hand. A screen in a shape an ad cannot have.

A second mod that takes out the same screen, or replaces that sector, gets in the way of this one, as with every ArchiveXL removal.

## Agreed

| # | Question | Agreed |
|---|---|---|
| 1 | Draw in one shape and let REDcode lay out the others, to be put right by hand? | Yes. Nine separate drawings would keep most people from making an ad for more than one kind of screen |
| 2 | Should a new ad join the game's own, so TweakXL is needed in the player's game, with **Instead of** as the other way? | Yes. Then nothing of the game's is lost, and many ad mods work together |
| 3 | Leave video for a later stage? | Yes (built last, AD4). The game hardly uses it in ads, and pictures with moves cover what the owner described |

## Not checked

- **On This Screen** in the game: a billboard, a street ad and a street stand passed (AD-5, 2026-12-31).
- **Instead of** in the game. A new ad plays there as made (AD-1 and AD-2, 2026-12-31), on the screens; the tall street light boxes and the posters on walls are not from the ad list and keep the game's.
- The game draws our blur as several copies side by side, cut at the layer's own box. To be looked at: the editor shows a soft blur.
- How the game draws the glitch, the light and the blur; ours are our own.
- The color fill (North Oak and a few more): its values are read, what it does to a picture is not known, and it is not drawn.
- Colors: the game shows an ad brighter and paler than the editor, mostly by the game's exposure and glow (AE-9). The box with hard edges around the moving Tiancha's face is in the game too, fainter.
- Some moving ads stand still when V is far away: All Foods 2 moves from about 10 m and holds at one picture from about 35 m (AE-9). The game's files mark moments in an ad to pause at, and it held at a full picture, so it probably holds there. Not known: from which distance, and why Combatcab, which has such marks too, moves from farther away. An ad of ours has no such marks. Whether it then always moves, or stops anywhere, is to be looked at.
- How the game picks an ad from a group. A new one in a full list was on 6 of about 11 screens in one place, on none of 5 in another, and on 1 of about 9 in the city center.
- How far away the smaller screens give way to their still picture: one 12.9 m wide had not at 109 m. A large billboard, 14.7 m wide, does at about 127 m, and takes our ad back at the same distance (AD-3, 2027-01-01).
- Whether anything can be done about the baked pictures seen from afar.
- Each drawing is stored twice in its file. Which one the game reads is not known, so REDcode writes both.
