---
title: Sector overlaps and the world index
---

# Sector overlaps and the world index

Agreed with the owner on 2026-11-26, with all five recommendations (the decisions at the end). O1 is built (2026-11-26, [as built](#o1-as-built)), hand test pending.

A modder sent a bug report and a plan on 2026-11-26: the sector view's **Overlaps** tab ([Sector layers](sector-layers.html), L1) lists sectors that are nowhere near the one opened, and turning one on draws the whole other sector. The plan goes further: a shared index of the game's sectors and placed things, a Night City map over it, and reusable assemblies. This page is REDcode's answer: what is wrong, what changes, and how the index is built.

The owner's choice so far (2026-11-26): **the index is built locally to start**, on the modder's own PC, after asking them, with a progress bar while it runs. No index made from the game's files is shipped.

## Where each part of the request goes

| Part of the request | Where | Here? |
|---|---|---|
| Overlaps that match thing to thing, with the reason shown | REDcode, `@edgemodders/world-view` | **Yes**, O1 |
| A search over an area: a drawn box, typed XYZ, or a radius | REDcode | **Yes**, O1 |
| A layer that draws only the things that matched, with Full sector per row | REDcode, the package | **Yes**, O2 |
| Proxies as their own layer, left out of searches | REDcode, the package | **Yes**, O3 |
| A world index of every sector and placed thing, shared by the tools | The package (renderer-free), REDbridge reads | **Yes**, W1 to W3 |
| Every placement of one mesh across the city | The index | **Yes**, W3 |
| The Night City map and the grid map | EDGEbuilder (its world map, E1), over this index | No: EDGEbuilder's |
| Reusable assemblies (a rooftop's HVAC, a decoration set) | EDGEbuilder ([#11](https://github.com/Edgemodders/EDGEbuilder/issues/11)), from REDcode's selection | No: to agree there |
| Named places (apartments, districts, quest sites) | Later, after the geometry search works | No |
| What the running game loaded | EDGEbuilder's Sector drawer, REDnode | No |

The modder offered two layouts: **A**, the index as a module in the existing package, or **B**, a package of its own. This page takes **A**: a module of `@edgemodders/world-view` with no drawing code and no VS Code imports, so EDGEbuilder, the MCP server and scripts call the same functions. It can move to its own package later without changing its calls.

## What is wrong today (probe O0)

How L1 finds the list ([host.ts](https://github.com/Edgemodders/REDcode/blob/main/packages/world-view/src/host.ts), `findOverlaps`):

1. One box is drawn around **every** thing in the opened sector: each thing's bounds, or its position when it has none.
2. Every sector whose streaming box meets that box is a candidate.
3. A candidate stays when any of its things meets that **one box**.

Probe O0 (`tools/probes/sector-overlaps/diagnose.mjs`, REDbridge 0.19.0, 2026-11-26) ran the modder's example:

| | `exterior_-11_11_0_1` (opened) | `exterior_-6_6_0_1` (listed) |
|---|---|---|
| Level | 1 | 1 |
| Streaming boxes meet | No | |
| Things | 1,551 (1,350 with bounds) | 2,407 |
| The box around its things | 1,440 × 1,549 × 125 m, from x −1440 to **0** and y **0** to 1548 | |
| Things inside the opened sector's box (today's count) | | 2,404 of 2,407 |
| Things that meet one of the opened sector's things | | 1 |

**The cause:** one thing in each sector sits at the world's origin. In the opened sector it is entry 899, a `worldInstancedOccluderNode` (`plane_occluder_twosided_yz.mesh`). An occluder is a helper the game uses to hide what is behind walls, never drawn. Its node data's own placement is 0, 0, 0, since its real places are kept in the node's buffer, and REDbridge reads a node's copies only for instanced meshes and instanced destructibles. So its box is worked out at the origin, and it stretches the opened sector's box by more than a kilometre, over `-6_6`. The one match left, thing to thing, is `-6_6`'s own occluder at the origin meeting entry 899.

So the example is two bugs on top of each other:

- **A helper with a wrong place.** Occluders are not something a modder sees, and this one's box is wrong.
- **One box for the whole sector.** Even with the box right, the test overcounts. On the level 0 neighbours `exterior_-22_7_0_0` and `-21_7_0_0` (a box that is right, 63 × 55 × 48 m), today's count is 10 things, and only 4 of them meet one of the opened sector's things.

Also found:

- Instanced meshes are placed at the origin in their node data too (662 in `-22_7_0_0`), but REDbridge gives them the right box from the node's buffer. They are not affected.
- One box covers all copies of an instanced mesh group, not each copy.
- Many things have no bounds: collision, acoustics, crowd parking spaces, light channel volumes, entities. Today they count by their position, and they widen the box.
- A candidate must have a streaming box that meets the opened sector's box. A thing that reaches past its own sector's streaming box would be missed. None did in probe P1 (`exterior_-22_7_0_0`); across the city it is **unverified**. The index (W) removes this step.

## O1: matching thing to thing

| Change | What it does |
|---|---|
| **Roles** | Each thing gets a role from its node class (and a cooked node's inner record): **Detail** (meshes the game draws), **Proxy** (stand-in meshes for distance, O3), **Helper** (occluders, collision, acoustics, navigation, crowd, light volumes, areas, markers) or **Unknown**. Roles are REDcode's labels, not the game's. |
| **The footprint** | The opened sector's Detail things only, each by its own box. Helpers and proxies make no footprint. A **Helpers** checkbox in the tab adds them, off by default. |
| **The test** | A candidate's thing counts when its box meets at least one footprint box. The footprint's boxes go into a small grid (16 m cells), so the test stays quick. No single box around the sector is used in the test. |
| **Things without bounds** | An entity, decal or light counts when its position is inside a footprint box, marked **by position**. A helper without bounds counts only with Helpers on. |
| **Boxes left out** | A box that is not a number, inverted, or larger than 2 km, and a thing at exactly 0, 0, 0 whose node keeps its places in a buffer, take no part in matching. They are listed under **Left out** in the diagnostics, not dropped silently. |
| **Nearby** | A margin in metres, 0 by default, grows every footprint box. 0 is the strict test. |
| **Scope** | **Whole sector** (default) or **Area**. Area is the selection volume (the Volume tool), a typed min and max XYZ, or a radius around the camera. Area tests things against that one box and ignores the footprint. The query's box is drawn in the 3D view. |
| **Why** | A layer's row opens to list its matches: its thing, the opened sector's thing it meets (or the area), and their boxes. A click selects both. **Copy Diagnostics** copies the query, the counts (with bounds, by position, left out) and each match as text. |
| **Instanced copies** | One box per group today. A box per copy needs REDbridge: asked below. Until then the group's box, marked as a group in Why. |
| **Groups and levels** | As now: Neighbours, Coarser, Interiors, Global, Other, each level in its own colour. Coarser levels are never mixed into the detail view without being switched on. |

Candidates still come from streaming boxes until the index is built: the box around the footprint meets their streaming box. With helpers out and bad boxes left out, that box is the sector's real extent. The tab says when a list came this way: **Found by streaming boxes; things past their own sector's box are not seen.**

### O1 as built

Built 2026-11-26. In the package (`packages/world-view/src/host.ts`): `roleOf`, the per-sector cache in a second version (`<hash>-v2.json`: each thing's entry, class, file, flags and box; the old files are read no more), `BoxGrid` (16 m cells, boxes over 256 m kept apart), and `findOverlaps` with `margin`, `helpers`, `proxies`, `area`, `matchLimit` and `onQuery`. Each layer carries its first 50 `matches` and a `leftOut` count; the query carries the footprint, the counts and the opened sector's left-out things. In REDcode (`webview/sectorViewer.ts`): the tab's controls, Why, and Copy Diagnostics. The package's `volume.set` puts a box there as if drawn.

**Roles** from the classes in five sectors (probe `tools/probes/sector-overlaps/classes.mjs`, 2026-11-26):

| Role | Classes seen |
|---|---|
| Proxy | Any class with *Proxy* in its name: `worldCookedGenericProxyMeshNode` (617 in five sectors), `worldEntityProxyMeshNode`, `worldDestructibleProxyMeshNode`, `worldDestructibleEntityProxyMeshNode`, `worldBuildingProxyMeshNode` |
| Helper | Occluders (`worldInstancedOccluderNode`, `worldStaticOccluderMeshNode`), collision, acoustics, AI spots, community and other areas, GI, traffic, crowd parking, sound emitters, fog volumes, reflection probes, interior maps, light channel volumes, population spawners, smart objects |
| Detail | Meshes (instanced, cooked static, bended, rotating, terrain, `worldMeshNode`), advertisements, physical destruction, decals, lights, particles, entities and devices |

Things with no box count **by position** only when they are entities, devices, decals, lights, particles or decorations. The only class seen at 0, 0, 0 with no copies read is `worldInstancedOccluderNode`: those are the things left out today (117 in `exterior_-3_2_0_3`). A box that is not a number, inside out or over 2 km on a side is left out too.

**Proxies by their hide distances** (2026-11-29, a modder's report: many proxy meshes are the world's geometry, so the class alone is too blunt). REDbridge's `sector.nodes` gives each mesh `hide: { near, far }` (0.21.0, released 2026-11-29): `near` is `nearAutoHideDistance`, closer than which the game hides it, `far` is `forcedAutoHideDistance`. Measured on `exterior_-6_4_0_2` (level 2): of 682 `worldCookedGenericProxyMeshNode` entries, 677 have a near distance (median 54 m; the detail's far distance has a median of 98 m, so the two cross over) and 5 have none; all 25 road proxies have 150 m; all 25 entity proxies have 0, since the game swaps an entity and its proxy another way. On `exterior_-22_7_0_0` (level 0) all 3 proxies have one. So:

| Rule | Where |
|---|---|
| A proxy class's mesh with a near distance of 0 is **Detail**: nothing replaces it up close. An entity's proxy stays a Proxy | `roleOf(class, shownNear)`; the cache's third version keeps the flag |
| **Streamed** hides a thing closer than its near distance and farther than its far distance, as well as out of its streaming range: from far the proxies are the world, close up the detail is | the page half's `culling: "streaming"`, `Placement.hide` |
| The picked thing's line says both distances | `webview/sectorViewer.ts` |

With an older REDbridge there are no distances: roles go by class and Streamed by the streaming range, as before. **Unverified:** that the game hides by exactly these two numbers (they are the sector's own fields; not compared with the running game), and what an entity proxy's swap distance is (`entityAttachDistance` is the likely field). O3's drawing switch can use the same numbers.

**Changed from the page above:** Include proxies came forward from O3 as a **Proxies** checkbox in the tab, beside Helpers, since decision 2 keeps proxies out of searches and the matching had to know them already. O3 keeps the drawing switch. **Camera** in Area takes the box round the point the camera orbits, not the camera: a framed view's camera stands far off, often in the air. Area, typed numbers and Camera all set the Volume, so the box is drawn, its handles work, and it selects what is in it as the Volume tool does.

**Measured** (REDbridge 0.19.0, `tools/probes/sector-overlaps/o1-check.mjs`):

| Opened | Before | Now |
|---|---|---|
| `exterior_-11_11_0_1` | Lists `exterior_-6_6_0_1`; the box 1,440 × 1,549 m | 27 layers, `-6_6_0_1` not among them; the footprint 1,215 things, its extent 173 × 160 × 114 m; one thing left out (entry 899, the occluder) |
| `exterior_-22_7_0_0` | 13 to 16 layers; `-21_7_0_0` with 10 things | 4 layers; `-21_7_0_0` with 3 things |

The first search after the update reads every candidate again for the new cache: 47 s on `exterior_-22_7_0_0` (3,105 candidates, most of them quest sectors whose streaming box covers the city), then about 5 s.

## O2: draw only what matched

- A layer that is turned on draws **only its matching things**. A **Full sector** checkbox on its row draws the whole sector, for that row only.
- Off, Ghost and Shown stay as they are.
- The package's loader takes a list of ids per sector (`<sector>#<entry>` or `<sector>#<entry>.<copy>`, the ids selections use). Things not on the list are not exported, so turning a layer on costs only what it draws.
- Selecting, scripts over layers, and Add to Project work on what is drawn, as L2 does now.

### O2 as built

Built 2026-11-29, hand test pending (`docs/testing.md`, Sector overlaps O2).

| Part | Where |
|---|---|
| A sector loaded as a list of its things: `SectorRef.only`, node data entries or `"<entry>.<copy>"`. The rest is neither exported nor sent. Another list for a loaded sector takes it out and reads it again | `packages/world-view/src/host.ts`: `itemsToBatches`'s `only`, `createSectorLoader` |
| Every matching entry of a layer, not only the first 50 kept for Why: `OverlapLayer.entries` | `findOverlaps` |
| The host keeps each layer's entries from the last search and hands them to the loader; a layer with **Full** is loaded whole. A search run again with layers on draws their new matches when it ends | `layerEntries`, `layerDrawn`, `sectorsToDraw` in `src/cr2wEditor.ts` |
| **Full** on a layer's row, shown while the layer is on | `webview/sectorViewer.ts` |
| A script over layers visits a layer's drawn things only (`ctx.nodes()` holds them alone) | `layers[].only` in `src/scriptRunner.ts`, `layerOnly` on the script host |

**Measured** on `exterior_-6_4_0_2` (`tools/probes/sector-overlaps/o2-check.mjs`, REDbridge 0.20.0 code, Helpers and Proxies off): its 114 layers hold 23,818 meshes to export, 146,801 places and 31,044 markers when drawn whole; by their matches, 4,942 meshes, 20,490 places and 2,578 markers. The neighbour `exterior_-5_4_0_2` goes from 330 meshes and 2,976 places to 1 and 1. In every layer the things drawn are exactly its matching entries.

**As it differs from the plan, and what is left:**

- Matching is by node data entry, so an instanced mesh that matches is drawn with all its copies (its box is the group's). `SectorRef.only` already takes one copy; matching copy by copy can use REDbridge 0.21.0's `instanceBounds` later.
- A coarser sector that is also a layer is drawn whole while **Coarser levels** is on.
- A layer's matches are worked out on the game's copy of its sector. When the project has its own copy with entries added or removed, the entry numbers may not line up: use **Full** there. Unverified how often that matters.
- Full is kept per row for as long as the tab is open, not saved.

## O3: proxies as their own layer

- A **Proxies** switch, **Off**, **Ghost** or **Shown**, in the sector view's bar. It covers the opened sector and its layers.
- It shows how many are hidden ("Proxies: 14 off"), so nothing disappears without a word.
- Proxies take no part in overlap matching unless **Include proxies** is ticked in the Overlaps tab.
- A proxy is found by its class: `worldBuildingProxyMeshNode`, `worldGenericProxyMeshNode`, `worldDestructibleProxyMeshNode`, `worldTerrainProxyMeshNode`, and for a cooked node, its inner record's class. A cooked node is never a proxy because it is cooked: some hold detail meshes. Anything not sure is **Unknown**, which shows with Detail and can be switched off on its own.
- **Probe O3** comes first: which proxy classes the game's sectors use, at which levels, and how many cooked inner records are proxies. The list above is from WolvenKit's class names and is **unverified** against the game's sectors. (Done 2027-01-02, below.)

### O3 as built

Built 2027-01-02 on the branch `sector-proxies`, for the release after 0.10.21. PX-1 to PX-6 in [docs/testing.md](../testing.html) passed by EDGEweb's run the same day.

**Probe O3**, over the world index of game 2.5 (every sector, each placed thing by its class):

| Class | Placed |
|---|---|
| `worldCookedGenericProxyMeshNode` | 240,419, of which 2,051 show from 0 m, so they are Detail |
| `worldEntityProxyMeshNode` | 52,669 |
| `worldRoadProxyMeshNode` | 8,507 |
| `worldBuildingProxyMeshNode` | 6,053 |
| `worldTerrainProxyMeshNode` | 5,451 |
| `worldDestructibleEntityProxyMeshNode` | 2,960 |
| `worldDestructibleProxyMeshNode`, `worldInvalidProxyMeshNode`, `worldAreaProxyMeshNode` | 532, 472 and 1 |

The level 0 exteriors alone hold 39,162 of the first and 4,275 of the second, so they are beside the detail a modder works on, not only in the coarse levels.

- The switch is a list in the view's bar after **Streamed**: **Proxies: shown**, **Proxies: ghost**, **Proxies: 3 off**. It is there only when a loaded sector has proxies. **Shown** is what a sector opens with, as before.
- **Ghost** draws them see-through in their own colour. A click goes through a ghost to what is inside or behind it, and takes the ghost only where nothing else is.
- **A selected proxy shows in every setting**, so one picked from the tree, a script or the Overlaps tab is never invisible. So does one that another tool marks, such as with Remove.
- It covers the opened sector, its layers and Coarser levels, and it works together with Streamed.
- A proxy is what the Overlaps tab calls one (`roleOf`): its class, and for a cooked one also that the game hides it up close.

**Changed from the page above:** Unknown has no switch of its own. The placed things with no role are effects, minimap data, audio tags, stickers, boundaries and dynamic events: none of them draws a mesh, and **Markers** hides them already.

## The world index

### What it holds

| Part | Per | Fields |
|---|---|---|
| **Sectors** | Sector | Path, source (base, ep1, later mods and projects), kind, level, grid cell, streaming box, variant count |
| **Things** | Placed thing | Id (`<sector>#<entry>[.<copy>]`), node class, role, resource path (or its hash when unnamed), position, box or none, where the box came from (mesh, group, none, left out), variant range |
| **The grid** | 64 m cell, in the game's X and Y | Which things' boxes reach into the cell, with their Z range |

Coordinates stay in the game's axes (Z up). The viewer converts when it draws. Meshes, textures and the game's file data are never stored: the index is numbers, names and paths.

The format is chosen after probe **W0**, which measures the whole game: how many sectors and things, how long a full read takes, and how big the index is. A JSON file per sector plus the grid, as the overlaps cache keeps today, is the first choice: no native module to ship. SQLite with an R-tree is the second, if W0 shows JSON is too slow to query. Whether VS Code's Node has `node:sqlite` is **unverified**.

### W0 as measured (2026-12-08)

`tools/probes/world-index/w0.mjs` was run on REDbridge 0.23.0 and game 2.5, with a seed of 7. It asked `sector.find` for every sector, then read 610 of them with `sector.nodes` (`bounds: true`, as the index would). The 610 were drawn from each kind and level in proportion, and each group was scaled up to its full count. All 610 read in 64 s, and none failed.

| Group | Sectors | ms each (slowest) | Things each (most) | Things, est. |
|---|---|---|---|---|
| exterior L0 | 7,161 | 124 (1,244) | 588 (4,560) | 4.21 M |
| exterior L1 | 6,662 | 104 (2,033) | 446 (4,660) | 2.97 M |
| navigation L3 | 3,846 | 30 (440) | 4 (8) | 0.02 M |
| quest L0 | 2,789 | 13 (169) | 44 (352) | 0.12 M |
| interior L0 | 1,968 | 89 (611) | 237 (1,575) | 0.47 M |
| exterior L2 | 1,458 | 158 (1,704) | 325 (2,594) | 0.47 M |
| interior L1 | 913 | 82 (452) | 166 (1,050) | 0.15 M |
| the rest (exterior L3 to L6, interior L2 to L4) | 1,546 | 16 to 212 | 20 to 266 | 0.28 M |
| alwaysLoaded L0 | 4 | 2,759 (6,398) | 14,749 (15,114) | 0.06 M |

**The whole game, estimated:**

| Measure | Value |
|---|---|
| Sectors | 26,347, listed by `sector.find` in 2.9 s |
| Named variants | 21,079 |
| Things (node data entries) | 8.75 M |
| Things with each instanced copy counted | 13.3 M |
| Things with a box | 6.2 M |
| Boxes taken as wrong (over 2 km a side) | 144 |
| Reading every sector, one call at a time | about 40 minutes |
| REDbridge's answers, all together | 5.8 GB of JSON |
| The index as the overlaps cache keeps it (v3, one table per sector) | 646 MB |
| The same with a place per copy | 786 MB |
| The grid (64 m cells) | 7.7 M cell entries |

The most common classes in the sample:

| Class | Things |
|---|---|
| `worldCookedStaticMeshNode` | 65,900 |
| `worldStaticMarkerNode` | 40,864 |
| `worldInstancedMeshNode` | 29,775 |
| `worldCookedStaticDecalNode` | 19,446 |
| `worldInstancedDestructibleMeshNode` | 19,003 |
| `worldWaterPatchNode` | 9,642 |
| Collision, acoustic, proxy, foliage, light and entity nodes | about 5,000 each |

**VS Code's Node:** VS Code 1.148 runs Node 24.22.1 (Electron 43.8.10). `node:sqlite` loads there, and an R-tree virtual table can be made (checked with `ELECTRON_RUN_AS_NODE`), so the question above is answered.

**What it means for W1:**
- *N* in the question is "about 40 minutes", and *M* is decided by the format.
- The read is the cost, not the writing. Thirty minutes of it go on exteriors at levels 0 and 1.
- A JSON file per sector, the first choice, would be about 650 MB, and every query would have to load the files a grid cell names. That is too big.
- **Recommendation: SQLite with an R-tree**, built in, so there is no module to ship. It would hold the sectors, the things, and the boxes in the R-tree in place of a grid of our own. The things table keeps class and resource as numbers, with the names listed once.
- The size is unmeasured. W1's first build measures it, together with whether REDbridge keeps its speed over 26,000 calls in one process.
- Markers, collision, acoustic and navigation things could go in without a box. Then the R-tree holds only what Overlaps and Find Every Copy draw on. This is to be decided against `roleOf` when W1 is built.

### W1 as built (2026-12-10 and 11)

**The code:**
- `packages/world-view/src/worldIndex.ts`, exported from the package's host half:
  - `buildWorldIndex`;
  - `worldIndexStatus` (none, partial, complete or stale, with why);
  - `openWorldIndex`, with `findThings` (the things whose box meets a box, by role).
- REDcode's `src/worldIndexCommand.ts`: **REDcode: Build World Index** and **REDcode: Rebuild World Index**.
- The unit check in `scripts/unit.mjs`, with a stand-in REDbridge, and the probe `tools/probes/world-index/w1.mjs`.

**The file:** one SQLite file, `world.sqlite`, in `%LOCALAPPDATA%\Edgemodders\world-index\<build>` (or `EDGEMODDERS_WORLD_INDEX`), through Node's own `node:sqlite`, loaded only when the index is used.

| Table | Holds |
|---|---|
| `meta` | The version, the archives' stamp, the game folder, the REDbridge that read it, when it was completed |
| `sectors` | Path, kind, level, grid cell, variants, replaces, state (unread, read, failed), the count and the run of thing ids, the read's time, the error |
| `names` | Classes and resources, each once |
| `things` | Sector, entry, class, resource, role, flags, position in whole centimetres, and an instanced entry's copies as one blob of centimetres |
| `boxes` | The R-tree: each thing's box, or its position as a point when it counts by where it stands |
| `sector_boxes` | The R-tree of the sectors' streaming boxes |

**Decided while building:**
- **`<build>`** is a hash of the game exe's size and date, not of its folder, so two copies of one game build share one index.
- **Stale** goes by the size and date of every `.archive` in `archive\pc\content` and `archive\pc\ep1`. Building a stale index reads every sector again over what it held.
- **A sector is written in one transaction**, in place of the temporary file and rename above: a cut-off build never leaves half a sector. Failed sectors are tried again on each build.
- **A lock file** (`build.lock`, with the process and the tool) lets one build run at a time, whichever tool runs it. A lock left by a process that has gone is taken over.
- **The R-tree leaves out** things with no box that do not count by where they stand: helpers, such as collision, sound and AI spots, 1.08 M things. They stay in `things` with their position. The rule is O1's for footprints: an entity, decal, light, particle or device counts by its position, a helper does not.
- **No index on `things.sector`:** a sector's things are written in one go, so their ids are one run (checked: 0 of 26,346 sectors otherwise), and `sectors.first` and `last` stand in for it.
- **No index on `things.resource` in the build:** W3's Find Every Copy makes it when first needed (below).
- **The question when first needed** comes with W2, when something uses the index. Until then, the Build command asks it.

**Measured on this PC** (REDbridge 0.23.0, the game as installed on 2026-12-10, into a scratch folder with `w1.mjs --rebuild`):

| Measure | Value |
|---|---|
| Sectors | 26,350; 26,346 read and 4 failed ([REDbridge #30](https://github.com/Edgemodders/REDbridge/issues/30)) |
| Things | 8.28 M: 6.88 M detail, 0.31 M proxy, 1.06 M helper, 0.03 M unknown |
| R-tree rows | 7.2 M |
| Time | 30 min, 68 ms a sector. REDbridge kept its pace: per thousand sectors, 7 to 136 ms, by kind, with no slowing over the build. The probe stayed under 280 MB |
| Size | 913 MB: R-tree 529 MB, things 347 MB (84 MB of it copies), names 29 MB |
| The first layout | 1,186 MB, with both indexes and every point in the R-tree |
| `findThings` over 268 m round `exterior_-22_7_0_0` | 19,182 things from 84 sectors in 89 ms |

**The four failed sectors are read since REDbridge 0.24.0** (released 2026-12-14; REDcode needs it since 0dc378f). A whole build on 0.24.0 the same day (`w1.mjs`, game 2.51) read 26,350 of 26,350 sectors, none failed: 8,287,382 things, 914 MB, in 21 min. Said on REDbridge #30, which can close.

What the REDbridge session found (2026-12-13), when #29 and #30 were built on REDbridge's main:
- `sector.nodes` now reads all four, with warnings. Three leave one device skill-check property empty. One leaves out its occluder copies.
- A scan of all 26,385 sectors dropped nothing else.
- Once a REDbridge with them is released and is REDcode's minimum, a rebuilt index has every sector.
- An index built before then keeps the four out until **Rebuild World Index**.
- Not yet tried with REDcode's build.

**Sector entries are renumbered by game patches** (the same session, against game 2.51's files): `exterior_-22_19_1_0` went from 853 to 895 entries, and only 21 kept their index. The index already goes by the game's build (`world-index\<build>`), so a patch makes a new index rather than one that points at the wrong entries.

### W2 as built (2026-12-15)

**The code:**
- `findOverlaps` in `packages/world-view/src/host.ts` takes `index` (an open `WorldIndex`). When it is complete, the other sectors' things come from one R-tree query over the footprint's extent (`overlapsFromIndex`), grouped by sector, then the same thing-to-thing test as before. The opened sector is still read as it is, so a project's copy stands over the game's. A partial or stale index is not used, and a query of 2 M things or more reads as it goes instead. `OverlapQuery.via` says `"index"` or `"streaming"`.
- `WorldIndex.leftOutIn(sector)`: how many of a sector's things have a box taken as wrong, for a layer's Left out.
- REDcode's Overlaps tab (`sectorOverlaps` in `src/cr2wEditor.ts`) opens the index for each search when it is complete and closes it when the search ends, so a rebuild can always replace its file. Opening it takes about 0.6 s warm, 7.5 s from a cold disk.
- **The question when first needed** (`offerWorldIndex` in `src/worldIndexCommand.ts`): when the index is not complete, the first Overlaps search of a window session asks **Build the world index?** with **Build** and **Not Now**, saying why (none, partial with how many sectors, or another game build). **Build** goes straight into Build World Index without asking again. **Not Now** reads as it goes and asks again in a later session.
- The tab's note and Copy Diagnostics say which way the search went.
- redcode-mcp: `world_index_status`, `world_things` (the things in a box, by role or resource, across every sector) and `sector_overlaps` (the Overlaps tab's list, from the index when complete).

**One rule changed to agree with the index:** a thing with no box counts by its position only when its class does (an entity, decal, light, particle or device), never a helper. That is the rule W1's R-tree was built by. Before, with Helpers on, a helper with no box (a marker, a spot) matched by its position. A box is compared in whole centimetres either way, as the overlap cache keeps it.

**Checked** (`tools/probes/world-index/w2-check.mjs`, REDbridge 0.24.0, the index of 2026-12-14): `exterior_-22_7_0_0`, `exterior_-6_4_0_2` and `exterior_-11_11_0_1`, each with Helpers off, on, and Nearby 5 m. 8 of 9 searches gave the same layers and the same match counts. The ninth differs by one thing in one layer (46 against 47): a pillar whose box ends at 1022.1349 m, which the cache rounds to 1022.13 and the index's 32-bit value to 1022.14. The index found no sector that reading missed on these three. The search took 0.2 to 1.0 s from the index, against 8 to 78 s reading each sector the first time and 0.6 to 3 s once cached. The unit checks compare the two ways on a stand-in REDbridge.

### W3 as built (2026-12-30)

**The code:**

- **`findCopies`** (`packages/world-view/src/copies.ts`) answers by sector: the node data entries that place a file, each with its places (one, or one per copy of an instanced mesh), the role and the count. `own` takes the project's sectors: each is read through REDbridge at that moment and stands in place of the game's, also when it no longer holds the mesh. One that cannot be read is named, and the game's stands. `from` (a thing) or `near` (a place) sorts the sectors nearest first; without them the sector with the most copies comes first.
- **The lookup by file** (`prepareCopies`) is made the first time it is needed, in a thread of its own, so the editor stays usable. It is not made while a build is writing; the search then reads every thing instead, about a second.
- **REDcode: Find Every Copy** (`src/worldCopies.ts`): from the sector view's picked panel, **Every copy** beside a mesh's path in the tree, a `.mesh` in Game Assets or the Project view, and the palette (the mesh in the active tab, or a path typed in). The answer is a picker with a row per sector: its copies, how far, its kind and level, `ep1` for a sector in Phantom Liberty's folder (715 names are in both folders), and whether it is the project's. A pick opens the sector with its copies selected, the camera at the nearest one. More than 6,000 sectors are counted in a last row.
- **An index that is not whole** says so in the list's first row, which builds the rest, and never answers "nothing here". With no index, REDcode says what it is and offers **Build World Index**.
- **redcode-mcp:** `world_copies`.
- **All Copies** on a row of the sector view's list (agreed in [Sector selection](sector-selection.html)) adds everything drawn in the view with that row's mesh. It adds to the selection, so there is nothing to ask about.

**What it does not find:** a mesh inside an entity (a door, a device, a character). A sector places the entity, not its meshes, and the index holds only what sectors place. The message for a mesh with no copies says so.

**Measured** (`tools/probes/world-index/w3-check.mjs`, a copy of the index of 2026-12-14, REDbridge 0.24.0): the lookup takes 9 s to make and 78 MB.

| Mesh | Copies | Sectors | Time |
|---|---|---|---|
| `soda_can_f_trash` | 66,125 | 4,043 | 0.24 s |
| `drink_bottle_e_beer` | 91,887 | 3,711 | 0.20 s |
| `int_ent_industrial_a_wall_mf_h400_l600_b` | 44,188 | 1,193 | 0.09 s |
| `global_ocean_patch`, the most placed file of the game | 479,730 | 3,227 | 0.96 s |

For each, the sectors with the most, the middle and the fewest copies were read through REDbridge: the same entries at the same places, to a centimetre.

### Building it: asked first, with progress

The index is built on the modder's PC, once per game build.

1. **Asked when first needed.** The first time something would use it (the Overlaps tab, an Area search, Find Every Copy), REDcode asks once:

   > **Build the world index?** REDcode reads every sector of the game once (about *N* minutes, about *M* MB on disk) so overlaps and searches answer at once. Without it, Overlaps reads sectors as you go.
   >
   > **Build** · **Not Now**

   *N* and *M* come from W0. **Not Now** keeps today's way for that window and asks again in a later session. The command **REDcode: Build World Index** builds it at any time.
2. **Progress while it runs.** A VS Code notification with a bar and **Cancel**: "World index: 4,210 of 31,000 sectors". The Overlaps tab shows the same state. Building runs in the background; REDcode stays usable, though REDbridge answers one call at a time, so other bridge calls wait between sectors.
3. **Cancel or a crash** keeps every sector already read; the next build goes on from there. Each sector's part is written to a temporary file and renamed, so a cut-off build never leaves a broken file.
4. **Stale.** The index records the game's version and its archives' sizes and dates. When they change (a game update), the index is **Stale**: REDcode says so and asks again. A stale or partial index never answers "nothing here". It says **Partial** or **Stale** with the answer, and Overlaps goes back to reading as it goes.
5. **Rebuild** (the command **REDcode: Rebuild World Index**) starts again from nothing.

The index lives in one folder for every tool, `%LOCALAPPDATA%\Edgemodders\world-index\<game build>`, so EDGEbuilder and the MCP server read the same files as REDcode and nothing is read twice.

### Mods and projects

- The open project's own sectors are read as they are now, at the time of the query, and stand over the game's in the answer. They are never written into the index.
- Sectors from installed mods come later, through REDbridge's `sector.find` `sources: ["mods"]` (REDbridge #23), as a source of their own in the index.

### Queries

One set of functions, in the package and as MCP tools, so REDcode, EDGEbuilder, scripts and assistants get the same answers:

| Function | Answers |
|---|---|
| `findThings({ box, roles, kinds, margin })` | The things in a box, by sector |
| `findOverlaps({ sector, scope, area, margin, helpers, proxies })` | O1's list, from the index when it is complete, else read as it goes |
| `findCopies({ resource, own, from })` | Every placement of a mesh, or another placed file, across the city, with role and sector |
| `indexStatus()` | Complete, Partial (how much) or Stale, and the game build |
| `buildIndex({ onProgress, stopped })` | The build above |

With the index, candidates come from the grid, not from streaming boxes, so a thing that reaches past its own sector's box is found.

## Order

| Stage | Delivers |
|---|---|
| **O0** | The probe above (done 2026-11-26) |
| **O1** | Roles, the footprint, thing-to-thing matching, Nearby, Area, Why and Copy Diagnostics |
| **O2** | Layers draw only their matches; Full sector per row; the loader's id list |
| **O3** | Probe O3, then the Proxies switch and Include proxies (built 2027-01-02, above; PX-1 to PX-6 passed the same day) |
| **W0** | The measurement probe: the whole game's sectors and things, time and size (done 2026-12-08, above) |
| **W1** | The index: the build, the question, progress, Cancel, Stale, the shared folder (built 2026-12-11; hand test WI1 to WI7 passed 2026-12-14 by EDGEweb's script; the question moved to W2) |
| **W2** | Overlaps and Area from the index; `findThings`; the MCP tools (built 2026-12-15, above; hand test WQ1 to WQ5) |
| **W3** | Find Every Copy of a mesh (the picked panel and the tree's mesh path), over the city (built 2026-12-30, above) |

O1 and O2 come first, since they fix a released feature (Sector layers, 0.10.17). They come before sector materials M2 in REDcode's order.

## Requests to others

- **REDbridge:** read the copies of every node kind that keeps its places in a buffer, starting with `worldInstancedOccluderNode`, so no box is worked out at the origin; a box per instanced copy; and a field saying where each box came from (the mesh, the group, none). Filed as [REDbridge #25](https://github.com/Edgemodders/REDbridge/issues/25) on 2026-11-26. REDcode does not wait on it. In REDbridge 0.21.0 (2026-11-29). **REDcode's origin rule was dropped on 2026-12-05**, when `redcode.minBridgeVersion` went to 0.23.0. Checked by `o1-check.mjs` on REDbridge 0.23.0: `exterior_-11_11_0_1` has 0 things left out and does not list `exterior_-6_6_0_1`, with Helpers off (30 sectors) or on (39). The 27 and 34 of 2026-11-26 were on REDbridge 0.19.0, before hide distances changed which things are proxies.
- **EDGEbuilder** (on [#11](https://github.com/Edgemodders/EDGEbuilder/issues/11)): its world map over this index (W2's calls and the shared folder), and assemblies from REDcode's selection, which keep each thing's id and transform.

## Tests

From the modder's list, with what this page changes:

1. **The example:** with `exterior_-11_11_0_1` open, `exterior_-6_6_0_1` is not listed. Copy Diagnostics names the opened sector's occluder under Left out (the other sector's, no longer listed, is not named).
2. **Two groups far apart:** things at x 0 to 10 and x 1000 to 1010 in the opened sector; a thing at x 500 to 510 elsewhere does not match.
3. **A long thing over a boundary:** a bridge or road from a neighbour that reaches into the opened sector matches, and Why names both things.
4. **Height:** things straight above or below each other with Z ranges apart do not match.
5. **Helpers:** an occluder, a collision node or an area makes no match until Helpers is ticked.
6. **Area:** a drawn volume and the same min and max typed give the same list.
7. **Draw only matches:** a layer turned on draws only its matches; Full sector on one row leaves the other rows drawing only theirs.
8. **Proxies:** Off hides them and says how many; Ghost and Shown bring them back without reading again; a cooked node's detail meshes stay.
9. **The index:** the question comes once; the bar moves and Cancel stops it; the next build goes on from there; a second query of the same place gives the same list as one without the index; a changed game marks it Stale.
10. **The tools agree:** the same box gives the same things to REDcode, the MCP tools and EDGEbuilder.
11. **Nothing else changed:** Frame All, selection, Volume, materials, coarser levels and a whole-sector layer work as before.

## Decisions

All five agreed by the owner on 2026-11-26, as recommended.

1. **Helpers out by default.** Occluders, collision, acoustics, navigation, crowd and light volumes take no part in matching unless Helpers is ticked. *Recommended.* This replaces L1's decision 1 (the box around the sector's things).
2. **Proxies by default.** Off in searches and in layers. In the opened sector, Shown, as it is now, since that is the file being edited and hiding part of it would surprise. The switch turns them off there too. *Recommended.* The other choice is Off everywhere, the modder's own preference.
3. **Layers draw only their matches by default**, with Full sector per row. *Recommended*, as the modder asks.
4. **The index's folder is shared** by every tool, under `%LOCALAPPDATA%\Edgemodders\world-index`. *Recommended.* The other choice is REDcode's own storage, with EDGEbuilder building its own.
5. **When to ask about the index:** the first time something would use it, not when REDcode starts. *Recommended.*
