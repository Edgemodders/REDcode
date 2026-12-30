# Development setup

Everything needed to work on REDcode, in order. A fresh machine should be able to follow this top to bottom. The shared tools are the same as in [REDnode's setup guide](https://edgemodders.github.io/REDnode/dev-setup.html).

Reference machine: Windows 11 Home (build 26200), 16 GB RAM.

## 1. Base tools

| Tool | Version used | Why | Install |
|---|---|---|---|
| Git for Windows | 2.55.0 | Source control | `winget install --id Git.Git -e` |
| nvm for Windows and Node.js | Node 24.18.0, npm 12.0.1 | Extensions are TypeScript; packaging needs npm | `winget install --id CoreyButler.NVMforWindows -e`, then `nvm install 24` and `nvm use 24` |
| VS Code | 1.70 or later | Runs and tests the extensions | `winget install --id Microsoft.VisualStudioCode -e` |
| Python | 3.14.6 | Brand tooling | Any Python 3.10 or later |
| Chrome or Edge | any | Renders the brand images | Already present on Windows |

## 2. Repository and GitHub

```powershell
git clone https://github.com/Edgemodders/REDcode.git
cd REDcode
git config user.name  "CyberbuildsAI"
git config user.email "340969962+CyberbuildsAI@users.noreply.github.com"
npm install
```

## 3. Packaging the theme

| Tool | Version | Install |
|---|---|---|
| @vscode/vsce | 4.0.0 | Root dev dependency, installed by `npm install` |

```powershell
npm run theme:package   # writes dist/rednode-hud-theme-<version>.vsix (ignored by git)
code --install-extension dist/rednode-hud-theme-<version>.vsix
```

npm 12 blocks the install script of `@vscode/vsce-sign`, which downloads a signing binary. Packaging does not need it.

## 4. Building and running the extensions

```powershell
npm run build                       # bundles every extension with esbuild
npm run typecheck
npm run redcode:package             # dist/redcode-cyberpunk-<version>.vsix
npm run mcp:build                   # packages/redcode-mcp/dist/server.cjs
```

Press **F5** with the repository open in VS Code to run the `redcode` extension in an Extension Development Host (`.vscode/launch.json` builds first). In that window, set `redcode.bridgePath` to a built `REDbridge.exe` and, with a per-user .NET runtime, `redcode.dotnetRoot` to `%LOCALAPPDATA%\Microsoft\dotnet`.

To test the bridge client without VS Code:

```powershell
cd extensions\redcode
$env:DOTNET_ROOT = "$env:LOCALAPPDATA\Microsoft\dotnet"
npm run smoke -- "<path to REDbridge.exe>" "<Cyberpunk 2077 folder>"
```

On the reference machine the smoke test indexes the game and runs search, conversion and hashing in about 8 seconds.

## 5. REDbridge

The extensions need REDbridge to do anything with game files: at least the version in `redcode.minBridgeVersion` in `extensions/redcode/package.json` (0.10.0 now). **REDcode: Install REDbridge** fetches the latest release; to build it yourself, see [REDbridge's setup guide](https://edgemodders.github.io/REDbridge/dev-setup.html) and point `redcode.bridgePath` at the build. With REDbridge checked out next to this repo (`../REDbridge`), `npm run bridge:build` and `npm run bridge:update` rebuild it.

### Audio2Face, for lips from the voice (optional)

The Lip Sync tab's **Voice** needs Docker Desktop (29.10.2 on the reference machine) with an NVIDIA RTX graphics card. REDcode downloads NVIDIA's image itself (about 10 GB) after asking, into Docker, and keeps one container, `redcode-audio2face`. To take both away again:

```powershell
docker rm -f redcode-audio2face
docker rmi nvcr.io/nim/nvidia/audio2face-3d:2.0
```

`REDCODE_AUDIO2FACE_NAME` gives the container another name, for a test.

## 6. Docs site and brand images

The site at https://edgemodders.github.io/REDcode/ is built by `.github/workflows/pages.yml` on every push to `main`. **Settings > Pages > Source** must be **GitHub Actions**.

```powershell
.\tools\brand\render.ps1   # banner, social preview, icon, badges
```

| Output | Used by |
|---|---|
| `docs/assets/brand/banner.png` | README header |
| `docs/assets/brand/social.png` | Upload by hand in Settings > General > Social preview |
| `docs/assets/brand/icon.png` | Site icon, and the branded fork later |
| `docs/assets/brand/badges/*.svg` | README badges. Edit the list in `tools/brand/badges.py` |
