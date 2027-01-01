// The modder's changes to the game's perk trees (docs/design/perk-trees.md, PT2 and PT5): what a perk may be changed in, new
// perks, how the trees look with them, and the TweakXL file and script that make the game so. No imports of Node: the page uses it too.

import { isNewPerk, newPerkScript, newPerkType, newPerkWord, type BornPerks } from "./perkNew";
import { shownWires, type PerkNode, type WireLink } from "./perkState";
import type { PerkData, PerkTree, PerkTreePerk } from "./perkTypes";

export type StatKind = "Additive" | "AdditiveMultiplier" | "Multiplier";
export interface StatLine {
  /** The stat's record, "BaseStats.Health". */
  stat: string;
  kind: StatKind;
  value: number;
}

export interface LevelChange {
  /** The game's level, by its record, whose effects and text it has. None: it has `stats`. */
  of?: string;
  stats?: StatLine[];
  /** The modder's own text. None: the one that goes with the effects. */
  text?: string;
}

export interface PerkChange {
  slot?: string;
  requires?: string[];
  name?: string;
  /** A UIIcon record. */
  icon?: string;
  /** A NewPerkTier record. */
  tier?: string;
  levels?: LevelChange[];
  /** Taken out of its tree. */
  out?: true;
  /** A perk the game does not have (`isNewPerk`), and the tree it is in. */
  fresh?: string;
}
/** By the perk's record. */
export type PerkChanges = Record<string, PerkChange>;

/** The game's tooltip has room for three. */
export const MostLevels = 3;

const Id = /^\w+(\.\w+)+$/, Word = /^\w+$/;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const words = (v: unknown, most: number): string | undefined => (typeof v === "string" ? v.slice(0, most) : undefined);

/** The changes from a file or the page, as they can be trusted: they go into a tweak and a script. */
export function cleanChanges(v: unknown): PerkChanges {
  const out: PerkChanges = {};
  for (const [id, raw] of Object.entries(obj(v))) {
    const c = obj(raw), change: PerkChange = {}, fresh = isNewPerk(id);
    if (!Id.test(id) || (fresh ? typeof c.fresh !== "string" || !Word.test(c.fresh) || typeof c.slot !== "string" || !Word.test(c.slot) : /^New\./.test(id))) continue;
    if (typeof c.slot === "string" && Word.test(c.slot)) change.slot = c.slot;
    if (Array.isArray(c.requires)) change.requires = [...new Set(c.requires.filter((r): r is string => typeof r === "string" && Id.test(r) && r !== id))];
    const name = words(c.name, 200);
    if (name?.trim()) change.name = name;
    if (typeof c.icon === "string" && Id.test(c.icon)) change.icon = c.icon;
    if (typeof c.tier === "string" && Id.test(c.tier)) change.tier = c.tier;
    if (Array.isArray(c.levels) && c.levels.length) {
      change.levels = c.levels.slice(0, MostLevels).map((l) => cleanLevel(l, fresh));
    }
    if (fresh) Object.assign(change, { fresh: c.fresh, levels: change.levels ?? [{}] });
    else if (c.out === true) change.out = true;
    if (Object.keys(change).length) out[id] = change;
  }
  return out;
}
/** `bare`: a level may have neither effects nor stats (a perk of the modder's own). */
export function cleanLevel(l: unknown, bare = false): LevelChange {
  const { of, stats, text } = obj(l), said = words(text, 4000);
  return {
    ...(typeof of === "string" && Id.test(of) ? { of } : bare && !Array.isArray(stats) ? {} : { stats: (Array.isArray(stats) ? stats : []).flatMap(cleanStat) }),
    ...(said !== undefined ? { text: said } : {}),
  };
}
function cleanStat(v: unknown): StatLine[] {
  const { stat, kind, value } = obj(v);
  if (typeof stat !== "string" || !Id.test(stat) || typeof value !== "number" || !Number.isFinite(value)) return [];
  return [{ stat, value, kind: kind === "AdditiveMultiplier" || kind === "Multiplier" ? kind : "Additive" }];
}

/** A perk's levels in the game, written as a change would. */
export const ownLevels = (perk: PerkTreePerk): LevelChange[] => perk.levelIds.map((of) => ({ of }));

