// EDGEanim's app for the game (packs/edgeanim): whether REDnode has it, and putting it there. It is fetched from its GitHub
// release and never shipped inside the extension, whose own package is on Nexus Mods, where the app is not (the owner,
// 2026-12-17 and 2026-12-20). No VS Code imports, so scripts/unit.mjs runs it.

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { compareVersions, rednodeAppsDir } from "../../redcode/src/rednodeService";

/** The app's id: its folder in REDnode's apps, and what EDGEdeck knows it by. */
export const Id = "edgeanim";
const Manifest = "rednode-app.json";
const Repository = "https://api.github.com/repos/Edgemodders/REDcode";

/** `version` is undefined when the game has a folder of that name with no app in it that can be read. */
export type GameApp = { state: "no-rednode" } | { state: "missing"; dir: string } | { state: "there"; dir: string; version?: string };

/** Whether REDnode in this game folder has the app. */
export function gameApp(game: string): GameApp {
  const apps = rednodeAppsDir(game);
  if (!apps) return { state: "no-rednode" };
  const dir = path.join(apps, Id);
  if (!fs.existsSync(dir) || !fs.readdirSync(dir).length) return { state: "missing", dir };
  try {
    return { state: "there", dir, version: String((JSON.parse(fs.readFileSync(path.join(dir, Manifest), "utf8")) as { version?: string }).version ?? "") || undefined };
  } catch {
    return { state: "there", dir };
  }
}

/** Whether the app's files are a mod manager's: links into its library, where writing over one would change that too. */
export function isLinked(dir: string): boolean {
  if (fs.lstatSync(dir).isSymbolicLink()) return true;
  return filesIn(dir).some((f) => {
    const s = fs.lstatSync(path.join(dir, f));
    return s.isSymbolicLink() || s.nlink > 1;
  });
}

/** Every file under a folder, as paths in it. */
const filesIn = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesIn(path.join(dir, e.name)).map((f) => path.join(e.name, f)) : [e.name]));

async function ask(url: string): Promise<Response> {
  try {
    return await fetch(url, { headers: { accept: "application/vnd.github+json", "user-agent": "EDGEanim" }, signal: AbortSignal.timeout(60000) });
  } catch {
    throw new Error("GitHub could not be reached. Check your internet connection and try again");
  }
}

/** `page` is the release's page on GitHub. */
export type Pack = { version: string; url: string; page: string; sha256?: string };

/** The app's newest release. Its tags are edgeanim-v<version>, beside this extension's own edgeanim-vscode-v<version>. */
export async function newestPack(): Promise<Pack> {
  const refs = await ask(`${Repository}/git/matching-refs/tags/edgeanim-v`);
  if (!refs.ok) throw new Error(refs.status === 403 || refs.status === 429 ? "GitHub takes no more requests from this PC for now. Try again in an hour" : `GitHub answered ${refs.status}`);
  const versions = ((await refs.json()) as { ref: string }[])
    .map((r) => /^refs\/tags\/edgeanim-v(\d+\.\d+\.\d+)$/.exec(r.ref)?.[1])
    .filter((v): v is string => !!v)
    .sort((a, b) => compareVersions(b, a));
  // A tag whose release is gone or has no zip is passed over.
  for (const version of versions) {
    const res = await ask(`${Repository}/releases/tags/edgeanim-v${version}`);
    if (!res.ok) continue;
    const release = (await res.json()) as { html_url: string; assets: { name: string; browser_download_url: string; digest?: string | null }[] };
    const asset = release.assets.find((a) => /^EDGEanim-.*\.zip$/i.test(a.name));
    if (asset) return { version, url: asset.browser_download_url, page: release.html_url, sha256: /^sha256:([0-9a-f]{64})$/i.exec(asset.digest ?? "")?.[1].toLowerCase() };
  }
  throw new Error("no release of the app was found on GitHub");
}

