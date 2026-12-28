// The commands, the animation view's hook and REDcodeApi.generateAnimation for making clips (AT2 in
// docs/design/animation-tools.md), over src/animMake.ts.

import * as path from "node:path";
import * as vscode from "vscode";
import * as fs from "node:fs";
import { asBridge, BoneGroups, bonesOf, changedAt, checkSteps, clipOnBody, controlRigFor, editClip, EditedClipError, exitsOf, makeExitClip, type MadeClip, type HeadView, type ControlRig, editSourceGlb, footContacts, handBodyOf, IkBones, madeClips, orAsBefore, pairsOf, projectAt, readGlb, readHandPose, rebaseClip, rigFor, Rigs, saveDraft, standInGlb, stepsDiffer, suggestPins, markTreeEdited, type EditStep, type HandPoseId, type LayerSource, type Model } from "../../../packages/anim-core/src/index";
import { Cancelled, makeClip, makeRig, StageText, type MakeDeps, type MakeRequest, type MakeResult } from "./animMake";
import type { AnimationState, AnimMaker } from "./cr2wEditor";
import { animPairs } from "./animPairs";
import { gamePathOfUri } from "./gameFs";
import { ProjectFolders } from "./project";

export interface AnimCommandsHost {
  deps: MakeDeps;
  /** The open project's folder, or undefined. */
  projectDir(): string | undefined;
  /** Opens an .anims at a clip in the animation view, from a camera and moment when given. */
  open(file: string, clip: string, state?: AnimationState): Promise<void>;
  /** A key for another tool, asking the modder (REDcodeApi.keys). */
  keyFor(caller: string): Promise<string | undefined>;
  /** Opens a .glb in Blender with the animation script and calls onSave after each save Blender exports (AE5). */
  blender(o: { glb: string; label: string; onSave: () => Promise<void> }): Promise<boolean>;
  /** Reads an open .anims again from disk, its view rebuilt in place. */
  reload(file: string): Promise<void>;
  /** An open .anims with changes in its tree not saved yet, which a rebuild would lose. */
  unsaved(file: string): boolean;
  /** The pair mode (PM1): the pair of the clip in this file changed, so its open view reads it again. */
  pairChanged(file: string): void;
}

/** The modder kept the changes saved in a clip's tree, so it was not rebuilt. */
class KeptTree extends Error {
  constructor(clip: string) {
    super(`Not rebuilt: ${clip} keeps the changes saved in its tree`);
  }
}

/** A made clip's edits for the animation view's Edit panel (AE2). */
export interface EditInfo {
  clip: string;
  seconds: number;
  steps: EditStep[];
  /** Steps changed in the Edit tab or the timeline and not applied yet, kept in the record (`draft`). */
  draft?: EditStep[];
  edited?: string;
  canUndo: boolean;
  /** An Undo to take back (the owner's AE5 run). */
  canRedo: boolean;
  /** Just rebuilt from the panel: the reopened tab shows the panel again. */
  open: boolean;
  /** The rig's bones by name, and its bone groups. */
  bones: string[];
  groups: Record<string, string[]>;
  /** The bones a pin or a move works on. */
  ikBones: string[];
  /** Where each foot rests and how far it slides there, and the pins that would hold the sliding ones. */
  feet: { contacts: { bone: string; from: number; to: number; slide: number }[]; suggestedPins: EditStep[] };
  /** The project's other made clips on this rig, for a Layer. */
  others: string[];
  /** PS4: on V's skeletons, the camera on the head as anim-core works it out on Apply, for Eyes to show it before. */
  headView?: HeadView;
  /** V's control rig, so the timeline's preview has the control bones (the camera's parents among them) as Apply does. */
  controls?: ControlRig;
  /** The camera stays as the clip as made has it (an exit clip): the preview works the control rig with ownCamera. */
  ownCamera?: boolean;
  /** An exit clip: the clip it plays backwards. */
  exitOf?: string;
}

