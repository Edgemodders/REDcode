// The Startup Editor's page (docs/design/startup-editor.md): the list of what plays before the main menu, the menu's own
// video, panel, logo and music under it, and beside them the picked one. A card of the modder's own is made with the Ad Editor's picture, layers and timeline (webview/adEdit.ts). The
// host (src/startupView.ts) keeps the list in the project.

import type { Ad, AdLayer } from "../src/ads";
import { StartParts, startRows, type StartRow } from "../src/startup";
import { MenuItem, menuParts, menuPicture, MenuVideoName, partPlace } from "../src/startupMenu";
import type { FromPage, MenuPart, MenuPartName, MenuParts, StartupMenu, StartupRow, StartupSong, ToPage } from "../src/startupTypes";
import { AdPainter, AdScene } from "./adDraw";
import { ownPart } from "../src/adPreview";
import type { AdFile } from "../src/adTypes";
import { AdEditor } from "./adEdit";
import { fonts, gamePictures, loadFont, OwnCanvas, OwnThings } from "./adOwn";
import { button, enterLeaves } from "./bbKit";
import { isHeld } from "./held";
import { inLimits, partForm, type PartPicture } from "./startupPart";
import { SongPart } from "./startupSong";
import { el, sideSplitter } from "./viewerKit";

interface PageState {
  picked?: string;
  side?: number;
  cardSide?: number;
  timeline?: number;
}
declare function acquireVsCodeApi(): { postMessage(m: FromPage): void; getState(): PageState | undefined; setState(s: PageState): void };
const vscode = acquireVsCodeApi();
const state: PageState = vscode.getState() ?? {};
const remember = (s: PageState) => vscode.setState(Object.assign(state, s));

/** Seconds, as the game has them. The logos take 12 or 15, by the graphics card and the shop. */
const GameTimes = { logos: 12, warning: 9, trailer: 57 } as const;
const Card = "16x9";
const MainFont = "base\\gameplay\\gui\\fonts\\raj\\raj.inkfontfamily";

const root = document.getElementById("startup")!;
const bar = document.getElementById("bar")!;
const PictureFile = /\.(png|jpe?g|tga|dds|bmp|tiff?)$/i;
/** The parts of the main menu, picked in place of a row: no row can have such a name. */
const MenuKey = "/menu";
const SongKey = "/song";
const MenuRows = ([
  { key: MenuKey, part: "menu", label: "Menu Video", tip: "The moving picture behind the main menu" },
  { key: "/panel", part: "panel", label: "Menu Panel", tip: "The red band behind the menu's lines" },
  { key: "/logo", part: "logo", label: "Menu Logo", tip: "The game's name over the menu" },
  { key: SongKey, part: "song", label: "Menu Music", tip: "The music of the main menu" },
] as const).filter((r) => r.key !== SongKey || !isHeld("menuMusic"));
const keyOf = (r: StartupRow): string => (r.kind === "game" ? r.part : r.id);
const lengthOf = (r: StartupRow): number => (r.kind === "game" ? GameTimes[r.part] : r.kind === "video" ? r.length : r.card.length);
const plays = (r: StartupRow): boolean => (r.kind === "game" ? !r.skip : !r.off);
const secs = (n: number): string => `${Math.round(n * 10) / 10} s`;
const infoOf = (r: StartupRow) => (r.kind === "game" ? StartParts.find((p) => p.id === r.part)! : undefined);
const labelOf = (r: StartupRow): string => infoOf(r)?.label ?? (r as { name: string }).name;

// --- a notice of the modder's own ---------------------------------------------------------------------------------

const text = (id: string, words: string, y: number, size: number, h: number): AdLayer => ({ id, name: "", kind: "text", text: words, font: MainFont, style: "Medium", size, align: "Center", color: [1, 1, 1], opacity: 1, place: { x: 512, y, w: 920, h, turn: 0 }, start: 0, end: 5, fadeIn: 0.5, fadeOut: 0.5, clips: [] });
const newCard = (name: string, layers: AdLayer[]): Ad => ({ version: 1, name, length: 5, loop: 0, shape: Card, shapes: [Card], background: [0, 0, 0], light: [1, 1, 1], layers });
const notice = (): AdLayer[] => [text("heading", "YOUR HEADING", 215, 64, 82), text("text", "A few lines of your own", 320, 30, 38)];

// --- the page -----------------------------------------------------------------------------------------------------

interface Step {
  /** The rows, and what was changed of the menu. */
  all: string;
  picked?: string;
}

class Page {
  private rows: StartupRow[];
  /** The list before each change, and what was picked then. */
  private undo: Step[] = [];
  private redo: Step[] = [];
  private lastKind = "";
  private busy = false;
  private dragged: string | undefined;
  private readonly list = el("div", "startlist");
  private readonly total = el("p", "dim starttotal");
  private readonly menuRows = MenuRows.map((r) => ({ ...r, line: el("div", "startrow game") }));
  private readonly songPart: SongPart;
  private readonly menuView: MenuView;
  /** Puts the numbers of the panel's or the logo's form right. */
  private tellPart: (p: PartPicture) => void = () => undefined;
  private drags = 0;
  private readonly stage = el("div", "startstage");
  private readonly screen = el("div", "startscreen");
  private readonly things = new OwnThings((m) => m.type !== "wantVideo" && vscode.postMessage(m), () => this.fresh());
  private readonly picture = new OwnCanvas(this.things);
  private readonly view = el("div", "meshbody startview");
  private readonly editor: AdEditor;
  /** The list waits a moment before it goes to the host: a drag changes it many times. */
  private waiting = 0;
  private readonly said = el("div", "startsaid");
  /** The modder's MP4s, by row: this page plays them as they are. None: asked for, or it cannot be shown. */
  private readonly videos = new Map<string, HTMLVideoElement | undefined>();
  private readonly strip = el("div", "startstrip");
  private readonly side = el("div", "meshside startside");
  private readonly status = el("span", "dim");
  private readonly playButton = button("Play", "Play the whole start from the top. The game's own parts and a Bink video show as their names", () => this.play());
  private readonly applyButton = button("Apply", "Write the start into the project. Pack and install as always", () => this.host({ type: "apply" }), "main");
  private readonly backButton = button("Back to the Game's", "Take the changed start and main menu out of the project. The list and your files stay", () => this.host({ type: "back" }));
  private playing: { from: number; frame: number } | undefined;
  private still = 0;

