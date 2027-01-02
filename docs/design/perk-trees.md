---
title: Perk Trees
---

# Perk Trees

Agreed by the owner on 2026-12-30 with all four recommendations, and asked for by the owner the same day. PT0's test mods (`tools/probes/perk-trees`) ran in the game on 2026-12-31 and every step worked (PK-1 to PK-9 in `docs/testing.md`). PT1 is built. The facts come from reading the game's files and its decompiled scripts, and from those tests.

**The goal:** one editor in REDcode for two jobs.

1. Change the game's own perk trees, or refill one with new perks.
2. Design a new perk screen that looks as if the game's makers built it, circuits included, and open it from a mod.

## What the study settled

### The game's trees

| Question | Answer |
|---|---|
| Where are the perks? | In TweakDB: 198 perks, each with a place, an attribute, a tier, the perks it needs, an icon, texts and one to three levels. Five are in no tree |
| Where is the screen? | In one file, `new_perks.inkwidget`. All five attributes share one screen with 50 places. The Relic tree has its own with 9 |
| Who draws the circuits? | The screen file. Each place holds ready-made circuit pictures to other places. The game shows one when the perk at its far end needs the perk at this one |
| Can we count on that? | Yes. All 178 links in the game's trees have a circuit ready in the file |
| So what can change without touching the screen? | Which perk sits where, what it needs, its name, text, icon, tier, levels and effects. The circuits follow by themselves |
| What is the limit? | The attribute screen has circuits for 96 pairs of places. A link between any other two places works but shows no circuit. A place cannot be added or moved |
| Is there room for more perks? | Yes. Each attribute's tree has 8 to 17 empty places. The Relic tree has none |
| Can a brand new perk go in? | Another mod does it, by adding to the game's list of perk names while it runs. What a save does with such a perk, above all after the mod is removed, is not known |
| Can a perk cost more than one point? | Not through TweakDB. The game's script takes one point a level, and three for the Relic tree's main perks |

### The circuits

