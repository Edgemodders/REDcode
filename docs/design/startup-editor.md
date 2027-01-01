---
title: Startup Editor
---

# Startup Editor

Asked for by the owner on 2026-12-31 and agreed the same day, with all three recommendations. **Your own start** was added at the owner's ask later that day. SU1 to SU4 are built (see each stage as built). The facts come from the game's files (game 2.5), its decompiled scripts, and a first test in the game on 2026-12-31 (SU-1 to SU-7 in `docs/testing.md`).

**The goal:** one editor in REDcode, **REDcode: Open Startup Editor**, for three jobs.

1. Switch off what plays before the main menu, each part by itself or all at once.
2. Play a modding team's own clips, credits, warnings and notices there, beside the game's or in their place.
3. Give the main menu a video and music of the modder's own.

## What the game does

In this order, from the start of the game:

| Step | What it is | File | Can a mod take it out? |
|---|---|---|---|
| Logos | One video with all of them, 12 or 15 s, in five versions for different shops and graphics cards | `cyberpunk2077_game_intro*.bk2`, played by the animations `logo_train` and `logo_train_long` | Yes |
| Warning | A video for each of 19 languages, 9 s | `cyberpunk2077_game_intro_message_<language>.bk2`, animation `loc_message` | Yes |
| Trailer | 57 s. Whether it plays at every start is not known | `intro_after_splash_screens.bk2`, animation `game_intro` | Yes |
| Press any key | A screen over a looping video | `engagement_screen.inkwidget`, `splash_logo.bk2` | Not by files. The game's exe knows the start option `-skipStartScreen`. A script cannot (tried in the game, SU-5) |
| Breaching | A real wait while the game reads the player's saves | `initialize_user_screen.inkwidget`, the same video | No. Its look can change |
| Main menu | The loading screen of the player's newest save, with a red panel and the logo over it. Under it lies a 5 second video at 70 percent, which shows when there is no such picture (not seen by us) | The game puts the loading screen into the box `backgroundContainer` of `singleplayer_menu.inkwidget`. The video is `cp_bg_alpha_faded.bk2` | It is what we change |

- The first three are four animations in one small file, `splash_screen_loading_animations.inkanim`. Each holds its video's length and starts its sound. Making one empty should take the video and its sound out together, with no new video needed.
- With the first three empty, the game goes to **Press any key** after about 7 seconds of black (seen in the game, SU-1). Their sounds were not checked.
- The licence, consent and patch note windows are the game's own and stay.
- The credits are a menu item. They do not play at the start.
- The red panel and the logo are one picture, `menu_background.inkatlas`, with another for owners of Phantom Liberty. The pause menu uses the same picture, so a change shows in both.
- None of the game's videos holds sound. The menu's music is a list of five music files in the game's music bank. Two of the five also play in other places. The bank says how long each piece plays, so a song in their place is cut to those lengths.
- The game's program loads no sound part of the Bink player, so a sound inside a video is not heard (read from the program, not tried).
- One event of the game stops the menu's music and nothing else, `mus_game_menus_03_STOP`; `mus_game_menus_00_title_screen_START` starts it again. Beside the music the menu has a looping sound of its own, `ui_main_menu_loop_start`, which that event leaves alone; `ui_main_menu_loop_stop` ends it. We found it after SU-9 heard something under our song (2026-12-31). Making a new V uses the same music player.
- A script can give a video widget another video and let it loop (`SetVideoPath`, `SetLoop`): the game's own arcade machines and computers do.

## What a modder sees

A tab with four parts and a preview on the right.

**Start**

| Switch | At first |
|---|---|
| Logos | Skip |
| Warning | Skip |
| Trailer | Skip |
| Press any key | Skip, if the test shows a way |

A line on top adds up the time saved.

**Your own start**

The same list, in the order it plays. The game's three parts keep their order, and a team's own parts go anywhere between them.

| Add | What it is |
|---|---|
| **Video...** | A clip of the team's own: a `.bk2`, or an MP4 converted on **Apply** as below |
| **Card...** | A picture, a text or both, with moves, drawn with the [Ad Editor](ad-editor.html)'s layers and timeline: the team's name, credits, a thank you |
| **Notice...** | A card with a plain layout to start from: a heading and a few lines, for a warning or a message of the team's own |

1. Each row has its length and an on and off switch. Drag a row to move it.
2. To replace one of the game's parts, set it to **Skip** and put your own in its place. **Replace...** on a row does both at once.
3. The preview plays one row, or the whole start from the top.
4. The player can skip it with a key, as with the game's own. How that works with a row of ours is part of the test.

**Menu video**

