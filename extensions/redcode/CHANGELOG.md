# Changelog

What changed in each REDcode release. The release notes on GitHub, the stores and Nexus Mods come from these sections; changes are grouped as **New**, **Changed**, **Fixed** and **Other**, and older sections keep the form they had.

## Unreleased

**New**

- **New perks** in the game's own perk trees: **New Perk** in Perk Trees, then click an empty place. It works like any of the game's perks, with your name, icon, needs and levels, and your mod's script can ask how often it was bought. Its points are not lost: a reset gives them back, and so does a later version of your mod without the perk. Players need TweakXL, redscript and Codeware.
- **Music for the main menu** in the Startup Editor: an MP3, a WAV or the menu video's own sound, cut on its wave and joined softly where it repeats. Your mod is then packed as a REDmod.
- **Try in Game** in the Theme Editor puts a theme's versions into the game; after its next start a click on a version changes the menus and the HUD of the running game at once, and **Game's Own** brings the game's colors back. **Stop Trying** takes them out again. Needs REDnode on your PC; the players of your theme need nothing. Only the colors switch: the red pictures, the background, the fonts and the city on the map stay as they were when the game started.

## 0.10.21 (2027-01-02)

Four editors of a new kind: your own ads for the city's billboards, the colors and fonts of the game's menus and HUD, what plays before the main menu, and the game's perk trees. Beside them, every copy of a mesh in the whole city, animations watched from up to four sides at once, and a memory-saving REDbridge. Needs REDbridge 0.26.0, which REDcode offers to download.

<!-- nexus
New: Ad Editor: make ads for the city's billboards, with pictures, video, text and moves on a timeline
New: Theme Editor: change the colors, fonts and pause background of the game's menus and HUD
New: Startup Editor: skip the intro, add your own videos and cards, and put a video behind the main menu
New: Perk Trees: move, rewire and change the game's perks, or draw a whole perk screen of your own
New: Find Every Copy lists every place in the city where a mesh stands, nearest first
New: Two or four views at once on an animation, and bone positions to copy, paste and hold in place
New: Every side bar view has Search and Filter, and the 3D views have a panel that folds away
New: Colour only shows a model's textures with no light on them
Changed: REDbridge frees its memory, about 1 GB, when nothing uses it, and starts again by itself
Fixed: A game docked in a tab always fits, and goes back to where it was when you undock it
Fixed: Undo, Ctrl+S and the keys work where you expect them in the animation view
Needs: REDbridge 0.26.0, which REDcode offers to download
-->

**New**

