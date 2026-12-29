---
title: The Speaking Scene
---

# The Speaking Scene: the goal the animation and lip sync work builds to

Set by the owner on 2026-11-25. Nothing on this page is a new design: it is the end result that the [Animation Timeline](animation-timeline.html), [Lip Sync](lipsync.html) and the other tools' work are measured against. Each missing piece is designed on its tool's own page and agreed there; this page keeps the list of what is missing, and who has it.

## The goal

An author makes a character act a moment of a scene: **Judy walks, gestures and says a line the author wrote, in her voice, her lips moving with the words**, watches it play in REDcode, puts it in a scene, and sees it in the game, where a quest starts it during play.

The owner, 2026-11-25: an author "wants to animate a character body in the context of some scene (which EDGEdirector has control over and EDGEquest will trigger during gameplay) and the character's body movements are accompanied by their head possibly speaking lines." The output is **body, head and lip sync with the voice, together**, and that output drives what each tool needs to add.

## The chain

| # | Step | Tool | Where it stands |
|---|---|---|---|
| 1 | The body's moves: walking, gestures, posed by hand on tracks | REDcode, Animation Timeline (TL1 to TL4) | Designed (draft 0.4, agreed). **TL1 to TL4 built** (2026-11-25: the blocks, the timeline under the view, grabbing a joint; checked in Chrome); their hand test is next |
| 2 | The body's clip in the game | REDcode and anim-core (`addClip`, the EDGEanim pack) | **Passed in the game** (Probe A, Probe D, AT3) |
| 3 | The line's words: a subtitle | REDcode (LocKeys) | Reading and adding entries built; writing a made line's entry is part of Lip Sync L2 |
| 4 | The line's voice: a take in the character's voice | EDGEwave (`speakLine`, takes) | Built (EDGEwave 0.3.0). The `.wem` for the game is built: EDGEwave 0.5.0's `wemOf` through the modder's own Wwise, used by REDcode's made lines since 2026-12-28 |
| 5 | The line's lip sync: made from the words and the voice, edited, saved | REDcode, Lip Sync L2 | Writing it: [Made lines into the game](made-lines.html) (#51, draft 0.1, 2026-12-12). A made line was written as the game's `.anims` by a probe on 2026-12-12 and read back whole (REDbridge's import keeps the float tracks). Editing it is the rest of L2, not designed yet |
| 6 | **Body, head and line together in REDcode**: the line as a block on the timeline, the head on the body, the face moving to the voice | REDcode, Animation Timeline TL6 | Designed in outline (TL6); needs TL1 to TL4 and L2 |
| 7 | The moment in a scene: the made clip and the line on the actor's track, with other actors, camera and sound | EDGEdirector (actor tracks, D2.7 made animations, D3 preview, D6b audio) | EDGEdirector reads made clips (EDGEfab #7's layout, which REDcode writes); a line with lip sync is "later" there and **faces are left out** of its preview. Asked of EDGEdirector once steps 5 and 6 exist: a line clip, and the face in its preview through a shared package from REDcode |
| 8 | The scene in the game, the line heard with the lips moving | A `.scene` of the mod's own (EDGEquest's scene writer, EDGEquest #12; EDGEdirector #4), on a person REDnode spawns | **For the game's own lines: passed** (REDnode #69, 2026-12-12, game 2.51): a spawned person spoke a game line with voice, lips and subtitle through a scene of REDnode's own that finds her by an entity tag. Lips come only from a line node in a scene (a dialog event, a voice tag, a face event in a workspot or the lip clip played as a clip gave voice only), and the scene lists the speaker's lip sync set itself, so a made line needs no `.lipmap`. **For a made line: P-line passed** (2026-12-12, below): REDcode's made clip, in REDnode's test scene, played with voice, subtitle and lips once it carried the id of a registered line (EDGEquest's test quest's, with its `.wem`, voice-over map and subtitle). With an id registered nowhere it gave the speaker's name only: no subtitle, no lips |
| 9 | Started during play | EDGEquest (quests, `.scene` files with lines and choices) | EDGEquest 0.1.1 writes scenes with lines; using EDGEdirector's scenes or REDcode's lines in them is to agree with EDGEquest |

## The probe that decides step 8 (P-line)

Before step 8 is designed by anyone: in the game, a made line (a subtitle, a `.wem` from EDGEwave, a lip sync `.anims` from L2 written as the game's own) on an NPC, played two ways:

| Way | Shows |
|---|---|
| In a game `.scene` made by EDGEquest, the line as a normal dialogue line of that NPC | Whether the game finds and plays a made line's lip sync by itself, as it does for its own lines |
| From a REDnode package on a spawned NPC (EDGEdirector's route), the voice played and the face clip started | Whether REDnode can play a face clip on a head at all (LS1's jaw is the only face movement made in the game so far) |

The probe belongs with Lip Sync L2 (it needs L2's files) and is listed on its page.

**2026-12-12:** the first way is the one: REDnode #69 found that only a scene's line node moves the lips, so P-line runs a made line in REDnode's own test scene (the REDnode session, the owner watching), with the set from [Made lines into the game](made-lines.html)'s probe. No EDGEquest work is needed for that first look. **Passed the same day** on the second try ([#51](https://github.com/Edgemodders/REDcode/issues/51#issuecomment-7651547764); [Tests](../testing.html#lip-sync-l2-probe-a-made-line-written-as-the-games-anims-51)): the made clip moved the lips once its name carried a registered line's id. So a made line reaches the game as a clip in the scene's set **plus its registration** (the `.wem`, the voice-over map, the subtitle), which EDGEquest writes today.

The REDnode way's first half does not wait on L2 (the owner asked EDGEdirector for step 8's answer early, 2026-12-08): [REDnode #69](https://github.com/Edgemodders/REDnode/issues/69) asks for a spike with one of the game's own lines on a spawned person in a written workspot, its own lip sync clip on the face beside the body's clip, through a clip change and a walk, the voice from the person. A game line is named by what `lipsync_lines` gives: the set (`.anims`), the clip (`f_<hex>` or `m_<hex>`), the line's string id and its `.wem`. A made line's turn stays with L2.

## How this page is kept

- When a step changes state, its row here changes in the same piece of work as the tool's own page.
- A request to another tool names this page and the step it serves.
- The owner decides the order across tools; within REDcode the order is on [CLAUDE.md](https://github.com/Edgemodders/REDcode/blob/main/CLAUDE.md)'s Next.
