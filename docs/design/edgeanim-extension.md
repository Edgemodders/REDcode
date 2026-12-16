---
title: EDGEanim, an extension of its own
---

# EDGEanim, an extension of its own

Agreed 2026-12-15 (the owner, with all six [recommendations](#decisions)). Nothing here is built. Work starts after REDcode 0.10.19 is out and RC25 and RC26 are finished.

Asked by the owner on 2026-12-15: the animator is an important tool of the platform, and it should be easier to see and to reach. Today it lives inside REDcode. A modder finds it only by opening an `.anims` file or by running a command, so nobody comes across it by browsing.

**The proposal:** the animator moves out of REDcode into its own VS Code extension, EDGEanim, with its own store page, icon, sidebar and version. REDcode keeps a simple clip player. The two tabs work as a pair.

The animator's features are described in [Animation Timeline](animation-timeline.html), [Animation Editor](animation-editor.html) and [Animation Tools](animation-tools.html). This page only moves them.

## Why it can move

Read from the code on 2026-12-15:

| Part | Size | How tied to REDcode |
|---|---|---|
| The engine, `packages/anim-core` | about 4,000 lines | Already separate. The in-game pack and redcode-mcp use it too |
| The page: 3D view, timeline, Edit tab | about 6,900 lines | One way in, `mountAnimations(container, source)`. Outside `anim-core` it uses three small shared files: the 3D stage, the viewer controls and the material shader |
| The VS Code side | about 1,900 lines, and 22 message handlers in `src/cr2wEditor.ts` | Most handlers go to one object, `animMaker`. The rest need REDbridge, the file's path and the body meshes |

A made clip keeps its steps in its own record and has its own undo, so editing does not depend on REDcode's file editor.

## What a modder sees

**The EDGEanim icon** in the activity bar, with two views:

| View | Holds |
|---|---|
| **Start** | New from Words, New from a Game Clip, New from a GLB, Find Workspots, and the wiki |
| **My Clips** | The open project's made clips. Each has its exit clip and its loop or hold under it, and says when it has changes not applied |

My Clips' right-click menu has what the animator already does: open, Make Exit Clip, Add to Library, Edit in Blender, Show Tree, and Pack and Play.

**The EDGEanim tab** is today's animation view, whole: the 3D view with bodies, root motion and light, the Timeline, the Edit, Bones and Make tabs, Eyes and Shot, props, synced sets and workspots.

**In REDcode**, an `.anims` file still opens, with two views: the Tree, and a simple player (a clip list, a body, root motion, play and speed). The player has an **Open in EDGEanim** button.

## The two tabs as a pair

The owner's idea, 2026-12-15: the buttons open the other tab, and a modder may keep the tree on one monitor and the clip on the other. It follows the sector editor's **To Tab**.

| From | Button | Opens |
|---|---|---|
| EDGEanim's tab | **Tree** | The file in REDcode's own editor, on its Tree, beside this tab |
| REDcode's tab | **Open in EDGEanim** | The same file in EDGEanim, on the clip selected in the tree |

REDcode's tab is a normal editor, so saving, undo and moving it into its own window work as they do for any file.

**They follow each other.** A clip picked in EDGEanim is selected in the tree. A clip picked in the tree plays in EDGEanim. Only a pick of another clip is passed on, so moving around inside one clip's tree leaves the 3D view alone, as in the sector editor.

**Unsaved changes.** Apply rewrites the `.anims` file, so it must not run over edits waiting in the tree:
- When the tree has unsaved edits, Apply first asks: **Save Them**, **Discard Them** or **Cancel**.
- After an Apply, the tree reads the file again and stays on the same clip.
- When the tree is saved, EDGEanim reads the file again. Saving a made clip's file from the tree changes the game file but not the clip's steps, so EDGEanim says the next Apply will write over it.

## What moves, and what stays

| Moves to EDGEanim | Stays in REDcode |
|---|---|
| The Timeline, Edit, Bones and Make tabs, Eyes, Shot and props | The Tree and Properties for `.anims` and `.workspot` |
| Synced sets and workspots ([decision 3](#decisions)) | The simple player |
| Exit clips, hand poses, copy and paste across clips | The Lip Sync tab, with its links each way ([decision 6](#decisions)) |
| Generate from Words, Add a Clip from GLB, Replace a Game Clip, Find Workspots | REDbridge, the project, packing, Pack and Play, Edit in Blender and the keys, which EDGEanim uses through REDcode's API |

Nothing changes for:
- **The in-game pack** (`packs/edgeanim`). It reads the open project from REDcode's state file, as today.
- **redcode-mcp.** Its `anim_*` tools work on `anim-core` and the project's files.
- **Clips already made.** Their records and files stay where they are, and changes not applied yet are kept in the record.

## How it is put together

| Piece | Where | What |
|---|---|---|
| `packages/anim-view` (new) | This repo | The page, and the code that reads `.anims`, sets and workspots through REDbridge. Both extensions use it. REDcode leaves the editing parts out, which the page already allows |
| `extensions/edgeanim` (new) | This repo ([decision 2](#decisions)) | The tab, the sidebar, the commands and the making of clips |
| `extensions/redcode` | This repo | The player over `anim-view`, the buttons, and the API below |

- **REDcode comes with it.** EDGEanim names REDcode in `extensionDependencies`, so VS Code installs REDcode with it and starts it first. One REDbridge serves both, the one REDcode runs.
- **The tab is a custom editor** for `*.anims` and `*.workspot`, offered under Open With. VS Code then brings it back after a window reload. It is a read-only editor for VS Code, since Apply does the writing and the animator has its own undo.
- **The API key** for making a clip from words comes from REDcode's shared keys. EDGEanim asks once, in its own name.

**REDcode's API** stays version 1. What exists and what is added:

| Call | State |
|---|---|
| `bridge`, `keys`, `project`, `pack`, `packAndPlay`, `importFile`, `editInBlender`, `openLipSync` | There today, used as they are |
| `openFile(target, node)` | There today. It needs a way to ask for the Tree and not the player |
| `openAnimation`, `generateAnimation` | Keep their shape and pass the work to EDGEanim. EDGEdirector calls `openAnimation`, and needs no change. Without EDGEanim, `openAnimation` opens the player, and `generateAnimation` answers that EDGEanim is needed |
| A selection event, for a file open in REDcode | **New** |
| A call that settles a file's unsaved edits (asks, then answers whether to go on) and one that reads it again | **New** |

**Commands.** The three Animation commands and Find Workspots become EDGEanim's. REDcode keeps the old ids hidden and passes them on, so key bindings still work.

## For people who have REDcode now

REDcode 0.10.18 already has the timeline, so an update must not seem to take it away.

- Both are released on the same day, EDGEanim first.
- When someone opens a made clip in the new REDcode without EDGEanim, REDcode says: "The animator is now its own extension, EDGEanim. Your clips are unchanged." with **Install EDGEanim**.
- The changelog, the store page and the wiki say the same.

## Names and stores

| | |
|---|---|
| Extension id | `edgemodders.edgeanim`. Free on Open VSX on 2026-12-15. The VS Code Marketplace is not checked, and it refuses names by its own rules, as it did for `redcode` |
| Display name | EDGEanim for Cyberpunk 2077 |
| Release tag | `edgeanim-vscode-v<version>`. The in-game pack already uses `edgeanim-v<version>` |
| Release workflow | A new choice, **EDGEanim extension**, beside **EDGEanim**, which is the pack |
| Nexus | Page 40375 is the pack's. Whether the extension goes there too is left for later |
| Store text | Names no AI service: "you enter a description and an AI service turns it into an animation". The wiki gives the details |

EDGEkit builds in the EDGE extensions, so it needs a request to include this one.

## Stages

| Stage | Delivers | The modder sees |
|---|---|---|
| **X1** | `packages/anim-view`, taken out of REDcode | Nothing new: REDcode works as before |
| **X2** | The EDGEanim extension: its tab, Start, My Clips and commands | EDGEanim beside REDcode, both complete |
| **X3** | The pair: following each other, and unsaved changes | The tree and the clip in two tabs |
| **X4** | REDcode keeps only the player, and passes the old calls on | The animator in one place |
| **X5** | Store page, icon, README, changelog, release choice, wiki pages, the EDGEkit request, the dashboard | EDGEanim on the stores |

Every stage leaves both extensions working, so the work can stop between any two. REDcode loses nothing until X4.

X1 to X4 are about 2 to 4 hours of this session's time, an estimate from the code read above. The tests come on top.

## Tests

By script (EDGEweb's session), on a copy of PhoneProbe:

| # | Checks |
|---|---|
| EA1 | With both installed: the icon, Start, and My Clips listing the project's clips with their exits and holds |
| EA2 | Open a made clip: timeline, a move, Apply, Undo, Redo, and the same set file as REDcode writes today |
| EA3 | Make Exit Clip, Add a Clip from GLB, Replace a Game Clip, Find Workspots and a workspot played through |
| EA4 | The pair: a pick in each tab followed by the other, and each tab moved to its own window |
| EA5 | Unsaved edits in the tree, then Apply: Save Them, Discard Them and Cancel each do what they say |
| EA6 | A window reload brings back both tabs on their file |
| EA7 | REDcode without EDGEanim: the player, the message for a made clip, and the hidden command ids |
| EA8 | EDGEdirector's `openAnimation` call |

By the owner:

| # | Checks |
|---|---|
| EA9 | Look: is EDGEanim easy to find, and does the sidebar lead where you would start? |
| EA10 | A normal piece of work on the phone clip in EDGEanim, the tree on the second monitor |
| EA11 | One clip played in the game through the pack |

## Not in this plan

- **Play in Game from the tab.** Pack and Play swaps the clip into the running game, but the clip is started from the pack's window. Starting it from the tab needs a request to the pack, as Try in Game has for spoken lines. It is a good next step after X5.
- **A repo of its own.** See decision 2.

## Decisions

All six agreed by the owner on 2026-12-15, as recommended.

| # | Question | Recommendation |
|---|---|---|
| 1 | What opens when a modder clicks an `.anims` file in REDcode? | REDcode's player for the game's clips, and EDGEanim for clips made in the project, when it is installed. REDcode's rule is that every file can be looked at without another tool |
| 2 | Does EDGEanim get its own repo? | Not now. `anim-core`, the pack and REDcode's player would each have to be published to be shared. A repo of its own can come later |
| 3 | Do synced sets and workspots move? | Yes. They are about how people perform together, which is the animator's work. REDcode's Tree still shows a `.workspot`, and its player still plays each clip |
| 4 | The name in the stores | EDGEanim for Cyberpunk 2077, as REDcode's name is made |
| 5 | When | Start after REDcode 0.10.19 is out and RC25 and RC26 are finished, so those tests end on the code they began on. Release with the REDcode version after it |
| 6 | Does Lip Sync move too? | Not now. It works on voices and lines as much as on clips, and it keeps its links both ways. Look at it again once EDGEanim has settled |
