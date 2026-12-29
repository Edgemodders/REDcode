// What the views read, the Create page, and the whole extension over a stand-in for VS Code, in throwaway folders: no
// VS Code, no REDbridge, no game.
//   node esbuild.mjs && node scripts/unit.mjs
import * as esbuild from "esbuild";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import * as vm from "node:vm";
const { clipRows, clipOfFile, rowsShown, Models, cost, Rigs } = createRequire(import.meta.url)("../dist/clips.js");
const { filtered, treeOf, hasWords, viewHeader, emptyText, viewMessage } = createRequire(import.meta.url)("../dist/games.js");
let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const here = (f) => new URL(`../${f}`, import.meta.url);

// ---- the Create page (media/create.js), on as much of a page as it uses ----

async function createPage() {
  class El {
    constructor(tag) {
      Object.assign(this, { tag, kids: [], on: {}, text: "" });
    }
    addEventListener(type, fn) {
      (this.on[type] ??= []).push(fn);
    }
    append(...kids) {
      this.kids.push(...kids);
    }
    replaceChildren(...kids) {
      this.kids = kids;
    }
    set textContent(t) {
      this.kids = [t];
    }
    get textContent() {
      return this.kids.map((k) => (typeof k === "string" ? k : k.textContent)).join("");
    }
    all() {
      return [this, ...this.kids.flatMap((k) => (typeof k === "string" ? [] : k.all()))];
    }
    fire(type) {
      for (const fn of this.on[type] ?? []) fn();
    }
  }
  const root = new El("main");
  const find = (id) => root.all().find((e) => e.id === id);
  const sent = [];
  let tell;
  vm.runInNewContext(fs.readFileSync(here("media/create.js"), "utf8"), {
    acquireVsCodeApi: () => ({ getState: () => undefined, setState: () => undefined, postMessage: (m) => sent.push(m) }),
    document: { createElement: (t) => new El(t), getElementById: (id) => (id === "create" ? root : find(id)), activeElement: null },
    window: { addEventListener: (_type, fn) => (tell = (data) => fn({ data })) },
    setInterval,
    clearInterval,
  });
  tell({ type: "state", why: "", starting: false, key: "ready", making: null, rigs: [], models: [{ id: "m", label: "m", min: 2, max: 10, costs: Object.fromEntries([...Array(9)].map((_, i) => [i + 2, (i + 2) / 10])) }] });
  const [fresh, make, seconds] = [find("new"), find("make"), root.all().find((e) => e.type === "number")];
  check(make.textContent === "Make 5 s, about $0.50", `Create says its price (${make.textContent})`);
  // The press that ends the typing is on a button: it has to be the same one when it is let go.
  seconds.value = "8";
  seconds.fire("change");
  check(find("new") === fresh && find("make") === make && make.textContent === "Make 8 s, about $0.80", `a length typed leaves the buttons in place for the click, with the new price (${find("make").textContent})`);
  fresh.fire("click");
  check(sent.at(-1).type === "new" && sent.at(-1).seconds === 8, "and New takes that length");
  seconds.value = "0";
  seconds.fire("change");
  check(seconds.value === "5" || seconds.value === "0.5", `a length out of range is put right in the box (${seconds.value})`);
  seconds.value = "40";
  seconds.fire("change");
  check(make.textContent.startsWith("Make 10 s") && /this one is 10/.test(make.title), "longer than the service makes: Make says what it makes");
}

// ---- the whole extension, over a stand-in for VS Code and for REDcode ----

const until = async (ok, ms = 3000) => {
  for (const end = Date.now() + ms; Date.now() < end; ) {
    if (ok()) return true;
    await new Promise((r) => setTimeout(r, 5));
  }
  return !!ok();
};

/** As much of VS Code as these two use, with what was shown and asked kept in `seen`. */
function fakeCode() {
  class EventEmitter {
    fns = new Set();
    event = (fn) => (this.fns.add(fn), { dispose: () => this.fns.delete(fn) });
    fire = (e) => this.fns.forEach((fn) => fn(e));
    dispose() {}
  }
  class Uri {
    constructor(scheme, fsPath) {
      Object.assign(this, { scheme, fsPath, path: `/${fsPath.replace(/\\/g, "/")}` });
    }
    static file = (f) => new Uri("file", f);
    static joinPath = (u, ...p) => new Uri(u.scheme, path.join(u.fsPath, ...p));
    static parse = (s) => new Uri("https", s);
    toString() {
      return `${this.scheme}://${this.path}`;
    }
  }
  class TabInputCustom {
    constructor(uri) {
      this.uri = uri;
    }
  }
  const seen = { context: {}, errors: [], warnings: [], infos: [], progress: [], closed: [], copied: "", ran: [], opened: [] };
  const answers = { info: undefined, warning: undefined, close: true, pick: undefined, input: undefined };
  const settings = {};
  const commands = new Map();
  const views = {};
  const config = new EventEmitter();
  const none = { dispose() {} };
  const group = { tabs: [], activeTab: undefined };
  return {
    seen,
    answers,
    settings,
    commands,
    views,
    config,
    group,
    api: {
      EventEmitter,
      Uri,
      TabInputCustom,
      TreeItem: class {
        constructor(label, collapsibleState) {
          Object.assign(this, { label, collapsibleState });
        }
      },
      ThemeIcon: Object.assign(class {}, { Folder: {} }),
      RelativePattern: class {},
      TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
      ProgressLocation: { Notification: 15 },
      ExtensionMode: { Production: 1, Development: 2, Test: 3 },
      env: { appName: "Visual Studio Code", clipboard: { writeText: async (t) => void (seen.copied = t) }, openExternal: async (u) => void seen.opened.push(u.fsPath) },
      extensions: { getExtension: () => undefined },
      commands: {
        registerCommand: (id, fn) => (commands.set(id, fn), none),
        executeCommand: async (id, ...a) => (id === "setContext" ? void (seen.context[a[0]] = a[1]) : (seen.ran.push(id), commands.get(id)?.(...a))),
      },
      window: {
        createOutputChannel: () => ({ appendLine() {}, show() {}, dispose() {} }),
        createTreeView: (id, options) => {
          const shown = new EventEmitter();
          // The modder opening and closing a row: expanded.fire({ element }) and collapsed.fire({ element }).
          const expanded = new EventEmitter();
          const collapsed = new EventEmitter();
          return (views[id] = {
            visible: false,
            shown,
            expanded,
            collapsed,
            tree: options?.treeDataProvider,
            onDidChangeVisibility: shown.event,
            onDidExpandElement: expanded.event,
            onDidCollapseElement: collapsed.event,
            reveal: async () => undefined,
            dispose() {},
          });
        },
        registerWebviewViewProvider: (id, p) => ((views[id] = p), none),
        tabGroups: {
          all: [group],
          activeTabGroup: group,
          onDidChangeTabs: () => none,
          onDidChangeTabGroups: () => none,
          close: async (tabs) => (seen.closed.push(tabs.map((t) => path.basename(t.input.uri.fsPath)).sort().join()), answers.close),
        },
        withProgress: (o, run) => (o.title && seen.progress.push(o.title), run({ report() {} })),
        showErrorMessage: async (m) => void seen.errors.push(m),
        showWarningMessage: async (m) => (seen.warnings.push(m), answers.warning),
        // answers.unread: messages with these words are never answered, as one left under the bell.
        showInformationMessage: async (m, ...buttons) => (seen.infos.push(m), answers.unread?.test(m) ? new Promise(() => {}) : buttons.find((b) => b === answers.info)),
        showQuickPick: async (items) => items.find(typeof answers.pick === 'function' ? answers.pick : (i) => i.action === answers.pick),
        showInputBox: async (o) => ((seen.boxValue = o.value), answers.input),
        // REDcode's shared Filter box (src/viewInputBox.ts): it opens on the words on now; answers.input is typed and
        // Enter pressed, undefined is Escape.
        createInputBox: () => {
          const on = {};
          const box = {
            onDidChangeValue: (f) => void (on.change = f),
            onDidAccept: (f) => void (on.accept = f),
            onDidHide: (f) => void (on.hide = f),
            hide: () => on.hide?.(),
            dispose() {},
            show() {
              seen.boxValue = box.value;
              seen.boxTitle = box.title;
              if (answers.input === undefined) return box.hide();
              box.value = answers.input;
              on.accept?.();
            },
          };
          return box;
        },
      },
      workspace: {
        createFileSystemWatcher: () => ({ onDidChange() {}, onDidCreate() {}, onDidDelete() {}, dispose() {} }),
        onDidChangeConfiguration: config.event,
        getConfiguration: () => ({ get: (k, d) => settings[k] ?? d }),
      },
    },
  };
}
const load = Module._load;
/** The bundle, run with that in place of VS Code. */
const over = (code, file) => {
  Module._load = (id, ...more) => (id === "vscode" ? code.api : load(id, ...more));
  try {
    return createRequire(import.meta.url)(file);
  } finally {
    Module._load = load;
  }
};