  constructor(
    private readonly project: string,
    rows: StartupRow[],
    /** What the modder changed of the main menu. */
    private mine: MenuParts,
    private applied: boolean,
    private made: boolean,
    private updated: boolean,
    private rad: boolean,
  ) {
    this.rows = rows;
    this.menuView = new MenuView(this.stage, this.things, () => vscode.postMessage({ type: "wantMenu" }));
    this.menuView.canvas.addEventListener("pointerdown", (e) => this.dragPart(e));
    this.songPart = new SongPart({
      post: (m) => this.host(m),
      change: (what, make) => this.change(`type:song:${what}`, () => (this.mine.song = this.mine.song && make(this.mine.song))),
      remove: () => this.removeSong(),
      video: () => this.mine.menu?.mp4,
    });
    // Before the editor's own: the keys of the list are the list's.
    document.addEventListener("keydown", (e) => this.key(e));
    this.editor = new AdEditor({
      post: (m) => {
        if (m.type === "choosePicture") this.host(m);
      },
      things: this.things,
      gameAd: (id) => id,
      changed: (my) => this.carded(my.id, my.ad),
      side: state.cardSide,
      onSide: (cardSide) => remember({ cardSide }),
      timeline: state.timeline,
      onTimeline: (timeline) => remember({ timeline }),
      card: { step: () => this.keepStep(), undo: (back) => (back ? this.step(this.undo, this.redo) : this.step(this.redo, this.undo)), more: () => this.tools(this.picked) },
    });
    const main = el("div", "startmain");
    this.screen.append(this.picture.canvas, this.said, this.menuView.canvas);
    this.stage.append(this.screen);
    main.append(this.stage, this.strip);
    const body = el("div", "startbody");
    const left = el("div", "startleft");
    const adds = el("div", "startadds");
    adds.append(
      button("Add Video...", "Add a video of your own: an MP4, or a Bink video (.bk2). An MP4 can be dropped on this page too", () => this.host({ type: "addVideo" })),
      button("Add Card", "Add an empty card: pictures, texts and colors that move, made as in the Ad Editor", () => this.addCard("Card", [])),
      button("Add Notice", "Add a card with a heading and a few lines to start from: your team's name, credits, a warning", () => this.addCard("Notice", notice())),
    );
    left.append(el("h2", "", "Plays before the main menu"), this.list, adds, this.total, el("h2", "", "Main menu"), ...this.menuRows.map((r) => r.line));
    this.view.append(main, this.side);
    body.append(left, this.view, this.editor.body);
    root.replaceChildren(body);
    sideSplitter(this.view, this.side, {
      view: "startup",
      name: "Settings",
      width: state.side,
      onWidth: (side) => remember({ side }),
    });
    bar.replaceChildren(el("span", "name", "Startup Editor"), el("span", "meta", this.project), el("span", "spacer"), this.status, this.playButton, this.backButton, this.applyButton);
    // What the cards need is asked for now, so that Play finds it.
    for (const r of rows) if (r.kind === "card") for (const l of r.card.layers) l.kind === "text" ? this.things.font(l.font, l.style) : l.kind === "picture" && this.things.picture(l.file);
    for (const r of rows) if (r.kind === "video") this.film(r);
    if (mine.menu) this.film(mine.menu);
    this.draw();
  }

  private host(m: FromPage): void {
    this.send();
    vscode.postMessage(m);
  }

  /** The host's answer after Apply and Back. The page's own list stays: it is the newer one. */
  told(applied: boolean, made: boolean, updated: boolean, rad: boolean): void {
    this.updated = updated;
    // A change on its way is newer than the host's answer.
    this.applied = applied && !this.waiting;
    this.made = made;
    this.drawBar();
    if (this.rad === rad) return;
    this.rad = rad;
    if (!this.card) this.drawSide();
  }

  /** The MP4 of a row or of the menu, once it is here. */
  private film(r: Pick<StartupMenu, "id" | "mp4">): HTMLVideoElement | undefined {
    if (!r.mp4) return undefined;
    if (!this.videos.has(r.id)) {
      this.videos.set(r.id, undefined);
      // After the list, which may hold the row only since a moment ago.
      this.host({ type: "wantVideo", id: r.id });
    }
    return this.videos.get(r.id);
  }
  async takeVideo(id: string, url: string | undefined): Promise<void> {
    if (!url) return this.noVideo(id, "is not in the project any more");
    const got = await fetch(url);
    if (!got.ok) return this.noVideo(id, "cannot be read");
    const v = document.createElement("video");
    v.muted = true;
    v.preload = "auto";
    v.addEventListener("loadeddata", () => {
      if (this.closed) return;
      this.videos.set(id, v);
      if (!this.playing) this.drawStage();
    });
    v.addEventListener("error", () => this.noVideo(id, "is of a kind this page cannot play. RAD Video Tools may still take it"));
    v.src = URL.createObjectURL(new Blob([await got.arrayBuffer()], { type: "video/mp4" }));
  }
  private readonly troubles = new Map<string, string>();
  private noVideo(id: string, why: string): void {
    this.troubles.set(id, why);
    if (this.playing) return;
    this.drawStage();
    if (this.onMenu) this.drawSide();
  }

