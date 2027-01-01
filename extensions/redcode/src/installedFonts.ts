// The fonts that Windows has installed, by the names it lists them under. No VS Code imports.

import { execFile } from "node:child_process";
import * as path from "node:path";

const Key = "SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts";

/** What `reg query` prints of one list: a name, REG_SZ, and a file, from the fonts' folder unless it says where. */
export function fontsListed(text: string, folder: string): { name: string; file: string }[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const m = /^\s+(.+?)\s+REG_SZ\s+(.+?)\s*$/.exec(line), file = m?.[2];
    if (!m || !file || !/\.(ttf|otf)$/i.test(file) || /\ufffd/.test(line)) return [];
    return [{ name: m[1]!.replace(/\s*\((TrueType|OpenType)\)$/i, ""), file: path.win32.isAbsolute(file) ? file : path.win32.join(folder, file) }];
  });
}

/** All of them, for everybody on this PC and for this user, by name. None on a system without Windows' list. */
export async function installedFonts(): Promise<{ name: string; file: string }[]> {
  if (process.platform !== "win32") return [];
  const ask = (root: string) => new Promise<string>((done) => execFile("reg.exe", ["query", `${root}\\${Key}`], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (e, out) => done(e ? "" : out)));
  const folder = path.win32.join(process.env.SystemRoot ?? "C:\\Windows", "Fonts"), all = [...fontsListed(await ask("HKLM"), folder), ...fontsListed(await ask("HKCU"), folder)];
  return [...new Map(all.map((f) => [f.name, f])).values()].sort((a, b) => a.name.localeCompare(b.name));
}
