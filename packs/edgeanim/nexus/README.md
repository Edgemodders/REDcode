# EDGEanim on Nexus Mods

> **Retired (the owner, 2026-12-17): EDGEanim stays off Nexus Mods.** Nexus staff removed both of its pages (39316, then 40375). The pack is released on GitHub only. This folder is kept as a record, and for the brand images.

The source of EDGEanim's own Nexus Mods page, beside REDcode's (`nexus/` at the repo root), as EDGEbuilder keeps Remove Doors'. EDGEanim is a REDnode app in this repo (`packs/edgeanim/`, its own version in `pack.json`), released with the release workflow's **EDGEanim** choice: its own GitHub release (tag `edgeanim-v<version>`) and, with **Update Nexus Mods**, its zip, changelog and this description on the page (`npm run release:edgeanim:nexus`).

**The page is removed (seen 2026-12-17):** the Nexus API answers "This mod has been removed by staff" for 40375. When and why is not known here; the owner can see Nexus's notice. Nothing goes to Nexus for the pack until that is settled.

**The page was https://www.nexusmods.com/cyberpunk2077/mods/40375**, made by the owner on 2026-12-02 (`node ../EDGErepo/tools/nexus/nexus.mjs pull packs/edgeanim/nexus`, which records the mod id). The owner edits it on Nexus too (the video and images came that way), so pull and merge before each release.

**No AI service by name on Nexus (2026-12-02):** Nexus Mods took the first page, 39316, down the day EDGEanim 0.1.0 was released there, because the description named Uthana and linked it, which Nexus counts as an advertisement. On the page, its form fields, the file's description, the Nexus changelog and the images, say "an AI text-to-motion service" and link the wiki's EDGEanim page, which names it. The app itself and the GitHub docs still name it.

| File | What it is |
|---|---|
| `nexus.json` | The page id and how a new version is uploaded (the Nexus tool in EDGErepo writes the rest) |
| `description.bbcode` | The page's description, in Nexus's BBCode, pushed by the release run. Check it with `node tools/check-bbcode.mjs packs/edgeanim/nexus/description.bbcode`. Pull before changing it, once the page exists |
| `brand/banner.png` | 2560 x 640, at the top of the description (loaded from GitHub's `main`, so it shows once pushed) |
| `brand/nexus.png` | 1280 x 640, the page's primary image: the social layout moved down 55 px, with the top left empty for the EDGEmodders header, which the owner adds by hand, as on REDnode's packs and Remove Doors. Drawing it again clears the header: add it again after |
| `brand/social.png` | 1280 x 640, for links shared on social sites |
| `brand/icon.png` | 256 x 256 |
| `brand/source.html` | What the images are drawn from, in the style of REDnode's packs (below) |
| `README.md` | This page |

## The images

`brand/source.html` draws all four: the title, the kicker `// REDnode app`, three rows (Your words, Play, Keep) and a figure waving, its arm drawn at each key over a timeline. To draw them again after a change, from the repo root:

```powershell
.\tools\brand\render-pack.ps1 packs\edgeanim\nexus\brand
```

It uses headless Chrome, as `tools/brand/render.ps1` does; REDnode's Electron `render.cjs` fails to capture on this PC (UnknownVizError, 2026-11-30). The fonts come from Google Fonts, so drawing needs the internet.

## The Nexus form

| Field | Value |
|---|---|
| Mod name | Animation Tools for REDcode (the owner, 2026-12-02: the page's title may keep saying what it is, for searches; the banner, the description and the app carry the name EDGEanim) |
| Version | From `packs/edgeanim/pack.json`; the release run sets it |
| Category | Utilities |
| Brief overview | Make animations from your own words and play them on a character in front of V, or on V, straight into the running game. A small REDnode app; the clips go into your REDcode project, ready to pack into a mod. (255 characters at most; this is 207) |
| Author | Edgemodders |
| Language | English |
| Primary image | `brand/nexus.png`, with the EDGEmodders header added. The banner is already at the top of the description |
| Requirements | REDnode (note: "0.98.1 or later"), Codeware, REDbridge (REDcode installs it), and, in the notes, "a key for the AI text-to-motion service; see the EDGEanim guide" with the wiki's link. No service name or link |
| Permissions | MIT, as REDcode |
| Tags | Utility, Animations |

## Pictures for the description

After the in-game test passes: the window with a character picked and a clip being made (the busy Generate), and a character playing a made clip in front of V, uploaded to the page's Images tab and added under "What it does".

## The download

One main file: `EDGEanim-<version>.zip` (`tools/release/pack-zip.mjs`), laid out like the game folder, so Vortex, EDGEdeck and an extract by hand put it in the same place: `red4ext/plugins/REDnode/apps/edgeanim/`. It holds only the app, never REDnode's or REDcode's files.
