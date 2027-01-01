// The open contract (REDcode issues #22 and #70, for any EDGE tool): a tool says in its package.json
// which TweakDB records and which types of game files it opens. A click on one of those records in
// REDcode's TweakDB view runs the tool's command instead of opening REDcode's record page. A click on a
// game file stays REDcode's; the tool is in the file's Open In... list.
//
//   "edgemodders": { "opens": [
//     { "tweakdb": { "type": "Item", "flat": "itemType", "is": "ItemType.Prt_Program" }, "command": "edgehack.openQuickhack" },
//     { "files": { "ext": ["mlsetup", "mltemplate"], "also": ["mesh"] }, "command": "edgemat.openMesh" }
//   ] }
//
// REDcode reads it from every installed extension's package.json, so the tool need not be running.
// No VS Code imports here, so the unit checks load it.

/** A record type (as tweakdb.records takes it, subtypes included) and, optionally, a flat's value. */
export interface TweakMatch {
  type: string;
  flat?: string;
  is?: unknown;
}

export interface TweakClaim {
  tweakdb: TweakMatch;
  /** Run with the record's path, or its id when it has no path. */
  command: string;
  /** The extension that declared it, and the name it shows in menus. */
  extension: string;
  title: string;
}

/** The types of game files a tool opens. */
export interface FileClaim {
  /** Types it is the first choice for: extensions in lower case, without the dot. */
  ext: string[];
  /** Types it opens too, after the first choice. */
  also: string[];
  command: string;
  /** "path": the command takes { path }; otherwise the game path itself. */
  arg?: "path";
  extension: string;
  title: string;
  /** The menu's words: the tool's own, or "Open in <title>". */
  label: string;
}

export interface ExtensionInfo {
  id: string;
  packageJSON: unknown;
}

/** One extension's edgemodders.opens list and the name it shows; undefined when it has none. */
function opensOf(ext: ExtensionInfo): { opens: unknown; title: string } | undefined {
  const pkg = ext.packageJSON as { displayName?: unknown; name?: unknown; edgemodders?: { opens?: unknown } } | undefined;
  const opens = pkg?.edgemodders?.opens;
  if (opens === undefined) return undefined;
  return { opens, title: typeof pkg?.displayName === "string" && pkg.displayName ? pkg.displayName : typeof pkg?.name === "string" ? pkg.name : ext.id };
}

/** Every valid tweakdb claim of the given extensions, in their order; malformed entries are skipped. */
export function readClaims(extensions: readonly ExtensionInfo[], skip?: (message: string) => void): TweakClaim[] {
  const claims: TweakClaim[] = [];
  for (const ext of extensions) {
    const own = opensOf(ext);
    if (!own) continue;
    const { opens, title } = own;
    if (!Array.isArray(opens)) {
      skip?.(`${ext.id}: edgemodders.opens is not a list`);
      continue;
    }
    for (const [i, entry] of opens.entries()) {
      const e = entry as { tweakdb?: { type?: unknown; flat?: unknown; is?: unknown }; command?: unknown } | null;
      // "files" entries are readFileClaims'.
      if (!e || e.tweakdb === undefined) continue;
      const t = e.tweakdb;
      if (typeof e.command !== "string" || !e.command || typeof t?.type !== "string" || !t.type || (t.flat !== undefined && typeof t.flat !== "string")) {
        skip?.(`${ext.id}: edgemodders.opens[${i}] needs a "command" and a "tweakdb" with a "type" (and "flat" as a string)`);
        continue;
      }
      if ((t.is !== undefined) !== (t.flat !== undefined)) {
        skip?.(`${ext.id}: edgemodders.opens[${i}]: "flat" and "is" go together`);
        continue;
      }
      claims.push({ tweakdb: { type: t.type, ...(t.flat !== undefined ? { flat: t.flat, is: t.is } : {}) }, command: e.command, extension: ext.id, title });
    }
  }
  return claims;
}

/** Every valid files claim of the given extensions, in their order; malformed entries are skipped. */
export function readFileClaims(extensions: readonly ExtensionInfo[], skip?: (message: string) => void): FileClaim[] {
  const claims: FileClaim[] = [];
  // A dot before the extension is a likely slip, and harmless.
  const types = (v: unknown): string[] =>
    Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string").map((x) => x.replace(/^\./, "").toLowerCase()).filter((x) => /^[a-z0-9_]+$/.test(x)))] : [];
  for (const own of extensions) {
    const o = opensOf(own);
    // A list that is none is said by readClaims.
    if (!o || !Array.isArray(o.opens)) continue;
    for (const [i, entry] of o.opens.entries()) {
      const e = entry as { files?: { ext?: unknown; also?: unknown }; command?: unknown; arg?: unknown; label?: unknown } | null;
      if (!e || e.files === undefined) continue;
      const ext = types(e.files?.ext);
      const also = types(e.files?.also).filter((x) => !ext.includes(x));
      if (typeof e.command !== "string" || !e.command || !(ext.length + also.length)) {
        skip?.(`${own.id}: edgemodders.opens[${i}] needs a "command" and "files" with "ext" or "also", lists of file extensions`);
        continue;
      }
      if (e.arg !== undefined && e.arg !== "path") {
        skip?.(`${own.id}: edgemodders.opens[${i}]: "arg" is "path" or left out`);
        continue;
      }
      claims.push({ ext, also, command: e.command, ...(e.arg ? { arg: "path" as const } : {}), extension: own.id, title: o.title, label: typeof e.label === "string" && e.label ? e.label : `Open in ${o.title}` });
    }
  }
  return claims;
}

/** A path's file extension, lower case, without the dot; "" when it has none. */
export function typeOf(path: string): string {
  const name = path.split(/[\\/]/).pop() ?? "";
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

/** The tools for a game file: those whose first choice its type is, then those that open it too. */
export function claimsForFile(path: string, claims: readonly FileClaim[]): FileClaim[] {
  const type = typeOf(path);
  return type ? [...claims.filter((c) => c.ext.includes(type)), ...claims.filter((c) => c.also.includes(type))] : [];
}

/** What a claim's command is run with for a game path. */
export function fileArg(claim: FileClaim, path: string): string | { path: string } {
  return claim.arg === "path" ? { path } : path;
}

/**
 * Whether a flat's value, as tweakdb.records gives it, is the claim's "is": a record link or name
 * ignoring case, a number or boolean exactly, and a list when any element is.
 */
export function flatIs(value: unknown, is: unknown): boolean {
  if (Array.isArray(value)) return value.some((v) => flatIs(v, is));
  if (typeof value === "string" && typeof is === "string") return value.toLowerCase() === is.toLowerCase();
  if (value !== null && typeof value === "object" && typeof is !== "object") {
    // A LocKey as { key, text }: its key.
    const key = (value as { key?: unknown }).key;
    return typeof key === "string" && typeof is === "string" && key.toLowerCase() === is.toLowerCase();
  }
  return value === is;
}

/** A stable key for a claim's match, so two tools claiming the same records share one lookup. */
export function matchKey(m: TweakMatch): string {
  return JSON.stringify([m.type.toLowerCase(), m.flat ?? null, m.is ?? null]);
}
