---
title: EDGEanim
---

# EDGEanim: prompt, add and replace clips

Draft 0.2, 2026-11-22, agreed with the owner the same day (every decision below), with the owner's wishes for the pack added. AT1, AT2 and AT3 are built the same day (the AT2 and AT3 hand tests pending); AT3r (its release) and AT4 (V) are not.

**The name (the owner, 2026-12-02):** **EDGEanim** names REDcode's animation work as a whole, the animation view with its timeline and editor and the pack in the game, which carries the name because it works as one half of that whole. The pack was **Animation Tools** until then, never released, and was renamed before its first release with its ids: the folder `packs/edgeanim/`, the app id `edgeanim`, the tag `edgeanim-v<version>`, the zip `EDGEanim-<version>.zip`, its own project `Documents\REDnode\EDGEanim`. Its Nexus page is 40375 (the first, 39316, was taken down by Nexus Mods on 2026-12-02 for naming Uthana, which it counts as an advertisement, so the Nexus page, its file and changelog name no AI service; the wiki does); its title may keep "Animation Tools" so searches find it, while the banner, the description and the app say EDGEanim. Inside REDcode the commands keep the REDcode category, as the sector view's do. This page keeps its file name and the stage names AT1 to AT4, and dated results elsewhere keep the old name.

The owner, 2026-11-22: a REDnode tool pack (then called Animation Tools, now **EDGEanim**), to prompt an animation and play it on a spawned NPC in the game, beside REDcode's own viewing, prompting and importing, so the workflow is seamless. EDGEfab's part (manual editing) is still being thought about. It may share a library with REDcode.

## What the probes settled

From the [animation research](../research/animation-authoring.html) and its probes ([testing](../testing.html#animation-probe-a)):

| Probe | Settled |
|---|---|
| **A** (2026-11-21) | A clip imported through REDbridge plays in the game, once its fallback frames are cleared (REDbridge main, unreleased) |
| **D** (2026-11-22) | Uthana makes a clip from a text prompt onto a stand-in character made from the game's files, **with the game's own bone names and rest pose**, so no retargeting and no Blender. It plays in the game as a new clip and in place of a game clip |
| **D, run 1** | The game needs every channel its clips have: rotation and translation on all 71 bones. With translation on `Hips` alone, the body warped |
| **D, run 2** | Uthana stands the heel joints on its floor; the game keeps them about 3 cm up. The fit lifts the hips to match |

Still open: a clip that moves (Probe B: workspots apply no root motion), overriding one of V's clips without replacing the whole file (Probe C), V as an actor (REDnode #47), video to motion, and a woman's rig (only `man_base` was tried).

## The parts

| Part | What | Where |
|---|---|---|
| **`@edgemodders/anim-core`** | The shared library: the Uthana client, the stand-in character for a rig, the fit, and adding or replacing a clip through REDbridge. No VS Code and no REDnode imports | `packages/anim-core` in this repo, beside `world-view` |
| **REDcode** | In the animation view: **Generate with Uthana**, **Add Clip from GLB**, **Replace Clip from GLB**; the commands, and MCP tools for assistants | `extensions/redcode` |
| **EDGEanim** | A REDnode pack: prompt, generate, swap and play on a spawned NPC, all in the game; and play any clip the project has | `packs/edgeanim/` in this repo, released on its own, as EDGEbuilder's Remove Doors is |
| ~~**EDGEfab** (later)~~ | ~~Manual editing: timing, trim, loop, mirror, posing, over the same library~~ | Moved to REDcode and this pack on 2026-11-24 (the owner: EDGEfab is reduced to props and clothes for now): the [Animation Editor](animation-editor.html) |

So Uthana moves from EDGEfab's planned E3 to REDcode. EDGEfab hears of it on its repo once this page is agreed, with the owner's go.

## 1. `@edgemodders/anim-core`

Made from the probe's scripts (`tools/probes/anim-probe-d`), with the same rules:

| Part | Does |
|---|---|
| `uthana(key)` | `createCharacter`, `textToMotion` (3.0, Lite, Mini), `job`, `wait`, `download` (GLB, 30 fps, in place or moving). Uthana's GraphQL at `https://uthana.com/graphql`, Basic auth with the key |
| `standIn(bridge, rig)` | The rig's base body skinned on its rigs (`man_base`, `woman_base`; REDcode's `baseBodyGlb`), uploaded once per Uthana account with auto-rig off. The character id is kept in `%LOCALAPPDATA%\Edgemodders\anim\characters.json`, by rig and by a fingerprint of the key (a hash, never the key). Uthana answers the same id for the same file, so a lost record costs only an upload |
| `fitClip(motionGlb, rigClip, name)` | Uthana's keys by bone name onto the nodes of a game clip on the same rig. Every channel that game clip has: Uthana's rotation on every bone and translation on `Root` and `Hips`, the rig's rest value elsewhere. The hips lifted until the lowest heel or toe is as high as the game clip's. WolvenKit's extras from the game clip, its float tracks held constant, no fallback frames, no events. Answers the GLB, and its checks: channels, bone lengths, the grounding |
| `addClip(bridge, project, glb, set)` | REDbridge's `project.import` into the project's set for the rig (a new set on the rig the first time, `keep` after) |
| `replaceClip(bridge, project, glb, gameSet, clip)` | The same over the game's set: a copy at the game's path (`template` the first time), that clip updated, every other clip kept |
| `fitFromGlb(...)` | The fit for a GLB from elsewhere (Blender, Mixamo): by bone name only, so it must already be on the game's rig. Retargeting from other skeletons is EDGEfab's |

Each made clip keeps its source beside it in the project's `source/raw/<set>.sources/`: Uthana's GLB, and a `.json` with the prompt, model, length, Uthana's motion id and the date. Uthana's terms give a paying customer the output, and may use inputs and outputs for training.

The rig's reference game clip is a standing idle: `stand__2h_on_sides__01` for `man_base` (Probe D's), and `stand__2h_on_sides__02` for `woman_base` (her `__01` set has only variations: warm-ups, exercises).

