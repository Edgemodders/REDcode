---
title: Theme Editor
---

# Theme Editor

Asked for by the owner on 2026-12-31 and agreed the same day, with all four recommendations. **Fonts** were added at the owner's ask later that day. The background (TH1), the colors (TH2), TH3 and the fonts (TH3b) are built. The facts come from the game's files (game 2.5), its decompiled scripts and tests in the game (TH-1 to TH-5).

**The goal:** one editor in REDcode, **REDcode: Open Theme Editor**, for three jobs.

1. Give the game's menus and HUD a new set of colors.
2. Change the background behind the pause screens (inventory, cyberware, character and the rest), to a gradient or a picture.
3. Change the fonts of the menus and the HUD, and how large their text is.

## What the game does

### Colors

- Most of the interface takes its colors from one list, `main_colors.inkstyle`: 92 colors with names such as Red, Blue, PanelRed and FaintBlue. Change Red there and everything that uses Red changes.
- We counted 36,868 visible parts in 547 menu and HUD files:

| Where a part's color comes from | Share |
|---|---|
| The list, for certain | 64% |
| A style of its own, some of which lead back to the list | 20% |
| Fixed in the file. Most of these are white pictures; about 1,440 parts (4%) are a real color | 16% |

- Some screens keep many colors of their own: the perk screen (80), enemy health bars, item rarities, the breach minigame.
- A few colors are written in the game's scripts or in animations, such as the quest tracker's flash. They stay the game's until we change them one by one.
- 22 of the 92 colors are brighter than white on a normal screen. That is the game's neon glow.
- The three color-blind settings, Johnny's scenes and a few story scenes each have a list of their own, which takes over while it is on.

### The background

- All these screens share **one picture**, `menu_bg_texture.xbm` (with a smaller copy for lower resolutions): dark red at the top left, nearly black at the bottom right, with faint lines. The game lays it behind the menu and darkens the edges. None of the other screens we looked at has a background picture of its own.
- The perk screen lays a second, near copy of the picture over it.
- The Escape menu and the main menu also have the red panel, a picture the [Startup Editor](startup-editor.html) changes.

### The fonts

We counted 9,254 texts in the same 547 menu and HUD files:

| Font | Share of the texts | Where |
|---|---|---|
| Raj | 93% (Medium 46%, Regular 28%, Semi-Bold 17%) | Nearly everything a player reads |
| Arame | 5% | The small code-like lines that decorate the screens |
| Blender | 2% | Some headings |
| Orbitron, Digital Readout, Industry, Arial | Under 1% each | Single places |

- A font in the game is a family file with its weights, and each weight is a plain TTF or OTF file inside a file of the game's. So a modder's font needs no conversion.
- Russian and Ukrainian use a Raj of their own. Chinese, Japanese, Korean, Thai and Arabic have their own fonts. The other 15 languages share Raj.
- About half of the texts take their weight or size from the same list as the colors: body text, headings, readable text in four sizes, titles, subtitles.

## What a modder sees

A tab with the colors on the left, a preview in the middle and the picked color on the right.

**Colors**