async function wholeExtension(home) {
  // The Desk, the Library's setting and the rest stay inside the throwaway folder.
  for (const k of ["EDGEANIM_HOME", "APPDATA", "LOCALAPPDATA"]) process.env[k] = path.join(home, k);
  const made = (project, mod, name, seconds) => {
    for (const k of ["raw", "archive"]) fs.mkdirSync(path.join(project, "source", k, mod, "anims", name), { recursive: true });
    const set = ["source", "archive", mod, "anims", name, `${name}.anims`];
    fs.writeFileSync(path.join(project, ...set), `${seconds}`);
    fs.writeFileSync(path.join(project, "source", "raw", mod, "anims", name, `${name}.edgefab.json`), JSON.stringify({ kind: "anim", id: `id-${name}`, name, anim: { rig: Rigs.man_base.rig, seconds, fps: 30, rootMotion: false, loop: false, name }, made: "2026-12-01T00:00:00Z" }));
    return path.join(project, ...set);
  };
  const desk = path.join(home, "EDGEANIM_HOME", "desk");
  const mod = path.join(home, "My Mod");
  for (const name of ["give", "take"]) {
    made(desk, "desk", name, 3);
    made(mod, "my_mod", name, 2);
  }
  fs.writeFileSync(path.join(mod, "My Mod.cpmodproj"), "");
  const person = (n) => ({ clip: n, clipId: `id-${n}`, set: "", rig: "" });
  fs.mkdirSync(path.join(desk, "source", "raw", "desk", "pairs"), { recursive: true });
  fs.writeFileSync(path.join(desk, "source", "raw", "desk", "pairs", "hand.pair.json"), JSON.stringify({ kind: "pair", version: 1, id: "p", name: "hand", people: [person("give"), person("take")], place: { right: 0, forward: 1, up: 0, turn: 180 } }));

  const code = fakeCode();
  const { seen, answers, views, commands } = code;
  const opened = [];
  let bridge;
  let keyed = 0;
  const bridgeOf = (...files) => ({ running: true, asked: 0, request: async function () { this.asked++; return { total: files.length, items: files.map((name) => ({ name })) }; } });
  const event = () => ({ dispose() {} });
  const redcode = {
    apiVersion: 1,
    version: "0.10.20",
    editsAnyClip: true,
    project: () => ({ name: "My Mod", modName: "My Mod", dir: mod }),
    bridge: () => bridge,
    onDidChangeProject: event,
    keys: { onDidChange: event, status: async () => (keyed++, bridge?.running ? { set: true, access: "allowed" } : Promise.reject(new Error("not running"))) },
    openAnimation: async (file) => void opened.push(file),
  };
  let start;
  code.api.extensions.getExtension = () => ({ isActive: false, activate: () => new Promise((r) => (start = () => r(redcode))) });

  // Its waits, a hundred times as quick: 1.5 s and 10 s are 15 ms and 100 ms.
  const wait = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...a) => wait(fn, ms >= 1000 ? ms / 100 : ms, ...a);
  const context = { subscriptions: [], extensionUri: code.api.Uri.file(home) };
  try {
    check(over(code, "../dist/extension.js").activate(context) === undefined && views["edgeanim.create"] && commands.has("edgeanim.importGlb"), "it is registered at once, before REDcode has started");
    const posted = [];
    let page;
    views["edgeanim.create"].resolveWebviewView({ visible: false, onDidDispose() {}, webview: { asWebviewUri: (u) => u, onDidReceiveMessage: (fn) => (page = fn), postMessage: async (m) => posted.push(m) } });
    page({ type: "ready" });
    await until(() => posted.length);
    check(posted[0]?.starting === true, "Create says REDcode is starting");
    const row = { id: "id-give", name: "give", file: path.join(desk, "source", "archive", "desk", "anims", "give", "give.anims") };
    const pressed = commands.get("edgeanim.edit")(row);
    await new Promise((r) => wait(r, 30));
    check(!opened.length && !seen.errors.length && /waiting for REDcode/.test(seen.progress.join()), `a command pressed then waits, and says so (${seen.progress.join()})`);
    start();
    await pressed;
    check(opened.join() === row.file && !seen.errors.length, "and goes on once REDcode is there");
    await commands.get("edgeanim.packAndPlay")();
    check(seen.ran.at(-1) === "redcode.packAndPlay" && !seen.errors.length, "Pack and Play on the Project view runs REDcode's");
    await until(() => posted.at(-1).starting === false);
    check(posted.at(-1).starting === false && posted.at(-1).key === "unknown", "Create is filled in, with no REDbridge yet");

    // REDbridge comes long after the first tries, while a view shows.
    await new Promise((r) => wait(r, 1500));
    bridge = bridgeOf();
    await new Promise((r) => wait(r, 250));
    check(bridge.asked === 0, "nothing is asked while no view shows");
    views["edgeanim.game"].visible = true;
    check(await until(() => bridge.asked > 1), "with the view open and no game folder, it goes on asking");
    check(!seen.context["edgeanim.hasGame"] && posted.at(-1).key === "ready", "the view offers Set Game Folder, and Create knows its key now");
    const told = posted.length;
    await new Promise((r) => wait(r, 250));
    check(posted.length === told, "Create is not drawn again at every try");

    // Set Game Folder: REDcode starts another REDbridge a moment later.
    const old = bridge;
    const set = () => code.config.fire({ affectsConfiguration: (s) => s === "redcode.gamePath" });
    set();
    bridge = bridgeOf("base\\a.anims");
    check((await until(() => seen.context["edgeanim.hasGame"])) && bridge.asked === 1, "Set Game Folder fills the Animations view");
    await new Promise((r) => wait(r, 250));
    check(bridge.asked === 1, "and the asking ends there");
    const last = bridge;
    views["edgeanim.game"].visible = false;
    set();
    await new Promise((r) => wait(r, 40));
    check(last.asked === 1, "another game folder: the list is not read from the REDbridge on its way out");
    old.running = last.running = false;
    bridge = bridgeOf("base\\b.anims", "base\\c.anims");
    check(await until(() => bridge.asked === 1), "but from the one after it");

    // Replace, with the project's two open in tabs.
    const file = (n) => path.join(mod, "source", "archive", "my_mod", "anims", n, `${n}.anims`);
    const tab = (f) => ({ input: new code.api.TabInputCustom(code.api.Uri.file(f)) });
    code.group.tabs = [tab(file("give")), tab(file("take")), tab(row.file)];
    answers.warning = "Replace";
    answers.close = false;
    await commands.get("edgeanim.addToProject")(row);
    check(seen.closed.join() === "give.anims,take.anims" && fs.readFileSync(file("give"), "utf8") === "2", `Replace closes the project's tabs first; one that stays open stops it (${seen.closed.join(" ")})`);
    answers.close = true;
    await commands.get("edgeanim.addToProject")(row);
    check(["give", "take"].every((n) => fs.readFileSync(file(n), "utf8") === "3") && !seen.errors.length, `closed, both are replaced (${seen.errors.join() || "no errors"})`);

    // Filter... on the Animations view and the Desk: the header, the empty text, the box keeping its words, Clear.
    const filterWith = async (id, typed) => ((answers.input = typed), await commands.get(id)());
    const gameV = views["edgeanim.game"];
    check(gameV.message === undefined && !seen.context["edgeanim.game.filtered"], "no filter: nothing in the Animations view's header");
    await filterWith("edgeanim.game.filter", " C.ANIMS ");
    check(gameV.message === 'Filter: "C.ANIMS"' && seen.context["edgeanim.game.filtered"] === true, `a filter shows in the header, its Clear button on (${gameV.message})`);
    await filterWith("edgeanim.game.filter", "zzz");
    const zzz = 'Filter: "zzz" · Nothing matches the filter "zzz".';
    check(seen.boxValue === "C.ANIMS" && seen.boxTitle === "Filter Animations" && gameV.message === zzz, `the box keeps the words to change; an empty list says the filter emptied it (${gameV.message})`);
    check(seen.ran.includes("edgeanim.game.focus"), "Filter... shows its view first");
    await filterWith("edgeanim.game.filter", undefined);
    check(gameV.message === zzz, "Escape leaves the filter as it was");
    await filterWith("edgeanim.game.filter", "");
    check(gameV.message === undefined && seen.context["edgeanim.game.filtered"] === false, "an empty box clears it");
    await filterWith("edgeanim.game.filter", "b");
    await commands.get("edgeanim.game.clearFilter")();
    check(gameV.message === undefined && seen.context["edgeanim.game.filtered"] === false, "and so does Clear the Filter");
    // A folder the modder opened comes back open after a filter hid it (VS Code forgets a row once it is gone).
    const base = () => gameV.tree.getChildren()[0];
    const stateOf = (n) => gameV.tree.getTreeItem(n).collapsibleState;
    check(base()?.path === "base" && stateOf(base()) === 1, "the whole tree's folders start shut");
    gameV.expanded.fire({ element: base() });
    await filterWith("edgeanim.game.filter", "zzz");
    check(gameV.tree.getChildren().length === 0, "a filter hides the folder");
    await commands.get("edgeanim.game.clearFilter")();
    check(stateOf(base()) === 2, "and after Clear the Filter it is open again");
    await filterWith("edgeanim.game.filter", "c.anims");
    check(stateOf(base()) === 2, "a short filter opens its folders by itself");
    gameV.collapsed.fire({ element: base() });
    await commands.get("edgeanim.game.clearFilter")();
    check(stateOf(base()) === 1, "one shut while the filter is on stays shut after Clear");
    await filterWith("edgeanim.game.filter", "c.anims");
    check(stateOf(base()) === 2, "a new filter opens it again, so its matches show");
    gameV.collapsed.fire({ element: base() });
    await filterWith("edgeanim.game.filter", "c.anim");
    check(stateOf(base()) === 1, "and one shut under it stays shut as the filter's words change");
    await commands.get("edgeanim.game.clearFilter")();
    gameV.expanded.fire({ element: base() });
    gameV.collapsed.fire({ element: base() });
    await filterWith("edgeanim.game.filter", "zzz");
    await commands.get("edgeanim.game.clearFilter")();
    check(stateOf(base()) === 1, "and one the modder shut comes back shut");
    const deskV = views["edgeanim.desk"];
    await filterWith("edgeanim.desk.filter", "GIV man");
    check(deskV.message === 'Filter: "GIV man"' && seen.context["edgeanim.desk.filtered"] === true && views["edgeanim.project"].message === undefined, `the Desk's filter, by name and who it is for, and the project's view untouched (${deskV.message})`);
    await filterWith("edgeanim.desk.filter", "woman");
    check(deskV.message === 'Filter: "woman" · Nothing matches the filter "woman".', `nobody on the Desk is for a woman (${deskV.message})`);
    check(seen.context["edgeanim.desk.filterEmptied"] === true, "the filter emptied the Desk: its empty Desk welcome hides");
    await commands.get("edgeanim.desk.clearFilter")();
    check(deskV.message === undefined && seen.context["edgeanim.desk.filtered"] === false && seen.context["edgeanim.desk.filterEmptied"] === false, "Clear the Filter on the Desk, and its welcome may show again");
    await filterWith("edgeanim.desk.filterFromPalette", "giv");
    check(deskV.message === 'Filter: "giv"' && seen.boxTitle === "Filter the Desk", `the palette's Filter the Desk... is the same box (${deskV.message})`);
    await commands.get("edgeanim.desk.clearFilter")();
    // No Library set up here: the palette's Filter the Library... shows the view, whose welcome says why, and no box.
    seen.boxTitle = undefined;
    const ranBefore = seen.ran.length;
    await filterWith("edgeanim.library.filterFromPalette", "wave");
    check(seen.ran.slice(ranBefore).includes("edgeanim.library.focus") && seen.boxTitle === undefined && !seen.context["edgeanim.library.filtered"], "with nothing to filter, the palette's command shows the view and opens no box");
    // A Library with one folder: the modder's open and shut folders across a filter.
    const libRoot = path.join(home, "Library");
    fs.mkdirSync(path.join(libRoot, "Waves", "sample.anim.asset"), { recursive: true });
    fs.writeFileSync(path.join(libRoot, "Waves", "sample.anim.asset", "asset.json"), JSON.stringify({ name: "Sample wave" }));
    fs.mkdirSync(path.join(home, "APPDATA", "EDGE"), { recursive: true });
    fs.writeFileSync(path.join(home, "APPDATA", "EDGE", "library.json"), JSON.stringify({ root: libRoot }));
    const libV = views["edgeanim.library"];
    libV.shown.fire({ visible: true });
    const waves = () => libV.tree.getChildren()[0];
    const libItem = () => libV.tree.getTreeItem(waves());
    check(waves()?.rel === "Waves" && libItem().collapsibleState === 2 && libItem().id === "folder:Waves", "the Library's folders start open");
    libV.collapsed.fire({ element: waves() });
    check(libItem().collapsibleState === 1, "one the modder shuts is kept shut");
    await filterWith("edgeanim.library.filter", "zzz");
    check(libV.tree.getChildren().length === 0, "a filter hides the folder");
    await filterWith("edgeanim.library.filter", "wave");
    check(libItem().collapsibleState === 2 && libItem().id === "f:folder:Waves", `filtered, the folder is another row, open so its match shows (${libItem().id})`);
    libV.collapsed.fire({ element: waves() });
    await filterWith("edgeanim.library.filter", "wav");
    check(libItem().collapsibleState === 1, "one shut while the filter is on stays shut for its next words");
    await commands.get("edgeanim.library.clearFilter")();
    check(libItem().collapsibleState === 1 && libItem().id === "folder:Waves", "after Clear the Filter it is shut, as the modder left it");
    libV.expanded.fire({ element: waves() });
    await filterWith("edgeanim.library.filter", "zzz");
    await commands.get("edgeanim.library.clearFilter")();
    check(libItem().collapsibleState === 2, "and one the modder opened again comes back open");
  } finally {
    globalThis.setTimeout = wait;
    for (const s of context.subscriptions) s?.dispose?.();
  }
}