/** Changes without what says the game's own again. */
export function tidyChanges(data: PerkData, changes: PerkChanges): PerkChanges {
  const byId = new Map(data.trees.flatMap((t) => t.perks.map((p) => [p.id, p] as const))), out: PerkChanges = {};
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  for (const [id, c] of Object.entries(changes)) {
    const p = byId.get(id);
    if (c.fresh && c.slot) {
      const tree = data.trees.find((t) => t.id === c.fresh), place = data.places[c.slot];
      if (tree && place?.relic === tree.relic) out[id] = c;
    }
    if (!p) continue;
    const left: PerkChange = { ...c };
    if (left.slot === p.slot) delete left.slot;
    if (left.requires && same([...left.requires].sort(), [...p.requires].sort())) delete left.requires;
    if (left.name === p.name) delete left.name;
    if (left.icon === p.icon) delete left.icon;
    if (left.tier === p.tierId) delete left.tier;
    if (left.levels && same(left.levels, ownLevels(p))) delete left.levels;
    if (Object.keys(left).length) out[id] = left;
  }
  return out;
}

const round = (v: number): string => String(Math.round(v * 1000) / 1000);
/** The record's own word for a stat whose name another stat has too: two are called Health, and one of them is Poise. */
export function statNote(data: Pick<PerkData, "stats">, id: string): string {
  const name = data.stats.find((x) => x.id === id)?.name.toLowerCase(), word = id.replace(/^.*\./, "");
  return name && name.replace(/\W/g, "") !== word.toLowerCase() && data.stats.some((x) => x.id !== id && x.name.toLowerCase() === name) ? word : "";
}
/** "Health +35", when the modder wrote no text. */
export function statText(data: PerkData, s: StatLine): string {
  const name = data.stats.find((x) => x.id === s.stat)?.name ?? s.stat.replace(/^.*\./, "");
  const sign = s.value < 0 ? "-" : "+", size = Math.abs(s.value);
  return s.kind === "Multiplier" ? `${name} x${round(s.value)}` : `${name} ${sign}${round(s.kind === "AdditiveMultiplier" ? size * 100 : size)}${s.kind === "AdditiveMultiplier" ? "%" : ""}`;
}
export const levelText = (data: PerkData, l: LevelChange): string => l.text ?? (l.of ? (data.levels[l.of]?.text ?? "") : (l.stats ?? []).map((s) => statText(data, s)).join("\n"));

/** The new perks of a tree, as they are in the changes. */
export const newPerksOf = (tree: PerkTree, changes: PerkChanges): string[] => Object.keys(changes).filter((id) => changes[id].fresh === tree.id);

/** A tree with the changes in it, as the screen is to show it: new perks are among its perks, those taken out are not. */
export function changedTree(data: PerkData, tree: PerkTree, changes: PerkChanges): PerkTree {
  const taken = new Set(tree.perks.filter((p) => changes[p.id]?.out).map((p) => p.id));
  const gone = { has: (id: string) => taken.has(id) || (isNewPerk(id) && changes[id]?.fresh !== tree.id) };
  // The Relic's one tier is not among those to pick from: it is its perks'.
  const fresh = newPerksOf(tree, changes).map((id): PerkTreePerk => ({ id, slot: "", requires: [], levels: 0, points: 0, category: "Simple", name: "New Perk", type: newPerkWord(id), levelTexts: [], levelIds: [], tier: "", tierId: tree.perks[0]?.tierId ?? "" }));
  return {
    ...tree,
    perks: [...tree.perks, ...fresh].flatMap((p): PerkTreePerk[] => {
      const c = changes[p.id];
      if (gone.has(p.id)) return [];
      if (!c) return [p.requires.some((r) => gone.has(r)) ? { ...p, requires: p.requires.filter((r) => !gone.has(r)) } : p];
      const slot = c.slot ?? p.slot, tier = c.tier ? data.tiers.find((t) => t.id === c.tier) : undefined;
      return [
        {
          ...p,
          slot,
          // The place's cell says how a perk in it looks, so its kind goes with the place.
          category: data.places[slot]?.category ?? p.category,
          requires: (c.requires ?? p.requires).filter((r) => !gone.has(r)),
          name: c.name ?? p.name,
          icon: c.icon ?? p.icon,
          ...(tier ? { tierId: tier.id, tier: tier.name, points: tier.points } : {}),
          ...(c.levels ? { levels: c.levels.length, levelTexts: c.levels.map((l) => levelText(data, l)) } : {}),
        },
      ];
    }),
  };
}