1. **Choose Video...**: a Bink video (`.bk2`), the kind the game plays. With RAD Video Tools on the PC an MP4 works too: drop it on the editor, it plays there as it is, and **Apply** makes the Bink video from it for the mod. Without them the editor shows a link to download them.
2. Set where it starts and ends, how it fills a wide or a narrow screen, and how strong it is (the game's own is at 70 percent).
3. The preview plays it in a loop behind the game's real menu, drawn from the modder's own copy of the game: the panel, the logo and the menu's lines. **Panel** and **Logo** can each be hidden, or given another picture.
4. A finished `.bk2` is used as it is.

**Menu music**

1. **Choose Music...**: a sound file, or **From the Video** to take the sound of the video.
2. Set where it starts and ends, its strength and a soft join where it loops. The preview plays it with the video.

**Apply** writes the files into the project. Pack and install as always. **Back to the Game's** on each part takes its files out again.

## How it works

| Part | Way |
|---|---|
| Skipping | A copy of the game's animation file, read from the modder's own game, with the switched-off animations empty |
| Your own start | The same animation file, and the screen it belongs to. A team's videos and cards are laid in front of the game's own, in a box of their own, and shown one after the other by the game's animations. The game's own part of the file stays as it is, which REDcode checks. This replaces two of the game's files, so two mods that change the start cannot both win |
| The menu video | A Bink video in the project. REDcode sets the one byte at its start that the game wants. For an MP4 it starts the modder's own RAD Video Tools by their command line, in the background, as a convenience. There is no MCP server for them, and none is needed. REDcode does not include them |
| The preview | The chosen file itself. The game's own video is turned into an MP4 by the same tool, in REDcode's cache |
| Showing it | By our own small script, which gives the menu our video from a path of its own. No game file is replaced, so it works beside other mods. The script also hides the box with the loading screen of the newest save, which would cover the video. It works in the game (SU-2, 2026-12-31). Taking the place of the game's video is no way out: it lies under that box too |
| The music | A sound of our own by REDmod, played and repeated by the same small script, which stops the game's song first and ends ours when a game loads or a new V is made. No game file is replaced and no Wwise is needed, but players must have the game's REDmods on, and the song follows the **effects** slider. SU-9 to SU-12 try it. Replacing the game's own five pieces (SU-3) is the way back if it fails |

The settings are kept in one file in the project, so the editor opens again as it was left.

## Stages

| Stage | What | Done when |
|---|---|---|
| SU0 | Tests: RAD's tool from the command line on a made-up clip, then in the game: empty animations, a team's card, video and notice, our video by script and by replacing, three ways to the music, a way past Press any key | We know which way each part takes |
| SU1 | The tab and the skip switches | The game goes to the menu with nothing before it but what it has to wait for |
| SU1b | Your own start: videos, cards and notices in the list, with their preview | A team's card, its clip and its own notice play before the menu, in the order of the list |
| SU2 | The menu video with its preview | A chosen MP4 plays behind the menu |
| SU3 | The menu music | A chosen song plays in the menu and stops when a game loads |
| SU4 | The panel and the logo | A picture of the modder's own |

Later, if wanted: the team's names in the menu's **Credits** (the game's credits are a list of sections with names, `creditslong_ep1_pc.credits`, so a section can be added), the loading screens (18 records in TweakDB, each with its own screen file), and the video behind Press any key and Breaching.

## SU1 as built

Built 2026-12-31: **REDcode: Open Startup Editor**, one tab over the open project.

- The list is at the left: the game's three parts, each **Plays** or **Skipped**, and the modder's own rows between them. A row is dragged, or moved with Alt+Up and Alt+Down. A line under it adds up the time.
- **Add Video...** takes a `.bk2` (and an MP4 since SU1b, see below). The page cannot play Bink, so it shows such a video's name and length.
- **Add Notice** makes a card with a heading and a few lines (since SU1b a card like any other, see below).
- **Play** runs the whole start in the preview, and a strip under it shows what is on.
- The list is kept at each change in `source/startup.json`, and the videos in `source/raw/startup`. **Apply** writes the game's files into `source/archive`; **Back to the Game's** takes them out again. Both leave a file alone that somebody else changed, or ask first.
- Code: `src/startup.ts` (the game's files), `src/startupProject.ts` (the project), `src/startupView.ts` (the tab), `webview/startup.ts` (the page).

In the game (2026-12-31): skipping works (SU-1), and a team's own card, video and notice play in its place, one after the other (SU-4).

## SU1b as built: cards

Built 2026-12-31.

- **Add Card** makes an empty card, **Add Notice** one with a heading and a few lines, with the heading ready to type over. A picked card is worked on in the Ad Editor's own picture, layers and timeline: pictures, texts, boxes and gradients, moves, effects, **Record**.
- A card has one shape, the screen's 16:9, and plays once: it does not loop, and there is no city, no lamps and no other shape to see it in. Its settings are its name, length and background, with **Up**, **Down** and **Remove**.
- Undo and Redo are one history over the list and every card, and show the row that they change.
- **Apply** puts a card's pictures into one sheet of its own (`<mod>\startup\<card>.inkatlas`), as sharp as a 4K screen shows them, and its moves into the start's animation file.
- Code: `webview/adEdit.ts` is the editor for both (`EditorHost.card` is its card mode), `src/adPictures.ts` and `src/pictureTab.ts` hold what ads and cards share.

## SU2 as built: the main menu's video

Built 2026-12-31.

- **Menu Video** is a row under the heading **Main menu**. Picked, it shows the game's real menu, drawn from the modder's own copy of the game, with the video looping behind it. A Bink video cannot play in the page: its place is dark and a line says so.
- **Choose Video...** (or an MP4 dropped on the page while the row is picked) takes an MP4 or a `.bk2`, as the start does. **Strength** is the game's 70 percent at first. A video of another shape than the screen's gets **Fill** (its edges are cut) or **Fit** (black at two sides).
- One history of Undo and Redo is over the start and the menu. **Apply** writes both, and **Back to the Game's** takes both out. A project that changes only the menu gets none of the game's files.
- The menu draws at 3840 x 2160, so a larger MP4 is made smaller. The video itself has no sound: SU3 can take the MP4's.
- **The script** (`r6\scripts\<mod>\startup_menu.reds`) needs redscript in the player's game and nothing else. The game's animations find the menu's parts by their number, so a video put in front would shift them all. The script puts a box in the place of the game's video, and that video, hidden, and ours into the box. Then it hides the box with the loading screen of the newest save. The test mod of SU-2 did put its video in front, so this script has a test of its own, SU-8.
- Code: `src/startupMenu.ts` (the script, and the menu's drawing), with SU1's files.

Not in it: where the video starts and ends (cut it before). Wider screens than 16:9 were not tried.

## SU3 as built: the main menu's music

Built 2026-12-31, ahead of the last game test (SU-13).

- **Menu Music** is a row under **Menu Video**. **Choose Music...** takes an MP3, WAV, M4A, AAC, FLAC or WMA, or a video with sound; one can be dropped on the page too. **From the Video** takes the sound of the menu's own MP4. A Bink video's sound cannot be taken, and OGG is not read.
- Windows itself reads the file (`media/startup/towav.ps1`, about 2 seconds), since VS Code's pages do not play the AAC sound that most MP4s have. The whole song is kept as a WAV in `source/raw/startup`.
- The song is drawn as a wave. Drag its two ends, or type **Starts** and **Ends**. **Join** is for how many seconds its end fades out while its start comes up again; 0 is for a song made to repeat. **Strength** is 100% at most, as loud as the file.
- **Play** repeats it with the very samples that Apply writes, while the menu and its video are in sight.
- **Apply** writes the part as a WAV into `source/customSounds`, its line into `source/resources/info.json`, the list that WolvenKit's Sound Modding tool and EDGEwave keep too, and the script `r6\scripts\<mod>\startup_music.reds`. Other lines in the list stay as they are. The player's game plays such a sound only from a mod packed as a REDmod, so Apply offers to turn on `redcode.pack.redmod`.
- **The script** ends the game's song and the looping sound beside it, starts ours, and starts it again each time a round is over. With a join, two rounds sound at once for that long. Ours ends when a game loads, and on the page where a new V's life path is picked.
- Code: `src/song.ts` (the cut, the fades, the script), `src/toWav.ts`, `webview/startupSong.ts`, with SU1's files.

A song of four minutes is about 46 MB in the mod, since a REDmod sound is a WAV. Ten minutes are the most.

## SU4 as built: the panel and the logo

Built 2026-12-31, ahead of its game test (SU-14 and SU-15).

- **Menu Panel** and **Menu Logo** are rows under **Main menu**, each with **Game's Own**, **Hide** and **Picture...**. A picture can be dropped on the page too while its row is picked. A PNG with see-through parts works best.
- A picture of ours starts where the game's part is: the panel as high as the screen, the logo over the menu's lines. Drag it in the preview, or type **Across**, **Down** and **Width** (the menu is 3840 x 2160). **Fit** puts it back.
- The panel takes its small signs with it, and the red band that owners of Phantom Liberty see. The soft shadow behind the lines stays when the panel is hidden, so they can be read over any video.
- The menu's lines stay where they are, in the theme's colors. The pause menu keeps the game's panel and logo: no picture of the game's is replaced.
- **Apply** puts both pictures into one sheet (`<mod>\startup\menu\pictures.inkatlas`), sharp on a 4K screen, and writes the same script as the menu's video, `startup_menu.reds`, with only the steps a mod needs. Our panel takes the place of the game's in a box, as the video does; our logo goes into an empty box that the game's menu has over its logos.
- The game's own animations of the menu change how strong, how large and where its parts are, but never whether they show, so a part we hide stays hidden (read from the files; seen in SU-14).
- Code: `src/startupMenu.ts`, `webview/startupPart.ts`, with SU1's files.

## SU1b as built: MP4 videos

Built 2026-12-31.

- **Add Video...** takes an MP4 as well, and one can be dropped on the page (VS Code asks for Shift while a file is dropped into an editor). It is kept in `source/raw/startup` and plays in the page as it is, without its sound.
- **Apply** makes the Bink video beside it with the modder's own RAD Video Tools, their window hidden. A notification shows how far it is, with **Cancel**. It is made again only when the MP4 is newer.
- Without RAD Video Tools the row says so, with **Get RAD Video Tools** (their download page), and Apply offers the same. They are found where their installer puts them, or by the setting `redcode.radVideoToolsPath`, which REDcode fills in.
- Code: `src/rad.ts` (runs the tool), `media/startup/radwatch.ps1` (reads and closes that one process's window; without it the video is still made, but with no percent and no reason for an error), `src/mp4.ts` (an MP4's length and size).

**RAD's tool from the command line** (tried 2026-12-31 with the free RAD Video Tools: an MP4 of 3 seconds at 1280 x 720 with sound, and one of 12 seconds at 1920 x 1080):

| Found | |
|---|---|
| The command | `radvideo64.exe bink2c <in.mp4> <out.bk2> /O` makes a Bink 2 video (`KB2n`) with its sound track, in about 2 seconds. Its own text says that Bink 2 encoders need a license, but this ran without one |
| The end | Its window stays open when it is done, and no switch to close it was found (`/#` and `/AutoClose` make it stop at once with code 8005). Its title then ends in ` - Done!`, and closing the window ends it. The file is whole when the size in its header (bytes 4 to 7, plus 8) is the file's size |
| How far it is | The title begins with the percent: `43% - Bink Video Compressor`. The 12 seconds at 1920 x 1080 took 23 seconds |
| Paths | With backslashes. A slash begins a switch |
| Hidden | It also works with its window hidden |
| A file it cannot read | An error box. Once that is closed it ends with code 8002. Other codes: 8001 stopped, 8003 would not write over, 8005 bad switches, 8006 cannot make the file, 8007 cannot write it |
| Size | By default as large as the MP4. Whether that looks good enough on a large screen is not judged yet (`/D` and `/Q` change it) |

**Other ways to a Bink video** (four repositories the owner found, read 2026-12-31; nothing of theirs is used):

| Repository | What it is | For us |
|---|---|---|
| [unbikit](https://github.com/blennies/unbikit) | A TypeScript reader of Bink 1. It makes no videos | No: the game's are Bink 2 |
| [bink2enc](https://github.com/SBerda/bink2enc) | A Bink 2 encoder in Rust, of the very variant the game has (`KB2j`). No sound; first published in October 2026; AGPL-3.0, so it would be a program of its own beside REDcode, as REDbridge is | Perhaps later: nothing to install, and it could run on Linux. Not tried, neither its picture nor whether the game plays it |
| [Converted_BIK](https://github.com/YoVVassup/Converted_BIK) | Batch files around RAD's tool, for Bink 1 | No |
| [evilvideo](https://github.com/Suprnova/evilvideo) | Starts RAD's tool hidden and closes it | It showed what the exit codes and the title mean |

## Agreed

| # | Question | Agreed |
|---|---|---|
| 1 | The warning video holds the game's health warning about flashing lights. Skip it with the rest? | Yes, as its own switch, with a line that says what it is |
| 2 | May the menu video need our own small script, and so redscript, in the player's game? | Yes. Most players with mods have it, and then no game file is replaced |
| 3 | RAD Video Tools as something the modder installs, never part of REDcode? | Yes: a link to them, and MP4 files converted when they are there. No mod for the game may be commercial, so their license is no obstacle (the owner, 2026-12-31) |

## Not checked

- What a key press does during a clip of ours (SU-7). Each clip holds the next part back until it ends (SU-4).
- Sound for a team's own clips. The game's own are silent files with a sound started beside them, so ours are silent at first. If SU-9 passes, a REDmod sound may do here too.
- Whether the game waits for the end of an animation or of the video. If it waits for the video, the skipped ones need a one-frame video too.
- The menu with no panel and no logo in the game (SU-15; our own panel and logo passed, SU-14, 2026-12-31), and the menu's video with the script as it is since SU4: SU-8 passed on the one before.
- How the join of the menu's music sounds in the game (SU-13 found no gap by the meter; nobody has listened), and that nothing of the game's is left under it (SU-9 to SU-11, again).
