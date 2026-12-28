// The pair mode's host half (docs/design/pair-mode.md, PM1): a second person for a made clip, kept in the project as
// <pair>.pair.json over anim-core's pair.ts. The animation view asks through AnimMaker.pair; what it draws is
// webview/animPair.ts.

import * as path from "node:path";
import * as vscode from "vscode";
import { addClip, asBridge, bodiesOf, bodyOfClip, bodySourceChanged, changesBody, checkSteps, clipAsShown, clipForBody, freeName, holdProblem, isPlayerRig, madeClips, makeBodiesForGame, newPair, otherBodies, pairGameChanged, pairOf, pairOnBody, projectAt, recordOf, removePair, removePairForGame, rigFor, Rigs, savePair, slug, standingGlb, stepsDiffer, swapLead, type EditStep, type FoundPair, type MadeClip, type PairHold, type PairMark, type PairPlace } from "../../../packages/anim-core/src/index";
import type { MakeDeps } from "./animMake";
import type { AnimationState } from "./cr2wEditor";
import { ProjectFolders } from "./project";

/** The pair a made clip is in, as the Pair tab shows it. */
export interface PairInfo {
  id: string;
  name: string;
  /** Which person this file's clip is: 0 leads. */
  me: 0 | 1;
  people: { name: string; rig: string; who: string; seconds: number; gone: boolean }[];
  /** Where the second stands from the leader, in the game's axes. */
  place: PairPlace;
  holds?: PairHold[];
  endAsBegan?: number;
  marks?: PairMark[];
  /** Made for the game: "current", or "changed" when a clip or the place is newer than the files, on any of its bodies. */
  game?: "current" | "changed";
  /** The same move on each body it has (PM4), this one among them, and which person changes. */
  bodies: { id: string; label: string; clip: string }[];
  changes: 0 | 1;
  /** A body the move can still be made for. */
  more: boolean;
  /** This body's clip was made from this one, which was applied since. */
  behind?: string;
  /** Just made for this body: its holds on named places are to be put on this body's skin. */
  refit?: boolean;
}

/** What the Pair tab changes of a pair, whole: where they stand, the holds, the end. */
export type PairShape = { place: PairPlace; holds: PairHold[]; endAsBegan: number | null; marks: PairMark[] };

/** The other person of a pair, for the view: the clip as its modder sees it now, and its steps for the timeline. */
export interface PairPersonData {
  glb: Buffer;
  rig: string;
  name: string;
  steps: EditStep[];
  /** It has steps not applied yet, which are shown. */
  draft: boolean;
}

export interface PairApi {
  info(file: string): PairInfo | null;
  /** Asks who the other person is and makes the pair; null when cancelled. */
  add(file: string): Promise<PairInfo | null>;
  person(file: string): Promise<PairPersonData>;
  change(file: string, next: PairShape): PairInfo;
  /** The other person leads. */
  lead(file: string): PairInfo;
  /** The other person's clip in its own tab, from the same camera and moment. */
  open(file: string, state?: AnimationState): Promise<void>;
  /** The same move with the other person on another body: shown, when it is there; asked for and made, without an id. */
  body(file: string, id?: string): Promise<PairInfo | null>;
  /** The other person's clip made again from the one it came from, its own changes kept. */
  match(file: string): Promise<PairInfo>;
  /** Make for Game (PM2): the pair's files, the mod's list and its script; what to do next is offered. */
  game(file: string): Promise<PairInfo>;
  /** Takes the pair apart, on the modder's word; both clips stay. False when cancelled. */
  remove(file: string): Promise<boolean>;
}

