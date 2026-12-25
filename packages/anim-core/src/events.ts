// PS3: the Props lane's steps as the game's item events in a clip (docs/design/animation-timeline.md, the phone
// scene's plan). The game puts an item in a slot when a clip played by a workspot reaches an
// animAnimEvent_WorkspotItem with a workEquipItemToSlotAction, and takes it out at one with a
// workUnequipFromSlotAction; the phone probe (2026-12-05) saw both fire on V through REDnode's
// world.useWorkspot("player"). A patch cannot add a handle to an array of handles, so the events are written
// through the file's JSON.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Bridge } from "./game";
import type { TimelineStep } from "./timeline";

export type PropStep = Extract<TimelineStep, { step: "prop" }>;

/** One item event, at a time in seconds from the clip's start. */
export interface ClipEvent {
  at: number;
  /** The event's name in the clip (the game's own are such as phone_on and phone_off). */
  name: string;
  /** Put item (a TweakDB item) in slot (a TweakDB attachment slot). */
  equip?: { item: string; slot: string };
  /** Take whatever is in this slot out. */
  unequip?: string;
}

/** The slot most items in a hand go to. */
export const DefaultSlot = "AttachmentSlots.WeaponRight";

/** The Props lane's steps between from and to (seconds) as events, their times from from; sorted by time. */
export function propEvents(steps: { step: string }[], from = 0, to = Infinity): ClipEvent[] {
  const out: ClipEvent[] = [];
  for (const s of steps) {
    if (s.step !== "prop") continue;
    const p = s as PropStep;
    if (!(p.at >= from - 1e-6 && p.at < to - 1e-6)) continue;
    const at = Math.max(0, p.at - from);
    if (p.equip) out.push({ at, name: p.name || "item_on", equip: { item: p.equip, slot: p.slot || DefaultSlot } });
    else if (p.unequip || p.slot) out.push({ at, name: p.name || "item_off", unequip: p.unequip || p.slot! });
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * What each slot holds at time t from the Props marks (the last mark at or before t), as Equip events at 0: put at the
 * start of a clip a workspot plays next (a loop, a frozen hold), since the game takes a workspot's items away when one
 * animation hands over to the next. The game's own idles do the same: the crowd's stand__2h_phone__03 equips its phone
 * at its first frame (the owner, 2026-12-06: the phone went at the end of the first round of a frozen clip).
 */
export function heldEvents(steps: { step: string }[], t: number): ClipEvent[] {
  const held = new Map<string, ClipEvent>();
  for (const e of propEvents(steps, 0, t + 1e-6)) {
    if (e.equip) held.set(e.equip.slot, { at: 0, name: e.name, equip: e.equip });
    else if (e.unequip) held.delete(e.unequip);
  }
  return [...held.values()];
}

/**
 * The Props marks of a clip played backwards over its `seconds` (an exit clip): what the hands hold at the end is put
 * there at 0; an Equip at t takes its slot's item out at seconds - t; an Unequip at t puts back at seconds - t what
 * the slot held just before it. Marks past the end are left out, as the clip leaves them out.
 */
export function reversedProps(steps: { step: string }[], seconds: number): PropStep[] {
  const r = (s: number) => Math.round(s * 1000) / 1000;
  const out: PropStep[] = heldEvents(steps, seconds).map((e) => ({ step: "prop", at: 0, equip: e.equip!.item, slot: e.equip!.slot }));
  const holds = new Map<string, string>();
  for (const e of propEvents(steps, 0, seconds)) {
    const at = r(seconds - e.at);
    if (e.equip) {
      if (at > 1e-6) out.push({ step: "prop", at, unequip: e.equip.slot });
      holds.set(e.equip.slot, e.equip.item);
    } else if (e.unequip) {
      const was = holds.get(e.unequip);
      if (was && at > 1e-6) out.push({ step: "prop", at, equip: was, slot: e.unequip });
      holds.delete(e.unequip);
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

const cname = (v: string) => ({ $type: "CName", $storage: "string", $value: v });
const tdbid = (v: string) => ({ $type: "TweakDBID", $storage: "string", $value: v });
const text = (v: unknown) => (v && typeof v === "object" && "$value" in v ? String((v as { $value: unknown }).$value ?? "") : String(v ?? ""));

/** The highest HandleId in a WolvenKit JSON tree. */
function maxHandle(node: unknown): number {
  let max = -1;
  const walk = (n: unknown) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!n || typeof n !== "object") return;
    for (const [k, v] of Object.entries(n)) {
      if (k === "HandleId") max = Math.max(max, Number(v));
      else walk(v);
    }
  };
  walk(node);
  return max;
}

/** A set's clip entries in its JSON: the entry and its clip's name. */
function entries(root: { animations?: unknown[] }): { entry: Record<string, unknown>; name: string }[] {
  return (root.animations ?? []).map((a) => {
    const entry = ((a as { Data?: unknown }).Data ?? a) as Record<string, unknown>;
    const anim = entry.animation as { Data?: { name?: unknown } } | undefined;
    return { entry, name: text(anim?.Data?.name) };
  });
}

/** A clip's item events, read from its set (fps: the clip's frames a second). */
export async function readClipEvents(bridge: Bridge, file: string, clip: string, fps = 30): Promise<ClipEvent[]> {
  const root = await setJson(bridge, file, (j) => j);
  const e = entries(root.Data.RootChunk).find((x) => x.name.toLowerCase() === clip.toLowerCase());
  if (!e) throw new Error(`${path.basename(file)} has no animation ${clip}`);
  const list = ((e.entry.events as { Data?: { events?: unknown[] } } | undefined)?.Data?.events ?? []) as { Data?: Record<string, unknown> }[];
  const out: ClipEvent[] = [];
  for (const h of list) {
    const d = h.Data;
    if (!d || d.$type !== "animAnimEvent_WorkspotItem") continue;
    const at = Number(d.startFrame ?? 0) / fps;
    for (const a of (d.actions as { Data?: Record<string, unknown> }[] | undefined) ?? []) {
      const ad = a.Data;
      if (ad?.$type === "workEquipItemToSlotAction") out.push({ at, name: text(d.eventName), equip: { item: text(ad.item), slot: text(ad.itemSlot) } });
      else if (ad?.$type === "workUnequipFromSlotAction") out.push({ at, name: text(d.eventName), unequip: text(ad.itemSlot) });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * Sets the item events of clips in a set file (.anims), by clip name: each named clip's events become exactly
 * the list given (none: no events). Other clips and other event kinds are left alone. fps: the clips' frames a second.
 */
export async function writeClipEvents(bridge: Bridge, file: string, byClip: Record<string, ClipEvent[]>, fps = 30): Promise<void> {
  await setJson(bridge, file, (j) => {
    let next = maxHandle(j) + 1;
    const handle = (data: Record<string, unknown>) => ({ HandleId: String(next++), Data: data });
    for (const { entry, name } of entries(j.Data.RootChunk)) {
      const want = Object.entries(byClip).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1];
      if (!want) continue;
      const old = entry.events as { HandleId?: string; Data?: { events?: { Data?: { $type?: string } }[] } } | undefined;
      // Other kinds of event the clip has (sounds, effects) stay; its item events are replaced.
      const others = (old?.Data?.events ?? []).filter((h) => h.Data?.$type !== "animAnimEvent_WorkspotItem");
      const items = want.map((e) =>
        handle({
          $type: "animAnimEvent_WorkspotItem",
          actions: [
            e.equip
              ? handle({ $type: "workEquipItemToSlotAction", item: tdbid(e.equip.item), itemSlot: tdbid(e.equip.slot) })
              : handle({ $type: "workUnequipFromSlotAction", itemSlot: tdbid(e.unequip ?? DefaultSlot) }),
          ],
          durationInFrames: 0,
          eventName: cname(e.name),
          startFrame: Math.max(0, Math.round(e.at * fps)),
        }),
      );
      const frame = (h: { Data?: unknown }) => Number((h.Data as { startFrame?: number } | undefined)?.startFrame ?? 0);
      const all = [...others, ...items].sort((a, b) => frame(a) - frame(b));
      if (!all.length) entry.events = { HandleRefId: "-1" };
      else if (old?.Data) old.Data.events = all;
      else entry.events = handle({ $type: "animEventsContainer", events: all });
    }
    return j;
  }, true);
}

/** The set's WolvenKit JSON, changed by edit and written back when write is set. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function setJson(bridge: Bridge, file: string, edit: (j: any) => any, write = false): Promise<any> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "anim-core-events-"));
  try {
    const json = path.join(dir, "set.json");
    await bridge.request("cr2w.fileToJson", { file, outFile: json });
    const j = edit(JSON.parse(fs.readFileSync(json, "utf8")));
    if (write) {
      fs.writeFileSync(json, JSON.stringify(j));
      await bridge.request("cr2w.fromJson", { outFile: file, jsonFile: json });
    }
    return j;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
