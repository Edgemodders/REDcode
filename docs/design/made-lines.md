---
title: Made lines into the game
---

# Made lines into the game (Lip Sync L2a, REDcode #51)

Draft 0.1, 2026-12-12, for the owner. Asked for by the owner through the REDnode session the same day ([#51](https://github.com/Edgemodders/REDcode/issues/51)): a typed line, voiced by EDGEwave, its lips made in REDcode, spoken in the game by a person in a scene, driven end to end from the REDnode session. This page covers REDcode's part: writing a made line as the game's own files, and a call other tools use to do it. It is the first stage of [Lip Sync](lipsync.html) L2, and step 5 of [The Speaking Scene](speaking-scene.html). The rest of L2's editing loop (editing curves, swapping heads, takes in the tab) stays on the Lip Sync page.

## What is known

| Finding | Where from |
|---|---|
| In the game, lips come only from a line node inside a scene. The scene lists the speaker's lip sync set itself, and with no lip sync map entry for the scene, the game used that list. So a made line likely needs no `.lipmap` | REDnode #69, 2026-12-12, game 2.51, with one of the game's lines |
| WolvenKit's `.anims` import keeps float tracks. REDbridge 0.23.0 exported a game clip and imported it again with all 1,581 float keys | WolvenKit's source; the REDnode session's round trip on #51 |
| A made line written by REDcode reads back with every key, at most 0.0013 off | [The probe](../testing.html#lip-sync-l2-probe-a-made-line-written-as-the-games-anims-51), 2026-12-12 |
| WolvenKit takes a clip's length from its joint channels, not its float tracks | WolvenKit's `ImportAnims`; the probe holds the template's channels still for the line's length |
| EDGEwave's `speakLine` gives a take: a WAV and each letter's timing. It makes no `.wem`; EDGEwave makes `.wem` only for a quest's Voice Lines, through the modder's own Wwise | EDGEwave's `docs/api.md` |
| EDGEquest already writes a voiced line's subtitle and voice-over map, heard in the game on 2026-12-05 | EDGEwave's V2 step 17, with EDGEquest |
| **P-line passed:** a made clip in a scene's set moves the lips in the game, but only when its name carries a **registered** line's id (a `.wem`, a voice-over map entry and a subtitle entry). With an id registered nowhere the game showed the speaker's name only: no subtitle, no lips | The REDnode session, 2026-12-12, game 2.51 ([#51](https://github.com/Edgemodders/REDcode/issues/51#issuecomment-7651547764)) |
| A take with no letter timings can be given rough ones for free: another take of the same words, stretched onto where the WAV is voiced (`align.mjs`). Audio2Face from the WAV alone is the better route, when its container runs | The probe, 2026-12-12 |

So a made line is only spoken in the game with its registration. That makes decision 3 below matter: whoever writes the scene must also register the line, or the call must.

## How a made line is written

1. **The take.** EDGEwave's `speakLine` with the words and the speaker (a character, or a voice), or a take already made. It gives the WAV and the letter timings.
2. **The lips.** `speechClip` (in `@edgemodders/lipsync-core`) turns the timings into the mouth's `LipsyncPoseOutput` tracks. Each gets its `AnimOverrideWeight`, the negative of its pose, as every game clip has. The envelopes the game's clips carry (`lipSyncEnvelope`, `muzzleLips`, `jaliJaw`, `lowerFace`) come from when the line is spoken. Every other track is held at 0.
3. **The clip.** A game lip sync clip on the speaker's head rig is the template: its joints, held still for the line's length, and its extras. The clip is named `f_<hex>` (or `m_<hex>` for a line V hears as a man), the hex being the line's string id.
4. **The set.** REDbridge's `project.import` writes the clip into the speaker's set in the project, a new set on the head's rig the first time.
5. **The voice for the game.** A `.wem` from the take, through EDGEwave (asked of EDGEwave, below).
6. **A record** beside the set, for the Animation Timeline's Line lane (TL6) and EDGEdirector: the words, the take, the timings, the speaker, the string id, the clip.

## Decisions

| # | Question | Recommended | Other choice |
|---|---|---|---|
| 1 | Where does a made line's set go in the project? | **One set per speaker and language**: `<mod>\lipsync\<language>\<voice tag>.anims`, `<mod>` being the project's name in lowercase. Each new line is a clip added to it, as the game keeps a scene's lines | One set per line: more files, each scene lists more sets |
| 2 | Who gives the line its string id? | **The caller, when it has one** (EDGEquest's lines have theirs). Without, REDcode makes one from the project, the speaker and the words, the same each time for the same line | Always REDcode's: EDGEquest would then have to take REDcode's id for its subtitle |
| 3 | Who writes the subtitle, the voice-over map and the scene? | **The scene's tool**: EDGEquest and EDGEdirector, as EDGEquest does for its voiced lines today. REDcode's call gives them all they need (the id, the words, the `.wem`'s path) | REDcode writes the subtitle and the map too: two tools writing the same files |
| 4 | The record's place and shape | **`<raw>\<mod>\lipsync\<language>\<voice tag>.lines\<clip>.json`**, beside the set's `.glb`, with the WAV copied there | In the set's `.glb` extras: lost when the set is made again |
| 5 | The face above the mouth (brows, eyes, the head) | **Later, with L3** (Audio2Face moves the brows); a made line moves the mouth and jaw only | Brow and blink tracks made up from the words now |

## The call

For EDGEquest's scene writer ([EDGEquest #12](https://github.com/Edgemodders/EDGEquest/issues/12)), EDGEdirector ([EDGEdirector #4](https://github.com/Edgemodders/EDGEdirector/issues/4)) and assistants.

| Form | Shape |
|---|---|
| `REDcodeApi.makeLine(o)` | `o`: `text` (or `take`, a `.timings.json` EDGEwave made), `speaker` (a voice tag such as `judy`), `gender` (`female` or `male`, which V hears; default `female`), `stringId?`, `language?` (`en-us`), `project?` (REDcode's open project by default), `rig?` (the speaker's head rig; found from the speaker's game lines by default), `wem?` (default true) |
| MCP `lipsync_write` | The same fields, in redcode-mcp. It spends ElevenLabs credits when it speaks new words, as EDGEwave's `voice_speak_line` does |
| The answer | `set` (the game path), `setFile`, `clip`, `seconds`, `stringId`, `hex`, `text` (the words without EDGEwave's bracketed directions, for the subtitle), `wav`, `wem` (its game path and file, or why there is none), `record`, `rig` |

A line already in the set with the same id is replaced; a take with new words gets a new id unless one is given.

## Asked of other tools

- **EDGEwave:** a `.wem` from one `speakLine` take, at a game path the caller gives, through the modder's Wwise, as its Voice Lines do for a quest. Without Wwise, the answer says why and the line has its WAV only.
- **REDnode:** P-line, already under way (#51).

## Stages

| Stage | What | State |
|---|---|---|
| W0 | The probe: one made line from a take on disk, as a set | **Done 2026-12-12** (`tools/probes/lipsync-write`) |
| P-line | The probe's set spoken in the game, in REDnode's test scene | **Passed 2026-12-12** on a registered line's id (the REDnode session). A clip timed to that registered take, from `align.mjs`, handed over for the owner's look the same day |
| W1 | `writeLine` in `@edgemodders/lipsync-core`, `REDcodeApi.makeLine`, MCP `lipsync_write`, the record | After this page is agreed |
| W2 | The `.wem` through EDGEwave | After EDGEwave's answer |
| W3 | Made lines in the Lip Sync tab: listed with the game's, written into the project from there | With the rest of L2 |