// ---- EDGEanim's app for the game: offered when REDnode is there without it, and put there from its release ----

async function gameAppInstall(home) {
  const { gameApp, installPack, newestPack, updatePack } = createRequire(import.meta.url)("../dist/gameApp.js");
  const at = ["red4ext", "plugins", "REDnode", "apps"];
  const game = path.join(home, "Cyberpunk 2077");
  const app = path.join(game, ...at, "edgeanim");
  fs.mkdirSync(game, { recursive: true });
  check(gameApp(game).state === "no-rednode", "a game without REDnode is not asked about the app");
  fs.mkdirSync(path.join(game, ...at), { recursive: true });
  check(gameApp(game).state === "missing", "REDnode without the app is found");

  // A release as GitHub gives it, with a zip like the real one's.
  const stage = path.join(home, "stage");
  fs.mkdirSync(path.join(stage, ...at, "edgeanim", "sub"), { recursive: true });
  for (const [f, text] of [["mod.mjs", "// app"], ["sub/page.html", "page"], ["rednode-app.json", '{ "id": "edgeanim", "version": "0.10.0" }']]) fs.writeFileSync(path.join(stage, ...at, "edgeanim", f), text);
  const zip = path.join(home, "app.zip");
  execFileSync(path.join(process.env.SystemRoot, "System32", "tar.exe"), ["-a", "-c", "-f", zip, "red4ext"], { cwd: stage });
  const bytes = fs.readFileSync(zip);
  let digest = `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
  let offline = false;
  const asked = [];
  const web = globalThis.fetch;
  globalThis.fetch = async (url) => {
    asked.push(url);
    if (offline) throw new TypeError("fetch failed");
    if (url.endsWith("/tags/edgeanim-v") && url.includes("matching-refs")) return Response.json(["edgeanim-v0.9.0", "edgeanim-v0.10.0", "edgeanim-v0.11.0", "edgeanim-vscode-v1.0.0"].map((t) => ({ ref: `refs/tags/${t}` })));
    if (url.endsWith("/releases/tags/edgeanim-v0.10.0")) return Response.json({ html_url: "https://page/", assets: [{ name: "EDGEanim-0.10.0.zip", browser_download_url: "https://zip/", digest }] });
    if (url === "https://zip/") return new Response(bytes);
    return new Response("", { status: 404 });
  };
  const code = fakeCode();
  const { seen, answers, commands } = code;
  const temps = () => fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith("edgeanim-app-")).length;
  const before = temps();
  try {
    const pack = await newestPack();
    check(pack.version === "0.10.0", `the newest release with a zip, by number, and never the extension's own (${pack.version})`);
    const said = await installPack(game, { ...pack, sha256: "0".repeat(64) }).catch((e) => e.message);
    check(/damaged/.test(said) && !fs.existsSync(app), "a download that is not the one GitHub lists is not installed");

    // The extension over it: offered once, and the modder's answers.
    const event = () => ({ dispose() {} });
    let folder = game;
    const redcode = { apiVersion: 1, version: "0.10.20", editsAnyClip: true, project: () => undefined, bridge: () => undefined, gamePath: () => folder, onDidChangeProject: event, keys: { onDidChange: event, status: async () => ({ set: false }) }, openAnimation: async () => undefined };
    let deck;
    code.api.extensions.getExtension = (id) => (id === "edgemodders.edgedeck" ? deck && { isActive: true, exports: deck } : { isActive: true, exports: redcode });
    const kept = new Map();
    const contexts = [];
    // A copy: the bundle itself is loaded already, over another stand-in.
    const bundle = path.join(home, "extension.cjs");
    fs.copyFileSync(here("dist/extension.js"), bundle);
    const close = () => contexts.splice(0).forEach((c) => c.subscriptions.forEach((s) => s?.dispose?.()));
    /** A window opened, the one before it closed. */
    const start = () => {
      close();
      const context = { subscriptions: [], extensionUri: code.api.Uri.file(home), globalState: { get: (k) => kept.get(k), update: async (k, v) => void kept.set(k, v) } };
      contexts.push(context);
      seen.infos.length = 0;
      over(code, bundle).activate(context);
    };
    const offered = () => seen.infos.filter((m) => /not in your REDnode yet/.test(m)).length;
    const settle = () => new Promise((r) => setTimeout(r, 60));
    start();
    check(await until(() => offered() === 1), "with REDnode in the game and the app not, EDGEanim offers it");
    code.config.fire({ affectsConfiguration: () => true });
    await settle();
    check(offered() === 1 && !fs.existsSync(app), "once a window, and nothing is installed by itself");
    answers.info = "Don't Ask Again";
    start();
    await until(() => kept.size);
    start();
    await settle();
    check(offered() === 0, "not again after Don't Ask Again");
    kept.clear();
    answers.info = undefined;
    folder = undefined;
    start();
    await settle();
    check(offered() === 0, "nor before REDcode knows the game folder");
    folder = game;
    code.config.fire({ affectsConfiguration: () => true });
    check(await until(() => offered() === 1), "but as soon as it does");

    offline = true;
    await commands.get("edgeanim.installGameApp")();
    check(/could not be reached/.test(seen.errors.at(-1)) && !fs.existsSync(app), "with no internet it says so, and leaves nothing behind");
    offline = false;
    answers.info = "Install";
    start();
    check(await until(() => seen.infos.some((m) => /^EDGEanim 0\.10\.0 is in REDnode\. In the game press F10/.test(m))), "Install puts it in REDnode and says how to switch it on");
    check(gameApp(game).version === "0.10.0" && fs.existsSync(path.join(app, "sub", "page.html")), "with every file of the release");
    answers.info = undefined;
    fs.writeFileSync(path.join(app, "mod.mjs"), "// the modder's own");
    start();
    await commands.get("edgeanim.installGameApp")();
    check(offered() === 0 && /0\.10\.0 is in REDnode already, and there is no newer one/.test(seen.infos.at(-1)) && fs.readFileSync(path.join(app, "mod.mjs"), "utf8") === "// the modder's own", "the newest one that is there is not offered or written over");

    // An older one there.
    const read = (f) => fs.readFileSync(path.join(app, f), "utf8");
    const older = () => {
      fs.rmSync(app, { recursive: true, force: true });
      fs.mkdirSync(app, { recursive: true });
      for (const [f, text] of [["mod.mjs", "// old"], ["gone.mjs", "// only the old one"], ["rednode-app.json", '{ "id": "edgeanim", "version": "0.9.0" }']]) fs.writeFileSync(path.join(app, f), text);
      kept.clear();
    };
    const update = () => seen.infos.filter((m) => /has an update: 0\.10\.0\. You have 0\.9\.0\./.test(m)).length;
    older();
    start();
    check(await until(() => update() === 1) && read("mod.mjs") === "// old", "an older one is offered an update, and nothing is changed by itself");
    let calls = asked.length;
    start();
    await settle();
    check(update() === 0 && asked.length === calls, "GitHub is asked once a day");
    kept.clear();
    answers.info = "Not This Version";
    start();
    await until(() => kept.has("edgeanim.gameApp.notThis"));
    kept.delete("edgeanim.gameApp.asked");
    start();
    await settle();
    check(update() === 0, "Not This Version is kept");
    older();
    answers.info = "What's New";
    start();
    check(await until(() => seen.opened.at(-1) === "https://page/"), "What's New opens the release's page");
    kept.clear();
    answers.info = "Update";
    start();
    check(await until(() => seen.infos.some((m) => /^EDGEanim 0\.10\.0 is in REDnode\. It takes the place of 0\.9\.0\./.test(m))), "Update says which version it replaced");
    check(gameApp(game).version === "0.10.0" && read("mod.mjs") === "// app" && read("gone.mjs") === "// only the old one" && !fs.readdirSync(app).some((f) => f.endsWith(".new")), "and every file is the new one's");
    // The result's message left unanswered must not hold the next install (EDGEweb's GA-11, 2026-12-28).
    older();
    answers.info = undefined;
    answers.unread = /is in REDnode\. It takes the place/;
    start();
    void commands.get("edgeanim.installGameApp")();
    await until(() => gameApp(game).version === "0.10.0" && seen.infos.some((m) => answers.unread.test(m)));
    older();
    void commands.get("edgeanim.installGameApp")();
    check(await until(() => gameApp(game).version === "0.10.0" && seen.infos.filter((m) => answers.unread.test(m)).length === 2), "a second install works while the first one's message is unanswered");
    answers.unread = undefined;
    older();
    fs.mkdirSync(path.join(app, "sub", "page.html"), { recursive: true });
    const failure = await updatePack(game, pack).catch((e) => e.message);
    check(/could not be written/.test(failure) && read("mod.mjs") === "// old" && gameApp(game).version === "0.9.0", "an update that fails halfway puts the old files back");

    // The same files as links into a mod manager's library.
    older();
    const library = path.join(home, "library.mjs");
    fs.linkSync(path.join(app, "mod.mjs"), library);
    answers.info = "Update";
    answers.warning = "Open the Page";
    seen.opened.length = 0;
    start();
    check(await until(() => /a mod manager put the app 0\.9\.0 in the game/.test(seen.warnings.at(-1)) && seen.opened.length), "a mod manager's app is updated there, with the page to get it from");
    check(read("mod.mjs") === "// old" && fs.readFileSync(library, "utf8") === "// old" && /mod manager/.test(await updatePack(game, pack).catch((e) => e.message)), "and neither the game's file nor the library's is written");
    answers.warning = undefined;

    // EDGEdeck, which takes a release and deploys one mod.
    const did = [];
    let running = false;
    let lib;
    const newDeck = () => ({
      apiVersion: 1,
      gamePath: () => game.toUpperCase(),
      installProject: () => undefined,
      installRelease: async (item) => (did.push(`add ${item.key} ${item.version} ${item.page} ${fs.existsSync(item.file)}`), (lib = { id: "edgeanim-0-10-0", version: item.version, on: true, deployed: false })),
      deployMod: async (id) => {
        did.push(`deploy ${id}`);
        if (running) return undefined;
        fs.rmSync(app, { recursive: true, force: true });
        fs.cpSync(path.join(stage, ...at, "edgeanim"), app, { recursive: true });
        lib.deployed = true;
        return { linked: 3 };
      },
      releaseMod: () => lib,
    });
    deck = newDeck();
    older();
    start();
    check(await until(() => seen.infos.some((m) => /0\.10\.0 is in REDnode\. It takes the place of 0\.9\.0/.test(m))) && did.join() === "add edgeanim 0.10.0 https://page/ true,deploy edgeanim-0-10-0", `with EDGEdeck the update goes through it, that one mod only (${did.join()})`);
    fs.rmSync(app, { recursive: true, force: true });
    did.length = 0;
    lib = undefined;
    running = true;
    answers.info = "Install";
    start();
    check(await until(() => seen.infos.some((m) => /is in EDGEdeck, and not in the game yet/.test(m))) && did.length === 2 && !fs.existsSync(app), "with the game running it waits in EDGEdeck, and EDGEanim says so");
    start();
    await settle();
    check(offered() === 0, "and is not offered again while it waits there");
    lib = { ...lib, on: false, deployed: false };
    start();
    await settle();
    check(offered() === 0, "nor when the modder switched it off there");
    did.length = 0;
    deck.gamePath = () => path.join(home, "another game");
    start();
    check(await until(() => gameApp(game).version === "0.10.0") && !did.length, "an EDGEdeck for another game folder is left alone");
    fs.rmSync(app, { recursive: true, force: true });
    deck = { ...newDeck(), installRelease: undefined, releaseMod: undefined };
    start();
    check(await until(() => gameApp(game).version === "0.10.0") && !did.length, "and with an older EDGEdeck the app is copied in as before");
    answers.info = undefined;
    check(temps() === before, "no temporary folder is left");
    close();
  } finally {
    globalThis.fetch = web;
  }
}