/** The needs of a tree that the game has no circuit for: they work, and show nothing. */
export function bareNeeds(perks: readonly PerkNode[], links: ReadonlyMap<string, readonly WireLink[]>): { from: string; to: string }[] {
  const drawn = new Set(shownWires(perks, links).map((w) => `${w.from.id} ${w.to.id}`));
  return perks.flatMap((to) => to.requires.filter((from) => perks.some((p) => p.id === from) && !drawn.has(`${from} ${to.id}`)).map((from) => ({ from, to: to.id })));
}

/** Whether `to` may need `from`: not when `from` already needs `to`, by whatever way, since neither could then be bought. */
export function mayNeed(perks: readonly PerkNode[], from: string, to: string): "yes" | "already" | "circle" {
  const byId = new Map(perks.map((p) => [p.id, p]));
  if (byId.get(to)?.requires.includes(from)) return "already";
  const seen = new Set<string>(), ask = [from];
  while (ask.length) {
    const id = ask.pop()!;
    if (id === to) return "circle";
    if (seen.has(id)) continue;
    seen.add(id);
    ask.push(...(byId.get(id)?.requires ?? []));
  }
  return "yes";
}

/** Puts a perk in a place; the perk that stands there takes its place. The tier goes with the row, as in all the game's trees. */
export function movePerk(data: PerkData, tree: PerkTree, changes: PerkChanges, id: string, slot: string): PerkChanges {
  const perks = changedTree(data, tree, changes).perks, one = perks.find((p) => p.id === id);
  if (!one || one.slot === slot || !data.places[slot]) return changes;
  const other = perks.find((p) => p.slot === slot), out = { ...changes };
  const put = (p: PerkTreePerk, at: string) => {
    const from = data.places[p.slot]?.tier, to = data.places[at]?.tier;
    out[p.id] = { ...out[p.id], slot: at, ...(to && from !== to ? { tier: to } : {}) };
  };
  put(one, slot);
  if (other) put(other, one.slot);
  return tidyChanges(data, out);
}

/** Takes a perk out of its tree. What needs it needs it no longer (`changedTree`), until it is put back. A new one goes whole. */
export function takeOutPerk(changes: PerkChanges, id: string): PerkChanges {
  if (!isNewPerk(id)) return { ...changes, [id]: { ...changes[id], out: true } };
  return Object.fromEntries(Object.entries(changes).flatMap(([k, c]) => (k === id ? [] : [[k, c.requires?.includes(id) ? { ...c, requires: c.requires.filter((r) => r !== id) } : c]])));
}

/** The places of a tree with no perk in them. */
export function emptyPlaces(data: PerkData, tree: PerkTree, changes: PerkChanges): string[] {
  const taken = new Set(changedTree(data, tree, changes).perks.map((p) => p.slot)), screen = tree.relic ? data.art.relic : data.art.attribute;
  return screen.places.map((p) => p.slot).filter((s) => !taken.has(s) && data.places[s]?.relic === tree.relic);
}
/** A new perk in an empty place. Its name in the file is none that a save could know from before (`born`). */
export function addPerk(data: PerkData, tree: PerkTree, changes: PerkChanges, born: BornPerks, slot: string): { changes: PerkChanges; id: string } | undefined {
  if (!emptyPlaces(data, tree, changes).includes(slot)) return undefined;
  let n = 1;
  while (changes[`New.perk_${n}`] || born[`New.perk_${n}`]) n++;
  const id = `New.perk_${n}`, tier = data.places[slot].tier ?? tree.perks[0]?.tierId, used = new Set(changedTree(data, tree, changes).perks.map((p) => p.icon));
  const icon = Object.keys(data.icons).find((i) => !used.has(i)) ?? Object.keys(data.icons)[0];
  return { id, changes: { ...changes, [id]: { fresh: tree.id, slot, requires: [], name: "New Perk", levels: [{ stats: [] }], ...(icon ? { icon } : {}), ...(tier ? { tier } : {}) } } };
}
/** New perks that Apply has written before and that the modder has taken out since, by tree. */
export const gonePerks = (changes: PerkChanges, born: BornPerks): string[] => Object.keys(born).filter((id) => !changes[id]);

