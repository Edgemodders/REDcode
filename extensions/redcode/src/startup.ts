// The Startup Editor's list (docs/design/startup-editor.md): what plays before the main menu. The game's own three
// parts stand in their order, each played or skipped, and the modder's clips stand anywhere between them: a video, or a
// card of texts and pictures with the Ad Editor's layers and moves. This writes the game's two files for it.
// No VS Code imports and no Node ones.
import { adShape, type Ad, type AdPictures } from "./ads";
import { freeHandle, insertFront, scaled, sequenceList, type InkNode, type InkSequence, type InkStep, type Json } from "./inkWrite";

export type StartPart = "logos" | "warning" | "trailer";
export const StartParts: readonly { id: StartPart; label: string; tip: string; sequences: readonly string[] }[] = [
  { id: "logos", label: "Logos", tip: "The logos of the companies that made the game, 12 or 15 seconds.", sequences: ["logo_train", "logo_train_long"] },
  { id: "warning", label: "Warning", tip: "The game's health warning about flashing lights, in the player's language, 9 seconds.", sequences: ["loc_message"] },
  { id: "trailer", label: "Trailer", tip: "The game's trailer with the radio host, 57 seconds.", sequences: ["game_intro"] },
];

export type StartRow =
  | { kind: "game"; part: StartPart; skip: boolean }
  /** `video` is its path in the mod, `length` its seconds. */
  | { kind: "video"; id: string; name: string; video: string; length: number; off?: boolean; w?: number; h?: number }
  /** An ad in the 16x9 shape, played once. */
  | { kind: "card"; id: string; name: string; card: Ad; pictures: AdPictures; off?: boolean };

/** Every part of the game's is there once, in the game's own order: the order cannot change. */
export function startRows(rows: readonly StartRow[]): StartRow[] {
  const own = (r: StartRow) => r.kind !== "game";
  const order = rows.flatMap((r) => (r.kind === "game" ? [r.part] : []));
  if (StartParts.every((p, i) => order[i] === p.id) && order.length === StartParts.length) return [...rows];
  // Put right: the clips keep their order and stand before the logos.
  return [...rows.filter(own), ...StartParts.map((p): StartRow => rows.find((r) => r.kind === "game" && r.part === p.id) ?? { kind: "game", part: p.id, skip: true })];
}

const lengthOf = (r: StartRow) => (r.kind === "video" ? r.length : r.kind === "card" ? r.card.length : 0);

/**
 * Which of the game's animations each clip plays in, and when: those before the first part and right after it go with the
 * logos, those after the warning with the warning. The game does not play the trailer at every start (not known when), so
 * a clip goes with it only where it stands after it.
 */
export function startPlan(rows: readonly StartRow[]): { part: StartPart; skip: boolean; before: StartRow[]; after: StartRow[] }[] {
  const plan = StartParts.map((p) => ({ part: p.id, skip: true, before: [] as StartRow[], after: [] as StartRow[] }));
  let at = -1;
  for (const r of startRows(rows)) {
    if (r.kind === "game") plan[++at]!.skip = r.skip;
    else if (!r.off && lengthOf(r) > 0) (at < 0 ? plan[0]!.before : plan[at]!.after).push(r);
  }
  return plan;
}

const Width = 3840, Height = 2160;
const Still = { mode: "EasyIn", curve: "Linear" } as const;

/** Where a video of this size stands, as large as fits. One of the screen's own form, or nearly, fills it. */
function whole(w = Width, h = Height): { x: number; y: number; w: number; h: number } {
  const k = Math.min(Width / w, Height / h), fit = (n: number, screen: number) => (n * k > screen * 0.99 ? screen : Math.round(n * k)), to = { w: fit(w, Width), h: fit(h, Height) };
  return { x: (Width - to.w) / 2, y: (Height - to.h) / 2, ...to };
}

/** One clip as a part of the screen, seen only from `start` on for its length. */
function clipNode(r: Exclude<StartRow, { kind: "game" }>, index: number, start: number, total: number): { node: InkNode; targets: InkSequence["targets"]; resources: string[] } {
  const length = lengthOf(r), box = { name: r.id, x: 0, y: 0, w: Width, h: Height };
  const shown: InkStep[] = [];
  const show = (from: number, to: number, on: number) => {
    if (to > from) shown.push({ what: "Transparency", from: on, to: on, start: from, duration: to - from, ...Still });
  };
  show(0, start, 0);
  show(start, start + length, 1);
  show(start + length, total, 0);
  const opacity = start === 0 ? 1 : 0;
  // A video of another form than the screen's is shown whole, as in the preview.
  if (r.kind === "video") return { node: { ...box, ...whole(r.w, r.h), kind: "video", video: r.video, loop: false, opacity }, targets: [{ path: [index], steps: [...shown, { what: "Video", start, duration: length, ...Still }] }], resources: [r.video] };
  const { item, sequence } = adShape({ ...r.card, loop: 0 }, r.id, "16x9", r.pictures), k = Width / item.size[0];
  const children = item.children.map((c) => scaled(c, k));
  const moved = (s: InkStep): InkStep => ({ ...s, start: s.start + start, ...(s.what === "Translation" ? { from: [s.from[0] * k, s.from[1] * k], to: [s.to[0] * k, s.to[1] * k] } : {}) }) as InkStep;
  return {
    node: { ...box, kind: "canvas", children, opacity },
    targets: [{ path: [index], steps: shown }, ...sequence.targets.map((t) => ({ path: [index, ...t.path], steps: t.steps.map(moved) }))],
    resources: [...new Set(children.flatMap((c) => (c.kind === "image" ? [c.atlas] : c.kind === "text" ? [c.font] : [])))],
  };
}