Published to npm as `world-view` is, when the owner says. REDcode bundles it from source.

## 2. REDcode

### In the animation view

A **Generate** button in the view's bar opens a panel above the clip list:

| Field | |
|---|---|
| Prompt | The words. Uthana rewrites them unless **As written** is ticked |
| Length | 4 to 10 s (3.0), 5 to 10 s (Lite, Mini) |
| Model | 3.0 (best, $0.10 a second), Lite ($0.10), Mini ($0.075) |
| In place | On by default: workspots apply no root motion. Off keeps the travel (**unverified** in the game, Probe B) |
| Name | The clip's name, from the prompt (`wave_hello`), editable |
| Goes to | **Add to the project** (the project's set for this rig), or **Replace `<clip>`** when a game clip is shown |

The button says the cost (**Generate, $0.50**). Uthana charges only a finished job. The panel shows each stage (the stand-in uploaded once, the job queued and running, downloaded, fitted, imported) and then the new clip plays on its body. A failed check (a bone without its length, a bone the rig lacks) stops before the import and says which.

**Add Clip from GLB** and **Replace Clip from GLB** sit beside it: a GLB already on the game's rig, through the same fit. They serve Blender, and the planned Edit in Blender for a clip ([research](../research/animation-authoring.html), R1).

### The project's sets

| Kind | Path |
|---|---|
| Added clips | `<mod>\anims\<name>\<name>.anims` (`mymod\anims\wave_hello\wave_hello.anims`), one set per clip, lowercase: the place EDGEfab and EDGEdirector agreed for a made animation ([EDGEfab #7](https://github.com/Edgemodders/EDGEfab/issues/7)) |
| Each added clip's record | `source/raw/<mod>/anims/<name>/<name>.edgefab.json` (`kind: "anim"`, an `id` made once and kept, `name`, and `anim`: `rig`, `seconds`, `fps`, `rootMotion`, `loop`, `name`), beside the clip `<name>.glb` on the game's rig and the motion as it came, `<name>.source.glb`. EDGEdirector's index finds made animations by this record |
| Replaced clips | The game's set at the game's path, a copy in the project with every other clip kept |
| A replacement's sources | `source/raw/<game set>.sources/<clip>.glb` and `<clip>.json`: no record, since the clip is the game's |

A replacement swaps the whole file, so two mods that replace clips in the same set conflict, the first loaded wins. The panel says so once. If Probe C passes, replacements become ArchiveXL override sets.

### Commands and MCP

`redcode.anims.generate`, `redcode.anims.addClip`, `redcode.anims.replaceClip`, and MCP tools `anim_generate`, `anim_add_clip`, `anim_replace_clip` (redcode-mcp), so an assistant can make a clip from words. `REDcodeApi.generateAnimation(...)` for other tools, such as EDGEdirector.

### Keys

The Uthana key from the shared store, service `uthana`, which joins the Keys view's list. It is already saved on this machine.

## 3. The EDGEanim pack

What the owner wants of it (2026-11-22), among the rest:

- **Pick a character** (an NPC), **spawn** it in front of V, **prompt** a new animation for it, **pick** it from a list of the custom animations for that character, and **play** it on the NPC.
- **Prompt animations for V**, pick them, and play them on V at once.

Its own release and Nexus page, as EDGEbuilder's Remove Doors has: `packs/edgeanim/` with `pack.json` (id, name, version, the REDnode it needs, its guide), its own changelog with Nexus lines, `nexus/` for the page, and its apps under `apps/`. REDcode's release workflow gains **EDGEanim** beside REDcode, the theme, redcode-mcp and world-view, with its own tag (`edgeanim-v<version>`) and **Update Nexus Mods**, through EDGErepo's Nexus tool. Its wiki page in EDGEweb follows each of its releases.

A REDnode Node mod with one window, made in Node with REDnode's `ui`, as Remove Doors and the probes are:

| Part | |
|---|---|
| **Project** | REDcode's open project, from `%LOCALAPPDATA%\REDcode\project.json`, which the `redcode` package reads. A menu when several windows have one (`projects()`). When none is open, the pack's own WolvenKit project, made on first use in `Documents\REDnode\EDGEanim` (**unverified** whether REDnode would rather name the place) |
| **Prompt** | Prompt, length, model, in place, name, as in REDcode; **Generate** with its cost |
| **Character** | A list to pick from: **V**, and NPCs by their records, each with its rig (`man_base` or `woman_base`), searchable, with a few to start (the Trauma Team paramedic, Probe D's, and a woman's). **Spawn** puts the NPC 3 m in front of V, facing V; **Remove** takes it away. Only NPCs on a rig anim-core knows are offered (**unverified** how a record names its rig: through its entity's skeleton, to be read when built) |
| **Clips** | The custom animations for the picked character: every made clip in the project on its rig, found by their records (`madeClips`), newest first, with the prompt from the record as its description. Pick one and **Play**, or play it as soon as it is made (**Play when made**, on by default). **Stop** returns the NPC to standing |
| **Status** | Each stage, as REDcode's panel shows them |

The pack bundles `anim-core` into its `mod.mjs` at build. Generate runs the whole chain with no VS Code: the key, the stand-in, Uthana, the fit, the import into the project's set, the pack (REDcode's `src/pack.ts`, which has no VS Code imports), the swap, a workspot written with the clip, and play. If REDcode has the same project open, its Project view and animation view refresh by themselves.

| Permission | For |
|---|---|
| `keys:uthana` | `secrets.askShared('uthana')`: REDnode's own window asks the first time. **Unverified** whether REDnode's Keys view and its key check know the service `uthana` (nothing in REDnode's source names it); if not, that is a small request to REDnode |
| `bridge` | REDbridge through REDnode, for the stand-in, the import and the pack |
| `archives` | The swap into the running game |

`requires`: the REDnode with `world.writeWorkspot`, and the REDbridge that clears fallback frames (the next release after 0.18.0).

### V

Prompting and playing on V, as the owner asked, needs two things the NPCs do not:

| Need | State |
|---|---|
| **A package that plays a clip on V**: a workspot on the player, or a stand-in copy of V | REDnode #47 (V as an actor), open, filed by EDGEdirector. The pack's need is on it (2026-11-22, https://github.com/Edgemodders/REDnode/issues/47#issuecomment-7080037970). REDnode's V actor spike (REDnode 0.70.0, built, not yet run in the game) tries both ways; its 0.2.0 adds REDcode's test (steps 13 to 17): two written workspots, one on V's skeleton and one on the NPC rig, each with V's own clip and two NPC clips, played on V with jumps, and the NPC-rig one on the copy |
| **V's own rig**: V's skeleton has about 152 joints where the NPCs' have 71, and FPP and TPP differ | REDnode's answer (2026-11-22, from the game's files): V's own clips and the player workspots are on `player_man_skeleton.rig` or `player_woman_skeleton.rig`; the photo mode copy of V animates on `man_base`, so way B may take NPC clips as a spawned NPC does (**unverified** until the spike runs). Then **Probe E**, if V needs clips on V's own rig: whether that rig has a body REDbridge exports skinned, and whether Uthana keeps it as it kept `man_base` |

Until both are in, the pack's **V** entry says what it waits on, and the rest works on NPCs.

**Answered since (2026-11-23 and 2026-11-29):** REDnode's spike ran in the game on 2026-11-23. Way A works for the game's own player workspots, but NPC clips do not play on V, so clips for V must be on V's skeleton; the photo mode copy crashed the game. Probe E (2026-11-29, below) found that a clip made on the NPC rig converts to V's skeleton by bone name, so no second Uthana character is needed. What is left is REDnode's call to play a written workspot on V, with a third-person view to watch it (asked on #47, 2026-11-29, https://github.com/Edgemodders/REDnode/issues/47#issuecomment-7255294903; one build for REDcode and EDGEdirector, its place in REDnode's order the owner's). See [AT4 as built](#at4-as-built-2026-11-29).

## Order

| Step | What | Ends with |
|---|---|---|
| **AT0** | REDbridge's fallback frames fix released (REDbridge 0.19.0, by the REDnode session, on the owner's go). Not a blocker: the fit empties each clip's fallback frames itself, so made clips are safe on 0.18.0; the fix matters for GLBs imported without the fit | `redcode.minBridgeVersion` raised with a REDcode release, when it comes |
| **AT1** | `@edgemodders/anim-core` from the probe's scripts, with checks run on the PC against the game and Uthana (a recorded Uthana GLB is never committed) | The probe's own clips made again through the library, byte for byte |
| **AT2** | REDcode: Generate, Add and Replace in the animation view, the commands, the MCP tools, `uthana` in the Keys view. **Built 2026-11-22**, hand test pending | A hand test: a clip from words in REDcode, then in the game through Pack and Play and Probe D's package |
| **AT3** | The EDGEanim pack, on NPCs: character, spawn, prompt, the clip list, play. **Built 2026-11-22**, hand test pending | A hand test in the game, with REDcode closed, then with it open |
| **AT3r** | Its release: the zip, a GitHub release `edgeanim-v<version>` from REDcode's release workflow, and its own Nexus page, which the owner makes (the page, then its images) | After AT3's hand test passes, on the owner's go |
| **AT4** | V: Probe E, then V in the pack once REDnode #47 lands. **REDcode's side built 2026-11-29** (clips for V made, converted, shown and listed); playing on V waits on REDnode's call | A clip made for V plays on V |

Each step has its hand test in [testing](../testing.html) before the next starts.

## Decisions for the owner

| # | Question | Recommendation |
|---|---|---|
| 1 | Where clips made from the game go | **Agreed 2026-11-22:** REDcode's open project; the pack's own project when none is open |
| 2 | Does the pack work without VS Code | **Agreed 2026-11-22:** yes, through REDnode's REDbridge |
| 3 | The library's name | **Agreed 2026-11-22:** `@edgemodders/anim-core`, like `edgemat-core` |
| 4 | Where added clips go | **Agreed 2026-11-22**, then changed the same day by the owner: one set per clip with its record, as agreed on [EDGEfab #7](https://github.com/Edgemodders/EDGEfab/issues/7), so EDGEdirector finds REDcode's clips with no change (one set per rig was the first answer) |
| 5 | In place by default | **Agreed 2026-11-22**, until Probe B shows how a moving clip plays |
| 6 | MCP tools in AT2, not later | **Agreed 2026-11-22**: an assistant making clips from words is the AI-first path, and EDGEdirector will want it |

## AT1 as built (2026-11-22)

`packages/anim-core` (`@edgemodders/anim-core` 0.1.0, not published), Node 18, no dependencies:

| File | |
|---|---|
| `src/uthana.ts` | The client, the models and their prices, `cost` |
| `src/fit.ts` | `fitClip` and `lowestFoot`, from the probe |
| `src/game.ts` | `Rigs`, `rigFor`, `exportGame` (its own cache, emptied when the game changes), `referenceClip`, `standInGlb`, `standIn`, `ensureProject`, `addedSet`, `addClip`, `replaceClip`, `clipsIn`, `asBridge` (REDcode's `request` or REDnode's `call`) |
| `src/generate.ts` | `generate`, `clipNameFor` |
| `src/glb.ts` | `readGlb`, `writeGlb`, `readAccessor`, `readGlbHead`, `clipOf` |

`scripts/check.mjs`, run on the PC with the game and the Uthana key: **all 18 checks pass.**
- The library makes Probe D's two sets again from Probe D's downloaded motion, **byte for byte** the probe's: the added set (45,378 bytes) and the replaced idle set (5,660,892 bytes, its 292 clips kept). One difference had to go first: the game's export has `-0` in six rest translations, which the probe's script had turned into `0`; WolvenKit keeps the sign, so the fit now writes `0`.
- Uthana, with no paid job: the key works, the stand-in uploads to Probe D's character (`cz6QP1PNTjpH`), a second ask is answered from the record, the record holds no key, and the download of Probe D's motion is the probe's file.
- The woman's rig: her reference clip animates the same 71 bones, and her stand-in (187 joints) has all of them. Her stand-in is not uploaded yet.

Then the layout of [EDGEfab #7](https://github.com/Edgemodders/EDGEfab/issues/7) (decision 4, changed): `addClip` writes each clip in its own set with its record, and `madeClips(project)` lists them by their records. Two more checks pass (20 of 20): a clip gets its own set, `.glb` and record, and made again keeps its id. **EDGEdirector's own reader** (`projectAnims` in EDGEdirector's `src/core/made.ts`, bundled and run on the check's project) finds both clips with their rig, length, frame rate and `.glb`.

Not yet run: `generate` end to end, which starts a paid job. Its first run is AT2's hand test.

**EDGEfab's answer on #7** (2026-11-22, https://github.com/Edgemodders/EDGEfab/issues/7#issuecomment-7080113370): the record's name `<name>.edgefab.json`, and `madeBy` and `source`, are fine; it asked for a `license` shaped like its prop records' (`{ source, plan, terms, note }`), and for the modder to be asked before a clip it has edited is made again or replaced. An EDGEfab edit keeps `id`, `madeBy`, `made`, `source` and `license`, and adds `edited` and `edits`. Both asks are in: `uthanaLicense()` (from Uthana's terms 2.0.0, read 2026-11-22: a paying customer owns the output to the extent rights exist, 4.2; Uthana may train on inputs and outputs, 6.2), and `EditedClipError`, which `generate` raises before Uthana is paid. Checks 22 of 22. EDGEfab will use anim-core from npm once it is published.

## AT2 as built (2026-11-22)

| Part | Where |
|---|---|
| The Make panel | `webview/animViewer.ts` (`makePanel`): **Make** in the animation view's bar opens it above the clip list: the words, model and length (with the price on **Generate**), In place, As written, the name, and **As a new clip in the project** or **Replace <clip>** (on a game set, in a copy of its set; on a made clip's own set, **Make <clip> again**). **From a GLB…** beside it. Each stage shows under it. Offered on `man_base` and `woman_base` sets with a project open; otherwise the panel says why |
| The host | `src/animMake.ts` (`makeClip`): the name (a taken name made from the words gets `_2`; a typed one asks **Make It Again** or **Keep Both**, and says when EDGEfab has edited it), closing tabs on a set it replaces, the key, anim-core's `generate` or the fit of a `.glb`, then the Project view refreshed. `src/cr2wEditor.ts` (`animsMake`, `make` in the payload, stages as `animsMakeStage`), `src/animCommands.ts` (the commands, the editor's hook, `generateAnimation`) |
| Commands | **Generate an Animation from Words** (named "with Uthana" until 2026-12-02: no AI service in store-visible titles), **Add a Clip from GLB** (also on a `.glb` in the Project view), **Replace a Game Clip**, each with a notification for its stages; the made clip opens in the animation view |
| `REDcodeApi.generateAnimation(options, caller)` | The key through `keys.get` for the caller, so the modder is asked once ([API](../api.html)) |
| MCP | `anim_generate`, `anim_add_clip`, `anim_replace_clip`, `anim_made_clips` in redcode-mcp, which now starts REDbridge with `--keys`; the key from `UTHANA_API_KEY` or the store ([MCP](../mcp.html)) |
| Keys | `uthana` in REDcode's known services, and in REDbridge's (REDbridge main 4942dc3, unreleased: its name and `UTHANA_API_KEY`) |

Checked offline: typecheck and build; the unit checks (75); anim-core's check (22); the MCP tools over stdio (`anim_add_clip` writes the clip, its set and record; a second of the same name is refused without `again`; `anim_made_clips` lists it; `anim_generate` read the key from the store through REDbridge and stopped at its length check, with no job). The panel and the commands are the hand test's, with the first paid Generate ([testing](../testing.html#animation-tools-at2)).

## AT3 as built (2026-11-22)

`packs/edgeanim/` (EDGEanim 0.1.0, unreleased; its `README.md` has the files): one REDnode Node mod, `src/mod.mjs`, built by `build.mjs` into `dist/packs/edgeanim` with anim-core and REDcode's `pack.ts` bundled in (52 KB). Permissions `bridge`, `archives`, `keys:uthana`; REDnode 0.68.0 or later (`ui.select`).

| Part of the window | |
|---|---|
| The project line | REDcode's open project, from `%LOCALAPPDATA%\REDcode\project.json`; otherwise the pack's own WolvenKit project, `Documents\REDnode\EDGEanim`, made on first use. The title bar's refresh looks again |
| **Character** | The Trauma Team medic (`Character.trauma_team_paramedic`, man), a corpo plaza man and woman (`Character.LightCrowd_corpoplaza_ma` and `_wa`), or another record with its rig picked; **V** is listed and waits on REDnode #47. **Spawn** puts them 3 m in front of V, facing V (Probe A's yaw); **Remove** |
| **Make a clip** | The words, the model and length, a name, **In place** and **Play when made**; **Generate, $0.50** with its price. A taken name gets `_2` (the pack never makes a clip again in place, so EDGEfab's edits cannot be lost from the game). The key through `secrets.askShared('uthana')`; each stage on the status line |
| **Custom animations** | The made clips on the character's rig (`madeClips`), newest first, with their words; **Play** and **Stop** |

**Play:** the project is packed and swapped in only when a file under its `source/archive` changed since the last swap; the rig's workspot `animtools_<rig>` is written again (REDnode's `world.writeWorkspot`, on `man_base.rig` or `woman_base.rig`) only when its clips changed; a new workspot respawns the character carrying it (`world.useWorkspot` with `workspot` and `entry`), otherwise `world.jumpWorkspot`.

Checked outside the game (`packs/edgeanim/check.mjs`): the built `mod.mjs` with a stand-in `rednode` over the real REDbridge and a fake Uthana serving Probe D's motion. The window finds a REDcode project from a stand-in `project.json`; Spawn; Generate runs the whole chain (stand-in upload, job, download in place at 30 fps, fit with the hips lifted 3.1 cm, import into its own set with its record, pack, swap, workspot, play); a second Generate of the same words is `_2` and the workspot then holds both; Play of the first jumps, with no pack or swap; Stop; the woman's list is empty. Found and fixed there: the character faced away from V (a turn too many), and every Play packed and swapped again.

**Unverified until the hand test:** the corpo plaza crowd records on their rigs with a written workspot; the woman's stand-in on Uthana (not uploaded yet, so its first Generate uploads it); REDnode's key window for `uthana` (it takes any service id, unnamed).

## AT4 as built (2026-11-29)

The owner's goal (2026-11-29): make new animations for V and play them on V in the game on demand. The owner also asked for a way to choose whether a clip is for an NPC or V, and hoped one Uthana motion could serve either. It can.

### Probe E: V's skeleton, from the game's files

Scripts in `tools/probes/anim-probe-e/` (read only; exports in a temp cache).

| Finding | So |
|---|---|
| `player_man_skeleton.rig` and `player_woman_skeleton.rig` have 153 nodes. All 72 of `man_base` / `woman_base` are there, within 1 cm (0.96 cm on the man, 0.85 cm on the woman, the hips the most). Their rest rotations differ (up to 10 degrees on the feet), which does not matter for a pose made of local rotations | A clip made on the NPC rig converts to V's by bone name: the same Uthana stand-in, no second upload |
| The other 81 nodes are the animators' control rig: hand and foot IK targets, pole vectors, hips and chest controls, the first-person camera's aim and target, the weapon IK, `arms_*_space` | They must be keyed: an NPC clip keys only 142 channels, and REDnode's test saw one throw V's first-person camera over |
| V's own clips key all 153 nodes. A one-frame idle has 304 channels; a moving clip has 456, with scale | A converted clip keys rotation and translation on every node (304), as the one-frame idles do |
| In V's own clips the control bones move with the body. For example, the right hand's IK target moves 56 cm in V's wave | They cannot be held still: they are worked out from the body pose |
| Learnt from V's own standing set (`player_male__stand__2h_on_sides.anims` and `player_female__...`, which both have the wave `stand__2h_on_sides__01__rh_hi__01`): 39 control bones follow one body bone's position within 1 cm, and 43 its rotation within 2 degrees, in every frame of the set | Those follow their body bone; the rest keep the reference's local value under their parent |
| V's own wave rebuilt from its body bones alone: the body-following bones come back within 0.34 cm. The camera's aim and target, the arm pole vectors, `arms_*_space` and the spine's aim targets come out 10 to 85 cm off on other clips | Those are aim constraints, not rigid links. **Unverified:** whether the game reads them when V plays a workspot |
| V's bodies (`player_base_bodies\...\t0_000_pma_base__full.mesh`, `..._pwa_...`) export skinned on V's skeleton with the NPC deformations rig beside it (268 joints, 0.9 MB) | REDcode shows a V clip on V's body |

### As built

| Where | What |
|---|---|
| anim-core `src/controls.ts` | `learnControlRig` (from V's clips: which body bone each control bone follows, if any, with the reference's offset), `applyControlRig` (the control bones frame by frame from the body). No Node imports |
| anim-core `src/game.ts` | `Rigs.player_man`, `Rigs.player_woman` ("V (man)", "V (woman)", `madeOn` the NPC rig; the reference is V's wave in V's standing set). `standIn` uploads the `madeOn` rig's stand-in. `controlRigFor` learns the rig once and keeps it beside the set's export in the cache. `fitFor` is the fit plus the control bones, used by Generate, Add, Replace, Edit in Blender and the MCP tools. `editClip` works the control bones out again after the steps |
| REDcode's Make panel | **For**: who a new clip is for (the NPC man, the NPC woman, V (man), V (woman)). It defaults to the open set's rig and is greyed out for Replace, which stays on the set's own rig. The quick pick of the commands says that NPC clips do not play on V |
| REDcode's animation view | V's male and female bodies on V's skeletons (`baseBodyFor`), with the NPC deformation graph for the muscles |
| redcode-mcp | `rig` takes `player_man` and `player_woman` |
| The pack | **V (woman's body)** and **V (man's body)** in Character. Generate makes the clip for V. **Play** writes the rig's workspot `animtools_player_man` or `_woman` and plays it on V through REDnode 0.78.0's `world.useWorkspot("player", { workspot, entry })` (built at the owner's word on 2026-11-29, dde8e24, not tested in the game), or jumps with `jumpWorkspot("player", clip)`. **Stop** is `stopWorkspot("player")`, and REDnode gives V back at the end and when the package stops. Spawn says V is already here. An older REDnode's error says it needs 0.78.0 |

Checked: `packages/anim-core/scripts/check-v.mjs` (all pass on both skeletons, against the game: the control rig learnt in about 3 s and cached; V's own wave rebuilt within 0.34 cm; an NPC idle fitted onto V keys all 304 channels with the body's turns unchanged and the camera's aim at the head), and the pack's `check.mjs` (a clip for V's man's body made through the fake Uthana, imported by REDbridge into a set on `player_man_skeleton.rig`, 153 nodes, 304 channels, one stand-in upload for both; played on V through a stand-in REDnode answering as 0.78.0's `"player"`, and Stop gave V back).

**Not run:** anything in VS Code; anything in the game. **Unverified until the game:** whether a converted clip plays on V without throwing the first-person camera (the held control bones), and how it looks from outside. REDnode has no third-person view yet (a camera spike in its V acting test).

**Found in the Clips for V test (the owner, 2026-12-01; `docs/testing.md`, Clips for V):** V's clips were written SIMD (fixed: always compressed); a motion from a GLB started with the Root turned, which turned V's first person view (fixed: the Root starts as the game's); and the animation view's V was armless, since the game keeps V's arms in meshes of their own (`arms_hq\a0_000_p*a_base_hq__l.mesh` and `__r.mesh`, as `a0_000_p*a_base__full.ent` has them). The view now draws them, bound to the body's bones by name (`BaseBody.parts`, `bodyScene` in `webview/animViewer.ts`).

**The owner's input, the same day (not designed, not agreed):**

- **Clips for V's arms alone.** The arms carry most of what shows in first person (every weapon's handling), and the game keeps them apart from the body, so a new weapon may need only an arms clip. An author would open one of the game's arms clips with its arms mesh, see it through V's first person camera (TL9's view), change the arms only, and let the game combine it with the body. To find out first: how the game's first person arms clips are kept (their sets and rig, whether they key the arms alone) and how the game lays them over the body. Unverified.
- **Natural hands.** Uthana's fingers come out stiff and crooked. A spike to find relaxed hand poses in the game's clips (or elsewhere) and graft them onto a made clip's hands: this is the Animation Editor's AE4 probe (`docs/design/animation-editor.md`, Hand pose). The Layer step can already lay another clip on **Left fingers** or **Right fingers**; whether it serves on V's skeleton is untested.

## A made clip's words, and takes (the owner, 2026-11-22)

Asked in AT2's hand test: a made clip's tab should show the words that made it, and offer more takes.

**Built the same day, in the release under test:** a made clip's own tab opens with the Make panel shown. A line says how it was made (Uthana's model, the length, about what it cost, when, and whether the grounding rule went with the words; or the `.glb` it came from). The panel holds its words, model, length, In place and Upper body only, ready for another go. They come from the record's `source`, which already kept them.

**Agreed for after the release (with M2 and Lip Sync L1):** takes.

- **Uthana has no edit of a motion by words.** Its API has stitch and loop (a preview, expected to change: https://uthana.com/docs/api/capabilities/stitch-loop-motions), so a take is a fresh text to motion from the clip's words.
- **New Take** generates again from the words, which can be changed first, at the usual price.
- **Every take is kept** beside the clip (its motion, as `.source.glb` is now), and listed in the panel with its words and date.
- **A take previews on the body for free**, fitted from its kept motion.
- **Use This Take** fits it into the clip, keeping the clip's name and id. Switching costs nothing.
- **The record** gets a `takes` list beside `source`, with the take in use marked. EDGEfab and EDGEdirector read the record; they skip fields they do not know, and will be told.
- **Later, perhaps:** Loop and Join over Uthana's stitch and loop, once it leaves preview.

## Not in this design

- Video to motion: the same chain with a video upload instead of a prompt, once text to motion is in use.
- Editing a clip by hand, and retargeting from other skeletons: EDGEfab's.
- Clips that move the character, and overriding one of V's clips without replacing the file: after Probes B and C.
- Facial animation, events (footsteps) on made clips, synced sets of made clips.