/** What REDcodeApi.generateAnimation takes (since the release with AT2). */
export interface GenerateAnimationOptions {
  /** What the animation shows. */
  prompt: string;
  /** "man_base" (default), "woman_base", "player_man" or "player_woman" (V), or the rig's game path. */
  rig?: string;
  /** Seconds: 4 to 10 for text-to-motion-3.0, 5 to 10 for its Lite and Mini. Default 5. */
  length?: number;
  model?: Model;
  /** No travel across the floor (default true). */
  inPlace?: boolean;
  /** The legs held still, for arm and upper body motions. */
  upperBodyOnly?: boolean;
  /** The clip's name; from the prompt when left out. */
  name?: string;
  /** Replace a game clip (in a copy of its set in the project) instead of making a new clip. */
  replace?: { set: string; clip: string };
  /** Open the clip in REDcode's animation view when made (default true). */
  open?: boolean;
}

const rigPathOf = (rig: string | undefined) => {
  if (!rig) return Rigs.man_base.rig;
  const known = (Rigs as Record<string, (typeof Rigs)[keyof typeof Rigs] | undefined>)[rig];
  return known ? known.rig : rig.toLowerCase();
};

/** A make with a notification showing its stages. */
function withStages(title: string, deps: MakeDeps, req: MakeRequest): Promise<MakeResult> {
  return Promise.resolve(
    vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title }, (progress) => makeClip(deps, req, (stage) => progress.report({ message: StageText[stage] }))),
  );
}