type Handle = { HandleId?: string; HandleRefId?: string; Data?: Json };

/**
 * The game's two files changed for a list: `widget` (splash_screen_loading.inkwidget) only when clips of the modder's own
 * play, `anim` (splash_screen_loading_animations.inkanim) always. Both are given as the game has them, as JSON.
 */
export function startFiles(rows: readonly StartRow[], game: { widget: string; anim: string }): { widget?: string; anim: string } {
  const plan = startPlan(rows), anim = JSON.parse(game.anim) as Json;
  const list = ((anim.Data as Json).RootChunk as Json).sequences as Handle[];
  const own = plan.flatMap((p) => [...p.before, ...p.after]) as Exclude<StartRow, { kind: "game" }>[];
  // Our clips stand in one box in front, so every path of the game's counts one more.
  if (own.length) for (const s of list) for (const t of (s.Data?.targets ?? []) as Handle[]) if (Array.isArray(t.Data?.path) && t.Data.path.length) t.Data.path = [(t.Data.path[0] as number) + 1, ...(t.Data.path as number[]).slice(1)];

  const nodes: InkNode[] = [], resources = new Set<string>();
  for (const p of plan) {
    const names = StartParts.find((s) => s.id === p.part)!.sequences;
    const time = (rs: readonly StartRow[]) => rs.reduce((n, r) => n + lengthOf(r), 0);
    const base = nodes.length;
    let made = false;
    for (const s of list) {
      const name = ((s.Data?.name as Json | undefined)?.$value ?? "") as string;
      if (!s.Data || !names.includes(name)) continue;
      if (p.skip) {
        s.Data.definitions = [];
        s.Data.targets = [];
      }
      const lead = time(p.before), game = p.skip ? 0 : lengthOfSequence(s.Data), total = lead + game + time(p.after);
      if (lead) later(s.Data, lead);
      const targets: InkSequence["targets"] = [];
      let at = 0, i = base;
      for (const r of [...p.before, undefined, ...p.after]) {
        if (!r) {
          at += game;
          continue;
        }
        if (r.kind === "game") continue;
        const c = clipNode(r, i++, at, total);
        // Both of the logos' animations show the same boxes.
        if (!made) nodes.push(c.node);
        for (const x of c.resources) resources.add(x);
        targets.push(...c.targets.map((t) => ({ path: [0, ...t.path], steps: t.steps })));
        at += lengthOf(r);
      }
      made = true;
      if (!targets.length) continue;
      const added = sequenceList([{ name, targets }], freeHandle(anim))[0] as Handle;
      (s.Data.definitions as unknown[]).push(...(added.Data!.definitions as unknown[]));
      (s.Data.targets as unknown[]).push(...(added.Data!.targets as unknown[]));
    }
  }
  if (!nodes.length) return { anim: JSON.stringify(anim) };
  const widget = JSON.parse(game.widget) as Json;
  insertFront(widget, 0, { kind: "canvas", name: "edge_start", x: 0, y: 0, w: Width, h: Height, children: nodes }, [...resources]);
  return { widget: JSON.stringify(widget), anim: JSON.stringify(anim) };
}

/** When the last step of one of the game's sequences ends. */
function lengthOfSequence(s: Json): number {
  let end = 0;
  for (const d of (s.definitions ?? []) as Handle[]) for (const i of (d.Data?.interpolators ?? []) as Handle[]) end = Math.max(end, Number(i.Data?.startDelay ?? 0) + Number(i.Data?.duration ?? 0));
  return end;
}
/** Everything in one of the game's sequences, its sounds too, later by some seconds. */
function later(s: Json, by: number): void {
  for (const d of (s.definitions ?? []) as Handle[]) {
    for (const i of (d.Data?.interpolators ?? []) as Handle[]) if (i.Data) i.Data.startDelay = Number(i.Data.startDelay ?? 0) + by;
    for (const e of (d.Data?.events ?? []) as Handle[]) if (e.Data) e.Data.startTime = Number(e.Data.startTime ?? 0) + by;
  }
}