  setBusy(on: boolean): void {
    this.busy = on;
    this.drawBar();
  }

  menuChosen(menu: StartupMenu): void {
    this.change("menu", () => (this.mine.menu = menu));
    this.pick(MenuKey);
  }
  /** Another picture stays where the last one was. */
  partChosen({ part, file, name, w, h }: Extract<ToPage, { type: "partPicture" }>): void {
    const was = this.mine[part];
    this.change(part, () => (this.mine[part] = { kind: "picture", file, name, w, h, ...partPlace(part, w, h), ...(was?.kind === "picture" ? { x: was.x, y: was.y, size: was.size } : {}) }));
    this.pick(`/${part}`);
  }
  songChosen(song: StartupSong): void {
    this.change("song", () => (this.mine.song = song));
    this.pick(SongKey);
  }
  takeSong(id: string, url: string | undefined): Promise<void> {
    return this.songPart.take(id, url);
  }
  takeMenu(m: Extract<ToPage, { type: "menu" }>): void {
    void this.menuView.take(m).then(() => !this.closed && !this.playing && this.onMenu && this.drawStage());
  }

  added(row: StartupRow): void {
    this.change("add", () => this.insert(row));
    this.pick(keyOf(row));
  }

  /** Pictures and fonts for the cards. */
  take(m: Extract<ToPage, { type: "ownPicture" | "noPicture" | "fonts" | "chosen" }>): void {
    if (m.type === "chosen") return void (this.card && this.editor.chosen(m.file, m.name, m.w, m.h));
    void this.things.take(m).catch((e: unknown) => vscode.postMessage({ type: "log", text: String(e) }));
  }
  private fresh(): void {
    this.editor.fresh();
    if (!this.playing) this.drawStage();
    const own = this.onPart && this.mine[this.onPart];
    if (own?.kind === "picture" && this.things.picture(own.file)?.failed) this.drawSide();
  }

  /** A part of the menu is picked: all of them show the menu. */
  private get onMenu(): boolean {
    return MenuRows.some((r) => r.key === state.picked);
  }
  private get onPart(): MenuPartName | undefined {
    return state.picked === "/panel" ? "panel" : state.picked === "/logo" ? "logo" : undefined;
  }
  private get onSong(): boolean {
    return state.picked === SongKey;
  }
  private get pickedKey(): string {
    return this.onMenu ? state.picked! : keyOf(this.picked);
  }
  /** The picked row. With the menu picked it is not in sight: ask `onMenu` first. */
  private get picked(): StartupRow {
    return this.rows.find((r) => keyOf(r) === state.picked) ?? this.rows[0]!;
  }

  private pick(key: string): void {
    this.stop();
    this.songPart.stop();
    remember({ picked: key });
    this.draw();
  }
  /** The picked card, while it can be worked on. */
  private get card(): Extract<StartupRow, { kind: "card" }> | undefined {
    const r = this.picked;
    return r.kind === "card" && !this.playing && !this.onMenu ? r : undefined;
  }
  /** The editor changed the card it shows. */
  private carded(id: string, ad: Ad): void {
    this.rows = this.rows.map((r) => (r.kind === "card" && r.id === id ? { ...r, name: ad.name.slice(0, 80), card: ad } : r));
    this.save();
    this.drawList();
  }

  private get all(): string {
    return JSON.stringify({ rows: this.rows, mine: menuParts(this.mine) });
  }
  private keepStep(all = this.all, picked = this.pickedKey): void {
    this.undo.push({ all, picked });
    if (this.undo.length > 300) this.undo.shift();
    this.redo = [];
    this.lastKind = "";
  }
  /** One change. Typing in one box is one step of Undo. */
  private change(kind: string, make: () => void): void {
    const before = this.all, picked = this.pickedKey, goesOn = kind.startsWith("type:") && kind === this.lastKind;
    make();
    this.rows = startRows(this.rows as StartRow[]) as StartupRow[];
    if (this.all === before) return;
    if (!goesOn) this.keepStep(before, picked);
    this.lastKind = kind;
    this.editor.fence();
    this.save();
  }
  private save(): void {
    this.applied = false;
    clearTimeout(this.waiting);
    this.waiting = window.setTimeout(() => this.send(), 250);
    this.drawBar();
  }
  /** What was changed a moment ago goes to the host. */
  private send(): void {
    if (!this.waiting) return;
    clearTimeout(this.waiting);
    this.waiting = 0;
    vscode.postMessage({ type: "rows", rows: this.rows, mine: menuParts(this.mine) });
  }
  /** Undo and Redo show the row that they change. */
  private step(from: Step[], to: Step[]): void {
    const s = from.pop();
    if (!s) return;
    this.stop();
    this.songPart.stop();
    const was = new Map(this.rows.map((r) => [keyOf(r), JSON.stringify(r)])), before = this.mine;
    to.push({ all: this.all, picked: this.pickedKey });
    const all = JSON.parse(s.all) as { rows: StartupRow[]; mine: MenuParts };
    this.rows = all.rows;
    this.mine = all.mine;
    this.lastKind = "";
    const part = MenuRows.find((r) => JSON.stringify(before[r.part]) !== JSON.stringify(this.mine[r.part]));
    const other = this.rows.filter((r) => was.get(keyOf(r)) !== JSON.stringify(r));
    remember({ picked: part ? part.key : other.length === 1 ? keyOf(other[0]!) : s.picked });
    if (this.card) this.editor.renew(this.card.card);
    this.save();
    this.draw();
  }

  /** A new row goes under the picked one. With the menu picked it plays first. */
  private insert(row: StartupRow): void {
    const at = this.rows.findIndex((r) => keyOf(r) === this.pickedKey);
    this.rows.splice(at + 1, 0, row);
  }

