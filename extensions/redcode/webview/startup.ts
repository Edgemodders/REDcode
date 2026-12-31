// The Startup Editor's page (docs/design/startup-editor.md, SU1): the list of what plays before the main menu, a picture of
// the picked row, and its settings. The host (src/startupView.ts) keeps the list in the project.

import { layerAt, shapeSize, type Ad, type AdLayer } from "../src/ads";
import { StartParts, startRows, type StartRow } from "../src/startup";
import type { FromPage, StartupRow, ToPage } from "../src/startupTypes";
import { el, sideSplitter } from "./viewerKit";

interface PageState {
  picked?: string;
  side?: number;
}
declare function acquireVsCodeApi(): { postMessage(m: FromPage): void; getState(): PageState | undefined; setState(s: PageState): void };
const vscode = acquireVsCodeApi();
const state: PageState = vscode.getState() ?? {};
const keep = () => vscode.setState(state);

/** Seconds, as the game has them. The logos take 12 or 15, by the graphics card and the shop. */
const GameTimes = { logos: 12, warning: 9, trailer: 57 } as const;
const MainFont = "base\\gameplay\\gui\\fonts\\raj\\raj.inkfontfamily";
const FontName = "REDcode game font";

const root = document.getElementById("startup")!;
const bar = document.getElementById("bar")!;
const keyOf = (r: StartupRow): string => (r.kind === "game" ? r.part : r.id);
const lengthOf = (r: StartupRow): number => (r.kind === "game" ? GameTimes[r.part] : r.kind === "video" ? r.length : r.card.length);
const plays = (r: StartupRow): boolean => (r.kind === "game" ? !r.skip : !r.off);
const secs = (n: number): string => `${Math.round(n * 10) / 10} s`;
const infoOf = (r: StartupRow) => (r.kind === "game" ? StartParts.find((p) => p.id === r.part)! : undefined);
const labelOf = (r: StartupRow): string => infoOf(r)?.label ?? (r as { name: string }).name;

const button = (label: string, title: string, click: () => void, cls = ""): HTMLButtonElement => {
  const b = el("button", cls, label) as HTMLButtonElement;
  b.type = "button";
  b.title = title;
  b.addEventListener("click", click);
  return b;
};

// --- a notice of the modder's own ---------------------------------------------------------------------------------

const text = (id: string, words: string, y: number, size: number, h: number): AdLayer => ({ id, name: id, kind: "text", text: words, font: MainFont, style: "Medium", size, align: "Center", color: [1, 1, 1], opacity: 1, place: { x: 512, y, w: 920, h, turn: 0 }, start: 0, end: 5, fadeIn: 0.5, fadeOut: 0.5, clips: [] });
const newCard = (heading: string, lines: string): Ad => ({ version: 1, name: heading, length: 5, loop: 0, shape: "16x9", shapes: ["16x9"], background: [0, 0, 0], light: [1, 1, 1], layers: [text("heading", heading, 200, 64, 90), text("text", lines, 330, 30, 160)] });
const wordsOf = (l: AdLayer | undefined): string => (l?.kind === "text" ? l.text : "");
const hex = (c: readonly (number | undefined)[]): string => `#${c.slice(0, 3).map((n) => Math.round(Math.max(0, Math.min(1, n ?? 0)) * 255).toString(16).padStart(2, "0")).join("")}`;
const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];

/** A card at a moment, as the game will show it. */
function paint(canvas: HTMLCanvasElement, card: Ad, t: number): void {
  const [w, h] = shapeSize("16x9"), k = canvas.width / w, g = canvas.getContext("2d")!;
  g.setTransform(k, 0, 0, k, 0, 0);
  g.globalAlpha = 1;
  g.fillStyle = hex(card.background);
  g.fillRect(0, 0, w, h);
  for (const l of [...card.layers].reverse()) {
    if (l.hidden) continue;
    const s = layerAt(card, l, "16x9", t), p = l.place;
    if (s.opacity <= 0) continue;
    g.save();
    g.globalAlpha = Math.min(1, s.opacity);
    g.translate(p.x + s.dx, p.y + s.dy);
    g.rotate(((p.turn + s.turn) * Math.PI) / 180);
    g.scale(s.scale[0], s.scale[1]);
    g.fillStyle = hex(s.color);
    if (l.kind === "text") {
      const lines = l.text.split("\n"), step = l.size * 1.2;
      g.font = `${l.size}px "${FontName}", Bahnschrift, "Segoe UI", sans-serif`;
      g.textBaseline = "middle";
      g.textAlign = l.align === "Left" ? "left" : l.align === "Right" ? "right" : "center";
      const x = l.align === "Left" ? -p.w / 2 : l.align === "Right" ? p.w / 2 : 0;
      lines.forEach((line, i) => g.fillText(line, x, (i - (lines.length - 1) / 2) * step));
    } else if (l.kind === "box") g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    g.restore();
  }
}

