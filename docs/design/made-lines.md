---
title: Made lines into the game
---

# Made lines into the game (Lip Sync L2a, REDcode #51)

Agreed 2026-12-12 (the owner, with all five recommendations; draft 0.2 adds what the owner asked of the tab the same day, [below](#what-the-owner-wants-from-the-tab)). Asked for by the owner through the REDnode session the same day ([#51](https://github.com/Edgemodders/REDcode/issues/51)): a typed line, voiced by EDGEwave, its lips made in REDcode, spoken in the game by a person in a scene, driven end to end from the REDnode session. This page covers REDcode's part: writing a made line as the game's own files, and a call other tools use to do it. It is the first stage of [Lip Sync](lipsync.html) L2, and step 5 of [The Speaking Scene](speaking-scene.html). The rest of L2's editing loop (editing curves, swapping heads, takes in the tab) stays on the Lip Sync page.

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

**Registration** follows decisions 2 and 3: a line whose id the caller gave is registered by the caller (EDGEquest, EDGEdirector), as their scenes are. A line whose id REDcode made is registered by REDcode in the project's own files (a subtitle entry and a voice-over map entry, through ArchiveXL's `localization` in the mod's `.xl`), so it can be spoken with no scene tool, by REDnode's play call or from the tab's Try in Game. The two never write the same file. The answer says which was done (`registered: "redcode"` or `"caller"`).

## What the owner wants from the tab

The owner, 2026-12-12, after P-line: voiced lines with lips are **made, viewed, tested and added to projects** in the Lip Sync tab, then triggered by **REDnode's play call**, **EDGEdirector's timeline** or **EDGEquest's events**, with ways to **fine-tune the lips**, Audio2Face among them, inside the tools.

**Try in Game, from the REDnode session (2026-12-12):** REDnode 0.92.3's `scenes.play(fact, { people, timeoutMs })` starts a scene a mod already has, and takes no set, clip or id. The game reads voice-over maps and subtitles only at its start, so a new id needs a restart before its voice and lips play (confirmed by TR1 below). So W3 has two paths:

- **Registered at the next start:** Add to Project writes the line and its registration; after the game restarts, a scene plays it by its own id.
- **Try now:** REDnode's speaking slots, ids registered once at the game's start, each with a fixed `.wem` path. Try in Game swaps the line's clip and `.wem` into a slot and plays it.

**`world.speak`, built in REDnode 0.92.4 (df50e82, 2026-12-12, at the owner's word; offline check 18 of 18). Passed in the game on 2026-12-13** (REDnode 0.93.0, Speak spike 0.4.7, game 2.51, the REDnode session): a spawned Angie said and mouthed a made line twice, REDcode's clip from V's take renamed into REDnode's speaking slots. So a clip REDcode writes plays through `world.speak` on any person REDnode spawns (REDnode's `docs/world.md`, "world.speak: results").

| Call | What it does |
|---|---|
| `world.speakSetup({ slots = 4, from? })` | Installs REDnode's speaking slots: ids registered once, fixed `.wem` paths, a phase. The player restarts the game once after it |
| `world.speak(person, { set, clip?, wem, wemMale?, seconds }, { slot?, tag?, holdMs?, timeoutMs? })` | `set`: the set file on disk (`makeLine`'s `setFile`); `clip`: `f_<hex>`, needed when the set holds several; `wem`: a `.wem` on disk; `seconds`: the line's length. Answers `{ slot, stringId, swapMs, ended, ms }` |

REDnode renames the clip to the slot's own id, so `makeLine` needs no slot id and no `register: false` on this path; any id the line has is ignored. The subtitle shows "…", the slot's fixed text. The person must be one the calling package spawned (REDnode tags every spawned person), or the caller passes `tag`. So Try in Game is `world.speak` with `makeLine`'s answer and a `.wem`. The `.wem` is made from the take since W2. TR1's try ids stay a spike; the slots replace them.

**TR1, the REDnode session's spike (2026-12-12, dev PC, game 2.51):**

| Question | Answer |
|---|---|
| Does a swapped `.wem` play its new audio? | **Yes.** With try 1 registered at the start, swapping version 2 in (109 ms) made try 1 say the new take under the same id |
| Is a registration added mid-game read? | **No**, not even after loading a save. Try 2, registered only in version 2, showed the speaker's name with no text and no audio. A new id needs a game restart: the game reads its voice-over and subtitle maps at its start |
| Does a clip on a man's head rig move a woman's lips? | **Yes.** The clip on Jackie's head rig (`lipsyncprobe\lipsync\en-us\jackie_rig.anims`, `f_47D34481EC97E33C`), swapped into EDGEquest's test scene b, moved Angie's lips. Any head rig works |

So try now goes through ids registered at the start: swap in the audio, the clip (`makeLine` with `set`, `fresh: true`, the try id and `register: false`) and the scene. Registered at the next start needs a restart, as planned. Also from the same run: P-line's clip timed to V's registered take played with lips in EDGEquest's test 13. Details in REDnode's `docs/world.md`, TR1 results.

**Another head's rig:** a set on Judy's head rig played on Angie (another woman's head) twice, in P-line's second try and the REDnode session's sixteenth build, and a set on Jackie's head rig played on Angie in TR1, lips moving each time. So the template's head need not be the speaker's, nor of the same body.

Proven to swap live (the REDnode session, 2026-12-12): a scene, its phase, a lip sync set and a made clip inside it, all in one archive, and since TR1 a voice line's `.wem` under an id registered at the start. Not swappable: a new id's registration. REDnode's earlier sound swaps were sound effect paks (`.opuspak`, refused on 2.51).

| Need | In this plan | Stage |
|---|---|---|
| Made | The call; Speak in the tab over it | W1, W3 |
| Viewed | The tab shows a made line as it shows a game line (L1); made lines listed with the game's, each take a button | W3 |
| Tested | **Try in Game**: the line spoken by a person in the running game through REDnode's `world.speak` (built in REDnode 0.92.4, passed in the game in 0.93.0), on the two paths above. Not in draft 0.1 | W3 |
| Added to projects | The call writes the set, the record, the `.wem` and, for REDcode's own ids, the registration | W1, W2 |
| REDnode's play call | REDcode's answer has what `world.speak` takes: `setFile` as its `set`, `clip`, `seconds`. Its `wem` comes from W2 (or a `.wem` EDGEwave already made); the subtitle is the slot's "…" | W1, W2 |
| EDGEdirector's timeline | The record (decision 4) is what TL6 and EDGEdirector read ([#4](https://github.com/Edgemodders/EDGEdirector/issues/4)) | W1 |
| EDGEquest's events | The call with EDGEquest's own id ([#12](https://github.com/Edgemodders/EDGEquest/issues/12)) | W1 |
| Fine-tune | Curves edited in the tab (drag, scale a stretch, smooth), kept as steps over the made clip, as the Animation Editor keeps its steps | W5 |
| Audio2Face | Make from the voice with Audio2Face, beside the letter timing, as another take to pick; needs Docker Desktop and an NVIDIA RTX graphics card. No key and no paid service ([as built](#w4-as-built)) | W4 |

## Asked of other tools

- **EDGEwave:** a `.wem` from one `speakLine` take, at a game path the caller gives, through the modder's Wwise, as its Voice Lines do for a quest. Without Wwise, the answer says why and the line has its WAV only.
- **REDnode:** P-line, already under way (#51).

## Stages

| Stage | What | State |
|---|---|---|
| W0 | The probe: one made line from a take on disk, as a set | **Done 2026-12-12** (`tools/probes/lipsync-write`) |
| P-line | The probe's set spoken in the game, in REDnode's test scene | **Passed 2026-12-12** on a registered line's id (the REDnode session). A clip timed to that registered take, from `align.mjs`, handed over for the owner's look the same day |
| W1 | `writeLine` in `@edgemodders/lipsync-core`, `REDcodeApi.makeLine`, MCP `lipsync_write`, the record, the registration of REDcode's own ids | **Built 2026-12-12**, checked against the game by script and through an MCP client ([as built](#w1-as-built)); not yet heard in the game |
| W2 | The `.wem` through EDGEwave 0.5.0's `wemOf` ([EDGEwave #17](https://github.com/Edgemodders/EDGEwave/issues/17)) | **Built 2026-12-28**, checked by script with the real Wwise ([as built](#w2-as-built)); not yet heard in the game |
| W3 | Made lines in the Lip Sync tab: Speak, listed with the game's, takes as buttons, Add to Project, Try in Game. Try in Game over REDnode 0.93.0's `world.speak` (passed in the game), with a `.wem` from W2 or one EDGEwave's Voice Lines made | **Built 2026-12-14**, hand test passed 2026-12-15 ([as built](#w3-as-built)) |
| W4 | Audio2Face in the tab: any line's lips made from its voice, as a take beside the letter timing (Lip Sync L3) | **Built 2026-12-30**, checked by script and in a test VS Code ([as built](#w4-as-built)); the look at it, and in the game, are the owner's |
| W5 | Fine-tuning: the curves edited in the tab, kept as steps | **Built 2026-12-30**, checked by script and in a test VS Code ([as built](#w5-as-built)) |

## W1 as built

2026-12-12. `packages/lipsync-core/src/write.ts` (no VS Code imports; it shares anim-core's `.glb` code by path), `makeLine` in `src/lipsync.ts` and `src/api.ts`, `lipsync_write` in redcode-mcp.

| Part | As built |
|---|---|
| The take | An EDGEwave take on disk: `<name>.timings.json` with `<name>.wav`. `makeLine` also takes `text`, which EDGEwave's `speakLine` speaks first (EDGEwave's key, consent and credits). `lipsync_write` takes a take only, so the MCP tool never spends: an assistant speaks with EDGEwave's `voice_speak_line` first |
| The template | The speaker's first `f_` line in the game, exported once into the lip sync cache (`write\<hash>\template.glb`). A speaker the game has no lip sync for gets Judy's head (woman) or Jackie's (man). `template` overrides it. In place of the page's `rig` option: a clip names its rig, and the joints must match it |
| The clip | `f_<hex>` by default. The game's sets hold only `f_` for a line V hears the same either way (Jackie's `f_1BDF16F2AB2EF000` has no `m_`), so `m_` is written only when asked (`gender: "male"`) |
| The id | The caller's, decimal or `0x` hex. Otherwise FNV-1a 64 of `redcode-made-line:<mod>:<speaker>:<words without directions>`, cut below 2^63 as EDGEquest's ids are |
| The record | `<raw>\<mod>\lipsync\<language>\<speaker>.lines\<clip>.json`, with the WAV as `<clip>.wav` beside it. It holds the words (with and without directions), speaker, gender, language, id, clip, set, length, rig, the take's path, its timings, who registers it and the template |
| The registration | For REDcode's own ids, made again from every record each time: `<mod>\lipsync\<language>\subtitles.json` (`localizationPersistenceSubtitleEntries`), `subtitlemap.json` in the group `quest`, `voiceovermap.json` only for lines whose `.wem` is in the project (none until W2), and `source\resources\<mod>_lines.archive.xl` listing them under `localization`. EDGEquest's files are its own; the two never share one |
| Sets another tool names | `set` (a game path ending `.anims`) and `fresh` (the set afresh, holding only this line on this speaker's head, the records of its earlier lines removed), for REDnode's try sets: TR1, the REDnode session's spike (2026-12-12, the owner's yes): try ids `686EAD16975BECB6` and `686EAC16975BEB03` (FNV-1a 64 of `rednode_try_<n>`, top bit clear), registered once in REDnode's `zzz_rednode_try.archive.xl`, voice at `mod\rednode\try\vo\try_<n>_f.wem` and `_m.wem`, lips in `mod\rednode\try\try_<n>.anims`, subtitle fixed per id. With REDnode's `world.speak` (0.92.4) this is not needed for Try in Game: the slot takes the set as made, and REDnode renames the clip |
| Checks | `packages/lipsync-core/scripts/check-write.mjs` against the game (27 checks, about 9 s; the last four fill a try set twice): a woman's line with REDcode's id and its registration, a man's line with a caller's hex id on Jackie's head, the first line written again replacing its clip, each read back with its length the WAV's. `lipsync_write` through an MCP client wrote Panam's line on Panam's own head |
| Not done | The `.wem` ([W2](#w2-as-built), built since). Not heard in the game: a made id needs its `.wem` before the game plays its lips (P-line), and the game likely reads a new registration only at its start |

## W2 as built

2026-12-28, in `packages/lipsync-core/src/write.ts` (`madeLineVoice`, `voiceLine`, `writeLine`'s `makeWem`) and `src/lipsync.ts`. EDGEwave makes the file through the modder's own Wwise 2023.1.14, on this PC, for free.

| Part | As built |
|---|---|
| Where | `<the set's folder>\vo\<speaker>_<clip>.wem`, in lowercase: `mymod\lipsync\en-us\vo\judy_f_304d43be04bd0e6c.wem`. Beside the set, so a named set's voice is beside it too |
| When | `makeLine` and **Add to Project** make it with the line. **Try in Game** makes it for a line that has none, from the WAV beside its record |
| `makeLine`'s `wem` | True by default; `false` for a tool that voices its lines itself |
| The registration | A line REDcode registers goes into `voiceovermap.json`, for both Vs, and the `.xl` lists the map under `vomaps` |
| No `.wem` | The line is still written. The answer's `wem` has `none` (why, in EDGEwave's words) and `at` (the game path one belongs at) |
| Another take | A `.wem` is kept only while the WAV is the same, byte for byte. Another take of the same words gets a new one, and without EDGEwave the old one goes, since the lips are the new take's |
| Assistants | `lipsync_write` calls no service. Its answer's `wem.at` goes to EDGEwave's `voice_take_wem`; called again with the same values, it finds the `.wem` and lists it |
| A record from elsewhere | A record travels with a shared project, so its set and clip names are checked before a path is made from them, and a delete goes by the record's own file name |
| Checks | `check-write.mjs`, 36 of 36 with a stand-in for Wwise. With the real Wwise: `voice_take_wem`, then `lipsync_write`'s core listing it, and WolvenKit reading the `.wem` back as Ogg. In a test VS Code with EDGEwave 0.5.0: Try in Game made the `.wem` in about 5 s with nothing picked, then `makeLine` made one |
| In the game | Said by the stand-in on 2026-12-29, with its `.wem` made by itself (EDGEweb's run). How it sounds is the owner's to judge (`docs/testing.md`, WV-3) |

## W3 as built

2026-12-14, in `src/lipsyncTab.ts`, `src/lipsyncPage.ts` and `src/lipsync.ts`, with `requestSpeak` in `src/rednodeService.ts` and the `redcode` REDnode package 0.5.0 (`rednode/redcode/service.mjs`).

| Part | As built |
|---|---|
| Made lines | A **Made lines** group above the game's scenes, for the character shown. It lists the takes spoken in the tab this session, marked with their take number and not yet in the project, then the project's lines for that speaker, read from their records (`madeLines`), newest first. A project's line is drawn from its record's timings and played from its WAV, on its own rig's head |
| Speak | As in L1 (EDGEwave's `speakLine`, `by: "REDcode"`). A take EDGEwave kept from before is shown again, not listed twice. New Take speaks the same words again, which spends EDGEwave's credits |
| Takes | A button above the curves (**Take 1**, **Take 2** …) for each take EDGEwave keeps of the same words, up to the highest seen, with the one shown lit. A take not yet loaded is asked of `speakLine` by its number, which is free, since EDGEwave keeps every take |
| Add to Project | On a take: `makeLine` with the take's `.timings.json` (written beside the WAV when EDGEwave gave none), into REDcode's open project. The line then shows as the project's, and the note says the game reads a new line id at its next start |
| Try in Game | On a project's line, through a request file (`speak-request.json`, answered in `speak.json`, as the display and place requests are). The package spawns a stand-in, Angie (`Character.mq306_angie`, the person REDnode's slots are made on), 2.5 m in front of V and facing V. It waits until she is in the world, calls `world.speak` with the set file, clip, `.wem` and length, and removes her when the line ends |
| The `.wem` | The record's own since W2, made on the first try for a line without one. Where EDGEwave cannot make it, the message says why and the modder can pick a `.wem` of the same take, kept for that line until VS Code closes |
| Setup | With no setup by this package, the answer is `needsSetup`, and the tab asks whether to **Install Slots**. That calls `world.speakSetup({ slots: 4, line })` with the line being tried. A setup made in this run of the game answers `restart`. The package keeps the setup's time in `%LOCALAPPDATA%\REDcode\speak-setup.json` and compares it with its own process's start time. Since 0.5.1 it first looks for the slots' two files in the game's `archive\pc\mod`, and answers `needsSetup` with the `missing` ones when a file is gone (the game folder emptied, or a mod manager's clean-up). Unverified: that REDnode's process starts with the game |
| Permissions | The package asks for `bridge` and `archives`, which `world.speak` needs. REDnode refuses only those calls until the player allows them in the Mod Manager, so the rest of the package (projects, display, place, openSector) works as before. `world` is read from the module as a whole, so a REDnode without it still loads the package, and Try in Game says it needs REDnode 0.93.0 |
| Checks | The unit checks (103 of 103; the package still loads on a REDnode with no `world`, and the speak request says what it needs). A scratch run of the package against a stand-in `world`: before setup it answers `needsSetup` and spawns nobody; Install Slots sets up 4 slots; in the same run it answers `restart`; a missing `.wem` is refused by name; in a second process (a restart) the line is said on a spawned stand-in facing V, who is removed after. The page's script parses. Not run in VS Code or the game |
| Not done | A speaker of the line's own voice in the game (REDnode's spike S2: the slots are made on Angie's face). The subtitle stays "…", a slot's fixed text. Lines in another language |

## W4 as built

2026-12-30. `packages/lipsync-core/src/audio2face.ts` (the call), `audio2faceServer.ts` (the container), `voiceTake.ts` (one take, for the MCP server) and `arkit.ts` (when the lips close); `src/voiceLips.ts`, `src/lipsync.ts`, `src/lipsyncTab.ts` and `src/lipsyncPage.ts` in REDcode.

| Part | As built |
|---|---|
| No key | The plan was an NVIDIA key in REDcode's Keys. A probe (2026-12-30) found NVIDIA's registry gives the image (`nvcr.io/nim/nvidia/audio2face-3d:2.0`) to anyone, with no account, and the image holds the models' sources. So there is no key anywhere. If NVIDIA closes that, the tab shows Docker's own refusal |
| The container | REDcode's own, `redcode-audio2face`, over Docker's local API (a named pipe; no command line needed). It touches no other container. It listens on this PC only, and starts for a line and stops 5 minutes after the last one, when the tab closes, or when VS Code closes, so the game gets the graphics memory back |
| Its engine | Built for the card on the first start, about 70 s, for one voice at a time: about 3.3 GB of graphics memory on the RTX 4090. NVIDIA's ready-made engine takes about 18 GB there, and exists for a few cards only. Later starts take about 6 s, and a line about its own length. **Not tried on any other card** |
| Setting it up | The first **Voice** asks once: about 10 GB to download, 28 GB of the disk, an RTX card, NVIDIA's terms (non-commercial use). Then a progress notification that can be stopped. No Docker, no usable card and a refused download are each said in the tab |
| The model | `multi_v3.2`, NVIDIA's newest. On the four lines of Spike A2F it rounded and closed the lips better than Claire's. The owner's look at it is VL-6 |
| When the lips close | The spike took it from Audio2Face's `MouthClose`, which held the lips shut for 66% of a line where the game does so for 9%. Now it is when the lips **press** harder than they have around that moment. Measured on 18 of the game's lines by seven people: shut for 12%, 82% of the game's closures found, on time to the frame, and about half of its own closures are ones the game has too |
| In a pause | Audio2Face leaves the mouth hanging half open when the voice stops (EDGEweb's run of VL-7). Where the voice is silent for a fifth of a second or longer, the mouth now rests: shut as the sound ends, and open again a sixth of a second before the next, as the game does. Measured on the pauses of the same 18 lines: the jaw 0.05 to 0.15 before, 0.00 after, against the game's 0.01 to 0.05. The brows settle to about a third, as the game's do. Speech is as it was |
| At the start and the end | The voice's jaw stood open in the very first frame (EDGEweb, 2026-12-31). In all 44 of the game's lines measured, every track but the eyes starts and ends at rest, brows too, and the mouth is well open a tenth of a second in. So the voice's lips ease in over the first tenth of a second and out over the last |
| The rest of the face | The brows come with it (decision 5's later part). Its blinks are left out: it makes almost none |
| In the tab | A **Lips** row: **Letters** or **Voice** on a made line, **The game's** or **Voice** on a game line. They switch on the same voice, head and marker. **Add to Project** writes the lips shown. **Update Line** shows on a project's line when the lips shown are not the ones it has, and writes them with the same id, voice and registration |
| The record | `lips: { from: "voice", model, fps, poses }`, each pose's values as one line of text. A record without it has the letters' lips, as before. The letters' timings stay, so either can be made again |
| A game line | Its voice's lips are for looking at and are kept in the lip sync cache; nothing is written into a project |
| For tools | `makeLine({ lips: "voice" })` asks before it downloads. The MCP tool `lipsync_write` with `lips: "voice"` never downloads: it says to press **Voice** in the tab once. It starts the container for the call and stops it after |
| Checks | `scripts/check-voice.mjs` (no Docker, no game, no card: a stand-in for each), `check-write.mjs` part 7 against the game, the tab in a test VS Code, and `lipsync_write` through an MCP client |
| Not done | Where the letters' timing is known, its m, b and p could be given to the voice's lips, if the look finds closures missing or too many |

## W5 as built

2026-12-30. `packages/lipsync-core/src/edits.ts` (the steps, with no Node imports, since the page runs it for every move of a slider), `writeLine`'s and `lipsOfLine`'s `edits`, and the tab.

| Part | As built |
|---|---|
| Where | **Edit**, beside Loop, on a made line. A game line has none: nothing of it is written into a project |
| A stretch | Drag along a lane (Jaw, Lips, Tongue, Brows ...) to mark it, or hold Shift and drag on the voice to mark every lane. **Strength** (0 to 200%), **Time** (0.3 s earlier or later) and **Smooth** then change that stretch, fading in and out just outside it. A slider moved again changes the same step |
| One curve | Drag up or down from a curve. It is pulled there and falls back to where it was over 0.15 s on each side, or over the marked stretch when it is inside one. Its twin on the other side of the face goes with it, unless Alt is held |
| The steps | Listed under the sliders, each with a button to take it off, and Undo, Redo and Reset. The lips as they were made stay underneath, and the steps are worked out again from the start each time. **Letters** and **Voice** each have their own |
| Kept | At once, beside the lip sync cache, so closing the tab loses none. **Add to Project** and **Update Line** write them. A line that another tool has written since starts from what that tool wrote |
| The record | `edits`: `kind` (`strength`, `time`, `smooth`, `pull`), `on` (lanes, or poses by name), `from`, `to`, `amount`, and `at` for a pull. `lips` and the timings stay unedited beside it. The same take on the same lips written again keeps them, so another tool's call does not lose a modder's work; an empty list takes them off |
| Limits | A pose stays between 0 and 1. Time never runs backwards. The line's envelopes, and the overrides that mute the acting, follow the edited lips as they follow unedited ones |
| For tools | `makeLine({ edits })` and `lipsync_write`'s `edits` |
| Checks | `scripts/check-edits.mjs` (the steps, no game), `check-write.mjs` part 7 against the game, and the tab in a test VS Code |
| Not done | Playing a marked stretch over and over; making a stretch again from the letters or the voice alone |