  private addCard(what: string, layers: AdLayer[]): void {
    const taken = new Set(this.rows.map(keyOf)), base = what.toLowerCase();
    let n = 1;
    while (taken.has(n === 1 ? base : `${base}_${n}`)) n++;
    const name = n === 1 ? what : `${what} ${n}`;
    this.added({ kind: "card", id: n === 1 ? base : `${base}_${n}`, name, card: newCard(name, layers) });
    // A notice begins with its heading.
    if (layers.length) this.editor.work(layers[0]!.id);
  }

  private move(key: string, before: string | undefined): void {
    if (key === before) return;
    this.change("move", () => {
      const from = this.rows.findIndex((r) => keyOf(r) === key), row = this.rows[from];
      if (!row || row.kind === "game") return;
      this.rows.splice(from, 1);
      const at = before === undefined ? this.rows.length : this.rows.findIndex((r) => keyOf(r) === before);
      this.rows.splice(at < 0 ? this.rows.length : at, 0, row);
    });
    this.draw();
    if (this.card) this.editor.moved();
  }
  /** One place up or down. */
  private nudge(key: string, by: 1 | -1): void {
    const at = this.rows.findIndex((r) => keyOf(r) === key), next = at + by;
    if (at < 0 || next < 0 || next >= this.rows.length) return;
    const before = this.rows[by < 0 ? next : next + 1];
    this.move(key, before && keyOf(before));
  }

  private toggle(r: StartupRow): void {
    this.change("toggle", () => {
      this.rows = this.rows.map((x) => {
        if (keyOf(x) !== keyOf(r)) return x;
        if (x.kind === "game") return { ...x, skip: !x.skip };
        const { off, ...rest } = x;
        return off ? rest : { ...rest, off: true };
      });
    });
    this.draw();
  }

  private remove(r: StartupRow): void {
    const at = this.rows.findIndex((x) => keyOf(x) === keyOf(r));
    this.change("remove", () => (this.rows = this.rows.filter((x) => keyOf(x) !== keyOf(r))));
    this.pick(keyOf(this.rows[Math.min(at, this.rows.length - 1)]!));
  }

  /** Another project's list takes its place: nothing of this one may reach it. */
  close(): void {
    clearTimeout(this.waiting);
    this.waiting = 0;
    this.stop();
    this.songPart.close();
    this.menuView.hide();
    this.closed = true;
  }
  private closed = false;

  /** Videos let go over the page. It learns their names and bytes, not where they lie. */
  async drop(files: readonly File[]): Promise<void> {
    const part = this.onPart;
    for (const f of files) {
      // A picture let go over a card is a new layer of it.
      if (this.card && PictureFile.test(f.name)) {
        this.editor.dropping();
        this.host({ type: "dropped", name: f.name, bytes: await f.arrayBuffer(), to: "card" });
        continue;
      }
      if (part && !PictureFile.test(f.name)) return this.hint(`${f.name} is not a picture that can be read. Drop a PNG or a JPG.`);
      if (!part && (this.onSong ? !/\.(mp3|wav|m4a|aac|flac|wma|mp4|m4v)$/i.test(f.name) : !/\.(mp4|m4v|bk2)$/i.test(f.name))) return this.hint(this.onSong ? `${f.name} is not music that can be read. Drop an MP3, a WAV, an M4A or an MP4.` : `${f.name} is not a video that can be added. Drop an MP4 or a .bk2${PictureFile.test(f.name) ? ", or pick a card first" : ""}.`);
      if (f.size > 1024 ** 3) return this.hint(`${f.name} is large. Choose it with the button instead.`);
      this.host({ type: "dropped", name: f.name, bytes: await f.arrayBuffer(), ...(this.onMenu ? { to: part ?? (this.onSong ? ("song" as const) : ("menu" as const)) } : {}) });
      // The menu has one.
      if (this.onMenu) return;
    }
  }
  private hint(words: string): void {
    this.total.textContent = words;
  }

