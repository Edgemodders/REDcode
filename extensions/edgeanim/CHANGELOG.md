# Changelog

What changed in each EDGEanim release. Changes are grouped as **New**, **Changed**, **Fixed** and **Other**.

## Unreleased

**New**

- When REDnode is in your game and EDGEanim's app for the game is not, EDGEanim says so and offers **Install**: it gets the app from its GitHub release and puts it in REDnode. The app plays your animations in the running game, on a character or on V. **Don't Ask Again** turns the offer off, and **EDGEanim: Install or Update the App for the Game** in the Command Palette does it at any time.
- When the app in your game is an older one, EDGEanim offers **Update**, with **What's New** and **Not This Version**. It asks GitHub at most once a day.
- With EDGEdeck (the version after 0.37.1), the app is added to EDGEdeck and only that mod is deployed, so your other changes there keep waiting. Without it the app is copied in. An app another mod manager put in the game is left to that manager, and EDGEanim opens the page to get the new version from.
- **Pack and Play** at the top of the Project view, REDcode's own command: it packs the open project and gets it into the game, with no trip to REDcode's side bar.
- In EDGEkit, a book at the top of EDGEanim's side bar opens EDGEanim's own section of the wiki (EDGEkit's next release).
- Other EDGE tools can open the game's `.anims` files in EDGEanim: **Open In...** in REDcode's Game Assets, and a file shown in EDGEdb.

**Changed**

- With the next REDcode, the animation editor can show two or four views at once: V's eyes, the Action Camera, an orbit, and flat front, side and top views. The panel on its right hides like a drawer (**P**).
- With the next REDcode, the animation editor shows a bone's position in numbers to copy and paste, also between the two people of a pair, and has **Hold Here** for a hand or foot, **Auto Key** for V's camera, eases on new camera clips, and **H** to hide the tracks.
- With the next REDcode, the animation editor calls the whole thing an **animation** and a piece on a track a **clip**, Ctrl+S applies what waits on the timeline, and the timeline's **Add** dropdown is in two groups.
- The funnel on a view is filled in while its filter is on, with `filter` beside the view's title where there is room, and a folder you fold under a filter stays folded.
- The wiki's books open their page in a tab of the editor, not in your browser, and go to EDGEanim's own section: https://edgemodders.ai/wiki/edgeanim/

**Fixed**

- A filter left on an empty view, such as the Desk before its first animation, is named above the view.
- Ctrl+Z in Create's text boxes takes back what you typed there.

## 0.1.1 (2026-12-21)

A safety fix for animations carried between the Library, the Desk and a project, and Filter on every view. Needs REDcode 0.10.20 or later.

<!-- nexus
Fixed: A tampered animation from someone else's Library item can no longer delete a folder outside your project
Fixed: A folder you opened is open again after you clear a filter
New: Filter on the Desk, Project and Library views, as Animations has, from the view or the Command Palette
Changed: The line above a view shows the filter, and an empty list says the filter emptied it
Changed: A button reached with the keyboard shows a cyan ring
Needs: REDcode 0.10.20 or later
-->

**New**

- **Filter...** on the Desk, Project and Library views, as Animations has: it narrows the list by every word in a name, a folder or who a clip is for, and stays on until **Clear the Filter**.
- The Command Palette has **Filter the Desk...**, **Filter the Project...**, **Filter the Library...** and **Filter Animations...**, which work from anywhere; the views' own buttons are no longer in it.

**Changed**

- The Filter box narrows the list as you type and opens on the words you typed last; an empty box clears.

- The line above a view shows the filter, such as `Filter: "wave"`, and an empty list says the filter emptied it, in the same words as REDcode's views.
- A button reached with the keyboard shows a cyan ring, so it no longer looks switched on (the EDGE tools' shared button file).

**Fixed**

- An animation or pair from someone else's Library item, or one carried from the Desk to a project, can no longer make EDGEanim delete or write a folder outside the Desk or the project: a clip's or a pair's name now comes from its file name, letters, digits, _ and - only, and every copy checks it stays inside the project (reported by a modder).
- A folder you opened in Animations is open again after **Clear the Filter**, where it came back shut, and a folder or clip you shut on the Desk, Project or Library is shut again after it; while a filter is on, they open to show what matches.

## 0.1.0 (2026-12-20)

The first release. Needs REDcode 0.10.20 or later.

<!-- nexus
New: An animation editor for Cyberpunk 2077 mods, from an icon of its own in VS Code
New: Start from a figure standing still, a GLB of yours, or a copy of one of the game's 14,016 animation files
New: Pose by clicking the body, on a timeline with layers, blends and Blender both ways
New: Two people moving together, placed and held by hand, written for the game with a script to call
New: A Desk for work in progress, your project's animations, and a Library shared by every EDGE tool
Needs: REDcode 0.10.20 or later
-->

**New**
- EDGEanim's own icon in the activity bar, over REDcode's animation editor.
- **Create**: press New for a figure standing still, ready to pose and animate, for a man, a woman, a big man or V. Or describe a movement and press Make, which says its price first.
- **Desk**: what you are working on, kept outside any mod until you are ready. Add to Project, Add to Library and Remove are on each animation, and Import a GLB on the view.
- **Project**: every animation in the open mod, its exit clip under it, the two of a pair named, and a dot on one with changes not applied yet.
- **Library**: the animations in your EDGE Library, to watch, add to a project or edit on the Desk.
- **Animations**: the game's own animation files, by folder and with a filter. Click one to watch it, or edit a copy on the Desk: the pencil on its row, or **Edit a Copy** in the animation editor.
