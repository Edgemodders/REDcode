// Perk Trees (docs/design/perk-trees.md): one editor tab with the game's six perk screens, drawn from the modder's own copy
// of the game, with the modder's changes to them and screens of their own, kept in the open project. What it reads of the game is
// kept in REDcode's cache for the game build, so only the first time takes long.

import * as path from "node:path";
import * as vscode from "vscode";
import { EditorTab, type EditorTabHost } from "./editorTab";
import { gameStamp, stampFolder } from "./exportCache";
import { locLanguage } from "./locView";
import { standsNow } from "./madeFiles";
import { cleanChanges } from "./perkEdit";
import { addScreen, applyPerks, changesKey, foreignPerks, forgetPerk, isScreenId, keepScreen, listScreens, readPerks, screenFile, screensToMake, takeOutPerks, writePerks } from "./perkProject";
import { cleanScreen, emptyScreen, screenFrom } from "./perkScreens";
import { perkData, pictureFile, type PerkCall } from "./perkTrees";
import { fontFile, type FromPerkPage, type PerkData, type ToPerkPage } from "./perkTypes";
import type { ProjectInfo } from "./project";

export class PerkTreesView extends EditorTab<FromPerkPage, ToPerkPage> {
  private reading: Promise<{ data: PerkData; dir: string }> | undefined;
  private readonly born = Date.now();

  constructor(host: EditorTabHost) {
    super(host, { viewType: "redcode.perkTrees", name: "Perk Trees", folder: "perks", what: "the perk trees and screens", of: "the game's perks", stays: "Your changes and your screens stay in the editor, so Apply puts them back." });
  }

  protected take(m: FromPerkPage): void {
    switch (m.type) {
      case "ready":
        return void this.begin();
      case "log":
        return this.log(m.text);
      case "record":
        return void vscode.commands.executeCommand("redcode.openTweakRecord", m.path);
      case "newProject":
        return void vscode.commands.executeCommand("redcode.newProject");
      case "changes":
        return this.next(async (project) => {
          const setup = readPerks(project.dir);
          writePerks(project.dir, { ...setup, changes: cleanChanges(m.changes) });
        });
      case "forget":
        return this.next(async (project) => (writePerks(project.dir, forgetPerk(readPerks(project.dir), m.id)), this.send()));
      case "screen":
        return this.next(async (project) => void keepScreen(project.dir, m.id, cleanScreen(m.design)));
      case "newScreen":
        return this.next((project) => this.newScreen(project, m.from));
      case "dropScreen":
        return this.next((project) => this.dropScreen(project, m.id));
      case "apply":
        return this.next((project) => this.apply(project));
      case "back":
        return this.next((project) => this.back(project));
    }
  }

  /** `open`: the screen to show now. */
  protected send(open?: string): void {
    if (!this.panel) return;
    const project = this.host.project();
    if (!project) return this.post({ type: "setup", changes: {}, born: {}, applied: false, made: false, screens: [] });
    const screens = listScreens(project.dir), at = { project: project.name, dir: project.dir, screens, ...(open ? { open } : {}) };
    try {
      const { changes, made, applied, born = {} } = readPerks(project.dir);
      this.post({ type: "setup", ...at, changes, born, applied: applied === changesKey(changes, screens.flatMap(({ id, design }) => (design ? [{ id, design }] : [])), born) && made.length > 0 && standsNow(project.dir, true, { made }).applied, made: made.length > 0 });
    } catch (e) {
      this.post({ type: "setup", ...at, changes: {}, born: {}, applied: false, made: false, error: e instanceof Error ? e.message : String(e) });
    }
  }