  private key(e: KeyboardEvent): void {
    if (this.closed) return;
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    // A slider or a tick keeps its own keys, but has nothing to undo.
    if (typing && !(mod && e.target instanceof HTMLInputElement && /^(range|checkbox|color)$/.test(e.target.type))) return;
    // A card in sight has the keys, but for those of the list.
    if (this.card && !(e.target as HTMLElement).closest(".startleft")) return;
    // Space on the name of the picked row plays; on another name or a button it presses that.
    const own = !this.onMenu && this.picked.kind !== "game";
    if (mod && k === "z" && !e.shiftKey) this.step(this.undo, this.redo);
    else if (mod && (k === "y" || (k === "z" && e.shiftKey))) this.step(this.redo, this.undo);
    else if (e.key === " " && (!(e.target instanceof HTMLButtonElement) || (e.target.classList.contains("startname") && e.target.getAttribute("aria-current") === "true"))) this.onSong ? this.songPart.toggle() : this.play();
    else if (e.key === "Delete" && this.onSong) this.mine.song && this.removeSong();
    else if (e.key === "Delete" && this.onPart) this.setPart(this.onPart, undefined);
    else if (e.key === "Delete" && this.onMenu) this.mine.menu && this.removeMenu();
    else if (e.key === "Delete" && own) this.remove(this.picked);
    else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) own && this.nudge(keyOf(this.picked), e.key === "ArrowUp" ? -1 : 1);
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const keys = [...this.rows.map(keyOf), ...MenuRows.map((r) => r.key)], next = keys[keys.indexOf(this.pickedKey) + (e.key === "ArrowUp" ? -1 : 1)];
      if (next) this.pick(next);
    } else return;
    // Not VS Code's too: it would undo the last typing in another box as well, and put the cursor there.
    e.stopPropagation();
    e.preventDefault();
  }

  // ---- drawing ----

  private draw(): void {
    const { card } = this;
    this.view.hidden = !!card;
    this.editor.body.hidden = !card;
    if (card && this.editor.id !== card.id) this.editor.show({ id: card.id, ad: card.card, where: { groups: [], instead: [] }, applied: false, made: false });
    this.drawList();
    this.drawBar();
    if (card) return;
    this.drawSide();
    this.drawStage();
  }

  private drawBar(): void {
    this.status.textContent = this.busy ? "Writing" : this.applied ? (this.made ? "In the project" : "The game's own") : this.updated ? "Game updated" : "Not applied yet";
    this.status.title = this.updated && !this.applied ? "The game was updated since the last Apply. Apply makes the files again from the new ones" : "";
    this.applyButton.disabled = this.busy || this.applied;
    this.backButton.disabled = this.busy || !this.made;
  }

  private drawList(): void {
    // The rows are drawn new: the keys stay with Plays of the same row, or go to the picked one.
    const had = this.list.contains(document.activeElement) ? document.activeElement! : undefined;
    const onMenuRow = this.menuRows.some((r) => r.line.contains(document.activeElement));
    const row = had && (had.classList.contains("startplay") ? this.rows.findIndex((r) => keyOf(r) === (had.parentElement as HTMLElement).dataset["key"]) : this.rows.indexOf(this.picked));
    this.list.replaceChildren(
      ...this.rows.map((r) => {
        const key = keyOf(r), on = plays(r);
        const line = el("div", `startrow${key === this.pickedKey ? " on" : ""}${on ? "" : " off"}${r.kind === "game" ? " game" : ""}`);
        line.dataset["key"] = key;
        const name = el("button", "startname", labelOf(r)) as HTMLButtonElement;
        name.title = infoOf(r)?.tip ?? (r.kind === "video" ? "A video of yours. Drag it to another place, or press Alt+Up or Alt+Down" : "A card of yours. Drag it to another place, or press Alt+Up or Alt+Down");
        name.setAttribute("aria-current", String(key === this.pickedKey));
        name.addEventListener("click", () => this.pick(key));
        const about = el("span", "dim", r.kind === "game" ? `about ${lengthOf(r)} s` : secs(lengthOf(r)));
        const choice = button(on ? "Plays" : "Skipped", on ? "It plays. Click to skip it" : "It is skipped. Click to play it", () => this.toggle(r), on ? "startplay on" : "startplay");
        choice.setAttribute("aria-pressed", String(on));
        line.append(el("span", "startgrip", r.kind === "game" ? "" : "⠿"), name, about, choice);
        if (r.kind !== "game") {
          line.draggable = true;
          line.addEventListener("dragstart", (e) => {
            this.dragged = key;
            e.dataTransfer?.setData("text/plain", key);
          });
          line.addEventListener("dragend", () => {
            this.dragged = undefined;
            this.list.querySelectorAll(".above,.below").forEach((x) => x.classList.remove("above", "below"));
          });
        }
        const under = (e: DragEvent) => {
          const box = line.getBoundingClientRect();
          return e.clientY > box.top + box.height / 2;
        };
        line.addEventListener("dragover", (e) => {
          if (!this.dragged) return;
          e.preventDefault();
          line.classList.toggle("below", under(e));
          line.classList.toggle("above", !under(e));
        });
        line.addEventListener("dragleave", () => line.classList.remove("above", "below"));
        line.addEventListener("drop", (e) => {
          if (!this.dragged) return;
          e.preventDefault();
          const at = this.rows.indexOf(r), next = under(e) ? this.rows[at + 1] : r;
          this.move(this.dragged, next && keyOf(next));
        });
        return line;
      }),
    );
    if (had) this.list.children[row!]?.querySelector<HTMLElement>(had.classList.contains("startplay") ? ".startplay" : ".startname")?.focus({ preventScroll: true });
    for (const { key, part, label, tip, line } of this.menuRows) {
      const name = el("button", "startname", label), on = key === this.pickedKey;
      name.title = tip;
      name.setAttribute("aria-current", String(on));
      name.addEventListener("click", () => this.pick(key));
      line.classList.toggle("on", on);
      line.replaceChildren(el("span", "startgrip"), name, el("span", "dim", this.says(part)));
      if (on && (onMenuRow || had)) name.focus({ preventScroll: true });
    }
    if (onMenuRow && !this.onMenu) this.list.children[this.rows.indexOf(this.picked)]?.querySelector<HTMLElement>(".startname")?.focus({ preventScroll: true });
    const time = this.rows.filter(plays).reduce((n, r) => n + lengthOf(r), 0), saved = this.rows.reduce((n, r) => n + (r.kind === "game" && r.skip ? lengthOf(r) : 0), 0);
    this.total.textContent = `${time ? `Plays for about ${Math.round(time)} s` : "Nothing plays"} before the menu.${saved ? ` Skips about ${saved} s of the game's own.` : ""}`;
  }

  private says(part: (typeof MenuRows)[number]["part"]): string {
    const { menu, song, [part]: own } = this.mine;
    if (!own) return "The game's own";
    if (part === "menu") return `Yours, ${secs(menu!.length)}`;
    if (part === "song") return `Yours, ${secs(song!.to - song!.from)}`;
    return (own as MenuPart).kind === "none" ? "Hidden" : "Yours";
  }

  private drawSide(): void {
    if (this.onSong) return this.side.replaceChildren(this.songPart.form(this.mine.song));
    if (this.onPart) return this.side.replaceChildren(this.partForm(this.onPart));
    if (this.onMenu) return this.side.replaceChildren(this.menuForm());
    const r = this.picked, box = el("div", "startform");
    const row = (label: string, control: HTMLElement, title = "") => {
      const l = el("label", "", label);
      l.title = title;
      l.append(control);
      box.append(l);
    };
    const input = (value: string, take: (v: string) => void) => {
      const i = el("input") as HTMLInputElement;
      i.type = "text";
      i.value = value;
      i.addEventListener("input", () => take(i.value));
      return i;
    };
    const set = (what: string, make: (x: Exclude<StartupRow, { kind: "game" }>) => StartupRow) => {
      this.change(`type:${keyOf(r)}:${what}`, () => (this.rows = this.rows.map((x) => (keyOf(x) === keyOf(r) && x.kind !== "game" ? make(x) : x))));
      this.drawList();
      this.drawStage();
    };
    box.append(el("h2", "", labelOf(r)));
    if (r.kind === "game") {
      box.append(el("p", "", infoOf(r)!.tip));
      if (r.part === "warning" && r.skip) box.append(el("p", "dim", "This is a health warning. If your mod flashes, add a notice of your own that says so."));
      if (r.part === "trailer" && !r.skip) box.append(el("p", "dim", "The game may not play it at every start."));
    } else {
      if (r.kind === "video") row("Name", input(r.name, (v) => set("name", (x) => ({ ...x, name: v.slice(0, 80) }))), "Only for this list. The player does not see it");
      box.append(el("p", "", r.kind === "video" ? `${r.mp4 ? "An MP4" : "A Bink video"}, ${secs(r.length)}. It has no sound in the game yet.` : `A card of yours, ${secs(lengthOf(r))}.`), ...(r.kind === "video" ? [...this.radPart(r), ...this.tools(r)] : []));
    }
    this.side.replaceChildren(box);
  }

  private setMenu(what: string, make: (m: StartupMenu) => StartupMenu): void {
    this.change(`type:menu:${what}`, () => (this.mine.menu = this.mine.menu && make(this.mine.menu)));
    this.drawStage();
  }
  private removeMenu(): void {
    this.change("menu", () => (this.mine.menu = undefined));
    this.draw();
  }
  private removeSong(): void {
    this.songPart.stop();
    this.change("song", () => (this.mine.song = undefined));
    this.draw();
  }

  private setPart(part: MenuPartName, to: MenuPart | undefined): void {
    this.change(part, () => (this.mine[part] = to));
    this.draw();
  }
  private placePart(part: MenuPartName, what: string, to: Partial<Pick<PartPicture, "x" | "y" | "size">>): void {
    const own = this.mine[part];
    if (own?.kind !== "picture") return;
    const now = { ...own, ...to };
    this.change(`type:${part}:${what}`, () => (this.mine[part] = now));
    this.tellPart(now);
    this.drawStage();
  }
  private partForm(part: MenuPartName): HTMLElement {
    const own = this.mine[part];
    const { box, tell } = partForm(part, own, own?.kind === "picture" ? this.things.picture(own.file)?.failed : undefined, {
      choose: () => this.host({ type: "choosePart", part }),
      set: (to) => this.setPart(part, to),
      change: (what, to) => this.placePart(part, what, to),
    });
    this.tellPart = tell;
    return box;
  }
  /** The picked picture follows the pointer. Each drag is one step of Undo. */
  private dragPart(e: PointerEvent): void {
    const part = this.onPart, own = part && this.mine[part], { canvas } = this.menuView;
    if (!part || own?.kind !== "picture" || e.button) return;
    const k = 3840 / canvas.getBoundingClientRect().width, what = `drag${++this.drags}`, { clientX, clientY } = e;
    const move = (m: PointerEvent) => this.placePart(part, what, { x: inLimits("x", own.x + (m.clientX - clientX) * k), y: inLimits("y", own.y + (m.clientY - clientY) * k) });
    const stop = () => {
      canvas.removeEventListener("pointermove", move);
      for (const n of ["pointerup", "pointercancel"] as const) canvas.removeEventListener(n, stop);
    };
    canvas.setPointerCapture(e.pointerId);
    canvas.addEventListener("pointermove", move);
    for (const n of ["pointerup", "pointercancel"] as const) canvas.addEventListener(n, stop);
  }

  private menuForm(): HTMLElement {
    const m = this.mine.menu, box = el("div", "startform"), choose = () => this.host({ type: "chooseMenu" });
    box.append(el("h2", "", "Menu Video"));
    if (!m) {
      box.append(
        el("p", "", "The game shows the loading screen of the player's newest save behind its main menu. Choose a video to loop there in its place."),
        button("Choose Video...", "An MP4, or a Bink video (.bk2). An MP4 can be dropped on this page too", choose, "main"),
      );
      return box;
    }
    const strength = el("input"), says = el("span", "", `Strength ${Math.round(m.strength * 100)}%`), label = el("label");
    Object.assign(strength, { type: "range", min: "10", max: "100", step: "5" });
    strength.value = String(Math.round(m.strength * 100));
    strength.addEventListener("input", () => {
      says.textContent = `Strength ${strength.value}%`;
      this.setMenu("strength", (x) => ({ ...x, strength: Number(strength.value) / 100 }));
    });
    label.title = "How bright it is. The game's own menu video is at 70%";
    label.append(says, strength);
    box.append(el("p", "", `${m.name}: ${m.mp4 ? "an MP4" : "a Bink video"}, ${secs(m.length)}, ${m.w} x ${m.h}. It plays over and over, without sound.`), ...(m.mp4 ? (this.troubles.has(m.id) ? [el("p", "warn", `This video ${this.troubles.get(m.id)!}.`)] : []) : [el("p", "dim", "This page cannot play Bink, so the preview shows only the menu.")]), label);
    if (Math.abs(m.w / m.h - 16 / 9) > 0.01) {
      const size = el("div", "starttools");
      const pick = (words: string, tip: string, fit: boolean) => {
        const b = button(words, tip, () => {
          this.setMenu("size", ({ fit: _, ...x }) => (fit ? { ...x, fit: true } : x));
          this.drawSide();
        }, !!m.fit === fit ? "on" : "");
        b.setAttribute("aria-pressed", String(!!m.fit === fit));
        return b;
      };
      size.append(pick("Fill", "Fill the screen. What does not fit is cut off", false), pick("Fit", "Show all of it, with black beside it", true));
      box.append(size);
    }
    const tools = el("div", "starttools");
    tools.append(button("Choose Another...", "Another video in its place", choose), button("Remove", "Back to the game's own (Delete in the list)", () => this.removeMenu()));
    box.append(...this.radPart(m), tools, el("p", "dim", "Players need redscript, as most mods do. No game file is replaced for it."));
    return box;
  }

  /** What an MP4 needs to get into the game. */
  private radPart(r: Pick<StartupMenu, "mp4">): HTMLElement[] {
    if (!r.mp4) return [];
    if (this.rad) return [el("p", "dim", "Apply makes the game's Bink video from it, with your RAD Video Tools.")];
    return [
      el("p", "", "The game plays Bink videos. RAD Video Tools make one from your MP4, but they are not on this PC."),
      button("Get RAD Video Tools", "Open their download page. They are free for a mod. Once they are installed, Apply uses them by itself", () => this.host({ type: "getRad" })),
    ];
  }

  /** What every row of one's own can do, under its settings. */
  private tools(r: StartupRow): HTMLElement[] {
    const at = this.rows.findIndex((x) => keyOf(x) === keyOf(r)), trailer = this.rows.findIndex((x) => x.kind === "game" && x.part === "trailer"), tools = el("div", "starttools");
    tools.append(
      button("Up", "One place earlier in the list (Alt+Up there)", () => this.nudge(keyOf(r), -1)),
      button("Down", "One place later in the list (Alt+Down there)", () => this.nudge(keyOf(r), 1)),
      button("Remove", "Take it out of the list", () => this.remove(r)),
    );
    return [...(at > trailer ? [el("p", "dim", "Under Trailer it plays only when the game would play its trailer, which may not be at every start. Put it above to be sure.")] : []), tools];
  }

  private drawStage(): void {
    if (!this.playing && this.onMenu) {
      this.showMenu();
      this.still = -1;
    } else if (!this.playing) {
      const r = this.picked;
      // A still in the middle, where everything is there.
      this.show(r, r.kind === "game" ? 0 : lengthOf(r) / 2);
      this.still = this.rows.filter(plays).findIndex((x) => keyOf(x) === keyOf(r));
    }
    const list = this.rows.filter(plays), all = list.reduce((n, r) => n + lengthOf(r), 0) || 1;
    this.strip.replaceChildren(
      ...list.map((r, i) => {
        const b = button(labelOf(r), `${labelOf(r)}, ${secs(lengthOf(r))}`, () => this.pick(keyOf(r)), i === this.still ? "on" : "");
        b.style.flexGrow = String(lengthOf(r) / all);
        return b;
      }),
    );
  }

  private showMenu(): void {
    const m = this.mine.menu, film = m && this.film(m), part = this.onPart;
    for (const v of this.screen.querySelectorAll("video")) v.pause(), v.remove();
    this.picture.canvas.hidden = true;
    this.menuView.show(this.mine, film);
    this.menuView.canvas.classList.toggle("moves", !!part && this.mine[part]?.kind === "picture");
    this.said.hidden = this.menuView.ready;
    this.said.replaceChildren(el("div", "dim", this.menuView.trouble ?? "Reading the game's menu"));
  }

  private show(r: StartupRow, t: number): void {
    const card = r.kind === "card", film = r.kind === "video" ? this.film(r) : undefined;
    this.menuView.hide();
    this.picture.canvas.hidden = !card;
    this.said.hidden = card || !!film;
    for (const v of this.screen.querySelectorAll("video")) if (v !== film) v.pause(), v.remove();
    if (film) {
      if (!film.isConnected) this.screen.append(film);
      if (!this.playing) film.pause();
      // While it plays it keeps its own time.
      if (!this.playing || film.paused) film.currentTime = Math.min(t, Math.max(0, film.duration - 0.05) || 0);
      if (this.playing && film.paused) void film.play().catch(() => undefined);
      return;
    }
    if (card) return this.picture.draw(r.card, Card, Math.max(320, this.stage.clientWidth) * Math.min(devicePixelRatio, 2), t);
    const name = el("div", "startsaidname", labelOf(r));
    this.said.replaceChildren(name, el("div", "dim", r.kind === "game" ? `The game's own video, about ${lengthOf(r)} s` : this.troubles.has(r.id) ? `This video ${this.troubles.get(r.id)!}` : `Your video, ${secs(r.length)}`));
  }

  private play(): void {
    if (this.playing) return this.stop(true);
    const list = this.rows.filter(plays), all = list.reduce((n, r) => n + lengthOf(r), 0);
    if (!all) return;
    this.songPart.stop();
    this.playButton.textContent = "Stop";
    this.playing = { from: 0, frame: 0 };
    this.draw();
    const from = performance.now();
    let last = -1;
    const tick = () => {
      let t = (performance.now() - from) / 1000, i = 0;
      if (t >= all) return this.stop(true);
      while (t >= lengthOf(list[i]!)) t -= lengthOf(list[i++]!);
      if (list[i]!.kind === "card" || i !== last) this.show(list[i]!, t);
      if (i !== last) {
        this.still = i;
        this.drawStage();
      }
      last = i;
      this.playing = { from, frame: requestAnimationFrame(tick) };
    };
    this.playing = { from, frame: 0 };
    tick();
  }
  private stop(draw = false): void {
    if (!this.playing) return;
    cancelAnimationFrame(this.playing.frame);
    this.playing = undefined;
    this.playButton.textContent = "Play";
    if (draw) this.draw();
  }
}