1. At the top, the few that make the look: **Main** (the game's red), **Second** (its blue), **Highlight** (its yellow), **Good** (its green), **Dark** (the panels) and **Text**. Change one and all its lighter, darker and fainter kinds follow, each as far from it as in the game.
2. Under it, all 92 by name in groups, for changing one by itself. One changed by hand no longer follows, and says so.
3. Each has a **Glow** beside its color.
4. Colors that mean something are in a group of their own and stay as they are until changed: damage types, item rarities, enemies.
5. **Start From**: the game's own, some ready sets of ours, or a picture to take the colors from.

**Preview**

1. The game's real screens, drawn from the modder's own copy of the game: the HUD, the Escape menu, the inventory, cyberware, the character screen. Sample items stand where the game would fill in the player's.
2. Click anything in it to pick the color it uses. Pick a color in the list and everything that uses it lights up.
3. **Before** shows the game's own colors while it is held.

**Background**

1. **Gradient**: two to five colors, dragged on the preview, straight or round. The game's faint lines can stay on top.
2. **Picture**: any image, moved and scaled in the frame, with **Darker** and **Blur**.
3. **Edges**: how dark the edges are.
4. The perk screen's own copy changes along with it.

**Fonts**

1. A row for each of the game's fonts, by what it is for: **Main** (Raj), **Code** (Arame), **Headings** (Blender) and **Others**. Each shows a sample line in its font.
2. **Choose Font...** takes a `.ttf` or `.otf` file, or **From This PC...** a font installed on the PC. A font with several weights fills them all; each can be picked by hand.
3. **Size** makes all its text larger or smaller. (The game's own sizes one by one were planned too, and left out: see TH3b as built.)
4. The preview shows it at once, with a warning on a text that no longer fits its box.
5. **Languages**: which letters the font has. The editor names the languages it cannot write.
6. A line says that the font goes into the mod, so its license must allow sharing it.

**Apply** writes the theme into the project. Pack and install as always. **Back to the Game's** takes it out again.

## How it works

| Part | Way |
|---|---|
| Colors | A changed copy of the game's list in the mod, made from the modder's own game on **Apply**. The first plan, a small script that changes the list as it loads, does not work: when a script is handed the list, the colors are no longer in it to be found (TH-1, 2026-12-31). A replaced list works (the same test). Two mods that replace the list cannot both win, and after a game update the theme is applied again so that it holds the game's new values |
| Screens with colors of their own | The same way, with their own lists |
| Fixed colors | Not in the first version. Later by changed copies of the few files where it shows |
| Fonts | A family's weights point to our font, at a path of our own, by the same script, as the family loads. If the test fails: our font at the game's own path. The script way works in the game, and so does the other (TH-3, 2026-12-31). Sizes and weights change with the colors, in the same list |
| Background | A new picture at the game's path, in both sizes, and the perk screen's copy. This replaces the game's file: we found no other way. Two mods that change the background cannot both win |
| Preview | The drawing that Perk Trees has, moved into a part that all these editors share. It must learn borders, scrolling lists, circles, grids and text with styles, and colors brighter than white |

The theme is one file in the project, so the editor opens again as it was left, and a modder can send it to another.

## Stages

| Stage | What | Done when |
|---|---|---|
| TH0 | Tests in the game: the script changes Red as the list loads, an open menu changes at once or after it is opened again, a font of ours by script and by replacing a file, larger text, a new background picture shows in the inventory, cyberware and character screens | We know the way for each |
| TH1 | The background: gradient, picture, edges | A gradient made in REDcode is behind the inventory |
| TH2 | The colors, with a preview of the Escape menu and the HUD | A whole new set shows in the game's menus and HUD |
| TH3 | The inventory, cyberware and character screens in the preview, picking by a click, the screens with colors of their own | What the preview shows matches a picture from the game |
| TH3b | The fonts and text sizes, with the preview | A chosen font is in the game's menus and HUD, and Russian and Japanese still read |
| TH4 | **Try in Game**, in another form than planned: switch between versions of a theme in the running game. A color that changes while it is edited is not possible (TH-9, below). Agreed by the owner and built on 2027-01-01; its test in the game is TH-10 | Two versions of a theme, switched in an open inventory without a restart |

## TH1 as built

Built on 2026-12-31. **REDcode: Open Theme Editor** opens a tab with the menu background.

| Part | How it is |
|---|---|
| Kinds | **Game's Own**, **Gradient**, **Picture**, and seven ready gradients of our own under **Start from** |
| Gradient | Two to five colors on a line, straight or round. The line's ends and the colors are dragged on the preview, or moved with the arrow keys. Colors blend in OKLab, so the middle does not go grey |
| Picture | PNG, JPG, TGA, DDS, BMP or TIFF, copied into `source/raw/theme`. Dragged on the preview, sized with the wheel. Where it does not reach, or is see-through, the gradient shows |
| Game's lines | The game's own faint lines, taken out of its picture and drawn in the color they lie on, 0 to 200% |
| Dark edges | Darkens our picture, on top of the game's own darkening. Making the edges **lighter** than the game's waits for TH0: that darkening is in a settings file for all menus (`composition_params.inkfullscreencomposition`), and we have not seen yet which screen uses which |
| Too light | A line says so when the text would be hard to read |
| In the game | The background shows behind every screen (TH-2, 2026-12-31) |
| Preview and file | One painter (`src/backdrop.ts`) makes both, so they match. The large ones are painted in a thread of their own |
| Apply | Five textures: the background in two sizes, and the perk screen's copy in three. About 25 s |
| The perk screen | Its copy is 0.81 as bright as the background (measured in the game's files), and the game does not darken its edges (measured in pictures of the game). Only that part of its sheet changes |
| Kept in | `source/theme.json`. A file changed by somebody else is named before it is replaced, and stays when the theme is taken out |

Found on the way: the import of a picture multiplies see-through colors by their opacity in linear light, where the game's own files have it done in display values. The perk screen's sheet is prepared for that, and comes back within 0.03 of 255.

## TH2 as built

Built on 2026-12-31. The editor has two parts, **Colors** and **Background**, with one Undo over both.

| Part | How it is |
|---|---|
| Main colors | Six. Most of the game's list follows them: 70 of its 103 colors, and since TH3's third part six more of the city on the map. One follows by its distance in OKLab: as much darker, paler and turned in hue as the game has it from its own main color. A color with nothing changed keeps the game's exact numbers |
| All colors | By group, with a **Filter**. Damage, enemies, hacking and the map's travel colors are groups of their own and stay the game's. One set by itself has a dot and a **Reset** |
| Glow | 100 to 200%, beside each color. A color that glows more than its main color keeps doing so |
| Start from | The game's own, six sets of ours with the names of the ready backgrounds, and **From a Picture...**: its strongest hues, made light enough to read, and its dark. The picture does not go into the project |
| Hard to read | A line under the preview says so: a main color too close to Dark, or Main and Highlight too much alike |
| Preview | The Escape menu and the HUD, drawn from the modder's own game (`src/themeRead.ts`, about 10 s the first time). What scripts fill in while the game runs is ours: the menu's lines, a map, a quest, 24 rounds |
| Picking | A click picks the color of the smallest piece there. Pieces that take a color get an outline while the mouse is on its row |
| In the game's files | One: a changed copy of `main_colors.inkstyle`. A life path's own version of a color stays, unless it is the same as the usual one |
| Apply | A moment for the colors. The background is painted again only when it changed |

## TH3 as built, first part: what is outside the list

Built on 2026-12-31. The red pictures and the style files with colors of their own follow the six main colors too.

| Part | How it is |
|---|---|
| Pictures that are red themselves | Of all the pictures these screens show, four sheets: the band behind the Escape menu and the main menu (with Phantom Liberty and without), the difficulty cards of a new game, and the screen after a death. Only the red parts of a sheet are repainted; the logos and photos beside them stay. Nine textures |
| How a pixel changes | By the main colors on either side of its hue, each as far as it is near, so there is no seam between a red and an orange. Greys go with **Dark** and **Text** |
| Style files | Seventeen that hold colors of their own: perks, backpack, journal, breach minigame, ripperdoc, pop-ups, tooltips, health bar, minimap, the license screens, Phantom Liberty's credits and the like. Each color follows the main one it is nearest to in hue |
| Stay the game's | Item rarities, damage, enemies' name plates, the corporations' and the world's screens, vehicles, scopes and breach notices: there a color means something, or belongs to somebody |
| One color by itself | Moves nothing here. Only a main color does |
| Preview | The graphics card repaints the same parts while a color is dragged, about 30 pictures a second. A click on a piece with a color from another file picks the main color it follows |
| Apply | About 40 s the first time, since the game's pictures are read; a moment when the main colors are the same |

Checked: the textures that Apply made were read back and lie 2 of 255 from what was meant for the band, and under 1 for the death screen. Very strong reds that no picture of these has can lie up to 50 of 255 off. Not seen in the game yet.

## TH3 as built, second part: three more screens

Built on 2026-12-31. **Inventory**, **Cyberware** and **Character** stand beside **Menu** and **HUD** over the preview.

| Part | How it is |
|---|---|
| Where they come from | The game's own screen files, as the first two do (`src/themeScreens.ts`). A game's worth of things is put into them: weapons, clothes, implants, points, six attributes. The body in the middle is left out, since it is a 3D figure in the game |
| Their background | The theme's own menu background, or the game's when there is none, so colors and background are seen together |
| States | One thing of each kind is shown as the mouse makes it (**Backpack** is under the mouse), and slots are shown full and empty |
| The layout | These screens use more of the game's panel rules than the ads and perk trees do: margins for every child, room shared out, grids, panels filled from their end. They are in `src/inkLayout.ts` behind the option `panels`, so the ads and perk trees draw as before |
| Picking | As before. A thin line or bar can be clicked a little beside it |
| Speed | About 18 s to read all five screens the first time, then about 12 ms to draw one |

Compared with pictures of the owner's game on 2026-12-31 (TH-5), and put right: texts in capitals where the game has them, the hub's five screens in its line, the names of the inventory's groups and its **Wardrobe** button, the character screen's quiet wires and the relic in its own blue.

## TH3 as built, third part: the city on the map

Built on 2026-12-31, after TH-5 showed that the map's houses stay red and its roads blue whatever the theme. The city there is a small 3D model whose materials have colors of their own (`src/themeMap.ts`).

| Part | How it is |
|---|---|
| Colors | Six more in the list, named **City Map**: **Buildings** and **Building Edges** follow **Main**, **Roads** and **Road Edges** follow **Second**, **Ground** and **Ground Lines** take the hue of **Dark** and stay as light as they are. Each can be set by itself, without glow |
| What is seen | The map's light makes a color much darker than its file says, about its third power (measured on pictures of the map). The editor shows and moves the color that is seen, and Apply works out the one to write |
| In the game's files | Eight: the houses, three landmarks, the roads and their edges, the ground and the cliffs. Only the colors in them change. The half clear red of roads that are seen through houses turns with the houses |
| Apply | About 20 s for the map when its colors change, since the road edges are a large file. Not again while they stay the same |
| Preview | A sixth screen, **Map**: the game's own filters, pins and texts over a city of ours made of boxes |

Checked: the eight files read back with REDbridge differ from the game's in their colors only. Seen in the game on 2026-12-31 (TH-8). The outlines of the districts each have a color of the list for themselves (Watson's is **Combat Red**), so they keep the game's until that color is set by itself. The emblems are pictures and stay.

Of what else TH-5 found pink with **Violet**, most is right: the perk points, the Level Up badge, cyberware's capacity, the heart of a favourite, the money sign and the tracked quest are **Highlight** colors, and Violet's Highlight is pink. An iconic weapon's card keeps the game's color on purpose. The account label in the Escape menu stays red; why is not found.

## TH3b as built: the fonts

Built on 2026-12-31. **Fonts** stands between **Colors** and **Background**.

| Part | How it is |
|---|---|
| The rows | Six: **Main** (Rajdhani), **Code** (Arame), **Headings** (Blender Pro), **Orbitron**, **Industry** and **Digital Readout**, each with a sample line. The plan had the last three as one row, but they look nothing alike |
| Choosing | **Choose Font...** takes one or more `.ttf` or `.otf` files, **From This PC...** the fonts that Windows has installed. Each of the game's weights gets the nearest of them. A click on a weight chooses for it alone. The files are copied into `source/raw/theme` |
| **Size** | One for each font, 50 to 200%. A new font starts at the size where its text is as wide as the game's, so that it fits where the game's fits. A line says how much wider the text is after a change, and warns from 8% on |
| How a size works | The font itself is made larger: it counts its lengths in units, and with fewer units to a line everything in it is larger. So a size reaches every text of that font, also those whose size a script or a screen sets |
| Not built from the plan | The game's own sizes one by one (body, small, readable, titles, subtitles). They reach only half of the texts, and would work against the size of the font |
| Languages | The game's file is the same for English and the other languages in Latin letters, so a font without their letters leaves gaps there. The editor names those languages. Russian and Ukrainian have files of their own: they get the font when it has their letters, and keep the game's when it does not. Chinese, Japanese, Korean, Thai and Arabic always keep the game's |
| In the game's files | A replaced font file for each weight, at the game's own path. So a theme with fonts needs neither redscript nor Codeware in the player's game |
| What is not taken | Collections (`.ttc`), web fonts (`.woff`), damaged files, and files over 12 MB. A font whose maker marked it as not to be passed on is taken, with a warning |
| The preview | All five screens, in the font as it will be. A click on a text picks its font |

Checked: files written by Apply were read back from the project over REDbridge. Both kinds of font have the width that was meant, and the rest of each file is the same as the game's. Seen in the game on 2026-12-31 (TH-6), in the menus and the HUD.

## TH4: Try in Game, what the game allows

The plan was a color that changes in the running game while it is edited. The game does not allow it (TH-9, two runs, 2026-12-31 and 2027-01-01):

| Tried | What the game did |
|---|---|
| Another list of colors, swapped into the running game | Nothing. It reads the list once, when it starts |
| Another file for a theme that is in the list, swapped in | Nothing, also after the theme was switched off and on, and after a save was loaded again |
| A theme in the list that was never on before | It had been read at the start as well |
| A script that changes the colors once the file is loaded (TH-1) | Nothing. The script finds no colors in it any more |
| **Switching between themes that were in the list at the start** | **The open menu changes at once, also back to the game's own colors** |

So the last row is what Try in Game can be built on.

**Agreed (the owner, 2027-01-01): versions.** In the Theme Editor, **Keep** saves the colors as they are now as a version with a name, up to eight of them. **Try in Game** puts them all into the game, which takes them at its next start. From then on a click on a version in REDcode changes the game's menus and HUD at once, and **Game's Own** brings the game's own colors back. A version that was changed after that is marked with **!** and needs another Apply, Pack and Install and start.

- It needs REDnode on the modder's PC. A player needs nothing, as before: after **Stop Trying**, Apply writes the one theme.
- It switches the colors of the list. The red pictures, the background, the fonts and the city on the map stay as they were at the start. Not checked: how much that shows when two versions differ a lot.
- **Stop Trying** takes the versions out of the project again. The game has them until the next Pack and Install.

Other ways, not recommended: leave Try in Game out, so that each look costs a start of the game; or look for the colors in the game's memory from a plugin, which breaks with game patches and can crash the game.

## Agreed

| # | Question | Agreed |
|---|---|---|
| 1 | Colors by a script, so a theme needs redscript and Codeware in the player's game? | Yes, but the test in the game showed that a script cannot do it, so the colors are a replaced list and need neither |
| 2 | Start with a few main colors that the rest follow, with all 92 underneath? | Yes. A whole new look takes six picks, and nothing is locked away |
| 3 | A player with a color-blind setting on: keep the game's colors for them? | Yes. Their setting is there for a reason |
| 4 | Johnny's scenes and the few story scenes: leave their own colors? | Yes for now. They can be a second set later |

## Not checked

- How a theme goes with another mod that changes the same list.
- In the menus two ways work: a family pointed to our font by a script, and a replaced font file. The HUD follows the second too (TH-6). A wide font makes long headings run onto their icons.
- Whether a font changes in the running game, or only after a restart.
- What the game shows for a letter that a font does not have.
- What the game shows of a font that holds all its weights in one file. We expect the one it starts with.
- Whether text drawn on screens in the world and in ads follows the same families.
- Which screen uses which of the game's darkening settings.
- Whether some colors sit in TweakDB. The four kinds of records we looked at hold none.
- The roads behind houses on the map, in the game.

### TH4 as built (2027-01-01)

One change from the proposal: the versions go into the project's own files, not into an archive of their own. Both would hold the game's list of colors, and the game takes only one of them.

| Part | Where |
|---|---|
| The versions (`versions`) and what was put into the game (`trying`: when, and with which colors) | `source/theme.json` |
| While trying, Apply adds one theme for each version and one for the game's own colors to the list, called `EdgeTry_<id>`. Each is a file with every color of the list, and none of its sizes and fonts | `listWithTries` and `triedTheme` in `src/themeProject.ts`; `edge\theme_try\<id>.inkstyle` in the project |
| The switch: `SetGlobalThemeOverride` and `ClearGlobalThemeOverride` of the game's UI system | The `redcode` REDnode package 0.6.0, asked through `theme-request.json` (`requestTheme` in `src/rednodeService.ts`) |
| The questions, Pack and Install, and what the line under the versions says | `tryInGame`, `stopTrying` and `switchTo` in `src/themeView.ts` |

The game says when it was started, so REDcode can tell that it was before the versions were put in. What it cannot tell: whether the project was installed since then. A click then changes nothing in the game, though the line says it did.

Checked by script: the list and the themes read back over REDbridge, with the list's own colors, sizes and ten themes as the game has them, and nothing left after **Stop Trying**.
