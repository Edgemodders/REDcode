// What a Bink video's first bytes say (.bk2 or .bik), for the Startup Editor. No VS Code imports.

export interface BinkInfo {
  /** The game plays Bink 2 with the letter "j" (KB2j), and Bink 1 too. */
  version: string;
  width: number;
  height: number;
  frames: number;
  fps: number;
  /** Seconds. */
  length: number;
  sounds: number;
}

/** Reads the first 44 bytes; undefined for a file that is no Bink video. */
export function binkInfo(head: Uint8Array): BinkInfo | undefined {
  if (head.length < 44) return undefined;
  const version = String.fromCharCode(...head.slice(0, 4));
  if (!/^(KB2|BIK)[a-z]$/.test(version)) return undefined;
  const v = new DataView(head.buffer, head.byteOffset, head.byteLength), n = (at: number) => v.getUint32(at, true);
  const frames = n(8), fps = n(28) / (n(32) || 1);
  if (!frames || !fps) return undefined;
  return { version, width: n(20), height: n(24), frames, fps, length: frames / fps, sounds: n(40) };
}

/** The letter the game's own videos have, for one that RAD's newer tools wrote with a later letter. Whether the game plays every such video is SU0's question. */
export function forGame(head: Uint8Array): Uint8Array {
  const out = Uint8Array.from(head);
  if (String.fromCharCode(...out.slice(0, 3)) === "KB2") out[3] = 0x6a;
  return out;
}