/** The game's main menu over the modder's video, which plays while it is in sight. */
class MenuView {
  readonly canvas = el("canvas");
  private readonly painter = new AdPainter(this.canvas);
  private data: AdFile | undefined;
  private asked = false;
  private scene: AdScene | undefined;
  private film: HTMLVideoElement | undefined;
  private frame = 0;
  trouble: string | undefined;
  /** The modder's own pictures that the painter has. */
  private readonly has = new Map<string, ImageBitmap>();

  constructor(
    private readonly stage: HTMLElement,
    private readonly things: OwnThings,
    private readonly ask: () => void,
  ) {
    this.canvas.hidden = true;
    new ResizeObserver(() => this.canvas.hidden || this.draw()).observe(stage);
  }
  get ready(): boolean {
    return !!this.data;
  }

  async take(m: Extract<ToPage, { type: "menu" }>): Promise<void> {
    if (!m.data) return void (this.trouble = "The game's menu could not be read. REDcode's output says why.");
    const lost = (what: string) => (e: unknown) => vscode.postMessage({ type: "log", text: `${what}: ${String(e)}` }), { data } = m;
    for (const f of m.fonts) void loadFont(f.key, f.url, lost(`font ${f.key}`));
    const images = await gamePictures(m.textures, (i, e) => lost(data.textures[i]!)(e));
    await Promise.all(m.fonts.map((f) => fonts.get(f.key)));
    images.forEach((image, i) => {
      if (image) this.painter.take(data, i, image);
      image?.close();
    });
    this.data = data;
  }

