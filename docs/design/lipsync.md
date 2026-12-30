---
title: Lip Sync
---

# Lip Sync: the Lip Sync editor in REDcode

Agreed with the owner on 2026-11-24, all four decisions as recommended (draft 0.1 was of 2026-11-22). **L1 was released in REDcode 0.10.17 (2026-11-25)**; its hand test passed but step 9, which shipped untested ([L1 as built](#l1-as-built), [Tests](../testing.html#lip-sync)). The goal it builds to is [The Speaking Scene](speaking-scene.html) (the owner, 2026-11-25): a character's body, head and lip sync with the voice, together, in REDcode, in a scene and in the game.

On 2026-11-22 the owner moved the Lip Sync editor from EDGEfab to REDcode. EDGEfab now covers props and clothing only. EDGEfab's session pushed the editor, as EDGEfab had it, to the branch `lipsync` (6303a5b), all in one folder, `lipsync/`. The branch was merged into `main` after REDcode 0.10.16 (deb45a2), and L1 moved each file to its place and wired it in.

This page says where each part goes in REDcode, how a modder reaches it, and what comes after. The editor itself is described in its research page, [Made lip sync](../research/lipsync.html), with [NPC faces](../research/faces.html) before it.

## The rule this follows

REDcode takes over editors that make sense for it (the owner, 2026-11-22), each reached through commands. It still keeps its own basic view of every file: the deeper editor adds to that view and never replaces it. For lip sync:

- **The basic view stays.** A lip sync `.anims` set still opens in the animation view, with its clips and their float tracks.
- **The deeper editor is a command.** Open Lip Sync shows a character's lines, plays a line on its head, and adds new lines.

## What it is, as built in EDGEfab

| Part | What it does | Where it stands |
|---|---|---|
| See (FL1) | A character's lip synced lines, scene by scene (by voice tag), each with its words, voice and length. One line's clip as curves, under a timeline with play, a draggable marker and a volume slider | Passed without VS Code. **The tab in VS Code: not run** |
| The head (R-face) | The line plays in 3D on the head it was made for, through EDGEfab's own face solver (`faceSolve.ts`). The solver was written from the rules in plain words, never from WolvenKit's GPL Blender add-on | Passed without VS Code. **The tab: not run** |
| Add a Line | A typed line, voiced by EDGEwave's `speakLine` (EDGEwave #13) with each letter's timing. `speech.ts` turns the letters into mouth shapes and the game's lip sync tracks, and the line plays on the head | Steps 1 and 2 passed. In step 3 (the owner, 2026-11-21) the voice wasn't the character's and the mouth was exaggerated. The shapes were retuned since; the result hasn't been seen again |
| Versions (A2F) | Lip sync from NVIDIA's Audio2Face-3D, shown beside the game's clip (`arkit.ts` maps its 52 ARKit shapes to the game's poses) | The owner: "Audio2Face reads better" than the game's clip. Built into the tab on the newer `multi` model on 2026-12-30 ([Made lines W4](made-lines.html#w4-as-built)); the owner's look at that model is VL-6 |
| Live (LS1, LS2) | Spikes: an NPC speaking a line made while the game runs | LS1 (the jaw) **passed in the game** 2026-11-20. LS2 (13 mouth shapes) ran on 2026-12-29: it moves the face of a woman of the game's own, but about half the shapes were too weak, since her idle holds the lips together. Version 2 lets go of them and **passed in the game** 2026-12-30: all 13 shapes show, and a line sent live opens and closes as speech does |
| MCP | `fab_lipsync_lines`, `fab_lipsync_line`, `fab_lipsync_make` | Ran in EDGEfab's MCP server |

None of it was ever released.

## Decisions

Agreed by the owner on 2026-11-24, each as recommended.

| # | Question | Agreed |
|---|---|---|
| 1 | Where does the core live? | **A package, `packages/lipsync-core`** (`@edgemodders/lipsync-core`, not published), as `anim-core` is. It is pure Node already. The extension, redcode-mcp and a future REDnode pack for live lip sync can then all use it, and the pack works without VS Code, as EDGEanim does. The other choice is `extensions/redcode/src/lipsync/`, which only the extension and the MCP server could use |
| 2 | How does a modder open it? | **Open Lip Sync**, a command and a Lip Sync tab, plus links from what they already open (below). No sidebar view of its own: the character picker inside the tab is enough |
| 3 | What happens to EDGEfab's cache? | **Start afresh** in REDcode's own cache, `<global storage>\cache\lipsync`, beside `cache\anim`. The heads and clips are exports and are made again on first use. The A2F versions under `%LOCALAPPDATA%\EDGEfab\cache\lipsync\versions` are moved over once, when that folder exists |
| 4 | What are the MCP tools called? | **`lipsync_lines`, `lipsync_line`, `lipsync_make`** in redcode-mcp, the same tools with REDcode's naming (as `anim_*` and `loc_*`). EDGEfab's MCP server no longer has them |

## How a modder reaches it

| From | What it does |
|---|---|
| The Command Palette: **REDcode: Open Lip Sync** | Asks for a character (voice tags, most scenes first, with a filter), then opens the tab |
| The audio player, on a voice line (`base\localization\<language>\vo\...wem`) | A **Lip Sync** button, when the game has a clip for that line, opens the tab at that line |
| The animation view of a lip sync set | **Open in Lip Sync** in its bar opens the tab at the shown clip's line. The animation view stays the file's basic view |
| LocKeys | Not in L1. A voiced entry could later offer its line's lip sync |
| `REDcodeApi.openLipSync(character?, clip?)` | For other tools, such as EDGEquest or EDGEbuilder's scenes. Since the release with L1; check for it with `typeof` first |

## Where each file goes

| On the branch | In REDcode |
|---|---|
| `src/core/lipsync/*.ts` | `packages/lipsync-core/src/` (decision 1). `BridgeCall` becomes anim-core's `Bridge` type, through `asBridge`, so REDcode's `BridgeClient` fits as it is. `dataDir()` becomes a `cacheDir` the caller gives |
| `src/lipsyncTab.ts`, `src/lipsyncPage.ts` | `extensions/redcode/src/lipsyncTab.ts` and `src/lipsyncPage.ts`. The panel type becomes `redcode.lipsync` and the command `redcode.openLipSync`. Its serializer brings the tab back after a reload |
| `src/webview/lipsyncHead.ts` | `extensions/redcode/webview/lipsyncHead.ts`, its own browser bundle in `esbuild.mjs`, on the three.js 0.170.0 REDcode already bundles. Its tsconfig joins `webview/tsconfig.json` |
| The host (`wiring.md`) | Simpler in REDcode: the bridge is REDcode's own, with no second REDbridge. The voice plays through REDcode's audio code directly, not through `REDcodeApi.sound`. Only `speakLine` is another tool's, EDGEwave's, through `extensions.getExtension("edgemodders.edgewave")`, called with `by: "REDcode"` |
| `scripts/lipsync*.mjs` | `packages/lipsync-core/scripts/` (the checks against the game) and `tools/probes/lipsync-live/` (the LS1 and LS2 builders) |
| `spikes/a2f`, `spikes/ls1-jaw`, `spikes/ls2-shapes` | `tools/probes/lipsync-a2f/` and `tools/probes/lipsync-live/`, beside Probe A and Probe D |
| `docs/lipsync.md`, `docs/faces.md` | `docs/research/lipsync.md` and `docs/research/faces.md`, added to the nav |
| `docs/testing.md` | Its six tests, with every run, join REDcode's `docs/testing.md` under **Lip Sync** |
| The MCP tools | `packages/redcode-mcp/src/server.ts` (decision 4) |
| The changelog lines | Under Unreleased in REDcode's CHANGELOG, written again for REDcode, in the release that carries L1 |

The ThirdPartyNotices need no new entry: three.js is already in them, and the core adds no other package.

## The editing loop (the owner, 2026-11-25)

The owner: viewing a line's lip sync, swapping heads to see how it plays on each, editing it, adding or changing its voice, and changing the line itself all belong to the editor's loop, and so does starting from scratch, with no game character: a head, a typed line, a voice, takes. Where each stands:

| Part of the loop | Today (L1) | What it takes | Whose |
|---|---|---|---|
| **View** a line's lip sync | Built: lines by scene, the voice, the curves, the head | — | REDcode |
| **Swap heads** to see a line on another | Not built: the line plays on the head it was made for (or a sketch) | A **Head** picker in the tab: any character's head, V's male and female heads among them, the line on it at once. The game keeps lip sync per line, not per head, so any clip plays on any head; the head solver (`faceSolve.ts`) already reads each head's own poses. EDGEfab's notes had it as Change Head | REDcode |
| **Edit** the lip sync | Built for a made line (2026-12-30, [Made lines](made-lines.html) W4 and W5); a game's line cannot be changed yet | Change a track's keys on the curves (drag, scale a stretch, smooth), and make it again from the words or the voice (the letter timing, or Audio2Face as L3) | REDcode |
| **Add or change a voice** | Add a Line speaks new words in the character's voice through EDGEwave; heard in the tab only | A game line's voice replaced by a new take or a WAV, as a `.wem` in the project at the game's path. REDcode cannot write `.wem` (WolvenKit's WAV import is a stub, #5); EDGEwave's `.wem` route through the modder's own Wwise 2023.1.14 is spiked (EDGEwave's `docs/voice-lines.md`, step 5, "Next"). So the voice goes through EDGEwave | EDGEwave, called from the tab |
| **Start from scratch** (the owner, 2026-11-25) | Not built: the tab opens on a game character and Add a Line speaks in that character's voice | A start with no game character: pick a head (or keep the default shown), type a line, pick a voice, **Speak**; the line is then in the tab's list to pick again. **Speak** does the middle already: EDGEwave's `speakLine` with a `voice` in place of a `character`, the timings, the lip sync made from them |
| **The voice** | Not in the tab. EDGEwave picks it: its character voices list (`%LOCALAPPDATA%\EDGEwave\characters.json`), and for a character not in it, its picker on the first Speak (a voice in the account, or one designed from a description). Changed only through **EDGEwave: Character Voices…**, Pick Another Voice | A **Voice** control in the tab: which voice speaks now, and Pick Another or Design One, through EDGEwave. Needs an EDGEwave call to read and choose a character's voice (to ask EDGEwave once L2 is agreed; today REDcode could only run its command) | EDGEwave, called from the tab |
| **Made lines and takes** | Add a Line's line lives in the tab until it closes; **New Take** speaks again, and an earlier take cannot be picked | The made lines listed with the game's, per character or head (EDGEwave keeps every take in `lines\<character>\`, with its timings), and each take as a button (Take 1, 2, 3), as the Audio2Face versions are. A kept take costs nothing | REDcode, over EDGEwave's takes |
| **Change the line** | Not built | New words for a game line: its subtitle (the localization entry, through the LocKeys code REDcode has), a new voice (above) and lip sync made from both, written together | REDcode, with EDGEwave for the voice |
| **Into the game** | Not built | Each of the above written into the project as the game's own files (the lip sync `.anims` with float tracks, the `.wem`, the subtitle), packed and heard in the game | REDcode; REDbridge #14 for the float tracks |

So L2 is this loop, not only writing a made line: its own design page, agreed before code, in stages, with EDGEwave asked for the `.wem` call.

Two more things L2 must do, for [The Speaking Scene](speaking-scene.html) (the owner, 2026-11-25):

- **A saved line the timeline can read.** A made line (its words with their times, the voice take, the lip sync) is saved as one thing with a name and a place, so the Animation Timeline's Line lane (TL6) and later EDGEdirector can put it on a track and play it with its head. The format is L2's to choose, with TL6's needs in it: the voice file, the words' times, the lip sync clip, the character or head it was made for.
- **The in-game probe P-line** ([The Speaking Scene](speaking-scene.html#the-probe-that-decides-step-8-p-line)): a made line with its lip sync on an NPC, in a game `.scene` from EDGEquest and from a REDnode package. It decides how the line reaches the game for EDGEdirector and EDGEquest.

## Phases

| Phase | What | Needs |
|---|---|---|
| **L1: merge and wire** | **Built 2026-11-24, hand test pending.** Merge `lipsync`, move each file to its place (above), wire the command, the tab, the two links and the MCP tools. The checks without VS Code run again from their new places (they pass). Then the tab's first hand test in VS Code, which never ran in EDGEfab: see, the head, Add a Line | REDbridge 0.16.0 for the head (REDcode's minimum is 0.18.0 already). EDGEwave 0.3.0 for Add a Line: it has `speakLine` (EDGEwave #13, checked in its `v0.3.0` tag on 2026-11-24) |
| L2: the editing loop | [The loop](#the-editing-loop-the-owner-2026-11-25): edit a line's lip sync, add or change its voice, change its words, and write each into a project so it plays in the game. Its first stage, writing a made line as the game's `.anims` with a call for other tools, is [Made lines into the game](made-lines.html) (#51, the owner's word through the REDnode session, 2026-12-12; agreed the same day, with the tab's make, view, Try in Game and Add to Project as its W3, Audio2Face as W4 and curve editing as W5). Its probe wrote one made line on 2026-12-12 and it read back whole; P-line, in the game, is the REDnode session's | REDbridge 0.15.0 or later: its `.anims` import keeps the float tracks (checked 2026-12-12 on 0.23.0). EDGEwave for the `.wem` |
| L3: Audio2Face as a choice | The A2F version as a way to make a line's lip sync, beside the letter timing: a button that makes one for any line, where today only the spike's versions show (`tools/probes/lipsync-a2f`). On the roadmap at the owner's wish (2026-11-25); scheduled as [Made lines](made-lines.html) W4, inside the tab, on 2026-12-12; **built there on 2026-12-30** ([as built](made-lines.html#w4-as-built)) on the `multi` model, with the owner's look after | Docker Desktop and an NVIDIA RTX graphics card; no key |
| L4: live lip sync | LS2 in the game, then perhaps a REDnode pack that speaks a made line on a spawned NPC, as EDGEanim plays a made clip | Nothing: LS2 passed on 2026-12-30. Its own design page first |

Open from EDGEfab's notes, for L2 and after:

- How the fit gets timings for the game's own lines without uploading them: a local aligner, shipped fitted numbers, or no alignment.
- V's female head with a Change Head button, the scene's actor for minor characters' heads, the head's textures, eyes and hair, and the mood under a line.

## L1 as built

Built on 2026-11-24. The reading, head and speech checks pass against the game from their new places, and the three MCP tools answer through an MCP client. The tab itself has not run in VS Code yet: that is the hand test ([Tests](../testing.html#lip-sync-l1-the-editor-in-redcode)).

| Part | Where | Notes |
|---|---|---|
| The core | `packages/lipsync-core` (`@edgemodders/lipsync-core` 0.1.0, not published), built as `anim-core` is | Its files are `lines.ts` (the reading, EDGEfab's `index.ts`), `face.ts`, `faceSolve.ts`, `speech.ts`, `shapes.ts`, `arkit.ts` |
| The bridge | `callOf(client)` | The core keeps its one call function (`BridgeCall`) and `callOf` makes one from REDcode's `BridgeClient` or REDnode's `kernel.bridge()`. This is in place of anim-core's `Bridge` type, so the package depends on nothing and the code moved unchanged |
| The cache | `setLipsyncCacheDir(dir)` | REDcode gives `<global storage>\cache\lipsync`; the MCP server `%LOCALAPPDATA%\REDcode\mcp-cache\lipsync`. EDGEfab's `versions` folder is moved over once, at the first start |
| The command | `redcode.openLipSync`, **REDcode: Open Lip Sync** | Takes a character and a clip as arguments too |
| The tab | `src/lipsyncTab.ts`, `src/lipsyncPage.ts`, panel type `redcode.lipsync` | Wired in `src/lipsync.ts`. It comes back after a window reload on its character and line, waiting up to half a minute for REDbridge to start |
| The head viewer | `webview/lipsyncHead.ts`, bundled to `media/lipsync/head.js` | Its own browser script, on the three.js REDcode bundles already |
| The voice | REDcode's own `sound()` | No second REDbridge and no other tool |
| Add a Line | EDGEwave's `speakLine`, called with `by: "REDcode"` | Found with `extensions.getExtension("edgemodders.edgewave")`; without EDGEwave the tab says so |
| From the audio player | A **Lip Sync** button | New in the core: `lipsyncOfVoice`. The voice file's name starts with the voice tag and ends with the line's id; the line's subtitle file is named after its scene, which leads to the set and the clip. A few milliseconds once the game's lists are read. The button shows only when the game has a clip for the line; a voice line copied into the project finds it too |
| From the animation view | **Open in Lip Sync** in the bar of a lip sync set | New in the core: `lipsyncSetLanguage` (a set is known by its path) and `lipsyncOfSet` (the game's lip sync map names each set beside its voice tag). Opens at the picked clip's line |
| The API | `REDcodeApi.openLipSync(character?, clip?)` | New in the core: `lipsyncOfClip`, which finds the line's scene so the tab lists it |
| MCP | `lipsync_lines`, `lipsync_line`, `lipsync_make` in redcode-mcp | Unreleased. `lipsync_make` reads no game, so it starts no REDbridge |
| Opening at a line | The scene filter | The tab lists a character's scenes a page at a time, so a line is opened by setting the scene filter to its scene. The filter box shows it and can be cleared |

Found on the way:

- EDGEfab's MCP server on this PC still lists `fab_lipsync_*` (seen 2026-11-24). Whether that is an older installed EDGEfab is **unverified**.
- The lip sync cache is not stamped with the game's version as REDcode's export cache is, so heads and clips exported before a game patch stay until the folder is cleared. To do with L2.
- A character with more than 400 scenes (V has 487) is not searched whole when a line's subtitle file does not lead to its scene. No such line was met.

## Left on the owner's PC from EDGEfab

| What | Where | When to remove it |
|---|---|---|
| The LS2 test archive and app | `edgefab_ls2_shapes.archive` in `archive\pc\mod`, and the app `edgefab-ls2-shapes` in REDnode's apps folder | Both replace the women's face graph. Remove them once LS2 has run, or before playing normally. **Not done until 2026-12-11**, when the REDnode session found every woman's jaw open in the game; and it was moved out (`docs/testing.md`, Test files left in the game). Version 2 was in the game for its test only, and out since 2026-12-30, 17:31 |
| The Audio2Face container | Docker: container `a2f-nim`, network `a2f`, volume `a2f-cache`, client image `edgefab-a2f-client` | The spike's, the owner's own; it holds their NGC key, never printed. The tab does not use it: it makes its own, `redcode-audio2face` |
| EDGEfab's cache | `%LOCALAPPDATA%\EDGEfab\cache\lipsync` | REDcode moves its `versions` folder over at its first start with L1 (decision 3). The rest (heads, clips) can be deleted after that |