/** Puts a perk back as the game has it. Where another perk stands in its place now, that one goes to the place left empty, or else the perk goes to an empty place. */
export function resetPerk(data: PerkData, tree: PerkTree, changes: PerkChanges, id: string): PerkChanges {
  const own = tree.perks.find((p) => p.id === id);
  if (!own) return changes;
  const perks = changedTree(data, tree, changes).perks, now = perks.find((p) => p.id === id), there = perks.find((p) => p.slot === own.slot && p.id !== id);
  let out = { ...changes };
  delete out[id];
  if (there) {
    const taken = new Set(perks.map((p) => p.slot));
    const empty = now?.slot ?? there.slot, home = tree.perks.find((p) => p.id === there.id)?.slot;
    const to = now ? empty : home && !taken.has(home) ? home : Object.keys(data.places).find((s) => !taken.has(s) && data.places[s].relic === tree.relic && data.places[s].category === own.category);
    if (!to) return changes;
    const tier = data.places[to].tier;
    out[there.id] = { ...out[there.id], slot: to, ...(tier && tier !== data.places[there.slot].tier ? { tier } : {}) };
  }
  // A need of its own that would now go in a circle is left out.
  const needs = own.requires.filter((r) => !changes[r]?.out && mayNeed(changedTree(data, tree, { ...out, [id]: { requires: [] } }).perks, r, id) === "yes");
  if (needs.length !== own.requires.length) out[id] = { requires: needs };
  return tidyChanges(data, out);
}

/**
 * The perks the game's own scripts or records ask for by name (read in them, 2026-12-31). What such a perk does is partly
 * there: it does not go along when another perk takes its effects, and it stays when the perk is given others.
 */
const Coded = new Set(
  `Tech_Central_Milestone_3 Espionage_Central_Milestone_1 Intelligence_Left_Milestone_1 Cool_Central_Milestone_3 Tech_Inbetween_Left_3 Tech_Master_Perk_3 Tech_Central_Perk_3_2 Reflexes_Central_Milestone_2
  Intelligence_Right_Milestone_1 Espionage_Central_Perk_1_4 Espionage_Central_Perk_1_3 Espionage_Central_Perk_1_2 Espionage_Central_Perk_1_1 Body_Master_Perk_5 Body_Central_Milestone_3 Tech_Central_Perk_3_3
  Tech_Central_Perk_2_2 Tech_Central_Milestone_2 Intelligence_Left_Perk_3_4 Intelligence_Inbetween_Left_2 Cool_Left_Milestone_1 Body_Right_Milestone_2 Body_Right_Milestone_1 Tech_Left_Perk_3_3
  Tech_Left_Perk_3_01 Tech_Inbetween_Right_2 Reflexes_Right_Perk_2_2 Reflexes_Right_Perk_2_1 Reflexes_Right_Milestone_2 Reflexes_Master_Perk_5 Reflexes_Master_Perk_3 Reflexes_Inbetween_Right_2
  Reflexes_Inbetween_Left_3 Reflexes_Central_Milestone_3 Intelligence_Central_Perk_1_3 Espionage_Right_Milestone_1 Espionage_Left_Milestone_Perk Tech_Right_Milestone_3 Tech_Right_Milestone_1 Tech_Master_Perk_2
  Tech_Left_Perk_2_3 Tech_Left_Milestone_3 Tech_Central_Perk_3_4 Tech_Central_Perk_3_1 Tech_Central_Perk_2_1 Reflexes_Right_Perk_3_4 Reflexes_Right_Perk_3_1 Reflexes_Right_Perk_2_3 Reflexes_Master_Perk_2
  Reflexes_Left_Milestone_1 Reflexes_Central_Perk_2_1 Reflexes_Central_Perk_1_1 Intelligence_Master_Perk_4 Intelligence_Master_Perk_1 Intelligence_Left_Perk_3_1 Intelligence_Left_Perk_2_3 Intelligence_Left_Perk_2_2
  Intelligence_Left_Perk_2_1 Intelligence_Left_Perk_1_1 Intelligence_Inbetween_Left_3 Intelligence_Central_Perk_3_2 Intelligence_Central_Perk_2_2 Intelligence_Central_Perk_1_2 Intelligence_Central_Milestone_3
  Espionage_Right_Perk_1_1 Espionage_Left_Perk_1_2 Cool_Right_Perk_3_4 Cool_Right_Perk_3_2 Cool_Right_Perk_3_1 Cool_Right_Perk_2_1 Cool_Right_Milestone_1 Cool_Master_Perk_4 Cool_Left_Milestone_2 Cool_Inbetween_Left_2
  Cool_Central_Perk_3_4 Body_Right_Perk_3_1 Body_Left_Milestone_3 Body_Central_Perk_3_2 Tech_Central_Perk_2_3`.split(/\s+/),
);
export const isCoded = (type: string): boolean => Coded.has(type);

