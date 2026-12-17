---
title: View (C5)
---

# View: meshes, sound, TweakDB, LocKeys, and the REDnode loop

Draft 0.2, 2026-10-14, agreed with the owner the same day (decisions at the end). The C5 phase of the [design](../design.html): seeing and looking up what a mod is made of, without leaving REDcode. Five steps, each a commit or two with a hand test on the owner's machine, in the order below. Each step is detailed when its turn comes, as with [Ship (C4)](ship.html).

## Two sources: the files, and the running game

| | Offline, through REDbridge | Live, through REDnode |
|---|---|---|
| Reads | The game's files: archives, `tweakdb.bin`, localization | The running game: TweakDB as it is in play, with every mod's changes |
| Needs | REDbridge and the game folder | The game running with REDnode, and a development endpoint REDcode can reach |
| Good for | Writing a mod: browsing, looking up, previewing | Testing a mod: live values, trying a change, logs, the debugger |

REDcode reads offline first, since that works while a mod is being written. The live side arrives with the REDnode loop (V5). Where both exist, they share the shape of their answers, so a view can show the live value next to the file's.

## V1 Mesh viewer

A 3D view of meshes, so a modder sees what a `.mesh` is without Blender. **Done 2026-10-14**, hand-tested by the owner and released in REDcode 0.7.0: `webview/meshViewer.ts` (bundled with three.js 0.170.0 into `media/mesh/viewer.js`, its licence beside it), the CR2W editor's `mesh` mode, `src/meshExport.ts` (export to the cache through `project.export` with all LODs and no materials, again only when the source is newer; a `.gltf` sent with its buffers inline) and `src/meshViewer.ts` (the `.glb` and `.gltf` viewer). Checked in Chrome on `tower.mesh` from the owner's project (7 submeshes, 338 triangles) and the Nokota Osprey from the game (LOD 1 44,459 triangles, LOD 2 4,638). Found: WolvenKit names nodes `submesh_NN_LOD_N` with LOD 1 the most detailed, exports one LOD unless the LOD filter is off, and keeps each submesh's material name in the mesh's extras.

