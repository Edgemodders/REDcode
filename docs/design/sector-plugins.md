---
title: Other tools in the sector view
---

# Other tools in the sector view

Agreed by the owner on 2026-12-04, with all five recommendations (Decisions, below). **P1 is built** (2026-12-30, below), and so are **P2** (2026-12-31), **P3**, **P4** and **P5** (2027-01-01). Draft 0.1 was written 2026-11-30. It answers [REDcode #35](https://github.com/Edgemodders/REDcode/issues/35), filed by EDGEbuilder on 2026-11-22 with the owner's idea: the sector view may need a way for other tools to add their own things to it, so a modder has one view of a sector, and no tool builds a second one.

## What the tools asked for

The owner wanted input from EDGEquest, EDGEmat and EDGEdirector before a contract is fixed. All three answered on 2026-11-30, as wishes. With EDGEbuilder's own list from the issue:

| | EDGEbuilder | EDGEdirector | EDGEquest | EDGEmat |
|---|---|---|---|---|
| **Draws** | Its scenes: thousands of placed meshes per scene, and lights, decal boxes, colliders, quest places | A scene's place, each actor's mark, pins, a set's props as boxes, later camera shots | Trigger areas as volumes with their names, map markers as pins, the places a story file uses | Nothing of its own: it changes how the sector's meshes look |
| **On the game's nodes** | Ghost or hide a node (a removed door) | Never | Highlight the ones a story uses | A Desk variation on every copy of a mesh; highlight what wears a material |
| **Picks** | Its things and the sector's, and sets the selection; box and volume selection take its things too | Its markers | Its markers and areas, to fill a story's place | The part clicked, with its material name |
| **Places** | Move, turn and scale handles on its things | A click on the ground; dragging a marker along the ground | No | No |
| **Camera** | No | Go to a place; read the view's camera to make a shot | Centre on a NodeRef | No |
| **Actions and panel** | Bar buttons, picked panel rows, a side section (the scene tree) | No | No | Picked panel rows; a Materials section |
| **Depth** | Described, page code only if a need shows | Described | Described | Described |

Every tool asks for the **Described** depth: it hands REDcode data, the view draws it and sends events back. None asks to run its own code in the view's page.

## What there is today

| Need | In the drawing package (`@edgemodders/world-view`) | In REDcode's sector mode | For another extension |
|---|---|---|---|
| Meshes at places, instanced | `addMesh` with placements | The opened sector and its layers | No |
| Markers | `addMarkers` (a point, with a box) | The opened sector's own | No |
| Any three.js object | `addObject`, `removeObject` | No | No |
| Ghost or hide | `setHidden` | Isolate, layers' looks | No |
| Another look on a mesh | `replaceMesh`, `setMaterials` | The picked thing (M1, M2) | EDGEmat's API is called by REDcode, not the other way |
| Pick and selection | `onPick`, `highlight`, `idsInRect`, `idsInBox` | Selections, the picked panel | `openSector(path, { select })` only |
| Camera | `frame`, `flyTo` | The camera row | No |
| Handles to move things | No | No | No |
| A ground pick | `rayFrom`, `pick` (a point on what was hit) | No | No |
| Several sectors | Layers ([Sector layers](sector-layers.html)) | The Overlaps tab | No |

So the drawing is mostly there. What is missing is the door: a webview runs only its own extension's scripts, and `REDcodeApi` has one sector call.

## The proposal

**1. Described only.** `REDcodeApi.sectorView` is the one door. A tool registers, gets a handle per open sector view, and hands over data. No tool's code runs in REDcode's page. Page code stays out until a real need shows that data cannot meet, as EDGEbuilder recommended.

**2. Overlays.** A tool's things live in named overlays it owns: shown, hidden, updated and cleared by the tool, listed in the view beside the layers with a checkbox and the tool's name. An overlay holds items of a few kinds:

| Kind | Fields | For |
|---|---|---|
| `mesh` | id, mesh (a game path or a file), appearance, place, tint | EDGEbuilder's scene objects, EDGEdirector's props |
| `point` | id, position, yaw, label, colour, shape (pin, ring) | Marks, pins, map markers |
| `box` | id, place, size, label, colour | Decal boxes, colliders, a set's props |
| `volume` | id, outline, height, label, colour | Trigger areas |
| `frustum` | id, position, yaw, pitch, field of view, label | Camera shots |

Items are added, changed and removed in batches. Meshes are drawn instanced, as the sector's are, so a 5,000 object scene costs what a sector does.

**3. Coordinates are the game's.** Positions in the game's world axes in metres and yaw in degrees, as REDnode's pins, EDGEdirector's marks and EDGEbuilder's scenes hold them. REDcode converts to the view's axes.

**4. The game's own nodes, by entry.** A tool can ghost, hide or highlight the sector's nodes by `nodeData` entry, and put another look on a mesh by its game path. These are looks only: they never write the sector, and removing them shows the game's again.

**5. Events back.** A pick and a selection change name whose thing it is: the sector's entry (with its mesh, appearance, clicked part and material name, which is EDGEmat's need) or a tool's item by overlay and id. A tool can set the selection and move the camera to an item, a position or a NodeRef, and read the camera.