export interface PairHost {
  deps: MakeDeps;
  /** The open project, which Make for Game writes into. */
  projectDir(): string | undefined;
  /** The project folder a file is in: the open one, or another (EDGEanim's Desk). */
  projectOf(file: string): string | undefined;
  /** The project's made clip whose own set this file is. */
  madeOf(file: string): MadeClip | undefined;
  /** Writes a clip's waiting steps into its record now. */
  settle(file: string): void;
  open(file: string, clip: string, state?: AnimationState): Promise<void>;
  /** The pair a file's clip is in changed: its open view reads it again. */
  changed(file: string): void;
  /** Reads an open .anims again from disk. */
  reload(file: string): Promise<void>;
}

export function animPairs(host: PairHost): PairApi {
  const project = (file: string) => {
    const dir = host.projectOf(file);
    if (!dir) throw new Error("This animation is in no project: a pair is kept in one.");
    return projectAt(dir);
  };
  const fileOf = (c: MadeClip) => path.join(host.projectOf(c.record)!, ProjectFolders.archive, ...c.set.split("\\"));
  /** The body each clip's view shows, by the clip's id, when its move has several; and the pairs just made for one. */
  const shown = new Map<string, string>();
  const fresh = new Set<string>();
  const mine = (file: string): { pair: FoundPair; person: 0 | 1; clip: MadeClip } => {
    const clip = host.madeOf(file);
    const found = clip && pairOf(project(file), clip, shown.get(clip.id));
    if (!clip || !found) throw new Error("This animation is in no pair");
    return { ...found, clip };
  };
  const tell = (pair: FoundPair) => pair.clips.forEach((c) => c && host.changed(fileOf(c)));
  const gameOf = (pair: FoundPair): "current" | "changed" | undefined =>
    !pair.game ? undefined : pairGameChanged(pair) ? "changed" : "current";
  const projectOfPair = (pair: FoundPair) => project(pair.file);
  const infoOf = (pair: FoundPair, me: 0 | 1): PairInfo => {
    const p = projectOfPair(pair);
    const family = bodiesOf(p, pair);
    const games = family.map(gameOf);
    const changes = (x: FoundPair) => changesBody(x, family);
    const labelOf = (x: FoundPair) => rigFor(x.clips[changes(x)]?.anim.rig ?? x.people[changes(x)].rig)?.label ?? "Another body";
    const other = pair.clips[changes(pair)];
    const behind = other && bodySourceChanged(p, other);
    const game = games.some(Boolean) ? (games.every((g) => g === "current") ? ("current" as const) : ("changed" as const)) : undefined;
    return {
      ...shapeOf(pair, me),
      ...(game ? { game } : {}),
      bodies: family.map((x) => ({ id: x.id, label: labelOf(x), clip: x.clips[changes(x)]?.name ?? x.people[changes(x)].clip })),
      changes: changes(pair),
      more: missing(family).length > 0,
      ...(behind ? { behind: behind.name } : {}),
      ...(fresh.has(pair.id) ? { refit: true } : {}),
    };
  };
  const missing = (family: FoundPair[]) => otherBodies().filter((r) => !family.some((x) => bodyOfClip(x.clips[changesBody(x, family)] ?? { anim: { rig: "" } })?.id === r.id));
  const shapeOf = (pair: FoundPair, me: 0 | 1) => ({
    id: pair.id,
    name: pair.name,
    me,
    people: pair.people.map((p, i) => {
      const c = pair.clips[i];
      const rig = c?.anim.rig ?? p.rig;
      return { name: c?.name ?? p.clip, rig, who: rigFor(rig)?.label ?? rig.split("\\").pop() ?? rig, seconds: c?.anim.seconds ?? 0, gone: !c };
    }),
    place: pair.place,
    ...(pair.holds?.length ? { holds: pair.holds } : {}),
    ...(pair.endAsBegan ? { endAsBegan: pair.endAsBegan } : {}),
    ...(pair.marks?.length ? { marks: pair.marks } : {}),
  });
  const info = (file: string): PairInfo | null => {
    const clip = host.madeOf(file);
    const found = clip && pairOf(project(file), clip, shown.get(clip.id));
    return found ? infoOf(found.pair, found.person) : null;
  };

  return {
    info,
    add: async (file) => {
      const p = project(file);
      const m = host.madeOf(file);
      if (!m) throw new Error("Only an animation of this project can have a second person");
      const old = info(file);
      if (old) return old;
      type Pick = vscode.QuickPickItem & { rig?: (typeof Rigs)[keyof typeof Rigs]; clip?: MadeClip };
      const free = madeClips(p).filter((c) => c.id !== m.id && rigFor(c.anim.rig) && !pairOf(p, c));
      const items: Pick[] = [
        { label: "Standing still, to edit", kind: vscode.QuickPickItemKind.Separator },
        ...Object.values(Rigs).map((rig) => ({ label: rig.label, description: `a new animation, ${m.anim.seconds.toFixed(2)} s as ${m.name}`, rig })),
        ...(free.length ? [{ label: "An animation of this project", kind: vscode.QuickPickItemKind.Separator }, ...free.map((c) => ({ label: c.name, description: `${rigFor(c.anim.rig)!.label}, ${c.anim.seconds.toFixed(2)} s`, clip: c }))] : []),
      ];
      const pick = await vscode.window.showQuickPick(items, { title: `The second person with ${m.name}`, placeHolder: "Who stands with them", matchOnDescription: true });
      if (!pick) return null;
      let other = pick.clip;
      if (!other) {
        const rig = pick.rig!;
        const base = freeName(m.name, (n) => !!recordOf(p, n), "partner");
        const typed = await vscode.window.showInputBox({
          title: `The second person's animation: ${rig.label}`,
          prompt: "Its name in the project (lowercase letters, digits and _)",
          value: base,
          ignoreFocusOut: true,
          validateInput: (v) => (!v.trim() ? "Give it a name" : recordOf(p, slug(v.trim())) ? `The project already has an animation named ${slug(v.trim())}` : undefined),
        });
        if (typed === undefined) return null;
        const name = slug(typed.trim());
        const bridge = asBridge(host.deps.bridge());
        await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Making ${name}, standing still` }, async () => {
          const s = await standingGlb(bridge, host.deps.cacheDir, rig, m.anim.seconds, name);
          await addClip(bridge, p, rig, name, s.glb, { seconds: s.seconds, license: { source: "game", note: `Standing still, from the game's own ${rig.referenceClip}: for mods of the game, as any game file` } }, { record: { source: "standing", set: rig.referenceSet, clip: rig.referenceClip, made: new Date().toISOString() } });
        });
        other = madeClips(p).find((c) => c.name === name);
        if (!other) throw new Error(`${name} was made but is not among the project's animations`);
      }
      // V leads when only one of them is V (the owner, 2026-12-18); else the clip that was open.
      const isV = (c: MadeClip) => !!rigFor(c.anim.rig) && isPlayerRig(rigFor(c.anim.rig)!);
      const [lead, second] = isV(other) && !isV(m) ? [other, m] : [m, other];
      const pair = newPair(p, m.name, lead, second);
      host.deps.log.appendLine(`Pair: ${pair.name}, ${lead.name} leads, ${second.name} faces them`);
      host.deps.refresh();
      if (pick.clip) host.changed(fileOf(other));
      return infoOf(pair, lead.id === m.id ? 0 : 1);
    },
    person: async (file) => {
      const { pair, person } = mine(file);
      const other = pair.clips[1 - person];
      if (!other) throw new Error(`${pair.people[1 - person].clip} is not in the project any more`);
      checkSteps(other.name, other.edits, other.draft);
      host.settle(fileOf(other));
      const p = project(file);
      const now = madeClips(p).find((c) => c.id === other.id) ?? other;
      const shown = await clipAsShown(asBridge(host.deps.bridge()), p, now.name, { cacheDir: host.deps.cacheDir, set: now.set });
      return { glb: shown.glb, rig: now.anim.rig, name: now.name, steps: ((shown.draft ? now.draft : now.edits) ?? []) as EditStep[], draft: stepsDiffer(now.draft, now.edits, now.anim.seconds) };
    },
    change: (file, next) => {
      const { pair, person } = mine(file);
      for (const h of next.holds) {
        const why = holdProblem(h);
        if (why) throw new Error(`A hold cannot be kept: ${why}`);
      }
      fresh.delete(pair.id);
      const saved = savePair(project(file), { ...pair, place: next.place, holds: next.holds, endAsBegan: next.endAsBegan ?? undefined, marks: next.marks.map((m) => ({ ...m, name: slug(m.name, "mark") })) });
      const other = saved.clips[1 - person];
      if (other) host.changed(fileOf(other));
      return infoOf(saved, person);
    },
    lead: (file) => {
      const { pair, person } = mine(file);
      const saved = savePair(project(file), { ...swapLead(pair), file: pair.file });
      const other = saved.clips[person];
      if (other) host.changed(fileOf(other));
      return infoOf(saved, (1 - person) as 0 | 1);
    },
    open: async (file, state) => {
      const { pair, person } = mine(file);
      const other = pair.clips[1 - person];
      if (!other) throw new Error(`${pair.people[1 - person].clip} is not in the project any more`);
      await host.open(fileOf(other), other.name, state ? { ...state, clip: other.name } : undefined);
    },
    body: async (file, id) => {
      const { pair, person, clip } = mine(file);
      const p = project(file);
      const show = async (to: FoundPair, family: FoundPair[]) => {
        const me = to.clips.findIndex((c) => c?.id === clip.id);
        if (me >= 0) {
          shown.set(clip.id, to.id);
          return infoOf(to, me as 0 | 1);
        }
        // The clip open here is the one that changes: the other body's clip has a view of its own.
        const c = to.clips[changesBody(to, family)];
        if (c) await host.open(fileOf(c), c.name);
        return infoOf(pair, person);
      };
      const family = bodiesOf(p, pair);
      if (id) {
        const to = family.find((x) => x.id === id);
        if (!to) throw new Error("That body is not there any more");
        return show(to, family);
      }
      const at = changesBody(family[0], family);
      if (family[0].clips[at]) host.settle(fileOf(family[0].clips[at]!));
      const from = bodiesOf(p, pair)[0]?.clips[at];
      if (from && stepsDiffer(from.draft, from.edits, from.anim.seconds)) throw new Error(`${from.name} has changes not applied yet: open it and press Apply first, so the other body moves the same`);
      const pick = await vscode.window.showQuickPick(
        missing(family).map((rig) => ({ label: rig.label, rig })),
        { title: `${family[0].name} with someone else`, placeHolder: "The same move, with an animation for this body. The place, holds and marks come along" },
      );
      if (!pick) return null;
      const made = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Making ${family[0].name} for: ${pick.label}` }, () => pairOnBody(asBridge(host.deps.bridge()), p, pair, pick.rig, { cacheDir: host.deps.cacheDir }));
      host.deps.log.appendLine(`Pair: ${made.pair.name}, ${family[0].name} with ${pick.label}`);
      host.deps.refresh();
      fresh.add(made.pair.id);
      return show(made.pair, bodiesOf(p, made.pair));
    },
    match: async (file) => {
      const { pair, person } = mine(file);
      const p = project(file);
      const was = pair.clips[changesBody(pair, bodiesOf(p, pair))];
      // A change on its way into its record is written first, so the check below sees it.
      if (was) host.settle(fileOf(was));
      const c = was && madeClips(p).find((x) => x.id === was.id);
      const from = c && bodySourceChanged(p, c);
      const rig = c && bodyOfClip(c);
      if (!c || !from || !rig) throw new Error("This animation is up to date already");
      if (stepsDiffer(c.draft, c.edits, c.anim.seconds)) throw new Error(`${c.name} has changes not applied yet: Apply or Revert them first`);
      // The clip is made again from the other one, with its own steps on top. What Blender did, or a change saved in its tree, is no step.
      if (c.reshaped || c.treeEdited) {
        const where = c.reshaped && c.treeEdited ? "Blender and in its tree" : c.reshaped ? "Blender" : "its tree";
        const go = await vscode.window.showWarningMessage(`${c.name} was changed in ${where}. Match makes it again from ${from.name}, and what you did in ${where} is lost.`, { modal: true, detail: "Changes you applied to it in REDcode since then are kept." }, "Match");
        if (go !== "Match") return infoOf(pair, person);
      }
      await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Bringing ${c.name} up to date with ${from.name}` }, () => clipForBody(asBridge(host.deps.bridge()), p, from, rig, c.name, { cacheDir: host.deps.cacheDir }));
      host.deps.refresh();
      await host.reload(fileOf(c));
      tell(pair);
      const now = pairOf(p, pair.clips[person]!, pair.id);
      return infoOf(now?.pair ?? pair, person);
    },
    game: async (file) => {
      if (host.projectOf(file) !== host.projectDir()) throw new Error("Put this pair in your mod's project first (Add to Project on the Desk): its files for the game go there");
      const { pair, person } = mine(file);
      const p = project(file);
      const family = bodiesOf(p, pair);
      const all = family.flatMap((x) => x.clips.filter((c): c is MadeClip => !!c));
      for (const c of all) host.settle(fileOf(c));
      // The files take the clips as applied, so a change left waiting would quietly be missing from them.
      const waiting = madeClips(p).filter((c) => all.some((x) => x.id === c.id) && stepsDiffer(c.draft, c.edits, c.anim.seconds));
      if (waiting.length) throw new Error(`${waiting.map((c) => c.name).join(" and ")} ${waiting.length > 1 ? "have" : "has"} changes not applied yet: Apply or Revert them first`);
      const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Making ${family[0].name} for the game` }, () => makeBodiesForGame(asBridge(host.deps.bridge()), p, pair, { cacheDir: host.deps.cacheDir }));
      host.deps.log.appendLine(`Pair: ${pair.name} made for the game: ${r.files.join(", ")}${r.notes.length ? ` (${r.notes.join(" ")})` : ""}`);
      host.deps.refresh();
      const script = path.join(p.dir, r.script);
      const say = r.notes.length ? vscode.window.showWarningMessage : vscode.window.showInformationMessage;
      const who = family.map((x) => rigFor(x.clips[changesBody(x, family)]!.anim.rig)!.label.replace(" (average)", "").toLowerCase());
      void say(`Made ${family[0].name} for the game${who.length > 1 ? `, for a ${who.join(" and a ")}` : ""}, with a script that plays it (it needs Codeware). ${r.notes.join(" ")}`.trim(), "Pack and Install", "Open Script").then(async (go) => {
        if (go === "Pack and Install") await vscode.commands.executeCommand("redcode.packAndInstall");
        else if (go === "Open Script") await vscode.window.showTextDocument(vscode.Uri.file(script));
      });
      const now = pairOf(p, pair.clips[person]!, pair.id);
      return infoOf(now?.pair ?? pair, person);
    },
    remove: async (file) => {
      const { pair } = mine(file);
      const bodies = bodiesOf(project(file), pair).length;
      const go = await vscode.window.showWarningMessage(`Take the pair ${pair.name} apart?`, { modal: true, detail: `Both animations stay in the project. Where they stand from each other (${path.basename(pair.file)}) is deleted${pair.game ? ", and so are its files for the game" : ""}.${bodies > 1 ? " The same move on its other bodies stays." : ""}` }, "Take Apart");
      if (go !== "Take Apart") return false;
      removePair(pair, project(file));
      if (pair.game) await removePairForGame(asBridge(host.deps.bridge()), project(file), pair.name);
      host.deps.refresh();
      tell(pair);
      return true;
    },
  };
}