The pictures are in `perks_new.inkatlas` (today's trees) and `atlas_perks_connections.inkatlas` (the denser ones from the older screen). A circuit has three looks: not reachable, ready to buy, bought. The game does that by colouring the same picture, so a new screen can use the game's own pictures by their path. We copy nothing out of the game and ship none of its art.

### The mod the owner named

No mod in the Vortex library is called Shadowrunner. **Stealthrunner** (Nexus 7616) fits the description, and is the one studied here. It builds a whole perk screen in redscript with Codeware and opens it from the Character menu.

| Its way | What we take from it |
|---|---|
| Every perk's place and every circuit piece is typed into the code by hand: picture, turn, position | The editor does this work: draw it, and the code is written for you |
| Each half of a circuit takes the colour of the perk at its end. For that it ships its own recoloured copies of the game's circuit pictures | Colour the whole circuit, as today's game screens do. No copies needed |
| Loose circuits with no perk on them fill the empty space | The same, as decoration |
| Its perks spend the game's perk points, and its own code does what they do | Both as choices |

Its code and files are studied only, never copied.

## What a modder sees

**REDcode: Open Perk Trees**, with a picture of the real screen in the middle: the game's own cells, icons and circuits, read from the modder's own copy of the game.

### The game's trees

1. Pick a tree: Body, Reflexes, Technical Ability, Intelligence, Cool or Relic.
2. Drag a perk to an empty place, or onto another perk to swap them. Drag from one perk to another to make the second need the first. The circuit lights up. While you drag, the places that have a circuit to this one are marked.
3. Click a perk to change its name, text, icon, tier and levels in a panel. **Preview** shows the tree as not reachable, ready to buy or bought.
4. It is saved in the project as a TweakXL file that holds only what changed, with the texts in the same file. Pack as usual.

Two mods that change different perks work together. If both change the same thing, one of them wins.

### A new screen

1. **New Screen**: empty, or started from one of the game's trees.
2. Put perks anywhere: small, milestone and master cells, as the game has them. They snap in line with each other, and the circuits get as long as they must be.
3. Link two perks and the editor picks the circuit that fits. **Next Circuit** and **Turn** change it. Loose circuits can be put anywhere as decoration.
4. Set the title, colours, background, points and what each level does.
5. **Apply** writes the screen into the project, together with the changed trees.

What a level can do:

| Kind | For |
|---|---|
| The effects of an existing game perk | No code |
| Changes to V's stats, such as health or crit chance | No code |
| A call to the mod's own code, in redscript or in REDnode | Anything else |

## How a new screen runs in the game

The editor keeps the design in one file in the project and writes redscript from it. That script draws the screen through Codeware, keeps the bought levels in the save, and works for every player, with or without REDnode.

A mod opens it with one line of redscript. REDnode gets the same as a call from JavaScript, and is told when a perk is bought. REDnode's own way of drawing the game's UI cannot take clicks yet, so waiting for that would hold this up. It can take over the drawing later without changing the design file.

## Stages

| Stage | What | Done when |
|---|---|---|
| PT0 | Three small tests in the game, by hand-made files: move a perk and change what it needs; add a new perk, save, remove the mod, load; one small new screen with cells and coloured circuits | We know what works before the editor is built |
| PT1 | The editor shows the game's six trees as the game draws them | They match pictures from the game |
| PT2 | Change the game's trees | A changed tree plays in the game |
| PT3 | Draw a new screen, with circuits that pick themselves (built) | A screen can be drawn and saved |
| PT4 | Make for Game: the screen opens, perks are bought and kept in the save, effects work, REDnode can open it (built, first game run 2027-01-01, to be run again) | A new screen plays in the game |
| PT5 | New perks in the game's own trees (built, its game test to come) | A new perk plays in the game, and a save made without the mod costs no points |

PT0 needs a save the owner can lose: the second test may damage it. The steps are in [Testing](../testing.html), Perk Trees (PT0).

Read in the game's scripts while PT0 was written, for PT5:

- The game opens a perk for buying only when an attribute goes up or the perk before it is bought. In a save that has that perk already, a new perk behind it would never open by itself, so the script that adds it asks the game to look again.
- A save keeps a list of the perks that are open for buying, and the game only adds to it. A perk a mod gives another parent stays open there if its old parent was bought: it looks ready to buy, and the click is refused, since buying asks what it needs now. Seen in the game on 2026-12-31 (PK-5). For PT2: a small script beside the tweak closes such perks when a save loads (the game's `LockNewPerk`; built, not seen in the game yet). A save that never had the old parent does not show it. By the script, such a perk could even be bought while its new parent is not open yet (the check skips a parent that is not in the list; read, not seen), which is one more reason to close it.
- A save keeps a new perk by its name: bought under number 900, it was still bought when the mod gave it 901 (PK-8, 2026-12-31). So two mods do not mix up each other's perks as long as the names differ, and the editor puts the mod's name in front.
- Resetting all perks goes through the numbers 0 to 188 and no further. A new perk has a higher number, so it would stay bought and its point would not come back, unless our script sells it.

## PT1 as built

Built 2026-12-30: **Open Perk Trees**, one tab with the six trees. `src/perkTrees.ts` reads the game through REDbridge (`perkData`: the screen file, its styles, pictures and font, the perks from TweakDB, the texts) and keeps the result in REDcode's cache for the game build: about 30 seconds the first time, then at once. `src/inkLayout.ts` places the widgets of an `.inkwidget` file, `src/perkState.ts` holds the game's rules for cells and wires, `webview/perkDraw.ts` draws, `webview/perkTrees.ts` is the page.

What it took to match the game, measured on its own pictures at 3840 by 2160:

| Found | So |
|---|---|
| The game mixes its interface pictures in linear light | The page draws with WebGL into an sRGB picture. A plain canvas makes every faint colour too dark |
| The pictures hold their colours already multiplied by their alpha | Alpha is not multiplied in again. Doing so loses the glow around bought perks and the red haze above the line |
| Opacity in the styles goes to 1.5, and the game stops at 1 | So does the page |
| The levels of the tiers are 4, 9, 15 and 20 in TweakDB; the screen file says 16 | TweakDB's are used |
| Children of a canvas are drawn from the last to the first | The same here |
| A wire can ask about other places: it shows only when the perk there needs the same perk, or only when it does not | `shownWires` in `perkState.ts`; PT3's circuits need the same |
| The game's font in the screen is a plain TrueType file inside a `.fnt` | The page uses the player's own copy of it |

Next to the game's pictures all six trees have the same places, icons, wires and looks. On the two pictures with nothing in the way (Technical Ability at level 15, Relic), 94 and 96 of 100 pixels in the tree's area are within 8 of 255 of the game's, the game's mouse pointer counted as a difference. Left out on purpose: the shine the game puts around its brightest lines, which is an effect over the whole screen. "REQUIRES" above the attribute's button is larger in the game's pictures; that may be a text size setting (not checked).

## PT2 as built

Built 2026-12-31: the same tab changes the trees of the open project. `src/perkEdit.ts` holds the rules and writes the two files for the game (no imports of Node: the page uses it too), `src/perkProject.ts` the project's side, `webview/perkPanel.ts` the panel. The changes are in `source/perks/game.redcode-perks.json`. **Apply** writes `r6/tweaks/<mod>/perk_trees.yaml` and, when a save has to be put right, `r6/scripts/<mod>/perk_trees.reds`. **Back to the Game's** takes both out, and never a file the modder changed.

| What | How |
|---|---|
| Moving | Drag a perk to an empty place, or onto another to swap them. The places where the game has a line for everything that perk is joined to are marked in cyan |
| A place decides the kind and the tier | In all the game's trees each place has one kind of cell (small, large, diamond) and one tier, that of its row. So a moved perk takes both from its new place. The tier can then be picked by hand |
| Linking | Drag from the round handle on a perk to the perk that should need it, or **Add Need...** and **Add...** in the panel. A need that would go in a circle is refused, since neither perk could then be bought |
| A need with no line | It works in the game, and the player does not see it. The editor shows it dotted and says "no line" |
| What a level does | The game's own, what another of the game's perks does, or V's stats with numbers. Up to three levels: the game's tooltip has room for three |
| Another perk's effects | Copied into records of the mod's own, so that V can have both perks at once |
| Perks the game's scripts know by name | About 80. Part of what they do is in those scripts, and does not go along to another perk. The editor says so where it matters |
| Texts | In the tweak itself: the game's fields take plain text, as PT0's test showed. So no text file, and no need of ArchiveXL |
| A save made before the mod | The script gives back the points of a perk that was taken out or has fewer levels now, closes a perk V may not have yet, and opens what has become open. A perk V has bought stays |
| The mod taken out again | Nothing of ours runs then. The game keeps the perks it knows, each with the levels it knows; points spent on levels the mod added are gone (seen in the game, 2027-01-01, PG-9). A player gets them back by refunding such perks before the mod goes: say so on a mod's page |

Players need TweakXL, and redscript when there is a script.

## PT3 as built

Built 2026-12-31: **New Screen...** beside the trees makes a screen of the modder's own, empty or from one of the game's trees. Each screen is a tab and a file, `source/perks/<name>.redcode-perkscreen.json`, kept as it changes. PT4 brings it into the game.

| Part | File |
|---|---|
| Reading the circuits from the game's pictures | `src/circuitRead.ts` |
| Which circuit fits between two perks | `src/circuits.ts` |
| The design, its rules, and the screen as the painter takes it | `src/perkScreens.ts` |
| The picture, zoom, drags and the panel's place, shared with the trees | `webview/perkStage.ts` |
| The game's trees; a screen of one's own, and its panel | `webview/perkTree.ts`; `webview/perkScreen.ts`, `webview/perkScreenPanel.ts` |

| What | How |
|---|---|
| The circuits | The game has 105 pictures of them in two files. 97 can be read as one ribbon with two ends: where each end is, which way it points, and where its lines run straight. The others are decoration only and are not offered |
| A circuit that fits | A picture may be turned by quarters, mirrored, and made longer or shorter in the middle of its straight lines, so its plugs and corners keep their size. One with small print is never turned or mirrored. So there is a circuit between any two perks that are not too close, and perks need not stand at certain distances |
| Which one comes first | The shortest way with the least changed about the picture. A screen that starts from one of the game's trees has the game's own circuits at the game's own spots, all 172 of the five attribute trees, and each stays while its two perks stand as they did. On the Relic's tree four of the six links have pictures the editor cannot read, so it picks those |
| Circuits keep clear | Of other perks and of each other, as far as they can. They are picked again while a perk is dragged. One the modder picked stays as long as it fits |
| By hand | **Next Circuit**, **Previous**, **Turn**, **Automatic**. A loose circuit is a decoration: turned, mirrored, longer, and lit as locked, ready or bought |
| Perks | Five sizes: small, medium and large as on the attributes' screens, and the Relic's two. Up to ten levels. A level does what one of the game's perks does, changes stats, or is left to the mod's own code |
| Moving | A dragged perk snaps in line with others, those it is linked to first; Alt turns that off. Shift and a drag picks several |
| Colours | One each for bought, ready and locked. The rest of a cell and its circuits follow them: as bright as in the game, and greys stay grey |

## PT4 as built

Built 2026-12-31: **Apply** writes the screens beside the changed trees: `r6/scripts/<mod>/perk_screens.reds` with all screens of the project, and `r6/tweaks/<mod>/perk_screens.yaml` when a level does something by itself. **Back to the Game's** takes both out again. Players need redscript and Codeware, and TweakXL for the second file. No game file is replaced, and nothing of the game is in the two files: pictures, colours and sounds are asked for by name.

| What | How |
|---|---|
| The code | `src/perkScreenScript.ts` writes it. Each mod's script is a module of its own, `EdgePerkScreens.<mod>`, so mods made here stay out of each other's way |
| Opening | A button on the Character screen above the game's own, or none (**In the game** in the screen's panel). The mod's code opens it with one line, from a menu or while playing |
| Buying | The confirm key buys a level, the secondary one gives the last back, the middle mouse button too, and **Reset** gives all back after a second press. A perk that another bought one needs cannot be given back |
| Points | The screen's own: so many at first and for each of V's levels, and more from the mod's code. Or the game's perk points or Relic points |
| In the save | Each bought perk by its name, its level and the points it cost. A perk or level that a newer version of the mod no longer has gives its points back at the next load |
| What levels do | Switched on when bought and again each time V comes into the game, since the game does not keep that |
| Texts | A level taken from the game shows the game's own text, in the player's language. A title, name or text that is a LocKey (`LocKey#123`) is looked up too |
| When it does not open | Behind a loading screen, in the main menu, or while another such screen stands: the call gives `false`. Codeware shows one at a time, and one that never closed would keep its place until the game ends. So one that stands while another save loads is cleared away |
| Taking the mod out | The screen's own points and perks are gone with it. The game's points that were spent stay spent, so the panel says to reset first |

### For a mod's own code

In the mod's own redscript file, with `import EdgePerkScreens.<mod>.*`:

| Call | What it does |
|---|---|
| `Perks.Open(n"netrunning")` | Opens the screen |
| `Perks.Level(n"netrunning", n"perk_1")` | How often V has bought the perk |
| `Perks.Points(n"netrunning")` | The points left |
| `Perks.GivePoints(n"netrunning", 1)` | Gives points |
| `Perks.Reset(n"netrunning")` | Gives every perk of the screen back |
| The event `EdgePerkScreens.<mod>.PerkChanged` | Codeware's callback system sends it for every level bought or given back: `screen`, `perk`, `level` |

A small script that hears the event is in the repo, `tools/probes/perk-trees/own`.

From REDnode, with no script of one's own (not tried in the game yet):

```js
api.$static("EdgePerkScreens.my_mod.Perks", "Open;CName", "netrunning");
quests.watch(["my_mod_netrunning_perk_1"], ({ name, value }) => console.log(name, value));
```

Every perk's level is also a quest fact, `<mod>_<screen>_<perk>` in small letters, for quests and for other tools.

## PT5 as built

Built 2026-12-31: **New Perk** in the panel of each of the game's trees. Click the empty place it goes to, and give it a name, an icon, a tier, levels and needs as any other perk. It can be moved, swapped and linked like the game's own. Players need TweakXL, redscript and Codeware for it.

PT0 showed that a save keeps a new perk by its name, and that a save made without the mod loses it with its points. So the script does three things beside the tweak (`src/perkNew.ts` writes it, into the same `perk_trees.reds`):

| What | How |
|---|---|
| The name | A perk's name in the game is `<mod>_perk_1`: its record, its entry in the game's list of perks, and a quest fact. The list is filled at each start, with numbers that begin at a place of the mod's own and go around what is taken. Only the name is kept in a save |
| A save made without the mod | Each new perk's level is also in its quest fact, which such a save keeps (to be seen in the game: PR-10). At the next load with the mod the script buys back what is missing, without taking points again, and clears away the nameless entry the game left behind |
| Reset | The game's own reset ends at the last number of its own list. The script gives the new perks back after it |

| For the modder | |
|---|---|
| Stats of one name | The game calls some stats the same: **Health** is also the name of Poise. The record's own word stands beside each of them |
| Names are not used twice | The perks file remembers every new perk that was applied (`born`). A new one gets the next free number |
| Taking one out after Apply | The mod gives its points back to saves that have it, so the perk stays under **Taken out** in the panel. **Forget** drops it for good, for when nobody has played with it |
| What a level does | The same choices as for the game's perks, and **Own Code**: nothing by itself |
| For the mod's own code | `import EdgePerks.<mod>.*`, then `TreePerks.Level(n"perk_1")` says how often V has bought it. Or the quest fact `<mod>_perk_1` |
| The Relic | Its tree has no empty place, so one of the game's goes out first. A new perk there costs one Relic point a level |

## Agreed

| # | Question | Agreed |
|---|---|---|
| 1 | What runs a new screen? | Redscript with Codeware, written by the editor, with a REDnode call on top. Every player can use it, and it can be built now |
| 2 | How does the player open it? | A button on the Character screen by default. A mod can turn that off and open it from its own code |
| 3 | Which points does a new screen spend? | Its own, given out by the mod, by default. If the mod is removed, no perk points are lost. The game's perk points as the other choice |
| 4 | May the editor replace the game's perk screen file, to add places and circuits there? | No, not at first. Only one mod at a time can replace that file, so two such mods would break each other. Somebody who needs more places makes a new screen |

## Not checked

- PT4 in the game: seen on 2027-01-01, but for the box behind the text beside a perk and a screen asked for while the game loads, both mended since. The steps are PO-1 to PO-14 in [Testing](../testing.html).
- PT5 in the game: the new perks show, unlock and take effect (2027-01-01). Their quest facts stayed 0 and a call from REDnode ended the game, both mended since and not seen again there. Above all, whether the quest facts of a perk survive a save made without the mod, and whether what is missing is then bought back. The steps are PR-1 to PR-12 in [Testing](../testing.html).
- What happens to points already spent on a perk that a mod takes out of its tree: PT2's script gives them back (seen in the game, 2027-01-01, PG-3).
- Whether **Custom Perk Framework** (Nexus 26771), which lists other mods' perk trees in one window, is worth supporting as another place to open a screen.