export function registerAnimCommands(context: vscode.ExtensionContext, host: AnimCommandsHost): { maker: AnimMaker; generateAnimation: (options: GenerateAnimationOptions, caller: string) => Promise<MakeResult>; beforePack: () => Promise<boolean> } {
  const run = (fn: () => Promise<unknown>) => async () => {
    try {
      await fn();
    } catch (e) {
      if (e instanceof Cancelled) return;
      const message = e instanceof Error ? e.message : String(e);
      host.deps.log.appendLine(`Make: ${message}`);
      void vscode.window.showErrorMessage(`REDcode: ${message}`);
    }
  };
  const done = async (r: MakeResult) => {
    await host.open(r.file, r.clip);
    const said = `Made ${r.clip}${r.cost !== undefined ? ` ($${r.cost.toFixed(2)})` : ""} in ${r.set}.`;
    void vscode.window.showInformationMessage([said, ...r.notes].join(" "));
  };
  const pickRig = async (): Promise<string | undefined> => {
    const pick = await vscode.window.showQuickPick(
      Object.values(Rigs).map((r) => ({ label: r.label, description: r.id, rig: r.rig })),
      { title: "Who the animation is for", placeHolder: "NPCs on the base man's or woman's rig, or V (NPC animations do not play on V)" },
    );
    return pick?.rig;
  };
  const askPrompt = () =>
    vscode.window.showInputBox({
      title: "Generate with Uthana",
      prompt: "What the animation shows",
      placeHolder: "a man stands relaxed, raises his right hand and waves hello, then lowers it",
      ignoreFocusOut: true,
      validateInput: (v) => (v.trim() ? undefined : "Say what it shows"),
    });
  const askLength = async (): Promise<number | undefined> => {
    const pick = await vscode.window.showQuickPick(
      [4, 5, 6, 8, 10].map((s) => ({ label: `${s} seconds`, description: `$${(s * 0.1).toFixed(2)} with text-to-motion-3.0`, s })),
      { title: "How long" },
    );
    return pick?.s;
  };
  const activeAnims = (): vscode.Uri | undefined => {
    const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
    const uri = input instanceof vscode.TabInputCustom ? input.uri : undefined;
    return uri && /\.anims$/i.test(uri.path) ? uri : undefined;
  };
  const setPathOf = (uri: vscode.Uri | undefined): string | undefined => {
    if (!uri) return undefined;
    const game = gamePathOfUri(uri);
    if (game) return game;
    const dir = host.projectDir();
    if (!dir || uri.scheme !== "file") return undefined;
    const archive = path.join(dir, ProjectFolders.archive);
    const rel = path.relative(archive, uri.fsPath);
    return rel.startsWith("..") || path.isAbsolute(rel) ? undefined : rel.split(path.sep).join("\\");
  };

  context.subscriptions.push(
    vscode.commands.registerCommand("redcode.anims.generate", (args?: Partial<MakeRequest>) =>
      run(async () => {
        const rig = args?.rig ?? (await pickRig());
        if (!rig) return;
        const prompt = args?.prompt ?? (await askPrompt());
        if (!prompt) return;
        const length = args?.length ?? (await askLength());
        if (!length) return;
        await done(await withStages("Generating with Uthana", host.deps, { action: "generate", rig, prompt, length, model: args?.model, inPlace: args?.inPlace, name: args?.name, replace: args?.replace }));
      })(),
    ),
    vscode.commands.registerCommand("redcode.anims.addClip", (node?: { kind?: string; file?: string } | string) =>
      run(async () => {
        const given = typeof node === "string" ? node : node?.kind === "file" ? node.file : undefined;
        const file = given && /\.glb$/i.test(given) ? given : undefined;
        const rig = await pickRig();
        if (!rig) return;
        const name = await vscode.window.showInputBox({ title: "Add an Animation from GLB", prompt: "The animation's name (lowercase letters, digits and _); from the file's name when empty", ignoreFocusOut: true });
        if (name === undefined) return;
        await done(await withStages("Adding the animation", host.deps, { action: "glb", rig, file, name: name || undefined }));
      })(),
    ),
    vscode.commands.registerCommand("redcode.anims.replaceClip", (args?: { set?: string; clip?: string; file?: string; prompt?: string; length?: number }) =>
      run(async () => {
        const set =
          args?.set ??
          (await vscode.window.showInputBox({
            title: "Replace a Game Animation",
            prompt: "The game's .anims set that holds the animation",
            value: setPathOf(activeAnims()) ?? "",
            ignoreFocusOut: true,
            validateInput: (v) => (/\.anims$/i.test(v.trim()) ? undefined : "An .anims game path"),
          }));
        if (!set) return;
        const clip = args?.clip ?? (await vscode.window.showInputBox({ title: "Replace a Game Animation", prompt: `The animation in ${set.split("\\").pop()} to replace, by name`, ignoreFocusOut: true }));
        if (!clip) return;
        const how = args?.file ? "glb" : args?.prompt ? "generate" : (await vscode.window.showQuickPick([{ label: "Generate with Uthana", how: "generate" as const }, { label: "From a GLB…", how: "glb" as const }], { title: `Replace ${clip} with` }))?.how;
        if (!how) return;
        const rigInfo = await host.deps.bridge().request<{ items: { rig?: string | null }[] }>("anims.info", { files: [set.trim()] }).catch(() => undefined);
        const rig = rigInfo?.items?.[0]?.rig ?? (await pickRig());
        if (!rig) return;
        let prompt = args?.prompt;
        let length = args?.length;
        if (how === "generate") {
          prompt ??= await askPrompt();
          if (!prompt) return;
          length ??= await askLength();
          if (!length) return;
        }
        await done(await withStages(`Replacing ${clip}`, host.deps, { action: how, rig, prompt, length, file: args?.file, replace: { set: set.trim(), clip } }));
      })(),
    ),
  );

  /**
   * The project folder a clip's file is in: the open project, or any other folder with a .cpmodproj above it. So a clip
   * on EDGEanim's Desk, which no open project has, is edited as one in a project is.
   */
  const projectOf = (file: string): string | undefined => {
    const open = host.projectDir();
    const full = path.resolve(file);
    if (open && full.toLowerCase().startsWith(path.resolve(open).toLowerCase() + path.sep)) return open;
    for (let d = path.dirname(full); path.dirname(d) !== d; d = path.dirname(d)) {
      if (path.basename(d).toLowerCase() !== "source") continue;
      const dir = path.dirname(d);
      try {
        if (fs.readdirSync(dir).some((f) => f.toLowerCase().endsWith(".cpmodproj"))) return dir;
      } catch {
        return undefined;
      }
    }
    return undefined;
  };
  /** The project's made clip whose own set this file is. */
  const madeOf = (file: string) => {
    const dir = projectOf(file);
    if (!dir) return undefined;
    const want = path.resolve(file).toLowerCase();
    const archive = path.join(dir, ProjectFolders.archive);
    return madeClips(projectAt(dir)).find((m) => path.join(archive, ...m.set.split("\\")).toLowerCase() === want);
  };
  /** The pair mode (PM1): a clip changed, so the open view of the person it is paired with draws it again. */
  const tellPartner = (file: string) => {
    const m = madeOf(file);
    const dir = projectOf(file);
    if (!m || !dir) return;
    // Everyone it is paired with: the same move can be there for several bodies.
    for (const p of pairsOf(projectAt(dir))) {
      if (!p.clips.some((c) => c?.id === m.id)) continue;
      for (const other of p.clips) if (other && other.id !== m.id) host.pairChanged(path.join(dir, ProjectFolders.archive, ...other.set.split("\\")));
    }
  };
  /** One make at a time, from any animation view: two at once would write the same project together. */
  let making = false;

  // ---- the Animation Editor in the animation view (docs/design/animation-editor.md, AE2) ----
  /** Each edited clip's earlier step lists, newest last, by its record's id: Undo puts the last back. Kept while REDcode runs. */
  const history = new Map<string, { steps: EditStep[]; base?: string }[]>();
  /** What each Undo took away, newest last, for Redo; a new Apply or a Blender save clears it. */
  const future = new Map<string, { steps: EditStep[]; base?: string }[]>();
  /**
   * A copy of a clip's starting point, as it is now or in `from`, for an Undo or Redo that crosses a Blender save: in
   * REDcode's cache (not the project), each under a name of its own.
   */
  const keepBase = (m: { id: string; name: string; glb: string }, from?: string) => {
    const dir = path.join(host.deps.cacheDir, "anim-edit", m.id.replace(/[^\w.-]+/g, "_"));
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${m.name}.${Date.now()}.base.glb`);
    // With no steps, as right after a Blender save, the clip itself is its starting point and there is no .base.glb.
    const base = path.join(path.dirname(m.glb), `${m.name}.base.glb`);
    fs.copyFileSync(from ?? (fs.existsSync(base) ? base : m.glb), file);
    return file;
  };
  /** Moves one state from one list to the other: the clip as it is now goes onto `to`, and `from`'s last is put back. */
  const travel = async (file: string, from: Map<string, { steps: EditStep[]; base?: string }[]>, to: Map<string, { steps: EditStep[]; base?: string }[]>, none: string) => {
    const m = madeOf(file);
    const last = m ? from.get(m.id)?.pop() : undefined;
    if (!m || !last) throw new Error(none);
    const now = { steps: (m.edits ?? []) as EditStep[], base: last.base ? keepBase(m) : undefined };
    const list = to.get(m.id) ?? [];
    list.push(now);
    if (list.length > 30) list.shift();
    to.set(m.id, list);
    // Across a Blender save the starting point changes too: it goes back first, then its steps.
    try {
      return await orAsBefore(projectAt(projectOf(file)!), m.name, m.set, () => {
        if (last.base) fs.copyFileSync(last.base, path.join(path.dirname(m.glb), `${m.name}.base.glb`));
        return applySteps(file, last.steps, false);
      });
    } catch (e) {
      // The clip is as it was, so the same Undo or Redo can be asked for again.
      list.pop();
      from.get(m.id)?.push(last);
      throw e;
    }
  };
  /** The file rebuilt last and when: its tab, opening again, shows the Edit panel where the modder left it. */
  let rebuilt: { file: string; at: number } | undefined;
  const editInfo = async (file: string): Promise<EditInfo | undefined> => {
    const m = madeOf(file);
    if (!m) return undefined;
    checkSteps(m.name, m.edits, m.draft);
    // On V's skeletons the camera rule learnt from V's own clips (once, then from the cache); none if it cannot be read.
    const rig = rigFor(m.anim.rig);
    const controls = rig?.madeOn ? await controlRigFor(asBridge(host.deps.bridge()), host.deps.cacheDir, rig).catch(() => undefined) : undefined;
    const glb = readGlb(fs.readFileSync(m.glb));
    const names = glb.json.nodes.map((n) => n.name ?? "").filter(Boolean);
    // The skeleton's joints only, in the rig's order: the file's other nodes (Armature, the meshes) are no bones.
    const joints = (glb.json.skins?.[0]?.joints ?? []).map((i) => glb.json.nodes[i]?.name ?? "").filter(Boolean);
    const contacts = footContacts(glb);
    const dir = projectOf(file)!;
    return {
      clip: m.name,
      seconds: m.anim.seconds,
      steps: (m.edits ?? []) as EditStep[],
      ...(Array.isArray(m.draft) ? { draft: m.draft as EditStep[] } : {}),
      edited: m.edited,
      canUndo: (history.get(m.id)?.length ?? 0) > 0,
      canRedo: (future.get(m.id)?.length ?? 0) > 0,
      open: !!rebuilt && rebuilt.file === path.resolve(file).toLowerCase() && Date.now() - rebuilt.at < 30000,
      bones: (joints.length ? joints : names).filter((n) => !["Root", "Trajectory", "reference_joint"].includes(n)),
      groups: Object.fromEntries(BoneGroups.map((g) => [g, bonesOf(g, names)])),
      ikBones: IkBones,
      feet: { contacts: contacts.map((c) => ({ bone: c.bone, from: c.from, to: c.to, slide: c.slide })), suggestedPins: suggestPins(contacts) },
      others: madeClips(projectAt(dir)).filter((x) => x.name !== m.name && x.anim.rig.toLowerCase() === m.anim.rig.toLowerCase()).map((x) => x.name),
      ...(controls?.headView ? { headView: controls.headView, controls } : {}),
      ...(m.ownCamera ? { ownCamera: true } : {}),
      ...(m.exitOf ? { exitOf: m.exitOf.clip } : {}),
    };
  };
  /**
   * Unapplied steps waiting to be written into their clip's record, by file: a drag on the timeline changes them many
   * times a second, so the last one is written a moment later. The timer runs in the extension, so a tab closed
   * straight after a change still keeps it.
   */
  const drafts = new Map<string, { file: string; steps: EditStep[] | null; timer: ReturnType<typeof setTimeout> }>();
  const writeDraft = (key: string, file: string, steps: EditStep[] | null) => {
    drafts.delete(key);
    const m = madeOf(file);
    const dir = projectOf(file);
    if (!m || !dir) return;
    try {
      // Back to what is applied (an Undo): nothing waits.
      saveDraft(projectAt(dir), m.name, steps && stepsDiffer(steps, m.edits, m.anim.seconds) ? steps : null, m.set);
      tellPartner(file);
    } catch (e) {
      host.deps.log.appendLine(`Animation Editor: ${m.name}'s unapplied steps were not kept: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  /** A change waiting to be written is written now. */
  const settle = (file: string) => {
    const key = path.resolve(file).toLowerCase();
    const waiting = drafts.get(key);
    if (!waiting) return;
    clearTimeout(waiting.timer);
    writeDraft(key, waiting.file, waiting.steps);
  };
  /** A change waiting to be written is dropped: Apply, Undo and Redo clear the draft themselves. */
  const dropDraft = (file: string) => {
    const key = path.resolve(file).toLowerCase();
    const was = drafts.get(key);
    if (was) clearTimeout(was.timer);
    drafts.delete(key);
  };
  context.subscriptions.push({
    // REDcode closing: what waits is written now.
    dispose: () => {
      for (const [key, d] of [...drafts]) {
        clearTimeout(d.timer);
        writeDraft(key, d.file, d.steps);
      }
    },
  });
  /**
   * A rebuild makes the clip's set new from its steps, so changes saved in its tree go (EDGEweb, 2026-12-28: Ctrl+S
   * twice lost one without a word). Asked first; throws KeptTree when the modder keeps them.
   */
  const mayLoseTree = async (m: MadeClip) => {
    if (!m.treeEdited) return;
    const pick = await vscode.window.showWarningMessage(
      `${m.name} has changes you saved in its tree. Rebuilding the animation loses them.`,
      { modal: true, detail: "Its file is made new from the animation's steps. To keep those changes, cancel, or note them and set them again afterwards." },
      "Rebuild",
    );
    if (pick !== "Rebuild") throw new KeptTree(m.name);
  };
  /** The rebuilds running now, by file: a save (Ctrl+S) while Apply runs waits for it and does not start a second one. */
  const rebuilding = new Map<string, Promise<unknown>>();
  /** Rebuilds the clip from its steps, then reopens its tab at it (the set on disk is new). */
  const applySteps = (file: string, steps: EditStep[], remember: boolean) => {
    const key = path.resolve(file).toLowerCase();
    const run = rebuildFrom(file, steps, remember);
    rebuilding.set(key, run);
    const done = () => {
      if (rebuilding.get(key) === run) rebuilding.delete(key);
    };
    run.then(done, done);
    return run;
  };
  const rebuildFrom = async (file: string, steps: EditStep[], remember: boolean) => {
    const m = madeOf(file);
    if (!m) throw new Error("This file is not an animation's own set: only animations in a project can be edited here for now");
    // Before anything is dropped: on No, the steps go on waiting.
    await mayLoseTree(m);
    dropDraft(file);
    const dir = projectOf(file)!;
    const before = (m.edits ?? []) as EditStep[];
    const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Editing ${m.name}` }, () =>
      editClip(asBridge(host.deps.bridge()), projectAt(dir), m.name, steps, { cacheDir: host.deps.cacheDir, set: m.set, loseTree: true }),
    );
    if (remember) {
      const list = history.get(m.id) ?? [];
      list.push({ steps: before });
      if (list.length > 30) list.shift();
      history.set(m.id, list);
      future.delete(m.id);
    }
    host.deps.log.appendLine(`Animation Editor: ${m.name}, ${steps.length} step(s): ${r.report.steps.map((x) => x.did).join("; ") || "unedited"}`);
    host.deps.refresh();
    tellPartner(file);
    rebuilt = { file: path.resolve(file).toLowerCase(), at: Date.now() };
    // Its exit clip plays the clip as it was: offered again, not made behind the modder's back.
    const exits = m.exitOf ? [] : exitsOf(projectAt(dir), m.name);
    if (exits.length) {
      void vscode.window.showInformationMessage(`${exits.map((x) => x.name).join(", ")} still plays ${m.name} as it was before this Apply.`, "Make Exit Animation Again").then((go) => {
        const now = go ? madeOf(file) : undefined;
        if (now) makeExit(now).catch((e) => void vscode.window.showErrorMessage(`REDcode: ${e instanceof Error ? e.message : String(e)}`));
      });
    }
    // The editor reads the new set again in place (src/cr2wEditor.ts, animsEdit).
    return { clip: m.name, seconds: r.report.seconds, did: r.report.steps };
  };
  /**
   * The phone scene's end (the owner, 2026-12-07): the made clip as applied, played backwards, as <name>_out; opened in
   * its own tab. An exit with steps of the modder's is made again only on their word.
   */
  const makeExit = async (m: MadeClip): Promise<{ clip: string } | null> => {
    if (making) throw new Error("Another animation is being made; wait for it to finish.");
    const dir = projectOf(m.record)!;
    const project = projectAt(dir);
    const bridge = asBridge(host.deps.bridge());
    const once = (overwriteEdited: boolean) =>
      vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Making the exit animation of ${m.name}` }, () =>
        makeExitClip(bridge, project, m.name, { cacheDir: host.deps.cacheDir, set: m.set, overwriteEdited }),
      );
    making = true;
    let r: Awaited<ReturnType<typeof makeExitClip>>;
    try {
      try {
        r = await once(false);
      } catch (e) {
        if (!(e instanceof EditedClipError)) throw e;
        const go = await vscode.window.showWarningMessage(`${e.clip} has changes of its own, which making it again would lose.`, { modal: true }, "Make It Again");
        if (go !== "Make It Again") return null;
        r = await once(true);
      }
    } finally {
      making = false;
    }
    host.deps.log.appendLine(`Exit animation: ${r.name}, ${m.name} played backwards, ${r.seconds.toFixed(2)} s, ${r.marks} prop mark(s)`);
    host.deps.refresh();
    const exitFile = path.join(dir, ProjectFolders.archive, ...r.set.split("\\"));
    await host.reload(exitFile).catch(() => undefined);
    await host.open(exitFile, r.name);
    void vscode.window.showInformationMessage(
      `Made ${r.name}: ${m.name} played backwards, ${r.seconds.toFixed(2)} s${r.marks ? `, its prop marks reversed (${r.marks})` : ""}. Play it before ending the workspot, so V puts things away.`,
    );
    return { clip: r.name };
  };
  /** Where a clip made in this file's view goes: beside a made clip (EDGEanim's Desk stays the Desk), else the open project. */
  const makesIn = (file?: string): string | undefined => (file && madeOf(file) ? projectOf(file) : host.projectDir());
  const maker: AnimMaker = {
    pair: animPairs({ deps: host.deps, projectDir: () => host.projectDir(), projectOf, madeOf, settle, open: (file, clip, state) => host.open(file, clip, state), changed: (file) => host.pairChanged(file), reload: (file) => host.reload(file) }),
    why: (rig, file) => (!makesIn(file) ? "Open a project first: animations go into it." : makeRig(rig).why),
    rigs: () => Object.values(Rigs).map((r) => ({ id: r.id, label: r.label, rig: r.rig })),
    run: async (req, onStage, file) => {
      if (making) throw new Error("Another animation is being made; wait for it to finish.");
      making = true;
      try {
        // A notification with each stage too, seen from any tab while the panel waits.
        const r = await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: req.action === "generate" ? "Generating with Uthana" : "Making the animation" },
          (progress) =>
            makeClip(makesIn(file) === host.projectDir() ? host.deps : { ...host.deps, projectDir: () => makesIn(file)! }, req, (stage, detail) => {
              progress.report({ message: StageText[stage] });
              onStage(stage, detail);
            }),
        );
        await host.open(r.file, r.clip);
        return r;
      } finally {
        making = false;
      }
    },
    madeClipOf: (file) => madeOf(file)?.name,
    checkMade: (file) => {
      const m = madeOf(file);
      if (m) checkSteps(m.name, m.edits, m.draft);
    },
    editInfo,
    // The Animation Timeline (TL2): the clip as made, or an animation block's clip, for the page's live preview.
    clipBytes: async (file, source) => {
      const m = madeOf(file);
      if (!m) throw new Error("This file is not an animation's own set");
      const bytes = await editSourceGlb(asBridge(host.deps.bridge()), projectAt(projectOf(file)!), m.name, source, { cacheDir: host.deps.cacheDir, set: m.set });
      return bytes.toString("base64");
    },
    // TL10: a hand pose from the game's own clips, on this made clip's body (the woman's for woman_base and V's female skeleton).
    handPose: async (file, pose, side) => {
      const m = madeOf(file);
      if (!m) throw new Error("This file is not an animation's own set");
      const r = await readHandPose(asBridge(host.deps.bridge()), host.deps.cacheDir, pose as HandPoseId, handBodyOf(m.anim.rig), side);
      return { clip: r.ref.clip, bones: r.bones };
    },
    draft: (file, steps) => {
      const key = path.resolve(file).toLowerCase();
      const was = drafts.get(key);
      if (was) clearTimeout(was.timer);
      drafts.set(key, { file, steps, timer: setTimeout(() => writeDraft(key, file, steps), 400) });
    },
    edit: (file, steps) => applySteps(file, steps, true),
    applyWaiting: async (file) => {
      const running = rebuilding.get(path.resolve(file).toLowerCase());
      if (running) {
        // Its own caller shows the result, or says why it failed.
        await running.catch(() => undefined);
        return "running";
      }
      settle(file);
      const m = madeOf(file);
      if (!m || !stepsDiffer(m.draft, m.edits, m.anim.seconds)) return "none";
      checkSteps(m.name, m.edits, m.draft);
      try {
        await applySteps(file, m.draft as EditStep[], true);
      } catch (e) {
        if (e instanceof KeptTree) return "kept";
        throw e;
      }
      return "applied";
    },
    treeSaved: (file) => {
      const m = madeOf(file);
      if (m) markTreeEdited(projectAt(projectOf(file)!), m.name, m.set);
    },
    undo: (file) => travel(file, history, future, "Nothing to undo"),
    redo: (file) => travel(file, future, history, "Nothing to redo"),
    blender: async (file) => {
      const m = madeOf(file);
      if (!m) throw new Error("This file is not an animation's own set");
      const rig = rigFor(m.anim.rig);
      if (!rig) throw new Error(`${m.name} is on ${m.anim.rig}; only animations on the base man's and woman's rigs and V's open in Blender`);
      const dir = projectOf(file)!;
      const bridge = asBridge(host.deps.bridge());
      // The clip as it plays now, on the base body, for Blender (decision 7 of docs/design/animation-timeline.md).
      const glb = path.join(path.dirname(m.glb), `${m.name}.blender.glb`);
      const body = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Preparing ${m.name} for Blender` }, () => standInGlb(bridge, host.deps.cacheDir, rig));
      fs.writeFileSync(glb, clipOnBody(readGlb(fs.readFileSync(body)), readGlb(fs.readFileSync(m.glb)), m.name));
      // When the clip was last built by a save from this Blender.
      let saved = "";
      return host.blender({
        glb,
        label: m.name,
        onSave: async () => {
          // Each save is the clip's new starting point; the first keeps the one before it, with its steps, for Undo. So does
          // one after an Undo or an Apply here, which else could not be reached again.
          const now = madeOf(file);
          if (now) await mayLoseTree(now);
          const r = await rebaseClip(bridge, projectAt(dir), m.name, fs.readFileSync(glb), { cacheDir: host.deps.cacheDir, set: m.set, keepBefore: !now || changedAt(now) !== saved, by: "Blender", loseTree: true });
          if (r.before) {
            const list = history.get(m.id) ?? [];
            // A copy of its own: the next Blender writes over <name>.before.glb.
            list.push({ steps: r.before.steps, base: keepBase(m, r.before.file) });
            history.set(m.id, list);
          }
          future.delete(m.id);
          saved = changedAt(r.record);
          rebuilt = { file: path.resolve(file).toLowerCase(), at: Date.now() };
          host.deps.log.appendLine(`Animation Editor: ${m.name} from Blender, ${r.report.seconds.toFixed(2)} s; its steps folded in`);
          host.deps.refresh();
          await host.reload(file);
          tellPartner(file);
        },
      });
    },
    madeFromOf: (file) => {
      const m = madeOf(file);
      return m ? { ...(m.source ?? {}), made: (m.source?.made as string | undefined) ?? m.made } : undefined;
    },
    exit: async (file) => {
      const m0 = madeOf(file);
      if (!m0) throw new Error("This file is not an animation's own set");
      if (m0.exitOf) throw new Error(`${m0.name} is the exit of ${m0.exitOf.clip}: make the exit from that one`);
      // A change on its way into the record is written first, so the check below sees it.
      settle(file);
      const m = madeOf(file)!;
      if (stepsDiffer(m.draft, m.edits, m.anim.seconds)) throw new Error(`${m.name} has changes not applied yet: Apply or Revert them first (the exit plays the animation as applied)`);
      return makeExit(m);
    },
  };

  /** REDcodeApi.generateAnimation: the caller's key use is asked of the modder, as REDcodeApi.keys asks it. */
  const generateAnimation = async (o: GenerateAnimationOptions, caller: string): Promise<MakeResult> => {
    if (!o || typeof o.prompt !== "string" || !o.prompt.trim()) throw new Error("generateAnimation needs a prompt");
    const key = await host.keyFor(caller);
    if (!key) throw new Error(`${caller} may not use the Uthana key, or none is set`);
    const r = await makeClip(
      { ...host.deps, uthanaKey: async () => key },
      { action: "generate", rig: rigPathOf(o.rig), prompt: o.prompt, length: o.length, model: o.model, inPlace: o.inPlace, upperBodyOnly: o.upperBodyOnly, name: o.name, replace: o.replace },
    );
    if (o.open !== false) await host.open(r.file, r.clip);
    return r;
  };
  /**
   * Before Pack and Play and Pack and Install: the game gets an animation as last applied, so ask about the open
   * project's with changes waiting on their timelines. False to stop.
   */
  const beforePack = async (): Promise<boolean> => {
    const dir = host.projectDir();
    if (!dir) return true;
    for (const d of [...drafts.values()]) settle(d.file);
    const { archiveDir } = projectAt(dir);
    const waiting = madeClips(projectAt(dir))
      .filter((c) => stepsDiffer(c.draft, c.edits, c.anim.seconds))
      .map((c) => ({ name: c.name, file: path.join(archiveDir, ...c.set.split("\\")) }));
    if (!waiting.length) return true;
    const one = waiting.length === 1;
    const names = waiting.map((w) => w.name);
    const listed = names.length > 6 ? `${names.slice(0, 5).join(", ")} and ${names.length - 5} more` : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
    const pick = await vscode.window.showWarningMessage(
      `${listed} ${one ? "has" : "have"} changes you have not applied.`,
      { modal: true, detail: `The game gets an animation as it was last applied. Apply First puts the changes in, then packs. Undo in the animation's view takes them out again.` },
      "Apply First",
      "Pack Without Them",
    );
    if (!pick) return false;
    if (pick !== "Apply First") return true;
    const unsaved = waiting.find((w) => host.unsaved(w.file));
    if (unsaved) throw new Error(`${unsaved.name} has unsaved changes in its tree: save or revert them first`);
    for (const w of waiting) {
      const did = await maker.applyWaiting(w.file);
      if (did === "kept") return false;
      if (did === "applied") await host.reload(w.file);
    }
    return true;
  };
  return { maker, generateAnimation, beforePack };
}
