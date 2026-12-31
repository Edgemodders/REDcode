// What an MP4 video says about itself: its length, size and kind. No VS Code imports, no decoding.

import * as fs from "node:fs";

export interface Mp4Info {
  /** Seconds. */
  length: number;
  width: number;
  height: number;
  /** "avc1", "hvc1": the kind of its picture. */
  codec: string;
}

interface Box {
  type: string;
  from: number;
  to: number;
}
function boxes(d: Buffer, from: number, to: number): Box[] {
  const out: Box[] = [];
  for (let at = from; at + 8 <= to; ) {
    let size = d.readUInt32BE(at), head = 8;
    if (size === 1 && at + 16 <= to) (size = Number(d.readBigUInt64BE(at + 8))), (head = 16);
    else if (size === 0) size = to - at;
    if (size < head || at + size > to) break;
    out.push({ type: d.toString("latin1", at + 4, at + 8), from: at + head, to: at + size });
    at += size;
  }
  return out;
}

/** Undefined for a file that is no MP4 with a picture. Reads only the part that describes it. */
export async function mp4Info(file: string): Promise<Mp4Info | undefined> {
  const f = await fs.promises.open(file, "r");
  try {
    const { size: all } = await f.stat(), head = Buffer.alloc(16);
    let moov: Buffer | undefined;
    for (let at = 0, n = 0; at + 8 <= all && n < 1000; n++) {
      head.fill(0);
      await f.read(head, 0, 16, at);
      const type = head.toString("latin1", 4, 8), long = head.readUInt32BE(0) === 1, start = long ? 16 : 8;
      const size = long ? Number(head.readBigUInt64BE(8)) : head.readUInt32BE(0) || all - at;
      if (at === 0 && type !== "ftyp") return undefined;
      if (size < start || at + size > all) return undefined;
      if (type === "moov") {
        if (size > 256 * 1024 * 1024) return undefined;
        moov = Buffer.alloc(size - start);
        await f.read(moov, 0, moov.length, at + start);
        break;
      }
      at += size;
    }
    return moov && read(moov);
  } catch (e) {
    if (e instanceof RangeError) return undefined;
    throw e;
  } finally {
    await f.close();
  }
}

function read(d: Buffer): Mp4Info | undefined {
  const top = boxes(d, 0, d.length), inside = (b: Box | undefined, type: string) => (b ? boxes(d, b.from, b.to).find((x) => x.type === type) : undefined);
  const mvhd = top.find((b) => b.type === "mvhd");
  if (!mvhd) return undefined;
  const wide = d[mvhd.from] === 1, scale = d.readUInt32BE(mvhd.from + (wide ? 20 : 12)), ticks = wide ? Number(d.readBigUInt64BE(mvhd.from + 24)) : d.readUInt32BE(mvhd.from + 16);
  for (const trak of top.filter((b) => b.type === "trak")) {
    const mdia = inside(trak, "mdia"), hdlr = inside(mdia, "hdlr");
    if (!hdlr || d.toString("latin1", hdlr.from + 8, hdlr.from + 12) !== "vide") continue;
    const stsd = inside(inside(inside(mdia, "minf"), "stbl"), "stsd");
    if (!stsd) continue;
    // The first entry: its size, its kind, and further on the picture's own size.
    const at = stsd.from + 8, length = scale ? ticks / scale : 0, info = { length, width: d.readUInt16BE(at + 32), height: d.readUInt16BE(at + 34), codec: d.toString("latin1", at + 4, at + 8) };
    return length > 0 && info.width && info.height ? info : undefined;
  }
  return undefined;
}
