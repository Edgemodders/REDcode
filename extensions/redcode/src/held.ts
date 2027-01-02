// Parts of the new editors that are built and not yet tested in the game: a release leaves them out, a development window
// shows them. `redcode.heldBack` in package.json names them; take a name out once its tests pass.

/** The parts a page can leave out. Each page asks for its own (webview/held.ts). */
export const HeldParts = ["newScreen", "newPerk", "menuMusic", "tryInGame"] as const;
export type HeldPart = (typeof HeldParts)[number];

/** What this window leaves out. REDCODE_HELD=1 shows a development window as a release will be. */
export function heldBack(manifest: unknown, development: boolean, env: Record<string, string | undefined>): HeldPart[] {
  if (development && env.REDCODE_HELD !== "1") return [];
  const named = (manifest as { redcode?: { heldBack?: unknown } } | undefined)?.redcode?.heldBack;
  return Array.isArray(named) ? HeldParts.filter((p) => named.includes(p)) : [];
}
