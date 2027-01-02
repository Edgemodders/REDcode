---
title: Extension API
---

# REDcode's API for other extensions

REDcode returns an API from `activate()`, so other VS Code extensions can use REDcode without importing its code. EDGEwave, the EDGE sound studio, asked for it in [REDcode issue #4](https://github.com/Edgemodders/REDcode/issues/4); REDcode uses EDGEdeck's API the same way.

## Getting it

List REDcode in your `package.json`, so VS Code activates it first:

```json
"extensionDependencies": ["edgemodders.redcode-cyberpunk"]
```

Then:

```ts
const ext = vscode.extensions.getExtension<REDcodeApi>("edgemodders.redcode-cyberpunk");
const api = ext?.isActive ? ext.exports : await ext?.activate();
if (api?.apiVersion === 1) {
  // use it
}
```

`activate()` returns `undefined` when REDcode could not start, such as when an old REDcode id is still installed beside it. Copy the interfaces from [`src/api.ts`](https://github.com/Edgemodders/REDcode/blob/main/extensions/redcode/src/api.ts) into your extension; they are the contract. New members may be added within version 1. A change that breaks callers raises `apiVersion`.

## Version 1

| Member | What it does |
|---|---|
| `apiVersion` | `1` |
| `version` | REDcode's version, such as `0.9.0` |
| `bridge()` | The running REDbridge client, or `undefined`. Its methods mirror REDbridge's JSON-RPC methods. Its `request(method, params?)` calls any REDbridge method by name and gives REDbridge's answer as it is, so a new method needs no wrapper here; it is part of this contract (REDcode issue #69). It rejects for a method the running REDbridge does not have, and for `keys.*` (see Keys). On the client since 0.10.11; check `typeof bridge.request === "function"` for older ones |
| `gamePath()` | The game folder REDcode reads, or `undefined` when `redcode.gamePath` is not the game |
| `project()` | The open WolvenKit project: name, mod name, `.cpmodproj` file, folder, and its `archive`, `raw`, `resources` and `packed` folders. Or `undefined` |
| `onDidChangeProject` | Fires with the new `project()` when a project opens or closes |
| `soundIndex()` | The game's sound effects: `{ count, events }`, where each event has `hash`, `name` (or `null`), `tags` and `sounds` (the hashes of its variations). Loaded once per bridge process |
| `sound(ref)` | A sound's audio as `{ data, mime, codec, channels, sampleRate, name }`, in a form a webview decodes |
| `importFile(file, options?)` | Imports a file under the project's `source/raw` back into `source/archive`, as Import from Raw does, and returns `{ ok, written, mesh?, texture? }`. For an image, `{ texture }` sets up the `.xbm`: a preset (`color`, `normal`, `grayscale`), a texture group name (`TEXG_Generic_UI`), or `{ group, compression, rawFormat, isGamma, hasMipchain, isStreamable }` with the game's enum names, every field optional and the rest from the group's defaults; it wins over the existing texture's setup. The answer's `texture` is the setup read back from the written `.xbm`, or `null` when none was written; an answer without it comes from REDcode 0.10.7 or older (`texture` since 0.10.8, REDcode issue #25, needs REDbridge 0.12.0). A GLB with no `.mesh` at its path needs `{ template }`, a game path or `.mesh` to start from; `mesh` reports the submeshes, the GLB's material names per submesh, the material entries, appearances and what was resized. A `<hash>.wav` replaces that game sound effect. Needs REDbridge 0.9.0 for templates and sounds |
| `pack(options)` | Packs the open project, as REDcode: Pack does, and returns `{ packedDir, archive, archiveFiles, shared, warnings }`. With options (REDcode issue #67, since 0.10.21, unreleased; see `packsAnyProject`): `project` is another project's folder or `.cpmodproj`; `add` lists other projects whose files go into the same mod, a later one winning over an earlier one and `project` over all; `into` is an empty folder for the result, in place of the project's packed folder; `redmod` lays it out as a REDmod, else the setting `redcode.pack.redmod` decides. No project's `source` is written to, and with `into` no `packed` folder either. The archive and the mod have `project`'s mod name and version. Custom sounds are joined into one `info.json`. `shared` lists the files more than one project has, as `{ path, projects }` with the winner last; `warnings` says in words what Pack warns of. A pack asked for while another runs waits for it. Errors come in words, such as a folder with no project or an `into` that is not empty; a failed pack can leave files in `into` |
| `packAndPlay()` | Packs and gets the mod into the game: `"rednode"` when REDnode swapped it into the running game through REDswap (REDnode 0.101.0 or later, or 0.41.0 or later with its MCP server on; sound archives too). The first swap of a game session waits up to 5 minutes for the player's Allow in the game; `"installed"` when it was installed for the next start; `undefined` when the pack failed, REDnode refused or swapped nothing, the install was cancelled, or when it would break the mod (a missing REDmod custom sound) and the user cancelled. `"rednode"` since 0.10.4. `"hot"` (Red Hot Tools' hot folder) was answered until 0.10.7; it stays in the type so a check for it still compiles. `packAndTry()` is the same function under its old name, kept for tools that call it; `packAndPlay()` since 0.10.5 |
| `editInBlender(file)` | Opens a project `.glb`, `.gltf` or `.mesh` in Blender; each save there is imported back into `source/archive` |
| `openFile(target, node?)` | Opens a file in the CR2W editor. `target` is a game path (`base\journal\cooked_journal.journal`, opened read-only), a file on disk, or a `file:` or `redcode-game:` URI string. With `node`, a path as in the JSON (`graph.Data.nodes.12`), the tree opens expanded to it with the node selected, also in a file that has its own view (3D, atlas, table). On `main`, in the next release after 0.10.3 |
| `openAnimation(path, animationName?, options?)` | Opens an `.anims` file on its Animations view, playing on the rig the file names. `path` is what `openFile` takes. With `animationName` it opens at that animation; a name not in the file is said in the editor's status line, and the first animation plays. A path that is not an `.anims` is refused. A man's or woman's base rig plays on the base body. Since 0.10.12, `options.entity` (a game path or a `.ent` on disk) plays it on that character's or vehicle's own meshes, in `options.appearance` (the first when not given); an entity that cannot be exported falls back to the base body, with the reason in the status line. A tab already open switches to the new entity. Since 0.10.15, `options.set: true` plays the clip's synced set: the clips of the same moment in the `.anims` files of its folder (`synced__<moment>__<role>`), each placed by the sync tracks and on one clock, needing REDbridge 0.17.0; `options.entities` puts members on entities by role, `{ "soldier_02": { entity, appearance } }`. For a Preview button: check `typeof api.openAnimation === "function"` first. Since 0.10.7 |
| `revealInProject(file)` | Selects a file or folder of the open project in the Project view, unfolding the folders above it, and shows and focuses the view. `file` is a path on disk, such as one under the project's `source\archive` or `source\raw`. Resolves `true` when it was shown, `false` when it is not in the open project or does not exist. Check `typeof api.revealInProject === "function"` first. Since 0.10.10 (REDcode issue #27) |
| `openModel(file, options?)` | Opens a `.glb` or `.gltf` on disk in REDcode's 3D view, in a tab titled `options.title`, or the file's name without one. For files that share one name, such as EDGEfab's props, each a `view.glb`. The same file again shows its open tab, with the new title, and the view redraws when the file changes. A `.mesh` opens in the CR2W editor's 3D view, whose tab VS Code names after the file. A missing file, or another kind, is refused. Since 0.10.15 (REDcode issue #29): check `typeof api.openModel === "function"` first. After 0.10.20, `options.partActions` puts your actions on a right-click of the model's parts: see [Actions on a clicked part](#actions-on-a-clicked-part), and `options.reveal: false` leaves a tab that is open already where it is and takes no focus |
| `openSector(path, options?)` | Opens a `.streamingsector` in REDcode's 3D sector view, read-only, with the tree one click away. `path` is what `openFile` takes. With `options.select`, a node data entry (the `<entry>` of a `<sector>#<entry>` id, as ArchiveXL and REDnode's node registry use) is picked and framed, and the Properties view shows it. Since 0.10.16 `select` also takes a list of entries, which are all selected, the first current ([Sector selection](design/sector-selection.html)). Since 0.10.15 ([Sector view](design/sector-view.html)): check `typeof api.openSector === "function"` first |
| `openMesh(path, options?)` | Opens a `.mesh` in REDcode's 3D view on `options.appearance`, matched without case; the first appearance when it is not given or the mesh has none of that name. `path` is what `openFile` takes. When the mesh's tab is open, it comes to the front and switches to that appearance; one the mesh does not have leaves it as it is. For a look row's View in 3D, such as EDGEmat's. Since 0.10.18 ([REDcode issue #38](https://github.com/Edgemodders/REDcode/issues/38)): check `typeof api.openMesh === "function"` first, and open with `vscode.openWith(uri, "redcode.cr2w")` on an older REDcode |
| `generateAnimation(options, caller)` | Makes an animation from words with Uthana onto the base man's or woman's rig, as a new clip in the open project or in place of a game clip, and opens it in the animation view unless `options.open` is `false`. `options`: `prompt`, and optionally `rig` (`"man_base"`, `"woman_base"` or a rig's game path), `length` (seconds, 4 to 10), `model`, `inPlace` (default `true`), `name`, `replace` (`{ set, clip }`, a game set's path and a clip in it). Answers `{ file, set, clip, replaced, cost, id, notes }`; `id` is the made clip's, as EDGEdirector names it. It spends the modder's Uthana credit with their key: `caller` names your tool, and the modder is asked once whether it may use the key, as `keys.get` asks. Since 0.10.16 ([EDGEanim](design/animation-tools.html)): check `typeof api.generateAnimation === "function"` first |
| `packsAnyProject` | `true` when `pack` takes options (since 0.10.21, unreleased). An older REDcode ignores them and packs the open project, so check this first |
| `editsAnyClip` | `true` when the animation editor edits a made clip in any project folder (a folder with a `.cpmodproj` beside its `source`), not only the open project's, so a tool can keep clips on a Desk of its own: `openAnimation` opens one with its timeline, and a clip made in that view lands beside it. Missing before 0.10.20 (unreleased), where such a file only plays |
| `readsMeshAgain` | `true` when an open `.mesh` with no unsaved edits is read again as soon as another program changes the file: its 3D view shows the new appearances, with the camera and light where they were, so a tool need not close the tab and open it again. `openMesh` with an appearance you just wrote shows it once the file is read. Missing before 0.10.21 (unreleased) |
| `openLipSync(character?, clip?)` | Opens REDcode's Lip Sync editor: a character's lip synced lines by scene, each played on its head with its curves. `character` is a voice tag's name or id (`judy`, `panam`, `angelica_whelan`); without one the modder picks from a list. `clip` is one of their lines by its clip's name (`f_2CE9C077837E0000`, the line's string id in hex after the voice's `f_` or `m_`), opened when the game has it. For tools that know who speaks, such as EDGEquest or EDGEbuilder's scenes. Unreleased ([Lip Sync](design/lipsync.html)): check `typeof api.openLipSync === "function"` first |
| `makeLine(options)` | Writes a spoken line into a project as the game's lip sync, so a person in the game speaks it with moving lips. `options`: `speaker` (a voice tag, such as `judy`), and `take` (an EDGEwave `.timings.json` with its `.wav` beside it) or `text` (EDGEwave speaks it in the speaker's voice, with its key, consent and credits); optionally `gender` (`"female"`, the default, writes `f_<hex>`, which the game plays when a line has one variant; `"male"` writes `m_<hex>`), `stringId` (decimal, or hex with `0x`), `language` (`en-us`), `project` (REDcode's open project by default), `mod`, `template` (`{ set, clip }`, a game clip on the speaker's head), `register`, `set` (a set's game path your tool names, such as REDnode's try sets `mod\rednode\try\try_<n>.anims`) and `fresh` (the set holds only this line, on this speaker's head) and `wem` (true by default, after 0.10.20: the line's `.wem` is made too, through EDGEwave 0.5.0 or later and the modder's own Wwise; `false` when your tool voices the line itself) and `lips` (after 0.10.20: `"voice"` makes the lips from the take's sound with Audio2Face on the modder's PC, and rejects when they choose not to download it; `"letters"`, the default, from when each letter is spoken) and `edits` (after 0.10.20: changes over the lips, `[{ kind, on, from, to, amount, at }]`, as the tab's Edit makes them; without it, the same take on the same lips keeps the line's own, and `[]` takes them off). The clip goes into `<mod>\lipsync\<language>\<speaker>.anims`, built on the speaker's own head when the game has their lip sync (else Judy's or Jackie's), with a record beside the set's `.glb` in `source\raw`. With your own `stringId` your tool registers the line (its subtitle and voice-over map); without one REDcode makes the id and registers it in the project's own files and `.xl`, with its voice once it has a `.wem`. The answer's `wem` is `{ gamePath, file }`, or `{ none, at }`: why there is none, and the game path one belongs at. Answers `{ set, setFile, clip, seconds, stringId, hex, text, wav, wem, record, rig, registered, registration, template }`: `set`, `setFile`, `clip`, `stringId` and `seconds` are what REDnode's play call takes. Since 0.10.19 ([Made lines](design/made-lines.html), W1): check `typeof api.makeLine === "function"` first |
| `gameTab` | The game in an editor tab, as **Run Game in Tab** does it: `available` says whether it can work here now (Windows, and a running REDbridge; read it each time you need it, as it changes while REDbridge starts), and `open({ beside? })` starts the game in a tab, docks the one that runs, or brings an open tab forward where it is. With `beside: true` a new tab goes next to the active editor. `open` resolves once the tab is open, not once the game is on it, which takes a minute or more, and rejects with a message when it cannot open. Since 0.10.20 ([#58](https://github.com/Edgemodders/REDcode/issues/58)): check `api.gameTab?.available` first |
| `keys` | The AI service keys every EDGE tool shares, in VS Code and in the game: `get(service, caller)`, `ask(service, caller)`, `onDidChange`. See [Keys](#keys). Needs REDbridge 0.18.0. On `main`, not released: no store release carries it until EDGEwave's pilot has run it (the owner's rule, [Keys](design/keys.html#releases-the-owner-2026-11-19)). Check `api.keys` first |
| `closeModel(fileOrFolder)` | Closes the tabs `openModel` opened for a file, or for every file under a folder, and answers how many it closed: they are plain panels, with no file URI to find them by in `vscode.window.tabGroups`. Call it before moving or deleting a folder that holds models. Since 0.10.15. After 0.10.20 it also drops the part actions given for those files, a `.mesh`'s too, and the sections, materials and motions tools set on them (#62, #68) |
| `onModelRestored(listener)` | Fires with `{ file }` when a window reload brought back a tab your extension opened with `openModel`. See [After a window reload](#after-a-window-reload). REDcode after 0.10.20 (issue #66), not released: check `typeof api.onModelRestored === "function"` first |
| `openModels()` | The `.glb` and `.gltf` files your extension has open in `openModel`'s tabs. REDcode after 0.10.20 |
| `onPartAction(listener)` | Fires when the modder picks one of your actions on a part of a model your extension opened with `openModel`'s `partActions`: `{ file, action, material, submesh, lod, point, space, appearance? }`. Only your extension hears the picks on files it opened. See [Actions on a clicked part](#actions-on-a-clicked-part). After 0.10.20 (REDcode issue #57), not released: check `typeof api.onPartAction === "function"` first |
| `setModelMaterials(file, materials)` | Sets materials on a `.glb` or `.gltf` your extension opened with `openModel`, in place, by the GLB's material names: the camera, light, hidden parts and level of detail stay. `null` puts the file's own back. See [A tool's section and live materials](#a-tools-section-and-live-materials). REDcode after 0.10.20 (issue #62), not released: check `typeof api.setModelMaterials === "function"` first |
| `setModelMotions(file, motions)` | Plays simple motions (spin, swing, bob, slide) on the parts or the whole of a `.glb` or `.gltf` your extension opened with `openModel`; `null` stops them. See [Simple motions](#simple-motions). REDcode after 0.10.20 (issue #68), not released: check `typeof api.setModelMotions === "function"` first |
| `setModelSection(file, section)` | Shows your section (title, line, bar, buttons, rows) in the side list of a model your extension opened; `null` takes it away. See [A tool's section and live materials](#a-tools-section-and-live-materials). REDcode after 0.10.20 |
| `updateModelRow(file, row)` | Changes one row of your section by its `id`, or adds it at the end. REDcode after 0.10.20 |
| `onModelEvent(listener)` | Fires when the modder presses a button of your section: `{ file, button, row? }`. Only the extension that opened the file hears it. REDcode after 0.10.20: check `typeof api.onModelEvent === "function"` first |

### Sound references

`sound(ref)` takes one of these, the shape EDGEwave's `edgewave.openSound` takes too:

| Reference | For | Comes back as |
|---|---|---|
| `{ soundHash, eventHash? }` | A sound effect in the game's `sfx_container.opusinfo` | 16-bit WAV at 48 kHz |
| `{ path }` | A game file, such as a voice line (`base\localization\en-us\vo\...wem`) | Ogg Vorbis for a `.wem`, through REDcode's export cache |
| `{ uri }` | A file on disk or a `redcode-game:` URI | Ogg Vorbis for a `.wem`, WAV for Opus, other formats as they are |

VS Code's webview cannot decode Opus, so REDcode decodes it and returns WAV. Ogg Vorbis and WAV decode with the webview's `decodeAudioData`, so a caller needs no decoder of its own.

## Keys

REDcode keeps the shared key store, `%APPDATA%\Edgemodders\keys`, for every EDGE VS Code tool (REDcode issue #33, [design](design/keys.html)). REDbridge decrypts and writes it; no other extension carries key code. A tool asks REDcode:

```ts
const redcode = vscode.extensions.getExtension("edgemodders.redcode-cyberpunk");
const api = await redcode?.activate();
const key = (await api?.keys?.get("openai", "EDGEhack")) ?? (await api?.keys?.ask("openai", "EDGEhack"));
```

| Member | What it does |
|---|---|
| `get(service, caller)` | The key, or `undefined` when none is set, the store's file cannot be read by this Windows user, or the modder said no. The first time `caller` asks for `service`, REDcode asks the modder "EDGEhack wants your OpenAI key" (Allow, Don't Allow) and remembers the answer; dismissing the question answers `undefined` and asks again next time. `caller` is the tool's name for people, recorded in `used-by.json`. An environment variable (`OPENAI_API_KEY`; for another id, its name in capitals with `_API_KEY`) wins over the store |
| `ask(service, caller)` | Asks for the key in a password box and saves it for every tool; asks again with REDbridge's reason when it refuses one (spaces, or not its service's start: `sk-` for OpenAI, `sk-ant-` for Anthropic). Returns the key, or `undefined` when the modder cancels. The caller may read it from then on |
| `status(service, caller)` | Whether a key is set and whether `caller` may read it, asking the modder nothing and never answering the key: `{ service, set, source, unreadable, access }`, with `access` `"allowed"`, `"denied"` (the modder said Don't Allow) or `"unasked"`. For telling "no key" from "the modder said no" after `get` answers `undefined`, so a tool can stay quiet after a no instead of offering the password box again. Unreleased: check `typeof api.keys.status === "function"` first |
| `onDidChange` | Fires with a service id when its key is set, replaced or removed: in REDcode, or by another tool or the game (REDcode watches the store's folder) |

- **Services:** `anthropic`, `gemini`, `openai`, `elevenlabs`, `tripo`, or another id of 1 to 40 lowercase letters, digits or dashes.
- **Errors:** `get`, `ask` and `status` throw when REDbridge is not running, when it is older than 0.18.0 ("The key store needs REDbridge 0.18.0 or later"), or for a service id or caller that is not one.
- **`bridge()` is not a way round it:** its `request()` refuses `keys.*`, and so does REDcode's MCP server, which exposes no key methods. That is a courtesy, not a lock: extensions share one process.
- **The Keys view** in REDcode's sidebar lists every service with where its key comes from and the tools that read it; **Set Key**, **Remove Key**, **Add a Key for Another Service** and **Forget Tool Permissions for Keys** are there. A key's row names the tools allowed and refused in its tooltip, and its unlock button forgets the answers for that key only.

## Actions on a clicked part

A tool that opens a model in REDcode's 3D view can offer its own actions on the model's parts ([REDcode issue #57](https://github.com/Edgemodders/REDcode/issues/57), from EDGEfab's GM3). The modder right-clicks a part; a small menu opens at the cursor with the part's material name on top and your actions under it; the part is selected and outlined, as with a click. The one picked comes back to your extension. After 0.10.20, not released. `REDcodeApi` stays version 1: these are additions.

```ts
// An older REDcode has openModel but ignores partActions: check for the event first.
if (typeof api.onPartAction === "function") {
  context.subscriptions.push(
    api.onPartAction((e) => {
      if (e.action === "edgefab.gameMaterial") pickGameMaterial(e.file, e.material);
    }),
  );
}
await api.openModel(file, {
  title: "Neon vending box",
  partActions: [{ id: "edgefab.gameMaterial", label: "Use a Game Material..." }],
});
```

| Field | What it is |
|---|---|
| `file` | The file `openModel` opened, made absolute |
| `action` | The picked action's `id` |
| `material` | The clicked submesh's material: a GLB's material name (EDGEfab's `<prop>_<part>`), or a `.mesh`'s material entry in the appearance shown. A part with no name gives `""` or `"default"` |
| `submesh` | The submesh's index: in a WolvenKit export its number in `submesh_03_LOD_1`, otherwise its place in the file |
| `lod` | The level of detail shown, as WolvenKit numbers them (1 is the most detailed). A GLB with no LODs gives 1 |
| `point` | `{ x, y, z }`: where the click met the part, in metres in the model's own space, not the view's. For EDGEfab placing a decal where the modder clicked. For a GLB this is the scene's space, after every node's own transform: not the clicked node's local vertex space. A node with a transform of its own (a move, a turn or a scale) needs its inverse applied to get a point among its vertices |
| `space` | `"gltf"` for a `.glb` or `.gltf`: the GLB scene's coordinates, Y up. `"game"` for a `.mesh`: the mesh's own, Z up, as the game has them (REDcode's view shows WolvenKit's Y-up export and turns the point back) |
| `appearance` | For a `.mesh`, the appearance shown |

- **The actions:** at most 12, each `{ id, label }`. Give ids your tool's name starts, such as `edgefab.gameMaterial`. Labels follow VS Code's menus: title case, `...` when the action asks for more. A bad list is refused with an error, as a missing file is.
- **Each file keeps its own list.** `openModel` on the same file again with `partActions` replaces it, and `partActions: []` takes it away; without `partActions` it is left as it is. Closing the tab, or `closeModel` on the file or its folder, drops it.
- **Who hears it:** REDcode tells which extension called `openModel` and which added a listener from the call stack, and sends a pick only to the listeners of the extension that opened that file with those actions. Another tool's `openModel` on another file has its own list and its own listeners. Should REDcode not tell who called (a call from VS Code itself, or a stack it cannot read), every listener hears the pick, so check `e.file` and `e.action` against your own.
- **No actions, no menu:** a model opened without `partActions` (or by a click in the Explorer) keeps the right button as it was, for panning. A right drag pans in both cases; only a right-click without a drag opens the menu.
- **The keyboard:** the menu takes it when it opens: Up and Down (and Home, End, Tab) move between the actions, Enter picks, Escape closes. A click elsewhere, the wheel or leaving the window closes it too.
- **A `.mesh`** opens in the CR2W editor, whose 3D view offers the same menu for a file on disk. A game file (opened read-only by path) has no part actions.

## A tool's section and live materials

A tool that opens a model in REDcode's 3D view can show its own work on it ([REDcode issue #62](https://github.com/Edgemodders/REDcode/issues/62), for EDGEfab's Match Materials): a section in the side panel, on a tab of its own beside **Submeshes** ([#63](https://github.com/Edgemodders/REDcode/issues/63)), with a bar, buttons and a row per part, and the parts' materials changed in place as the work goes. The tool hands over data, REDcode draws it, and the buttons come back as events; none of the tool's code runs in the page (the Described depth of [Sector plugins](design/sector-plugins.html)). REDcode after 0.10.20, not released. `REDcodeApi` stays version 1: these are additions. For a `.glb` or `.gltf` opened with `openModel` only; a `.mesh` is refused for now.

```ts
// An older REDcode has openModel but none of these: check for them first.
if (typeof api.setModelSection === "function") {
  context.subscriptions.push(
    api.onModelEvent((e) => {
      if (e.button === "edgefab.stop") stopMatching(e.file);
      if (e.button === "edgefab.again" && e.row) matchPart(e.file, e.row);
    }),
  );
  await api.openModel(file, { title: "Neon vending box" });
  await api.setModelSection(file, {
    title: "Match Materials",
    text: "Matching 3 parts to game materials",
    progress: 0,
    buttons: [{ id: "edgefab.stop", label: "Stop" }],
    rows: parts.map((p) => ({ id: p, material: p, label: p, state: "waiting" })),
  });
  // As each part goes:
  await api.updateModelRow(file, { id: "box_door", material: "box_door", label: "box_door", state: "working", progress: 0.4 });
  await api.setModelMaterials(file, { box_door: await edgemat.renderMaterials({ mesh, materials: ["box_door"] }).then((r) => r.box_door) });
  await api.updateModelRow(file, { id: "box_door", material: "box_door", label: "box_door", state: "done", detail: "metal_painted_red", swatches: ["#a32b2b"], pictures: [{ file: pickPng, label: "the pick" }], buttons: [{ id: "edgefab.again", label: "Again" }] });
  await api.setModelSection(file, { title: "Match Materials", text: "1 of 3 matched", progress: 1 / 3, buttons: [{ id: "edgefab.stop", label: "Stop" }] }); // no rows: the rows stay
}
```

| Call | What it does |
|---|---|
| `setModelMaterials(file, materials)` | `materials` is `{ [material name]: material or null }`. Only the named materials change, in place: the camera, light, hidden parts and level of detail stay. The names are the GLB's material names, as the part menu shows them. A material is what EDGEmat's `renderMaterials` answers for one name (maps as PNG bytes, `opacity`, `emissive`, `clearcoat` and the rest), so a tool can pass it on as it is; each image may also be a base64 string (line breaks allowed) or a `data:image/png;base64,` URI, so one with only `baseColor` is a plain coloured material. Every image must be a PNG, JPEG, GIF or WebP by its first bytes, and every number a number: the whole call is checked before anything is kept, and a bad material rejects it with which field is wrong (`setModelMaterials: crate_lid.baseColor is not base64`). Fields REDcode does not know are left out. `null` puts back what the view showed for that material before: the GLB's own material, or the view's flat colour for a GLB with no textures. A material set shows over any shading the modder picks. Each part changes as soon as its material is ready, not when the slowest of the call is. A name the model has no part for is kept (it shows if a part comes to use it), and REDcode's output says so; so does an image that does not decode |
| `setModelSection(file, section)` | Shows your section, replacing the one before; `null` takes it away. A section without `rows` keeps the rows shown and changes only its head (its line, bar and buttons): only the head is sent to the view, so moving the overall bar does not send every row and picture again; `rows: []` clears them. The view changes what it shows in place: a button stays the same while its list is unchanged, so a press is not lost to an update and the keyboard stays on it |
| `updateModelRow(file, row)` | Puts the row in place of the row with its `id`, or adds it at the end. Needs a section first |
| `onModelEvent(listener)` | `{ file, button, row? }`: `button` is the pressed button's `id`, and `row` the row's `id` for a row's button (absent for the section's own) |

Each call answers a promise, which rejects with what is wrong: the file is not open in `openModel`'s tab, another extension opened it, or the section or row is not one.

| Section field | What it is |
|---|---|
| `title` | 1 to 80 characters, the name of the section's tab: keep it to a word or two. The tab shows when the section first appears; after that only the modder changes tabs. A click on a row, or a press on one of its buttons, selects it: the row, the submeshes with its `material` and their outlines on the model stay marked together, and a click on the model or in Submeshes marks the row with that part's material ([#64](https://github.com/Edgemodders/REDcode/issues/64)). The tool gets no event for it |
| `text` | One line under the title, up to 300 characters |
| `progress` | 0 to 1: a bar for the whole work |
| `buttons` | Up to 6, each `{ id, label }` (a label up to 40 characters; ids your tool's name starts) |
| `rows` | Up to 64 rows, each `id` unique |

| Row field | What it is |
|---|---|
| `id` | 1 to 200 characters; `updateModelRow` and `onModelEvent` name the row by it |
| `material` | One of the model's material names. Pointing at the row outlines those parts in the view, in the part menu's cyan; while the row is `working`, they have an outline that pulses softly |
| `label` | 1 to 120 characters |
| `state` | `"waiting"`, `"working"`, `"done"`, `"kept"` or `"failed"`, shown as a word in front of the label |
| `progress` | 0 to 1: a bar on the row |
| `detail` | A line under the label, up to 300 characters, such as what was chosen |
| `swatches` | Up to 8 colours as `"#rrggbb"` |
| `pictures` | Up to 4 `{ file, label }`: a local image's absolute path (`.png`, `.jpg`, `.jpeg`, `.webp` or `.gif`, at most 4 MB). REDcode reads it, checks by its first bytes that it is one of those images, and gives the page its contents; the page reads no file and is given no path. REDcode keeps what it read while the file is unchanged, up to 64 MB in all, and lets a model's pictures go when its tab closes |
| `buttons` | Up to 6 `{ id, label }`, as the section's |

- **Before and After:** once a material is set, two buttons under the section's head switch between the model's own materials and the set ones, so the modder can compare. After is shown first.
- **Who changes and hears it:** only the extension that opened the file with `openModel` may change its section and materials, and only its listeners hear its buttons, told from the call stack exactly as for [`onPartAction`](#actions-on-a-clicked-part). Should REDcode not tell who called, the call goes through and every listener hears the press, so check `e.file` against your own. Another extension's `openModel` on the same file starts it clean for that extension.
- **Closing:** closing the tab, or `closeModel` on the file or its folder, drops the section, its rows and the set materials. The file opened again starts clean. When the file changes on disk the view reads it again and keeps the section and materials, but the camera goes back to the start, so set materials in place rather than writing the GLB again.
- **Beside the part menu:** a model can have both a section and `partActions`.

## Simple motions

A tool can make a model it opened with `openModel` move in the 3D view ([REDcode issue #68](https://github.com/Edgemodders/REDcode/issues/68), for EDGEfab's Add Motion): a part, or the whole model, spins, swings, bobs or slides in a loop, as the game will play it, so the modder picks a direction, a speed and a pivot by eye. The tool keeps the motions and writes them for the game; the view only plays them. REDcode after 0.10.20, not released.

```ts
if (typeof api.setModelMotions === "function") {
  // A fan's blades turn about its hub, and the whole fan floats a little.
  await api.setModelMotions(file, {
    whole: [{ kind: "bob", axis: [0, 1, 0], speed: 0.3, amount: 0.05 }],
    parts: { fan_blades: [{ kind: "spin", axis: [0, 0, 1], speed: 240, pivot: [0, 0.4, 0] }] },
  });
  await api.setModelMotions(file, null); // at rest again
}
```

| Field | What it is |
|---|---|
| `whole` | A list of motions for the whole model; its moving parts are carried along |
| `parts` | A list of motions by the part's material name, as in `setModelMaterials`: every submesh and level of detail that wears it. At most 256 parts. A name the model has no part for moves nothing, and REDcode's output says so |

| Motion field | What it is |
|---|---|
| `kind` | `"spin"` (turns on and on), `"swing"` (turns there and back), `"bob"` or `"slide"` (moves there and back; the two do the same) |
| `axis` | `[x, y, z]`: what it turns about or moves along, of any length but zero. A turn is right-handed: with the axis pointing at you, it goes counterclockwise |
| `speed` | spin: degrees a second. The others: times a second, there and back. 0 or more |
| `amount` | swing: degrees each way. bob and slide: metres each way. Needed for those three |
| `pivot` | spin and swing: the point it turns about. The file's origin without one |
| `reverse` | spin: the other way round. The others start the other way |

- **The space** is the file's own, for `axis` and `pivot`: the GLB scene's, after every node's transform, Y up, in metres. It is the space `onPartAction`'s `point` is in, so a clicked point can be a pivot as it is.
- **Several on one piece** (at most 8) go together, the first the outermost: a bob then a spin turns while it floats.
- **Easing:** swing, bob and slide follow a sine, starting from the middle; a spin is even.
- **Set again,** they are replaced in place: nothing is read again and the camera stays. A motion of the same kind in the same place in its list goes on from where it was, so a speed can follow a slider without a jump.
- **Play and Pause:** a button above the view, there while the model has motions. Replaced while paused, they stay paused; taken away and given again, they play.
- **The rest goes with the piece:** clicks, the outline, a section's marks and the show and hide boxes. `onPartAction`'s `point` is where the clicked spot is with the model at rest. The size above the view, **Bounds** and **Frame** go by the model at rest.
- **A part on a skeleton** (a skinned mesh) is held by its bones, so its own motion does not show; `whole` does.
- **A bad motion** rejects the call with which field is wrong (`setModelMotions: fan_blades[0].axis has no direction`), and what was playing plays on.

## Your things in the sector view

A tool can draw its own things over a sector in REDcode's 3D sector view, its own meshes too, ghost, hide or highlight the sector's things, hear what the modder picks and selects there, let them move its things by handles, ask them to click a place, put its own buttons and its own list beside the view, and read and move the camera ([REDcode issue #35](https://github.com/Edgemodders/REDcode/issues/35), [design](design/sector-plugins.html), stages P1 to P5). The tool hands over data; REDcode draws it. None of the tool's code runs in the view, and none of it is written to the sector. REDcode after 0.10.20, not released.

```js
// An older REDcode has none of this: check first.
if (api.sectorView) {
  const tool = api.sectorView.register({ name: "EDGEquest" });
  context.subscriptions.push(tool);
  tool.onDidPick(({ view, thing }) => {
    if (thing?.kind === "item" && thing.tool === "edgemodders.edgequest") openPlace(thing.item);
    if (thing?.kind === "node") useNode(thing.sector, thing.entry);
  });

  // The game's sector, or a project's copy: what openSector takes.
  const view = await tool.open("base\\worlds\\03_night_city\\_compiled\\default\\exterior_-22_7_0_0.streamingsector");
  view.setOverlay("places", {
    title: "Places",
    colour: "#ffcc33",
    items: [
      { kind: "point", id: "meet", label: "Meet the fixer", position: { x: -1346, y: 452, z: 8.96 }, yaw: 90 },
      { kind: "volume", id: "area", label: "Talk area", height: 2.5, outline: [{ x: -1343, y: 450, z: 8.96 }, { x: -1343, y: 456, z: 8.96 }, { x: -1349, y: 450, z: 8.96 }] },
    ],
  });
  await view.show({ overlay: "places" });
}
```

**Everything is in the game's world axes**, in metres, Z up. A yaw is in degrees: 0 looks along +Y, and it grows counterclockwise seen from above. A pitch is positive upwards.

| On the tool | What it does |
|---|---|
| `views` | The sector views open now |
| `onDidOpenView`, `onDidCloseView` | A sector's 3D view came up, or its tab closed. Draw in `onDidOpenView` to have your things in every sector the modder opens. A view that was open before you registered is only in `views`, with no event: draw in those too |
| `onDidPick` | `{ view, thing }`: what the modder picked, a thing of the sector's or any tool's item, or `null` when nothing is picked now. A click on the thing already picked counts again. Your own `show` with `select` is not told back |
| `onDidChangeSelection` | `{ view, count }`: the modder selected something, or let go of it; told once, a moment after it settles. `view.selection()` says what is selected. Your own `select` is not told back |
| `onDidMoveItems` | `{ view, phase, mode, items }`: the modder drags your items by their handles (below) |
| `onDidToggleOverlay` | `{ view, overlay, visible }`: the modder's checkbox on one of your overlays |
| `setActions(list)`, `onDidRunAction` | Your buttons, on the view's bar and on what is picked (below) |
| `onDidUseSection` | The modder pressed a button or a row of your section (below) |
| `open(path, { select })` | Opens a sector, or brings its tab forward, and answers its view. `select` is as in `openSector`. A game path always opens the game's own copy, also when the project's copy is open in another tab: for that one, give its file, or take its view from `views` |
| `open({ position }, { select })` | Opens the game's sector that has the most things round a place, and goes there: for a tool that knows a position and not the sector. It rejects when nothing stands within 40 m. There is no such call for a NodeRef: REDcode has no list of every sector's NodeRefs |
| `dispose()` | Takes your overlays out of every view. One registration for each extension at a time |

| On a view | What it does |
|---|---|
| `sector`, `uri`, `open` | The sector's game path, the tab's document, and whether the tab is still open. `sector` is the same for the game's copy and the project's; `uri` tells them apart (`file:` is the project's). After it closes, every call throws |
| `setOverlay(id, overlay)` | Draws an overlay, or draws it anew. An overlay the modder hid stays hidden unless you give `visible: true` |
| `changeOverlay(id, change)` | `{ set, remove, nodes, meshes, title, colour, visible, unsaved }`: items added or replaced by their ids, and ids taken out, without sending the rest. `nodes` and `meshes` are the whole list anew |
| `clearOverlay(id?)` | Takes one away, or all of yours |
| `camera()` | `{ position, yaw, pitch, fov }`, such as to make a shot from what the modder sees |
| `show(target)` | Moves the camera; answers `false` when the target is not there |
| `problems(id)` | What of an overlay is not in the view, in words: a mesh that could not be drawn, an entry the sector does not have. `[]` when all of it is there. It answers once the sector and the overlay's meshes have come, and rejects after a minute |
| `selection()` | What is selected now, in the form of a picked thing (below) |
| `setSection(section, { show })` | Your own list in the **Tools** tab, or `null` to take it away (below) |
| `select(things, { add })` | Selects your items (`{ overlay, item }`), sectors' things (`{ entry, copy?, sector? }`) and every copy of a mesh that is drawn (`{ mesh, appearance? }`), or adds them to what is selected. Answers how many it found; an instanced mesh with no `copy` counts, and is selected, as all its copies |
| `pickPlace({ hint }, token?)` | Asks the modder to click a place, and answers `{ position, normal, thing }`, or `null` when they press Esc (below) |
| `showSectors({ min, max }, { ghost })` | Draws the other sectors' things that are in a box, as the **Overlaps** tab does with Area: for a scene that crosses a sector's border. Answers `[{ sector, things }]`, and the modder can turn each one off. Seconds with the world index; without it each sector near by is read, which can take a minute the first time. Unlike your overlays, they are gone when the page is made again (the window reloads, or **Developer: Reload Webviews**), as everything on the **Overlaps** tab is: ask again when you need them |

`show` takes one of:

| Target | Goes to |
|---|---|
| `{ overlay, item?, select? }` | All of your overlay, or one item; `select` picks the item too. A hidden overlay is shown |
| `{ position, radius? }` | A place, with that many metres round it in view (5 when not given) |
| `{ nodeRef, select? }` | The opened sector's node with that NodeRef: the whole of it (`$/03_night_city/#c_city_center/...`), or from a `#` on, as quests name nodes (`#my_door`) |
| `{ camera: { position, yaw, pitch? } }` | Looks from there. The view keeps its own field of view |

An overlay is `{ title, items, nodes?, meshes?, colour?, visible?, unsaved? }`. `unsaved` puts a dot on its row, for changes you hold that are not saved; the tab's own mark stays the sector's. An item has an `id`, unique in its overlay, a `label` and a `colour` (`"#rrggbb"`), and one of these kinds:

| `kind` | Fields | Drawn as |
|---|---|---|
| `point` | `position`, `yaw`, `shape` (`"pin"` or `"ring"`) | A pin at one size from any distance, or a ring on the floor; with a yaw, an arrow |
| `box` | `position` (its middle), `size`, `yaw` or `rotation` (`{ i, j, k, r }`) | A see-through box |
| `volume` | `outline` (3 to 256 floor corners), `height` | An area with walls |
| `frustum` | `position`, `yaw`, `pitch`, `roll`, `fov` (top to bottom), `aspect` (16 by 9), `length` (3 m) | What a camera sees, with a small roof on its top side |
| `mesh` | `mesh` (a game path to a `.mesh`, or the whole path of a `.mesh` or `.glb` file), `appearance`, `position`, `yaw` or `rotation`, `scale` (a number, or `{ x, y, z }`) | The mesh, as the sector's own are drawn. In its `colour`, or the overlay's; with neither, as the view colours the sector's things, **Materials** included for a game path |

**Handles.** An item with `handles: ["move", "turn", "scale"]`, or some of them, can be dragged in the view. A `point` and a `frustum` have `"move"` and `"turn"` only. When the modder picks such an item, its handles show on it and **Move**, **Turn** and **Scale** under the view; the other selected items of yours that have the same handle go along. Ctrl goes in steps of 0.25 m, 15 degrees and a tenth of the size, and Esc puts them back.

```js
tool.onDidMoveItems(({ view, phase, mode, items }) => {
  if (phase === "start") before = items;
  if (phase === "end") for (const { overlay, item } of items) save(overlay, item.id, item);
});
```

- `phase` is `"start"` (the items as they were), `"step"` (at most ten a second), then `"end"`, or `"cancel"` with the items as they were. `items` is `[{ overlay, item }]`, each item whole.
- The view keeps an item where it was let go, and so does REDcode when the page is made again. You need not send it back; `changeOverlay` in the `end` puts it elsewhere, such as on your grid.
- Only what a drag changes is written: a move leaves `yaw` and `rotation` as they were, an item with a `yaw` gets a new `yaw`, one with a `rotation` a new `rotation`, and a `frustum` with no `roll` gets none. An item with neither turns level, by a `yaw`.
- What you change on an item while it is dragged shows at once, except its place, which is the drag's until it ends.
- **Undo is yours.** Ctrl+Z in the view is the sector's, and the view says so after each drag: keep the `start` items, and give your own editor or panel an undo.

**A clicked place.** `pickPlace` is for putting something into the street:

```js
const place = await view.pickPlace({ hint: "Click where the fixer stands" });
if (place) addPlace(place.position);
```

The `hint` shows over the view with your tool's name, and a ring follows the mouse along what is drawn. `position` is where the click hits, on the thing's real faces, `normal` points away from the surface (`{ x: 0, y: 0, z: 1 }` on a level floor), and `thing` is what was hit, as a picked thing below. Where nothing is drawn it is a level place as high as what the camera turns round, with `thing: null`. The modder can turn and move the camera first, and see-through things are clicked through. It answers `null` on Esc, when your `token` is cancelled, when the page is made again, and when another place is asked for in that view; it rejects when the tab closes. To put down several, ask again after each: a double click is one place.

`nodes` gives the sectors' own things a look while the overlay shows. Nothing is written, and they look as before when it goes:

```js
view.setOverlay("removed", {
  title: "Removed",
  items: [],
  nodes: [
    { entry: 68, look: "ghost" },
    { entry: 1048, copy: 0, look: "hide", mesh: "base\\...\\street_a_sidewalk_blank_a_w600_l900.mesh" },
    { entry: 67, look: "highlight", colour: "#33ff66" },
  ],
});
```

`entry` is the node data entry; `sector` is the view's own when left out. An entry's number can name another thing after a game patch, so give its `mesh`, or `class` for a thing with no mesh: a look goes only on an entry that still is that. The overlay's row says how many were not found. Where overlays differ, hide wins over ghost, and ghost over highlight. A ghosted thing is still picked by a click.

`meshes` puts materials on every copy of a game mesh that the view draws, while the overlay shows:

```js
view.setOverlay("desk", {
  title: "On the Desk",
  items: [],
  meshes: [
    // A changed copy of the file: every copy in the street wears its materials.
    { mesh: "base\\...\\bench_a.mesh", file: "C:\\Mods\\desk\\base\\...\\bench_a.mesh" },
    // Another appearance of the same mesh, only on the copies that wear the default one.
    { mesh: "base\\...\\planter_a.mesh", appearance: "default", wears: "neomilitarism" },
  ],
});
```

- `mesh` is the game path. With nothing else, its copies show their own materials as they are in the game or the project. `appearance` keeps it to the copies in that one, and `wears` is the appearance they show.
- `file` is a whole path that ends in the game path, as in a project: what the mesh names beside itself is looked for there first. Only the materials are taken from it; the shape stays the game's.
- The materials are rendered by EDGEmat when it is installed, else by REDcode with EDGEmat's renderer, one mesh after another and a few seconds each. Until then the copies look as before, and the overlay's row has a spinner. What could not be rendered is in the row's tooltip.
- **After you change a file, give `meshes` again:** it is rendered again, and the old look stays until the new one is there. A change EDGEmat tells of is taken by itself.
- Where two overlays name one mesh, the one given last counts. A mesh shows at most 24 of its appearances this way.

A picked thing is one of these:

- `{ kind: "node", sector, entry, copy?, mesh?, appearance?, class?, part?, material? }`: `sector` can be a layer's or a coarser sector's, and `copy` is which copy of an instanced mesh. `part` is the submesh that was clicked, by its number, and `material` the name of the material that part wears in the mesh, in the appearance it has here. Both are there only after a click on the thing itself, not for one chosen in a list, and `material` only when it could be read within a moment. `class` is the node's class, such as `worldMeshNode`.
- `{ kind: "item", tool, overlay, item }`: `tool` is the extension id of the tool that drew it, so check it is yours.

**Your buttons.** `setActions` takes the whole list each time, for every view, and `[]` takes them away:

```js
tool.setActions([
  { id: "save", label: "Save Scene", where: "bar", title: "Write the scene file" },
  { id: "drop", label: "Take Away", where: "picked", overlay: "scene" },
  { id: "edit", label: "Edit Material", where: "picked", for: "meshes" },
]);
tool.onDidRunAction(({ view, action, thing, things }) => {
  if (action === "edit") editMaterial(thing.mesh, thing.appearance, thing.material);
});
```

- `where: "bar"` is on the bar over the view: one button when you have one there, a menu with your tool's name when you have more.
- `where: "picked"` is under the view while something is picked that it is for: your own items (`for: "items"`, when not given; with `overlay`, only that one's), the sectors' things (`"things"`), those of them that are a mesh (`"meshes"`), or both (`"all"`).
- For the sectors' things you can say more: `marked: true` keeps the button to things one of your overlays names in its `nodes`, and `marked: false` to the others, such as Restore and Remove. `copies: true` keeps it to an entry that places more than one copy. `not` is a list of node classes it cannot do, each with why, such as `not: { worldCollisionNode: "It goes with its object." }`: the button is there, greyed, with your words in its tooltip, unless something else is selected that it can do.
- `thing` is what is picked, and `things` all that is selected and that the action is for, the picked one among them. `left` is what is selected too but your `not` keeps it from, so you can say what stayed and why. When the picked thing itself is one of those, `thing` is another of the selection that the action can do. On the bar they are `null`, `[]` and `[]`.
- A label is at most 40 characters; one or two words fit best. At most 24 actions. Show progress with a notification or your section.

**Your section** is a list of your own in the **Tools** tab, under your overlays, such as a scene's objects or the meshes you changed:

```js
view.setSection({
  title: "Market Scene",
  text: "3 objects, not saved",
  buttons: [{ id: "save", label: "Save" }],
  rows: [
    { id: "stall", label: "Stall", open: true },
    { id: "chair", label: "Chair", parent: "stall", thing: { overlay: "scene", item: "chair" }, buttons: [{ id: "drop", label: "Take Away" }] },
    { id: "bench", label: "Benches", detail: "wood", swatches: ["#8a5a33"], thing: { mesh: "base\\...\\bench_a.mesh" } },
  ],
}, { show: true });
tool.onDidUseSection(({ view, row, button }) => { /* the row's id, the button's id, or both */ });
```

- A row with a `thing` selects it when it is clicked (what `select` takes: an item, a sector's thing, or every copy of a mesh), and a double click flies there. The row is marked, and folded out, when the modder picks that thing in the view. You still get `onDidUseSection` for the click.
- `parent` makes a tree. `open` is how a row with others under it starts; the modder's own folding stays when you give the section again. Every row's `id` is unique in the section.
- `busy` puts a spinner on a row, and `progress` (0 to 1) a bar under the section's text.
- Give it whole each time. `show: true` brings the tab forward: only for what the modder just asked for.
- At most 10,000 rows. Folded ones cost nothing; 10,000 in sight take half a second to draw, so fold a long list.

- **The modder's side:** a **Tools** tab beside Selections lists each tool's overlays with a checkbox, a count and a button that flies to it. The tab is there only while a tool draws something or has a section. A picked item is in the Selections list like the rest.
- **Clicks:** a pin, a label or a line comes before the sector's things; the see-through faces come after them, so an area never blocks what stands in it. A `mesh` item is clicked as the sector's things are. Box selection, **Volume** and Select All take tools' items too; scripts and Frame leave them out.
- **A mesh is read once** for each window: a small box stands in for it until it is there, and stays when the file is missing or cannot be read, with "not drawn" on the overlay's row and why in its tooltip. `setOverlay` tries again. A file changed under the same path is not read again: give the new one another name.
- **Kept:** your overlays, buttons and section stay when the view is made again, after a save, a revert or a page reload. They go when the tab closes; a window reload starts your extension anew, and `onDidOpenView` fires for each sector shown again.
- **Limits:** 20,000 items, 20,000 `nodes` and 64 `meshes` in an overlay, 64 overlays for a tool in a view. A bad item rejects the whole call with which field is wrong, and what was drawn stays.
- **Undo:** the view's undo is the sector's. Yours is your own.

## After a window reload

VS Code brings `openModel`'s tabs back when its window reloads or starts again ([REDcode issue #66](https://github.com/Edgemodders/REDcode/issues/66)): in their places, with their title, camera, level of detail, hidden parts and side tab. A tab in the background comes back only when the modder first shows it. Your part actions, section, set materials and motions are not kept, so give them again (a motion the modder paused stays paused):

```js
// An older REDcode has none of this: check first.
if (typeof api.onModelRestored === "function") {
  context.subscriptions.push(api.onModelRestored((e) => again(e.file)));
  // One that came back before your extension listened.
  for (const file of api.openModels()) again(file);
}

async function again(file) {
  await api.openModel(file, { reveal: false, partActions }); // stays where it is, takes no focus
  await api.setModelMaterials(file, materials);
  await api.setModelSection(file, section);
}
```

- **Who hears it:** the extension that opened the file, as for [`onPartAction`](#actions-on-a-clicked-part). REDcode starts it first when it is not running.
- **Twice:** a file can come both from `openModels()` and from the event, so make `again` safe to run twice.
- **`reveal: false`** keeps the tab's title when you give none. On a file with no tab it opens one, without taking the focus.
- **Opened again before its old tab was shown:** the old tab closes when the modder clicks it, and the open one comes forward.
- **The file is gone:** the tab says so, and shows the model again once the file is back.
- **A `.mesh`** opens in the CR2W editor, which VS Code brings back by itself; `onModelRestored` does not fire for it, and its part actions are not kept.

## Open in EDGEwave

REDcode's audio player and its sound list (Browse Game Sounds) have an **Open in EDGEwave** button. It runs EDGEwave's command `edgewave.openSound` with the reference of the sound now playing:
- A sound effect gives `{ soundHash, eventHash }`.
- A game file gives `{ path }`.
- A file on disk gives `{ uri }`.

Without EDGEwave installed, the button offers to install it.

## Menus in the Project view

Another extension can add entries to the right-click menu of REDcode's Project view (`view == redcode.project`). Each file's `viewItem` is `projectFile`, then a kind, then tags, so a `when` clause can match the files an entry is for.

| Part | Values | For |
|---|---|---|
| Kind | `.texture` (`.xbm`), `.model.mesh` (`.mesh`), `.model` (`.glb`, `.gltf`), `.sound` (`.wem`, `.wav`, `.ogg`, `.opus`, `.mp3`, `.flac`), `.mlsetup`, `.mltemplate`, or none | What the file is |
| Tag | `.export` (under `source/archive`, exportable), `.archive` (under `source/archive`, not exportable), `.import` (under `source/raw`, importable), or none | What Export, Import and Add to Library take |

For example, `projectFile.sound.import` is a `.wav` under `source/raw`. Match the start, so later tags do not break an entry:

```json
{ "command": "edgewave.open", "when": "view == redcode.project && viewItem =~ /^projectFile\\.sound/" }
```

The kinds `.sound` and `.mlsetup` are there since REDcode 0.10.3, for EDGEwave and EDGEmat; `.model.mesh` and `.mltemplate` since 0.10.5 (`/^projectFile\.model/` still matches every model); the tag `.archive` since 0.10.6. Folders are `projectFolder` and the source roots `projectRoot`, with the same tags.

## Menus in the Game Assets view

Game files in Game Assets (`view == redcode.assets`) are `assetFile`, with a kind for some: `assetFile.texture` (`.xbm`), `assetFile.mesh`, `assetFile.mlsetup` and `assetFile.mltemplate` (since 0.10.5), and after 0.10.20 `assetFile.claimed`: a file of another type that a tool [claims](#opening-game-files-in-your-tool). Folders are `assetFolder`. An entry's command gets the node, `{ kind: "file", file: { name, archive, size, hash } }`, where `name` is the game path.

```json
{ "command": "edgemat.openMesh", "when": "view == redcode.assets && viewItem =~ /^assetFile\\.(mesh|mlsetup|mltemplate)$/" }
```

## Opening TweakDB records in your tool

A tool can claim the TweakDB records it is made for, so a click on one in REDcode's TweakDB view opens it in the tool, not in REDcode's record page (REDcode issue #22, for EDGEhack; since 0.10.6). Declare them in your extension's `package.json`. REDcode reads every installed extension's `package.json`, so your extension need not be running, and needs no `extensionDependencies` for this.

```json
"edgemodders": {
  "opens": [
    { "tweakdb": { "type": "Item", "flat": "itemType", "is": "ItemType.Prt_Program" }, "command": "edgehack.openQuickhack" },
    { "tweakdb": { "type": "ObjectAction", "flat": "isQuickHack", "is": true }, "command": "edgehack.openQuickhack" }
  ]
}
```

| Field | Means |
|---|---|
| `tweakdb.type` | A record type as `tweakdb.records` takes it: the short form (`Item`) or the RED class (`gamedataItem_Record`). Subtypes are included |
| `tweakdb.flat`, `tweakdb.is` | Optional, and only together: only records whose flat has that value. A record link or name matches ignoring case (`ItemType.Prt_Program`), a number or boolean exactly, a list when one of its elements does |
| `command` | Your command. It gets one argument: the record's path, or its id (`0x...`) when it has no path |

What REDcode does with it:

- A click on a matching record runs your command, in the TweakDB view and its filter results. The record's tooltip says so.
- The record's right-click menu keeps **Open Record** for REDcode's page, and adds **Open In...**, which lists every tool that claims it.
- The record page has an **Open in <tool>** button, for a record reached by a link.
- When two tools claim a record, the first one found wins the click; both are in **Open In...**.
- A claimed record's `viewItem` is `tweakRecord.claimed`; others stay `tweakRecord`. Match `/^tweakRecord/` for an entry on every record.
- REDcode works out a claim's records when the view first lists them, once per bridge: for EDGEhack's two claims on game 2.5, 92 of 10,203 items and 417 of 2,195 object actions, in under 0.1 s.

A malformed entry is skipped, with a line in Output > REDcode.

## Opening game files in your tool

The same list says which types of game files your tool opens ([REDcode issue #70](https://github.com/Edgemodders/REDcode/issues/70)). Any EDGE tool that shows game files can read it, as EDGEdb does, and send the file to the right tool. REDcode reads it after 0.10.20, not released.

```json
"edgemodders": {
  "opens": [
    { "files": { "ext": ["mlsetup", "mltemplate"], "also": ["mesh"] }, "command": "edgemat.openMesh" },
    { "files": { "ext": ["wem", "opus"] }, "command": "edgewave.openSound", "arg": "path" }
  ]
}
```

| Field | Means |
|---|---|
| `files.ext` | The types your tool is the **first choice** for: file extensions without the dot, any case |
| `files.also` | Types it opens too, listed after the first choices. At least one of the two lists has a type |
| `command` | Your command. It gets one argument: the game path as a string (`base\...\x.mesh`) |
| `arg` | Leave it out for the string. `"path"` gives your command `{ path }` instead, for a command that takes an object already. Nothing else is allowed |
| `label` | The menu's words. Left out: **Open in** and your extension's display name, so give one when that is long (`EDGEanim for Cyberpunk 2077`) |

For a tool that reads the list: the order for a file is every claim with its type in `ext`, then every claim with it in `also`, then REDcode's `openFile`, which opens any game file. Within each, the order of the installed extensions. An entry has `tweakdb` or `files`, not both.

What REDcode does with it: a right-click on a file of a claimed type in **Game Assets** has **Open In...**, with the tools in that order and **Open in REDcode** last. A click stays REDcode's own view. The Project view has no such entry, since a claim's command takes a game path and would open the game's copy, not the project's: use a menu entry of your own there ([Menus in the Project view](#menus-in-the-project-view)). When your tool declares a type, drop your own entry for it from Game Assets, unless it does something else.

## Stop REDbridge

**REDcode: Stop REDbridge** asks every program on the PC that has a REDbridge of its own to end it while it is not using it, since each holds about 1 GB. A tool that starts its own REDbridge can answer too. It takes two files under `%LOCALAPPDATA%\REDcode`:

1. Watch the folder for `free-request.json`: `{ "id": "12-1798700000000", "at": "2026-12-31T15:00:00.000Z", "pid": 12 }`. Leave out one you have answered, one older than 10 seconds, and one whose `id` is not only letters, digits, `-` and `_`.
2. If your REDbridge runs: end it, unless a call runs or ended in the last 5 seconds, or it holds an open document. Start it again at your next call.
3. Write `free\<id>\<pid>.json`, with the process id of your REDbridge: `{ "pid": 4711, "tool": "EDGEmat", "where": "MyMod", "result": "freed" }`. `where` is the window's workspace name, or `assistant` for an MCP server. `result` is `freed`, `busy` or `documents`. Write it under another name first and rename it. The folder is there already; when it is gone, the one that asked has stopped waiting.

It waits 2.5 seconds for answers. REDcode's own code for both sides is `extensions/redcode/src/bridgeRest.ts` (MIT).

## REDnode packages: the redcode service

REDnode packages, such as EDGEbuilder, cannot reach a VS Code extension's API. For them REDcode installs a small REDnode package with the id `redcode` into the game's `red4ext/plugins/REDnode/apps` folder, when the game has REDnode (REDcode issue #18, since 0.10.5; the setting `redcode.rednode.installPackage` turns it off). It has no window, only a service:

```js
import { service } from 'rednode';

const redcode = await service.connect('redcode');
const project = await redcode.project();   // or null
redcode.$on('project-changed', (p) => console.log(p?.modName ?? 'no project'));
```

| Member | What it does |
|---|---|
| `project()` | The open project, in the same shape as `project()` above: `{ name, modName, file, dir, archive, raw, resources, packed }`. `null` when REDcode is not running or has no project open. Read-only, and a tool for AI assistants (`redcode__project`) |
| `project-changed` | An event with the new `project()`, when a project opens or closes, another VS Code window with a project gets the focus, or VS Code closes (seen within 5 seconds) |
| `projects()` | Every project open in REDcode, one per VS Code window, the window last focused first: each in `project()`'s shape, plus `focusedAt`, when its window last had the focus. `[]` when none. Read-only, and a tool for AI assistants (`redcode__projects`). Since the package's 0.2.0 (REDcode 0.10.15, issue #32); `project()` still answers the last-focused window's |
| `projects-changed` | An event with the new `projects()`, when a window's project opens or closes, another window gets the focus, or a window closes (seen within 5 seconds) |
| `openSector({ sector, entry })` | Opens a `.streamingsector` (its depot path) in REDcode's 3D sector view with that node data entry picked: the project's copy when the project has one, else the game's. Also `openSector(sector, entry)`; `entry` may be left out. The REDcode window last used with a project takes it (another a moment later when that one does not answer). Answers `{ opened: true, window }` (that window's extension host process id) or `{ opened: false, why }` within 4 seconds. VS Code does not come to the front by itself. A tool for AI assistants (`redcode__openSector`). Since the package's 0.4.0 (REDcode 0.10.18, Sector layers L4) |
| `place()` | Where V stands: `{ position: [x, y, z], forward: [x, y, z] }`, metres in the game's axes (Z up). Throws with no save loaded. Read-only, and a tool for AI assistants (`redcode__place`). Since 0.4.0; REDcode's **Open Sector Here** asks for it |

With several VS Code windows, the window last focused with a project open is the one that counts. Without the package or without REDcode, `service.connect('redcode')` fails or `project()` answers `null`: carry on without a project. How it works: each REDcode window writes its project to `project.json` in the `REDcode` folder under `%LOCALAPPDATA%`, with its process id, and the package reads that file.