  show(mine: MenuParts, film: HTMLVideoElement | undefined): void {
    if (!this.asked) this.ask();
    this.asked = true;
    if (!this.data) return;
    for (const p of [mine.panel, mine.logo]) {
      const image = p?.kind === "picture" ? this.things.picture(p.file)?.image : undefined;
      if (p?.kind !== "picture" || !image || this.has.get(p.file) === image) continue;
      this.painter.take({ parts: { [ownPart(p.file)]: { texture: 0, x: 0, y: 0, w: image.width, h: image.height } } }, 0, image);
      this.has.set(p.file, image);
    }
    this.scene = new AdScene(menuPicture(this.data, mine), MenuItem);
    if (this.film !== film) this.film?.pause();
    this.film = film;
    this.canvas.hidden = false;
    if (film) {
      film.loop = true;
      if (film.paused) void film.play().catch(() => undefined);
      if (!this.frame) this.tick();
    }
    this.draw();
  }
  hide(): void {
    this.canvas.hidden = true;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (!this.film) return;
    this.film.pause();
    this.film.loop = false;
    this.film = undefined;
  }
  private readonly tick = (): void => {
    this.frame = requestAnimationFrame(this.tick);
    this.draw();
  };
  private draw(): void {
    if (!this.scene) return;
    const w = Math.round(Math.max(320, Math.min(this.stage.clientWidth, (this.stage.clientHeight * 16) / 9)) * Math.min(devicePixelRatio, 2)), h = Math.round((w * 9) / 16);
    if (this.canvas.width !== w || this.canvas.height !== h) Object.assign(this.canvas, { width: w, height: h });
    this.painter.film(MenuVideoName, this.film && this.film.readyState >= 2 ? this.film : Nothing);
    this.painter.draw(this.scene, 0);
  }
}
const Nothing = el("canvas");
[Nothing.width, Nothing.height] = [8, 8];