  private async newScreen(project: ProjectInfo, from: string | undefined): Promise<void> {
    const { data } = await this.game(), tree = data.trees.find((t) => t.id === from);
    const name = await vscode.window.showInputBox({ title: "New Perk Screen", prompt: "Its title, as the player reads it. You can change it later.", value: tree ? `My ${tree.name}` : "", placeHolder: "Netrunning", validateInput: (v) => (v.trim() ? undefined : "Give it a title.") });
    if (!name?.trim()) return;
    const title = name.trim().slice(0, 120);
    this.send(addScreen(project.dir, title, tree ? screenFrom(data, tree, title) : emptyScreen(title)));
  }
  private async dropScreen(project: ProjectInfo, id: string): Promise<void> {
    if (!isScreenId(id)) return;
    const title = listScreens(project.dir).find((s) => s.id === id)?.design?.title || id;
    const pick = await vscode.window.showWarningMessage(`Delete the perk screen "${title}"?`, { modal: true, detail: "It goes to the recycle bin." }, "Delete");
    if (pick !== "Delete") return;
    await vscode.workspace.fs.delete(vscode.Uri.file(screenFile(project.dir, id)), { useTrash: true });
    this.send();
  }

  private async begin(): Promise<void> {
    const panel = this.panel;
    try {
      const { data, dir } = await this.game();
      if (this.panel !== panel) return;
      this.post({
        type: "data",
        data,
        textures: data.art.textures.map((t) => this.url(pictureFile(dir, t))),
        fonts: Object.fromEntries(data.art.fonts.map((w) => [w, this.url(path.join(dir, "fonts", fontFile(w)))])),
      });
      this.send();
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      this.log(text);
      this.post({ type: "error", text });
    }
  }
  private url(file: string): string {
    return this.panel?.webview.asWebviewUri(vscode.Uri.file(file)).toString() ?? "";
  }

  private game(): Promise<{ data: PerkData; dir: string }> {
    return (this.reading ??= this.read().catch((e) => {
      this.reading = undefined;
      throw e;
    }));
  }
  private async read(): Promise<{ data: PerkData; dir: string }> {
    // After a reload the tab can come back before REDbridge has started: give it half a minute.
    while (!this.host.bridge()?.running && Date.now() - this.born < 30_000) await new Promise((r) => setTimeout(r, 500));
    const bridge = this.host.bridge();
    if (!bridge?.running) throw new Error("REDbridge is not running. Run REDcode: Restart REDbridge, then open Perk Trees again.");
    const { gameDir } = await bridge.info();
    if (!gameDir) throw new Error("REDcode has no game folder. Run REDcode: Set Game Folder, then open Perk Trees again.");
    const dir = path.join(this.host.cache, stampFolder(gameStamp(gameDir)));
    const call: PerkCall = (method, params) => bridge.request(method, params);
    const data = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Perk Trees" }, (progress) => {
      let slow = false;
      // From the cache it is there at once, and nothing needs saying.
      return perkData(call, dir, locLanguage(), (text) => {
        if (!slow) this.post({ type: "progress", text: "Reading the game's perk screens. The first time takes about half a minute." });
        slow = true;
        progress.report({ message: `Reading ${text}` });
      });
    });
    return { data, dir };
  }

  private async apply(project: ProjectInfo): Promise<void> {
    if (this.busy) return;
    const setup = readPerks(project.dir), screens = screensToMake(project.dir), { data } = await this.game();
    if (!(await this.mayWrite(foreignPerks(project.dir, project.modName, setup, screens)))) return;
    this.busy = true;
    this.post({ type: "busy", on: true });
    try {
      const done = await applyPerks(data, project.dir, project.modName, setup, screens);
      writePerks(project.dir, done);
      this.log(done.made.length ? `wrote ${done.made.map((m) => m.path).join(", ")}` : "the perk trees are the game's own");
    } finally {
      this.busy = false;
      this.post({ type: "busy", on: false });
      this.send();
    }
  }

  private async back(project: ProjectInfo): Promise<void> {
    const setup = readPerks(project.dir);
    if (!setup.made.length) return this.send();
    const changed = foreignPerks(project.dir, project.modName, setup);
    if (!(await this.mayTakeOut(setup.made, changed))) return;
    writePerks(project.dir, takeOutPerks(project.dir, setup));
    this.toldStaying(changed);
    this.send();
  }
}
