# Changelog

What changed in each release of `@edgemodders/world-view`. Changes are grouped as **New**, **Changed**, **Fixed** and **Other**.

## Unreleased

**New**

- `WorldViewOptions.proxies` (`shown`, `ghost` or `hidden`) for the stand-in meshes for distance, which the host half marks with `proxy` on their placements; `stats()` says how many there are and how many it keeps out.
- What a loader skipped says `helper` for things the game never draws, such as occluders.
- A placement of a mesh tells its node's `class`, and a look in `Overlay.nodes` may name the class of a mesh too.

Every copy of a mesh across the world, and a tool's own things over it.

**New**

- Overlays (REDcode's `docs/design/sector-plugins.md`, P1): `WorldView.setOverlay`, `changeOverlay` and `removeOverlay` draw a tool's points, boxes, volumes and frustums in the game's own axes, with labels. `onPick` gives them by `overlayItemId(overlay, item)`, and `overlayItemOf` takes such an id apart. `checkItems` checks them; both halves export the kinds.
- Overlays P2: `mesh` items, drawn in the same instanced sets as the sectors' meshes (`meshesWanted()` names the ones to hand to `addMesh` with no placements; a small box stands in until then), and `Overlay.nodes`, which ghosts, hides or highlights the sectors' own things (`overlayNodesMissing(id)` names those not found). `idsInRect`, `idsInBox` and `setHidden` take a tool's meshes too. `checkNodes` and `meshMatrix`.
- Overlays P3: an item's `handles` (`"move"`, `"turn"`, `"scale"`) and `WorldView.handles`, which shows them on an item, drags it and others with it, and tells each start, step, end and cancel; `dragged` says what an item becomes. `groundAt` gives the place under a point of the page by the faces of what is drawn, and `pickGround` waits for the click, with a ring under the mouse.
- Overlays P4: `Overlay.meshes`, materials on every copy of a mesh (`checkMeshLooks` checks them), which the view's owner renders and hands over with `dressMesh`; a selected copy that wears some gets a box in place of the tint. `isDressed` says whether one does, and `partAt` which submesh is under a point of the page.
- An overlay's lines have a thin dark edge, so a bright one is seen on a bright floor.
- `WorldCamera.goal`: where the camera is going, or where it is. The item with the handles on it draws no label, and a Ctrl+click on a handle that drags nothing is a pick of what stands behind it.
- `sectorAt` (host): the sector with the most things round a place, from the world index or without it. `plainGlb`: a mesh's plain `.glb` from a game path or a file.
- `flyToOverlay` and `flyToPlace`, and the camera in the game's axes: `gameCamera` and `setGameCamera` (position, yaw, pitch).
- `findCopies` (REDcode's `docs/design/sector-overlaps.md`, W3): every place a mesh, or another file sectors place, stands in the whole game, from the world index, by sector. A project's own sectors (`own`) are read through REDbridge and stand in place of the game's; `from` or `near` sorts the sectors nearest first. `copyNames` gives a sector's copies as the sector view names them.
- `prepareCopies` makes the index's lookup by file once, in a worker thread; `WorldIndex.copiesOf` and `WorldIndex.sectorOf` read it.

**Fixed**

- `addMesh` called twice for one mesh before the first was parsed kept only one call's placements.

## 0.3.0 (2026-12-17)

The world index, faster loads, and an outdoor street to reflect. Goes out with REDcode 0.10.19.

**New**

- The shared light (`createStage`) can reflect a street with sky, towers and ground instead of the soft white room: `LightSettings.surroundings` is the modder's pick, `Stage.suggest` what suits what is shown until they pick, `Stage.surroundings` what shows now, `Stage.onSurroundings` for a control. The room stays the default.
- The world index (REDcode's `docs/design/sector-overlaps.md`, W1): every game sector and its placed things, read once through REDbridge's `sector.nodes` into one SQLite file with an R-tree of the things' boxes, in `%LOCALAPPDATA%\Edgemodders\world-index\<game build>` (or `EDGEMODDERS_WORLD_INDEX`), shared by every tool on the PC. `buildWorldIndex` (going on from where a stopped or cut-off build left off, each sector in one transaction, failed sectors tried again, `onProgress` with the time left, `stopped`, a lock so one build runs at a time), `worldIndexStatus` (none, partial, complete or stale, and why), `openWorldIndex` with `findThings` (the things in a box, by role). Needs Node's `node:sqlite` (Node 22.13 or later), loaded only when the index is used.

- `findOverlaps` takes `index`, an open world index (W2): when it is complete, the other sectors' things come from its R-tree in one query, not from reading each sector, and a thing past its own sector's streaming box is found too. `OverlapQuery.via` says `"index"` or `"streaming"`. `WorldIndex.leftOutIn(sector)` counts a sector's things whose box is left out.

**Changed**

- `findOverlaps`: a thing with no box takes part by its position only when its class counts by position (an entity, decal, light, particle or device), never a helper, with Helpers on too: the world index's rule, so both ways give the same list. Boxes compare in whole centimetres either way.
- `findOverlaps` no longer leaves out an instanced node placed at 0, 0, 0 with no copies read (the origin rule). REDbridge 0.21.0 and later read an instanced occluder's copies and give a box over them (https://github.com/Edgemodders/REDbridge/issues/25), and REDcode now needs REDbridge 0.23.0. A host on an older REDbridge would test such a node's box at the origin again.

**Fixed**

- The loader no longer slows down over a long load. Each mesh is now exported from a folder holding only that mesh into a folder of its own, and the result is moved into the cache. Before, it went from the cache's archive folder into its raw folder, both of which grew by a file each export and were read again in full each time. `texturedGlb` exports the same way.
- A mesh that gives no .glb is tried once per `set()`, not once per sector that draws it.
- Exports run in a short folder under the system's temp folder, and what they write is copied into the cache. WolvenKit wrote no .glb for meshes whose paths in a deep cache came near Windows' 260-character limit. `meshMaterials` opens a game mesh from the archives by its game path.
- `etaMs` counts the meshes still to export (a mesh drawn by two sectors exports once), at the pace of the last 50 exports. `Progress.done` and `total` count different meshes (a mesh drawn by two sectors once), as the documentation said. Meshes found in the cache are reported too, at most every tenth of a second, with `cached: true`.

## 0.2.0 (2026-12-02)

What draws the sector view of REDcode 0.10.18: overlaps matched thing to thing, layers drawn by their matches, hide distances.

**Changed**

- `findOverlaps` matches thing to thing (REDcode's `docs/design/sector-overlaps.md`, O1): the footprint is the sector's own detail things, each by its own box, in a grid; helpers and proxies take part only with `helpers` or `proxies`; boxes that are not numbers, inside out, over 2 km or worked out at the origin are left out. New options `margin`, `area`, `matchLimit` and `onQuery`. Each layer carries its first `matches` (its thing and the thing it meets, or null for the area) and a `leftOut` count. The per-sector cache is a new version (`<hash>-v2.json`, with each thing's entry, class and file); the old files are not read.

**New**

- `SectorRef.only`: a sector loaded as a list of its things (node data entries, or `"<entry>.<copy>"` for one copy of an instanced mesh); the rest is neither exported nor sent, and another list for a loaded sector reads it again. `itemsToBatches` takes the same list as a set. `findOverlaps` gives each layer `entries`, every matching thing's entry, to pass as `only`.
- `roleOf(class)`: detail, proxy, helper or unknown, by node class. `roleOf(class, shownNear)`: a proxy class's mesh the game never hides up close is detail (an entity's proxy stays a proxy).
- `Placement.hide` (`{ near, far }`, metres) when REDbridge's `sector.nodes` gives hide distances (0.21.0): the page half's `culling: "streaming"` hides a placement closer than `near` and farther than `far`, as well as out of its streaming range.
- `findOverlaps` keeps its per-sector tables in a third version (`-v3.json`), read again once: a table says whether its REDbridge gave hide distances, and one kept from a REDbridge that did not is read again by one that does.
- The page half's `volume.set(box)` puts a box there as if drawn, with its handles.
- The page half's `stats(sector)` counts one sector's things (by the ids' `<sector>#` part), and `sectors()` lists the sectors with things loaded.

**Fixed**

- Looking around with the right button holds the cursor in place (the pointer lock), so it no longer wanders out of the window; where a page may not lock the pointer, looking works as before.

## 0.1.0 (2026-11-25)

The first release: what draws the sector view of REDcode 0.10.17.

**New**

- **Overlaps:** `findOverlaps` in the host half lists the sectors whose things reach into one, grouped and nearest first, keeping each sector's boxes in a cache folder; `setSectorLook` in the page half draws a sector's things see-through in a colour, still pickable.
- **The host half:** `createSectorLoader`, `sectorsOver`, `sectorsNear`, `texturedGlb`, `entityGlb`, and the axis helpers. It reads a sector through REDbridge's `sector.nodes`, exports each unique mesh once into a cache folder, and hands over every placement in glTF axes with its streaming distance.
- **The page half:** `createWorldView`.
  - **Drawing:** one instanced draw per GLB primitive, markers for things with no mesh, and the caller's own objects in the same scene.
  - **Picking and showing:** picking by each placement's box, highlight, hide and ghost.
  - **View:** culling by streaming distance as a switch, a flying camera, and colour by mesh or by material.
- **Materials** (REDcode's `docs/design/sector-materials.md`):
  - The host half's `meshMaterials` reads each appearance's material per submesh once, and keeps it beside the export. `appearanceOf` finds one by name, and `cachedGlb` gives the plain export already in the cache.
  - Placements carry their node's `appearance`.
  - The page half's `setMaterials` colours each copy by its appearance's materials when colouring by material. `replaceMesh` takes a `prepare` step for the loaded scene, and `restoreMesh` draws the plain mesh again.
  - `texturedGlb` exports a mod's own mesh from its file.
- **The camera** (REDcode's `docs/design/sector-view.md`, part 3): the right button looks round and flies with W A S D Q E, the middle pans, the wheel zooms towards the cursor and sets the fly speed while the right button is held; Shift is faster and Ctrl slower. `flyTo` frames with a glide, from above or the opening side if asked; `hold` moves the camera while an on-screen button is held; `flySpeed` and `onFlySpeed`. A right click no longer picks. Any button on the view gives it the keyboard, so its keys work after a plain click.
- **Selection** (REDcode's `docs/design/sector-selection.md`): `highlight(ids, current)` draws the current one apart; `idsInRect`, `idsInBox` and `idsShown` answer what a box takes, by middle or touching; Shift+drag draws a box on the screen for `onBoxSelect` (it no longer pans); `volume` is a box in the world to select with, drawn with the mouse, with handles to resize and move it.
- **The stage:** an environment for reflections, tone mapping, and a light with brightness and a camera or fixed mode (REDcode issue #31, https://github.com/Edgemodders/REDcode/issues/31).
