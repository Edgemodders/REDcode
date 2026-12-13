---
title: Other tools in the sector view
---

# Other tools in the sector view

Agreed by the owner on 2026-12-04, with all five recommendations (Decisions, below); not built. Draft 0.1 was written 2026-11-30. It answers [REDcode #35](https://github.com/Edgemodders/REDcode/issues/35), filed by EDGEbuilder on 2026-11-22 with the owner's idea: the sector view may need a way for other tools to add their own things to it, so a modder has one view of a sector, and no tool builds a second one.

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

## Remove in the sector view (asked 2026-12-13, proposed, not agreed)

The owner asked through EDGEweb on 2026-12-13 for a **Remove** in the sector view, after EDGEbuilder's "Remove anything" ([R0, R1](https://edgemodders.github.io/EDGEbuilder/world-objects.html#remove-anything-r0-r1), agreed the same day). The aim is to take the game's own things out of the world with the game closed. Remove writes no sector: the removal goes into an EDGEbuilder scene's world edits, which EDGEbuilder bakes through ArchiveXL. The removed things are drawn ghosted in the view.

**Proposed: a thin slice, ahead of the rest of P1 to P5.** It is the part of P2 and P4 that Remove needs, built inside the agreed contract, so nothing is thrown away later:

| Part | Owner | What |
|---|---|---|
| Ghost and hide by entry | REDcode (P2's part) | The view ghosts the sector's nodes, by entry and, for an instanced entry, by copy, from a list a tool hands over; a switch shows them hidden instead. Looks only, as P2 says |
| Remove and Restore | REDcode (P4's part) | Buttons in the picked panel and on the selection list. They are offered only when EDGEbuilder is installed, and only for kinds EDGEbuilder's R1 accepts; others say why |
| The removals | EDGEbuilder | A call from another extension: add or drop removals in a scene, list a sector's removals, and say when they change. The answer says which were refused and why (R1's rules) |
| The bake | EDGEbuilder | Its own bake with the game closed. The view's line says the removals take effect once baked, with a link to EDGEbuilder's command |

It waits on EDGEbuilder's R1, whose findings decide the kinds Remove offers. It does not need the world index. Undo is one each: Restore, or EDGEbuilder's own history for the scene. A project that also replaces the same game sector can break ArchiveXL's removals (`expectedNodes`), so the view warns, as Sector Tools does.

For the owner:
- Whether this slice comes before the rest of the contract.
- Where it goes among REDcode's next work: the world index W2 and Made lines W3.
- Whether removed things show ghosted or hidden by default. Recommended: ghosted, so they can be picked to Restore.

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