// --- the page -----------------------------------------------------------------------------------------------------

class Page {
  private rows: StartupRow[];
  private undo: string[] = [];
  private redo: string[] = [];
  private lastKind = "";
  private busy = false;
  private dragged: string | undefined;
  private readonly list = el("div", "startlist");
  private readonly total = el("p", "dim starttotal");
  private readonly stage = el("div", "startstage");
  private readonly canvas = el("canvas");
  private readonly said = el("div", "startsaid");
  private readonly strip = el("div", "startstrip");
  private readonly side = el("div", "meshside startside");
  private readonly status = el("span", "dim");
  private readonly playButton = button("Play", "Play the whole start from the top (Space). A video of yours shows as its name: this page cannot play Bink", () => this.play());
  private readonly applyButton = button("Apply", "Write the start into the project. Pack and install as always", () => this.host({ type: "apply" }), "main");
  private readonly backButton = button("Back to the Game's", "Take the changed start out of the project. The list stays", () => this.host({ type: "back" }));
  private playing: { from: number; frame: number } | undefined;
  private still = 0;

  constructor(
    private readonly project: string,
    rows: StartupRow[],
    private applied: boolean,
    private made: boolean,
  ) {
    this.rows = rows;
    const main = el("div", "startmain");
    this.canvas.width = 1280;
    this.canvas.height = 720;
    const screen = el("div", "startscreen");
    screen.append(this.canvas, this.said);
    this.stage.append(screen);
    main.append(this.stage, this.strip);
    const body = el("div", "meshbody startbody");
    const left = el("div", "startleft");
    const adds = el("div", "startadds");
    adds.append(
      button("Add Video...", "Add a Bink video (.bk2) of your own. RAD Video Tools make one from any video", () => this.host({ type: "addVideo" })),
      button("Add Notice", "Add a card with a heading and a few lines: your team's name, credits, a warning", () => this.addNotice()),
    );
    left.append(el("h2", "", "Plays before the main menu"), this.list, adds, this.total);
    body.append(left, main, this.side);
    root.replaceChildren(body);
    sideSplitter(body, this.side, {
      view: "startup",
      name: "Settings",
      width: state.side,
      onWidth: (w) => {
        state.side = w;
        keep();
      },
    });
    bar.replaceChildren(el("span", "name", "Startup Editor"), el("span", "meta", this.project), el("span", "spacer"), this.status, this.playButton, this.backButton, this.applyButton);
    document.addEventListener("keydown", (e) => this.key(e));
    this.draw();
  }

  private host(m: FromPage): void {
    vscode.postMessage(m);
  }

  /** The host's answer after Apply and Back. The page's own list stays: it is the newer one. */
  told(applied: boolean, made: boolean): void {
    this.applied = applied;
    this.made = made;
    this.drawBar();
  }

  setBusy(on: boolean): void {
    this.busy = on;
    this.drawBar();
  }

  added(row: StartupRow): void {
    this.change("add", () => this.insert(row));
    this.pick(keyOf(row));
  }

  redraw(): void {
    this.drawStage();
  }

  private get picked(): StartupRow {
    return this.rows.find((r) => keyOf(r) === state.picked) ?? this.rows[0]!;
  }

  private pick(key: string): void {
    this.stop();
    state.picked = key;
    keep();
    this.draw();
  }

  /** One change, kept by the host at once. Typing in one box is one step of Undo. */
  private change(kind: string, make: () => void): void {
    const before = JSON.stringify(this.rows);
    make();
    this.rows = startRows(this.rows as StartRow[]) as StartupRow[];
    if (JSON.stringify(this.rows) === before) return;
    if (!kind.startsWith("type:") || kind !== this.lastKind) this.undo.push(before);
    this.lastKind = kind;
    this.redo = [];
    this.save();
  }
  private save(): void {
    this.applied = false;
    this.host({ type: "rows", rows: this.rows });
    this.drawBar();
  }
  private step(from: string[], to: string[]): void {
    const rows = from.pop();
    if (!rows) return;
    to.push(JSON.stringify(this.rows));
    this.rows = JSON.parse(rows) as StartupRow[];
    this.lastKind = "";
    this.save();
    this.draw();
  }

