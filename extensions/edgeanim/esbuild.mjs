// Bundles the extension, and its parts without VS Code for scripts/unit.mjs and scripts/desk-check.mjs.
import * as esbuild from "esbuild";
const common = { bundle: true, platform: "node", format: "cjs", target: "node18", sourcemap: true, logLevel: "info" };
await esbuild.build({ ...common, entryPoints: ["src/extension.ts"], outfile: "dist/extension.js", external: ["vscode"] });
await esbuild.build({ ...common, entryPoints: ["src/clips.ts", "src/games.ts", "src/gameApp.ts", "src/work.ts"], outdir: "dist" });
