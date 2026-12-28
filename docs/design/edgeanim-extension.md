---
title: EDGEanim, an extension of its own
---

# EDGEanim, an extension of its own

Draft 2 of 2026-12-16, agreed by the owner on 2026-12-18 with all five recommendations, and moved ahead of the pair mode's last stage: another modder had not known that REDcode has an animation tool at all. **E1 and E2 are built** (2026-12-18), with the views changed after the owner's first look ([as built](#as-built-2026-12-18)); the test is not run.

**The proposal:** a small VS Code extension, EDGEanim, with its own icon, Desk, Project, Library and Game Animations views, and store page. The animation editor stays in REDcode, unchanged. EDGEanim's views start the work and open that editor.

**Why:** the owner asked on 2026-12-15 for the animator to be easier to see and reach. Today a modder finds it only by opening an `.anims` file or running a command. The main need is a clear place to make a new animation from a description.

**What changed from draft 1** (agreed 2026-12-15): draft 1 moved the whole animator out of REDcode, and left REDcode a simple player. The owner asked on 2026-12-16 whether the editor had to move at all. It does not: the icon, the views and the store page need none of its code. So about 8,000 lines stay where they are and keep the tests they have passed.

The editor's features are described in [Animation Timeline](animation-timeline.html), [Animation Editor](animation-editor.html) and [Animation Tools](animation-tools.html).

## What a modder sees

The first animation takes four steps: click the EDGEanim icon, describe the animation, press **Make**, and edit the clip in the tab that opens.

### Desk

The Desk is where work starts and where it continues.

**New animation**, at the top:

| Field | Choices |
|---|---|
| **Describe it** | A text box, such as "leans on a counter and waves someone over" |
| **For** | Man, Woman, V (man) or V (woman). It remembers the last one |
| **Length** | 5 seconds to begin with |
| **More** | In place, upper body only, the model, and the clip's name |
| **Make** | Makes the clip in the open project and opens it in the animation editor |
| **Or start from** | **A GLB File** or **A Game Clip** (opens the Game Animations view) |

Two things can be missing the first time. The Desk then shows the button that fixes it, in place of **Make**:

| Missing | Button |
|---|---|
| An open project | **New Project** and **Open Project**, both REDcode's |
| The Uthana key | **Add Key**. It is saved in REDcode's shared keys, and the Desk asks once whether EDGEanim may use it |

**On the Desk**, below: the clip open in the animation editor, or the last one that was.
- Its name, who it is for and its length.
- Whether it has changes not applied yet.
- Its exit clip, when it has one.
- Buttons: **Edit** (back to its tab), **Edit in Blender**, **Add to Library** and **Pack and Play**.

Apply, Undo, Exit Clip and the rest of the editing stay in the editor, so nothing has two homes.

### Project

The clips made in the open project, newest first. Each has its exit clip under it, and a mark when it has changes not applied. A click opens the clip in the editor. The right-click menu has Edit in Blender, Add to Library, Show in REDcode's Project view, and Reveal in File Explorer.

### Library

The animations in the shared EDGE Library, by its folders. **Add to Project** puts one in the open project as a made clip, and a click on that clip then opens it in the editor. REDcode's own Library view still lists them too: each tool keeps its own view of the one Library.

### Game Animations

A search box over the game's own clips by words, as the timeline has today, with the person's rig chosen in **For**. Each result has:

| Button | Does |
|---|---|
| **Play** | Opens the game's clip in the animation editor, read-only |
| **New Clip from This** | Makes a new clip in the project with the game's clip on its timeline, ready to change |

The first search asks to read the game's clip names, which takes about two minutes, once per game update. The timeline's search uses the same list, so it is read once for both.

Browsing the game's files by folder stays in REDcode's Game Assets.

## What stays in REDcode

Everything it has today:
- The animation view for `.anims` and `.workspot`, with the Timeline, Edit, Bones and Make tabs, Eyes, Shot, props, sets and workspots.
- The commands for making clips, and Find Workspots.
- Lip Sync.
- The making itself, the shared keys, packing, and Edit in Blender.

So a modder with only REDcode has the whole animator, as in 0.10.18 and 0.10.19. EDGEanim adds the icon, the four views and the workspace.

The in-game pack (`packs/edgeanim`), redcode-mcp's `anim_*` tools, and EDGEdirector's calls are not touched.

## How it is put together

| Piece | Where | What |
|---|---|---|
| `extensions/edgeanim` (new) | This repo | The icon, the four views, and the messages to REDcode |
| `packages/anim-core` | This repo, as it is | EDGEanim bundles its readers for made clips and their records |
| `src/library.ts` | `extensions/redcode`, as it is | EDGEanim bundles it for the Library view, as redcode-mcp does |
| `extensions/redcode` | This repo | Three additions to its API, below |

- **REDcode comes with it.** EDGEanim names REDcode in `extensionDependencies`, so VS Code installs REDcode with it and starts it first. One REDbridge serves both.
- **Each feature asks whether REDcode has it.** With an older REDcode, the Desk says which version is needed, with a button to update.

| REDcode's API | State |
|---|---|
| `generateAnimation` (makes a clip from words, asks about the key, opens the clip) | There today |
| `openAnimation`, `project`, `onDidChangeProject`, `keys`, `packAndPlay`, `editInBlender`, `revealInProject` | There today |
| A search over the game's clips, with the question before the first read | **New call** over the code the timeline uses |
| Making a clip from a GLB or from a game clip | **New call** over the code the Make panel and Make for V use |
| An event for the clip shown in the animation view, and for one that was applied | **New** |

## Tools over REDcode's editors

EDGEanim is the first tool that is only views and a workspace on top of one of REDcode's editors. The owner (2026-12-16) expects later tools to do the same, or to add their own parts to REDcode's base editors. There are four ways a file type can be covered:

| Way | Example |
|---|---|
| REDcode's own view or editor | Every file type. The mesh view, the audio player, the tree |
| A tool adds views and a workspace over REDcode's editor | EDGEanim over the animation view |
| A tool adds its own parts inside REDcode's editor | EDGEbuilder's scenes in the [sector view](sector-plugins.html) (agreed, not built) |
| A tool has its own editor | EDGEmat's setup editor |

What guides the choice:
- **REDcode always has a view into a file type,** simple or advanced, with no other tool installed.
- **A modder installs only what they use.** A tool that is not installed costs nothing and leaves no dead buttons in REDcode.
- **One extension that does everything has its problems, and so does a tool for every feature.** A tool earns its own extension when it has a place to start, work that goes on over days, and people who would want it without the rest, or the rest without it.
- **The lines may move with use.** Keeping the editor's code in one place, reached by calls, makes a later move cheaper in either direction.

## Names and stores

| | |
|---|---|
| Extension id | `edgemodders.edgeanim`. Free on Open VSX on 2026-12-15. The VS Code Marketplace is not checked, and it refuses names by its own rules, as it did for `redcode` |
| Display name | EDGEanim for Cyberpunk 2077 |
| Release tag | `edgeanim-vscode-v<version>`. The in-game pack already uses `edgeanim-v<version>` |
| Release workflow | A new choice, **EDGEanim extension**, beside **EDGEanim**, which is the pack |
| Nexus | Page [41800](https://www.nexusmods.com/cyberpunk2077/mods/41800), made by the owner on 2026-12-20, with nothing about money on it. The in-game pack has no page and gets none |
| Store text | Names no AI service: "you enter a description and an AI service turns it into an animation". The wiki gives the details |

EDGEkit builds in the EDGE extensions, so it needs a request to include this one.

## Stages

| Stage | Delivers | The modder sees |
|---|---|---|
| **E1** | The extension with Desk and Project, and REDcode's event for the open clip | Icon, describe, Make, edit; and made clips one click away |
| **E2** | Library and Game Animations, and REDcode's two new calls | Every way to start: words, a GLB, the Library, the game |
| **E3** | Store page, icon, README, changelog, release choice, wiki pages, the EDGEkit request, the dashboard | EDGEanim on the stores |

### As built (2026-12-18)

E1 was built first as a Desk form and a Project list. The owner looked at it the same day and asked for the views every EDGE tool has, so it was built again, and it now covers E2 as well. The views above describe the plan; this is what is there:

| View | What it holds |
|---|---|
| **Create** | **New**: a figure standing still, for the body and length picked, opens in the animation editor to pose and animate. Or from words: **Describe it**, **More**, and **Make** with its price. Without a key it shows **Add Key** there. New needs no key and no project |
| **Desk** | What is being worked on, outside any mod, kept across restarts. Everything made or imported lands here and opens. On a row: **Add to Project**, **Add to Library**, **Remove** (to the Recycle Bin). On the view: **Import a GLB**. The Desk keeps its copy after Add to Project, as the other tools' Desks do |
| **Project** | The open mod's animations, the last changed first, an exit clip under its clip, the two of a pair named, and a dot on one with changes not applied. On a row: **Add to Library** |
| **Library** | The EDGE Library's animations, in the modder's folders. A click watches one. On a row: **Add to Project** and **Edit on the Desk** |
| **Animations** | Only the game's own `.anims` files (14,016), by folder, with a filter. A click opens one in the editor. On a row: **Edit a Copy on the Desk**, for the bodies REDcode can make clips for (an average man or woman, and V) |

- **A pair goes together:** Add to Project on one of two people takes the other, and their pair.
- **The Desk is a project folder of its own,** `%LOCALAPPDATA%\EDGEanim\desk`, so a clip there is the same files as in a mod. REDcode's editor now edits a made clip in any project folder (`REDcodeApi.editsAnyClip`), and what is made in its view lands beside it. Make for Game, which writes a mod's script, still asks for the pair to be in the open project.
- **It needs the REDcode after 0.10.19** for that. With an older one, Create says so.
- **Nothing else was added to REDcode.** The making, copying and Library code is `anim-core` and `library.ts`, bundled. The planned search over clip names is not here: the timeline's search has it, and Animations filters by file name.

| Commands | |
|---|---|
| **EDGEanim: New Animation** | Shows Create |
| **EDGEanim: New Animation from Scratch** | Asks for the body, and opens the figure |
| **EDGEanim: Import a GLB**, **Open an Animation**, **Filter** | As in the views |

`npm run edgeanim:package` writes `dist/edgeanim-<version>.vsix`. The launch config **Run REDcode and EDGEanim** runs both from the checkout. Checks: `npm test` in `extensions/edgeanim` (14), and `node scripts/desk-check.mjs` (18) over REDbridge and the game.

REDcode keeps working as it does today after every stage. E1 and E2 are about two hours of this session's time, an estimate. The tests come on top.

It is released with the REDcode version after 0.10.19, which has the new calls.

### E3 as built (2026-12-20)

- **The release workflow** has the choice **EDGEanim extension** (`npm run release:edgeanim-vscode`, with `:nexus` for the Nexus page too): the Marketplace, Open VSX and a GitHub release, tag `edgeanim-vscode-v<version>`, for Windows x64 as REDcode is. It stops when the REDcode that EDGEanim needs (`Needs` in `src/redcode.ts`) is not released yet.
- **The Nexus page's** text, pictures and brand images are in `extensions/edgeanim/nexus`. `tools/nexus-words.mjs --edgeanim` checks the text; its README says which parts of the editor never go in a picture.
- **The wiki page** is a draft on EDGEweb's branch `redcode-wiki-next`, for the release.
- **EDGEkit** is asked to build it in, once it is released.

## Tests

By script (EDGEweb's session), on a copy of PhoneProbe. Making from words costs credit, so the script uses the GLB and game clip starts, and stops before **Make** on words:

| # | Checks |
|---|---|
| EA1 | The icon and the four views. With no project and no key, the Desk shows the buttons that fix it |
| EA2 | New Clip from This, and A GLB File: each makes a clip, opens it in the editor, and shows it on the Desk and in Project |
| EA3 | A change in the timeline shows as not applied on the Desk and in Project, and goes after Apply |
| EA4 | Add to Library from the Desk, then Add to Project in another project |
| EA5 | Game Animations: the first read and its Cancel, a search, Play |
| EA6 | REDcode without EDGEanim: the animation view as in 0.10.19, and no trace of EDGEanim |
| EA7 | EDGEanim with REDcode 0.10.19: it says which version it needs |

By the owner:

| # | Checks |
|---|---|
| EA8 | From the icon, make one animation from words and change it, with no help from the docs. Look: does the Desk lead where you would start? |
| EA9 | Pack and Play from the Desk, and the clip played in the game through the pack |

## The app for the game, offered (as built, 2026-12-27)

The owner's ask: EDGEanim notices that REDnode has no EDGEanim app, and installs it. After REDcode has started, once a window, it looks for `red4ext/plugins/REDnode/apps/edgeanim` in REDcode's game folder. With REDnode there and the app not, a notification offers **Install**, **What Is It?** and **Don't Ask Again** (kept for every window); **EDGEanim: Install or Update the App for the Game** does the same at any time. Without REDnode it says nothing by itself.

| Choice | Why |
|---|---|
| Fetched from the app's GitHub release, not shipped in the extension | The extension's zip is on Nexus Mods, and the app stays off it for good |
| Copied straight into REDnode's apps folder | REDnode takes a new app there while the game runs, and REDcode's and EDGEfx's own apps go there the same way. With EDGEdeck there, it goes through EDGEdeck instead (below) |
| Only when nothing is there | A file there may be a hard link into EDGEdeck's library, and writing over it would change the library's copy |

### Updates, and EDGEdeck (the owner's yes, 2026-12-28)

| Setup | Install or Update |
|---|---|
| EDGEdeck with `installRelease` (the version after 0.37.1), deploying to the same game folder | The zip goes into EDGEdeck's library as a GitHub release, on in place of the older version, and `deployMod` deploys that one mod. A hand copy that is in the way goes to EDGEdeck's `backup` folder |
| The game is running | EDGEdeck asks to close it. Left at that, the app waits in EDGEdeck for the next Deploy, EDGEanim says so and does not offer it again |
| The modder switched the app off in EDGEdeck | No offer |
| No such EDGEdeck, and the app was copied in | Each file is written beside the old one and then takes its place; one that cannot be written puts the old ones back. A file only the old version had stays |
| No such EDGEdeck, and the files are links (a mod manager's) | Nothing is written. EDGEanim says to update it in that manager and opens the release's page |

An update is offered once a window at most, and GitHub is asked at most once a day. **Not This Version** is kept for every window.

## Not in this plan

- **The tree and the clip in two tabs,** for two monitors (the owner's idea, 2026-12-15). It only needs REDcode's own editor, as the sector view's **To Tab** does, so it can be built there on its own.
- **Play in Game from the Desk.** Pack and Play swaps the clip into the running game, but the clip is started from the pack's window. Starting it from the Desk needs a request to the pack, as Try in Game has for spoken lines. It is a good next step after E3.

## Decisions

The owner agreed on 2026-12-16 to the small extension, the four views and the editor staying in REDcode. These are the details to check while reading:

| # | Question | Recommendation |
|---|---|---|
| 1 | Does REDcode's Make panel stay, now that the Desk has one too? | Yes. It works on the open clip (make it again, replace it), and REDcode alone must be able to make a clip |
| 2 | Does Game Animations also browse by folder? | Yes since 2026-12-18, the owner's choice. It was: no. REDcode's Game Assets does, and EDGEdirector's Animations view too. EDGEanim's is for finding a clip to start from |
| 3 | What does the Desk show when nothing is open? | Only **New animation**, so a newcomer sees one thing to do |
| 4 | Do Find Workspots and Make for V get a place in the views? | Not at first. They stay commands in REDcode. Look again after E2 |
| 5 | Does EDGEanim get its own repo? | Not now. It shares `anim-core` with REDcode, the pack and redcode-mcp, which would all have to be published first |
