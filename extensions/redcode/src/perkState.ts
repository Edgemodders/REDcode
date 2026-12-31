// What the game's perk screen shows: which wires, and in which colours each cell and wire stands, for V's attribute
// level and the levels bought. The rules are the game's own (its perk screen scripts, read 2026-12-30). No VS Code
// imports: the page, the host and the unit checks use it.

export interface PerkNode {
  id: string;
  slot: string;
  requires: string[];
  /** How often it can be bought. */
  levels: number;
  /** The attribute level its tier asks for. */
  points: number;
  category: "Simple" | "Milestone" | "Master";
}

export interface WireLink {
  target: string;
  /** The wires' pieces in the screen, by handle. */
  wires: string[];
  /** Places this wire looks at first: it shows only when the perk in each needs this place's perk (`together`), or
   *  only when none does. */
  asks: string[];
  together: boolean;
}

export interface PerkPlayer {
  /** V's level in the tree's attribute; for the Relic tree it does not matter. */
  level: number;
  bought: ReadonlyMap<string, number>;
  /** Every perk open for buying, whatever it needs: the editor's Ready to Buy, which the game never shows at once. */
  allOpen?: boolean;
}

export type WireLook = "Default" | "Available" | "Bought";

export interface TreeLook {
  /** A perk's state by its place. */
  cells: Map<string, { perk: PerkNode; state: string; level: number; locked: boolean; short: boolean }>;
  /** The wires that show, by handle. */
  wires: Map<string, WireLook>;
}

const maxed = (p: PerkNode | undefined, player: PerkPlayer): boolean => !!p && (player.bought.get(p.id) ?? 0) >= p.levels;

/** Whether the game has opened the perk for buying. */
export function isOpen(perk: PerkNode, byId: ReadonlyMap<string, PerkNode>, player: PerkPlayer): boolean {
  if (player.allOpen || (player.bought.get(perk.id) ?? 0) > 0) return true;
  return player.level >= perk.points && perk.requires.every((r) => maxed(byId.get(r), player));
}

/** The wires that show for a tree, whatever is bought: from a perk's place to the places of the perks that need it. */
export function shownWires(perks: readonly PerkNode[], links: ReadonlyMap<string, readonly WireLink[]>): { from: PerkNode; to: PerkNode; wires: string[] }[] {
  const byId = new Map(perks.map((p) => [p.id, p]));
  // The game takes the first perk of its list in a place.
  const bySlot = new Map<string, PerkNode>();
  for (const p of perks) if (!bySlot.has(p.slot)) bySlot.set(p.slot, p);
  const out: { from: PerkNode; to: PerkNode; wires: string[] }[] = [];
  for (const to of perks) {
    for (const r of to.requires) {
      const from = byId.get(r);
      if (!from) continue;
      for (const link of links.get(from.slot) ?? []) {
        if (link.target !== to.slot) continue;
        const met = link.asks.every((slot) => {
          const there = bySlot.get(slot);
          return there ? there.requires.includes(from.id) === link.together : !link.together;
        });
        if (met) out.push({ from, to, wires: link.wires });
      }
    }
  }
  return out;
}

/** How a tree looks for a player. `relic` cells know no steps between bought and full. */
export function treeLook(perks: readonly PerkNode[], links: ReadonlyMap<string, readonly WireLink[]>, player: PerkPlayer, relic = false): TreeLook {
  const byId = new Map(perks.map((p) => [p.id, p]));
  const look: TreeLook = { cells: new Map(), wires: new Map() };
  for (const perk of perks) {
    const level = Math.min(player.bought.get(perk.id) ?? 0, perk.levels);
    const short = !relic && !player.allOpen && player.level < perk.points;
    const open = isOpen(perk, byId, player);
    let state = "Default";
    if (short) state = "RequirementNotMet";
    else if (!open) state = "Locked";
    else if (level > 0) state = relic || perk.category === "Simple" ? "Bought" : level < perk.levels ? "PartiallyInvested" : "FullyInvested";
    look.cells.set(perk.slot, { perk, state, level, locked: !open, short });
  }
  for (const { from, to, wires } of shownWires(perks, links)) {
    const enough = relic || player.level >= to.points;
    const lit = isOpen(to, byId, player) || (maxed(from, player) && enough);
    const state: WireLook = !lit ? "Default" : (player.bought.get(to.id) ?? 0) > 0 ? "Bought" : "Available";
    for (const w of wires) look.wires.set(w, state);
  }
  return look;
}

/** The three looks the editor offers for a whole tree. */
export type PerkPreview = "locked" | "ready" | "bought";
export function previewPlayer(preview: PerkPreview, perks: readonly PerkNode[]): PerkPlayer {
  if (preview === "locked") return { level: 3, bought: new Map() };
  if (preview === "ready") return { level: 20, bought: new Map(), allOpen: true };
  return { level: 20, bought: new Map(perks.map((p) => [p.id, p.levels])) };
}

export interface PerkLevelMark {
  level: number;
  height: number;
}

/** How far the red line, and the attribute's button, stand above the bottom for a level. */
export function lineOffset(marks: readonly PerkLevelMark[], level: number): { line: number; button: number } {
  let result = 2160;
  marks.forEach((m, i) => {
    if (m.level > level) result = Math.min(result, marks[Math.max(i - 1, 0)].height);
  });
  return { line: -result, button: -result + (level < (marks[1]?.level ?? 0) ? 130 : 90) };
}

/** The state of a tier's texts, and whether the "Requires" text beside its line shows. */
export function tierLook(marks: readonly PerkLevelMark[], tier: number, level: number): { state: "Available" | "Default"; asks: boolean } {
  const own = marks[tier]?.level ?? 0;
  const next = marks[tier + 1]?.level ?? 0;
  return { state: level >= next ? "Available" : "Default", asks: own > level && next > level };
}