- **Two or four views at once** in the animation view: pick **2 Views** or **4 Views** above it, and in each extra view Orbit, Eyes, Action, or a flat Front, Side or Top. They all show the same moment, changes not applied yet included. You pose and key in the main view, the one with the yellow border; **Swap** makes another view the main one. REDcode remembers the layout.
- **The panel beside a 3D view is a drawer**: the small arrow on its divider, **P**, or a drag to the edge hides it, and the view takes its space. A narrow strip with the tab names stays at the edge; a click on a name opens the panel there. In the animation, mesh and sector views, each remembering its own.
- **Positions in numbers** in the animation view: click a bone and its box shows where it is, in metres from the spot on the floor where the animation's person starts. **Copy Position** copies it from any bone. On a hand, a foot, the hips or another bone that can move, type a number or use **Paste Position** to put it on the very same spot at any time, or in another animation, and drag it from there. If an arm or a leg is too short to reach, it says by how much. Click a chest, a shoulder or a face and it copies the very spot of skin you clicked: a hand pasted there lies flat on it, and a fist touches it with its knuckles.
- In a pair, click the other person to read and copy the position of their bones, such as the chest a punch should land on. A position copied in one person's tab lands on the same spot in the other's.
- **Hold Here** keeps a hand or a foot on its spot while the body moves, such as a finger on a button or a planted foot. Drag its clip on the timeline to hold it longer. Moving the hips afterwards leaves a held or pasted hand where it is.
- **Auto Key**, beside **Key View** in Eyes: letting go of a drag, or resting the wheel, keys the look at the time marker by itself.
- **H** hides and shows the timeline's tracks.
- In EDGEkit, a book at the top of REDcode's side bar opens REDcode's wiki front page (EDGEkit's next release; VS Code itself does not offer that place).
- Game Assets' **Search...** puts its hits in the view itself as you type: the files with every word in their path as a folder tree, and the clothing items by in-game name or TweakDB id, each with its meshes under it. They stay until **Clear the Search**, and the tree's own actions work on them.
- **Filter...** in the LocKeys view narrows the search's hits by the LocKey, the secondary key or the text, and the Library view has a **Filter...** that keeps its folders.
- VS Code's own chat (1.101 or later, with its AI features on) sees REDcode's tools with no click: REDcode registers its MCP server with the editor's own MCP support at start. **Connect an Assistant (MCP)...** says so when it does, and is still how Claude Code or any other assistant gets them.
- Tools can put their own actions on a model's parts in REDcode's 3D view: right-click a part of a model another EDGE tool opened, such as an EDGEfab prop, and a small menu at the cursor names the part's material and offers that tool's actions, such as Use a Game Material. For tool makers: `openModel`'s new `partActions` and the `onPartAction` event tell the tool which part was clicked and where (https://github.com/Edgemodders/REDcode/issues/57).
- A tool can show its own work on a model it opened in REDcode's 3D view, such as EDGEfab matching a prop's parts to game materials: a tab beside **Submeshes** with a bar, buttons and a row per part (waiting, working, done), each part changing colour in place as it is done, with the camera left where you put it. The part being worked on has a pulsing outline, pointing at a row outlines its part, and **Before** and **After** switch between the model's own materials and the new ones. For tool makers: `setModelMaterials`, `setModelSection`, `updateModelRow` and the `onModelEvent` event (https://github.com/Edgemodders/REDcode/issues/62, https://github.com/Edgemodders/REDcode/issues/63).
- Select a part in the 3D view by clicking it on the model or its row in **Submeshes**: it stays marked in both, outlined along its own edges and fainter behind other parts, and in the rows of a tool that shows its work there, until you select another, click beside the model or press Esc. A double click on a row brings the camera to its part. The arrow keys move the selection and Space shows or hides it. Submeshes has **Select All** and **De-select All** to show and hide every part (https://github.com/Edgemodders/REDcode/issues/64).
- Each view has a named command in the Command Palette that works from anywhere: **Filter Game Assets...**, **Search Game Files...**, **Filter the Project...**, **Filter TweakDB...**, **Search LocKeys...**, **Filter LocKeys...** and **Filter the Library...**.
- **An open mesh follows its file**: when another tool or program changes a `.mesh` you have open, such as EDGEmat adding an appearance, its tab reads the file again by itself. The 3D view shows the new look with the camera, the light and the hidden parts where you left them. A mesh with changes you have not saved is left alone.
- A model another EDGE tool opened in REDcode's 3D view, such as an EDGEfab prop, keeps its tab when the window reloads: the same place, name, camera and hidden parts ([#66](https://github.com/Edgemodders/REDcode/issues/66)).
- **Colour only** in the 3D view of a mesh or a model, beside the light controls: the colours exactly as the textures have them, with no light, shine, shadow or glow, to compare with another picture ([#56](https://github.com/Edgemodders/REDcode/issues/56)).
- **Pack and Play works with REDnode's MCP server off** (REDnode 0.101.0 or later): the first swap of each game session asks in the game (press **F10** there and choose **Allow**), and later ones go straight in. The sector view's **Show in Game** works the same way. An older REDnode still needs its MCP server on.
- **A made line gets its voice for the game by itself** in the Lip Sync tab: **Add to Project** and **Try in Game** make the `.wem` from the take, through EDGEwave 0.5.0 or later and your own Wwise 2023.1.14, so you no longer pick one. Without them, the message says what is missing, and you can still pick a `.wem` ([#51](https://github.com/Edgemodders/REDcode/issues/51)).
- **Lips made from the voice itself** in the Lip Sync tab: every line has a **Lips** row, and **Voice** makes them from the sound alone, brows included, to compare with the ones from the letters or with the game's own. **Add to Project** writes the ones shown, and **Update Line** changes a line already in the project. It runs on your own PC, free and with no account, in Docker Desktop on an NVIDIA RTX graphics card; the first use asks before a download of about 10 GB ([#51](https://github.com/Edgemodders/REDcode/issues/51)).
- The Lip Sync tab shows when it is busy: a line moves under its header while something is being read, made or tried, and the long wait before the first lips from a voice has a notification with a moving bar.
- **Change a made line's lips by hand** in the Lip Sync tab: press **Edit**, drag along a lane to mark a stretch, and make it stronger or weaker, earlier or later, or smoother; or drag one curve up or down. Each change is listed and can be taken off again, and the lips as they were made stay underneath ([#51](https://github.com/Edgemodders/REDcode/issues/51)).
- A model another EDGE tool opened can move in REDcode's 3D view as it will in the game, once that tool offers it (EDGEfab's Add Motion): a part, or the whole model, spins, swings, bobs or slides. **Pause** above the view stops it where it is, such as to click a part, and **Play** goes on ([#68](https://github.com/Edgemodders/REDcode/issues/68)).
- For tool makers: `pack` takes options, to pack any project, with other projects' files added into the same mod, into a folder of your own (https://github.com/Edgemodders/REDcode/issues/67).
- **Find Every Copy**: where a mesh stands in the whole city. Pick a thing in the sector view, or a mesh in Game Assets, in your project or in a file's tree, and REDcode lists every sector that places it, nearest first, with the number of copies in each; a pick opens the sector with them selected. Your project's own sectors count as you have them now. It uses the world index, which REDcode offers to build once.
- **Other tools in the sector view**: a tool that supports it draws its own things over a sector you open in 3D, such as a quest's places and areas or a scene's marks and camera shots. A **Tools** tab lists them to show, hide and fly to, and a click on one tells the tool. Nothing of it is written to the sector. For tool makers: `sectorView` in the API ([#35](https://github.com/Edgemodders/REDcode/issues/35)).
- A tool in the sector view can draw its own meshes too, such as a scene's props standing in the street, see-through, hide or light up the sector's own things while it works, and select things there. What it draws is selected, framed and boxed with the rest. For tool makers: `sectorView`'s `mesh` items, `nodes`, `selection`, `select`, `showSectors` and `open({ position })` in the API ([#35](https://github.com/Edgemodders/REDcode/issues/35)).
- A tool's things in the sector view can be dragged where they should go: pick one and **Move**, **Turn** or **Scale** it by its handles, several at once if you like, Ctrl for even steps and Esc to put it back. A tool can also ask you to click a place in the street, such as where somebody should stand. For tool makers: `handles`, `onDidMoveItems` and `pickPlace` in the API ([#35](https://github.com/Edgemodders/REDcode/issues/35)).
- A tool in the sector view can have its own buttons, on the bar and on the thing you picked, and its own list in the **Tools** tab, where a click on a row selects that thing in the street. It can also show a material on every copy of a mesh, such as a bench you are repainting, before anything is packed. The view says which part of a mesh you clicked and the material it wears. For tool makers: `setActions`, `setSection` and `meshes` in the API ([#35](https://github.com/Edgemodders/REDcode/issues/35)).
- **An assistant can show you a place in the sector view**: ask one that has REDcode's tools where something stands, or where it would put it, and it draws marks, boxes and areas over the sector, or lights up the things it means. They are listed under **Assistant** in the **Tools** tab, with **Take Away**; nothing is written ([#35](https://github.com/Edgemodders/REDcode/issues/35)). For tool makers: `problems`, what of an overlay is not in the view (https://edgemodders.github.io/REDcode/api.html#your-things-in-the-sector-view).
- **All Copies** on a row of the sector view's list selects everything drawn there with the same mesh.
- **Perk Trees** (the TweakDB view's menu, or **Open Perk Trees** in the Command Palette): the game's six perk screens, Body to Relic, drawn as the game draws them from your own copy of it. Click a perk to read what it does at each level, what it needs and what it opens, and go to its TweakDB record. **Locked**, **Ready** and **Bought** show how a tree looks at each point. With a project open, change the trees: drag a perk to another place or onto another perk, drag a line from one to the perk that should need it, and give each its own name, icon, tier, texts and up to three levels, which do what another of the game's perks does or change V's stats by numbers of your own. **Apply** writes it into your project, with a small script that puts older saves right; players need TweakXL and redscript.
- **Perk screens of your own** in Perk Trees: **New Screen...** starts an empty one or a copy of one of the game's trees. Put perks anywhere, link them, and the game's own circuits fit themselves between them, turned and lengthened as needed; **Next Circuit** and **Turn** pick others. Give the screen its title, colors, texts and points of its own, or let it spend the game's. **Apply** makes it work in the game: a button on the Character screen, or one line in your mod's script, opens it, and a save keeps what is bought. Players need redscript and Codeware, and TweakXL for what the perks do.
- **Startup Editor** (**Open Startup Editor** in the Command Palette): choose what plays before the main menu. Skip the game's logos, its warning and its trailer, each by itself, and add your team's own videos, notices and cards anywhere between them. A video is an MP4, which **Apply** makes into the game's kind with the free RAD Video Tools on your PC, or a finished `.bk2`. A card is made as an ad is: pictures, texts and colors on a timeline, with moves. Give the main menu a video of your own too, and watch it loop behind the game's real menu as you set its strength; players need redscript for that part. Hide the menu's red panel and the game's logo, or put pictures of your own in their place, moved by dragging. **Apply** writes it into your project, and **Back to the Game's** takes it out again.
- **Ad Editor** (**Open Ad Editor** in the Command Palette): make your own ads for the city's billboards and screens, from pictures, videos, texts in the game's fonts, boxes and gradients. A video is an MP4, which plays in the editor and which **Apply** makes into the game's kind with the free RAD Video Tools on your PC, or a finished `.bk2`; on a billboard it has no sound. Draw one shape and REDcode lays out the other eight; change any of them by hand. Make it move on a timeline like EDGEanim's: layers slide, grow, turn, slant, fade, change color, wipe in and out, glitch, blur or catch a passing light, each move blends into the next, and the end leads back to the start. With **Record** on, drag a layer in the picture and the move is made. Your ad joins the game's own in the districts you pick, takes the place of ads you choose, or both. Or give it one screen for itself: pick a screen near V in the running game, or click one in a sector's 3D view and press **Show My Ad**. **Apply** writes it into your project, **Take Out** removes it again. Players need TweakXL, and ArchiveXL for a screen of its own. All the game's own ads are there to look at too, playing, in every shape they have, and **Edit a Copy** makes one of them yours to change: its pictures, texts and moves become layers and clips, in every shape with that shape's own timing. In your own ads a shape follows the first one, or gets **Own Time**.
- **Theme Editor** (**Open Theme Editor** in the Command Palette): the colors of the game's menus and HUD. Pick six main colors and the rest of the game's list follows them, or change any color by itself, glow included. Start from a ready set or from a picture of yours. The game's Escape menu, HUD, inventory, cyberware, character and map screens show it as you go, and a click on a piece picks its color. The red band behind the Escape and main menus, the new game cards, the death screen, the city on the world map and the screens with colors of their own (perks, backpack, journal, breach, tooltips and more) follow along; item rarities, damage and enemies keep the game's. Its second part is the background behind the inventory, cyberware, character and the other pause screens. Make a gradient of two to five colors by dragging it on the preview, or use a picture of your own, moved, sized, darker or blurred. The game's faint lines can stay on top, in your colors. **Apply** writes it into the project, the perk screen's own copy included, and **Back to the Game's** takes it out. The third part is the fonts: put a .ttf or .otf font of yours, or one that Windows has installed, in the place of any of the game's six, make its text larger or smaller, and see it on every screen of the preview. It says which languages the font lacks letters for.
- **Versions of a theme** in the Theme Editor: **Keep** keeps the colors as they are now as a version with a name, up to eight of them, and a click on one brings it back.
- **Stop REDbridge** in the Command Palette frees the memory REDbridge holds, about 1 GB in each editor window and assistant: every REDcode window and REDcode's MCP server that is not using its REDbridge ends it, one with game files open or in the middle of something keeps it, and each starts it again by itself when it needs it. The message says what was freed, and which ones belong to other tools or older versions and did not answer.
- **Open In...** on a file in Game Assets: the EDGE tools that open its type, such as EDGEanim for `.anims`, and REDcode last. A click opens REDcode's own view, as before. It shows once a tool says which types it opens ([docs](https://edgemodders.github.io/REDcode/api.html#opening-game-files-in-your-tool)).

**Changed**

- REDbridge, which holds about 1 GB of memory in each window, ends by itself after 30 minutes without use and starts again at the next thing that needs it, which then takes about 7 seconds longer. A game or project file open in the CR2W editor keeps it running.
- With several editor windows open, only the one in front starts its REDbridge. The others start theirs when you go to them or something needs it, and an update of REDbridge in one window no longer starts it in all of them at once.
- A new Look or Follow Head clip on the Camera track eases in and out by itself, half a second each way. Drag the eases, or delete them for a hard cut.
- The animation view uses one word for each thing: an **animation** is the whole thing you open and save, a **clip** is a piece on one of its tracks. The **Clip** tab is now **Make**, **Exit Clip** is **Exit Animation**, and what was "as made" is **unedited**. The commands are **Add an Animation from GLB** and **Replace a Game Animation**. Your files are the same.
- The timeline's **Add** dropdown is in two groups, **Pose** and **Add a clip from**, names the track a blend goes on, and says so when a blend had to go on another track.
- **Ctrl+S** on an animation applies the changes waiting on its timeline and in its Edit tab, as **Apply** does. Undo takes them back.
- **Pack and Play** and **Pack and Install** ask when an animation in the project has changes not applied yet, since the game gets it as last applied: **Apply First**, or **Pack Without Them**.
- A timeline track's right-click menu keeps its Add entries together: **Add Blend Here** is now beside **Add Look Here** and **Add Follow Head Here**.
- The 3D view's Submeshes list leaves out the start all the material names share, so a narrow panel still tells the parts apart; the tooltip has the whole name.
- In the 3D view's Submeshes list only the checkbox shows and hides a part; a click on the rest of the row selects it.
- The magnifier on Game Assets and LocKeys is filled in while a search is on, as the funnel is for a filter.
- The funnel on a side bar view is filled in while its filter is on, and the view's title says `search` or `filter` beside it where there is room.
- A folder you fold while a filter or a search is on stays folded as you type on, and after you clear it.
- A view shows one Clear button at a time: **Clear the Filter** while a filter is on, then **Clear the Search**. To clear only the search, use **Clear the Game Assets Search** or **Clear the LocKeys Search** in the Command Palette.
- The wiki's books open their page in the editor's integrated browser, in a tab with its own way out to your browser. An editor without one uses the simple browser tab as before. The book on an animation opens EDGEanim's new section of the wiki.
- Every side bar view searches and filters the same way: **Search...** decides what is in the view, **Filter...** narrows whatever it shows, the whole list or the search's hits, by every word you type. The filter stays on until **Clear the Filter**.
- The line above a view shows the search and the filter at once, such as `Search: "jacket" (42 found) · Filter: "leather"`, and an empty list says which of the two emptied it.
- The Search and Filter boxes open on the words you typed last, so you can change them, and an empty box clears.
- The view's own buttons are no longer in the Command Palette; the named commands above take their place.
- **Connect an Assistant (MCP)...** has a **Connect** row for each assistant found on your PC, and says how each is connected now: Claude Code and Codex, through their own commands, and Claude Desktop, Gemini CLI, Cursor, Windsurf and OpenCode, by an entry in their own settings file. REDcode keeps a copy of that file first and leaves every other entry as it is. When the EDGE plugin for Claude Code already brings REDcode's tools, it adds nothing beside it. When both are there, every tool runs twice: it says so and gives you the line that removes REDcode's own entry.
- Connect an Assistant's last entry is **Reveal the server file**, as in the other EDGE tools.
- A button reached with the keyboard shows a cyan ring, so it no longer looks switched on (the EDGE tools' shared button file).

**Fixed**

- In the sector view, a mesh that two sectors use could miss some of its copies when both came at the same moment, until the view was opened again.
- In a narrow panel, the sector view's **Overlaps** tab shows each sector's name again: its controls go to a second line, and the area's numbers fit on two.
- **Undock puts the game back where it was**: a borderless game that already ran when you docked it stayed where the tab had been, partly off its screen.
- **A size picked in the game's tab always fits**: the game could end up a little smaller than the size you picked, or cut and stretched, until you clicked it. The tab now lets the game go for the change and takes it back once it has the new size, about two seconds. It also says so when you make the tab smaller than the game.
- **Try in Game** notices when REDnode's speaking slots are no longer whole in the game folder, for example after the game was installed again or cleaned: it names the missing file and offers **Install Slots** again. It used to say that no scene took the line ([#51](https://github.com/Edgemodders/REDcode/issues/51)).
- **Build World Index** and **Rebuild World Index** run again while the last build's message is still unanswered.
- A click in the 3D view goes through a part that shows nothing at that spot, such as an invisible part in front of a patch of graffiti or the gap in a fence, and picks what you see behind it (https://github.com/Edgemodders/REDcode/issues/65).
- A hand moved to the front of its own body, such as onto the chest, keeps its elbow out to the side. The elbow stayed behind, so the forearm came in through the back. A hand move made earlier changes only when you drag that hand again.
- **Revert** in the animation view's Edit tab, and every other change made there, can be taken back with the timeline's Undo (Ctrl+Z), also for changes left waiting from an earlier day.
- In the animation view, Ctrl+Z, **H**, **Esc** and the other keys work right after you used a button, a track's checkbox or the time slider, with no click on the timeline first.
- Ctrl+Z in a text box, such as a name or a filter, takes back what you typed there.
- **Apply**, Undo, Redo and a save from Blender ask before they rebuild an animation whose tree you changed and saved: the rebuild makes the file new from the animation's steps, and those changes were lost without a word.
- **Apply** says why when it can't run, such as with changes in the tree not saved yet.
- Ctrl+Z on the timeline or in the 3D view no longer takes back your last edit in the tree as well.
- One Ctrl+Z takes back a value set with Enter in a file's tree. It took two, and the first seemed to do nothing.
- Ctrl+S applies the timeline's changes also after an edit in the tree was undone. It took a second Ctrl+S.
- The animation view shows the whole head of a new or newly opened animation, and no longer says to turn on Root motion on a new figure that stands still.
- A file that is already open comes forward where it is. Opening it from another place, or from another EDGE tool, could open a second tab of it in another pane.
- A model's 3D view is made again when an older copy of its file is put in its place, such as one from a backup.
- The size in a file's header follows a save, **Apply** and **Undo**.
- Moving a hand that a hold of the **Pair** tab has on the other person says so. It added a clip that changed nothing, and said the hand had moved.
- The tabs beside a 3D view go on a second row when they do not fit; the last one was cut off.
- A sector's 3D view keeps the width you gave the panel beside it, as the mesh and animation views do.
- One arm no longer snaps when another arm's clip blends out while its own is still playing. An animation already applied gets this the next time you press **Apply** on it.
- A pose, a drag or a pasted clip goes above the clip that covers that arm or leg, where it shows, and never on the Camera track.
- **Key View** on a Look that is still easing in or out starts from the look you see.
- An animation with changes not applied yet no longer opens with a yellow square on its left foot. The Edit tab marks a bone in the view once you choose one.
- Timeline changes not applied yet keep playing after a save with Ctrl+S, or when an animation's tab opens again. The view could go back to the applied animation, such as a camera that no longer followed its Camera track, while the timeline said it was playing the changes.
- A pair or animation record whose own name points outside the project can no longer make REDcode write or delete there: names come from the file names, and every copy checks it stays inside the project (reported by a modder for EDGEanim; the shared code is REDcode's too).
- Refresh, or REDbridge coming back, reads again a filter or a search that could not read while REDbridge was down.
- A folder you opened in Game Assets, TweakDB or the Library is open again after **Clear the Filter** or **Clear the Search**, where it came back shut; the folders a filter opened by itself go back to how you had them.

## 0.10.20 (2026-12-20)

The game in an editor tab, and two people in one animation: put a second person beside the first, hold them together, film it with the Action Camera, and write it for the game with a script your mod calls. Needs REDbridge 0.24.0, as 0.10.19 does. EDGEanim for VS Code, a place of its own for animations, is released beside it.

<!-- nexus
New: Run Game in Tab: the game in an editor tab beside your files, with a key to get your mouse back
New: Two people in one animation: place them, hold hands and shoulders together, both on one timeline
New: Make for Game writes a pair as files your mod plays with one call, for each body build
New: The Action Camera: film a move from outside V's eyes, in the editor and in the game
New: Pose by clicking any part of the body, and bodies have heads now
New: Edit a Copy on any game animation, and clips for the big man
Changed: The Library is right under Project in the sidebar, above Game Assets
Fixed: Undo after a save from Blender brings the earlier version back
Fixed: Installing REDbridge again while it is in use no longer damages it
-->

**New**
- **Run Game in Tab**: the game in an editor tab, beside your files. It starts the game in a window that fits the tab, or takes the one that runs; click it to play, and Ctrl+Alt+Backspace gives the mouse and keyboard back to VS Code. With REDnode, a **Size** list changes the game's size while it runs. Undock lets the game go on as an ordinary window, and your own window mode and size come back afterwards. Windows only. Other extensions can open it through REDcode's API (`gameTab`).
- The Action Camera: the animation view's Shot lane is now a camera for the game. It glides out of V's eyes before its first key and back after its last, with the glide times set in the timeline's bar, and the **Action** view plays it as the game will. Apply keeps it in the clip's record, in the game's axes, and **Make for Game** puts the one on V's clip into the pair's script.
- Two people in the animation view: on a made clip, the new **Pair** tab's Add a Person puts a second person beside the first, standing still with a new clip to edit or with another made clip of the project. Both play on one clock, and their tracks show together on the timeline. Drag them into place over the floor, turn them, or type the distance, side and facing. The pair is kept in the project, beside its two clips. **Make for Game** writes it as files a mod plays, with a script that starts it with one call; nothing of the game is replaced, and playing it needs Codeware. **Hold Together** keeps a hand of either person on the other's body while both move: pick the hand and a place (shoulder, wrist, chest, palm and more, or click anywhere on the body), and it is worked into both clips. **End as It Began** stops V's view from jumping at the end. **Marks** name a moment, such as a hit or a grab, and your mod's script is told when the move reaches it.
- The bodies in the animation view have heads, so **Eyes** shows another person's face as V sees it.
- The big man: make clips for him as for an average man or woman, in every place that asks who a clip is for. In the Pair tab, **Add a Body** makes the same move with someone of another build, with its place, holds and marks, and **Make for Game** writes them all: your mod's script plays one name, and the person's build picks the clip.
- The animation editor edits a made clip in any project folder, not only the open project's. EDGEanim's Desk uses it.
- Click any part of a body in the animation view to pose it. The bone under the pointer lights up with its name first. Before, only a click right on a joint worked, and the joints are hidden under the body.
- **Connect an Assistant (MCP)...** in the Project view's "..." menu: gives Claude Code or another AI assistant REDcode's tools, with no install of their own. It registers them with Claude Code, or copies the command or the entry for another assistant, and they stay up to date with REDcode. Nothing is connected until you pick it.
- **Edit a Copy** on a game animation: a copy of your own to change, on EDGEanim's Desk when you have it, else in your project. Clicking the body of a game animation says it is view-only and offers the copy.
- **Hide** at the right end of the timeline's bar hides the tracks, for more height in the 3D view. Apply, Undo and Redo stay, and REDcode remembers the choice.

**Changed**
- The **Library** view is now above **Game Assets** in the sidebar, right under Project. If you have moved REDcode's views yourself, your order stays.
- Buttons answer the same way in every EDGE tool: yellow when you point at them, and a short flash when you click.

**Fixed**
- **Undo** after a save from Blender puts the clip back as it was before, also after several saves. It failed, and the earlier version could not be reached any more.
- **Keep Both** for an animation with a very long name keeps both. The new one could take the place of the first.
- Making an exit clip no longer writes over another clip of yours that happens to be named `<clip>_out`.
- Pressing **Apply** in the Shot view, now the Action Camera, no longer loses the Orbit view you had.
- **Install REDbridge** no longer damages the installed REDbridge when that version is in use, such as by another VS Code window, or when the download fails. The old one stays whole, and the message says what to close.
- With `redcode.pack.redmod` on, Run Game and Run Game in Tab warn when REDmod's files in the game are older than the game itself, as after a game update. The game could stop on a script error before its window appeared.
- The Clip tab said a clip made from the game's animations was made with Uthana, from words.
- A yellow dot sat on a foot in the animation view while the Edit tab was closed.
- Opening a file, and the animation view getting ready, could show nothing for a few seconds. Both now say what they are waiting on, with a spinner.

## 0.10.19 (2026-12-17)

Workspots and V's own camera in the animation view, with props, hand poses, freezes and exit clips; made lines an NPC speaks in the game; the world index; car paint, decals and hair in the 3D views; and old sector copies found after a game update. Needs REDbridge 0.24.0, which REDcode offers to download. EDGEmat's live materials, car paint, decals and hair need an EDGEmat after 0.3.4. EDGEanim 0.2.0 for REDnode, the in-game half of the animations, is released beside it.

<!-- nexus
New: Workspots in the animation view; Make for V turns a game clip into one for V
New: V's own camera: watch a clip through V's eyes, key where V looks, put a phone or another item in V's hand
New: Timeline: loop, repeat or freeze at the end, exit clips, the game's hand poses, copy and paste across clips
New: Made lines: speak a line, add it to your project and hear an NPC say it in the game, lips moving
New: The world index: REDcode reads the whole city once, then overlaps answer in about a second
New: Car paint, decals, hair and live materials in the 3D views, with the next EDGEmat
New: Project sectors copied before a game update are found and updated, with a backup
New: Run Game in the status bar, a wiki button on every view, and outdoor reflections in 3D
Changed: View in 3D in the sector view opens a thing's mesh on the look it wears there
Fixed: Show in Game finds the right thing, and offers to open EDGEbuilder when it is closed
Fixed: Sector and mesh tabs come back as you left them after a window reload
Needs: REDbridge 0.24.0 or later; REDcode offers to download it
-->

**New**

- **Old sector copies:** when a project holds a game sector that was copied from another version of the game, REDcode says so as the project opens. **Review and Update...** shows what differs and, once you confirm, puts the game's current sector in its place. The old copy is kept in the project's `.redcode\backup\sectors`. **REDcode: Check Sector Copies** looks again at any time.
- **Run Game in the status bar:** a **Run Game** button at the bottom of the window starts Cyberpunk 2077 from anywhere in the editor, as **REDcode: Run Game** does. Turn it off with the setting `redcode.statusBar.runGame`.
- **Made lines for other tools:** `REDcodeApi.makeLine` writes a spoken line (an EDGEwave take, or words EDGEwave speaks) into your project as the game's own lip sync, on the speaker's own head when the game has their lip sync: one clip set per speaker and language, with a record of the words, timings and WAV beside it. A line whose id REDcode makes gets its subtitle registered in the project's own files and its own `.xl`; a tool that gives its own id (EDGEquest) registers the line itself. The game plays a made line's lips once the line has its `.wem`, which comes through EDGEwave in a later version. For EDGEquest, EDGEdirector, REDnode and assistants. https://edgemodders.github.io/REDcode/design/made-lines.html
- **Made lines in the Lip Sync tab:** the takes you speak and the lines in your project show under **Made lines**, above the game's.
  - Each take of the same words is a button, so you can compare them.
  - **Add to Project** writes the take you pick into your project, as `makeLine` does.
  - **Try in Game** has a stand-in in front of V say a line of your project, with its voice and lips, while the game runs. It needs REDnode 0.93.0 or later, and you allow REDcode's REDnode package to use REDbridge and archive swaps in REDnode's Mod Manager. The first time, it installs REDnode's speaking slots, and the game restarts once. The subtitle shows "…".
  - Until EDGEwave makes a `.wem` from a take, Try in Game asks you to pick one of the same take.
- **The wiki from each view:** a book button on the title bar of every REDcode view (Project, Game Assets, Library, TweakDB, LocKeys, Keys, Tree, Properties) opens that view's page of the EDGE wiki in an editor tab. The same button on REDcode's editor tabs opens the page on what the tab shows: the animation view, a sector, a mesh, a texture, sounds, Lip Sync, a TweakDB record, or the CR2W editor. **REDcode: Open the Wiki** opens REDcode's front page. A view's buttons show when the pointer is over the view, as VS Code shows every view's buttons.
- **The world index:** **REDcode: Build World Index** reads every sector of the game once (about half an hour, about 900 MB) into an index on your PC that other EDGE tools can share, so overlaps and searches across the city answer at once. A notification shows the progress with **Cancel**; a stopped build goes on from where it stopped, and a game update marks the index out of date. **REDcode: Rebuild World Index** starts again from nothing.
- **Overlaps from the world index:** with the index built, the sector view's **Overlaps** tab and **Area** answer in a few seconds at most, where reading the nearby sectors took up to a minute or more the first time. The index also finds a thing that reaches past its own sector's streaming box. Without it, Overlaps reads sectors as before and asks once per session whether to build the index (**Build** or **Not Now**); **Build World Index** stays in the tab too. **Search Again** runs the same search on the files as they are now. Copy Diagnostics says which way a search went.
- **Workspots in the animation view:** **REDcode: Find Workspots...** searches the game's workspots by the words in their paths, and, once **Read Clip Names** has read them (about 3 minutes, once per game build), by the clips they play. A workspot opens on its animations: its entries as a tree (entries, sequences, random picks, turns, exits), a picker for who plays it (V's woman's or man's body, its clips fitted to V's skeleton as they load, or one of the bodies it has clips for), and **Play Through**, which plays it as the game does for someone who walks up standing: the entry, its idle, each clip back to the idle, then the exit. Copy and Use in Timeline name each clip by its own animation file.
- **Make for V:** in the animation view, a game clip on a man's or woman's body, or on V's own skeleton, becomes a new clip for V in your project, with no AI service. In a workspot it can be the whole walk Play Through plays (each idle cut to 2 s) or the clip shown. Each game clip is a block on the new clip's timeline, joined by blends, ready to paste onto, pose and trim.
- **Going block by block on the timeline:** **|◂** and **▸|** (or **[** and **]**) move the time marker to the block edge before or after it. **Play Block** (**B**) plays the selected block alone, round and round; select another block and it plays that one.
- **Timeline and Edit tab together:** clicking a step in the Edit tab selects its block on the timeline and brings it into view; clicking a block marks its step in the Edit tab. With a block selected, other blocks that play the same clip get a dashed outline.
- **Eyes, V's own view:** on a clip for V, the animation view's **Orbit** picker has **Eyes**. It shows the clip from V's first person camera, from the same camera joints the game uses, with the head hidden and the body below, so a look down shows V's body. It shows the game's 16:9 picture at your own Field of View setting, read from the game's settings and counted the way the game counts it. Outside the 16:9 picture the view is dimmed. The box beside it changes the field of view.
- **Shot, a camera of your own:** on a clip with a timeline, **Key Shot** keeps the view as it is in Orbit as a key on a **Shot camera** lane, at the time marker. The **Shot** view then moves between the keys as the clip plays, easing from one to the next.
  - The keys are kept with the clip, for watching only: they are never written into the clip.
  - Keys can be dragged in time, deleted with Delete or from the lane's right-click menu, and undone.
- **Props, a phone in V's hand:** a track's right-click menu has **Equip an Item at the Marker…**. You pick a game item by typing its name and the slot it goes in, the right hand first. A **Props** lane then shows the item's Equip and Unequip marks, which you can drag, change and delete, and the 3D view (Eyes too) shows the item in the hand between them, with its own materials (EDGEmat's rendering when EDGEmat is installed). **Apply** writes the marks into the clip as the game's own item events, so the game puts the item in V's hand when a workspot plays the clip.
- **Freeze at a clip's end:** beside **Loop**, a block on the timeline has **Freeze**. The animation plays up to that block's end, then holds its last pose completely still, in REDcode and in the game. Use it where V holds something still while the player uses it, such as a phone. One block per clip loops or freezes. An item in V's hand stays there through the hold or the loop: the game takes it away when the clip hands over, so the hold puts it back at its start.
- **Exit Clip:** in the Edit tab of a made clip, **Exit Clip** makes `<name>_out`, the clip as applied played backwards. It covers every track, blend and camera move together, up to a loop or freeze. Use it to end a workspot by putting things away, such as V lowering the phone the way it came. Equip and Unequip marks swap and mirror, so the phone stays in the hand until the reversed pull-out puts it away. The exit keeps its own camera, and you can edit it like any clip. It ends on a still hold of its last pose, so a workspot holds V there until it lets go, instead of starting the exit again. Over its last half second it eases V's view to dead ahead and level, where V's own camera takes over, so the hand-over doesn't jump. After an Apply on the original, REDcode offers to make the exit again.
- **A Camera track for V's first person view:** right-click any track and choose **New Camera Track**. Its blocks move V's camera only, never her body:
  - **Look** blocks hold keys of where she looks and where her eye is. In **Eyes**, drag to aim, use the mouse wheel to move closer or further, right-drag to slide, then press **Key View**.
  - **Follow Head** blocks take part of the head's turn (40% to start), averaged over a moment so the head's small sway drops out.
  - Blends ease from one camera block into the next: **Add Blend Here** on the Camera lane where two blocks meet takes the end of the earlier block for the blend.
  - **Apply** writes it into the clip, and Eyes shows the same view before Apply as after it, the smoothing included.
  - It replaces the V's view lane and **Head** below; a clip with view keys opens with them on the Camera track.
- **V's view follows the head:** on a clip for V, **Head** in the animation view's bar makes V's first person view follow the head, so turning the head down to look at a phone turns the view too. In **Eyes**, drag to look further and press **Key View** to keep that look at the time marker on a **V's view** lane. The view eases between the keys on top of the head's move. **Apply** writes it into the clip. In **Orbit** and **Shot**, V's eye camera is drawn where it is and where it looks, as the clip plays.
- **Loop and Repeat on a clip of the timeline:**
  - **Loop** (in the bar of a selected clip, or **Loop This Clip** on its right-click menu): the animation plays up to that clip's end, then that clip repeats for as long as the animation plays, such as a phone looked at after it is pulled out. Nothing after it plays, and what comes after it is dimmed. Apply writes the looping part as a clip of its own, `<name>_loop`, beside the animation in the same file. The EDGEanim pack plays the animation once and then that clip over and over. **Blend back** (0.4 s when Loop is turned on) eases the looping clip's last moments into its own first frame, so it goes round with no jump. It shows hatched inside the clip's end.
  - **Repeat**: a clip plays that many times in a row, with what comes after it moving along. Dragging the right edge of a repeated clip changes the count. It is written into the animation, so the game plays it the same with nothing more.
- **Trim and Duplicate Track** in a track's right-click menu:
  - **Trim Left** and **Trim Right** remove everything on that track before or after the time marker, cutting a block the marker is inside.
  - **Trim Left, All Tracks** and **Trim Right, All Tracks** do the same across the clip. Trim Right across every track also ends the clip at the marker.
  - After a Trim Left, the timeline asks whether to move what is left back to the start.
  - **Duplicate Track** copies a track and its blocks just above it, turned off, so you can keep the originals aside while you cut and rearrange.
- **Block tooltips:** hover a block on the timeline for its clip, its file, its track and times, and the stretch of the clip it plays.
- **Hand poses from the game:** with a hand grabbed on a made clip's timeline, **Pose** picks one of the game's own hands (Fist, Relaxed, Open or Phone grip, read from your game) and **Amount** turns the hand toward it at the time marker. **Wrist** takes the pose's wrist turn too.
- **Choosing bones** in the Bones tab: a click chooses a bone, Ctrl+click adds or takes one out (on a joint in the view too), Shift+click chooses a range, and **Group…**, **Grow**, **Shrink**, **Children**, **Only** and **Clear** shape the choice. Chosen bones are lit yellow in the tree and in the view. On the timeline, a clip can go on the chosen bones alone (**On N chosen bones** when adding it, or a block's **On** list), such as a game clip's fist on just the hand.
- **EDGEmat's live materials** in the mesh view and the sector view: when EDGEmat sends its layered material as a shader, REDcode draws it per pixel, so fine grain and microblends stay sharp up close and a slider drag in EDGEmat's setup editor redraws as it moves. A shader that fails falls back to EDGEmat's baked maps and says why in the REDcode output. Needs an EDGEmat that sends it (https://github.com/Edgemodders/REDcode/issues/43).
- **Car paint's clear coat** in the mesh, sector and animation views: when EDGEmat says a material has a coat, as a car body's paint does, REDcode draws a lacquer over it, with its own sharp highlight, only where the coat is. The lacquer's color shows too, so paint that turns blue at a low angle in the game does so here, and glossy paint has the game's mirror finish while satin paint stays satin. Needs an EDGEmat that sends it (https://github.com/Edgemodders/REDcode/issues/46).
- **Room or Outdoors** beside the light in the mesh, sector and animation views: what shiny things reflect, a soft white room or a street with sky, towers and ground. Car paint starts outdoors, everything else in the room, until you pick one.
- **Hair, leaves and other cut-outs** in the mesh, sector and animation views: when EDGEmat gives a material a cut-out shape, as hair cards have, it is drawn as a solid part with holes, sorted by distance. So the hair in front shows in front, and the scalp no longer covers it. Needs an EDGEmat that sends hair (https://github.com/Edgemodders/REDcode/issues/50).
- **Mesh decals** in the mesh, sector and animation views: graffiti, stickers and other decal patches show only their shape, over the surface they lie on, without flickering, instead of as solid rectangles. Needs an EDGEmat that sends them (https://github.com/Edgemodders/REDcode/issues/48).
- **Copy and paste across clips:** Ctrl+C in any animation tab copies what you selected last. A block on the timeline copies the block. Chosen bones copy their pose at the time marker, or their motion over a range (**I** and **O** set it, or Shift+drag on the timeline's ruler). Ctrl+V on a made clip's timeline puts it at the time marker: a pose held for a second with a blend in and out, a motion as a block of that clip on those bones. Bones are matched by name; any the clip's rig lacks are left out and named. Whatever you paste stays inside the clip, cut to end with it. So a game clip's hand can go onto your own clip.
- **From a sector's tree to its 3D view:** a node data entry's grid has **Show in 3D** (all of its copies, for an instanced mesh), each copy's line has **3D** (that copy alone, its other copies paler), and an entry's right-click menu in the tree has **Show in 3D**.
- **Back and Forward in the tree** (the arrows in its heading, Alt+Left and Alt+Right, or the mouse's side buttons): after opening a copy, a reference or a search hit, the way back to where you were.
- **Copy a path:** the copy button at the right of the Properties heading copies the selected node's path, to paste into another tree's search box.
- **EDGEwave's sounds in the Library view:** with EDGEwave installed, a sound item has **Add to Project** (inline and on right-click) and **Edit on the Desk** (right-click), which EDGEwave carries out. It needs an EDGEwave release after 0.3.0 (https://github.com/Edgemodders/REDcode/issues/45).
- **EDGEfab's weathering recipes in the Library view:** a weathering item shows with its own icon, as EDGEfab's, and its tooltip says EDGEfab puts it on a prop's part. REDcode never offers its own Add to Project for it (https://github.com/Edgemodders/REDcode/issues/47).

**Changed**

- When a clip moves no bones, the animation view says so under the view: it holds one pose, or it only carries the whole rig (a car driving in, for example) and shows with **Root motion** on.
- While a 3D view reads and exports its file, it shows a spinner, a moving bar and the seconds so far, for meshes, sectors, animations and workspots. A workspot also names its step, such as "Finding the workspot's clips: 2 of 6 sets read…". Before, a line of text stood still for up to half a minute.
- With **Helpers** on in the Overlaps tab, a helper that has no box (a marker or a spot) no longer counts by where it stands, so a search gives the same list with or without the world index. A thing with no box still counts by its position when it is an entity, decal, light, particle or device.
- The command **Generate an Animation with Uthana** is now **Generate an Animation from Words**.
- **Curl** on a grabbed finger now closes it as the game's own fist does, its knuckle included, and opens it as the game's open hand. The hand-made bends it replaces turned the thumb outward and left the middle joints stiff.
- REDcode now needs REDbridge 0.24.0 or later (**REDcode: Update REDbridge**). It brings:
  - the fix for the crash while reading the female body's deformation graph (https://github.com/Edgemodders/REDbridge/issues/28);
  - hide distances for **Streamed** in the sector view;
  - edits inside a sector's instanced copies;
  - an instanced occluder placed by its copies (https://github.com/Edgemodders/REDbridge/issues/25);
  - the four game sectors the world index could not read, now read (https://github.com/Edgemodders/REDbridge/issues/30);
  - a mask whose layers come in three or more sizes imported without a wrong layer: the in-between layers are scaled up to the largest first, and REDcode's output channel names each one (https://github.com/Edgemodders/REDbridge/issues/29).
- The Overlaps tab no longer leaves out an instanced occluder whose node sits at 0, 0, 0. It is placed by its copies, so Copy Diagnostics no longer lists it under Left out.

**Fixed**

- **Show in Game** no longer says EDGEbuilder is not in the game when it is only closed there. It says so, and **Open EDGEbuilder** opens it and then flies its camera to the thing.
- **Show in Game** and **Open Sector Here** find the right thing when your project has its own copy of the sector with other entry numbers, as after a game update. Before, they could land on another thing.
- The **Game Assets** filter no longer says that no file matches when its search was cut short. It says the search stopped early, and asks for more letters.
- The Lip Sync tab shows a game line with words in another language as they are said ("Chica! Finally!"). Before, it showed the game's raw markup around them.
- A Camera track that turns V's view, such as a look down at a phone, now puts V's eye in the game where Eyes shows it. Before, the game turned the camera about a different point, so the eye ended up about 15 cm higher and further forward than in REDcode. Apply a clip again to fix one made before this change: until then, Eyes shows it as the game does.
- A clip made or edited with a newer REDcode now opens with a message naming the steps this version doesn't know, and asking you to update REDcode. Before, the animation view stopped with "Cannot read properties of undefined".
- A blend placed where two animation blocks meet on the timeline now smooths the join. Before, the cut showed through it.
- A block's name on the timeline stays inside the block and shortens to fit, instead of running over the blocks beside it.
- The sector view comes back where you left it after a window reload: the camera, the selected things and **Materials**. Before, it started on the whole sector with nothing selected.
- **View in 3D** in the sector view (it was **Open Mesh**) opens the picked thing's mesh on the appearance it has in the sector. Before, it always opened on the mesh's first one.
- A mesh's 3D tab comes back on the appearance it showed after a window reload. Before, it went back to the mesh's first one.
- A tree opened with **To Tab** comes back on its file after a window reload, instead of an empty tab.
- On the Animation Timeline, grabbing a bone near the clip's end no longer makes the clip longer: the new move and its blend are fitted inside it.
- When REDbridge cannot start because its own files are missing or broken, REDcode now says so and offers to install it again, instead of saying the .NET 10 runtime is missing.
- The Overlaps tab's **Why** lines wrap in a narrow column instead of being cut off at its right edge.
- In the sector view with **Materials** on, parts whose material could not be rendered (a neon sign's tubes without EDGEmat, for one) are drawn plain grey instead of black.
- **Coarser levels** in the sector view no longer slows down as it goes. Each mesh was exported through two folders that grew with every export, and WolvenKit read both again in full each time: a first load slowed from hundreds of meshes a minute to about 40. A mesh that cannot be drawn (the editor's occluder planes) is now tried once per load instead of once per sector, which took about six minutes off every load. The time left now follows the pace of the last exports. The bar counts each mesh once, however many sectors draw it, and says **Drawing meshes from the cache** while it draws the ones already exported.
- Meshes with long game paths (spaceport proxies, monorail substructures and the like) are now drawn in the sector view. Windows' path length limit stopped them being exported from REDcode's cache folder.
- When REDbridge crashes, REDcode now notices, says so and starts it again, instead of leaving views and searches waiting. Opening a clip on the female base body could crash REDbridge 0.21.0 while it read the body's deformation graph; REDcode now skips a graph that did that (https://github.com/Edgemodders/REDbridge/issues/28).

## 0.10.18 (2026-12-02)

EDGEmat's edits in the sector view, animations for V, the Animation Timeline, Overlaps matched thing to thing, and the sector view opened from the game. Needs REDbridge 0.18.0, as 0.10.17 did; hide distances need 0.21.0. The in-game half of REDcode's animations, the EDGEanim pack for REDnode, is released beside it on its own Nexus page.

<!-- nexus
New: EDGEmat's Desk edits drawn on the thing picked in the sector view, a few seconds after each change
New: Animations for V: the Clip tab's For list makes clips on V's own skeleton, shown with V's arms
New: The Animation Timeline: clips and posed moves on tracks, blended live; grab a joint to pose it
New: Find any game clip by words in the timeline and add it at the time marker
New: Open Sector Here opens the sector V stands in; Show in Game flies EDGEbuilder's camera there
New: Made clips in the EDGE Library; the CR2W tree in its own tab or the bottom panel's Sector tab
Changed: Overlaps match thing to thing, with Why, Nearby and Area; a layer draws only what matched
Changed: Ghosted layers in one tint you choose; muscles move on the base bodies in the animation view
Changed: An instanced mesh's copies listed on its entry, with world positions in metres
Fixed: The cursor stays in the window while looking around in the sector view
Fixed: The sector search finds classes and cooked or instanced meshes, without selecting hundreds
Needs: REDbridge 0.18.0 (0.21.0 for hide distances); the EDGEanim pack has its own Nexus page
-->

**New**

- **EDGEmat's edits in the sector view:** with **Materials** on, **Open in EDGEmat** on a picked thing puts its mesh on EDGEmat's Desk, and the thing is then drawn from the Desk's copy: change a layer or a part's material in EDGEmat and the sector shows it in a few seconds. The note under the view says "from its Desk". Needs EDGEmat 0.3.4 or later.
- **Animations for V:** the **Clip** tab's new **For** list makes a clip for an NPC (the base man or woman) or for V (man's or woman's body). The game does not play NPC clips on V, so a clip for V goes on V's own skeleton. It is made from the same Uthana motion, with V's IK targets and first person camera worked out from the body. The animation view shows it on V's own body, arms included. The EDGEanim pack plays it on V in the game, with REDnode 0.78.0 or later.
- **Glass and glow from EDGEmat:** the mesh viewer and the sector view draw EDGEmat's see-through materials as glass and its glowing parts as glowing, lit or not, once EDGEmat sends them (https://github.com/Edgemodders/REDcode/issues/42).
- The sector view's counts under the view list each sector's own things when the pointer is over them, so with **Coarser levels** on you can tell whether one sector is drawn whole.
- **REDcode: Open Sector Here** opens the sector V stands in, in the sector view, with the thing nearest V picked: the interior when V is inside one, else the street's level 0 sector, and the project's copy when the project has one. It needs the game running with REDnode and a save loaded.
- **Open in REDcode from the game:** REDcode's REDnode package (0.4.1) has `openSector`, so EDGEbuilder and assistants in the game can open a sector in REDcode at a node. The REDcode window last used with a project opens it.
- **Sector layers across sectors:** with layers turned on, a sector script can run on the layers too, and select and change their things; changes in several sectors are asked about once and land in each sector's own tab, the game's sectors added to the project together.
- **Links** for the thing picked in the sector view: its definition in the tree, the other entries that place it, a cooked node's inner record, and the files it uses. Right-click a node in the tree for **Select Placements in 3D**.
- **The Animation Timeline** under the animation view, on a made clip: its blocks on tracks played live as they change. Grab a joint and drag its handles to pose it at the playhead; a move and a blend back into the motion are made for it. **Move**, **Turn** and **Let Go** show in the view's corner while a joint is grabbed: a hand or foot moves and its arm or leg bends after it, a finger or the spine turns. On a hand or a finger, **Curl** bends that finger's joints together and **Fist** closes or opens the whole hand. A **Bones** tab shows the rig as a tree with a filter; a click selects a bone in the view, as a click on a move's block does, and **Add Clip** puts a short move and its blend for it on the selected track at the time marker. Right-click a track for **New Track Above** or **Below** and **Remove Track**, and a clip for **Move Clip Up** or **Down**; drag a track by its empty space to change the order, or a clip onto another track with room. Add moves, blends and other clips, drag, trim, split and delete blocks, see where the pose jumps and blend it away, drag the clip's end; the wheel scrolls the tracks when there are more than show. Apply rebuilds the clip.
- **Find game clips by words** in the timeline's **Animation: a game clip…**: type words such as `fist`, `wave` or `phone call` and pick from every clip in the game, with its length and whether its rig fits the body; clips on the same rig come first. A click fills the form, **Add** puts it at the time marker, **Open** shows it on its own body in a tab. The first search offers **Read Clips**, which reads the game's 14,000 animation files once (about two minutes, again after a game patch).
- **Made clips in the EDGE Library:** **Add to Library** on a made animation clip (its `.anims` or its record in the Project view) keeps it as one animation item with its own id and facts, so EDGEdirector lists it with no project open. The same clip again offers **Update It**, and **Add to Project** from the Library brings it back as a made clip (https://github.com/Edgemodders/REDcode/issues/39).
- **A mesh can open on a given look:** other tools, such as EDGEmat's View in 3D on a look's row, can open REDcode's 3D view on that look, or switch a mesh's open tab to it. For tool makers: `REDcodeApi.openMesh(path, { appearance })` (https://github.com/Edgemodders/REDcode/issues/38).
- **Use** on a clip in the Animations tab of any `.anims` puts it on the timeline of the made clip you last worked on, at its time marker, on a new track.
- **The tree in its own tab:** on a sector's, mesh's or table's Tree, **To Tab** opens the tree in an editor tab of its own, which can sit beside or below the 3D view or move to its own window. A **Sector** tab in the bottom panel, beside Output and Terminal, shows the tree of the file you are on. A pick in the 3D view selects it in the tree, and a click in the tree selects the thing in 3D.
- **Show in Game** in the sector view, on the picked thing and on each selected row: EDGEbuilder flies its camera there in the running game with Edit on. Each thing picked in REDcode is also picked in EDGEbuilder's Sector drawer. It needs REDnode with its MCP server on and EDGEbuilder 0.13.2 or later in the game; REDcode offers EDGEbuilder's Nexus page once when the game has REDnode and no EDGEbuilder.

**Changed**

- **Ghost** on an Overlaps layer draws it see-through in one tint, dark red unless you choose another, not its group's pale colour, so it stands out from the opened sector's own colours when zoomed out. The swatch in the Overlaps tab's header opens a colour picker; your tint is kept for every window, and **Default Tint** brings back dark red.
- **Muscles** on the base male and female bodies in the animation view: the body's muscle and twist helpers move as the game moves them (its deformation graph, matched to the game's own pose within a median of 1.6 mm), so the shoulders and chest no longer fold with the arms crossed. Muscles turns it off to compare. The first animation on each body takes a few seconds longer while REDcode reads the graph once.
- A made clip's steps changed in the **Edit** tab or on the timeline are kept in the clip's record as you make them, so closing the tab before **Apply** loses nothing: they come back, still waiting for Apply, when the clip opens again. **Revert** goes back to the applied steps.
- The animation view's **Play** and **Play Backward** turn into **Pause** while they play, and **Stop** goes back to the start.
- **A layer draws only what matched:** a sector turned on in the Overlaps tab now draws just its things that meet the opened sector's (or are in the Area), not the whole sector, so turning layers on is quick and the view stays readable. **Full** on its row draws the whole sector. A script run on the layers visits what is drawn.
- **An instanced mesh's copies in the tree** (a modder's report): a node data entry that places copies now says so above its fields, and lists every copy in a section of its own, first: its number as the 3D view names it, where it stands in metres, its turn and its scale, with **open** for its transform. **Show in Tree** on one copy marks that copy in the list. Before, the entry showed a transform of zero and the first 20 copies far below.
- **World positions in metres:** a position kept as fixed-point numbers (an instanced copy's transform, and the same type anywhere else) shows in metres in the tree and the grid, not as `Bits`, and is typed in metres where the file can be edited. A copy's row in the tree says where it stands.
- **The whole entry lights up:** picking one copy of an instanced mesh in the sector view draws the entry's other copies in a paler shade round it. A **Transform** link beside Node and Inner goes to the picked copy's own transform.
- **Streamed goes by hide distances** too: a stand-in mesh for distance goes when the camera is closer than the game shows it from, and a mesh goes farther than the game shows it to. The picked thing's line says both distances. It needs REDbridge 0.21.0 (**REDcode: Update REDbridge**); with an older one Streamed is as before.
- **Proxies that are the only geometry count as detail** in Overlaps: a proxy mesh the game never hides up close takes part in the search with Proxies off. The first search after this update reads each sector again, about a minute and a half.
- **Overlaps match thing to thing** (a modder's report): a sector is listed when one of its things meets one of the opened sector's own things, each by its own box, not a box around the whole sector. Occluders, collision and other helpers, and the stand-in meshes for distance (proxies), take part only when **Helpers** or **Proxies** is ticked. A box that is plainly wrong, such as an occluder placed at the world's origin, is left out and named. Lists are shorter and right: `exterior_-11_11_0_1` no longer lists `exterior_-6_6_0_1`. The first search after the update reads each sector once more.
- **Why** under each listed sector: its things that matched and the opened sector's things they meet; a click selects both. **Copy Diagnostics** copies the search, its counts, what was left out and every match.
- **Nearby** grows each box by a few metres, and **Area** searches a box: the Volume, typed numbers, or a box round the point the camera looks at.
- Sector scripts: REDcode now knows a script by what it says, not only by its file. A script changed outside REDcode since you let it run, such as one an assistant rewrote, is shown and asked about again before it runs. A script you save in VS Code's editor stays known. Scripts let run in 0.10.17 are asked about once more.

**Fixed**

- Looking around in the sector view with the right mouse button holds the cursor in place, so it no longer wanders out of the window onto the desktop.
- The sector view's search no longer selects everything an instanced or cooked node places when the words are found in one of its meshes: with REDbridge 0.20.0 or later, a mesh name such as `toms_sign_mproxy` selected hundreds of things. It now selects the things that use that mesh.
- **Coarser levels** in the sector view can be turned off while they load: a click stops the export, which can take half an hour on a big street, and takes the coarser sectors away.
- The sector view's search box finds things by their class (`worldEntityNode`) and by the mesh of a cooked or instanced node (`catwalk` selects the catwalks). Before, it read only the file's values, so those found nothing.

## 0.10.17 (2026-11-25)

The Lip Sync editor, editing made animations in REDcode and in Blender, and layers, mass edits, search and scripts in the sector view. Needs REDbridge 0.18.0, as 0.10.16 did.

<!-- nexus
New: Lip Sync editor: a character's lip synced lines, played on their own head, with the curves under the voice
New: Lip Sync: type a new line, spoken in the character's voice through EDGEwave, and see its lip sync
New: Edit made animations: pin sliding feet, key a bone, layer another clip, trim, loop, with Undo and Redo
New: Edit in Blender for made animations: each save in Blender becomes the clip's new start
New: Sector view Overlaps: the sectors that reach into this one, as layers to ghost, show and pick in
New: Sector view Properties: what the selected things share, changed on all of them at once
New: Sector scripts: small JavaScript files that find, select or change a sector's nodes
New: Search a sector to select what it finds; a nodeData entry shows its node and instance
Changed: The animation view has Clip, Edit and Animations tabs, and the usual media playback buttons
Fixed: Instanced mesh buffers open as a tree in the CR2W editor, where only a type name showed
Fixed: Animations made In place no longer slide their feet
Needs: REDbridge 0.18.0, as 0.10.16 did
-->

**New**

- **Lip Sync:** **REDcode: Open Lip Sync** asks for a character and opens a tab with every lip synced line the game has for them, scene by scene. Pick a line to hear it and see it spoken on the head it was made for, in 3D, with what the game's clip moves as curves under the voice: jaw, lips, tongue, brows, blinks. Drag the marker along the curves, step by frames, turn the head. The tab comes back after a window reload. Made in EDGEfab and moved to REDcode ([Lip Sync](https://edgemodders.github.io/REDcode/design/lipsync.html)).
- **Lip Sync: add a line.** Type a new line for the character and press Enter: EDGEwave speaks it in the character's voice (ElevenLabs, your own key), and REDcode makes the lip sync from the words and the voice's timing and plays both on the head. **New Take** speaks it again. It stays in the tab for now: writing it into a mod comes later. Needs EDGEwave 0.3.0 or later.
- A **Lip Sync** button in the audio player on a voice line the game has lip sync for, and **Open in Lip Sync** in the animation view of a lip sync set: both open the Lip Sync tab at that line.
- For other tools: `REDcodeApi.openLipSync(character?, clip?)` ([API](https://edgemodders.github.io/REDcode/api.html)).
- **Edit** in the animation view on a made clip: pin a sliding foot (the panel shows where each foot slides, with a Pin for it), turn a bone or move a hand or foot at a moment, lay another clip's motion on a hand or other bones, trim, loop. The clip as made is kept, so any step can be changed or taken out later, with Undo and Redo. **Edit in Blender** opens the clip on the base body in Blender; each save there becomes the clip's new start.
- **Overlaps** beside the selected list in the sector view: the sectors whose things reach into the opened one, in groups, each a layer you turn Off, Ghost (see-through) or Shown, and pick and select in. The first look at a place takes about a minute; after that, a second.
- **Properties** beside Selections and Overlaps in the sector view: what every selected thing shares (its streaming distance, flags, priority; its node's appearance, shadows…), with **mixed** where they differ. Change a value there and it is set on all of them at once, after a question that says how many values change; one Undo takes it back.
- **Only** on a row of the sector view's selected list keeps just the selected things that draw its mesh.
- On a sector's 3D view, the search box at the bottom selects what it finds: every thing whose node data or node matches (`soda` selects the soda cans), with the count beside the box. On a mesh or animation's 3D view it shows the matches in Tree. Clearing the box clears the count.
- The CR2W editor's search box goes to a path: paste `nodes.179.Data.buffer.Data` (or `nodes[179].Data`) and press Enter, and the tree opens there and selects it.
- A sector's **nodeData** entry shows, below its own fields, the node its `nodeIdx` names (its fields, editable in a project's copy) and the instance its `instanceIndex` names: the mesh and settings from the node's inner nodes, and where each copy stands (position, turn, scale), so there is no scrolling between nodeData and nodes. **Show in tree** goes to either.
- **Back** and **Forward** above the sector view's selected list return to the selection before or after, also after Clear or a script; the list's buttons, and each row's own (Fly To, Show in Tree, Only, Open Mesh, Open in EDGEmat, Add Mesh to Project, Take Out), are icons now, named in their tooltips.
- Assistants in the game can read the game's window mode and resolution, with the sizes it offers: `redcode__display`, in REDcode's REDnode package (0.3.0).
- Sector scripts: a **Scripts** button in a sector's 3D view runs a small JavaScript file on every node or on the selection, to find nodes (such as every streaming distance under 45 m), select them, or change their values. Changes are shown first and applied as one edit that one Undo takes back, and only in a project's copy of a sector: run on the game's sector, one answer adds it to the project, opens the copy and makes the changes there. New Script, Edit, Remove and Debug (VS Code's own debugger) are in its menu, with three examples, among them selecting every copy of the selected meshes. A script can read other files, call another EDGE tool, and hand nodes to an assistant as a request (https://edgemodders.github.io/REDcode/design/sector-scripts.html).

**Changed**

- The animation view's side column has tabs, **Clip**, **Edit** and **Animations**, in place of the Make and Edit buttons in its bar: making a clip, editing one and the list of clips each get the column's whole height.
- Checkboxes in the CR2W editor and the 3D views are the standard ones again, as in the other EDGE tools.
- The animation view's playback buttons are the usual media buttons: jump to the beginning, step back a frame, play backward, stop, play forward, step forward a frame, jump to the end. With the 3D view clicked, Space plays or stops, the arrows step a frame, and Home and End jump.

**Fixed**

- The CR2W editor shows what is inside an instanced mesh node's buffers (`buffer` and `cookedWorldTransformsBuffer`): their inner nodes, transform ranges and transforms open as a tree and page like any list, where only a type name showed before. Read-only for now.
- Animations made from words **In place** no longer slide their feet when the body shifts its weight: the motion comes with its travel and only the travel across the floor is taken out, so the hips and feet move as Uthana made them, dances included.

## 0.10.16 (2026-11-22)

Keys for every EDGE tool, animations made from words with Uthana, and materials, a camera and selecting many things in the sector view. Needs REDbridge 0.18.0.

<!-- nexus
New: Keys: one place for the AI service keys every EDGE tool shares, and which tools may read each
New: Make animations from words with Uthana (your own key), as a new clip or in place of a game clip
New: Add a clip from a GLB on the game's rig, from Blender say, through the same fit
New: The sector view draws the picked thing with its own materials, through EDGEmat or by itself
New: Sector view camera: a row of move buttons, right-button fly, F and double-click to frame
New: Select many things in the sector view: Ctrl+click, a box, a Volume, Isolate, Add Meshes, Copy
Fixed: By material in the sector view colours each thing by its own materials
Fixed: Add to Project asks before it writes over a file already in the project
Changed: The Project view keeps its open folders after a reload
Changed: Edit in Blender names scene objects the import leaves out
Needs: REDbridge 0.18.0 (REDcode: Update REDbridge)
-->

**New**

- **Keys** (https://github.com/Edgemodders/REDcode/issues/33): one place in REDcode's sidebar for the AI service keys every EDGE tool shares, in VS Code and in the game (OpenAI, Anthropic, Gemini, ElevenLabs, Tripo and others). See where each key comes from and which tools read it; set, replace and remove them. Other EDGE extensions ask REDcode for a key, and REDcode asks you the first time each tool wants one; after a Don't Allow, a tool can tell that you said no rather than that no key is set, and need not ask again. Hover a key to see which tools you allowed or refused; its unlock button forgets those answers for that key only. Needs REDbridge 0.18.0.
- **Materials in the sector view:** **Materials** draws the thing you pick with its own materials, rendered by EDGEmat when it is installed and by REDcode with EDGEmat's renderer otherwise. The line under the view names the picked mesh, its appearance and its materials, with **Open Mesh**, **Open in EDGEmat** (at the node's appearance) and **Add Mesh to Project**. Multilayered world materials still render a flat grey.

- **Camera controls in the sector view:** a row of buttons under the toolbar to zoom, move, strafe, pan, go up and down and orbit while a button is held, a fly speed, **Top** and **Reset**, and **?** for the mouse and keys. Hold the right button to look round and fly with W A S D Q E, as in EDGEbuilder (the middle button, or Ctrl with the left, pans); the wheel goes towards the cursor; Shift is faster and Ctrl slower. Double-click a thing to fly close to it, and F frames the picked thing.

- **Select many things in the sector view:** Ctrl+click adds or takes out, Shift+drag selects in a box on the screen, and **Volume** draws a box in the world (drag its base, move up for its height, click), with handles to resize and move it. **Touching** also takes long things such as roads and walls. The list on the right shows what is selected: click a row to fly to it, or hover for Show in Tree, Open Mesh, Open in EDGEmat, Add Mesh to Project and remove. **Frame All**, **Isolate**, **Add Meshes to Project** and **Copy** act on them all. Ctrl+A selects everything shown, Esc nothing.

- **Make animations from words:** **Make** in the animation view of a man's or woman's clip set opens a panel: say what the animation shows, pick its length, and **Generate** makes it with Uthana (https://uthana.com, with your own key; $0.10 a second, charged only when it finishes) straight onto the game's skeleton, as a new clip in your project or in place of the clip shown. **From a GLB…** does the same with a clip already on the game's rig, from Blender say. The new clip opens at once on its body. Each made clip gets its own set and a record EDGEdir and EDGEfab read. Also as commands (**Generate an Animation with Uthana**, **Add a Clip from GLB**, **Replace a Game Clip**) and for other tools as `REDcodeApi.generateAnimation`. Uthana joins the Keys view. Every made clip faces the way the game's own clips do, and asks Uthana for feet that respect the ground; **Upper body only** holds the legs still for arm motions. While a clip is made, the panel shows a spinner, the stage and a progress bar, a notification follows the stages, and the panel waits until it ends. A made clip's tab opens with its words and how it was made, ready to make it again.

**Fixed**

- **By material** in the sector view colours each thing by the materials its appearance names. It gave everything one colour. Colours by mesh differ more too.

- **Add to Project** asks before it writes over a file that is already in the project: open the project's copy, or replace it with the game's. It replaced it without asking, so changes made to the project's copy could be lost. With a folder, it can add only the files not there yet.

**Changed**

- **The Project view** comes back after a reload with the folders you left open still open. It started with every folder shut.

- **Edit in Blender** says when the Blender scene has a mesh object that is not one of the mesh's own parts, such as an added sphere: the import leaves it out, so REDcode names it after the save and says how to join it into a part (Ctrl+J).

## 0.10.15 (2026-11-20)

Streaming sectors in 3D, synced sets in the animation view, Replace with a WAV in the sound list, and a light for the 3D views. Needs REDbridge 0.17.0.

<!-- nexus
New: Streaming sectors open in 3D: every mesh where the game places it, with Coarser levels and Show in Tree
New: Synced sets in the animation view: Play the Set plays a scene's clips together, placed as in the game
New: Replace a game sound with a WAV from the sound list, and Replace All for an event's variations
New: Add to Project in the editor's header on a game file
Changed: The 3D views light more like the game: reflections, tone mapping, Light and Fixed light
Changed: The 3D views keep their camera and what they loaded when you go to the tree and back
Changed: A splitter widens the list beside the mesh and animation views
Fixed: Edit in Blender opens skinned meshes such as bodies and garments
Fixed: Animations that showed every bone at one point, or flickered with the time running backwards
Fixed: Show in Tree and search hits reach nodes past the first 200 of a long list
Needs: REDbridge 0.17.0 (REDcode: Update REDbridge)
-->

**New**

- **Add to Project** in the CR2W editor's header on a game file, which opens read-only: it copies the file into your project at its game path, as the **+** in Game Assets and Search game files does.
- **Replace All** in the sound list: many sound events play one of several sounds at random, so replacing one is heard only some of the time. When the sound you replace is one of several, **Replace…** says so and offers to put your WAV in for all of them at once.
- **Streaming sectors in 3D** (https://edgemodders.github.io/REDcode/design/sector-view.html). A `.streamingsector` from the game or your project opens on a 3D view, read-only, with the tree one click away.
  - **Drawing:** every mesh is drawn where the sector places it, copies included, with markers for entities, decals, lights and the rest. Each mesh is exported once and kept, so a sector opens fast the second time.
  - **Picking:** click a thing to see its node data entry in the Properties view, and **Show in Tree** goes to it.
  - **View:** **Coarser levels** adds the sectors that hold what is far, **Streamed** shows only what the game would draw from the camera, and you can colour by mesh or by material. W, A, S, D, Q and E fly the camera.
  - **For other extensions:** `openSector(path, { select })` opens a sector at a node data entry.

- **Synced sets in the animation view** (https://github.com/Edgemodders/REDcode/issues/21). A synced clip, such as the Trauma Team's landing, lists its set under the animations: the clips of the same moment in the other `.anims` files of its folder, the AV and both soldiers here. **Play the Set** plays them together on one clock, each on its own rig and placed where the game's sync tracks put it, with root motion on. Members can be ticked on and off, and the player's male and female files are alternatives. For other extensions, `openAnimation` takes `set: true` and `entities` by role. Needs REDbridge 0.17.0.

- **Replace…** in the game sound list: pick a WAV and it replaces that sound effect in your project in one step, named by the sound's hash in Raw and imported at once, with Pack and Play offered to hear it in the game. No other tool needed.
- **Every window's project for REDnode** (https://github.com/Edgemodders/REDcode/issues/32): with several VS Code windows open, REDcode's REDnode service answers `projects()`, every window's project, the last focused first, so EDGEbuilder can offer them all. `project()` is unchanged.
- **For other extensions:** `openModel(file, { title })` opens a model in the 3D view in a tab with a title of their own, and `closeModel` closes it again (https://github.com/Edgemodders/REDcode/issues/29, for EDGEfab's props).

**Changed**

- The 3D views (meshes, animations, sectors) stay as they were when you go to the tree and back: the camera, the animation and the sectors loaded. A sector's **Coarser levels** shows how far it is, over the view and in the line under it, since there can be hundreds of sectors to read.
- The animation and mesh views have a splitter between the 3D view and the list: drag it to widen the list for long names, double-click it for the default width. The width is kept for the window.
- **The 3D views light like the game more** (https://github.com/Edgemodders/REDcode/issues/31, for EDGEmat). There is an environment for metals and gloss to reflect, and tone mapping so highlights do not clip. A **Light** control sets the brightness, and **Fixed light** keeps the light still while you turn the model, to see how shine moves. This is in the mesh view, the animation view and the sector view, and the setting is kept for the window.
- **New Project** says, before it opens the new folder, to trust it if VS Code asks: in Restricted Mode REDcode stays off and the game's tools cannot see the project. It can be told not to say it again.
- **New File...** has a hover button on the Project view's folders, roots and the project itself, beside Copy Path, so it is one click instead of a right-click.

**Fixed**

- **Show in Tree**, a search hit or a link to a node far down a long list (past the first 200 entries) now opens the tree at that node and scrolls to it, rather than stopping at the first 200.
- **Pack and Install** after **Pack and Play** no longer warns that the project's own archive was put in the game by something else: archives swapped into the running game through REDnode now count as the project's.
- With two VS Code windows on different REDcode versions, the older one no longer puts its older REDnode package back over the newer one in the game.
- Checkboxes in the CR2W editor and the 3D views (the synced set, the submesh list, true or false values) use the theme's colours, not the browser's blue and white.
- Some animations played as a flicker, with the time bar running backwards over and over: a still pose's length was taken from its last key (0.017 s) rather than the file (0.4 s). The animation view now takes each animation's length from the file, and one of a frame or two opens paused.
- Some animations, such as the player's in the Trauma Team's injector scene, showed every bone at one point. Their export is fixed in REDbridge 0.17.0 (https://github.com/Edgemodders/REDbridge/issues/20), and REDcode exports such files again rather than reuse a broken copy.
- With **Root motion** on, the AV's flight in the Trauma Team animations took the whole clip again, instead of its first second (WolvenKit issue https://github.com/WolvenKit/WolvenKit/issues/3304, worked round in REDbridge 0.17.0).
- **Edit in Blender** opens skinned meshes, such as a body or a garment on its rig. Blender's glTF importer failed on them ("'Context' object has no attribute 'object'") and nothing opened: the script now runs the import, and the export on each save, with a window and a 3D view in their context. Reported, with the fix, by a modder; checked in Blender 5.3 on the base male body (187 bones, 11 skinned meshes, opened, saved and exported again).

## 0.10.14 (2026-11-20)

New File: make textures, ink atlases, material instances and other game files from nothing in the Project view. Needs REDbridge 0.13.0, as before.

<!-- nexus
New: New File in the Project view: a texture from an image, an ink atlas, a material instance and more
New: Start a new file from any game file, or a blank TweakXL, ArchiveXL or Redscript file
Changed: Pack ends with a message saying what it packed
Fixed: Run Game on the exe route (GOG, Epic) no longer stops REDnode's overlay
Fixed: The ink atlas view's parts filter follows the editor theme
Needs: REDbridge 0.13.0 or later, as before
-->

**New**

- **New File...** on a Project view folder, a root or the project, and in the view's menu. It makes a texture from an image (as color, normal map, mask or UI), an ink atlas on its texture with one part covering it, a material instance on a base material you pick, an empty entity, appearance or multilayer setup, a copy of any game file under a new name, or a blank TweakXL, ArchiveXL or Redscript file in its usual folder. Names are checked as game paths: lowercase, no spaces. An image with an odd width or height is caught before the import, since WolvenKit compresses only even sides: REDcode offers to resize a copy (each odd side one pixel shorter, the size shown first) or to import it uncompressed (https://edgemodders.github.io/REDcode/design/new-file.html).

**Changed**

- **Pack** ends with a message saying what it packed, with Show log, as the other commands do. It said so only in the status bar, which was easy to miss. Pack and Install and Pack and Play still show only the install's own message.

**Fixed**

- The parts filter in the ink atlas view has the editor theme's colours and border, like the other search boxes, instead of the plain browser style.
- **Run Game** no longer stops REDnode's overlay when it starts the game's exe directly (a GOG or Epic install, or REDcode: Launch set to exe). On REDnode 0.58.0 or older, F10 showed only the cursor (https://github.com/Edgemodders/REDcode/issues/24).

## 0.10.13 (2026-11-16)

A Library view: browse the EDGE Library in REDcode and add its items to your project. Needs REDbridge 0.13.0, as before.

**New**

- A **Library** view in REDcode's sidebar shows the EDGE Library: your folders, the items in them by name, and loose model files. **Add to Project** copies a mesh, entity, texture or other game file item into the open project, and **Refresh Project from Library** brings in items that have a newer version in the Library. Other tools' items, such as EDGEfab's props, show too, and their own tool adds them (https://github.com/Edgemodders/REDcode/issues/23).

## 0.10.12 (2026-11-15)

Animations play on a body, and can move through the scene with their root motion. Needs REDbridge 0.13.0, which REDcode offers to install.

**New**

- The animation view puts a body on the rig. A man's or a woman's animations play on the base body, and on a character's or vehicle's own meshes when another tool asks for them, such as EDGEquest's Preview. **Body** and **Bones** switch each on and off (https://github.com/Edgemodders/REDcode/issues/21).
- A **Root motion** switch in the animation view: the whole rig moves through the scene as the animation moves it, such as the Trauma Team soldiers landing from their AV, and the view follows it. It is off at first, and REDcode remembers your choice.

**Changed**

- Needs REDbridge 0.13.0 (https://github.com/Edgemodders/REDbridge/releases/tag/v0.13.0), for the bodies and root motion. REDcode offers the update when it starts.

## 0.10.11 (2026-11-15)

Search game files finds clothing by its in-game name, and opens what you pick. Needs REDbridge 0.12.0, as before.

**New**

- Search game files finds clothing by its in-game name or TweakDB id: `comfy rocker` lists the Comfy rocker aramid-weave slim-fits, and picking it lists the meshes it wears for each body. The first search for a game version loads the names in the background (about 15 seconds); EDGEmat shares that list, so whichever runs first spares the other (https://github.com/Edgemodders/REDcode/issues/28).

**Changed**

- Search game files opens what you pick, as a click in Game Assets does: a mesh on its 3D view. Add to project, Copy path and Open as JSON are buttons on each row, in place of the message that came up after every pick.

## 0.10.10 (2026-11-15)

EDGEmat can show what it added to a project in the Project view, and Search game files says what it searches. Needs REDbridge 0.12.0, as before.

**New**

- Other tools can select a project file in the Project view: `revealInProject` in REDcode's API, which EDGEmat calls after adding a mesh to a project it has just opened (https://github.com/Edgemodders/REDcode/issues/27).

**Changed**

- Search game files says "file name or path", since it finds files, not items by their in-game name (https://github.com/Edgemodders/REDcode/issues/28).

## 0.10.9 (2026-11-12)

Export to Raw can write every LOD of a mesh, and the 3D view opens on the most detailed one. Needs REDbridge 0.12.0, as before.

**New**

- **Export to Raw can write every LOD of a mesh.** Turn on the setting `redcode.export.meshLods` and the `.glb` holds each LOD's submeshes (named `_LOD_1`, `_LOD_2` and so on), not only the most detailed one, which stays the default as in WolvenKit. Asked for on the Discord.

**Fixed**

- **The 3D mesh view opens on the most detailed LOD.** WolvenKit names a mesh's least detailed parts LOD 0, and the viewer listed that first as "most detail". The LOD picker now orders LODs by triangles, the most detailed first.

## 0.10.8 (2026-11-10)

For EDGEhack: Pack and Play without Red Hot Tools, and it says when a swap is not the whole mod; image imports with a texture setup; resizable columns in a localization file's table. Needs REDbridge 0.12.0, as before.

**New**

- **The columns of a localization file's table can be resized.** Drag the handle on a column header's right edge; double-click it to fit a key column to its keys, or to give femaleVariant back its share of the width. maleVariant takes whatever width the others leave, so the row's ✕ always stays at the right edge. The widths are kept for every localization file. The key columns now start as wide as their widest key on the page (up to 420 pixels), so mod keys such as EDGEhack's read in full (REDcode issue #26, https://github.com/Edgemodders/REDcode/issues/26).
- For tool makers: `REDcodeApi.importFile` takes a texture setup for an image import, such as the game's UI setup for icons, and answers the setup the `.xbm` ended up with (REDcode issue #25, for EDGEhack): https://edgemodders.github.io/REDcode/api.html

**Changed**

- **Pack and Play swaps through REDnode only; Red Hot Tools is no longer used.** Red Hot Tools has no build for game 2.5, and REDnode 0.41.0 and later swap archives through their own plugin, REDswap: https://edgemodders.ai/wiki/rednode/redswap.html. With the game running under REDnode and its MCP server on, Pack and Play swaps the mod in as before; otherwise it packs and installs it for the next start. **Install to the Hot Folder (Red Hot Tools)** is gone, with the Red Hot Tools checks behind it. **Uninstall** still takes out archives an earlier REDcode left in `archive/pc/hot`.
- For tool makers: `REDcodeApi.packAndPlay()` no longer answers `"hot"`.
- **Pack and Play says when the swap is not the whole mod.** A swap puts the archive into the running game, but not the mod's tweaks, scripts, ArchiveXL files or REDmod files, and TweakXL and redscript read theirs only when the game starts. When some of those are not in the game yet, or differ from what is there, Pack and Play says so after the swap and offers **Install for Next Start**. Before, a new quickhack or item from a mod that was not installed yet seemed swapped but was not in the game.
- **Add to Project** in Game Assets and **Add to Project Onscreens** in LocKeys show a new-file icon, the one the EDGE tools' Desks use for Add to Project. In LocKeys it now comes before Copy LocKey, as Add to Project does in Game Assets.

## 0.10.7 (2026-11-06)

For EDGEquest: game animations play on their rig, as bones and joints for now. Needs REDbridge 0.12.0, as before.

**New**

- **Game animations play on their rig** (REDcode issue #21, for EDGEquest): an `.anims` file opens on an **Animations** view. It lists the file's animations with their length, shows the rig it names as bones and joints, and plays the one you pick, with play and pause, a scrub bar, single frames, loop and speed. **Tree** is one click away. Bodies on the rig and moving through the scene (root motion) come next. A large file takes about a minute to open the first time, and is quick after that. Other tools can open it with `REDcodeApi.openAnimation`: https://edgemodders.github.io/REDcode/api.html

## 0.10.6 (2026-11-06)

For EDGEfab and EDGEhack: Add to Library, and a click on a TweakDB record that opens the tool made for it. Needs REDbridge 0.12.0; REDcode offers the update.

**New**

- **Add to Library** (REDcode issue #19, for EDGEfab): right-click a file in Game Assets, or under a project's `source/archive`, to put it in the EDGE Library, the store every EDGE tool shares, as one asset item: `<name>.<kind>.asset` with `asset.json` and the file with what it needs, at their game paths. A mesh takes its materials, masks and textures; an entity also its appearances and meshes. Game-wide files (base materials, templates, surfaces, effects, rigs) stay in the game and are referred to. It offers your own Library folders, the last one first, **New Folder...**, and **Use the game path**, which puts the item in its game folders so the Library browses like the game's files. With no Library yet, it asks where it goes, offering `Documents\EDGE Library`. An item already there can be replaced, keeping its id and raising its version, or added again beside it. The rules: https://edgemodders.ai/wiki/library.html
- **A click on a TweakDB record can open it in the tool made for it** (REDcode issue #22, for EDGEhack): a tool says in its `package.json` which records it opens (a record type, and optionally a flat's value), and a click on one of those records in the TweakDB view, its filter results included, opens it in that tool. **Open Record** stays in the record's menu for REDcode's own page, **Open In...** lists every tool that claims it, and the record page gets an **Open in <tool>** button. How a tool declares it: https://edgemodders.github.io/REDcode/api.html

**Changed**

- **Needs REDbridge 0.12.0**, which brings two fixes (https://github.com/Edgemodders/REDbridge/releases/tag/v0.12.0). **Find Items** now finds outfit sets, glasses, helmets, masks and more, which it missed before (REDcode issue #17). Searching a mesh in the CR2W editor now finds a material's `.mlsetup` and other values, and a long result ends with the file name (REDcode issue #20).

## 0.10.5 (2026-10-29)

For EDGEmat, EDGEbuilder and EDGEdeck: Open in EDGEmat, EDGEbuilder's scenes and the open project for REDnode mods, Pack and Play, and installs that touch only your mod. Needs REDbridge 0.10.0, as before.

**New**

- **Open in EDGEmat in the 3D view** (REDcode issue #13): a toolbar button that puts the mesh on EDGEmat's Desk with the appearance shown open, to change its materials. Without EDGEmat it offers to install it.
- **EDGEbuilder's scenes show in the Project view** (REDcode issue #2): a project with a `source\scenes` folder shows it as **Scenes**, and a `<name>.scene.json` there opens as JSON. Scenes are not packed; baking them comes with EDGEbuilder's bake.
- **REDnode mods can ask which project is open in REDcode** (REDcode issue #18, for EDGEbuilder): when the game has REDnode, REDcode installs a small REDnode package, `redcode`, whose service answers `project()` with the open project's name, mod name and folders, and sends `project-changed` when it changes. AI assistants connected to REDnode get it as the tool `redcode__project`. With several VS Code windows, the one last focused with a project counts. The setting `redcode.rednode.installPackage` turns the install off.

**Changed**

- **Pack and Try is now Pack and Play** (REDcode issue #14): the same flame button in the Project view, and `REDcode: Pack and Play` in the Command Palette. The old command id `redcode.packAndTry` still works for keybindings and other tools, and so does `REDcodeApi.packAndTry()` beside the new `packAndPlay()`.
- **Install and Uninstall through EDGEdeck touch only the project's mod** (EDGEdeck #2): with EDGEdeck 0.28.0 or later, Install, Pack and Install and Pack and Play deploy the project's mod alone, and other mods' changes keep waiting for a Deploy in EDGEdeck. REDcode no longer asks whether to deploy them too. Uninstall takes only the project's files out. The REDcode log says when the project lost files to another mod, and how many files of other mods' changes still wait. An older EDGEdeck deploys the whole list after asking, as before.

**Fixed**

- **Game sounds play again after a game patch**: REDcode keeps the game files it extracts for the sound player, the 3D view and EDGEwave in its cache, and kept them across a game update, so after 2.5 it read 2.31's sound index against 2.5's sound packs and EDGEwave said it "could not read sound" for most variations. The cache now remembers which game folder and build its files came from and empties itself when either changes; a cache made before this fix is emptied once.

**Other**

- **Game Assets and Project view files say more about what they are to other extensions** (REDcode issue #15): `.mesh`, `.mlsetup` and `.mltemplate` game files get their own kind, so EDGEmat's Open in EDGEmat shows on those files only. In the Project view a `.mesh` is `projectFile.model.mesh`, apart from GLB files, and `.mltemplate` gets a kind. The kinds are listed in https://edgemodders.github.io/REDcode/api.html.

## 0.10.4 (2026-10-26)

For EDGEquest, EDGEmat and REDnode: journals in the CR2W editor, Find Items, and Pack and Try through REDnode. Needs REDbridge 0.10.0, as before; Find Items needs 0.11.0, the bridge for game 2.5.

- **`.journal` files open in the CR2W editor** (REDcode issue #12, for EDGEquest): the game's two journals, `base\journal\cooked_journal.journal` and `ep1\journal\cooked_journal.journal`, read-only from Game Assets, and the partial journals quest mods ship.
- **`REDcodeApi.openFile(target, node?)`** (issue #12): opens a game path, a file on disk or a URI in the CR2W editor, at a node path when given. The tree opens expanded to the node, with it selected.
- **A table row from the LocKeys view always reaches the editor.** The Properties view could take the row meant for the editor when it was ready first; pending rows and nodes now go only to the editor page.
- **Pack and Try swaps through REDnode, and no longer crashes the game with sound archives** (REDcode issue #11). With the game running under REDnode and its **MCP server** switch on (the launcher's Settings drawer), Pack and Try hands the packed archive to REDnode's `archives_reload`, which checks it, swaps it and, for an archive with the game's sound paks (`.opuspak`, `.opusinfo`), pauses the game and loads the sound index again (REDnode 0.26.8 or later). REDnode's answer shows in a notification: what was swapped, what failed and why, and its note on sounds. Without REDnode, a plain archive goes to Red Hot Tools' hot folder as before, but an archive with sound paks is refused there, since that swap crashes a running game; **Install for Next Start** installs it instead. The hot folder also refuses a replace the official Red Hot Tools 1.3.0 would miss (a mod archive whose name mixes capital and small letters, among others that do), which ends the game; the Edgemodders build of Red Hot Tools fixes that bug and is not refused. **Install to the Hot Folder** refuses both cases too. `REDcodeApi.packAndTry()` answers `"rednode"` for a swap through REDnode.
- **Uninstall takes the mod out of Red Hot Tools' hot folder too.** An archive that Pack and Try or Install to the Hot Folder put in `archive/pc/hot` stayed there, and Uninstall said the mod was not installed. Uninstall now removes the project's archives from the hot folder, then takes the mod out through EDGEdeck or REDcode's own install as before.
- **Find Items in the 3D view**: a toolbar button that lists the TweakDB item records whose look shows the mesh, with the appearance shown first. Each row has the item's name in the game, the mesh appearance, the `.app` look and the record's `appearanceName`. Pick one to open its record page; its buttons copy the record name or open the `.app`. For a mesh with no items, the `.app` looks that show it can be opened. It covers items that pick their look by `appearanceName`, such as clothing, but not weapons. Needs REDbridge 0.11.0 or later (`mesh.items`); an older one says so. The MCP server has it as `mesh_items`.
- **EDGEmat's colors repeat past the edge of a texture in the 3D view** (REDcode issue #16, for EDGEmat). Garments whose UVs run past the 0 to 1 square, such as the tight jeans' left leg, showed a seam and the color map's edge color there; the viewer now repeats those maps as the game does.
- **Quest and scene graph views belong to EDGEquest.** The design no longer plans them for REDcode's C6; the raw nodes stay in the CR2W editor.

## 0.10.3 (2026-10-21)

For EDGEwave, EDGEmat and EDGEdeck: menu kinds in the Project view, and Install ready for EDGEdeck to ask. Needs REDbridge 0.10.0, as before.

- **Ready for EDGEdeck to ask about a mod of the same name** (EDGEdeck #3). Install waits for EDGEdeck's answer, and a cancel there leaves the install undone, with a line in the log.
- **Project view files say what they are to other extensions.** Sound files (`.wem`, `.wav`, `.ogg`, `.opus`, `.mp3`, `.flac`) and `.mlsetup` files get their own kind in the menu context, so EDGEwave's and EDGEmat's entries can show on their own files only. Before, EDGEwave's Open Sound in EDGEwave showed on every file, an `.mlsetup` too. The kinds are listed in `docs/api.md`.

## 0.10.2 (2026-10-20)

Fixes in the CR2W editor, and two additions to the Project view. Needs REDbridge 0.10.0, as before.

- **Close Project**, in the Project view's `...` menu below Install and Uninstall, and in the Command Palette. It closes the project's folder, and the Project view goes back to New Project. In a workspace with other folders, only the project's folder is removed.
- **A project with no files says so.** Pack, Install, Pack and Install and Pack and Try on a project whose `source\archive` and `source\resources` are empty now say there is nothing to pack or install, instead of EDGEdeck's error that the project has not been packed. When an earlier install of the mod is still in EDGEdeck or the game, a question offers Uninstall, which takes its files out. Pack and Try no longer reports "packed and installed" when the install did not happen.
- **A mesh opens on the 3D view again.** With the Properties view open, the editor drew the property grid over the 3D view, so 3D showed only after Tree and back; an atlas showed the grid while its texture loaded. The Properties view sent its selection back to the editor as the file opened, often before the editor knew the file's view. It no longer sends it back, and the editor leaves its 3D, atlas or table view alone when another page selects something.

## 0.10.1 (2026-10-18)

Fixes for EDGEdeck, the mod manager that was REDdeck. Needs REDbridge 0.10.0, as before.

- **REDdeck is now EDGEdeck** (REDcode issue #9). Install, Uninstall, Pack and Install and the first-run game folder offer look for the mod manager as `edgemodders.edgedeck`, and the messages and log name it EDGEdeck. With only the old `edgemodders.reddeck` installed, REDcode installs directly, as with no mod manager. The check for a REDdeck older than 0.21.0 is gone, since every EDGEdeck release has the API.
- **Use It and Set Game Folder change the game folder in use.** When the workspace sets its own `redcode.gamePath`, they now write that one; before, they wrote the user setting, which the workspace value hides, so the wrong folder stayed.

## 0.10.0 (2026-10-16)

C5 V4, the LocKeys view, is done and hand-tested, with REDcode issues #6, #7 and #8 and REDbridge issues #5 and #6 for EDGEfab, EDGEmat and EDGEwave. Needs REDbridge 0.10.0.

- **The LocKeys view** (C5 V4): the game's on-screen texts, base game and Phantom Liberty, in any of its 19 languages, through REDbridge 0.10.0's `loc` methods. Search by `LocKey#123`, a secondary key or words of the text. The open project's own onscreens entries count and win over the game's. A click opens the entry in its onscreens file on its row, the project's to edit or the game's read-only. Copy LocKey, Copy Text, and Add to Project Onscreens, which copies the entry into the project's onscreens file (creating it, and naming it in an `.xl`, when there is none) and opens the table view on that row, with the file selected in the Project view. A hover on `LocKey#...` in tweak, YAML, JSON, Lua and Redscript files shows the text, and the CR2W editor shows it beside `LocKey#...` values and when hovering a search result. Setting `redcode.loc.language`.
- **REDmod custom sounds in the pack** (REDcode issue #8, for EDGEwave): with `redcode.pack.redmod`, the `customSounds` entries of `source/resources/info.json` go into the written manifest, and each entry's file is copied from `source/customSounds` to `packed/mods/<name>/customSounds`, as WolvenKit's pack does. Pack warns about a listed WAV that is missing, and about custom sounds in a plain pack, which the game does not play. Pack and Install, and Pack and Try, ask before installing a REDmod whose custom sound is missing. The Project view shows `source/customSounds` as Custom Sounds when the project has it.
- **Edit in Blender** (REDcode issue #7, for EDGEfab): a project `.glb` or `.gltf`, or a `.mesh` exported to Raw first, opens in Blender. Every save there exports the GLB with normals and tangents, and REDcode imports it into Archive until Blender closes. Blender comes from `redcode.blenderPath`, Program Files or a Steam library; a Blender REDcode finds is written to `redcode.blenderPath`, so the setting shows the one used. Checked with Blender 5.2.2: the export keeps WolvenKit's `submesh_NN_LOD_N` names, and the bridge imports it.
- **Pack and Try** (REDcode issue #7): pack, then into the hot folder for Red Hot Tools to reload in the running game, or Pack and Install when it is not there. REDnode's archive reload (REDnode issue #12) will take its place when it ships.
- `REDcodeApi` gains `packAndTry()` and `editInBlender(file)`.
- **The mesh viewer switches appearances** (REDcode issue #6): an Appearance list for a `.mesh`, and each submesh shows the material that appearance's `chunkMaterials` names for it.
- **A GLB's own textures**: a model that carries its materials and textures, such as one from Blender or a model service, opens with them, with Shading to switch to flat colours.
- **EDGEmat materials**: with EDGEmat installed, the viewer asks it to render the mesh's materials for the appearance shown (`renderMaterials`) and redraws when EDGEmat reports a change. Built to the API EDGEmat proposed; untested until EDGEmat ships it. Layered material preview moves to EDGEmat, so REDcode does not build it (C6).
- **A GLB can become a new mesh.** Import from Raw on a `.glb` or `.gltf` with no `.mesh` at its path asks for a template: a game mesh to start from, whose materials and appearances the new mesh keeps. WolvenKit only imports a model over an existing mesh, so REDbridge 0.9.0 copies the template there first. The log lists the submeshes, the GLB's materials and how appearances were sized. `REDcodeApi.importFile` takes `{ template }` and returns the same `mesh` report; MCP `project_import` takes `template`. From REDbridge issue #5, for EDGEfab and EDGEmat.
- **Import from Raw takes sound effects again**, as WAV files named after the sound's hash (`832549876.wav`, from Copy Hash in the sound list). REDbridge 0.9.0's `sound.importWavs` writes the changed `.opuspak` and a new `sfx_container.opusinfo` into `source/archive`, keeping earlier replacements. A folder import takes every such WAV under it. The API's `importFile` does the same. Voice lines (`.wem`) cannot be imported yet. MCP tool `sound_import`. An import through the API, such as EDGEwave's Into the Game, shows its result in the Project view as Import from Raw does, a sound's `.opuspak` selected.

## 0.9.0 (2026-10-15)

C5 V3, the TweakDB view, is done and hand-tested. Needs REDbridge 0.8.0.

- **An API for other extensions** (REDcode issue #4, for EDGEwave). `activate()` returns `REDcodeApi` version 1 (`src/api.ts`, docs/api.md): the bridge, the game folder, the open project and its changes, the game's sound effect index with event names, any sound by reference as audio a webview decodes (WAV for sound effects and Opus, Ogg Vorbis for `.wem`), import of a raw file, and pack.
- **Open in EDGEwave** in the audio player and the sound list runs EDGEwave's `edgewave.openSound` with the sound now playing, and offers to install EDGEwave when it is missing.
- **Import from Raw no longer offers `.wav`**, and Export no longer offers `.opusinfo` (REDcode issue #5). WolvenKit's library imports nothing from a WAV (its `ImportWav` only logs "Use WolvenKit to import opus.") and exports nothing from an `.opusinfo` without sound hashes, so both silently wrote nothing. Sound effect import will come through a REDbridge method over WolvenKit's `OpusTools`.
- **TweakDB view** (C5 V3). A TweakDB view in the REDcode sidebar lists record types with their counts and their records, with a filter that finds records by words of their path.
  - **The record page** shows a record's flats, with record links you can follow, Back and Forward, LocKey text, and resource paths that open the game file.
  - **New Tweak from This Record** writes a TweakXL YAML file into the project that clones or changes the record, with every flat listed and commented out.
  - **Hovering** a record path in `.yaml` and `.tweak` files shows its type and main flats.
  - **REDcode: Open TweakDB Record...** searches as you type.
  - The new tweak file is selected in the Project view, with its folders expanded, so you see where it landed.
  - It reads the game's TweakDB as shipped, through REDbridge 0.8.0. The first use loads it, in about 12 seconds.
- The third-party notices are in one file, `ThirdPartyNotices.txt` (vscode-jsonrpc, three.js, opus-decoder, libopus); `THIRD_PARTY_NOTICES.md` is folded into it.

## 0.8.2 (2026-10-15)

The first version on the VS Code Marketplace, as a Preview. Needs REDbridge 0.8.0.

**The extension is now `edgemodders.redcode-cyberpunk`** (it was `edgemodders.redcode`). The Marketplace refused 0.8.0 and 0.8.1 because the extension name `redcode` is taken by another publisher's extension for Core War's Redcode language. VS Code sees a new extension: install this one, then uninstall the old one; REDcode says so if both are loaded. Settings, commands and keybindings carry over, since their names start with `redcode.`. The extension's storage folder moves with the id, so run **REDcode: Install REDbridge** once more if REDcode downloaded the bridge for you.

## 0.8.1 (2026-10-15)

On Open VSX and GitHub only, as `edgemodders.redcode`. Needs REDbridge 0.8.0.

- The display name is now **REDcode for Cyberpunk 2077**. It did not get 0.8.1 onto the Marketplace: the name `redcode`, not the display name, was the conflict.
- The first-run game folder offer no longer activates REDdeck to ask for its game path; it asks only when REDdeck is already running, and stops once REDcode is deactivated. Activating REDdeck there raced a window reload, and VS Code warned that REDdeck's output channel went into a disposed store. Found while looking into an intermittent startup abort (exit code 134) of the development host, whose cause is still unverified.

## 0.8.0 (2026-10-15)

The first Marketplace release, as a Preview. C5 V2, the audio player, is done. Needs REDbridge 0.8.0. REDcode refuses an older bridge and offers Update REDbridge, which downloads it.

- **The game folder is found on first start.** When `redcode.gamePath` is not the game, REDcode offers the install REDdeck uses, or one it finds in any Steam library (from `libraryfolders.vdf`), GOG or the Epic launcher's manifests. **REDcode: Set Game Folder** lists the installs found or browses for one, and it is also a button in the empty Game Assets view. Before, a new machine got an empty Game Assets view with no hint.
- A REDcode release needs its REDbridge released first. `redcode.minBridgeVersion` in `package.json` is the one place the minimum is written. `scripts/check-bridge-release.mjs` runs in `vscode:prepublish`, so `vsce package`, `vsce publish` and `ovsx publish` stop unless the latest REDbridge release on GitHub is at least that version and has its Windows zip. `REDCODE_SKIP_BRIDGE_CHECK=1` allows an offline development build.
- Marketplace listing: marked Preview, a new README opening (what REDcode is, the credit to WolvenKit, what you need), more categories and keywords.
- **Audio player** (C5 V2).
  - A `.wem`, from the project or straight from Game Assets, opens in a player. It has a waveform you click or drag to seek, Play, Loop, the time, codec, channels and rate, and Save. REDbridge exports the `.wem` to Ogg into REDcode's cache, again only when the file is newer.
  - `.opus` files open in the same player. WAV, Ogg, MP3 and FLAC offer it under Open With and keep VS Code's preview.
- **Game sounds** (C5 V2). **REDcode: Browse Game Sounds**, also in the Game Assets `...` menu, opens the game's sound effect index, `sfx_container.opusinfo`. Clicking that file opens it too. It shows 73,139 sounds as a list of 16,127 events, each with its sounds as numbered variations.
  - Filter by event name, tag or hash. A click plays, the arrow keys step through the list, and Copy Hash and Save act on the sound now playing.
  - Each sound plays straight from its `.opuspak`, which is extracted into the cache on first use.
  - Event names need REDbridge 0.7.2 (`sound.events`, WolvenKit's event list for game 1.6, names for about 10,900 of the 16,100 events with sounds). On an older bridge the list shows hashes only.
  - MCP tools `sound_events` and `sound_extract`.
- TweakDB in the bridge client and the MCP server, ahead of the TweakDB view (C5 V3): `tweakTypes`, `tweakRecords`, `tweakRecord`, `tweakFlat`, `tweakSearch`, `tweakNames`, and MCP tools `tweakdb_types`, `tweakdb_records`, `tweakdb_record`, `tweakdb_flat`, `tweakdb_search`, `tweakdb_names`. Needs REDbridge 0.8.0.
- **Open With...** in the Project view's right-click menu: VS Code's editor picker, which only the Explorer offered, so a `.wav` in Raw can open in the audio player.
- The player plays through Web Audio from the decoded samples, not an `<audio>` element: VS Code's media build refused the game's Ogg Opus sounds there ("no supported source was found"), where Chrome plays them. VS Code's webview turned out to decode no Opus at all (`decodeAudioData` and WebCodecs refused it too), so REDcode decodes the game's Opus sounds itself with opus-decoder (MIT, libopus in WebAssembly) and plays them as 16-bit WAV, sample for sample the length WolvenKit's index records. Save still writes the original `.opus`. The decoder's notices are in `THIRD_PARTY_NOTICES.md`, with three.js's.
- README: an exported `.wem` is Ogg, not WAV.

## 0.7.0 (2026-10-14)

C5 starts: the mesh viewer. Needs REDbridge 0.7.0, as 0.6.1 did.

- **3D mesh viewer** (C5 V1). A `.mesh`, from the project or straight from Game Assets, opens in the CR2W editor on a 3D view, with **Tree** one click away: orbit, pan and zoom, a ground grid, wireframe, the bounding box, the LOD to show, each submesh on or off with its material and triangle count, and the size in metres. `.glb` and `.gltf` files, such as an export in Raw, open in the same viewer. The mesh is exported to a `.glb` in REDcode's cache through REDbridge's exporter, again only when the file is newer, so the view shows the saved file and refreshes after a save. Submeshes are coloured by material for now; textures come later. three.js is bundled into the extension, under its MIT licence, so nothing loads from the network.
- **Filter** in the Game Assets and Project views. The filter button in each view's title bar opens an input box, and the tree narrows to the matching files as you type. It does not leave the tree, as Search does. Words separated by spaces must all match. Plain words match anywhere in the path. `*` and `?` are wildcards (`ep1\weapons\*.mesh`, `*.inkatlas`). `/` and `\` are the same, and case does not matter. The folders on the way to the matches open by themselves, up to 300 matches, and single-folder chains fold into one row. The filter stays until **Clear Filter**, the button that appears next to it, and the message above the tree shows the pattern and the match count. Game Assets asks the bridge for the pattern's longest plain fragment and shows up to 5,000 files. Add to Project on a filtered folder takes only its matching files.
- **Copy path** hover button on files and folders in Game Assets and the Project view, and Copy Path in the Project view's right-click menu. Game Assets copies the game path. The Project view copies the full path on disk, of the project folder and its roots too. The status bar shows what was copied.

## 0.6.1 (2026-10-14)

Needs REDbridge 0.7.0; `redcode.extractToProject` needs 0.7.1 and says so on an older bridge.

- `redcode.extractToProject` for REDdeck (REDcode request #1): `{ archive, paths, overwrite? }` extracts resources, by game path or hash, from a mod's `.archive` on disk into the open project's `source/archive`, and returns `{ written, kept, failed }` with project-relative paths. Files the project already has are left alone and listed as kept unless `overwrite` is set. REDdeck calls it by name to offer Add to Project on the resources inside a mod's archives. MCP tool `archive_extract_from_mod`. Needs REDbridge 0.7.1 (`archive.extractFromMod`).
- When the old REDcode Core extension is still installed or still loaded, REDcode says so and offers to show it and to reload the window, instead of failing to start with "already registered" errors and missing views. Found when 0.6.0 was installed into windows that still had REDcode Core 0.3.1 loaded.
- Project view: PNG, JPG, BMP and TIFF files open in REDcode's texture viewer, with the checkerboard behind transparency, Fit, 1:1 and Pixels. In VS Code's own preview a black texture on a dark theme could not be seen. Elsewhere in VS Code those formats keep VS Code's preview; REDcode Texture is offered under Open With. PNG, JPG and BMP need no bridge.

## 0.6.0 (2026-10-14)

C4 done: a mod exported, edited, imported, packed, installed and started from REDcode. Needs REDbridge 0.7.0 or newer; the extension refuses an older bridge and offers Update REDbridge.

**The extension is now `edgemodders.redcode`, named REDcode** (it was `edgemodders.redcode-core`, "REDcode Core"). Everything REDcode does lives in this one extension, and the id cannot change once it is on the Marketplace, so it changes now. VS Code sees a new extension: install this one, then uninstall REDcode Core. Settings, commands and keybindings carry over, since their names already start with `redcode.`. The extension's storage folder moves with the id, so run **REDcode: Install REDbridge** once more if REDcode fetched the bridge for you (a bridge you pointed `redcode.bridgePath` at is not affected).

- Project view: a click on a file REDcode has no editor for opens it the way VS Code would, so an exported `.png`, `.jpg` or `.wav` in Raw shows in VS Code's own preview and a `.gltf` in the text editor; it opened everything as text and failed on images. `.tga` and `.dds` open in REDcode's texture viewer (REDbridge 0.7.0), since VS Code cannot show them.
- **Export to Raw** and **Import from Raw** in the Project view, on files (also as hover buttons) and folders. Export writes a game file under `source/archive` to the same path under `source/raw` through WolvenKit's exporter: glTF for meshes, with their material textures, an image for textures, WAV for sounds, and the other types WolvenKit converts; other files stay with Open as JSON. Import brings a raw file back, and the file it replaces keeps its settings (`redcode.import.keepSettings`): a texture keeps all its setup, flags included, which WolvenKit's import alone does not. A folder import takes only re-imports, the newest raw file per game file, so the material textures a mesh export writes into `raw` do not turn into new game textures in the mod. A file open in the CR2W editor reloads after an import. Settings `redcode.export.textureFormat`, `redcode.export.meshFormat` and `redcode.export.meshMaterials`. Needs REDbridge 0.7.0.

## 0.5.0 (2026-10-14)

C4's first half: a mod packed, installed and started from REDcode. Needs REDbridge 0.6.1 or newer; the extension refuses an older bridge and offers Update REDbridge.

- Install, Pack and Install, Uninstall and Run Game. With REDdeck 0.21.0 or newer installed, Install hands the packed project to REDdeck, which adds it as a mod (version dev), refreshes the same mod on every later install and deploys it with its own manifest, conflict check and undo; REDcode asks first when other mods have changes waiting. Without REDdeck, Install copies `packed` into the game itself, records the files in the project's `.redcode/installed.json`, backs up any file that was already there and puts it back on Uninstall. **Install to the Hot Folder** sends the archive to `archive/pc/hot` when Red Hot Tools is in the game. **Run Game** starts it through Steam for a Steam install, else the exe, with `-modded` for a REDmod project (`redcode.launch`).
- The bridge commands name REDbridge, as REDdeck's do: **REDcode: Restart REDbridge**, **Update REDbridge**, **Install REDbridge** and **Show REDbridge log** (the command IDs are unchanged, so keybindings keep working).
- The status bar shows the running bridge's version beside the file count; it was only in the tooltip.
- Pack: cleaning `packed` deletes its files and then the empty folders, so a folder that something has open (a File Explorer window, a terminal) no longer fails the pack with EPERM. Tweak files outside `r6/tweaks` are reported, since TweakXL does not read them there. Resources follow WolvenKit's rules exactly, checked against a WolvenKit pack of the same project: a `.tweak` file outside `r6/tweaks` is left out, and a REDmod gets its `.script` and `.ws` files under `mods/<name>/scripts`, which were dropped before. One deviation: `.tweak` files in `r6/tweaks` are packed, where WolvenKit leaves them out.
- Update bridge on a git checkout first looks for REDbridge processes from other VS Code windows on the same exe, which hold the files the build replaces, and offers to stop them. Without this the build failed with MSB3021. Those windows say the bridge is being updated elsewhere and restart it on the new build when the update finishes. A bridge that stops for any other reason shows a toast with Restart bridge and Show log.
- Pack: **REDcode: Pack**, the package button on the Project view, or the `redcode: pack` build task (Ctrl+Shift+B) packs the project the way WolvenKit does. `packed` is emptied first (`redcode.pack.clean`), `source/archive` becomes `packed/archive/pc/mod/<mod name>.archive` through the bridge, ArchiveXL files go beside it and other resources keep their paths under `packed`. `redcode.pack.redmod` lays it out as a REDmod instead. Paths with capital letters or spaces are reported. Needs REDbridge 0.6.1.
- Project view: the project is the root node, named after the project with the mod name and version beside it, and Reveal in File Explorer on it opens the project folder. Open in CR2W Editor is offered for textures only, since a click already opens the editor for everything else.
- Properties view: follows an editor that opens after every editor was closed. It listened to tab changes, which fire before the document is registered.

## 0.4.0

Needs REDbridge 0.5.1 or newer; the extension refuses an older bridge and offers Update bridge.

- Properties view in the REDcode activity bar: the selected node of the active CR2W editor in the same grid, editable, following the editor's selection; an edit in either place shows in the other.
- CR2W editor E5: a texture (`.xbm`) opens with its image above the grid and the setup fields selected. Game files open in the editor straight from the archives, read-only, through the `redcode-game` scheme: click a file in Game Assets, or Open in Editor; Open as JSON stays in the menu.
- Project view: hovering a file or folder shows Reveal in File Explorer and Delete buttons on the right, like Add to Project in Game Assets. Delete asks first, counting the files in a folder, and sends it to the Recycle Bin.
- Add to Project reveals what it added in the Project view, expanded down to the file (or the folder) and selected, since editing it is the likely next step.
- Install bridge and Update bridge: download the latest REDbridge release from GitHub into the extension's storage and point the bridge path at it, or pull and rebuild when the bridge runs from a git checkout. The bridge is stopped and restarted around the update and the versions are reported. A newer release is offered once per session (`redcode.bridgeUpdateCheck`), and a missing .NET 10 runtime is explained with a winget install offer.

- Bridge client: cr2w document sessions (open, getNode, patch, save, close, describeType, createInstance) for the CR2W editor, with a smoke step. Needs REDbridge 0.5.0.
- The CR2W editor: tree and property grid over a bridge document session, with undo, redo, save, backup and replay. Default for the CR2W file types in a project, and for .json and .csv files that are CR2W inside.
- CR2W editor: search across the file, and a table view for localization files with filter, inline edit, add and delete.
- CR2W editor, from the E3 hand test: the tree pane is resizable (drag the divider, double-click to reset), search hits wrap over two lines instead of being cut off, and Add row scrolls to the new row and focuses it.
- CR2W editor: the atlas view for `.inkatlas` files. The slot's texture with every part drawn over it, click to select, a parts list with filter, add and delete, and the rectangle edited in pixels with both the pixel and the UV rectangle written. Fit, 1:1, Pixels and Labels toggles, a slot picker, the tree one click away. Needs REDbridge 0.5.1, which writes textures the right way up; on 0.5.0 the texture viewer and the atlas view show them upside down.

## 0.3.1

- Publisher is now `edgemodders`, following the move to the Edgemodders organization. The extension id changes from `cyberbuildsai.redcode-core` to `edgemodders.redcode-core`, so VS Code sees a new extension: uninstall the old one after installing this version.

## 0.3.0

- Save JSON to Project: edit a project file as JSON and rebuild the game file from it. The file is read back and values the format did not keep are reported.
- TweakXL: language, grammar, comments, brackets and snippets for `.tweak` files.
- Texture viewer for `.xbm` files in the project and the archives.

## 0.2.0

- Project view over WolvenKit `.cpmodproj` projects, with New Project.
- Game Assets tree over the archives, expanded on demand.
- Add to Project and Extract to..., for files and whole folders.
- Open project files as JSON.

## 0.1.0

- Bridge client, status bar, log channel, Open game file as JSON.