const quoted = (s: string): string => JSON.stringify(s);
/** Numbers as YAML has them: no exponents. */
const num = (v: number): string => (Number.isInteger(v) ? String(v) : v.toFixed(6).replace(/0+$/, ""));

/** The TweakXL file, with only what is not the game's own. `own`: the mod's name in record names. */
export function perkTweak(data: PerkData, changes: PerkChanges, own: string, born: BornPerks = {}): string {
  const out: string[] = [], records: string[] = [], record = (id: string) => (isNewPerk(id) ? `NewPerks.${newPerkType(id, own)}` : id), list = (all: readonly string[]) => `[${all.length ? ` ${all.join(", ")} ` : ""}]`;
  // The same fields as the game's own perks, each of them said: a field left out would be another perk's.
  const whole = (id: string, tree: string, p: { name: string; slot: string; category: string; tier: string; icon?: string; requires: readonly string[]; levels: readonly string[] }) => [
    `# ${p.name.replace(/\s+/g, " ")}`,
    `${record(id)}:`,
    "  $type: NewPerk",
    `  attribute: NewPerks.${tree}`,
    `  category: NewPerks.${p.category}NewPerkCategory`,
    `  enumName: ${newPerkType(id, own)}`,
    `  enumComment: ${quoted(p.name)}`,
    `  loc_name_key: ${quoted(p.name)}`,
    '  loc_desc_key: ""',
    `  slot: ${p.slot}`,
    `  tier: ${p.tier}`,
    ...(p.icon ? [`  perkIcon: ${p.icon}`] : []),
    `  requiresPerks: ${list(p.requires.map(record))}`,
    `  levels: ${list(p.levels)}`,
    "",
  ];
  for (const tree of data.trees) {
    const now = new Map(changedTree(data, tree, changes).perks.map((p) => [p.id, p]));
    const gone = tree.perks.filter((p) => changes[p.id]?.out), fresh = newPerksOf(tree, changes);
    if (gone.length + fresh.length) out.push(`NewPerks.${tree.id}.perks:`, ...gone.map((p) => `  - !remove ${p.id}`), ...fresh.map((id) => `  - !append-once ${record(id)}`), "");
    for (const id of fresh) {
      const p = now.get(id)!, names = changes[id].levels!.map((l, i) => {
        const name = `${own}.${p.type}_Level${i + 1}`;
        records.push(...levelRecord(data, l, name));
        return name;
      });
      out.push(...whole(id, tree.id, { ...p, slot: data.places[p.slot].id, tier: p.tierId, levels: names }));
    }
    // Not in the tree: only so that a save can give its points back.
    const any = tree.perks[0];
    for (const id of gonePerks(changes, born)) if (born[id].tree === tree.id && any) out.push(...whole(id, tree.id, { name: born[id].name, slot: data.places[any.slot].id, category: any.category, tier: any.tierId, requires: [], levels: [] }));
    for (const p of tree.perks) {
      const c = changes[p.id], n = now.get(p.id), lines: string[] = [];
      if (!n) continue;
      const set = (flat: string, value: string) => lines.push(`${p.id}.${flat}: ${value}`);
      if (n.slot !== p.slot) set("slot", data.places[n.slot].id);
      if (n.category !== p.category) set("category", `NewPerks.${n.category}NewPerkCategory`);
      if (n.tierId !== p.tierId) set("tier", n.tierId);
      if (n.requires.join() !== p.requires.join()) set("requiresPerks", list(n.requires.map(record)));
      if (n.icon && n.icon !== p.icon) set("perkIcon", n.icon);
      if (n.name !== p.name) set("loc_name_key", quoted(n.name));
      if (c?.levels) {
        const still = c.levels.length === p.levelIds.length && c.levels.every((l, i) => l.of === p.levelIds[i]);
        // Only the words of its own levels: the effects stay another mod's to change.
        if (still) c.levels.forEach((l, i) => l.text !== undefined && lines.push(`${p.levelIds[i]}.loc_desc_key: ${quoted(l.text)}`));
        else {
          const names = c.levels.map((l, i) => {
            if (l.of && l.of === p.levelIds[i] && l.text === undefined) return l.of;
            const name = `${own}.${p.type}_Level${i + 1}`;
            records.push(...levelRecord(data, l, name));
            return name;
          });
          set("levels", list(names));
        }
      }
      if (lines.length) out.push(`# ${p.name.replace(/\s+/g, " ")}`, ...lines, "");
    }
  }
  return [...out, ...records].join("\n").trimEnd() + "\n";
}

