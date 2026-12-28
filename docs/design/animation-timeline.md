---
title: Animation Timeline
---

# Animation Timeline: blocks on tracks, posed by hand

Draft 0.5, **agreed with the owner on 2026-12-02** (decisions 11 to 14 as recommended): [the phone scene](#the-phone-scene-the-owner-2026-12-02) as the goal of the next timeline work, and [copy and paste](#copy-and-paste-proposed-2026-12-02) with [hand poses](#hand-poses-ae4-proposed-2026-12-02), decisions 11 to 14. Draft 0.4, **agreed with the owner on 2026-11-25**: three kinds of block (animation, move, blend), a block starts from **what shows through** before it, a move ends on its last pose with no implied return, **blends** carry one pose into the next, a new move comes with a blend after it, and the clip ends at the last block (the owner's design, with the recommendations under Decisions). Draft 0.3 (2026-11-25) took **EDGEwave's mix** look and lane behaviour in place of EDGEdirector's; draft 0.2 (agreed 2026-11-24) had implied entry and exit keys, which 0.4 replaces. Details may change in testing. **TL1 to TL4 are built (2026-11-25)**: [TL1 as built](#tl1-as-built-2026-11-25), [TL2 to TL4 as built](#tl2-to-tl4-as-built-2026-11-25); TL4's hand test is pending, and the rest is not built. It does not hold up the next release. It grows the [Animation Editor](animation-editor.html): AE1 and AE2 are its steps and its first panel. Its goal is [The Speaking Scene](speaking-scene.html) (the owner, 2026-11-25): a character's body, head and lip sync with the voice, together, which TL6 brings into the timeline.

## What the owner asked for

The owner, 2026-11-24, after trying the Edit panel:

> I can have a clip of a foot bone at position A at time 0 in the clip and the clip is 5 seconds long and the foot bone is moved to position B at time 5 and the rest is filled in with a chosen transition (smooth, ease-in…). Then I might have a separate clip for the hand… I click at time 5 in the clip (adds a key marker inside the clip) and move the hand up in the air, bringing the arm with it. … I can move these clips independently… They would reside on separate tracks not unlike how EDGEdirector does its timeline.

And on 2026-11-25: a clip right after another on its lane **starts from where the first one ended**; a clip with a gap before it starts from whatever **shows through** from the layers below at that moment, which can be other clips, pieces of a cut clip or the base animation; a jump is smoothed by a **blend** block with a length and a type, which goes from what shows before it to what shows after it, on the same lane or a lower one; and starting from nothing (no base animation, a prompted clip dropped on the timeline) should be possible.

So: an editor where the modder **clicks a bone and drags it** into place, the motion between poses **filled in with a chosen transition**, organised as **blocks on tracks** under the 3D view, the way EDGEwave lays out a mix (EDGEwave's timeline fits one body better than EDGEdirector's, whose coloured clips tell actors apart in large scenes).

## Terms

| Term | Meaning |
|---|---|
| **Track** | A lane of blocks, as in EDGEwave's mix. Blocks on one track do not overlap. Tracks apply from the bottom up |
| **Animation block** | Plays a stretch of a clip's own frames: from a file, the game, or made from a prompt (AT2's Make). Cut one into pieces and each piece keeps its stretch, so moving a piece moves those frames in time. It can be limited to chosen bones (today's Layer step). The clip as made opens as one animation block on the bottom track; it is not special, and can be cut, moved or left out |
| **Move** | Keys posed by hand: which bones it drives, where it starts, how long it lasts, and its keys (the owner's "clip on the timeline"; called a move so it is not confused with an animation clip) |
| **Blend** | A block with a length and a transition that carries what shows through before it into what shows through after it |
| **Key** | A pose for a move's bones at a moment inside the move |
| **Segment** | The part of a move between two keys (or from its left edge to its first key), each with its own transition. Named by the owner on 2026-11-26; this page called it a stretch before |
| **Shows through** | At a moment, everything on a track and the tracks below it, combined |
| **Rest pose** | The rig's own pose, under everything: what shows through when nothing is below |
| **Jump** | A moment where the pose changes from one frame to the next because one block ends and what shows through is somewhere else |

## The rules

| Part | Rule |
|---|---|
| **A block's start** | A move starts from **what shows through just before it** on its own track and below. Touching the block before it on its lane, that is that block's last pose; after a gap, it is whatever the lower tracks show then. A move with its own key on its first frame starts there instead, which is a jump unless a blend comes before it |
| **A move's end** | Nothing implied: the move ends on its last pose, and what shows through takes over, which is a jump unless a blend follows |
| **A blend** | Goes from what shows through just before it to what shows through just after it, over its length, with its transition. The end is the **live** motion: the blend fades into the animation as it plays, not to a still frame, so a swaying body keeps swaying. A blend works the same on the lane of the block before or after it or on a lower track, as long as nothing above covers it |
| **An animation block** | Plays its own frames, replacing what is below on its bones (or adding, with Add). Its start and end are jumps if they differ from what shows through; a blend smooths them like any other |
| **Nothing below** | The rest pose. A timeline can start empty |
| **The clip's length** | The end of the last block, with an **end marker** on the ruler that can be dragged to change it |

A blend before a move whose start is taken from what shows through has nothing to hide (the move starts where the pose already is). The two would otherwise each read the other's pose, so a blend's target reads through such a move to what is below it.

## How it works: the owner's example

The bottom track is a game animation with the arm hanging relaxed. On a track above it: **Clip A**, a move that raises the arm above the head and opens the hand wide, then **Clip B**, a move that lowers the hand to the chest and closes it into a fist.

| Layout | What happens |
|---|---|
| A, then B touching it | A starts from the hanging arm (what shows through), ends with the arm raised. B starts from the arm raised, ends at the chest in a fist |
| B moved later, a gap after A | A ends raised, then a **jump** back to the hanging arm (marked on the ruler). B now starts from the hanging arm, so it raises the arm to the chest and closes the fist |
| A blend after A (2 s, Smooth) | A's raised arm is carried into the game animation as it plays; no jump. The animation plays until B |
| B starts with its own key on its first frame | A jump into B's first pose, smoothed by a blend before B, on its lane or below |
| A new track below A and B, with **Clip C** (an animation block) on the base | After a gap, A and B start from what Clip C shows then. Cut C into pieces, put blends around them and move them: A and B follow what shows through at their new times |

## Stacking

Each block works on the result of everything below it. Two blocks on the same bone at the same time, on different tracks:

| They change | Result |
|---|---|
| **Different things** (one raises the hand: its place, the arm by IK; the other turns the hand: its turn) | **Both take effect**, whichever track each is on. IK keeps the hand's turn from below unless its own key turns it |
| **The same thing** (both turn the head) | The **upper track wins** while both run. Its edges are jumps or blends as above |
| **The same thing, mixed on purpose** | Each block has a **Weight** (0 to 1): at 0.5 it goes halfway between what is below and its own pose |

Averaging two blocks by default is left out on purpose: it gives a pose neither asked for, and it changes when a third block is added. The weight makes a mix a choice.

- **The bones a move drives** come from what the modder grabs: a hand drives the arm (shoulder, upper arm, forearm, hand) through IK, as Pin does now; a foot drives the leg; any other bone turns that bone; a group (the right hand's fingers, the head and neck) can be chosen too.
- **A key holds only what the author changed**: a hand's or foot's place, a bone's turn, or both. What a key does not hold, the move leaves to what is below.
- **Replace or Add** per block: Replace (the default) puts its pose in place of what is below on what it changes; Add puts its change on top (a head turned 10° more than it already turns).

## The screen

```
┌ 3D view ────────────────────────────────────────┬ side ─────────────┐
│  the body; the grabbed bone with rotate handles  │ the block or key  │
│  (and move handles on a hand or foot)            │ selected          │
├ selected block: Right hand · Replace · Weight 1 · Smooth ───────────┤
│ 0s     1s     2s     3s     4s     5s     6s     7s     8s    ▼end  │
│ ┃ playhead                          ˈjump                           │
│ ☑ R arm          [◇ A ──◆──◆][◇ B ──◆][≈ blend ≈]                 │
│ ☑ Clip C   [ walk 0–3 s ][≈≈][ walk 5–8 s ]                         │
│ ☑ Base     [ stand_idle ══════════════════════════════════════ ]   │
├ splitter ───────────────────────────────────────────────────────────┤
│ the selected block's keys and segments over time                     │
└──────────────────────────────────────────────────────────────────────┘
```

- **Grab a joint** in the 3D view: rotate handles on it, and move handles on a hand or foot. Dragging **at the playhead** sets a key there: in the selected move when the playhead is inside it, or in a **new move** on a free track around the playhead (1 s either side, stretched by dragging its edges). A new move comes with a **0.5 s Smooth blend after it**, an ordinary block that can be changed or deleted, so the first move a modder makes does not snap back.
- **The timeline**, in EDGEwave's mix look and behaviour (its A2 Mix, `webview/editor.ts` and `media/editor.css` in EDGEwave): the ruler in seconds and frames; one lane per track, the selected one shaded with the accent bar at its left and its block outlined in the accent colour, the others plain (no colour per lane); a **checkbox** at each lane's left for in the clip or not, with right-click **Only This Track** and **All Tracks**; a lane dragged **up or down** moves it (the order is which track wins), **sideways** moves its block in time, the first 4 px deciding; **Move Up** and **Move Down** in the lane's menu; the **selected block's controls** in a bar above the lanes (its bones, Replace or Add, Weight, its transitions, a blend's type); a **splitter** between the lanes and the selected block's detail below, its height kept per tab. Added to EDGEwave's mix: a block trimmed by an edge, snap to frames and edges (Alt holds it off), Space plays, S splits (an animation block's pieces keep their frames), Delete removes, copy and paste.
- **The three kinds look different** in the same palette: an animation block as a plain bar with its clip's name and stretch, a move with its keys as diamonds (drag one in time; click a segment to pick its transition), a blend hatched.
- **Jumps are marked** with a tick on the ruler; clicking one adds a blend there. Touching means within a frame: snap makes it easy, and a one-frame gap is a jump, which the tick shows.
- **Add** in the timeline's menu: Move, Blend, Animation (from a file, the game, or a prompt through Make, dropped at the playhead).
- **The end marker** on the ruler: the clip's end, at the last block unless dragged.
- **Live preview**: the view plays the result while the modder drags, scrubs and plays, with no rebuild. **Apply** writes the clip as now (the steps, through anim-core's `editClip`), and the game sees it after the pack swaps it in.
- **Today's steps show on the timeline**: a layer is an animation block on chosen bones, a pin a block on its foot's track, a trim the clip's start and end marker, a loop a mark on the ruler. The step list becomes the timeline.

## Not only people (the owner, 2026-11-25)

The timeline does not care whether a rig is a person or an AV with its doors: blocks, tracks, blends, the end marker and keys that turn or slide a bone work on any rig. What only a person's rig has comes from a **rig profile**, read from the bones' names:

| | A person's rig (man_base, woman_base and the like) | Any other rig (an AV, a door, a prop) |
|---|---|---|
| Animation blocks, blends, tracks | Yes | Yes |
| A move's keys: a bone turned or slid | Yes | Yes: a door turned on its hinge, a ramp slid out |
| A hand or foot moved with its arm or leg by IK | Yes | No: there is no arm or leg; a move names its bones |
| Bone groups (fingers, head and neck, legs) | Yes | One group, every bone |
| Made from words (Uthana), hand poses, the head and lip sync | Yes | No |

**Unverified**, for later stages: that REDcode's animation view draws a vehicle's or a prop's entity on its rig as it draws a character (A2 was tried on people only), and how such a clip plays in the game (a vehicle's doors are driven by its own animation graph, not a workspot; the scene's side is EDGEdirector's).

## A line on the timeline (TL6)

Asked by the owner on 2026-11-25 for [The Speaking Scene](speaking-scene.html): a spoken line made in the Lip Sync editor, played with the body's moves so the gestures can be timed to the words.

- **A Line lane** at the top of the timeline holds **line blocks**: a voice line with its lip sync, from the game or made in the Lip Sync editor (L2), its length the voice's. Slid in time like any block; its waveform on the block and its words under it, each word where it is spoken.
- **For watching and timing only.** In the game the face plays apart from the body, so a line block changes nothing in the clip Apply writes: the body clip stays body only. The line's start is kept in the record (`{ "step": "line", "start": 1.2, "line": ... }`), so the timing travels with the clip to EDGEdirector.
- **The lip sync is edited in one place**: the line block's **Open in Lip Sync** opens the Lip Sync editor on that line; the timeline never edits curves.
- **The head on the body**: the Lip Sync tab's head and face solve (`webview/lipsyncHead.ts`, `faceSolve` in lipsync-core) in the animation view, on the body's head bone, with the voice played on the transport's clock. **Unverified**: whether a character's body export carries the head's face bones, or the head is a second model placed on the head bone; a short check comes first.
- A character with no head in the export (V: the game builds V's head from the save) shows the line on the head picked in the Lip Sync editor.

## The data

Blocks are steps in the clip's record, as AE1 keeps every edit, so the record, Undo, Apply, the MCP tools and EDGEfab's reading stay as they are:

```json
{ "step": "anim", "track": 0, "start": 0, "length": 10, "clip": "base", "from": 0 }
{ "step": "anim", "track": 1, "start": 2, "length": 3, "clip": { "file": "...\\walk.anims", "name": "walk" }, "from": 0, "bones": ["Hips", "LeftUpLeg", "..."] }
{ "step": "move", "track": 2, "start": 3, "length": 2.5, "on": { "ik": "RightHand" }, "weight": 1,
  "keys": [ { "at": 1.2, "place": [0.31, 1.82, 0.12] }, { "at": 2.5, "place": [0.33, 1.95, 0.10] } ],
  "ease": ["out", "smooth"] }
{ "step": "blend", "track": 2, "start": 5.5, "length": 2, "ease": "smooth" }
{ "step": "end", "at": 8 }
```

- `anim`: `clip` is `"base"` (the clip as made) or another clip; `from` is where in that clip the block starts, so a cut piece keeps its frames; `bones` limits it (left out: all).
- `move`: `on` is `{ "ik": "RightHand" }` (the arm by IK), `{ "bones": ["Head", "Neck"] }` or `{ "group": "rightFingers" }`. A key's `at` is from the move's start and holds only `place` (a hand or foot, in the character's frame, as AE1's `move` is) and `turn`. With n keys there are n segments: from the start to the first key, and between keys; after its last key a move holds it to its end; a key at `at` 0 replaces the start taken from what shows through.
- `blend`: its `ease` is one of the transitions.
- Transitions, for segments and blends alike: `smooth`, `linear`, `in`, `out`, `hold`.
- `mode` is `replace` (left out) or `add`; `weight` defaults to 1. `end` is written only when the marker was dragged.
- A record from before the timeline (no `anim` step) reads as the clip as made on track 0 under its steps.
- Order: per frame, tracks from the bottom up, each block on what shows through below it; pins last, so a pin holds a foot whatever a block does.

## TL1 as built (2026-11-25)

In anim-core, with no Node imports, so the page runs the same code for the live preview (its browser bundle is 24 KB):

| Part | Where |
|---|---|
| The blocks, the rules, the rig profile, jumps | `packages/anim-core/src/timeline.ts`: `evaluateTimeline(base, steps, { sources })` gives the frames, the profile and the **jumps** (seconds, the ruler's ticks); `rigProfile`, `withBase`, `isTimelineStep` |
| The pose math, moved out of `edit.ts` so a page can bundle it | `src/pose.ts`: vectors and quaternions, `Frames`, forward kinematics, two-bone IK, the bone groups |
| Records | `applyEdits` runs a record's timeline steps first (each animation block's clip read beforehand), then the other steps on the result, pins last. A record with no timeline steps runs as before |
| The check | `npm run check:timeline` in `packages/anim-core` after `npm run build` there: 34 checks on made-up rigs, a person's and an AV's, no game needed |

Settled while building, within the agreed rules:

- **Relative keys** (degrees about the character's axes, metres along them: the form an assistant writes) are a change from **what is beneath the move** at its start, not from its start: a blend before a move would otherwise move where its keys land, and its jump with them. Poses (quaternions and places: the form the 3D handles will write) are where the bone goes.
- **A move's start is the frame before it**, so its first frame is already on the way and nothing stalls for a frame. **A key at the move's end** lands on its last frame, since the frame at its end is the next block's.
- **A blend's two ends both ride the live motion**: it fades the earlier pose's offset from the motion below into the later one's, so a swaying spine keeps swaying through it and the raised arm comes down into the moving animation.
- **The elbow or knee keeps the way it pointed** at the move's start, in the body's frame, so it never flips as the arm straightens; a limb that starts straight bends elbows back and knees forward. Found: near full stretch the arm solver swings the elbow fast for a small change of the hand's place. That is how IK behaves, but a move from a straight arm starts with a quick elbow.
- **A jump** is a bone turning or sliding at a block's edge far more than in the frames either side of it (over 3 degrees or 2 cm, and 2.5 times its neighbours): a fast start that carries on is not one.
- **The clip as made** is an animation block like any other, written into the record when the timeline first changes it (`withBase`); a timeline with no animation block shows the rest pose.

## TL2 to TL4 as built (2026-11-25)

| Part | Where |
|---|---|
| The timeline under the animation view, on a project's made clip | `webview/animTimeline.ts`, mounted by `webview/animViewer.ts` between the view and the transport, with a **Timeline** button in the view's bar to hide it; its styles at the end of `media/cr2w/editor.css` |
| Live preview | The page reads the clip as made (and each animation block's clip) through the host's `animsEditClip` (anim-core's `editSourceGlb`), runs `evaluateTimeline` on each change (anim-core's `clipData.ts` reads a `.glb` from bytes with no Node imports) and plays the frames in place of the applied clip; the length shown follows the end |
| One step list | The timeline and the Edit tab share it: a change in either shows in the other, and **Apply** in either sends it (`editPanel`'s `steps`, `setSteps`, `choose`, `apply`, `dirty`) |
| Saved as you go (the owner, 2026-11-28) | The list, while it differs from the applied steps, is kept in the clip's record as `draft` (anim-core's `saveDraft`, written by the host 0.4 s after the last change through `animsEditDraft`), so a tab closed before Apply loses nothing; the tab opens again on it, waiting for Apply. Apply, Undo and Redo clear it (`editClip`); Revert takes it out. The timeline's own Undo stack is not kept. MCP `anim_edit_info` shows it, and `anim_edit` stops over it without `overDraft` |
| Grabbing (TL4) | A click near a joint grabs it, with three.js's TransformControls: **Move** (W) for a hand or foot (the arm or leg by IK) or a sliding bone, **Turn** (E), **Let Go** (Esc). A drag keys the move under the playhead that drives the bone (the selected one first), else makes a move around the playhead (1 s either side) on a free track with its 0.5 s Smooth blend after it. The key is the pose, as TL1 keeps it: an arm's or leg's end in its chain's frame, any other bone's local turn or place |

How it works on screen:

- **Lanes:** one per track, the highest on top (it wins), each with its checkbox; right-click a lane for **Only This Track**, **All Tracks**, **Move Up**, **Move Down**, **Rename** and **Add Blend Here**. Dragging a block up or down moves its whole lane, as in EDGEwave's mix.
- **Blocks:** an animation block is a plain bar with its clip and stretch, a move shows its keys as diamonds, a blend is hatched. The selected block's settings are in the bar above the lanes: start and length; an animation block's from, bones (a group) and Replace or Add with a weight; a move's transition into each key, a key's time, Delete Key.
- **Editing:** drag a block sideways (it stops at its neighbours on the lane), an edge to trim it (an animation block's left edge keeps its frames where they were; a move's keys stay where they are in time), a diamond to move a key. Snap is to frames, block edges, the playhead and the end; Alt holds it off. **S** splits at the playhead, **Delete** removes, **Ctrl+C** and **Ctrl+V** copy and paste at the playhead, **Ctrl+Z** and **Ctrl+Y** (or ↶ ↷) undo on the timeline; the wheel scrolls, Ctrl+wheel zooms, **Fit** shows it all.
- **Add:** Move (on the grabbed bone, else the right hand), Blend, an animation block of another made clip, a game clip (set and clip by name) or the clip as made, at the playhead.
- **Ruler:** the playhead (click or drag to scrub), red ticks at the jumps (a click adds a blend after the block that ends there, else before the one that starts there, on its lane when free), and the end marker (drag it; a double click gives the end back to the last block).
- **The clip's other steps** (pins, keys, layers, trim, loop) are drawn in a **Steps** lane as marks; a click names the step and **Edit It** opens it in the Edit tab's form.

Settled while building:

- **A jump counts only what a block's edge adds** to the motion below the block (anim-core's check: a step already in that motion is not one). The harness found a game clip whose pinky turns 5.8 degrees in one frame at 1.4 s, where a move without keys started; it was marked as a jump before.
- **A click on a joint both grabs it and fills the Edit tab's form**, when the form has a bone: before, the form took every click while the Edit tab was open, and nothing was grabbed.

Not built, or not as the screen sketch has it:

- **The clip's other steps are not in the live preview:** the preview runs the timeline only, and says so while those steps are there; Apply puts them on top, as before.
- **The detail pane under a splitter** is the bar above the lanes for now; a grip above the timeline sets its height (kept per window).
- An animation block made from a prompt through Make, or from a `.glb` file, is not in Add yet (the Clip tab makes the clip; then Add, a made clip).
- Unverified: whether VS Code takes Ctrl+Z inside the webview for its own Undo before the timeline sees it (the ↶ and ↷ buttons work either way); whether a key made on a lower track lands right when an upper track turns the arm's anchor (the key is read from the view's pose).

Checked: anim-core's checks (`check-timeline` 35 of 35, `check.mjs` all pass against the game), REDcode's unit checks and type checks, and the page in Chrome on Probe D's made clip (`docs/testing.md`, Animation Timeline TL2 to TL4).

## Choosing bones, and finding and using game clips (the owner, 2026-11-26)

The owner's aim: work on part of the body (a hand closing into a fist) by picking just those bones, finding a game clip or a made one that does it, and laying it on them. The data model already allows it: an animation block plays on a group or on a list of bones (`group`, `bones`), and the **On** list in the timeline's bar picks one of the named groups. What is missing is choosing a set of bones by hand, and finding the clip.

### Finding and using game clips

- **Use in Timeline** (built 2026-11-26): a **Use** button on each clip row in the animation view's Animations tab. It puts that clip on the timeline of the made clip last worked on in another tab, at its time marker, on a new track, and shows that tab. A clip of a project file goes by its game path. With no made clip open, it says to open one. The host keeps which pages have a timeline (`timelineHere`) and which tab was active last.
- **Clip search** (built 2026-11-26): in the timeline's **Animation: a game clip…** form, a search box over every game clip's name and set path, with its length, its set and how its rig fits; a click fills the form, a double-click or **Add** adds it, **Open** plays it in its own tab on its own body (the preview; Use there brings it back). As built:
  - The probe (`tools/probes/anims/clip-index.mjs`): REDbridge's `archive.list` with `extension: ".anims"` lists the game's 14,016 files in 4 s; `anims.info` reads their 146,814 clips in 129 s; the index is 7 MB. 736 rigs: body clips are on man_base (16,662), woman_base (16,226), man_big, and V's rigs; the head skeleton rigs hold face clips.
  - `src/clipIndex.ts` (no VS Code imports): `buildClipIndex` (a failing batch is read file by file), `loadClipIndex`, `searchClips` and `isPersonRig`. The index sits in the game cache (`<cache>/mesh/game/clip-index.json`), which a game patch empties.
  - The ask: the first search says the clips are not read yet and offers **Read Clips** (about two minutes), with a cancellable notification. It is not a modal question: the button says what it does, and nothing leaves the PC.
  - Search: every word must be in the clip's name or its set's path. Ranked by fit (this rig; a person's rig, the same bones by name; another rig, dimmed), then by words in the clip's own name, then by shorter names. 60 shown, with the count. The search runs in the host: 10 to 30 ms.
  - Found on the way: the photo mode sets (`photomode__male__idle.anims`) hold one-frame hand poses such as `idle__fists` and `idle___fist_in_hand`, the simplest fist to lay on a hand.
  - The form now has its own row under the timeline's bar, so a redraw keeps its focus, and it stays open while the time marker moves.

### Choosing bones (draft, the owner's decisions below)

- In the **Bones** tab: a click selects one bone, Ctrl+click adds or takes one out, Shift+click a range in the tree; selected rows lit yellow. Ctrl+click on joints in the view does the same.
- Under the list, icon buttons: **Grow** (the next ring of connected bones: parents and children), **Shrink**, **Children** (everything below: RightHand and Children is the whole hand), **Only** (the view shows those bones, the body see-through), **Clear**, and a list of the named groups to start from.
- Using it: **Lay a clip on these bones** (Add, an animation, played on the selection), and **On: the selected bones** in a block's bar.
- **Uthana:** it cannot make a motion for one body part (its documentation), so **Make for these bones** generates the whole body and keeps the selected bones. Whether its fingers move in any detail is unverified: one paid generation answers it, asked of the owner first.

**Agreed by the owner on 2026-12-02**, each as recommended: (1) selection lives in the Bones tab, and Ctrl+click on joints; (2) the buttons as above; (3) Only as a see-through body with the selected bones bold; (4) Uthana for a hand: generate the whole body and keep the selection, after the one paid probe, asked of the owner before it is spent. Built in TL10.

**As built (2026-12-02, hand test pending, `docs/testing.md` Choosing bones):** "chosen" bones, kept apart from the grabbed one. In the Bones tab a click chooses one bone and grabs it, as before; Ctrl+click adds or takes one out; Shift+click adds the range of rows shown between the last one clicked and this one. Ctrl+click on a joint in the view does as Ctrl+click in the tab (on a made clip). Under the list: **Group…** (the rig profile's named groups, to start from), **Grow** (the parents and children of the chosen bones), **Shrink** (the chosen bones next to one not chosen go), **Children** (every bone below), **Only** (the body at 18 percent, the other joints and lines hidden), **Clear**, and the count. Chosen rows are lit yellow and their joints drawn as bold yellow dots over everything. Using them: a block's **On** list offers "N chosen bones" (the block's `bones`), and the Add form's made and game clips have **On N chosen bones**, ticked while some are chosen, so a clip goes on them alone. Nothing new in the record: an animation block's `bones` was there since TL1. Not built: **Make for these bones** (decision 4's paid probe first), the selection in a game clip's own tab beyond the Bones tab (copy and paste needs it next).

## The phone scene (the owner, 2026-12-02)

The goal this part of the timeline works towards, as [The Speaking Scene](speaking-scene.html) is TL6's: **in the owner's EDGEmobile mod Chooms, V takes out a smartphone and looks down at it in their hand**, in first person. It needs V's arms and hands to look right, the phone in the hand and V's view looking down at it. Requests from other tools that serve it should name it.

| # | Step | Needs | State |
|---|---|---|---|
| 1 | A clip for V, made or from the game, played on V in the game | AT4 ([Clips for V](../testing.html#clips-for-v-at4-redcodes-side)), the EDGEanim pack, REDnode's `world.useWorkspot("player")` | **Works** (the owner, 2026-12-01: `wave_v` and `hands_vw` played on V, the view straight ahead, both arms in REDcode's view) |
| 2 | Relaxed, natural hands: Uthana's fingers come out stiff and crooked | [Copy and paste](#copy-and-paste-proposed-2026-12-02) of a game clip's hand, [hand poses](#hand-poses-ae4-proposed-2026-12-02), choosing bones (above) | Agreed (TL10, 2026-12-02), not built. Today: **Use** and **On** a hand group, by hand ([Choosing bones](#choosing-bones-and-finding-and-using-game-clips-the-owner-2026-11-26)) |
| 3 | The phone in V's hand from the moment it is taken out | TL8, the prop lane (REDcode #41) | Agreed 2026-12-05 as PS3 ([the plan](#the-phone-scenes-plan-agreed-2026-12-05-after-the-phone-probe)), not built |
| 4 | V's view looking down at the phone | TL9, V's camera lane (REDcode #40), and a first person view in REDcode's animation view | Agreed 2026-12-05 as PS2 and PS4, not built |
| 5 | Arms only, if the game takes a phone clip as V's first person arms over the body (as weapons do) | Arms-only clips ([EDGEanim](animation-tools.html), the owner's note of 2026-12-01) | Noted; whether the phone needs it is open |

**The functional requirement (the owner, 2026-12-02):** in Chooms, a first person view of V pulling a smartphone into view and looking down at it in their hand.

**The research goal, and its most promising path:** graft the right arm's motion from the game's crowd phone clip onto a clip for V, with the copy and paste above (the arm with **Children**, from `RightShoulder` down, over the stretch where the phone comes up and is looked at). The arm bones are the same on V's skeletons, by name (Probe E: V's rigs have man_base's 71 body bones, plus about 80 control bones), so the paste needs no mapping. The clips, found again on 2026-12-02 (from REDnode's request, REDcode #41):

| What | Set | Clip | Notes |
|---|---|---|---|
| The crowd's phone clip, woman: **the first to try** (the owner's V is female, and it is the one the owner saw in earlier tests) | `base\animations\npc\generic_characters\female_average\interactive_scene\generic_female_average__stand__2h_on_sides__01.anims` | `stand__2h_on_sides__01__wait_long__01` (animation 21) | 32.17 s, on woman_base; `phone_on` at frame 124 (about 4.1 s) equips `Items.crowd_cellphone` to `AttachmentSlots.WeaponRight`, `phone_off` at frame 660 (about 22 s). Read on 2026-12-02 |
| The same, man: tested too, at the end, for V's male body | `base\animations\npc\generic_characters\male_average\interactive_scene\generic_male_average__stand__2h_on_sides__01.anims` | `stand__2h_on_sides__01__wait_long__01` (animation 287) | The same length and frames. Read on 2026-12-02 |
| V looking down at a hand (the camera's source, TL9) | `base\animations\player\interactive_scene\mq061_00_take_shard__player_female.anims` and `__player_male.anims` | `mq061_00__stand__2h_on_sides__01__take_shard__01` | V's own clip: REDnode's V phone test saw the view look down at the hand with it |

**Previewed whole in REDcode's animation view (the owner, 2026-12-02):** the goal includes TL9's first person view, so the head, V's camera and the arm play together in REDcode before the game: what V sees as the phone comes up and the view looks down, from the camera's two joints as the game places them. The owner's name for REDcode's animation work with the in-game pack is **EDGEanim** (2026-12-02, in place of the working name REDcode Animator; [EDGEanim](animation-tools.html)).

To find out on the way: whether the arm alone holds the phone where V's body and camera need it (the NPC's chest, spine lean and head tilt differ, so the spine and neck may need copying too, or a move on the shoulder); whether Apply works V's arm control bones out again from a pasted arm (unverified for an edited clip); and the camera lane (TL9) to look down at it.

The order, agreed 2026-12-02 (decision 14), after the next release: step 2 (choosing bones, copy and paste, the hand pose probe), then step 4 (the first person view and the camera lane, since the look down is the scene), then step 3, then step 5 if the probe of the game's own phone clips says so.

**The phone probe (2026-12-05, before TL9 and TL8 are designed; [testing](../testing.html#phone-probe-the-phone-scene)):** two shortcuts tried in the game side by side. P1: V's own shard clip with a phone as its item (one field). P2: the crowd's phone clip retargeted onto V by anim-core (the owner's question: does a retarget reach the goal without making an animation?), with its two events added by hand. Found before the game: P2's view **does not look down**. V's camera joints are among the control bones anim-core holds still, as V's own clips hold them, so the view stays 4° down while the head drops; a retarget carries the arm, the hand and (with its events) the phone, not the look. So TL9's first form may be small: **the camera following the head** for a clip from an NPC (worked out from the head's turn, with an offset), and **copied from a game clip** (P1's) for a view set on purpose.

### Copy and paste (proposed 2026-12-02)

The owner's simple flow: open a game clip, select the hand, Ctrl+C, go to the made clip, Ctrl+V, and move it where it is needed on the timeline, the bones matched by name. The owner noted that copying bones and copying a clip are different things. So **what was selected last decides what Ctrl+C copies**, and the status line says what was taken:

| Selected at Ctrl+C | Copied | Ctrl+V puts at the playhead |
|---|---|---|
| A block on the timeline | The block: its clip, stretch, bones, mode and weight | The same block on a free track (built: TL3, inside one timeline) |
| Bones only, in the 3D view or the Bones tab | Their **pose** at the playhead: a still | A **held pose** on those bones: a move with one key held to its end, a blend in and out, its length dragged to cover any stretch |
| Bones and a range on the ruler | Those bones' **motion** over the range | An **animation block** of the source clip, `from` the range's start, its length, `bones` the selection |

- The status line names it: "Copied: a pose of RightHand and 19 bones below, at 1.20 s, from idle__fists"; "Copied: block wave_v, 2.4 s, on rightHand".
- When a block and bones are both selected, the place clicked last decides (the track area, or the 3D view and Bones tab).
- A click on `RightHand` in the Bones tab with **Children** (above) takes the whole hand; Ctrl+click adds or takes out one bone.
- The copy is kept by the host, not one page: copy in a game clip's own tab (no timeline there), paste on a made clip's timeline in another.
- Paste matches bones by name. Bones the target's rig lacks are left out and named ("3 bones not on this rig"). From an NPC's clip to a clip for V is the case to watch: V's rigs share man_base's 71 body bones by name (Probe E), unverified for every finger.
- A pose in the record is a move with one key on each bone (`{ step: "move", on: { bones }, keys: [{ at: 0, bones: {...} }] }`); the motion is today's animation block with `bones`. Nothing new in the record.
- MCP: `anim_edit`'s steps already take both; no new tool.

**As built (2026-12-04, hand test pending, `docs/testing.md` Copy and paste across clips):** the view decides what Ctrl+C takes (`copyNow` in `webview/animViewer.ts`): a block when a block was clicked after the bones were chosen, else the chosen bones' pose (their local turns as shown at the time marker), or their motion when a range is set. The range is set by **I** and **O** at the time marker (the view, the transport, the Bones tab) or Shift+drag on the timeline's ruler; it shows cyan on the ruler and as a chip in the transport, which a click clears. The copy goes to the host (`animsCopy`, `animsPaste` in `src/cr2wEditor.ts`), which names a game clip's motion by its set (`{ game: { set, clip } }`); one from a made clip is `{ made }`, the clip as applied. Paste (`pastePose`, `pasteMotion`, `pasteBlock` in `webview/animTimeline.ts`): a pose is a move with one key held 1 s with 0.25 s blends in and out, cut to fit near the clip's end as a new move is; a motion is an animation block on a new track; a block from another made clip plays that clip as applied where it played "base". A move whose bones the clip's rig lacks is refused and named. Turns only: a pasted pose leaves the bones' places as they are. anim-core's `check:timeline` checks both pastes (41 of 41).

### Hand poses (AE4, proposed 2026-12-02)

The [Animation Editor's](animation-editor.html) AE4 spike, asked by the owner on 2026-12-01: find the game clips with good hands, and offer them as poses in one click. A "game clip" is one of the game's own animations (a named clip in an `.anims` file: bone turns and moves over time), and a hand pose is its hand's joints at one moment of it. Agreed with the owner on 2026-12-02 as below.

- **Probe (once, by the REDcode session):** search the clip index for hand poses on man_base and woman_base: the photo mode sets' one-frame poses (`idle__fists` and `idle___fist_in_hand` found already), NPC clips with relaxed hands at rest, pointing, and NPCs **holding a phone**. Measure each candidate's finger and thumb bends at the chosen moment, look at it in REDcode's view, and keep the best per pose and body.
- **What ships:** a reference only (the set, the clip and the moment, per pose and body), never the angles: they are read from the modder's own game when a pose is used, as the rule on game data asks.
- **In the view:** with a hand grabbed (the wrist, or the Bones tab), a **Hand pose** list in the view's corner beside Fist: Relaxed, Fist, Open, Point, Phone grip. A pick puts a held pose on the hand's 19 bones (the five `InHand` bones, the thumb's base among them, and every finger joint) at the playhead, with a blend in and out, its length dragged, as a pasted pose. The wrist is left out by default, so the arm's motion stays the clip's; **With wrist** takes the pose's wrist turn too (a phone grip may need it).
- **Amount:** a slider from the hand as it is to the pose. **Fist** becomes this slider on the game's fist, and **Curl** the same on one finger, in place of today's bends by hand (which bend the thumb outward and the middle joints too little: the owner's R4, 2026-12-02).
- **Your own:** copy and paste (above) takes a pose or a stretch of motion from any clip; **Save as hand pose** adds a pose to the modder's own list (a reference to its clip and moment, kept in the modder's settings).
- **Bodies:** the man's poses on man_base and V's male body, the woman's on woman_base and V's female body, by bone name. One body's pose on the other turns the same joints; whether that looks right is the probe's to check.
- **MCP:** a step `{ "step": "pose", "pose": "fist", "hand": "right", "at": 1.2, "length": 2 }` in `anim_edit` (stored as a move on those bones, as a pasted pose is).
- **Not known until the probe:** a clean phone grip and a good relaxed hand on the woman's clips. Any the game lacks are posed once with Curl and saved as poses. Holding the phone itself is TL8: the grip only shapes the hand.
- **Checked by:** anim-core's check (a held pose matches its game clip's moment within 0.1 degree), then a hand test on `hands_vw`: Relaxed held over the whole clip, then Phone grip, played on V in the game.

#### The probe and the first part, as built (2026-12-02)

The probe (`tools/probes/hand-poses/probe.mjs`) read every clip of the four photo mode sets per body and the crowd's phone clip, both hands, and measured each finger joint's turn from the rest pose:

| Found | |
|---|---|
| The photo mode sets hold the game's preset hands | The same turns in the man's and the woman's sets (0.03 degrees apart at most); many clips share one preset |
| **Fist** | One preset, `action_hook_punch` (frame 0) holds it on both hands: the middle finger 76, 66 and 67 degrees, the thumb 24 and 67, and the thumb's base (`InHandThumb`) 44. Today's Curl never turned `InHandThumb`, which is why its thumb went outward (R4) |
| **Relaxed** | Right: `idle_posing_02`; left: `action__handgun` (the index 58 to the pinky 91, summed over its joints) |
| **Open** | Right: `idle_cigarette_03`; left: `idle_stand_01` |
| **Phone grip** | The crowd's phone clip at 13 s, the right hand (the index more bent than the others, round the phone). None for the left |
| **Point** | None: the best still bends the index 60 to 100 degrees. Posed with Curl and saved, when Save as hand pose comes |

Built (hand test pending, `docs/testing.md` Hand poses): anim-core's `handPoses.ts` (the references, `handBones`, `handBodyOf`, `readHandPose`, which exports the set once into the game cache and reads the 19 hand bones and the wrist at the moment); the host's `animsHandPose` (`AnimMaker.handPose`, the made clip's body); in the grabbed hand's corner, **Pose** (Fist, Relaxed, Open, Phone grip), **Amount** (0 to 1, from the hand as shown to the pose) and **Wrist**, and **Curl** on a grabbed finger now turns that finger and its `InHand` bone toward the game's fist (right) or the game's open hand (left). They set keys at the playhead through the timeline's grab, as before. anim-core's `npm run check:hands` passes: every pose read for both bodies and hands, the fist's angles as measured, and a fist held by a move on the 19 bones plays the game's moment within 0.023 degree over the move. Not built yet: Save as hand pose and the MCP `pose` step (choosing bones and copy and paste are built, above).

## Built on what exists

| Part | From |
|---|---|
| Two-bone IK, turns in the character's frame, easings, the edit list, `editClip`, the record | AE1 (`packages/anim-core/src/edit.ts`) |
| The Edit panel, the bone marker, picking a joint, Apply in place | AE2 (`webview/animEdit.ts`) |
| An animation made from a prompt | AT2's Make (`src/animMake.ts`) |
| The timeline's lanes, ruler, checkboxes, lane moves, splitter and selected block's bar | EDGEwave's A2 Mix (`webview/editor.ts`, `media/editor.css` in EDGEwave), copied with a note of the source version; trim, snap, split, blends and jump ticks added in the same look; a shared timeline package later (decision 6) |
| Rotate and move handles | three.js's TransformControls, on a bone |
| Live preview | AE1's frame math made to run in the page (it has no Node needs but `Buffer` in writing the file), so the page plays the blocks on the clips' keys while the modder works |

## Stages

| Stage | What | Checked by |
|---|---|---|
| **TL1** (built 2026-11-25, its check passes) | The three blocks in anim-core: animation blocks (pieces keeping their frames, chosen bones), moves (start from what shows through, keys of place and turn, stretches with their transitions, IK keeping the hand's turn from below), blends into the live motion, the rest pose under everything, tracks from the bottom up, weight and Add, the end; the frame math also running in a page | anim-core's check: a move touching another starts on its last pose; after a gap it starts on what shows through (a piece of a cut clip); a blend has no step at either edge and ends on the moving animation; a cut piece plays its own frames; nothing below gives the rest pose; a hand reaches its key's place within 1 mm; a raise and a turn on the same hand both show; on the same thing the upper track wins; weight 0.5 is halfway |
| **TL2** (built 2026-11-25, hand test pending) | The timeline under the view, showing today's steps as blocks and marks, with live preview; click a block to change it in the bar | A hand test |
| **TL3** (built 2026-11-25, hand test pending) | Blocks made and edited on the timeline: Add (move, blend, animation), drag, trim, split, keys as diamonds with their transitions, jump ticks, the end marker | A hand test |
| **TL4** (built 2026-11-25, hand test pending) | Grabbing a bone in the 3D view: handles, a key at the playhead, a new move with its blend when none is under it | A hand test |
| **TL5** | The same page in the game through the EDGEanim pack (AE3), and the MCP tools for blocks | A hand test in the game |
| **TL6** | [A line on the timeline](#a-line-on-the-timeline-tl6): the Line lane, the head on the body with the face moving to the voice, Open in Lip Sync. Needs TL1 to TL4 and Lip Sync L2 | The check on the head's bones first, then a hand test: Judy walks, gestures and speaks a made line |
| **TL7** | Any rig (REDcode #37, from EDGEfab's F7a animated props, 2026-11-26): a prop's mesh drawn on its rig from a GLB skin; rigs beyond `man_base` and `woman_base` passed by path through anim-core and the `anim_*` tools; a clip from nothing (the rest pose for a chosen length as the clip as made); `REDcodeApi.openAnimationEditor({ rig, mesh, clip? })`. The `.rig` the game needs comes from REDbridge (#14's rig import from the same GLB), found by its skin GLB at the same path under `source/raw`. Timed before EDGEfab's F7a; a short design section first | A test prop from EDGEfab: a part turning on its bone, applied and played in the game |
| **TL8** (asked, not agreed) | [A prop lane](#asked-a-prop-lane-and-vs-camera-redcode-40-and-41) (REDcode #41): the clip's `animAnimEvent_WorkspotItem` events as marks, added, moved and removed | anim-core's check on a game clip's events kept through Apply, then the phone in V's hand in the game |
| **TL9** (asked, not agreed) | [V's camera lane](#asked-a-prop-lane-and-vs-camera-redcode-40-and-41) (REDcode #40): where V looks, keyed or copied from a game clip, drawn in the 3D view, with a first person view in REDcode (the owner, 2026-12-01) | The view looking down at the hand in the game |
| **TL10** (agreed 2026-12-02, next after the release) | Hands for [the phone scene](#the-phone-scene-the-owner-2026-12-02): choosing bones, [copy and paste](#copy-and-paste-proposed-2026-12-02) across clips, the [hand pose](#hand-poses-ae4-proposed-2026-12-02) probe and list (the editor's AE4) | anim-core's check (a pasted pose holds within 0.1 degree; a pasted motion is the source's frames on those bones only), then a hand test on `hands_vw` played on V in the game |

## Asked: a prop lane and V's camera (REDcode #40 and #41)

Asked by REDnode on 2026-11-30, at the owner's ask, for a phone clip in EDGEmobile: V takes out a phone and looks at it. Neither is agreed or placed in the order yet; this section is where their design goes.

**What there is today:**

- A made clip has **no events**: the fit writes none (`packages/anim-core/src/fit.ts`), and the editor never reads a clip's `events`. So a clip made from a game clip that equips a phone loses the phone.
- V's camera bones are **worked out from the body** (`packages/anim-core/src/controls.ts`). The camera's aim comes out 10 to 85 cm off, and nothing lets the modder set it.
- REDnode found (its `docs/world.md`, "V's first person view in a clip") that V's view follows two joints, `Torso_fppCamera_Aim_JNT` and `Torso_fppCamera_Target_JNT`, and not the head, neck or eyes.

**The shape, as a first sketch:**

| | A prop lane (TL8) | V's camera lane (TL9) |
|---|---|---|
| On the timeline | A lane of marks, as the Line lane is: Equip (an item, a slot) and Unequip (a slot), or "until the end" | A lane of keys: a look-at point and the aim's place and tilt |
| In the record | `{ "step": "prop", "at": 4.1, "equip": "Items.crowd_cellphone", "slot": "AttachmentSlots.WeaponRight" }` and `{ "step": "prop", "at": 22, "unequip": "AttachmentSlots.WeaponRight" }` | `{ "step": "camera", "keys": [ { "at": 1, "look": [x, y, z], "aim": ... } ] }`, or `{ "step": "camera", "from": { "file": ..., "name": ... } }` to copy a game clip's |
| In the clip | The game's own `animAnimEvent_WorkspotItem` events, written on Apply | Keys on the two joints, in place of the worked-out ones |
| A clip that has them already | Its events read into the lane | Its two joints' keys shown as the lane's keys |
| In the 3D view | The item's mesh on the slot's bone between the two marks, when the item leads to a mesh | A line from the aim to the target; later a view from V's eyes |
| Only for | Any rig with the slot's bone | V's rigs |

**The owner's input (2026-12-01, from the Clips for V test):** in the game, `hands_vw` showed V's first person view turned about 30 degrees while the body faced ahead (a fault of the fit, fixed the same day: the camera's bones hang from the Root, which a GLB's motion started turned). The owner asks for:

- **A first person view in the animation view** when a clip for V is open: what V's camera sees, placed and aimed as the game places it, since V's view is not tied to the head's place in every scene.
- **Two lanes for V:** one for the head's place, and one for the first person camera (where it is and where it looks), each keyed over the clip.

The camera lane is TL9's. The head is a body bone, so its lane could be moves on the head and neck shown as a lane of their own; to settle in the design.

### The phone scene's plan (agreed 2026-12-05, after the phone probe)

The phone probe passed (both clips played as described) but neither clip is usable as it is. The owner's way: **a clip for V from V's own standing clip, the NPC phone clip's arm and hand pasted over a stretch of it, the head and view posed to look down, and the phone spawned in the right hand**, all seen in REDcode before the game. The owner then widened it (2026-12-05): EDGEanim should **find workspots, play them on V, show them in third and first person, and animate the camera**, which can also show V's body. Agreed the same day with every recommendation below. Five stages, in this order:

| Stage | What | Built on |
|---|---|---|
| **PS0** Workspots | **Find Workspots** by words (their names and the clip names they play). A `.workspot` opens on a **workspot view**: its entry tree as a readable list (sequences, random picks, a clip with its transition in and its idle after), a body picker (the bodies its `finalAnimsets` has, such as `man_base`, `man_big`, `woman_base`, and **V**), and **Play**, which runs the entries in order as the game would, with their blend times. On V each NPC clip is fitted to V's skeleton live, in memory, nothing written | The workspot's `workspotTree.rootEntry` and `finalAnimsets` (per rig: its `.anims` files); `fitFor` |
| **PS1** Make for V | On a game clip, or a workspot entry or a stretch of its sequence, **Make for V** (V's man or woman body): the clips fitted onto V's skeleton by `fitFor` as blocks on a new made clip's timeline, with their item events kept, no service, no key. The probe did this by script (`phone_v`) | `fitFor`, `addClip`, the timeline's blocks |
| **PS2** Views (TL9a) | Three views in the animation view: **Orbit** (third person, as today), **Eyes** for a clip on V's skeleton (the camera at `Torso_fppCamera_Aim_JNT`, looking at `Torso_fppCamera_Target_JNT`, a field of view setting, default 80° (unverified: the game's default and whether it is horizontal), the head hidden as the game hides it in first person, and V's body drawn below it, so a look down shows the chest, legs and feet), and **Shot**: a camera of REDcode's own, keyed on a lane of its own, to watch V's body from outside. Shot keys stay in the record and are never written into the clip | A three.js camera on two joints; the Shot lane as the timeline's lanes |
| **PS3** The phone (TL8), built 2026-12-06 but Paste (see PS3's Props lane as built, below) | A **Props** lane: an **Equip** mark (an item from a TweakDB search, a slot from a list, `AttachmentSlots.WeaponRight` first) and an **Unequip** mark. Kept as steps in the record, written on Apply as the game's `animAnimEvent_WorkspotItem` events (PP1 and PP2: these fire on V through `world.useWorkspot("player")`). In the 3D view and in V's eyes, the item's mesh hangs on the slot's bone between the marks. **Paste** of a range from a game clip offers its events in that range too, so the NPC clip's `phone_on` comes with its arm | The item's mesh found from its record through the factory (for `Items.crowd_cellphone`: entity name `crowd_cellphone`, the mesh `int_accessories_001__cellphone.mesh`, traced 2026-12-06); events written through the file's JSON (a patch cannot add a handle to an array: found in the probe) |
| **PS4** Where V looks (TL9b), built 2026-12-06 (see PS4's view as built, below; the switch is off until the modder turns it on) | The camera's two joints follow the **head** (a switch, on for a made clip): the view is worked out from the head's turn each frame, with the offset the reference clip has, so a move on the head and neck turns the view with it. A **View** lane adds a look offset on top, keyed (up, down, left, right, tilt), for a look the head does not give. Written as keys on the two joints on Apply | `controls.ts` holds the joints today; the head's own moves are TL2 to TL4's |

**Why the head leads:** the owner poses the head to look down; with the view following, one move does both, and the body in third person looks right too. The lane is for the cases where the eyes look further than the head turns.

Decisions 15 to 18 below were agreed with this plan.

**EDGEphone's screen on the phone (the owner, 2026-12-08, on EDGEweb's results page):** "We can warp to the screen first and see how it looks." EDGEphone's content is drawn as a REDnode overlay, warped onto the four corners of the held phone's screen each frame, before trying a real texture on the mesh. The warp and the phone's own cursor are REDnode's and EDGEmobile's work. REDnode's `world.surface({ window, entity, offset, euler, size, fov, flat })` already follows an item in V's hand, frame by frame. Its session's answer (2026-12-08): it passed in the game on V's drawn pistol in `AttachmentSlots.WeaponRight` (R67-1, 2026-12-05), it is experimental, and it is drawn over the game, so the hand never hides it. REDcode's part is the screen's place and V's pose holding the phone toward the eye (PS3, PS4 and the Camera track).

**The phone's screen, measured 2026-12-08** (`int_accessories_001__cellphone.mesh`, the mesh `Items.crowd_cellphone` shows; WolvenKit's export read by a scratch script, `phone-screen.mjs`): submesh 1, material `display`, is a flat face of 28 vertices on the phone's −X side. In the mesh's own space, in game axes and metres:

| | Game X, Y, Z | UV |
|---|---|---|
| Top left (as the screen is read) | −0.0080, 0.0377, 0.0723 | 0, 0 |
| Top right | −0.0080, −0.0318, 0.0723 | 1, 0 |
| Bottom left | −0.0080, 0.0376, −0.0534 | 0, 1 |
| Bottom right | −0.0080, −0.0318, −0.0533 | 1, 1 |
| Centre | −0.0080, 0.0030, 0.0095 | |

So the screen is 6.95 cm wide and 12.57 cm tall. It faces −X, its top is toward +Z, and its reading direction runs toward −Y. The whole phone is 1.6 cm thick, 8.0 cm wide and 15.7 cm tall. **Unverified:** that the mesh's space is the held item entity's frame. The `.ent`'s skinned mesh component has no offset of its own, but it is bound to `base\items\prop_base_skeleton.rig`, whose base bone the export shows turned, so a page placed by these numbers may come out turned or flipped. The first in-game try settles it, and that is EDGEmobile's or REDnode's test.

**PS0 as built (2026-12-05; [testing](../testing.html#workspots-in-the-animation-view-ps0)):** a `.workspot` opens on the animation view. `src/workspot.ts` reads its JSON (`cr2w.toJson`) into rows (Entry, Exit, Clip, Sequence shown by its idle, Random with its picks, Turn with its angle, Reaction, Fast exit) and its sets per rig (`finalAnimsets`: cinematics, gameplay, loading handles), finds each clip through `anims.info`, and exports only the sets that hold one. The bodies are V's woman's and man's when the workspot has a `woman_base` or `man_base` set (V's skeleton from V's own reference set, each clip fitted by `fitFor` when first played and kept), then the workspot's own rigs. **Play Through** walks it for someone who walks up standing: the Stand entry (else turn0), its idle, each root sequence's idle and every clip under it back to that idle (a random list's clips once each, in order; reactions and turns left out), then the exit from that idle. Clips cut from one to the next with no blend. **Find Workspots** searches paths at once, and clip names after **Read Clip Names** (`game/workspot-index.json` in the game cache, about 3 minutes once per game build, as the clip index). Copy and Use in Timeline name a clip by its own `.anims`. Not built: an NPC body's skeleton is taken from the first listed clip's set, which can be a large export on the first switch (40 s for woman_base).

**PS2's Eyes as built (2026-12-06; [testing](../testing.html#eyes-ps2)):**
- **The picker:** the animation view's bar has a view picker, **Orbit** or **Eyes**, shown only on a rig with `Torso_fppCamera_Aim_JNT` and `Torso_fppCamera_Target_JNT` (V's skeletons). A field of view box beside it is shown in Eyes, 30° to 120°, 80° at first. It is three.js's vertical field of view; the game's default and axis are unverified.
- **The camera:** each frame it stands on the aim joint and looks at the target joint, with world up, near plane 2 cm, and the orbit controls off. Frame is greyed. The orbit camera is kept aside and put back on the way out.
- **The head:** the `Head` bone is shrunk to 1/10,000 just before the render and put back for the next frame's reading, so what hangs from it is out of the way. That is the head mesh when the body has one, and the hair.
- **Kept across a rebuild:** the view and the field of view are kept across a rebuild such as Apply (`AnimsViewState.view` and `fov`).
- **Checked in Chrome** on `phone_ws_v` (V's woman's body, the harness over the real REDbridge):
  - The camera stood at 1.60 m, at the head, looking ahead and 4° down. That matches the joints in the clip, whose view stays level until PS4.
  - At 80° nothing of the body shows, since the hands hold the phone 53° below the view.
  - At 120°, the hands and the phone show at the bottom, with the floor grid.


**PS2's Shot as built (2026-12-06):**
- **The step:** anim-core's timeline step `{ step: "shot", keys: [{ at, position, target, fov? }] }`. It is kept in the record like the other steps, changes no frame (checked), and is listed in the Edit tab as "Shot camera, n keys (for watching only)".
- **Key Shot:** shown in Orbit on a clip with a timeline. It keys the orbit camera (position, target, field of view) at the time marker, in place of a key within a frame of it.
- **The lane:** **Shot camera**, under the tracks and above the Steps lane. It shows when there are keys, or while the view is Shot. Keys are diamonds: a click picks one and puts the marker on it, a drag moves it in time, and Delete or the lane's right-click menu takes it out. The menu also has Remove the Shot Camera. Each change is one Undo.
- **The view:** **Shot** in the picker. The camera eases (smoothstep) from one key to the next at the playhead, holding the first key before it and the last after it. With no keys it stays where Orbit left it and says how to add one.
- **Checked:** in Chrome on `phone_ws_v`, two keys (0 s and 10.10 s, the camera orbited between them) drew on the lane, and Shot moved the view from the first to the second as the marker went 0, 5 and 11 s. anim-core's `check:timeline` passes 53 of 53, two of them new.
- **Passed** (the owner, 2026-12-06, E1 to E5 and S1 to S5).
- **In a cutscene:** the owner asked (2026-12-06) for authors to play workspots as cutscenes through a Shot. That is EDGEdirector's: it plays workspots on its actors and has camera shots planned (D6c). Asked in https://github.com/Edgemodders/EDGEdirector/issues/3: moving shots with keys in D6c, **Shot from the Clip** reading these keys, and a REDnode call that plays a camera path frame by frame in the game. So keep the step's shape (`at`, `position`, `target`, `fov`, the view's axes) stable.

**PS3's Props lane as built (2026-12-06; [testing](../testing.html#props-ps3)), all but Paste:**
- **The step:** one per mark, `{ step: "prop", at, equip, slot }` or `{ step: "prop", at, unequip }`, with an optional `name` for the event (`item_on` and `item_off` by default). It changes no frame (checked) and is listed in the Edit tab as "Equip crowd_cellphone on WeaponRight at 3.23 s".
- **In the clip:** on Apply, `editClip` writes the marks up to the clip's end as the game's `animAnimEvent_WorkspotItem` events, each with one `workEquipItemToSlotAction` or `workUnequipFromSlotAction`, at the frame (30 a second). The marks inside a looping stretch also go into `<name>_loop`. It goes through the set's JSON (`cr2w.fileToJson` and `fromJson`), since a patch cannot add a handle. Other kinds of event the clip has stay. This is anim-core's `events.ts`: `propEvents`, `writeClipEvents` and `readClipEvents`.
- **The lane:** **Props**, under the Shot lane. An Equip is a filled flag with the item's name and a bar while the slot holds it; an Unequip is a hollow flag. A click picks a mark and puts the time marker on it, a drag moves it, and Delete takes it out. The lane's right-click menu has Equip an Item Here…, Unequip (the slot) Here for each slot held at that time, Change the Item… and Delete Mark. The first mark is made from a track's menu: **Equip an Item at the Marker…**. Each change is one Undo.
- **Picking:** VS Code's own list searches TweakDB items as the modder types (`tweakdb.search` of type Item). A second list gives the slot: the item's own `placementSlots` first, with the right hand at the top. `src/itemPick.ts`.
- **In the 3D view:** each slot's item hangs on the slot's bone (`AttachmentSlots.WeaponRight` on the bone `WeaponRight`, a child of `RightHand` that V's clips key) from its Equip to the slot's next mark. It is drawn plain grey, and in Eyes too. The mesh comes from `src/itemMesh.ts`: the record's `entityName`, then the factories (`base\gameplay\factories.csv` and ep1's, each a list of factory `.csv` files, read once per REDbridge in about 12 s), then the `.ent`'s first mesh component, or the first appearance's in its `.app`, at the component's own place on the entity. A skinned item mesh is copied with `SkeletonUtils.clone`: a plain copy drew the crowd's phone at the origin.
- **MCP:** `anim_edit` takes the `prop` step.
- **Checked:**
  - anim-core's `check:events` passes 14 of 14 against REDbridge 0.23.0 on the PhoneProbe project. It reads `phone_v`'s two events as the probe wrote them, writes, rewrites and clears events on a copy of `phone_ws_v`'s set with its motion unchanged, and runs `editClip` on a copy of the project, which wrote an Equip at frame 96 and an Unequip at 270 and kept both marks in the record.
  - `check:timeline` passes 55 of 55.
  - The lookup finds `Items.crowd_cellphone`, `Items.cellphone` and `Items.crowd_shard_a`. A weapon (`Items.Preset_Lexington_Default`) is made of parts and gets "has no mesh of its own".
  - In Chrome on `phone_ws_v`: Equip an Item at the Marker… made the lane and its mark. The phone was in V's hands at chest height from the mark on, and at the bottom of the view in Eyes at 120°.
- **Not built yet:** **Paste** carrying a game clip's events in the copied range (the NPC clip's `phone_on` with its arm); its materials (EDGEmat's renderer, as the sector view's); an offset the player's slot may add (unverified, none seen); weapons made of parts.

**The Camera track as built (2026-12-06, the owner's ask after trying PS4: "a dedicated track for the head camera so it can have its own clips, blends etc."; agreed with the three recommendations: it replaces the View lane and Head, Follow Head starts at 40% with smoothing, Look keys carry a place):**
- **The track:** a track step marked `camera: true` ("Camera", made on top by **New Camera Track** on any track's menu). Its blocks are moves on `{ camera: true }`, so they move, resize, key, delete and undo like the other blocks. They move V's first person camera only: `evaluateTimeline` leaves the Camera track out of the body.
- **Blocks:**
  - **Look:** keys of `turn` (yaw, pitch, roll in degrees: + yaw to the left, + pitch up) and `place` (right, up, forward in metres along the view's own axes, forward along the new look). Each key is a change from the camera as made, eased key to key. A look turns the camera group about the eye.
  - **Follow Head:** a move with `follow: { amount, smooth }`. The camera takes `amount` of the head's turn and place, averaged over `smooth` seconds about each frame, with its own keys on top. Its bar has **Follow head %** and **Smooth**.
  - **Blends** on the track ease from the camera at the blend's start into the camera after it.
  - With no block, the camera is as made: held on the chest.
- **In anim-core:** `camera.ts` (`cameraPlan`, `cameraPoseAt`, `cameraLookAt`, `lookOnPose`; no Node imports). `applyControlRig` keeps, per frame, the camera as made and the camera on the head, then works the track out in a second pass. The group's Aim and Target joints are held under it, so nothing else changes. `editClip` passes the plan.
- **In the view:**
  - In Eyes, a drag aims, the wheel moves the eye a centimetre a notch closer or further, a right-drag slides it, and a double-click drops the drag. The line under the view says the look as it changes. **Key View** keys it on the camera block at the time marker, or a new Look block when there is none.
  - Eyes works the track out live as Apply does, but before Apply it shows Follow Head without its smoothing, which needs the head at other times. When the track is as applied and nothing is dragged, it shows the clip's own joints, so smoothing is included.
  - **Head** is gone. An older View step becomes a block on the Camera track when the clip opens.
  - In Orbit and Shot, V's eye camera is drawn: a frustum at Eyes' field of view and a line along the look.
- **Checked:**
  - anim-core's `check:view` passes 17 of 17 against REDbridge on `phone_ws_v`:
    - Follow Head at 100% is the camera on the head, and at 40% it lies between.
    - Smoothing 0.6 s cuts the turning by a fifth.
    - A Look key of 40° down gives 40.00°, and 0.2 m forward moves the eye 0.200 m along the new look.
    - A 1 s blend goes 40°, 20°, 0°.
    - A camera step changes no body bone.
  - In Chrome on the owner's draft:
    - New Camera Track put "Camera" on top, and Add Follow Head Here made "Follow head 40%" with its bar.
    - In Eyes, a drag and three wheel notches said "28° down, 0.03 m closer", and Key View keyed it into the block.
- **Not built yet:** Game camera blocks (a stretch of a game clip's camera), and smoothing in the live preview.
- **Where the game turns the camera (2026-12-14):** the camera composition probe (K0 to K4, [testing](../testing.html#camera-composition-probe)) found that the game turns the camera group about a point 20 cm ahead of it along its parent's forward (`CameraPivot`, `[0, 0.2, 0]` in the export's chest frame), not about its origin: it shows a clip's group at `t + (I − R) p`. So REDcode works the camera out where the game shows it and writes it back as the game reads it: `applyControlRig` moves a group place read from a clip (the held one, or an exit clip's own) to `shownCameraPlace` first, and writes every place with `clipCameraPlace` at the end; the animation view moves a clip's camera group the same way when it reads it (`asGameShowsCamera` in `webview/animViewer.ts`, on clips from files, set members and the timeline's preview). Before this, a look turned about the eye in REDcode put the eye about 16 cm higher and further forward in the game (C8, C-R4). Clips applied before the fix show in Eyes as the game shows them, and are right in the game once applied again. The game's own extra 8.7° down in every reading is not modelled (unverified whether it is the player's look).

**PS4's view as built (2026-12-06; [testing](../testing.html#vs-view-ps4)):**
- **The step:** one per clip, `{ step: "view", follow, keys: [{ at, yaw, pitch, roll }] }`, listed in the Edit tab as "V's view on the head, n look keys". It changes no body bone. `editClip` hands it to `withControls`, which works V's control bones out with it.
- **On the head (follow):** the control rig learns one more rule from V's reference clip (`HeadView` in `controls.ts`). `Torso_fppCamera_Control_GRP`, the parent of the camera's Aim and Target joints (both held under it), follows `Head` at the offset it has there. A rig cached before this is learnt again once.
- **Looks (keys):** degrees from where the camera points, with yaw + to the left, pitch + up and roll, eased by smoothstep between keys (`viewLookAt`). Each is a turn of the group about the eye (`lookTurn`): the group turns in its own frame about the view's up, right and forward, learnt with the rule, and moves so the Aim joint stays where it was. So the eye stays put and only the view turns. The game's probe `cam_down_v` turned the same group and the game followed it (CD1).
- **Changed from the plan:** follow is a switch the modder turns on (**Head**), not on by default for a made clip. On by default would change the view of every clip for V made so far at its next Apply, and V's own clips hold the view still: a view fixed to the head sways with every idle move.
- **In the view:**
  - **Head** in the bar turns follow on and off.
  - In Eyes, a drag looks around, which is not kept, and a double-click looks ahead again. **Key View** keys the look at the time marker on the **V's view** lane, under the Props lane. Its keys are diamonds: a click picks one, a drag moves it, Delete takes it out. The lane's menu has Delete View Key, View on the Head (or Not on the Head) and Remove V's View Steps.
  - Eyes works the camera out as Apply will: from the head with the learnt rule when follow is on, else from the group as the clip plays it with the applied look taken back out, then the look on top. The host sends the rule with the Edit tab's info (`headView`).
- **MCP:** `anim_edit` takes the `view` step.
- **Checked:**
  - anim-core's `check:view` passes 10 of 10 against REDbridge 0.23.0 on `phone_ws_v`. On the head, the camera keeps its turn from the head on every frame, and turns up to 41° against the chest as the head looks at the phone. Without a view step the camera is as before (1e-6°). A pitch key of -60 at 4 s turns the view 60.00° down, about the eye (0.00 mm), and half way (30°) at 2 s.
  - `check:timeline` still passes.
  - In Chrome on `phone_ws_v`: at 5 s Eyes looked level with nothing in view. With **Head** on it looked down at the hands on the phone. A drag up and **Key View** made "View key at 5.10 s: 15° up", and the view rose.
- **Not built yet:** a look weight (how much of the head's move the view takes) and roll from a drag. Whether the game follows a group on the head as smoothly as `cam_down_v` is the game test's question.

**The exit clip as built (2026-12-07; [testing](../testing.html#exit-clip)).** The owner asked the same day for a proper end: in the game, Stop took the phone straight out of V's hand. They agreed this shape:
- **What gets reversed:** the clip as it plays, not each track or block. The layering rules run one way in time (a block starts from what shows through before it, a move ends on its last pose, a blend eases from what came before), so reversing tracks or blocks one by one and combining them again gives a different motion.
- **How:** the clip as applied (`<name>.glb`) is already every checked track worked out together, with V's control bones and the Camera track. Its frames are played backwards as a new made clip, `<name>_out`.
- **With a loop or a freeze:** the applied clip ends where the hold starts, so the exit starts from the held pose and leaves the hold out.
- **anim-core:**
  - `makeExitClip(bridge, project, clip, { cacheDir })`.
  - `reversedProps(steps, seconds)` reverses the marks. What the hands hold at the end is equipped at 0. An Equip at t becomes an Unequip at seconds − t. An Unequip at t puts back, at seconds − t, what the slot held before it. Marks past the end are left out.
  - The record has `exitOf: { clip, set, applied }` and `ownCamera: true`. With `ownCamera`, `applyControlRig` keeps the clip's own camera group instead of its rule, so a later Apply on the exit keeps the reversed look, and a Camera track works on top of it. Without it, the rule would move the group by up to 43°, measured on `phone_ws_v`.
  - `editClip` no longer works V's control bones out again when the steps only mark or name (prop and track steps). Those move nothing.
  - Made again, an exit whose only steps are its own marks is replaced without asking. One with the modder's steps needs their word (`EditedClipError`). Its id stays.
- **REDcode:**
  - **Exit Clip** in the Edit tab beside Edit in Blender. It is refused while steps are unapplied, and it opens the exit in its own tab.
  - After an Apply on a clip that has an exit, a notice offers **Make Exit Clip Again**. The exit is never remade behind the modder's back.
  - The timeline's preview passes `ownCamera` for an exit.
- **The EDGEanim pack:** Stop on V, when the clip playing has an exit clip, jumps to it, waits until two frames before its end, then ends the workspot.
- **Checked:**
  - anim-core's `check:exit` passes 15 of 15 against REDbridge 0.23.0 on a copy of PhoneProbe's `phone_ws_v`:
    - The exit's frames are the clip's reversed on every bone.
    - In the game's own sets, V's eye and right hand follow the clip backwards within 0.06 mm.
    - The view starts at the clip's −47.2° and ends at its −4.1°.
    - The phone is held from frame 0 and goes at 2.833 s.
    - An Apply with a trim keeps the camera group (0.0000°).
    - Making it again behaves as described.
  - The pack's `check.mjs`: Stop played `jumpWorkspot player <clip>_out`, then `stopWorkspot player`.
- **Not built:** the exit written into the workspot as the game's own exit animation, so the game's slow exit plays it. REDnode's `writeWorkspot` cannot write exits yet.

**PS1 as built (2026-12-05; [testing](../testing.html#make-for-v-ps1)), the owner's option 1 (one clip joined in REDcode, not several clips joined by the game's workspot jumps):** anim-core's `makeFromGame(bridge, project, rig, name, pieces)` fits the first piece onto V's skeleton as the clip as made (no turn, no lift), then gives the clip a timeline: each piece an animation block of its game clip (`{ game: { set, clip } }`, with `from` and `length` for a stretch) on track 0 ("Game clips"), back to back, and a 0.4 s blend from each join on track 1 ("Joins"); applied at once, so V's control bones follow the body. The record keeps `source: "game"`, the pieces and the workspot; `license.source` is `"game"`. **Make for V** in the animation view: on a workspot shown on V (or on V's NPC rig), the walk with each idle cut to 2 s, or the clip shown; on a game clip on man_base, woman_base or V's skeleton, that clip. Item events are not carried (PS3). The timeline's blend rule changed for it: a blend's starting offset is measured against the motion's first frame after a cut when a lower track changes blocks at the blend's start (before, against the frame before, which made a blend over a cut do nothing); over continuous motion it is unchanged. Unverified: a turning entry (turn90 and the like) copies the NPC clip's Root turn onto V, whose camera hangs from the Root.

**A source found:** `base\workspots\common\ground\generic__stand_ground_cellphone__check_phone__01.workspot`, entry 13, `stand__2h_on_sides__01__to__stand__2h_phone__03__turn0__01`, then the idle `stand__2h_phone__03`: an NPC going from standing to holding a phone in both hands, the "pull the phone into view" moment, with sets for `man_base`, `man_big` and `woman_base`. Also `generic__stand_ground_cellphone__record__01.workspot`.

**What "a camera that can show V's body" means (the owner, 2026-12-05):** in a made clip played in first person, the head and the view are animated to **look down at V's own body** (chest, legs, feet), not only the arms in view, as the player can already do while controlling V. So PS2's Eyes view draws V's body below the hidden head, and PS4's view must turn far enough down for it. The Shot camera stays as agreed.

**The camera probes (2026-12-05, decision 18; [testing](../testing.html#camera-probes-v-looking-down-and-seen-from-behind)):** two made clips in the PhoneProbe project, both on V's own `stand__2h_on_sides__01__show_chip_pass_badge_thin_item__01` (4.83 s), changing only `Torso_fppCamera_Control_GRP`, the parent of both camera joints:

| Clip | The view | Asks |
|---|---|---|
| `cam_down_v` (the owner's meaning) | Ahead (4° down), turning to 69° down by 1.5 s, held, back up over the last second | Does the game draw V's chest, legs and feet during a workspot, as it does while the player controls V? **Yes** (the owner, 2026-12-05: V looks down and sees her body) |
| `cam_back_v` (optional) | 1.8 m behind the head, 0.3 m above, looking the way V faces | Does the game draw V's whole body from outside: a third person view of V in the game from the clip alone (REDnode has none in a workspot yet, #47) |

**To find out first:**

- Whether WolvenKit's import keeps a clip's `events` when REDbridge writes the clip back, or REDcode must write them into the `.anims` itself after the import (`cr2w.patch`). Unverified.
- Whether the game also reads V's arm and leg IK controls in a workspot (REDnode's open question, and AT4's).
- REDnode's test saw a clip written on V's skeleton tear the mesh. AT4 makes V's clips on the NPC rig with V's control bones added, and its hand test (Clips for V) has not run, so which of the two the game needs is open.

## The Action Camera (the owner, 2026-12-18)

For kicks and other whole-body moves that drop V's head, the view pulls back into the third person and goes back into V's head at the end ([Paired animations](paired-animations.html#the-view-for-kicks); S1 played one in the game on 2026-12-18). The owner named it the Action Camera and asked for it as a lane of the timeline.

**AC1 as built (2026-12-18):** PS2's Shot lane became it, keeping its keys and their data (`step: "shot"`), so clips keyed before keep their camera.

| Part | What |
|---|---|
| The lane | **Action Camera** under the tracks. In Orbit, **Key Camera** (was Key Shot) keys the view at the time marker |
| The glides | `glideIn` and `glideOut` on the step, in seconds (0.2 and 0.25 when not set, S1's values): out of V's eyes, ending at the first key, and back into them, starting at the last. Pick a key: the bar has **Glide in** and **Glide out** |
| The view | **Action Camera** (was Shot). On a clip on V's skeleton it shows V's own view until the glide in, and again after the glide out, as the game will |
| For the game | Apply writes `actionCamera` into the clip's record (`<name>.edgefab.json`): the glides and the keys in the game's axes (X right, Y forward, Z up, metres) from the clip's root at its start, from anim-core's `actionCameraOf` |

**Not yet:** a mod's script that plays `actionCamera` (S1 had its camera fixed in its file; the next test reads the record), the check for a wall behind V, and a camera that follows V when the clip moves V far. On a clip not on V's skeleton there are no eyes to glide from, so the view holds the first key before it and the last after it.

## Positions, Hold Here and Auto Key, as built (2026-12-24)

Asked by the owner for pairs and fights: a bone's position copied and pasted, to press one button from several animations, or to land a strike on the other person.

| Part | What |
|---|---|
| The numbers | Metres from the spot on the floor where the open animation's person starts: X to the right, Y up, Z behind, as the red, green and blue arrows point. The spot stays where it is when the person walks |
| Copy Position | From any bone, the other person of a pair included. It keeps its own place beside the clipboard, so a copied clip or pose is still there to paste |
| Paste Position | On a hand, a foot, the hips or another bone that can move, at the time marker, as one Undo. Between the tabs of a pair it is turned into the other person's numbers, so it lands on the same spot; anywhere else the numbers are used as they are |
| A spot of skin (2026-12-28) | A click on a part of a body that no arrows move (a chest, a face, any part of the other person but a hand or a foot) keeps the very spot, with the way the skin faces: the numbers, the yellow mark and Copy Position are that spot's. Pasted, an open hand lies flat on it, a fist touches it with its knuckles and keeps its turn, and an ankle stops 8 cm off. On the person's own body the hand then goes along with the body, with no `space: "scene"` |
| The elbow (2026-12-28) | `elbow: "clear"` on an arm move: as the hand comes close in front of its own body the elbow goes out and down, with no jump on the way. The timeline sets it on the arm moves it makes and on an older one whose hand is dragged; an older move left alone looks as it did |
| Hold Here | A hand or foot stays on its spot for a second, with a blend after it. On the timeline: `Hold RightHand` |
| The data | `space: "scene"` on a move by IK, for a hold and for a pasted hand or foot. It is worked out after a track above that moves only the body, so bringing the hips closer leaves the hand on its spot. A track above that moves the same arm or leg still wins |
| Auto Key | In Eyes: letting go of a drag, or the wheel at rest, keys the look. Kept for the next time |
| Eases | A new Look or Follow Head clip gets half a second in and out. One the modder deletes stays off |

## More than one view, as built (2026-12-24)

Asked by the owner for large screens: the camera views at the same time. It comes in three rounds; this is the first.

| Part | What |
|---|---|
| The list | **1 View**, **2 Views** (side by side, or one over the other when the space is tall) or **4 Views**, above the 3D view |
| The main view | The one with the yellow border, unchanged: posing, aiming and keying happen there |
| The others | Each picks **Orbit**, **Eyes**, **Action**, **Front**, **Side** or **Top**. The last three are flat (no perspective), so a height or a distance can be compared by eye. They slide and zoom; an Orbit also turns |
| Swap | A view changes places with the main one, camera included |
| Kept | How many and which kinds, for every animation. Their cameras are kept through Apply; another animation is fitted afresh |
| How it draws | `webview/animViews.ts`: the main view's renderer draws each other view first and the picture is copied into it, the main view last. Nothing loads twice, and a change not applied yet shows in all of them |

The owner, 2026-12-24, after trying them: these views are enough for now, so the Cameras tab is not built.

**The side panel is a drawer** (the owner, the same day): the arrow on its divider, **P**, or a drag to the edge hides it, and a strip with the tabs' names stays at the edge; a click on a name opens it there. The mesh and sector views have it too, each remembering its own (`sideSplitter` in `webview/viewerKit.ts`). Choosing a step from the timeline opens it.

**Might do later** (the owner, the same day): the timeline in a tab of its own, for one monitor, with the 3D view on the next, since both want the height of the screen. Not a **Timeline Only** button. What it needs: the timeline and the 3D view are one page today and read each other every frame; in two tabs each would have its own page, with the pose, the marker and the grabbed bone sent between them, and VS Code pauses a tab that cannot be seen.

## Decisions

| # | Question | Agreed |
|---|---|---|
| 1 | What the hand-posed blocks are called in the UI (2026-11-24) | **Move** ("Add Move", "Right hand move"), since "clip" is the animation itself |
| 2 | A block replaces what is below on what it changes, or adds to it (2026-11-24) | **Replace** by default; an **Add** mode per block for small changes on top |
| 3 | Two blocks on different tracks on the same bone at once (2026-11-24) | **By what each changes** (Stacking): different things both take effect; the same thing, the **upper track wins**; a **Weight** per block to mix on purpose. Not an average by default |
| 4 | How a block starts and ends (the owner's design, 2026-11-25, replacing 0.2's implied entry and exit keys) | It **starts from what shows through** before it (the block it touches, else the tracks below, else the rest pose); a move **ends on its last pose**; **blends** smooth what would jump, into the live motion |
| 5 | Today's steps on the timeline (2026-11-24) | **Yes**: layers, pins, trims and loops as blocks and marks; the list goes |
| 6 | The timeline's code (the owner, 2026-11-25) | **Copy EDGEwave's** mix lanes with a note of its version; a shared timeline package with EDGEwave (and EDGEdirector, if it wants one) once both are settled |
| 7 | Edit in Blender (2026-11-24) | Blender works on the clip as it plays now, and what it saves becomes the clip's new starting point; built as AE5 |
| 8 | The base animation (2026-11-25) | **A block like any other** on the bottom track: cut, moved or left out; a timeline can start empty |
| 9 | A blend after a new move (2026-11-25) | **Yes, automatically**: 0.5 s Smooth, an ordinary block |
| 10 | The clip's length (2026-11-25) | **The end of the last block**, with an end marker that can be dragged |
| 11 | What Ctrl+C copies (2026-12-02) | **What was selected last**: a block copies the block; bones copy a pose; bones with a range copy their motion. The status line says which |
| 12 | A pasted pose (2026-12-02) | **Held** from the playhead, with a blend in and out, its length dragged like any block |
| 13 | Where a copy can be pasted (2026-12-02) | **Any clip in REDcode**, the copy kept by the host, matched by bone name, missing bones named |
| 14 | The order after the release (2026-12-02) | **TL10** (hands), then **TL9** (the first person view and camera lane), then **TL8** (the phone in the hand), then arms-only clips if the phone needs them |
| 15 | How V's view is posed (2026-12-05) | **It follows the head**, with a View lane of keyed offsets on top (PS4); not a separate camera keyed alone |
| 16 | How the phone gets into the game (2026-12-05) | **The game's own item events**, written into the clip (PP1, PP2 proved them on V); not REDnode spawning it alongside |
| 17 | The order (2026-12-05) | **PS0, PS1, PS2, PS3, PS4** ([the phone scene's plan](#the-phone-scenes-plan-agreed-2026-12-05-after-the-phone-probe)); TL10's Save as hand pose and MCP `pose` step on hold |
| 18 | "A camera that can show V's body" (2026-12-05) | The owner's meaning: **the first person view animated to look down at V's own body** (PS2's Eyes view draws it, PS4 turns that far), probed in the game by `cam_down_v`; also a Shot camera in REDcode (PS2), and an optional probe of the camera behind V (`cam_back_v`) |
| 19 | A clip that ends by looping (the owner, 2026-12-05: a phone pulled out, then looked at for as long as it lasts) | **One clip joined in REDcode** (option 1), and **Loop** on one of its clips: it plays up to that clip's end, then that clip repeats; nothing after it plays (the author's choice, any clip on a track). Apply writes the looping clip as `<name>_loop` beside the clip; the game plays it from a workspot, the clip once then its loop |
| 20 | A clip played a number of times (the owner, 2026-12-05: walk, pull out the phone, the idle 3 times, walk on, and the whole workspot again) | **Repeat** n on a clip, written into the clip; the whole clip repeating is the workspot's own loop (the EDGEanim pack's default). Noted: a workspot does not move a person by a clip's root motion (REDnode's #46 test), so walks in a workspot play in place |
