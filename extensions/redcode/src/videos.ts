// The modder's videos in a project (the Startup and Ad Editors): what a file is, an MP4 or a Bink video, how large the
// game's copy of one in an ad has to be, and which have to be made. No VS Code imports; src/rad.ts makes them.

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { placeIn, type Ad, type AdShapeId } from "./ads";
import { largest, seenIn } from "./adPictures";
import { binkInfo, forGame } from "./bink";
import { mp4Info } from "./mp4";
import { pictureFile } from "./themeProject";

export const VideoTypes = ["mp4", "m4v", "bk2"];
const Longest = 600;

export interface VideoInfo {
  /** Seconds. */
  length: number;
  width: number;
  height: number;
  bink: boolean;
}

export async function videoInfo(file: string): Promise<VideoInfo> {
  const head = Buffer.alloc(44), from = await fs.promises.open(file, "r"), name = path.basename(file);
  try {
    await from.read(head, 0, 44, 0);
  } finally {
    await from.close();
  }
  const bink = binkInfo(head), info = bink ?? (await mp4Info(file));
  if (!info) throw new Error(`${name} is neither a Bink video (.bk2) nor an MP4 that REDcode can read.`);
  if (info.length > Longest) throw new Error(`${name} is longer than ten minutes.`);
  return { length: info.length, width: info.width, height: info.height, bink: !!bink };
}

/** Copies a Bink video with the letter in its first bytes that the game's own have. */
export async function copyBink(from: string, to: string): Promise<void> {
  await fs.promises.copyFile(from, to);
  const at = await fs.promises.open(to, "r+");
  try {
    const head = Buffer.alloc(44);
    await at.read(head, 0, 44, 0);
    await at.write(forGame(head), 0, 4, 0);
  } finally {
    await at.close();
  }
}

/** A large file's hash, without reading all of it at once. */
async function hashOfFile(file: string): Promise<string> {
  const h = createHash("sha256");
  for await (const part of fs.createReadStream(file, { highWaterMark: 1 << 20 })) h.update(part as Buffer);
  return h.digest("hex");
}

/** Copies a video into the project's source/raw/ads. Another one of the same name keeps its own; the same one is not copied twice. */
export async function addAdVideo(projectDir: string, source: string): Promise<{ file: string; name: string; w: number; h: number; long: number }> {
  const info = await videoInfo(source), name = path.basename(source), ext = info.bink ? "bk2" : /\.m4v$/i.test(name) ? "m4v" : "mp4";
  const base = path.basename(source, path.extname(source)).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || "video";
  const { size } = await fs.promises.stat(source), out = { name, w: info.width, h: info.height, long: Math.round(info.length * 1000) / 1000 };
  // The game's copy has the name without its ending, so an MP4 and a Bink video never share one.
  const taken = (n: string) => VideoTypes.map((t) => pictureFile(projectDir, `${n}.${t}`, "ads")).filter((f) => fs.existsSync(f));
  for (let i = 1; ; i++) {
    const own = i === 1 ? base : `${base}_${i}`, file = `${own}.${ext}`, to = pictureFile(projectDir, file, "ads"), there = taken(own);
    if (there.length) {
      if (there.includes(to) && fs.statSync(to).size === size && (await hashOfFile(to)) === (await hashOfFile(source))) return { file, ...out };
      continue;
    }
    await fs.promises.mkdir(path.dirname(to), { recursive: true });
    await fs.promises.copyFile(source, to);
    return { file, ...out };
  }
}

/** Every video of an ad with the largest size it is drawn at in these shapes. */
export function videosOf(ad: Ad, shapes: readonly AdShapeId[]): { file: string; w: number; h: number }[] {
  const out = new Map<string, { file: string; w: number; h: number }>();
  for (const l of seenIn(ad, shapes)) {
    if (l.kind !== "video") continue;
    const [kx, ky] = largest(l), now = out.get(l.file) ?? { file: l.file, w: 0, h: 0 };
    for (const s of shapes) {
      if (l.not?.includes(s)) continue;
      const p = placeIn(ad, l, s);
      Object.assign(now, { w: Math.max(now.w, p.w * kx), h: Math.max(now.h, p.h * ky) });
    }
    out.set(l.file, now);
  }
  return [...out.values()];
}

/** The game's own ads have no video with a longer side than this. */
const LongestSide = 1920;
/** The size the game's copy is made at, in a few steps so that a small change of its place makes no new one. None: as it is. */
export function videoSize(own: { width: number; height: number }, drawn: { w: number; h: number }, dots = 2): [number, number] | undefined {
  const need = Math.max((drawn.w * dots) / own.width, (drawn.h * dots) / own.height);
  const k = Math.min([0.25, 0.375, 0.5, 0.75].find((s) => s >= need) ?? 1, LongestSide / Math.max(own.width, own.height));
  const to = (n: number) => Math.max(16, Math.round((n * k) / 8) * 8);
  return k < 1 ? [to(own.width), to(own.height)] : undefined;
}

export interface VideoPlan {
  file: string;
  from: string;
  bink: boolean;
  size?: [number, number];
  /** What the game's copy was made from and how: another key, another copy. */
  key: string;
}
/** What the ad's videos are for the game. */
export async function planVideos(projectDir: string, videos: readonly { file: string; w: number; h: number }[]): Promise<VideoPlan[]> {
  const out: VideoPlan[] = [];
  for (const v of videos) {
    const from = pictureFile(projectDir, v.file, "ads");
    if (!fs.existsSync(from)) throw new Error(`The video ${v.file} is not in the project's source/raw/ads any more. Choose it again.`);
    const info = await videoInfo(from), size = info.bink ? undefined : videoSize(info, v);
    out.push({ file: v.file, from, bink: info.bink, ...(size ? { size } : {}), key: `${(await hashOfFile(from)).slice(0, 32)}${size ? `-${size.join("x")}` : ""}` });
  }
  return out;
}