function levelRecord(data: PerkData, l: LevelChange, name: string): string[] {
  const text = levelText(data, l), from = l.of ? data.levels[l.of] : undefined;
  if (from && l.of) {
    // A copy: the game keeps an effect once, so two perks with the very same one would take it from each other.
    const out = [`${name}:`, `  $base: ${l.of}`];
    if (l.text !== undefined) out.push(`  loc_desc_key: ${quoted(l.text)}`);
    else if (from.key) out.push(`  loc_desc_key: ${quoted(from.key)}`);
    if (from.ui) out.push(`  uiData: ${from.ui}`);
    if (!from.effect) return [...out, ""];
    return [...out, `  dataPackage: ${name}_Effect`, "", ...effectRecord(data, l, `${name}_Effect`)];
  }
  return [
    `${name}:`,
    "  $type: NewPerkLevelData",
    '  loc_name_key: ""',
    `  loc_desc_key: ${quoted(text)}`,
    "  pointsCost: 0",
    `  dataPackage: ${name}_Effect`,
    "",
    ...effectRecord(data, l, `${name}_Effect`),
  ];
}
/** The record of what a level does, under a name of its own. */
export function effectRecord(data: PerkData, l: LevelChange, name: string): string[] {
  const from = l.of ? data.levels[l.of]?.effect : undefined, stats = l.stats ?? [];
  if (from) return [`${name}:`, `  $base: ${from}`, ""];
  return [
    `${name}:`,
    "  $type: GameplayLogicPackage",
    "  stackable: false",
    ...(stats.length ? ["  stats:", ...stats.flatMap((s) => ["    - $type: ConstantStatModifier", `      statType: ${s.stat}`, `      modifierType: ${s.kind}`, `      value: ${num(s.value)}`])] : []),
    "",
  ];
}

/**
 * The script that puts a save right when it loads. A save keeps which perks are open for buying and how often each was
 * bought, and the game only adds to it: a perk that now needs another one would stay open, and one taken out of its tree
 * would keep its points. New perks are in it too. Undefined: no change asks for it.
 */
