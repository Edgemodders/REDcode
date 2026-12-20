# EDGEanim for VS Code on Nexus Mods

The source of the page of EDGEanim's VS Code extension: [mod 41800](https://www.nexusmods.com/cyberpunk2077/mods/41800), made by the owner on 2026-12-20 and titled **Animation Editor**. The in-game pack of the same name (`packs/edgeanim`) has no page and gets none: its releases are on GitHub only (the owner, 2026-12-17 and 2026-12-20).

**Nothing about money on this page** (the owner, 2026-12-20): no mention of making animations from words, of keys, prices or services, and no picture that shows them. `node tools/nexus-words.mjs --edgeanim extensions/edgeanim/nexus/description.bbcode` checks the text, and the release run stops on it. Pictures need an eye: the editor's **Clip** tab and the lower part of **Create** show a price, so neither is ever in one.

| File | What it is |
|---|---|
| `nexus.json` | The page, how a release uploads, and the hash of the description last pulled |
| `description.bbcode` | The page's description. Check it with `node tools/check-bbcode.mjs` |
| `images/` | Its pictures, taken on 2026-12-20 in EDGEkit with a profile of its own |
| `brand/` | `banner.png` (top of the description), `nexus.png` (the page's main image; the owner adds the EDGEmodders header), `social.png`, `icon.png`, drawn from `source.html` by `tools/brand/render-pack.ps1` |

## The Nexus form (the owner fills it in)

| Field | Value |
|---|---|
| Mod name | Animation Editor: what people search for (the owner, 2026-12-20). Keep it; the banner and the text carry the name EDGEanim |
| Category | Modders Resources and Tutorials |
| Brief overview | An animation editor for Cyberpunk 2077 mods, in VS Code: the game's bodies in 3D, a timeline, posing by clicking the body, the game's own animations, and two people moving together. Works over REDcode. Not a game mod. (255 characters at most; this is 217) |
| Requirements | REDcode for Cyberpunk 2077 (mod 35421), with the note "0.10.20 or later" |
| Permissions | MIT, as REDcode |
| Tags | Modders resource, utility, animation |

## The download

`EDGEanim-for-VS-Code-<version>-nexus.zip` (`node tools/nexus-zip.mjs extensions/edgeanim`): the .vsix, a README.txt with the install steps, and the license. Not for a mod manager.

## A release

After the REDcode it needs is out: the release workflow with What **EDGEanim extension**, Make a release and Update Nexus Mods (`npm run release:edgeanim-vscode:nexus`). If the description was edited on Nexus since, pull and merge first: `node ../EDGErepo/tools/nexus/nexus.mjs pull extensions/edgeanim/nexus`.
