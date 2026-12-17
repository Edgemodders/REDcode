---
title: Sector Tools
---

# REDcode and Sector Tools

Draft 0.3, 2026-11-20; **agreed 2026-11-25** (the three decisions below). **Sector Tools** shows the sector renderer in the game, finds sectors and nodes, and flies a free camera to a node, with an **Edit** switch as EDGEbuilder has. The owner asked for it on 2026-11-20.

- **Draft 0.1:** REDcode drafted it first, as an app pack of REDcode's own.
- **To EDGEbuilder:** the same day the owner agreed it fits better with EDGEbuilder. It went to EDGEbuilder's session in [EDGEbuilder #9](https://github.com/Edgemodders/EDGEbuilder/issues/9).
- **Inside EDGEbuilder's World tab:** EDGEbuilder's answer, agreed with the owner the same day ([its comment](https://github.com/Edgemodders/EDGEbuilder/issues/9#issuecomment-7041693362)), puts Sector Tools inside EDGEbuilder, not in a pack of its own, so there is one camera and one Edit switch:
  - **World > Sectors** finds sectors, beside **World > Nearby**.
  - A **Sector** drawer holds the nodes, and the 3D view later.
  - One **Picked in the world** panel shows what is picked.
  - Remove Doors stays the separate pack for players.
- **EDGEbuilder's stages:** S1 sectors without 3D, S2 the 3D view on REDcode's drawing package, S3 the previews.

This page is REDcode's half: what REDcode gives Sector Tools, and the link between REDcode and the game. It comes right after REDcode's [Sector view](sector-view.html). The owner said the parts may change after user testing.

## The principle

REDcode views and edits every game file sensibly by itself, and the specialised tools add their deeper editors when they are present (the owner, 2026-11-20). A modder often browses game files to see what they are before deciding on deeper changes. Without REDcode's own views, they would need every tool and a lot of tool hopping just to see a file's structure or render. The audio player is the example: it plays a sound while the modder hunts for an asset, without the full EDGEwave editor.

So REDcode keeps its read-only 3D sector mode for any sector. EDGEbuilder's Sector Tools in the game (its World tab), and EDGEbuilder for VS Code's world map and sector view, are the deeper tools beside it.

## What REDcode gives Sector Tools

| Part | What | Where |
|---|---|---|
| **The drawing package** | The host half and the page half, as agreed with EDGEbuilder in [#8](https://github.com/Edgemodders/EDGEbuilder/issues/8). The page half has no VS Code parts: it takes the GLBs as bytes or URLs it is given, so it runs in a REDnode overlay page as in a webview. The host half takes any `Bridge` with `request`, so REDnode's shared `kernel.bridge()` serves it in the game | `@edgemodders/world-view`, built with the sector view |
| **Open in REDcode, from the game** | The `redcode` REDnode package gets an `openSector({ sector, entry })` function (called `reveal` in drafts; EDGEbuilder named it `openSector` in #9, and it is one function with Sector layers' L4). The REDcode window holding the open project shows the sector in its sector mode at that node, with **Add to Project** offered when the sector is not in the project | `rednode/redcode/service.mjs`, and a watched request file in each window (decision 1) |
| **Show in Game** | REDcode's sector mode gets **Show in Game** on a node (a button, and the context menu), which calls Sector Tools' `focus`. As nodes are picked in REDcode, it sends `select` | `src/sectorView.ts` |
| **Live previews** | When the project's copy of a game sector is saved, REDcode works out the changed nodes against the game's own sector (moved, removed, added) and sends them to Sector Tools' `preview`. **Pack and Play** then makes them real | `src/sectorView.ts`, with the CR2W editor's save |
| **A warning for replaced sectors** | A project that replaces a game sector can break EDGEbuilder's ArchiveXL node deletions on that sector (each checks `expectedNodes`), and two mods replacing one sector clash. REDcode says so when a game sector is added to a project, naming EDGEbuilder's scenes that edit it if its service can tell | Add to Project, and the sector mode's title |
| **Offering EDGEbuilder** | Once, when a sector opens in the sector mode and EDGEbuilder is not in the game: a link to its Nexus page, or **Install with EDGEdeck** when EDGEdeck is there. Never installed without asking | `src/sectorView.ts` |

## The calls

Agreed in EDGEbuilder #9 on 2026-11-20: EDGEbuilder proposed the shape, and REDcode confirmed it with three points ([REDcode's comment](https://github.com/Edgemodders/EDGEbuilder/issues/9#issuecomment-7042638612)). `sector` is the game path, and `entry` the node data index, as in the drawing package's ids (`<sector>#<entry>`).

The first four are `@tool` functions on EDGEbuilder's service (`edgebuilder/service.mjs`). REDcode calls them through REDnode's MCP server, with its port and token, as Pack and Play calls `archives_reload`; they are listed there as `edgebuilder__select` and so on.

| Call | Does | Answers |
|---|---|---|
| `select({ sector, entry })` | Opens the Sector drawer on that sector with the node selected, and outlines it when streamed in | `{ selected: true, streamed }` |
| `focus({ sector, entry })` | As `select`, then flies the camera there and turns Edit on | `{ focused: true, streamed }`, or `{ focused: false, why }` (no game loaded), which REDcode shows as it is |
| `preview({ sector, nodes: [{ entry, action: "move" \| "remove" \| "add", mesh?, position?, orientation?, scale? }] })` (EDGEbuilder's S3) | Shows REDcode's edits: a removed node hidden, a moved node hidden with a stand-in mesh at its new place, an added mesh spawned. The place is in the node data's own form and the game's axes (Z up), as REDcode reads it from the sector: `position` [x, y, z], `orientation` the quaternion [i, j, k, r], `scale` [x, y, z]. `move` and `add` carry all three. `mesh` is a game path, left out for a move that keeps its mesh. Entry numbers are the project copy's, so an added node's is past the game's count | `{ shown, refused: [{ entry, why }] }`. A mesh only in the project is refused until it is packed into the game ("... is not in the game yet: Pack and Play first"), and REDcode then offers Pack and Play |
| `clearPreviews({ sector? })` (S3) | Takes them away, for one sector or all | `{ cleared }` |
| `scenesEditing(sector)` | The scenes (Library, the open project, This PC) whose world edits name that sector, for REDcode's warning | `[{ name, file, place, removals }]` |
| `openSector({ sector, entry })`, the other way | On REDcode's `redcode` REDnode package (0.4.0): the REDcode window holding the project shows the sector at the node | Through a request file to the right window (decision 1) |

When REDnode or EDGEbuilder is not running, REDcode's Show in Game says so and offers **Run Game**, and nothing else changes.

## Steps

| Step | What | Waits on |
|---|---|---|
| **L1 Show in Game and Open in REDcode** (built 2026-11-25, hand test pending) | `openSector` in the `redcode` package and its request file; Show in Game and `select` in the sector mode; the pack offer | REDcode's sector view; EDGEbuilder's S1 (`select`, `focus`, `scenesEditing`) |
| **L2 Live previews and the warning** | The changed nodes on save, sent to `preview`; the replaced-sector warning | L1; EDGEbuilder's S3 (`preview`, `clearPreviews`) |

Each step with a hand test in the game, together with EDGEbuilder's matching step.

## L1 as built (2026-11-25)

- **Open in REDcode from the game:** the package's `openSector`, built as Sector layers' L4 ([L4 as built](sector-layers.html#l4-as-built-2026-11-25)).
- **Show in Game** (`src/sectorGame.ts`): a button on the line under the sector view for the picked thing, and a button on each selected row (a screen with a play mark), for any thing with a sector and an entry, a layer's too. It calls `edgebuilder__focus` with `{ sector, entry }` through REDnode's MCP server (`callRednodeTool` in `src/hotSwap.ts`, beside Pack and Play's `archives_reload`), and says what came back: the camera there (and "not streamed in yet" when EDGEbuilder says so), EDGEbuilder's own why, or what is missing (REDnode not running, with **Run Game**; the MCP server switched off; EDGEbuilder not in the game, with **Get EDGEbuilder**).
- **`select` as things are picked:** each pick, 0.4 s after it settles, goes to `edgebuilder__select`, quietly: nothing is shown when it fails, and after a failure no pick is sent for 30 seconds (60 when REDnode's settings say its MCP server cannot be reached).
- **The offer** (decision 3): when a sector opens and the game folder's REDnode has no `apps\edgebuilder`, once: EDGEbuilder's Nexus page (**Get EDGEbuilder**). Global state `redcode.edgebuilderOffered`; not shown when the game has no REDnode.
- **Not built:** the context menu (the sector view has none yet; the buttons are the way in), **Install with EDGEdeck** (EDGEdeck's API has no install from Nexus), and the warning and live previews (L2).

**The owner's notes from the hand test (2026-12-01, H1 to H7 passed):**

- **The cursor while looking:** the right button turned the camera but left the cursor free, so it wandered out of the window onto the desktop. Fixed the same day: the look takes the pointer lock (`page.ts` in `@edgemodders/world-view`); whether VS Code's webview grants it is unverified, and without it the look works as before.
- **Show in Game's camera:** EDGEbuilder's `focus` leaves a fixed camera near the thing; with EDGEbuilder's own free camera turned on, the camera can move. Whether `focus` should land in the free camera is EDGEbuilder's to say: asked in its repo.
- **V's view in the sector view** (asked, not designed): a button that puts the sector view's camera where V's camera is and looking the same way. The `redcode` package's `place` gives V's place and facing today (no pitch, no eye height); the first person camera's own place is TL9's question in `animation-timeline.md`.
- **A look at one thing** (asked, not designed): an eye button on each row of the Selections list that shows that thing alone in a large 3D popup, with a switch for its materials. Today **View in 3D** (until 2026-12-17 **Open Mesh**) opens the mesh in its own tab, on the thing's appearance.

## Old sector copies

Asked by the owner on 2026-12-16 and built the same day, after Show in Game landed on a fence instead of a neon sign. Hand test passed the same evening (the owner, `docs/testing.md`, H11 to H15).

**What happened.** The game update of 2026-12-08 rebuilt `exterior_-6_4_0_2` with the same 3,648 things, 127 of them under another entry number. The project had a copy from 4 December. REDcode showed the game's sector, where the sign is #3600. EDGEbuilder reads the copy the game loads, the project's, where #3600 is a fence and the sign #3589.

**It hides things too** (found the same evening: the sign was "not streamed in" with V 88 m away, where it shows from 285 m). A sector's entries past the first 3,510 are **variants**, ranges the game switches on and off, mostly for quests. `variantIndices` in the sector says where each range starts; the block file `blocks\all.streamingblock` says which range is which variant and whether it is on. The update moved the ranges and changed both files. With the old sector under the new block file, the sign's range 5 falls under `q307_final_scene`, off, where the game's own has it in range 7, `default`, on. All 61 things of that range are hidden. So an old copy is a fault in the mod, not only a wrong number in REDcode.

**Finding an old copy.** Edits change things or take them out, but never put the rest in another order. So the same things in another order means another build. REDcode compares each sector in the open project with the game's through `sector.nodes` (half a second to two seconds each), once per version of the file and of the game (`src/sectorCopies.ts`).

**Saying so.** A notice when the project opens, with **Review and Update...** and **Not Now** (no more notices for that copy and that game version). **REDcode: Check Sector Copies** looks again at any time.

**Updating, only when the modder confirms.** The full comparison leaves out what the cook writes for itself (a pointer in `patchedNode`, and the order inside cooked nodes), so it shows real differences:

| The copy holds | The question says |
|---|---|
| Nothing the game's sector lacks | Nothing of yours is lost: **Update** |
| Things that differ | How many and of which kinds, that they can be the modder's edits or the update's own changes, and whether the file was ever saved since it was put there: **Update Anyway** or **Show Differences** |

The old copy always goes to the project's `.redcode/backup/sectors` first. A mod already in the game keeps the old copy there until it is packed again, which the message says.

**Numbers between copies.** Show in Game, the picks sent to EDGEbuilder and Open Sector Here now translate an entry's number to the copy the project has, by what the thing is and where it stands.

**Not covered:**

- A copy from another build whose order did not change. It cannot be told from the modder's edits.
- Carrying the modder's edits over to the new sector. That needs the sector as it was when it was copied: REDcode would keep it when a sector is added to a project, and could then also tell every old copy for certain. A next step, if wanted.
- A sector replaced by another installed mod, not by the open project: EDGEbuilder reads that one, and REDcode does not know of it.

## Decisions for the owner

**Decided by the owner on 2026-11-25:** 1 as (a), already the way since Sector layers' L4 (`openSector` writes `open-request.json` beside `project.json`, [Sector layers](sector-layers.html)), with (b) only to bring VS Code to the front if a link proves possible; **2 (a)**, a warning the modder can dismiss, never a block; **3 (a)**, offered once, not again after it is dismissed. EDGEbuilder's S1 shipped in EDGEbuilder 0.13.2 on 2026-11-23 (passed in the game, 11 steps; told to REDcode on 2026-11-25, #9 not yet updated): World > Nearby and World > Sectors, the Sector drawer, Picked in the world, and `select(sector, entry)`, `focus(sector, entry)` and `scenesEditing(sector)` in its `edgebuilder/service.mjs` (each also taking `{ sector, entry }`; `focus` with no game loaded answers `{ focused: false, why }`). Its Bake tab already warns when the project replaces a sector the open scene removes from; REDcode's warning (2) is the same warning on REDcode's side. So REDcode's L1 waits on nothing; EDGEbuilder adds its Open in REDcode buttons once the `redcode` package ships `openSector` (Sector layers' L4), told the package version then. S2 and S3 come after EDGEbuilder's G0, G1 and B4-4.

1. **How the game reaches REDcode.**
   - **(a)** The `redcode` service writes the request to a file for the window holding that project, which that REDcode window watches. This builds on #32's file of every window's project.
   - **(b)** The app opens a `vscode://edgemodders.redcode-cyberpunk/reveal?...` link, which VS Code routes to REDcode and which brings VS Code to the front. Whether a REDnode app may open a link is unverified, and with two windows open VS Code chooses one.

   Proposal: (a), with (b) only to bring VS Code to the front, if EDGEbuilder's probe shows a link can be opened.
2. **The replaced-sector warning:** when a game sector is added to a project, and in the sector mode's title. Proposal: as said, as a warning the modder can dismiss, not a block.
3. **Offering EDGEbuilder** from REDcode once, when a sector opens and EDGEbuilder is not in the game. Proposal: as said.

## Not in REDcode

- The Sector Tools app, its camera and its Edit switch: EDGEbuilder's ([#9](https://github.com/Edgemodders/EDGEbuilder/issues/9)).
- Editing nodes in a 3D view: the CR2W editor's tree edits a sector, and EDGEbuilder places and removes things.
- The world map: EDGEbuilder for VS Code's E1.
