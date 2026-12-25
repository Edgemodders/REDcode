// Packages one of this repo's extensions with vsce, with the book in EDGEkit's side bar header put in.
//   node tools/package-extension.mjs extensions/redcode [more arguments for vsce package]
// That header's menu, viewContainer/title, is a proposed one that only EDGEkit offers (its product.json allows it). In
// the source, VS Code shows an error for it at every F5, and an installed copy has it on its Runtime Status page, so the
// entry is not in package.json: it is written there for the packaging alone, and the file is put back byte for byte.
// This is the copy for EDGEkit: its local builds (npm run redcode:package) and Open VSX, where it gets its extensions.
// The release workflow packages the Marketplace's, GitHub's and Nexus's copy with vsce itself, without the entry.
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

const repo = path.resolve(import.meta.dirname, "..");
/** The command each extension puts in its header, by the extension's folder: its wiki's front page. */
const HeaderBooks = { redcode: "redcode.openWiki", edgeanim: "edgeanim.openWiki" };

const [dir, ...rest] = process.argv.slice(2);
if (!dir) {
  console.error("Which extension? node tools/package-extension.mjs extensions/redcode");
  process.exit(1);
}
const folder = path.resolve(repo, dir);
const manifest = path.join(folder, "package.json");
const source = fs.readFileSync(manifest);
const command = HeaderBooks[path.basename(folder)];

let args = rest;
if (!args.includes("--out")) {
  fs.mkdirSync(path.join(repo, "dist"), { recursive: true });
  args = [...rest, "--out", path.join(repo, "dist") + path.sep];
}

let status = 1;
try {
  if (command) {
    const pkg = JSON.parse(source.toString("utf8"));
    const c = pkg.contributes;
    if (!c.commands.some((x) => x.command === command)) throw new Error(`${dir} has no command ${command}`);
    const container = c.viewsContainers.activitybar[0].id;
    c.menus = { "viewContainer/title": [{ command, when: `viewContainer == workbench.view.extension.${container}`, group: "navigation" }], ...c.menus };
    fs.writeFileSync(manifest, JSON.stringify(pkg, null, 2) + "\n");
  }
  const vsce = path.join(repo, "node_modules", "@vscode", "vsce", "vsce");
  status = spawnSync(process.execPath, [vsce, "package", "--no-dependencies", ...args], { cwd: folder, stdio: "inherit" }).status ?? 1;
} finally {
  if (command) fs.writeFileSync(manifest, source);
}
process.exit(status);
