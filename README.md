<p align="center">
  <img src="docs/assets/brand/banner.png" alt="REDcode: a Cyberpunk 2077 modding IDE built on VS Code. Editor VS Code extensions, engine REDbridge, loop REDnode live deploy." width="100%">
</p>

<p align="center">
  <a href="https://edgemodders.github.io/REDcode/"><img src="docs/assets/brand/badges/docs.svg" alt="docs: read the docs"></a>
  <img src="docs/assets/brand/badges/status.svg" alt="status: 0.10.21 preview">
  <img src="docs/assets/brand/badges/vscode.svg" alt="VS Code: 1.70+">
  <img src="docs/assets/brand/badges/node.svg" alt="Node: 24">
  <a href="LICENSE"><img src="docs/assets/brand/badges/license.svg" alt="license: MIT"></a>
</p>

A Cyberpunk 2077 modding IDE built on VS Code.

REDcode brings the workflows of [WolvenKit](https://github.com/WolvenKit/WolvenKit), browsing game archives, editing game files, importing and exporting assets, packing mods, into VS Code as extensions. WolvenKit's own C# engine does the file work inside [REDbridge](https://github.com/Edgemodders/REDbridge), a local process the extensions talk to. The name is RED for REDengine and code for VS Code.

REDcode is the build-time half of an AI-first, Node-based modding ecosystem; [REDnode](https://github.com/Edgemodders/REDnode) is the runtime half. Today a mod packed in REDcode is swapped into the running game through REDnode (Pack and Play). Planned, not built yet: a REDnode mod edited in REDcode, deployed to the running game without a restart, debugged live, with its events streaming back.

**[Read the docs](https://edgemodders.github.io/REDcode/)** &middot; [REDbridge](https://github.com/Edgemodders/REDbridge) &middot; [REDnode](https://github.com/Edgemodders/REDnode)

> [!NOTE]
> **Status: 0.10.21 released on 2027-01-02, a preview on the stores.** REDcode 0.10.21 is on the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=Edgemodders.redcode-cyberpunk) and [Open VSX](https://open-vsx.org/extension/edgemodders/redcode-cyberpunk) as **REDcode for Cyberpunk 2077**, and on [Nexus Mods](https://www.nexusmods.com/cyberpunk2077/mods/35421). It browses the archives, edits CR2W files, shows textures, meshes, animations, streaming sectors in 3D and sounds, browses the TweakDB and the game's texts, makes new game files and animations, exports, imports, packs and installs. New in 0.10.21: four editors, for the city's ads, the game's colors and fonts, what plays before the main menu, and the perk trees; every copy of a mesh in the whole city; and up to four views at once on an animation. Beside it, [EDGEanim for VS Code](https://marketplace.visualstudio.com/items?itemName=edgemodders.edgeanim) 0.1.1 gives animations an icon of their own, and the [EDGEanim pack](https://github.com/Edgemodders/REDcode/releases/tag/edgeanim-v0.2.0) 0.2.0 for REDnode makes animations from words and plays them in the running game. Phases C0 to C4 are done, and C5's viewers (V1 to V4). Still to come: the REDnode loop (C5 V5), graph editors (C6) and the branded editor (C7). Tested on game 2.51, and REDcode needs [REDbridge 0.26.0](https://github.com/Edgemodders/REDbridge/releases/tag/v0.26.0) or later.

## Get started

1. In VS Code, open the Extensions view (Ctrl+Shift+X), search for **REDcode for Cyberpunk 2077** and install it.
2. Click the REDcode icon in the activity bar. REDcode looks for the game (change it with **REDcode: Set Game Folder**) and offers to download REDbridge and, when missing, the .NET 10 runtime.
3. **REDcode: New Project**, then add game files to it from Game Assets.

The [extension's guide](extensions/redcode/README.md) explains every view, command and setting. AI assistants get the same engine through [`@edgemodders/redcode-mcp`](packages/redcode-mcp/README.md).

## How it works

```
 REDcode (VS Code extensions, MIT)     REDbridge (.NET, GPL-3.0)      REDnode (Node, runtime)
 ┌────────────────────────────────┐    ┌──────────────────────┐       ┌──────────────────────┐
 │ project explorer, asset browser│    │ WolvenKit engine     │       │ mods attached to the │
 │ CR2W, texture, mesh editors    │◄──►│ JSON-RPC over stdio  │       │ running game         │
 │ import / export / pack         │    │ MCP for AI assistants│       │ hot reload, debugger │
 │ Pack and Play (console: later) │◄───┼──────────────────────┼──────►│ events and logs      │
 └────────────────────────────────┘    └──────────────────────┘       └──────────────────────┘
```

| | REDcode | REDbridge | REDnode |
|---|---|---|---|
| Role | The editor | The engine host | The runtime |
| Runs in | VS Code | A local .NET process | A Node process beside the game |
| License | MIT | GPL-3.0 (links WolvenKit) | MIT |

Everything a modder touches is text an AI assistant can read and write: game files as JSON, tweaks as YAML, scripts as TypeScript. The same bridge methods serve the extensions and an MCP server, so an assistant can work a project alongside the person using REDcode.

## Repository layout

| Path | Contents |
|---|---|
| `extensions/redcode/` | The REDcode extension: bridge client, the Project, Game Assets, TweakDB, LocKeys, Library, Keys and Properties views, the CR2W editor, the texture, mesh, animation, sector and audio viewers, the Lip Sync editor, export, import, pack and install |
| `extensions/rednode-hud-theme/` | The REDnode HUD color theme, REDcode's default theme and the shared look of the whole ecosystem |
| `packages/redcode-mcp/` | The MCP server for AI assistants, published to npm as `@edgemodders/redcode-mcp` |
| `packages/world-view/` | The sector view's drawing package, published to npm as `@edgemodders/world-view` |
| `packages/anim-core/` | Making and editing animation clips, shared by the animation view, the MCP server and the EDGEanim pack (not published) |
| `packages/lipsync-core/` | Reading and making lip sync, shared by the Lip Sync editor and the MCP server (not published) |
| `extensions/edgeanim/` | EDGEanim for VS Code: an icon of its own for animations, over REDcode's animation editor |
| `packs/edgeanim/` | The EDGEanim pack for REDnode: made clips played in the game |
| `nexus/` | The source of REDcode's Nexus Mods page |
| `docs/` | Documentation site |
| `tools/` | Release notes, the Nexus zip and BBCode check; `tools/brand/` generates the banner, badges and icon |

## Build

```powershell
npm install
npm run build           # bundles every extension and the MCP server
npm run typecheck
npm run bridge:build    # rebuilds a REDbridge checkout next to this one (../REDbridge)
npm run bridge:update   # pulls and rebuilds it
npm run redcode:package    # writes dist/redcode-<version>.vsix
npm run theme:package   # writes dist/rednode-hud-theme-<version>.vsix
npm run mcp:build       # builds packages/redcode-mcp/dist/server.cjs
```

Setup for a new machine, including the .NET runtime the bridge needs: [Dev setup](https://edgemodders.github.io/REDcode/dev-setup.html).

## Roadmap

| Phase | What | Status |
|---|---|---|
| C0 Decide | Contact the WolvenKit team, check the Redscript IDE extension on Open VSX (it is not there), build WolvenKit's libraries | Done |
| C1 Bridge MVP | REDbridge lists an archive and converts a file; a VS Code command opens a game file as JSON | Done |
| C2 Browse | Project view, Game Assets, extract, log | Done |
| C3 Edit | CR2W editor, texture viewer, TweakXL language support | Done |
| C4 Ship | Export, import, pack, install, run the game | Done; on the stores since 0.8.2 |
| C5 View | Mesh viewer (V1), audio player (V2), TweakDB (V3), LocKeys (V4), the MCP server; the REDnode loop (V5) | V1 to V4 and the MCP server done; V5 to come. The general script runner was dropped; the sector view's scripts (0.10.17) are a narrower thing |
| C6 Parity | Graph editors, ink preview | Not started. Quest and scene graphs moved to EDGEquest, material preview to EDGEmat |
| C7 Brand | A Code - OSS build with REDcode branding, bundled extensions and bridge, Open VSX | Not started |

## Relationship to WolvenKit

REDcode depends on WolvenKit's engine and is meant to sit alongside it, not replace it. Which tools a modder uses is their choice. Changes that make WolvenKit's libraries easier to host go upstream.

## Legal

The extensions are MIT. They talk to REDbridge only over stdio, and REDbridge is GPL-3.0 because it links WolvenKit. This repository contains no game files and no data extracted from them. Single-player modding only.

## License

[MIT](LICENSE)