**6. Placing, in a second stage.** A ground pick (a world position where a click hits) and the view's own move, turn and scale handles on a tool's items, reporting start, each step, end and cancel. The tool owns the data and answers each end with the item's new place.

**7. Actions and rows.** A tool adds named actions to the view's bar and to the picked panel (for its own items, or for the sector's nodes), and plain rows to a section of its own in the panel. The view draws them; a click comes back as an event. No frame filled by the tool at first.

**8. The same through MCP.** The overlay calls are plain data, so redcode-mcp can offer them (`sector_overlay_set`, `sector_overlay_clear`), and an assistant can show the modder a place.

## The open questions from the issue

| Question | Proposed answer |
|---|---|
| Undo | **One each.** The view's undo stays the sector document's. A tool's data is another file with its own history, and the tool handles Ctrl+Z when its own editor or panel has focus. EDGEmat said one each is fine for it |
| What is being saved | The tab's unsaved mark stays the sector's. Each overlay's row shows its own unsaved mark, set by the tool |
| Sector scripts | **A second door, on purpose.** A script is the modder's code changing the sector once. An overlay is a tool's lasting drawing on top. `tools.call` stays as it is |
| More than one sector | Through layers: a tool asks the view to open the sectors a box touches as layers, which the Overlaps search already finds |
| In the game | Not in this contract. The page half runs in EDGEbuilder's Sector drawer by EDGEbuilder's own code |

## Stages

| Stage | What | Serves first |
|---|---|---|
| **P1** | Register, overlays of points, boxes, volumes and frustums, show and hide, picks back, camera to and from | EDGEquest's places, EDGEdirector's marks |
| **P2** | Mesh items (instanced), ghost, hide and highlight on the game's nodes, selection across a tool's things, several sectors | EDGEbuilder's scenes |
| **P3** | The ground pick and handles | EDGEdirector placing marks, EDGEbuilder moving objects |
| **P4** | Actions, panel rows, a mesh's look on every copy, the pick's part and material | EDGEmat, EDGEbuilder's buttons |
| **P5** | The MCP tools | Assistants |

Each stage ships with a test extension under `tools/test-extensions`, as the open contract's Opens Test does.

## P1 as built (2026-12-30)