  /** A new row goes under the picked one. */
  private insert(row: StartupRow): void {
    const at = this.rows.findIndex((r) => keyOf(r) === keyOf(this.picked));
    this.rows.splice(at + 1, 0, row);
  }

  private addNotice(): void {
    const taken = new Set(this.rows.map(keyOf));
    let n = 1;
    while (taken.has(n === 1 ? "notice" : `notice_${n}`)) n++;
    const id = n === 1 ? "notice" : `notice_${n}`;
    const row: StartupRow = { kind: "card", id, name: n === 1 ? "Notice" : `Notice ${n}`, card: newCard("YOUR HEADING", "A few lines of your own") };
    this.added(row);
    this.side.querySelector<HTMLInputElement>("input[type=text]")?.focus();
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
    this.change("remove", () => (this.rows = this.rows.filter((x) => keyOf(x) !== keyOf(r))));
    this.pick(keyOf(this.rows[0]!));
  }

  private key(e: KeyboardEvent): void {
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    // A slider or a tick keeps its own keys, but has nothing to undo.
    if (typing && !(mod && e.target instanceof HTMLInputElement && /^(range|checkbox|color)$/.test(e.target.type))) return;
    const own = this.picked.kind !== "game";
    if (mod && k === "z" && !e.shiftKey) this.step(this.undo, this.redo);
    else if (mod && (k === "y" || (k === "z" && e.shiftKey))) this.step(this.redo, this.undo);
    else if (e.key === " " && !(e.target instanceof HTMLButtonElement)) this.play();
    else if (e.key === "Delete" && own) this.remove(this.picked);
    else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) this.nudge(keyOf(this.picked), e.key === "ArrowUp" ? -1 : 1);
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const next = this.rows[this.rows.findIndex((r) => keyOf(r) === keyOf(this.picked)) + (e.key === "ArrowUp" ? -1 : 1)];
      if (next) this.pick(keyOf(next));
    } else return;
    // Not VS Code's too: it would undo the last typing in another box as well, and put the cursor there.
    e.stopPropagation();
    e.preventDefault();
  }

  // ---- drawing ----

  private draw(): void {
    this.drawList();
    this.drawBar();
    this.drawSide();
    this.drawStage();
  }

  private drawBar(): void {
    this.status.textContent = this.busy ? "Writing" : this.applied ? (this.made ? "In the project" : "The game's own start") : "Not applied yet";
    this.applyButton.disabled = this.busy || this.applied;
    this.backButton.disabled = this.busy || !this.made;
  }

  private drawList(): void {
    this.list.replaceChildren(
      ...this.rows.map((r) => {
        const key = keyOf(r), on = plays(r);
        const line = el("div", `startrow${key === keyOf(this.picked) ? " on" : ""}${on ? "" : " off"}${r.kind === "game" ? " game" : ""}`);
        const name = el("button", "startname", labelOf(r)) as HTMLButtonElement;
        name.title = infoOf(r)?.tip ?? (r.kind === "video" ? "A video of yours. Drag it to another place, or press Alt+Up or Alt+Down" : "A card of yours. Drag it to another place, or press Alt+Up or Alt+Down");
        name.setAttribute("aria-current", String(key === keyOf(this.picked)));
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
    const time = this.rows.filter(plays).reduce((n, r) => n + lengthOf(r), 0), saved = this.rows.reduce((n, r) => n + (r.kind === "game" && r.skip ? lengthOf(r) : 0), 0);
    this.total.textContent = `${time ? `Plays for about ${Math.round(time)} s` : "Nothing plays"} before the menu.${saved ? ` Skips about ${saved} s of the game's own.` : ""}`;
  }

  private drawSide(): void {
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
      row("Name", input(r.name, (v) => set("name", (x) => ({ ...x, name: v.slice(0, 80) }))), "Only for this list. The player does not see it");
      if (r.kind === "video") box.append(el("p", "", `A Bink video, ${secs(r.length)}. It has no sound in the game yet.`));
      else {
        const card = (what: string, make: (c: Ad) => Ad) => set(what, (x) => (x.kind === "card" ? { ...x, card: make(x.card) } : x));
        const layer = (id: string, make: (l: AdLayer) => AdLayer) => (c: Ad): Ad => ({ ...c, layers: c.layers.map((l) => (l.id === id ? make(l) : l)) });
        const words = (id: string) => (v: string) => card(id, layer(id, (l) => (l.kind === "text" ? { ...l, text: v } : l)));
        const color = (value: string, take: (v: string) => void) => {
          const i = el("input") as HTMLInputElement;
          i.type = "color";
          i.value = value;
          i.addEventListener("input", () => take(i.value));
          return i;
        };
        const heading = r.card.layers.find((l) => l.id === "heading"), lines = r.card.layers.find((l) => l.id === "text");
        row("Heading", input(wordsOf(heading), words("heading")));
        const area = el("textarea") as HTMLTextAreaElement;
        area.rows = 4;
        area.value = wordsOf(lines);
        area.addEventListener("input", () => words("text")(area.value));
        row("Text", area);
        row("Text color", color(hex(heading?.color ?? [1, 1, 1]), (v) => card("color", (c) => ({ ...c, layers: c.layers.map((l) => ({ ...l, color: rgb(v) })) }))));
        row("Background", color(hex(r.card.background), (v) => card("background", (c) => ({ ...c, background: rgb(v) }))));
        const time = el("input") as HTMLInputElement;
        time.type = "number";
        time.min = "1";
        time.max = "60";
        time.step = "0.5";
        time.value = String(r.card.length);
        time.addEventListener("input", () => {
          const n = Math.max(1, Math.min(60, Number(time.value)));
          if (time.value && Number.isFinite(n)) card("length", (c) => ({ ...c, length: n, layers: c.layers.map((l) => ({ ...l, end: n })) }));
        });
        row("Seconds", time);
      }
      const at = this.rows.findIndex((x) => keyOf(x) === keyOf(r)), trailer = this.rows.findIndex((x) => x.kind === "game" && x.part === "trailer");
      if (at > trailer) box.append(el("p", "dim", "Under Trailer it plays only when the game would play its trailer, which may not be at every start. Put it above to be sure."));
      const tools = el("div", "starttools");
      tools.append(
        button("Up", "One place earlier (Alt+Up)", () => this.nudge(keyOf(r), -1)),
        button("Down", "One place later (Alt+Down)", () => this.nudge(keyOf(r), 1)),
        button("Remove", "Take it out of the list (Delete)", () => this.remove(r)),
      );
      box.append(tools);
    }
    this.side.replaceChildren(box);
  }

  private drawStage(): void {
    if (!this.playing) {
      const r = this.picked;
      // A still in the middle, where everything is there.
      this.show(r, r.kind === "card" ? r.card.length / 2 : 0);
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

  private show(r: StartupRow, t: number): void {
    const card = r.kind === "card";
    this.canvas.hidden = !card;
    this.said.hidden = card;
    if (card) return paint(this.canvas, r.card, t);
    const name = el("div", "startsaidname", labelOf(r));
    this.said.replaceChildren(name, el("div", "dim", r.kind === "game" ? `The game's own video, about ${lengthOf(r)} s` : `Your video, ${secs(r.length)}`));
  }

  private play(): void {
    if (this.playing) return this.stop(true);
    const list = this.rows.filter(plays), all = list.reduce((n, r) => n + lengthOf(r), 0);
    if (!all) return;
    this.playButton.textContent = "Stop";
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
    if (draw) this.drawStage();
  }
}

let page: Page | undefined, shown = "";
const say = (words: string, more?: HTMLElement) => {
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
  else if (m.type === "busy") page?.setBusy(m.on);
  else if (m.type === "font")
    void new FontFace(FontName, `url("${m.url}")`)
      .load()
      .then((f) => {
        document.fonts.add(f);
        page?.redraw();
      })
      .catch((err) => vscode.postMessage({ type: "log", text: `the game's font: ${err}` }));
  else if (m.type === "setup") {
    if (page && shown === m.project) return page.told(m.applied, m.made);
    page = new Page(m.project, m.rows, m.applied, m.made);
    shown = m.project;
  }
});
vscode.postMessage({ type: "ready" });