let page: Page | undefined, shown = "";
const say = (words: string, more?: HTMLElement) => {
  page?.close();
  page = undefined;
  shown = "";
  bar.replaceChildren(el("span", "name", "Startup Editor"));
  const box = el("div", "startnote", words);
  if (more) box.append(more);
  root.replaceChildren(box);
};

window.addEventListener("message", (e: MessageEvent<ToPage>) => {
  const m = e.data;
  if (m.type === "none") say("The Startup Editor keeps its list in a project. Open the folder of one, or make a new one.", button("New Project...", "Make a WolvenKit project in a folder", () => vscode.postMessage({ type: "newProject" }), "main"));
  else if (m.type === "error") say(m.text);
  else if (m.type === "added") page?.added(m.row);
  else if (m.type === "menuVideo") page?.menuChosen(m.menu);
  else if (m.type === "menuSong") page?.songChosen(m.song);
  else if (m.type === "partPicture") page?.partChosen(m);
  else if (m.type === "songFile") void page?.takeSong(m.id, m.url).catch((e: unknown) => vscode.postMessage({ type: "log", text: String(e) }));
  else if (m.type === "menu") page?.takeMenu(m);
  else if (m.type === "busy") page?.setBusy(m.on);
  else if (m.type === "ownVideo") void page?.takeVideo(m.id, m.url).catch((e: unknown) => vscode.postMessage({ type: "log", text: String(e) }));
  else if (m.type === "ownPicture" || m.type === "noPicture" || m.type === "fonts" || m.type === "chosen") page?.take(m);
  else if (m.type === "setup") {
    if (page && shown === m.project) return page.told(m.applied, m.made, !!m.updated, m.rad);
    page?.close();
    page = new Page(m.project, m.rows, m.mine, m.applied, m.made, !!m.updated, m.rad);
    shown = m.project;
  }
});
// Rows of the list are dragged too: only files are taken here.
document.addEventListener("dragover", (e) => {
  if (page && e.dataTransfer?.types.includes("Files")) e.preventDefault();
});
document.addEventListener("drop", (e) => {
  const files = [...(e.dataTransfer?.files ?? [])];
  if (!page || !files.length) return;
  e.preventDefault();
  void page.drop(files);
});
enterLeaves();
vscode.postMessage({ type: "ready" });
