// The wiki buttons' pages (src/wikiPages.ts): wikiPageForTab over each kind of editor tab, then every page and heading
// the buttons can open, fetched from the live wiki. Run it when the wiki's REDcode pages change, and before a release:
//   npm run check:wiki
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const ext = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const esbuild = createRequire(path.join(ext, "package.json"))("esbuild");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "redcode-wiki-"));
const out = path.join(tmp, "wikiPages.mjs");
esbuild.buildSync({ entryPoints: [path.join(ext, "src/wikiPages.ts")], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error" });
const w = await import(pathToFileURL(out).href);
fs.rmSync(tmp, { recursive: true, force: true });

let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const tab = (viewType, file, want, what) => {
  const got = w.wikiPageForTab(viewType, file);
  check(got === want, `${what}: ${got}`);
};
tab("redcode.cr2w", "/e:/p/source/archive/x/clip.anims", "redcode/animations.html#the-animation-view", "an .anims");
tab("redcode.cr2w", "/e:/p/x/ex.STREAMINGSECTOR", "redcode/sectors.html", "a sector, in capitals");
tab("redcode.cr2w", "/e:/p/x/a.mesh", "redcode/viewers.html#meshes-in-3d", "a mesh");
tab("redcode.cr2w", "/e:/p/x/a.ent", "redcode/editing.html", "another CR2W file");
tab("redcode.cr2wOption", "/e:/p/x/en.json", "redcode/editing.html#localization-files-the-table-view", "a localization .json");
tab("mainThreadWebview-redcode.lipsync", undefined, "redcode/lipsync.html", "a panel's type with VS Code's prefix");
tab("redcode.audio", "/x.wem", "redcode/viewers.html#sounds", "the audio player");
tab("redcode.gameView", undefined, "redcode/index.html", "a tab with no page of its own");
tab(undefined, undefined, "redcode/index.html", "no tab");

// Every page and heading the buttons can open, from the source, on the live wiki.
const src = fs.readFileSync(path.join(ext, "src/wikiPages.ts"), "utf8");
const pages = [...new Set([...src.matchAll(/"((?:redcode\/)?[a-z-]+\.html(?:#[a-z0-9-]+)?)"/g)].map((m) => m[1]))];
const base = "https://edgemodders.ai/wiki/";
for (const p of pages) {
  const [file, anchor] = p.split("#");
  const r = await fetch(base + file).catch(() => undefined);
  const html = r?.ok ? await r.text() : "";
  check(!!r?.ok && (!anchor || html.includes(`id="${anchor}"`)), `${p} ${r ? (r.ok ? (anchor && !html.includes(`id="${anchor}"`) ? "(no such heading)" : "") : `(${r.status})`) : "(no answer)"}`);
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
