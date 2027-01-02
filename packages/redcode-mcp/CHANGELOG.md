# Changelog

What changed in each redcode-mcp release. The release notes on GitHub come from these sections; changes are grouped as **New**, **Changed**, **Fixed** and **Other**, and older sections keep the form they had.

## Unreleased

## 0.11.0 (2027-01-02)

An assistant can show a place in the sector view, and find every copy of a mesh in the whole game. Goes out with REDcode 0.10.21 and works with REDbridge 0.24.0 or later.

**New**

- `sector_overlay_set` and `sector_overlay_clear`: an assistant shows the modder a place. It draws points, boxes, areas, camera shots and meshes over a sector in REDcode's 3D sector view, and highlights, ghosts or hides the sector's own things, with no file changed. Needs REDcode 0.10.21 or later running in VS Code (https://github.com/Edgemodders/REDcode/issues/35).
- `world_copies`: every place a mesh, or another file sectors place, stands in the whole game, from the world index, by sector and nearest first from a place or a thing. The project's own sectors stand in place of the game's.
- `lipsync_write` lists a line's `.wem` in the project's voice-over map once it is there, and its answer says at which game path EDGEwave's `voice_take_wem` should make it.
- `lipsync_write` takes `lips: "voice"`: the lips made from the take's sound, brows included, with NVIDIA's Audio2Face on this PC. It is set up once in REDcode's Lip Sync tab; the tool itself never downloads anything, and stops it after the call.
- `lipsync_write` takes `edits`: changes over the lips, such as one word stronger or later, the same as **Edit** in REDcode's Lip Sync tab. Written again without them, the same take on the same lips keeps the line's own.
- **Stop REDbridge** in a REDcode window ends this server's REDbridge too while no tool uses it; the next tool call starts it again.

**Fixed**

- `anim_edit` no longer loses changes saved in an animation's tree in REDcode without a word: it stops, and `overTree` edits anyway.

**Changed**

- REDbridge ends after 15 minutes without a call, to free about 1 GB of memory, and starts again at the next one, which then takes about 7 seconds longer. A document left open with `cr2w_open` keeps it running.

## 0.10.0 (2026-12-20)

Clips for the big man, and a `sector_build` that never does less than it was asked without saying so. Goes out with REDcode 0.10.20 and works with REDbridge 0.24.0.

**New**
- The `anim_*` tools make clips for the big man too (`man_big`), beside the average man and woman and V.

**Fixed**
- An animation made again under a very long name no longer takes the place of the first, and an exit clip no longer writes over another clip that happens to have its name.
- `sector_build` refuses what an older REDbridge would drop without an error, and writes nothing: `changes`, a removal's `instances` or `actors` (REDbridge 0.24.0 takes the whole entry out), and `props.collision`. The message names each one and the REDbridge it needs, 0.25.0 (https://github.com/Edgemodders/REDcode/issues/53).

## 0.9.0 (2026-12-17)

The world index, world building, made lines, and tools that say whether they need asking first. Goes out with REDcode 0.10.19. `sector_build`'s new scene kinds and the sector reads that need them come with a later REDbridge; the rest works with REDbridge 0.24.0.

**New**

- The world index (REDcode's Build World Index, shared by every EDGE tool): `world_index_status` says whether it is complete; `world_things` gives the placed things in a box across every sector, by role or resource; `sector_overlaps` gives the sectors whose things reach into a sector, as REDcode's Overlaps tab finds them, from the index in a few seconds when it is complete.
- World building over REDbridge's `sector.build` (https://github.com/Edgemodders/REDcode/issues/53): `sector_build` bakes an EDGEbuilder scene into a project (meshes, entities, lights, particles, effects, decals, occluders, collision and copies of the game's own things) and writes removals and changes of the game's own entries for ArchiveXL; `sector_find` finds the sectors near a place; `sector_entries` lists a sector's entries with the numbers removals, changes and copies take. `sector_build` writes only into the project. Copies, collision, the new kinds and changes need REDbridge 0.25.0.
- `lipsync_write`: an EDGEwave take written into a project as the game's lip sync (`<mod>\lipsync\<language>\<speaker>.anims`, a clip `f_<hex>`), with a record beside it; without a `stringId` REDcode makes the id and registers the line's subtitle in the project's own files. No service is called.
- `anim_edit` takes a `prop` step: an item put in a slot (`equip`, `slot`) or a slot emptied (`unequip`) at a time, written into the clip as the game's item events, so a workspot that plays the clip puts the item in V's hand.
- `anim_edit` takes a `view` step on a clip for V: `follow` puts V's first person view on the head, and `keys` add looks on top (yaw, pitch and roll in degrees).

**Changed**

- `archive_search`'s description says that `total` above the number of items means the list is cut short, and to use `archive_list` for a whole folder.
- `anim_edit_info` and `anim_edit` refuse a clip made or edited with a newer REDcode, naming the steps they don't know. Before, `anim_edit` could write over steps it could not read.
- `game_start` and `game_stop` now make Claude Code ask the player before every call, in every permission mode, auto included (the `anthropic/requiresUserInteraction` flag, https://github.com/Edgemodders/REDcode/issues/44). Before, only their descriptions asked the assistant to.
- Every tool now carries MCP tool annotations, for assistants such as Codex that decide from them whether to ask first (https://github.com/Edgemodders/REDcode/issues/49). Reads are read only (41 tools). Tools that write only where the modder points them, such as a project, a folder or a file they name, are neither destructive nor open world (26 tools, with `cr2w_close`, which drops a session's unsaved patches). `game_start` and `game_stop` are destructive. `anim_generate`, which calls an outside AI service with the modder's key, and `script_run`, which runs the modder's own script, are open world. So Codex asks before those four only.

## 0.8.0 (2026-12-02)

Game tests by an assistant, and clips for V. Works with REDbridge 0.18.0, as 0.7.0.

**New**

- `game_start`, `game_status` and `game_stop`, for a test an assistant runs by itself: start Cyberpunk 2077 windowed at a small size (or in REDcode's game tab when a REDcode window offers one), wait until REDnode answers, and close it again, with the player's own window mode and size put back afterwards. The assistant asks the player before it starts or stops the game.

**Changed**

- `anim_generate`, `anim_add_clip` and `anim_replace_clip` make clips for V: `rig` takes `player_man` and `player_woman` (V's skeletons). The motion is made on the NPC rig of the same body, and V's control bones are worked out from it. NPC clips do not play on V.
- `library_add` on a made animation clip (its record, `.glb` or `.anims`) makes one `<name>.anim.asset` item with the clip's id and facts, which EDGEdirector lists with no project open (https://github.com/Edgemodders/REDcode/issues/39).
- `anim_edit_info` gives a made clip's `draft`: steps the modder changed in REDcode's Edit tab or timeline and has not applied. `anim_edit` stops when there is one, since it would drop them, unless it is given `overDraft: true` after asking the modder.

## 0.7.0 (2026-11-25)

The Animation Editor, lip sync and sector tools. Works with REDbridge 0.18.0, as 0.6.0.

**New**

- The Animation Editor's tools: `anim_edit_info` reads a made clip's edit steps, the bone groups and its feet (where each foot rests, how far it slides, and the pins that would hold it); `anim_edit` sets, adds or removes steps (trim, loop, key with easings, pin a foot or hand, layer another clip on chosen bones) and imports the clip again, rebuilt from the clip as made.
- Lip sync: `lipsync_lines` (the characters with lip sync, and a character's lip synced lines scene by scene, each with its words, voice file and clip), `lipsync_line` (one line's clip as curves: every track that moves, with its keys) and `lipsync_make` (a spoken line into mouth shapes and the game's lip sync tracks, from when each letter is spoken, as EDGEwave's `voice_speak_line` gives it). They were EDGEfab's `fab_lipsync_*` tools; the Lip Sync editor is REDcode's now.
- Sector tools: `sector_nodes` (a sector's nodes, filtered by class, mesh, property tests or a box), `sector_node` (one in full) and `sector_patch` (change values in a project's copy). `script_list` and `script_run` run the modder's sector scripts, `script_read` and `script_write` let an assistant read one and write a new one, which REDcode's Scripts menu then lists, and `request_get` and `request_done` answer the requests those scripts make for an assistant.

## 0.6.0 (2026-11-22)

Animations made from words with Uthana, from a GLB, or in place of a game clip. The Uthana key from the shared key store needs REDbridge 0.18.0; with an older REDbridge, set `UTHANA_API_KEY`.

**New**

- **Made animations:** `anim_generate` makes a clip from words with Uthana onto the game's own skeleton (it costs the modder money, so it says to ask first), `anim_add_clip` from a `.glb` on the game's rig, `anim_replace_clip` in place of one of the game's clips, and `anim_made_clips` lists a project's made clips. The Uthana key comes from `UTHANA_API_KEY` or the shared key store.

**Changed**

- REDbridge is started with `--keys`, so the `anim_*` tools can read the Uthana key from the shared store. Other tools still cannot reach the store.

## 0.5.1 (2026-11-12)

Every LOD of a mesh in an export. Works with REDbridge 0.12.0, as 0.5.0.

**New**

- `project_export` takes `meshLods`: every LOD of a mesh in the glTF, not only the most detailed one.

## 0.5.0 (2026-11-10)

For EDGEfab and EDGEhack: `library_add`, and image imports with a texture setup. `texture` needs REDbridge 0.12.0; the rest work as in 0.4.0.

**New**

- `library_add`: a game file or a project's file, with the files it needs, as one asset item in the EDGE Library (REDcode issue #19). With no Library yet or no folder given, it answers what to ask the modder. `gamePathFolders` is the Use the game path choice. Works with REDbridge 0.10.0 or later.
- `project_import` takes `texture`, an image's `.xbm` setup (a preset, a texture group, or its fields), and answers the setup read back. Needs REDbridge 0.12.0.

## 0.4.0 (2026-10-27)

The new tool needs REDbridge 0.11.0, the bridge for game 2.5; the rest work as in 0.3.0.

- `mesh_items`: the TweakDB item records whose look shows a mesh, with the `.app` look, root entity and mesh appearance on the way. Needs REDbridge 0.11.0 or later.
- An empty `REDBRIDGE_EXE`, `REDCODE_GAME_PATH` or `DOTNET_ROOT` counts as unset, so REDcode's VS Code settings still apply. A Claude Code plugin passes an option left blank as an empty variable, which hid them before.

## 0.3.0 (2026-10-16)

The new tools need REDbridge 0.10.0 (`loc_*`) and 0.9.0 (`sound_import`, `template`); the rest still work with 0.8.0.

- `loc_languages`, `loc_search` and `loc_get`: the game's on-screen texts (LocKeys), with a project's own over them. Each `loc_search` result names its onscreens file and row, for `cr2w_open` and `cr2w_get_node`. Needs REDbridge 0.10.0.
- `project_import` takes `template`, a game path or `.mesh` to start a new mesh from when a GLB has no mesh to import over, and a mesh import returns `mesh`: submeshes, the GLB's material names per submesh, material entries, appearances and what was resized. Needs REDbridge 0.9.0.
- `sound_import`: override game sound effects in a project from `<hash>.wav` files. Needs REDbridge 0.9.0.

## 0.2.0 (2026-10-16)

The first version on npm, as `@edgemodders/redcode-mcp`. It needs REDbridge 0.8.0.

- Run it with `npx -y @edgemodders/redcode-mcp`. Everything is bundled into one file, so an install pulls no other package. The bundled packages' notices are in `dist/ThirdPartyNotices.txt`.
- TweakDB tools: `tweakdb_types`, `tweakdb_records`, `tweakdb_record`, `tweakdb_flat`, `tweakdb_search`, `tweakdb_names`.
- Game sound tools: `sound_events`, `sound_extract`.
- Project tools: `project_export`, `project_import`, `project_pack`.
- Mod archive tools: `archive_open_mod`, `archive_extract_from_mod`.

## 0.1.0 (2026-10-12)

Not published. The first tools were the archives, CR2W to JSON and back, textures, hashes, and document sessions with patches.