// ---- REDcode's Connect an Assistant, the command itself: what it hands over ----

async function connectAssistant(home) {
  process.env.LOCALAPPDATA = path.join(home, "local");
  // Never the real one: which assistants are found, and how they are connected, is read there.
  process.env.REDCODE_CONNECT_HOME = path.join(home, "user");
  fs.mkdirSync(path.join(home, "user", ".claude"), { recursive: true });
  const ext = path.join(home, "ext");
  // The default Steam folder, with a space and brackets in it.
  const game = path.join(home, "Program Files (x86)", "Cyberpunk 2077");
  const bridge = (v) => path.join(home, v, "REDbridge.exe");
  const put = (f, text = "") => {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text);
  };
  for (const f of [bridge("0.24.0"), bridge("0.25.0"), path.join(game, "bin", "x64", "Cyberpunk2077.exe")]) put(f);
  // In the server's place: one that says what it was started with.
  const names = ["REDBRIDGE_EXE", "REDCODE_GAME_PATH", "DOTNET_ROOT"];
  put(path.join(ext, "dist", "mcp", "server.cjs"), `console.log(JSON.stringify(${JSON.stringify(names)}.map((n) => process.env[n] || "")));`);
  const out = path.join(home, "connect.cjs");
  await esbuild.build({ entryPoints: [fileURLToPath(here("../redcode/src/connectAssistant.ts"))], outfile: out, bundle: true, platform: "node", format: "cjs", external: ["vscode"], logLevel: "error" });
  const code = fakeCode();
  const { connectAssistant: connect, refreshAssistantServer: refresh } = over(code, out);
  const context = { extensionPath: ext, subscriptions: [] };
  const log = { lines: [], appendLine: (l) => log.lines.push(l), show() {} };
  const copied = async (pick) => {
    code.answers.pick = pick;
    await connect(context, log);
    return code.seen.copied;
  };
  const set = (s) => {
    Object.assign(code.settings, s);
    code.config.fire({ affectsConfiguration: () => true });
  };
  const placed = path.join(home, "local", "REDcode", "mcp");
  refresh(context, log);
  check(!fs.existsSync(placed), "nothing is put in place before the modder connects an assistant");
  // What getConfiguration says, defaults included: nothing is in settings.json.
  set({ gamePath: game, bridgePath: path.dirname(bridge("0.24.0")) });
  const entry = JSON.parse(await copied("json")).redcode;
  // The entry as a client runs it, on a PC with a .NET of its own.
  const started = (more = {}) => {
    const env = { ...process.env, DOTNET_ROOT: "", ...entry.env, ...more };
    if (!("REDBRIDGE_EXE" in more)) delete env.REDBRIDGE_EXE;
    if (!("REDCODE_GAME_PATH" in more)) delete env.REDCODE_GAME_PATH;
    return JSON.parse(execFileSync(entry.command, entry.args, { env, encoding: "utf8" })).join("|");
  };
  const is = (...want) => want.join("|");
  check(started() === is(bridge("0.24.0"), game, ""), `an assistant gets the game folder and REDbridge REDcode uses, in VS Code too (${started()})`);
  const line = await copied("copy");
  check(line.endsWith(`"${path.join(placed, "start.cjs")}"`) && !/REDBRIDGE_EXE|REDCODE_GAME_PATH/.test(line), "and no path is fixed in what the modder registers");
  set({ bridgePath: bridge("0.25.0") });
  check(started() === is(bridge("0.25.0"), game, ""), "after Update REDbridge the same registration runs the new one");
  const moved = path.join(home, "Games", "Cyberpunk 2077");
  put(path.join(moved, "bin", "x64", "Cyberpunk2077.exe"));
  const dotnet = path.join(home, "dotnet");
  fs.mkdirSync(dotnet);
  set({ gamePath: moved, dotnetRoot: dotnet });
  check(started({ DOTNET_ROOT: home }) === is(bridge("0.25.0"), moved, dotnet), "after Set Game Folder the new folder, and REDcode's .NET before the PC's");
  check(started({ REDBRIDGE_EXE: bridge("0.24.0") }) === is(bridge("0.24.0"), moved, dotnet), "a REDbridge the modder put in the registration counts first");
  // Another window's change is not this one's, when this one's workspace has values of its own.
  const used = path.join(placed, "used.json");
  const kept = fs.readFileSync(used, "utf8");
  fs.writeFileSync(used, "{}");
  code.config.fire({ affectsConfiguration: () => true });
  check(fs.readFileSync(used, "utf8") === "{}", "a window whose own values did not change writes nothing");
  fs.writeFileSync(used, kept);
  set({ gamePath: path.join(home, "nowhere"), bridgePath: path.join(home, "nowhere"), dotnetRoot: "" });
  check(started() === is(bridge("0.25.0"), moved, dotnet), "a window with no game and no REDbridge set leaves the good ones");
  set({ bridgePath: bridge("0.25.0") });
  check(started() === is(bridge("0.25.0"), moved, ""), "a .NET setting taken out is taken out here too");
  // Changed while no REDcode ran: the next start says so.
  for (const s of context.subscriptions.splice(0)) s.dispose();
  set({ gamePath: game, bridgePath: bridge("0.24.0") });
  refresh(context, log);
  check(started() === is(bridge("0.24.0"), game, "") && !log.lines.some((l) => /could not/.test(l)), "and REDcode's start brings it up to date");
  // A development window (F5) leaves the server the modder's assistants run alone, at its start and at a change.
  for (const s of context.subscriptions.splice(0)) s.dispose();
  const server = path.join(placed, "server.cjs");
  const [running, told] = [server, used].map((f) => fs.readFileSync(f, "utf8"));
  put(path.join(ext, "dist", "mcp", "server.cjs"), `${running}// a development build`);
  refresh({ ...context, extensionMode: 2 }, log);
  set({ bridgePath: bridge("0.25.0") });
  check(fs.readFileSync(server, "utf8") === running && fs.readFileSync(used, "utf8") === told, "a development window leaves the assistants' server alone");
  refresh({ ...context, extensionMode: 1 }, log);
  check(fs.readFileSync(server, "utf8") !== running && fs.readFileSync(used, "utf8") !== told, "and an installed REDcode brings it up to date");
  // An app, by an entry in its own settings file: what the modder reads, and the entry in place.
  put(path.join(home, "user", ".cursor", "mcp.json"), JSON.stringify({ mcpServers: { pencil: {} } }));
  await copied((p) => p.label.endsWith("Connect Cursor"));
  const cursor = JSON.parse(fs.readFileSync(path.join(home, "user", ".cursor", "mcp.json"), "utf8")).mcpServers;
  check(cursor.pencil && [...(cursor.redcode.args ?? [])].pop() === path.join(placed, "start.cjs"), "Connect Cursor writes REDcode's entry beside the others");
  // The EDGE plugin carries the server: Connect says so and hands over the line that removes the entry beside it.
  const plugin = path.join(home, "user", ".claude", "plugins", "edge");
  put(path.join(home, "user", ".claude", "plugins", "installed_plugins.json"), JSON.stringify({ plugins: { "edge@edgemodders": [{ installPath: plugin }] } }));
  put(path.join(plugin, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "edge", mcpServers: { redcode: {} } }));
  put(path.join(home, "user", ".claude", "settings.json"), JSON.stringify({ enabledPlugins: { "edge@edgemodders": true } }));
  put(path.join(home, "user", ".claude.json"), JSON.stringify({ mcpServers: { redcode: {} } }));
  code.answers.warning = "Copy the Remove Command";
  check((await copied("connect")) === "claude mcp remove --scope user redcode" && /connected to Claude Code twice/.test(code.seen.warnings.at(-1)), "beside the EDGE plugin Connect adds nothing, and the remove line is only copied");
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "edgeanim-"));
try {
  fs.writeFileSync(path.join(dir, "Desk Check.cpmodproj"), "");
  const raw = path.join(dir, "source", "raw", "desk_check");
  const clip = (name, more = {}, anim = {}) => {
    const at = path.join(raw, "anims", name);
    fs.mkdirSync(at, { recursive: true });
    fs.writeFileSync(path.join(at, `${name}.glb`), "");
    fs.writeFileSync(path.join(at, `${name}.edgefab.json`), JSON.stringify({ kind: "anim", id: `id-${name}`, name, anim: { rig: Rigs.player_woman.rig, seconds: 5, fps: 30, rootMotion: false, loop: false, name, ...anim }, made: "2026-12-01T00:00:00Z", ...more }));
  };
  clip("wave", { source: { source: "uthana", prompt: "waves hello" }, edited: "2026-12-05T00:00:00Z", draft: [{ step: "trim", to: 3 }] });
  clip("wave_out", { exitOf: { clip: "wave", id: "id-wave" } });
  clip("throw_man", { source: { source: "glb", file: "x.glb" }, draft: [{ step: "anim", track: 0, start: 0, length: 5, clip: "base" }] }, { rig: Rigs.man_base.rig });
  fs.mkdirSync(path.join(raw, "pairs"), { recursive: true });
  const person = (n) => ({ clip: n, clipId: `id-${n}`, set: "", rig: "" });
  fs.writeFileSync(path.join(raw, "pairs", "throw.pair.json"), JSON.stringify({ kind: "pair", version: 1, id: "p", name: "throw", people: [person("wave"), person("throw_man")], place: { right: 0, forward: 1, up: 0, turn: 180 } }));
  const rows = clipRows(dir);
  const by = (n) => rows.find((r) => r.name === n);
  check(rows.length === 3 && rows[0].name === "wave", `the last changed comes first (${rows.map((r) => r.name).join(", ")})`);
  check(by("wave").who === "V (woman)" && by("throw_man").who === "Man (average)", "each says who it is for");
  check(by("wave").from === "from words" && by("wave").prompt === "waves hello" && by("throw_man").from === "from a GLB", "and how it began");
  check(by("wave").unapplied && !by("throw_man").unapplied, "a waiting change shows; a draft that changes nothing does not");
  check(by("wave").exits.join() === "wave_out" && by("wave_out").exitOf === "wave", "an exit clip knows its clip, and the clip its exit");
  check(by("wave").pairedWith === "throw_man" && by("throw_man").pairedWith === "wave", "the two of a pair know each other");
  check(clipOfFile(rows, path.join(dir, "source", "archive", "DESK_CHECK", "anims", "wave", "wave.anims"))?.name === "wave", "an open file finds its clip, whatever its case");
  check(cost("text-to-motion-3.0", 5) === 0.5 && Object.keys(Models).length === 3, "the price is the service's");
  const p = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const shown = JSON.stringify({ d: p.description, n: p.displayName, k: p.keywords, c: p.contributes.commands });
  check(!/uthana|elevenlabs|openai|gemini|tripo|claude/i.test(shown), "the store text and the commands name no service");
  const source = fs.readFileSync(new URL("../src/extension.ts", import.meta.url), "utf8");
  const own = new Set(p.contributes.commands.map((c) => c.command));
  check([...own].every((c) => source.includes(`"${c}"`)), "every command is there");
  check(p.contributes.views.edgeanim.every((v) => source.includes(`"${v.id}"`)) && p.contributes.views.edgeanim.map((v) => v.name).join() === "Create,Desk,Project,Library,Animations", "and every view, in the EDGE order");
  const used = Object.values(p.contributes.menus).flat().map((m) => m.command);
  const linked = p.contributes.viewsWelcome.flatMap((w) => [...w.contents.matchAll(/command:([\w.]+)/g)].map((m) => m[1]));
  check([...used, ...linked].filter((c) => c.startsWith("edgeanim.")).every((c) => own.has(c)), "every button has its command");

  // Into a project and to the Library, with files that stand in for the real ones.
  process.env.EDGEANIM_HOME = path.join(dir, "home");
  const work = createRequire(import.meta.url)("../dist/work.js");
  const onDesk = (name, more = {}) => {
    const p = work.desk();
    for (const root of [p.archiveDir, p.rawDir]) fs.mkdirSync(path.join(root, "desk", "anims", name), { recursive: true });
    fs.writeFileSync(path.join(p.archiveDir, "desk", "anims", name, `${name}.anims`), "");
    fs.writeFileSync(path.join(p.rawDir, "desk", "anims", name, `${name}.glb`), "");
    fs.writeFileSync(path.join(p.rawDir, "desk", "anims", name, `${name}.edgefab.json`), JSON.stringify({ kind: "anim", id: `desk-${name}`, name, anim: { rig: Rigs.man_base.rig, seconds: 2, fps: 30, rootMotion: false, loop: false, name }, made: "2026-12-01T00:00:00Z", ...more }));
  };
  onDesk("hello", { edits: [{ step: "anim", track: 0, start: 0, clip: { made: "nod" } }] });
  onDesk("nod", { draft: [{ step: "layer", source: { made: "lean" } }] });
  onDesk("lean");
  const mod = path.join(dir, "mod");
  fs.mkdirSync(mod);
  fs.writeFileSync(path.join(mod, "Mod.cpmodproj"), "");
  const went = work.carry(work.desk(), "desk-hello", mod, false);
  check(went.names.join() === "hello,nod,lean" && clipRows(mod).length === 3, `the animations its timeline plays go with it (${went.names.join(", ")})`);
  check(work.clashes(work.desk(), "desk-hello", mod).map((c) => c.name).join() === "hello,nod,lean", "and Replace names them all");
  const lib = work.forLibrary(work.desk(), "desk-hello");
  const item = path.join(dir, "hello.anim.asset");
  fs.cpSync(lib.archiveDir, path.join(item, "source", "archive", ...lib.rel.split("/")), { recursive: true });
  fs.cpSync(lib.rawDir, path.join(item, "source", "raw", ...lib.rel.split("/")), { recursive: true });
  const have = work.libraryToDesk(item);
  for (const n of ["hello", "nod"]) for (const f of work.partsOf(work.desk(), `desk-${n}`)) fs.rmSync(f, { recursive: true });
  const back = work.libraryToDesk(item);
  check(lib.needs.join() === "nod" && have.already && !have.needs.length && !back.already && back.needs.join() === "nod", "a Library item is one animation: the one it plays that is missing is named");
  const long = "stand__2h_on_sides__01__to__stand__rh_phone__01__turn0";
  const a = work.freeName(work.desk(), long);
  onDesk(a);
  const b = work.freeName(work.desk(), long);
  check(a.length === 40 && b !== a && b.length <= 40 && b.endsWith("_2"), `two copies of a game clip with a long name (${a}, ${b})`);

  const paths = ["base\\animations\\ui\\male\\a.anims", "base\\animations\\ui\\male\\b.anims", "base\\animations\\npc\\melee\\fists.anims", "ep1\\x\\y\\z.anims"];
  const tree = treeOf(paths);
  check(tree.count === 4 && tree.folders.map((f) => f.label).join() === "base\\animations,ep1\\x\\y" && tree.folders[0].folders.map((f) => `${f.label} ${f.count}`).join() === "npc\\melee 1,ui\\male 2", "the game's files by folder, a folder with only a folder in it drawn as one");
  check(filtered(paths, "FISTS npc").length === 1 && filtered(paths, " ").length === 4 && treeOf([]).count === 0, "filtered by words in any order");

  // ---- Filter and Search in the side bar views (the owner's rule of 2026-12-20) ----
  check(hasWords(["wave", "V (woman)"], "WOMAN wav") && !hasWords(["wave", "V (woman)"], "wave man2") && hasWords(["x", undefined], "  "), "a filter wants every word, in any of the texts, case not mattering");
  check(filtered(paths, "melee\\fists").length === 1 && filtered(paths, "fi*ts").length === 0, "it matches exactly what was typed, a backslash too, and no wildcards here");
  // The header and the empty text are REDcode's src/viewSearchFilter.ts, bundled in: the same words as REDcode's views.
  check(viewHeader({}) === undefined && viewHeader({ filter: { words: "fists" } }) === 'Filter: "fists"' && viewHeader({ search: { words: "punch", found: 1234 } }) === 'Search: "punch" (1,234 found)', "the header says each state on");
  check(viewHeader({ search: { words: "punch", found: 3 }, filter: { words: "left" } }) === 'Search: "punch" (3 found) · Filter: "left"', "both at once, the search first");
  check(emptyText({ filter: { words: "zzz" } }) === 'Nothing matches the filter "zzz".' && emptyText({ search: { words: "zzz", found: 0 }, filter: { words: "a" } }) === 'The search for "zzz" found nothing.', "an empty list says which emptied it");
  check(emptyText({ search: { words: "punch", found: 4 }, filter: { words: "zzz" } }) === 'Nothing matches the filter "zzz" among the 4 the search for "punch" found.' && emptyText({}) === undefined, "the search's hits, none left by the filter");
  check(viewMessage({ filter: { words: "a" } }) === 'Filter: "a"' && viewMessage({ filter: { words: "a" } }, { empty: true }) === 'Filter: "a" · Nothing matches the filter "a".' && viewMessage({}, { empty: true }) === undefined, "the view's message: the header, and the empty text when nothing shows");
  const shownNames = (t) => rowsShown(rows, t).map((r) => r.name).sort().join();
  check(shownNames("") === "throw_man,wave,wave_out" && shownNames("woman") === "wave,wave_out" && shownNames("OUT") === "wave,wave_out" && shownNames("man throw") === "throw_man", `the Desk's filter, by name and who it is for, keeps the clip an exit clip sits under (${shownNames("OUT")})`);
  check(shownNames("nobody") === "", "and leaves nothing when nothing matches");
  const titled = (c) => p.contributes.commands.find((x) => x.command === c);
  const filterViews = ["edgeanim.desk", "edgeanim.project", "edgeanim.library", "edgeanim.game"];
  check(filterViews.every((v) => titled(`${v}.filter`)?.title === "Filter..." && titled(`${v}.filter`).icon === "$(filter)" && titled(`${v}.clearFilter`)?.title === "Clear the Filter" && titled(`${v}.clearFilter`).icon === "$(clear-all)"), "every browsing view has Filter... and Clear the Filter, with the rule's words and icons");
  const titleBar = p.contributes.menus["view/title"];
  check(
    filterViews.every((v) => {
      const [off, on] = [`${v}.filter`, `${v}.filterOn`].map((c) => titleBar.find((m) => m.command === c));
      return titled(`${v}.filterOn`)?.title === "Filter..." && titled(`${v}.filterOn`).icon === "$(filter-filled)" && off.group === on.group && off.when.endsWith(` && !${v}.filtered`) && on.when === off.when.replace("!", "") && p.contributes.menus.commandPalette.some((m) => m.command === `${v}.filterOn` && m.when === "false");
    }),
    "the funnel is filled while the view's filter is on, in the same place",
  );
  check(filterViews.every((v) => titleBar.some((m) => m.command === `${v}.filter` && m.when.startsWith(`view == ${v}`)) && titleBar.some((m) => m.command === `${v}.clearFilter` && m.when === `view == ${v} && ${v}.filtered`)), "each in its view's title bar, Clear only while its filter is on");
  check(!p.contributes.commands.some((c) => /\bfind\b/i.test(c.title)) && !titleBar.some((m) => m.command.startsWith("edgeanim.create")) && !p.contributes.commands.some((c) => c.command.endsWith(".search")), "no Find, nothing on Create, and no Search (no cheap clip list to search yet)");
  // One palette shape with REDcode's: the title bar's buttons stay off the palette; each view has a named way in from anywhere.
  const palette = (c) => p.contributes.menus.commandPalette.find((m) => m.command === c)?.when;
  check(filterViews.every((v) => palette(`${v}.filter`) === "false" && palette(`${v}.clearFilter`) === "false"), "Filter... and Clear the Filter are off the palette");
  const named = { "edgeanim.desk": "Filter the Desk...", "edgeanim.project": "Filter the Project...", "edgeanim.library": "Filter the Library...", "edgeanim.game": "Filter Animations..." };
  check(
    filterViews.every((v) => titled(`${v}.filterFromPalette`)?.title === named[v] && titled(`${v}.filterFromPalette`).category === "EDGEanim" && palette(`${v}.filterFromPalette`) === "true" && p.activationEvents.includes(`onCommand:${v}.filterFromPalette`)),
    "each view's named palette command, shown from anywhere (no key EDGEanim sets only once awake), which wakes EDGEanim",
  );
  // A filter that empties the Desk or the project's list hides the "nothing here yet" welcome: the header says the filter did it.
  const welcome = (v, starts) => p.contributes.viewsWelcome.find((w) => w.view === v && w.contents.startsWith(starts))?.when ?? "";
  check(
    welcome("edgeanim.desk", "What you are working on").includes("!edgeanim.desk.filterEmptied") && welcome("edgeanim.project", "No animations in this project").includes("!edgeanim.project.filterEmptied"),
    "the empty Desk's and empty project's welcomes hide while a filter emptied the list",
  );

  await createPage();
  await wholeExtension(path.join(dir, "whole"));
  await gameAppInstall(path.join(dir, "game-app"));
  await connectAssistant(path.join(dir, "assistant"));
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