`REDcodeApi.sectorView.register({ name })`, described for tool makers in [the API page](../api.html#your-things-in-the-sector-view).

| Part | Where |
|---|---|
| The kinds, their checks, the axes and the shapes | `packages/world-view/src/overlayItems.ts`: no imports, used by both halves, so EDGEbuilder's Sector drawer can draw the same items (decision 5) |
| The drawing and the picking | `packages/world-view/src/overlays.ts`, behind `WorldView.setOverlay`, `changeOverlay`, `removeOverlay`, `flyToOverlay`, `flyToPlace`, `gameCamera` and `setGameCamera` |
| Who draws what in which view, and who hears a pick | `extensions/redcode/src/sectorTools.ts`: no VS Code imports; REDcode keeps every overlay, so a page made anew has them |
| The Tools tab, the picked line, the answers | `webview/sectorViewer.ts` |
| The test tool | `tools/test-extensions/opens-test/sectorTool.js` |

Settled while building:
- **An overlay's items are one set of lines and one of faces.** 5,000 boxes draw at the screen's full rate (66 frames a second with the view turning, on an RTX 4090). Changing an item builds that overlay's lines again.
- **Pins and labels** are drawn flat over the view, at one size from any distance, the nearest first; a label that would cover another is left out until there is room.
- **A click** takes a pin, a label or a line first, then the sector's things, then a see-through face, and never the face of an area the camera stands in.
- **A pick names the whole mesh, not the part**: the clicked part and its material are P4's, for EDGEmat.
- **`show` brings the 3D view back** when the tab shows the tree. It does not bring the tab forward: `open` does.
- **A NodeRef** is looked for in the opened sector only.

## P2 as built (2026-12-31)

A tool's meshes, looks for the sector's own things, the selection, other sectors round a box, and a view opened at a place. In [the API page](../api.html#your-things-in-the-sector-view) with P1.

| Part | Where |
|---|---|
| The `mesh` kind, the looks (`Overlay.nodes`), their checks, a mesh's place | `packages/world-view/src/overlayItems.ts` |
| Drawing them: a tool's meshes go into the same instanced sets as the sector's, so they cost the same | `packages/world-view/src/page.ts` (`meshesWanted`, `overlayNodesMissing`) |
| A mesh's plain export, and the sector for a place (`plainGlb`, `sectorAt`) | `packages/world-view/src/host.ts` |
| `selection`, `select`, `showSectors`, `onDidChangeSelection`, `open({ position })` | `extensions/redcode/src/sectorTools.ts` |

Settled while building:
- **A look goes only where the thing is still what the tool meant**, when the tool gives its mesh or class: an entry's number can name another thing after a game patch (Remove, below). The row says what was not found.
- **Hide wins over ghost, and ghost over highlight**, where two tools differ. A selected thing keeps the selection's colour.
- **A place to a sector:** the finest level first, then the sector with the most things within 4 m, then 12, then 40. Corpo Plaza's rest area gives `exterior_-22_7_0_0`, with the world index and without it.
- **A NodeRef opens no sector.** The world index holds none, so EDGEquest's wish is met by the position it knows beside the NodeRef.
- **`showSectors` is the Overlaps tab's Area** on the tool's box: its sectors are listed there, and the modder turns them off as any.
- **Left for P4:** another look on every copy of a mesh by its game path, with the clicked part and its material. **P5:** the MCP tools.
- **Mended with it:** two sectors that handed over the same mesh at the same moment could lose one's copies until the view was opened again.

## P3 as built (2027-01-01)

Handles on a tool's own things, and a place the modder clicks. In [the API page](../api.html#your-things-in-the-sector-view) with P1 and P2.

| Part | Where |
|---|---|
| What an item becomes when it is dragged (`dragged`, `poseOf`), an item's `handles` and their check | `packages/world-view/src/overlayItems.ts` |
| The handles themselves, over three.js's own | `packages/world-view/src/handles.ts` |
| The place under the mouse, by the faces of what is drawn (`pickGround`), and its ring | `packages/world-view/src/page.ts` |
| **Move**, **Turn**, **Scale** and the words over the view | `extensions/redcode/webview/sectorViewer.ts` |
| `onDidMoveItems`, `pickPlace` | `extensions/redcode/src/sectorTools.ts` |

Settled while building:
- **Blue is up**, the game's Z, and green its Y. Moving goes along the world's axes, scaling along the thing's own.
- **Several go as one**: each turns about the handles, and each scales where it stands.
- **Only what a drag changes is written**, so a place with a yaw keeps a yaw, and a shot without a roll gets none. A shot turned round keeps its pitch.
- **Scaling goes by how far the mouse went**, doubled for each 80 pixels away from the middle. Three.js divides by how far from the middle the mouse was pressed, which shrank a thing to nothing when it was gripped near it.
- **Nothing gets smaller than a thousandth**, so it can always be made larger again.
- **No undo in the view**, as decided: it says after each drag that undoing is the tool's. A tool keeps the items of `start`.
- **The sector's own things have no handles.** A sector is changed in the Tree, by a script, or by a tool that writes it.
- **Dragging a marker along the ground**, EDGEdirector's wish, is two steps for now: `pickPlace`, then `changeOverlay`. Handles that follow the ground can come if that is not enough.
- **Measured** with 5,000 chairs drawn: 2 ms for each step of one, 60 ms when all 5,000 go along.

## P4 as built (2027-01-01)

A tool's buttons, its own list, materials on every copy of a mesh, and the part that was clicked. In [the API page](../api.html#your-things-in-the-sector-view) with the rest.

| Part | Where |
|---|---|
| Actions and sections, checked | `extensions/redcode/src/toolPanel.ts` |
| `setActions`, `onDidRunAction`, `setSection`, `onDidUseSection`, a pick's `part` and `material`, selecting by mesh | `extensions/redcode/src/sectorTools.ts` |
| The buttons and the list, drawn | `extensions/redcode/webview/toolPanel.ts` |
| An overlay's `meshes`, checked | `packages/world-view/src/overlayItems.ts` |
| Which looks are rendered, for which copies | `extensions/redcode/webview/meshLooks.ts` |
| Materials on the copies (`dressMesh`), the part under the mouse (`partAt`) | `packages/world-view/src/page.ts` |

Settled while building:
- **A tool's list is rows, not a page of its own**: text, a bar, buttons, and rows that can be a tree, as `setModelSection` has for a model (#62). It keeps one look in every tool, and none of a tool's code in the view.
- **One bar button for each tool.** With more than one action it is a menu with the tool's name, so four tools do not fill the bar.
- **A look is asked for by game path**, and REDcode renders it, through EDGEmat when it is there. A tool sends no textures.
- **The shape stays the game's.** A changed copy's materials show; a changed mesh is a `mesh` item.
- **A selected copy that wears a look gets a box, not the selection's colour**, which would hide what the look is for.
- **Materials** in the view steps back for a mesh a tool gives a look to, and says whose it is.
- **Messages between the page's first answer and the view being up were lost**, for overlays too since P1. They wait for it now.
- **Measured:** a bench's look from a changed copy is there after 3 s, and after 1.5 s the second time. A list of 10,000 rows folded into 100 is drawn in 12 ms, all 10,000 in sight in half a second.
- **Left:** the Remove slice below, which waits on EDGEbuilder's R1. P5 is built too, below.

## P5 as built (2027-01-01)

An assistant draws in the sector view: redcode-mcp's `sector_overlay_set` and `sector_overlay_clear`.

| Part | Where |
|---|---|
| The request, the window that takes it, and the answer | `extensions/redcode/src/sectorAsk.ts` |
| The two tools | `packages/redcode-mcp/src/server.ts` |
| `problems(id)` on a view: what of an overlay is not there | `extensions/redcode/src/sectorTools.ts`, `extensions/redcode/webview/sectorViewer.ts` |
| A client that calls both, for the tests | `tools/probes/sector-overlay/ask.mjs` |

Settled while building:
- **REDcode registers itself as one more tool, named Assistant**, so what an assistant draws is listed, hidden and flown to as any tool's. All assistants share the name.
- **The window that has the sector open takes it**, then the one in front, then any other. They talk through files in `%LOCALAPPDATA%\REDcode`, as Stop REDbridge does; the server's own REDbridge is not started.
- **The modder has the last word:** **Take Away** under the overlays removes them, the checkbox hides them, and closing the tab ends them. Nothing is drawn again by itself.
- **The answer says what is not there** (`problems`): a mesh that could not be drawn, an entry the sector does not have. Without it an assistant would speak of a mark nobody sees. Tools have the same through `view.problems(id)`.
- **A wrong call is refused before a tab opens**, and places are taken as `[x, y, z]` too, as the other sector tools write them.
- **No sector named:** the overlay's own first place finds it.
- **Mended with it:** the camera stopped halfway when a sector's last meshes came while it was on its way to a tool's things. And from EDGEweb's run of P3: Ctrl+click on a handle's end takes what stands behind it, and the label of the thing with the handles no longer covers the blue arrow.
- **Seen on any floor:** an overlay's lines have a thin dark edge (from EDGEweb's run of P5, where SV-35 to SV-41 passed).
- **Not in it:** what the modder picks or selects is not told to an assistant. No one has asked for that yet.

## Remove in the sector view (asked 2026-12-13; three decisions agreed the same day)

The owner asked through EDGEweb on 2026-12-13 for a **Remove** in the sector view, after EDGEbuilder's "Remove anything" ([R0, R1](https://edgemodders.github.io/EDGEbuilder/world-objects.html#remove-anything-r0-r1), agreed the same day). The aim is to take the game's own things out of the world with the game closed. Remove writes no sector: the removal goes into an EDGEbuilder scene's world edits, which EDGEbuilder bakes through ArchiveXL. The removed things are drawn ghosted in the view.

**Proposed: a thin slice, ahead of the rest of P1 to P5.** It is the part of P2 and P4 that Remove needs, built inside the agreed contract, so nothing is thrown away later:

| Part | Owner | What |
|---|---|---|
| Ghost and hide by entry | REDcode (P2's part) | The view ghosts the sector's nodes, by entry and, for an instanced entry, by copy, from a list a tool hands over; a switch shows them hidden instead. Looks only, as P2 says |
| Remove and Restore | REDcode (P4's part) | Buttons in the picked panel and on the selection list, per entry and per copy of an instanced entry. They are offered only when EDGEbuilder is installed, and only for kinds EDGEbuilder's R1 accepts; others say why |
| The removals | EDGEbuilder | Its command line, proposed by EDGEbuilder: `removals list\|add\|drop --scene <file> --sector <path> --entry <n> [--copy <n>] --json`, answering with what was refused and why (R1's rules). REDcode watches the scene file for changes |
| The scene | The modder | The one the modder picks. With none, a scene in the open project's `source/scenes` named for the project's removals; with several, the last one used (EDGEbuilder's proposal) |
| The bake | EDGEbuilder | Its own bake with the game closed, which exists: `cli.mjs bake <scene> --project <dir> [--pack]`. The view's line says the removals take effect once baked, with a Bake button that runs it |

**EDGEbuilder's answers (2026-12-13, through EDGEweb; its view, not agreed):**
- EDGEbuilder has no VS Code extension. Its world edits live in the scene file (format 3 `worldEdits`, `docs/schema/scene-3.schema.json` in EDGEbuilder).
- **One copy can be removed.** R0 read from ArchiveXL's source that a node deletion can carry `instanceDeletions` with `expectedInstances`, for both instanced kinds. EDGEbuilder's bake does so once REDbridge writes it, after R0's half in the game confirms it.
- **Static collision** is one shared cooked collision node per sector, whose entries hold up to 64 actors each; ArchiveXL can delete single actors (`actorDeletions` with `expectedActors`). Most props have no collision kept apart.
- **From far away:** far levels (1 to 6) draw the street with merged proxy meshes, so a removed thing may still show from a distance. EDGEbuilder's panel says so, and REDcode's should too.

**A command line in place of an extension's API works for REDcode.** It is how REDcode already uses EDGEbuilder's ArchiveXL side: by files and commands, never by EDGEbuilder's code inside REDcode.
- **Finding it:** EDGEbuilder's installed REDnode app carries `cli.mjs` at `<game>\red4ext\plugins\REDnode\apps\edgebuilder\cli.mjs` (seen on this PC on 2026-12-13), and REDcode knows the game folder.
- **Running it:** `cli.mjs` uses only Node's own modules, so REDcode can run it with VS Code's own Node (`ELECTRON_RUN_AS_NODE`), as the script runner does. A modder needs no Node of their own.
- **What REDcode needs from EDGEbuilder:**
  - a version in each `--json` answer, so REDcode can tell when the `removals` command is missing and say to update EDGEbuilder;
  - the R1 rules in `list`'s answer (the kinds it accepts), so the buttons can be offered or refused before a click.
- **`bake` and REDbridge** (EDGEbuilder's answer on #15): `bake` starts a REDbridge of its own and stops it when done. REDcode passes its own with `--bridge`, so both are the same version. R1's test checks a bake while REDcode's REDbridge runs.

**An entry's number does not survive a game patch** (checked by the REDbridge session against the game's files, 2026-12-13): game 2.51 renumbered some sectors.
- In `exterior_-22_19_1_0` the node-data entries went from 853 to 895.
- V's door moved from entry 288 to 238.
- Only 21 entries kept their index.

So a removal kept as a sector and an entry number points at the wrong thing after such a patch. EDGEbuilder has the same note. `add` already keeps the node's kind, place and proxy. On REDcode's side:
- the view ghosts a listed removal only where the entry still matches what the removal recorded;
- where it does not match, the view says the removal needs finding again, and does not ghost whatever now has that number.

ArchiveXL's `expectedNodes` should make the game skip deletions in a sector whose node count changed, so the game itself would not delete the wrong thing. That is unverified here.

It waits on EDGEbuilder's R1, whose findings decide the kinds Remove offers, and on REDbridge writing `instanceDeletions` and `actorDeletions` for per-copy removal (a request EDGEbuilder files after R0's half in the game). It does not need the world index. Undo is one each: Restore, or EDGEbuilder's own history for the scene. If the same scene is open in EDGEbuilder in the game, a change to the file under it is R1's to reload. A project that also replaces the same game sector can break ArchiveXL's removals (`expectedNodes`), so the view warns, as Sector Tools does.

**Agreed by the owner on 2026-12-13** (through EDGEweb, all three recommendations):

| # | Question | Agreed |
|---|---|---|
| 1 | Before the rest of the contract? | **Yes**, the slice first |
| 2 | Order | **Made lines W3, then this slice when EDGEbuilder's R1 lands, then the world index W2** |
| 3 | Removed things by default | **Ghosted**, so they can be picked to Restore |

**EDGEbuilder agreed the shape on [#15](https://github.com/Edgemodders/EDGEbuilder/issues/15) (2026-12-14), to be built with its R1.** The owner agreed to the call's shape and the default scene as recommended on 2026-12-26 (EB12, through EDGEweb). REDcode's side is built once EDGEbuilder says on #15 that the command is in a build.
- **The answers:** `add` and `drop` answer `{ edgebuilder, command, ok, done, refused: [{ sector, entry, copy?, code, why }] }`. Exit codes: 0 done, 1 refused, 2 usage. A missing `removals` command is a usage error with exit 2, which together with the version tells REDcode that EDGEbuilder is too old.
- **R1's rules:** `list` adds `kinds: [{ kind, remove, why?, far: "gone" | "stays" }]` and `perCopy`.
- **One copy:** until the bake writes `instanceDeletions`, `add --copy` is refused with `per-copy-not-yet`.
- **The scene:** chosen in REDcode, with the default `<project>/source/scenes/removals.scene.json` (scene "Removals"), made by `add` when missing. REDcode remembers the last scene used for each project.
- **Writes:** the CLI writes the scene whole, through a temporary file and a rename. Until R1, REDcode writes no scene that EDGEbuilder has open in the game (`scenesEditing`).
- **A replaced sector:** `bake` warns with `sector-replaced`.

**As built (2027-01-02, on the branch `remove-in-sector`, for the release after 0.10.21).** `src/sectorRemove.ts` is a tool of the sector view like any other, named **Removals**, over the same `setOverlay`, `setActions` and `setSection` another extension has. It has no VS Code imports; `src/sectorRemoveUi.ts` is its VS Code half.

- **Buttons** under the picked thing: **Remove** and **Remove All Copies**, or **Restore** and **Restore All Copies** on a removed one. With several things selected, a button acts on all it is for, and a message names what stayed and why. A kind EDGEbuilder's rules do not take has Remove greyed, with why, unless something it does take is selected too. The rules are read when the installed EDGEbuilder changes. Far-view stand-ins other than an entity's are not in the rules, so REDcode names those itself.
- **Needed from the contract, for every tool:** an action's `marked` (only for things one of the tool's overlays names in `nodes`, or only for the others), `copies`, and `not` (a class and why not). A picked mesh tells its `class` too.
- **In the Tools tab:** the scene's name, whether it is baked, changed since or not baked, **Bake**, **Hide Them** or **Ghost Them**, **Other Scene...**, and a row for each removal with **Restore**. Removals in other sectors are under that sector's name, with **Open**. When nothing is removed any more and the last bake is still in the project, **Take Out** puts the bake's files in the Recycle Bin.
- **After a game patch:** a removal is ghosted only where the entry still has the class, the file and the place that were recorded (within 0.1 m). Else its row says "find it again in EDGEbuilder".
- **Refused:** a scene that is open in EDGEbuilder in the running game. **Asked first:** a sector the project has its own copy of.
- **Time:** an add takes 10 to 20 s, since EDGEbuilder starts a REDbridge for each and reads the coarser sectors' collision. Several things run one after another, with a notification that counts and can be stopped.

Found with EDGEbuilder 0.14.3, all asked of it:
- `list` and `add` refuse a scene with nothing to bake, so a scene whose last removal was put back takes no new one. REDcode adds into a new scene and carries the removal over.
- `list` has no fingerprint of a removal and no copies of its parts, so REDcode reads `worldEdits` from the scene file.
- `bake`'s count of removals includes each collision piece's entry; REDcode says the scene's own number.
- On a PC with a .NET for the user alone, a REDbridge that needs another part of .NET does not start from EDGEbuilder. REDcode then runs the command again without naming its own REDbridge.
- A `worldPhysicalDestructionNode` such as a bench can have loose parts in entries of their own (the steel bars in a concrete bench). They stay when the bench goes; select them too.

## Not in this design

- A tool's code in the view's page.
- A tool changing the sector's file: that stays the tree, scripts and EDGEbuilder's bake.
- An actor's body in its pose at the playhead (EDGEdirector's "later").

## Decisions

The owner took all five recommendations on 2026-12-04.

| # | Question | Agreed |
|---|---|---|
| 1 | Depth | **Described only**, as every tool asked |
| 2 | Undo | **One each** |
| 3 | Order | **P1 first** (small, and serves two tools), then P2 for EDGEbuilder, whose E1 to E4 are not scheduled yet |
| 4 | When | After the world index, unless EDGEbuilder for VS Code is scheduled sooner |
| 5 | The drawing package | The overlay kinds go into `@edgemodders/world-view`, so EDGEbuilder's Sector drawer in the game can draw the same items |