export function perkScript(data: PerkData, changes: PerkChanges, own: string, born: BornPerks = {}): string | undefined {
  const lines: string[] = [], trees: string[] = [];
  const type = (p: PerkTreePerk) => `gamedataNewPerkType.${p.type}`;
  for (const tree of data.trees) {
    const now = new Map(changedTree(data, tree, changes).perks.map((p) => [p.id, p])), before = lines.length;
    for (const p of tree.perks) {
      const n = now.get(p.id);
      if (!Word.test(p.type)) continue;
      if (!n) lines.push(`    EdgePerksTidy.TakeBack(data, ${type(p)});`);
      else if (n.levels < p.levels) lines.push(`    EdgePerksTidy.Cap(data, ${type(p)});`);
    }
    // A perk is open when those before it are bought in full, so more levels can close the ones behind it too.
    for (const p of tree.perks) {
      const n = now.get(p.id);
      if (!n || !Word.test(p.type)) continue;
      const more = n.requires.some((r) => !p.requires.includes(r) || (now.get(r)?.levels ?? 0) > (tree.perks.find((x) => x.id === r)?.levels ?? 0));
      if (more || n.points > p.points) lines.push(`    EdgePerksTidy.Close(data, ${type(p)});`);
    }
    // And what a change opens, the game would open only at the next attribute point.
    const opens = tree.perks.some((p) => {
      const n = now.get(p.id);
      return n && (n.points < p.points || p.requires.some((r) => !n.requires.includes(r)) || n.requires.some((r) => (now.get(r)?.levels ?? 0) < (tree.perks.find((x) => x.id === r)?.levels ?? 0)));
    });
    if (lines.length > before || opens) trees.push(`    data.UnlockFreeNewPerks(gamedataAttributeDataType.${tree.id});`);
  }
  const fresh = data.trees.flatMap((t) => inOrder(changedTree(data, t, changes).perks).filter(isNewPerk)), gone = gonePerks(changes, born), news = fresh.length + gone.length > 0;
  if (!trees.length && !news) return undefined;
  const steps = [...(news ? ["    lost = EdgePerksKeep.Before(data);"] : []), ...lines, ...trees, ...(news ? ["    EdgePerksKeep.After(data, lost);"] : [])];
  return `// Made by REDcode's Perk Trees. Apply writes it again, so keep your own code in another file.
// Puts the perks in a save right that were bought or opened before this mod changed them${news ? `, and brings the new ones into
// the game. Needs redscript, Codeware and TweakXL.
//
// From your own script, with: import ${perkModule(own)}.*
//   TreePerks.Level(n"${newPerkWord([...fresh, ...gone][0])}"): how often V has bought a new perk
// Quests and other tools can read the same as a quest fact: "${newPerkType([...fresh, ...gone][0], own)}".` : "."}

module ${perkModule(own)}

public class EdgePerksTidy extends ScriptableSystem {
  private final func OnPlayerAttach(request: ref<PlayerAttachRequest>) -> Void {
    let data: ref<PlayerDevelopmentData> = PlayerDevelopmentSystem.GetData(request.owner);${news ? "\n    let lost: array<Int32>;" : ""}
    if !IsDefined(data) {
      return;
    };
${news ? "    EdgePerksNames.Ready();\n" : ""}${steps.join("\n")}
  }

  // A perk that is in no tree any more: its points go back to V.
  public final static func TakeBack(data: ref<PlayerDevelopmentData>, perk: gamedataNewPerkType) -> Void {
    let sold: Int32;
    while data.ForceSellNewPerk(perk, sold) {
    };
    data.LockNewPerk(perk);
  }

  // A perk bought more often than it has levels now.
  public final static func Cap(data: ref<PlayerDevelopmentData>, perk: gamedataNewPerkType) -> Void {
    let sold: Int32;
    let most: Int32 = RPGManager.GetNewPerkRecord(perk).GetLevelsCount();
    while data.IsNewPerkBought(perk) > most && data.ForceSellNewPerk(perk, sold) {
    };
  }

  // A perk open for buying though V may not have it yet. One that is bought stays.
  public final static func Close(data: ref<PlayerDevelopmentData>, perk: gamedataNewPerkType) -> Void {
    let needs: array<wref<NewPerk_Record>>;
    let open: Bool;
    let i: Int32 = 0;
    if !data.IsNewPerkUnlocked(perk) || data.IsNewPerkBought(perk) > 0 {
      return;
    };
    open = data.HasEnoughtAttributePoints(perk);
    RPGManager.GetNewPerkRecord(perk).RequiresPerks(needs);
    while i < ArraySize(needs) {
      if data.IsNewPerkBought(needs[i].Type()) < needs[i].GetLevelsCount() {
        open = false;
      };
      i += 1;
    };
    if !open {
      data.LockNewPerk(perk);
    };
  }
}
${news ? newPerkScript(own, fresh.map((id) => newPerkType(id, own)), gone.map((id) => newPerkType(id, own))) : ""}`;
}
/** The module of the trees' script, as the mod's own code imports it. */
export const perkModule = (own: string): string => `EdgePerks.${/^\d/.test(own) ? `m_${own}` : own}`;
/** Each perk after those it needs. */
function inOrder(perks: readonly PerkNode[]): string[] {
  const byId = new Map(perks.map((p) => [p.id, p])), out = new Set<string>(), on = new Set<string>();
  const put = (id: string) => {
    const p = byId.get(id);
    if (!p || on.has(id)) return;
    on.add(id);
    p.requires.forEach(put);
    out.add(id);
  };
  for (const p of perks) put(p.id);
  return [...out];
}
