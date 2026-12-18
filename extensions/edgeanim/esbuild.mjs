// Bundles the extension, and the clip reader on its own for scripts/unit.mjs.
import * as esbuild from "esbuild";
const common = { bundle: true, platform: "node", format: "cjs", target: "node18", sourcemap: true, logLevel: "info" };
await esbuild.build({ ...common, entryPoints: ["src/extension.ts"], outfile: "dist/extension.js", external: ["vscode"] });
await esbuild.build({ ...common, entryPoints: ["src/clips.ts"], outfile: "dist/clips.js" });
