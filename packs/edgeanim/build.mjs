// Builds the EDGEanim pack into dist/packs/edgeanim: each app's mod.mjs bundled with anim-core and
// REDcode's pack.ts (rednode stays the host's), and its rednode-app.json beside it.
//   node packs/edgeanim/build.mjs
// It never writes to the game (the owner's rule for scripts, 2026-12-26). For a hand test, make the zip with
//   node tools/release/pack-zip.mjs --draft
// and add it in EDGEdeck.
import * as esbuild from "esbuild";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const pack = JSON.parse(fs.readFileSync(path.join(here, "pack.json"), "utf8"));
const out = path.join(repo, "dist", "packs", pack.id);
fs.rmSync(out, { recursive: true, force: true });

for (const app of pack.apps) {
  const manifest = JSON.parse(fs.readFileSync(path.join(here, "apps", app, "rednode-app.json"), "utf8"));
  if (manifest.version !== pack.version) throw new Error(`${app}'s rednode-app.json is ${manifest.version}, pack.json ${pack.version}: raise both together`);
  const dir = path.join(out, "apps", app);
  await esbuild.build({
    entryPoints: [path.join(here, "src", "mod.mjs")],
    outfile: path.join(dir, manifest.main),
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node20",
    external: ["rednode"],
    define: { PACK_VERSION: JSON.stringify(pack.version) },
    legalComments: "inline",
    logLevel: "warning",
    banner: { js: `// ${manifest.name} ${manifest.version}, built from REDcode's packs/${pack.id} (MIT). https://github.com/Edgemodders/REDcode` },
  });
  fs.copyFileSync(path.join(here, "apps", app, "rednode-app.json"), path.join(dir, "rednode-app.json"));
  console.log(`built ${path.relative(repo, dir)}`);
}