/** Windows' own tar reads zips; Git's, first on some PATHs, does not. */
const unzip = (zip: string, to: string) =>
  new Promise<void>((resolve, reject) => {
    const own = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
    execFile(fs.existsSync(own) ? own : "tar", ["-xf", zip, "-C", to], { windowsHide: true }, (err) => (err ? reject(new Error(`the download could not be unpacked: ${err.message}`)) : resolve()));
  });

/**
 * Downloads the app and checks it against GitHub's SHA-256, for as long as `use` runs: the zip (EDGEdeck takes that), and
 * the folder in it that goes into REDnode's apps.
 */
export async function withPack<T>(pack: Pack, use: (got: { zip: string; from: string }) => T | Promise<T>): Promise<T> {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "edgeanim-app-"));
  try {
    const res = await ask(pack.url);
    if (!res.ok) throw new Error(`the download failed: GitHub answered ${res.status}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    if (pack.sha256 && createHash("sha256").update(bytes).digest("hex") !== pack.sha256) throw new Error("the download is damaged: it is not the file GitHub lists. Try again");
    const zip = path.join(temp, `EDGEanim-${pack.version}.zip`);
    const out = path.join(temp, "out");
    fs.writeFileSync(zip, bytes);
    fs.mkdirSync(out);
    await unzip(zip, out);
    const from = path.join(out, "red4ext", "plugins", "REDnode", "apps", Id);
    if (!fs.existsSync(path.join(from, Manifest))) throw new Error("the download has no app for REDnode in it");
    return await use({ zip, from });
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

const words = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Copies the app into REDnode's apps folder, only into an empty place. */
export async function installPack(game: string, pack: Pack): Promise<string> {
  return withPack(pack, ({ from }) => {
    const now = gameApp(game);
    if (now.state !== "missing") throw new Error(now.state === "there" ? `${now.dir} is there already` : "REDnode is no longer in the game");
    fs.mkdirSync(now.dir, { recursive: true });
    try {
      // The manifest last: REDnode takes the app when it shows up, so every other file is there by then.
      fs.cpSync(from, now.dir, { recursive: true, filter: (f) => path.basename(f) !== Manifest });
      fs.copyFileSync(path.join(from, Manifest), path.join(now.dir, Manifest));
    } catch (e) {
      fs.rmSync(now.dir, { recursive: true, force: true }); // empty before this call
      throw new Error(`the app could not be written to ${now.dir}: ${words(e)}`);
    }
    return now.dir;
  });
}

/**
 * Puts a newer version in place of one that was copied in, never of a mod manager's. Each file goes in whole under another
 * name and then takes the old one's place; a file only the old version had stays. If one cannot be written, the old ones
 * are put back.
 */
export async function updatePack(game: string, pack: Pack): Promise<string> {
  return withPack(pack, ({ from }) => {
    const now = gameApp(game);
    if (now.state !== "there") throw new Error("the app is no longer in REDnode");
    if (isLinked(now.dir)) throw new Error(`a mod manager put the files in ${now.dir} there`);
    const put = (to: string, bytes: Buffer) => {
      const next = `${to}.new`;
      try {
        fs.writeFileSync(next, bytes);
        fs.renameSync(next, to);
      } catch (e) {
        fs.rmSync(next, { force: true });
        throw e;
      }
    };
    const files = filesIn(from).sort((a, b) => Number(a === Manifest) - Number(b === Manifest));
    const done: { to: string; was?: Buffer }[] = [];
    try {
      for (const f of files) {
        const to = path.join(now.dir, f);
        const was = fs.existsSync(to) ? fs.readFileSync(to) : undefined;
        fs.mkdirSync(path.dirname(to), { recursive: true });
        put(to, fs.readFileSync(path.join(from, f)));
        done.push({ to, was });
      }
    } catch (e) {
      for (const d of done.reverse()) {
        if (d.was) put(d.to, d.was);
        else fs.rmSync(d.to, { force: true });
      }
      throw new Error(`the app could not be written to ${now.dir}: ${words(e)}. The version that was there is back`);
    }
    return now.dir;
  });
}