- **A mode of the CR2W editor**, as the atlas and the table are: a `.mesh` opens on the 3D view with **Tree** one click away. `.glb` and `.gltf` files in `source/raw` open in the same viewer, since VS Code has none.
- **The model comes from the export REDcode already has.** The bridge's `project.export` (0.7.0) writes a `.glb`; for a game file the extension extracts it into a cache first. No new bridge method.
- **Rendering**: three.js, bundled into the extension (MIT), so the webview loads nothing from the network. Orbit, pan and zoom, a grid, wireframe, bounds and polygon counts, LOD and submesh toggles. Materials as flat colours first; textures from the export's material files after that.
- **Test**: the owner's `tower.mesh`, a weapon and a character mesh from the game.
- **Added 2026-10-16 (REDcode issue #6, EDGEmat):** appearance switching (each submesh shows its appearance's `chunkMaterials` entry, read from the document session), a GLB's own materials and textures as a Shading choice, and a material hook: with EDGEmat installed (`edgemodders.edgemat`, `src/edgemat.ts`), the viewer asks its `renderMaterials` for baked PBR maps as PNG bytes and redraws on `onDidChangeMaterials`. Layered material preview is EDGEmat's, not REDcode's. Checked in a harness with the cargo crate's 18 appearances, a stand-in EDGEmat and a textured GLB; untested against EDGEmat itself.
- **Added 2026-12-01 (REDcode issue #42, EDGEmat):** glass and glow. `RenderedMaterial` takes three more optional fields: `opacity` (0 to 1: see-through, with `baseColor` as the tint, drawn without writing depth), `emissive` (PNG, the glow's colour, black where it does not glow) and `emissiveIntensity` (EDGEmat sends `2 ** (EmissiveEV - 1)`, so 1 at the dimmest glow the game shows; 1 when left out). One builder, `webview/renderedMaterial.ts`, makes the material for the mesh viewer and the sector view's picked thing. An older EDGEmat sends none of them and nothing changes. Type check and build only: EDGEmat sends none yet.
- **Added 2026-12-03 (REDcode issue #43, EDGEmat's M5):** a live material. `RenderedMaterial.live` (version 1) is EDGEmat's GLSL with `arrays` (sampler2DArray uniforms, PNG layers of one size), `textures` (sampler2D) and `uniforms` (numbers). The GLSL declares every uniform it uses, samplers included, and `void edgematSurface(vec2 uv, inout vec4 color, inout float roughness, inout float metalness, inout vec3 normal)`. REDcode keeps three's standard material and its own light: through `onBeforeCompile`, the function runs after three's colour, roughness and metal reads (so they start from the baked maps' values) and its `normal` is used in place of the normal map's read, in tangent space, with a flat normal map set when EDGEmat sends none so three keeps the tangent frame. `uv` is the mesh's first UV set, rows top to bottom as the PNGs (no flip). Arrays get mipmaps, repeat when asked and sRGB for colour. `onDidChangeMaterials` may carry `uniforms` by material: when every named material is live and declares those names, REDcode sets them and redraws, with no new `renderMaterials` call. A shader that does not compile is caught through `renderer.debug.onShaderError`: those materials fall back to the baked maps and the GLSL error goes to the REDcode output channel. A `live` of another version is ignored. Checked by a script in Chrome; the hand test waits on EDGEmat sending it.
- **Added 2026-12-08 (REDcode issue #46, EDGEmat's M5 step 4):** car paint's clear coat. `RenderedMaterial` takes `clearcoat` (0 to 1, the coat's strength), `clearcoatMap` (PNG, white where the coat is; everywhere when left out), `clearcoatRoughness` (0.03 when left out) and `coatTint` (`{ facing, grazing, bias }`, each channel 0 to 1 as the game's material has it, drawn since 2026-12-16. Finished by the owner's eye on 2026-12-17 with temporary sliders against the Type-66 Avenger in the game ("exactly like the game"), `PaintFinish` in `webview/renderedMaterial.ts`: paint at EDGEmat's roughness 0.22 is a full mirror and rougher paint keeps the rest of its roughness; the coat reflects 0.27 over bright metal down to a plain lacquer's 0.04 over dark paint; its colors turn by `(1 − N·V)^(2.59 × bias)` at a third of their strength. The game's shader was not read. **Surroundings** (`Stage` in world-view): a street with sky, towers and ground (`src/outdoors.ts`) beside the white room, since a mirror finish needs something to reflect; the mesh view suggests it for coated materials until the modder picks A material with `clearcoat` above 0 is built as three's physical material, the standard one with a coat on top, so glass, glow and a live shader (#43, the same chunks) work on it as before. A material without it stays standard. Checked by a script (scratch, 7 of 7); the look waits on EDGEmat sending it.
- **Added 2026-12-09 (REDcode issue #48, EDGEmat's M5 step 4):** mesh decals. `RenderedMaterial` takes `alphaMap` (PNG, grey: white shows, black is clear) and `decal` (`true`: a patch lying on a surface).
  - **With `alphaMap`:** the material is blended (`transparent`, no depth write), and pixels under 0.01 alpha are not drawn at all. three draws see-through materials after the solid ones, so the surface beneath is always there first and no `renderOrder` is needed.
  - **With `decal`:** the patch is pulled toward the camera in depth (polygon offset −1, −4), so it wins over the coplanar surface without flicker. A `decal` without `alphaMap` stays solid and keeps writing depth, since it is drawn among the solid parts in any order.
  - The live shader (#43) is untouched.
  - The mesh view's EDGEmat note lists decals and cut-outs in its tooltip and `data-materials`.
  - Checked by a script (scratch, 14 of 14 with #46's cases). The look waits on EDGEmat sending it.
- **Changed 2026-12-11 (REDcode issue #50, hair cards):** an `alphaMap` *without* `decal` is a cut-out (hair cards, leaves, fences). It is now alpha tested at 0.5, with alpha to coverage, not blended: it writes depth like a solid part, so its cards are drawn by distance.
  - Blended without depth, a mesh's cards were drawn in the order of its triangles and parts. On Takemura's hair the dark scalp covered the hair in front of it.
  - Every rendered material has been drawn from both sides since #6 (`side: DoubleSide`), so #50's proposed `doubleSided` field is not needed.
  - Decals (`alphaMap` with `decal`) blend as before.
- **Added 2026-10-26 (Find Items):** a toolbar button that lists the item records whose look shows the mesh, from REDbridge `mesh.items`. The bridge walks the chain backwards: the `.app` files that import the mesh, the root entities (from the factory `.csv` files of the items' `entityName`) that import those, and the records whose `appearanceName` is a root entry's name without its `&` suffixes. The index comes from file headers only (34 root entities and 232 `.app` files for 2,375 item records in game 2.5, under a second after TweakDB loads). Weapons pick their look by visual tags, so they are not found.

## V2 Audio player

Listening to the game's sounds and a mod's own, in the editor. **Done 2026-10-15**, hand-tested by the owner and released in REDcode 0.8.0: `src/audio.ts` (no VS Code imports), `src/audioPlayer.ts`, `media/audio/`, and REDbridge 0.7.2 `sound.events`.

Settled at the start of V2, against the game:

| Kind | Where | How REDcode plays it |
|---|---|---|
| Voice lines and some music, `.wem` with readable paths | `lang_en_voice.archive` (most), `audio_1_general.archive` | `project.export` writes Ogg Vorbis in about 0.1 s; cached by modification time, like the 3D view's `.glb` |
| Sound effects, 73,139 sounds in 1,879 `.opuspak` files | `audio_2_soundbanks.archive`, indexed by `sfx_container.opusinfo` (2 MB) | Read straight from the pack: each sound is a RIFF header and then a plain Ogg Opus stream, which the webview plays as it is. WolvenKit's export of the index writes nothing unless given sound hashes, so it is not used |
| Wwise soundbanks, 202 `.bnk` | `audio_2_soundbanks.archive` | Not covered |

- **V2a, one sound.** `.wem` and `.opus` open in the player by default, from the project, Game Assets or the redcode-game scheme; WAV, Ogg, MP3 and FLAC get it under Open With and keep VS Code's preview. The page shows the waveform (click or drag to seek), play, loop, the time, codec, channels and rate, and Save writes what is playing to a file.
- **V2b, the sound effects.** An `.opusinfo` opens as a list of its events with each event's sounds as numbered variations; **REDcode: Browse Game Sounds** opens the game's own index. The index groups sounds under event hashes, and an event's hash is Wwise's FNV-1 of its lower-case name, so REDbridge's `sound.events` (0.7.2) serves WolvenKit's event list (game 1.6) with hashes: 14,476 of the 20,569 groups get a name; of the 16,127 events that have sounds, 10,884 are named. Filter by name, tag or hash; a click plays; arrow keys step; Copy Hash and Save. Without 0.7.2 the list shows hashes only and says so. The pack comes out of the archives into the cache on first use (a few ms); a project's `.opusinfo` reads packs beside it first.
- **MCP**: `sound_events` (find events by words) and `sound_extract` (write an event's variations, or sounds by hash, as `.opus`).
- **Replace with a WAV...** (the owner, 2026-11-20; built the same day, hand test pending: **Replace…** in the sound list, beside Copy Hash, shown with a project open; the WAV goes to `source\raw\sounds\<hash>.wav`, asks before replacing an earlier one, and an import that fails puts things back and says why, such as a hash not in the game's index). Replacing a sound effect already needs no other tool: Browse Game Sounds, Copy Hash, a WAV saved into Raw as `<hash>.wav`, Import from Raw, then Pack and Play (REDbridge 0.9.0's `sound.importWavs`). Naming the file by hand is the clumsy part. So the sound list and the player get **Replace with a WAV...** on a sound: pick a WAV, and REDcode copies it into Raw under the sound's hash, imports it, and selects the project's new `.opuspak`. Small; queued with #29 and #32. It is the shortest path the owner described: find a sound, replace it, and install EDGEwave only to edit audio.
- **Replace All** (the owner, 2026-11-20, from the hand test; built the same day, hand test pending: `replaceSoundWithWav(hash, event)` in `src/extension.ts`, the list sends the row's sounds; a partial import keeps what went in and puts back the rest): many events pick one of several sounds at random (`cmn_generic_work_inhaler` has four), so replacing one is heard about one time in four. When the picked sound's event has more than one, **Replace…** says so and offers **Replace All <n>** with the one WAV, each under its own hash, in one import.
- **To revisit, voice lines** (the owner, 2026-11-20). A voice line is a `.wem`, and REDcode cannot replace one: WolvenKit.Modkit's WAV import is a stub that writes nothing (REDcode issue #5), so REDcode's import takes only hash-named sound effect WAVs. The owner thinks EDGEwave can encode `.wem` files already (unverified here). Check EDGEwave first. If it does, REDcode's player gets **Replace...** on a voice line that hands the WAV to EDGEwave's encoder when EDGEwave is present, and says what is needed when it is not.
- **Found**: the .opusinfo layout follows WolvenKit's `OpusInfo`. In the owner's hand test (2026-10-14) VS Code's `<audio>` refused the Ogg Opus sounds that Chrome plays ("no supported source was found"), and the retest showed `decodeAudioData` and WebCodecs refuse Opus there too. So the extension decodes Opus itself: `audio.ts` reads the Ogg pages and feeds the packets to opus-decoder (MIT, libopus in WebAssembly), trims to the last granule position, and sends 16-bit WAV, which the page plays through Web Audio. ogg-opus-decoder was not used: its codec-parser dependency is LGPL. Measured: 1 to 5 ms for a typical sound, 0.7 s for the longest (7 minutes, 42 MB of WAV), lengths equal to the index's WAV sizes. The Project view had no Open With..., which only the Explorer offers; it now runs VS Code's `explorer.openWith` on the file.

## V3 TweakDB browser

Looking up records and flats while writing a mod: `Items.Preset_Yinglong_Default`, its type, every flat with its value, and the records it points to.

**Bridge methods and MCP tools built 2026-10-14** (REDbridge 0.8.0, `BridgeApi.TweakDB.cs`; client methods `tweak*` in `bridgeClient.ts`; MCP `tweakdb_*`), ahead of the view because other sessions' agents need TweakDB reads. The view is done too, hand-tested by the owner on 2026-10-15 and released in REDcode 0.9.0 (the one fix it asked for: the new tweak file is revealed in the Project view): `src/tweakView.ts` (the view, its data cache and the hover), `src/tweakRecordPanel.ts` with `media/tweakdb/` (the record page), and `src/tweakYaml.ts` (no VS Code imports: New Tweak's YAML and value text). A type's records are fetched with `tweakdb.records` and filtered to the exact type, since the method includes subtypes, and grouped by the first part of the path above 200 records, at most 2,000 per group. Checked against the game: 843 types; Clothing has `Items` (1,991) and `TEST` (6); "quadra type66" finds 415 records in 38 ms; the record page follows links and back.

- **REDbridge 0.8.0 `tweakdb` methods** over WolvenKit's TweakDB reader, on the game's `tweakdb_ep1.bin` (`tweakdb.bin` when there is none), loaded once when first asked:

  | Method | Returns |
  |---|---|
  | `tweakdb.records(type?, prefix?, flats?, offset, limit, resolveLocKeys?, language?)` | Records by type (subtypes included, short names like `Clothing` work) or path prefix, paged, each with the flats asked for (`["*"]` for all). This is the shape EDGEmat asked for in REDbridge issue #4 |
  | `tweakdb.record(path)` | The record's type and every flat with its type and value; ids as paths where names are known |
  | `tweakdb.flat(path)` | One flat's type and value |
  | `tweakdb.search(text, type?, limit)` | Records whose path contains every word |
  | `tweakdb.types()` | Record types with their record counts |
  | `tweakdb.names(ids)` | Paths for TweakDB ids, from WolvenKit's names list, matched on the low 40 bits; needs no load |

  The same methods are what REDnode's T3 waits for (reads through `kernel.bridge()` without the game) and what REDbridge request #3 asks for (`tweakdb.names`), so one piece of bridge work serves REDcode, REDnode and REDagent.
- **Measured** on the owner's game: 193,354 records of 843 types, loaded in about 12 s; after that, the 1,997 clothing records with four flats and their display names come back in 37 ms. A record's flats are found by extending the record's hash with `.name`, as WolvenKit's `GetFullRecord` does, so every record reads, named or not. Values: record links as paths (a `0x` id when the names list does not know it), LocKeys as `{ key, text }` with the text from the base and Phantom Liberty `onscreens.json` when asked, resource references as paths, enums as names, structs in WolvenKit's JSON. Unverified: whether the game loads `tweakdb_ep1.bin` or `tweakdb.bin` without Phantom Liberty installed; the bridge takes the first it finds.
- **REDcode**: a TweakDB view in the REDcode activity bar (by type, then by path; a search box) and a record page with its flats, where a foreign key opens the record it names. **New tweak from this record** writes a TweakXL YAML file under `source/resources/r6/tweaks/<mod>/` that clones or edits the record, ready to change and pack. Hovering a record path in a `.yaml` or `.tweak` file shows its type and main flats.
- **Live, with V5**: the record page shows the running game's value beside the file's, and **Try in game** sets a flat through REDnode's T2, which REDnode undoes when the mod stops.
- **No TweakDB data in this repository**, as in REDnode: everything is read from the player's game.

## V4 LocKey browser

Finding the text behind `LocKey#12345`, and the LocKey for a text.

- **REDbridge `loc` methods** over the game's localization files (`onscreens.json` per language, the base game and Phantom Liberty): `loc.search(text, language, limit)` by key or text, `loc.get(keys, language)`. The project's own `onscreens.json` entries win over the game's, as they do in game.
- **REDcode**: a search box in the TweakDB view's neighbour, results with the key, the secondary key and the female and male text; **Copy LocKey**; **Add to the project's onscreens** opens the table view on a new row. Hovering `LocKey#...` in a tweak file or the CR2W editor shows the text.

**Built 2026-10-16, hand-tested by the owner the same day ([tests](../testing.html#release-0100-issues-5-to-8-and-v4)), released in REDcode 0.10.0 with REDbridge 0.10.0** (REDbridge 0.10.0, `BridgeApi.Loc.cs`; `src/locView.ts`; MCP `loc_*`):

| Method | Returns |
|---|---|
| `loc.languages()` | The languages with on-screen texts (19 on the owner's game), and whether Phantom Liberty has them |
| `loc.search(query, language, limit, projectDir?)` | Entries for `LocKey#123` or a number, else entries with every word in the secondary key or a text; exact secondary keys first |
| `loc.get(keys, language, projectDir?)` | Entries by LocKey number or secondary key, null where there is none |
| `loc.projectFiles(projectDir, language)` | The project's onscreens files for the language: those its `.xl` files name, then any `.json` in `source/archive` under `<language>\onscreens`, where the game keeps them (not subtitles beside them) |
| `loc.newFile(projectDir, modName, language)` | The project's onscreens file for the language; written empty when it has none, at `<mod>\localization\<language>.json`, and named in an `.xl` |

- **Entries** carry `key` (the LocKey number as text, since it can pass 2^53), `secondaryKey`, `female`, `male` and `source` (`base`, `ep1` or `project`), and for a project entry its `file` and row `index`.
- **Measured** on the owner's game: the first search in a language loads both halves in about 1.2 s; a search after that takes about 20 ms. TweakDB's LocKey texts now use the same index.
- **The project's entries** replace the game's with the same LocKey number or secondary key. The `.xl` reader knows only the `localization: onscreens:` block (`language: path`, a flow list, or `- path` items); `loc.newFile` inserts lines into an `.xl` and never rewrites the rest.
- **In REDcode**: the LocKeys view under TweakDB, its title buttons Search, Language and Clear; a result's click opens its onscreens file in the table view on its row (the project's to edit, the game's read-only through `redcode-game`; game entries carry their file and row since REDbridge 40ae414), and the copy button copies its LocKey; Add to Project Onscreens edits through the open CR2W editor when the file is open (so it can be undone there), else through the bridge, then opens the table view on the row (`showRow`). Hovers in `.tweak`, YAML, JSON, Lua and Redscript files; the CR2W editor shows the text beside a `LocKey#...` value (`locText`).

## V5 The REDnode loop

Edit a REDnode mod in REDcode, deploy it into the running game without a restart, and get the game's logs, events and a debugger back. This is the core of the "one loop" goal, and it spans two repositories.

- **Its own extension**, `redcode-rednode`, an optional add-on, and its own design page written with the REDnode session, since it needs a **development endpoint on REDnode's side** that does not exist yet: deploy or hot reload a package, stream logs and events, report the Node inspector's port.
- **What REDcode brings**: a deploy command over EDGEdeck's REDnode kind (EDGEdeck already deploys REDnode packages to `red4ext/plugins/REDnode/apps/<id>`), an output channel for the game's log, a launch configuration that attaches VS Code's debugger to the REDnode process, and the live halves of V3 and V4.
- **Order**: last in C5, because it waits on REDnode. Its design page can start as soon as REDnode has room for the endpoint.

## Deferred

- **Textures on meshes** beyond flat colours, if the export's material files turn out to be costly to map: V1 ships geometry first.
- **Animations** played on a rig in the mesh viewer: designed in [Animations](animation.html) (agreed 2026-11-06, for REDcode issue #21).

## Decisions

Agreed with the owner, 2026-10-14:

1. The mesh viewer is a mode of the CR2W editor, as the atlas and the table are; `.glb` and `.gltf` files open in the same viewer.
2. **New tweak from this record** writes YAML, TweakXL's common form.
3. The order is V1 to V5, with the REDnode loop last.
4. **The script runner is dropped**, on the owner's condition that what WolvenKit's scripts do can reasonably be done another way, such as by asking an agent. Checked against WolvenKit's `ScriptFunctions`:

   | WolvenKit scripts do | In REDcode |
   |---|---|
   | Read game files; convert to and from JSON, and between YAML and JSON | An agent with the MCP tools (`archive_*`, `cr2w_to_json`, `cr2w_from_json`); YAML and JSON it converts itself |
   | Batch export, import, pack, and value edits over many files | An agent with `project_export`, `project_import`, `project_pack` and the `cr2w_*` document tools |
   | Templates: named presets for new objects | Partly: `cr2w_create_instance` gives the game's defaults; named presets do not exist yet |
   | Hooks: a script run by itself on every export, import or save | **Not covered**: an agent acts when asked. If a mod needs "always do X after import", it comes back as a small REDcode setting or task, not a script runner |
