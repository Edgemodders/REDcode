// The Theme Editor's page (docs/design/theme-editor.md): the colors of the game's menus and HUD (TH2, webview/themeColors.ts),
// their fonts (TH3b, webview/themeFonts.ts) and the background of its pause screens (TH1), a gradient or a picture, painted by the same code that writes it for the
// game. The host (src/themeView.ts) keeps the theme in the project.

import { Backdrops, gameBackdrop, lightness, linesOf, MaxStops, paintBackdrop, type Backdrop, type Pixels, type Rgb } from "../src/backdrop";
import { cleanVersions, GamesOwn, type ThemeColors, type ThemeTrying, type ThemeVersion } from "../src/themeColors";
import type { ThemeFonts } from "../src/themeFonts";
import type { FromPage, ToPage } from "../src/themeTypes";
import { button, enterLeaves } from "./bbKit";
import { ColorsPart, GameArt, screenOf } from "./themeColors";
import { FontsPart, OwnFonts } from "./themeFonts";
import { hexField, hexOf as hex, percent, rgbOf as rgb, slider } from "./themeKit";
import { el, sideSplitter } from "./viewerKit";

const Parts = [
  { id: "colors", label: "Colors", tip: "The colors of the menus and the HUD" },
  { id: "fonts", label: "Fonts", tip: "The fonts of the menus and the HUD, and how large their text is" },
  { id: "background", label: "Background", tip: "What lies behind the pause screens: inventory, cyberware, character and the others" },
] as const;
interface PageState {
  side?: number;
  part?: (typeof Parts)[number]["id"];
  screen?: string;
}
declare function acquireVsCodeApi(): { postMessage(m: FromPage): void; getState(): PageState | undefined; setState(s: PageState): void };
const vscode = acquireVsCodeApi();
const state: PageState = vscode.getState() ?? {};

const root = document.getElementById("theme")!;
const bar = document.getElementById("bar")!;
const Width = 960;
/** Lighter than this as a whole, the menus' light text gets hard to read. The game's own is about 0.06. */
const TooLight = 0.2;

const near = (n: number, a: number, z: number): number => Math.max(a, Math.min(z, n));

/** What the host sent, kept over a change of project. */
let game: { pixels: Pixels; lines: Float32Array } | undefined;
const pictures = new Map<string, Pixels>();
const art = new GameArt();
const ownFonts = new OwnFonts();

async function pixelsOf(url: string): Promise<Pixels> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = el("canvas"), g = c.getContext("2d", { willReadFrequently: true })!;
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, c.width, c.height);
}
function draw(canvas: HTMLCanvasElement, b: Backdrop): Pixels {
  const p = paintBackdrop(b, canvas.width, canvas.height, { game: game?.pixels, lines: game?.lines, picture: b.picture && pictures.get(b.picture.file) });
  const image = canvas.getContext("2d")!.createImageData(canvas.width, canvas.height);
  image.data.set(p.data);
  canvas.getContext("2d")!.putImageData(image, 0, 0);
  return p;
}

class Page {
  private undo: string[] = [];
  private redo: string[] = [];
  private lastKind = "";
  private busy = false;
  private before = false;
  private frame = 0;
  private full = 0;
  private waiting = 0;
  private behindFor = "";
  private readonly behindCanvas = Object.assign(el("canvas"), { width: Width, height: (Width * 9) / 16 });
  private readonly kinds = el("div", "themekinds");
  private readonly swatches = el("div", "themeswatches");
  private readonly canvas = el("canvas");
  private readonly handles = el("div", "themehandles");
  private readonly note = el("p", "dim themenote");
  private readonly side = el("div", "meshside themeside");
  private readonly tabs = el("div", "themescreens");
  private readonly left = el("div", "themeleft");
  private readonly main = el("div", "thememain");
  private readonly backdropLeft = el("div", "themeparts");
  private readonly backdropStage = el("div", "themepreview");
  private readonly colors: ColorsPart;
  private readonly fonts: FontsPart;
  private readonly status = el("span", "dim");
  private readonly beforeButton = button("Before", "Hold it to see the game's own", () => undefined);
  private readonly applyButton = button("Apply", "Write the theme for the game into the project. Pack and install as always", () => this.host({ type: "apply" }), "main");
  private readonly backButton = button("Back to the Game's", "Take the theme's files out of the project. The theme stays", () => this.host({ type: "back" }));

  /** Ends **Before**. */
  letGo = (): void => undefined;

  constructor(
    private readonly project: string,
    private b: Backdrop,
    private c: ThemeColors,
    private f: ThemeFonts,
    private applied: boolean,
    private made: boolean,
    private updated: boolean,
    private v: ThemeVersion[],
    private trying: ThemeTrying | undefined,
  ) {
    const body = el("div", "meshbody themebody"), stage = el("div", "themestage"), screen = el("div", "themescreen");
    screen.append(this.canvas, this.handles);
    stage.append(screen);
    this.backdropStage.append(stage, this.note);
    this.backdropLeft.append(el("h2", "", "Menu background"), this.kinds, el("h2", "", "Start from"), this.swatches);
    // Made before the page is shown: its parts ask for the colors only when they are drawn.
    const now = () => this.c, versions = () => this.v, tried = () => this.trying, busy = () => this.busy;
    this.colors = new ColorsPart(
      {
        art,
        get colors() {
          return now();
        },
        get versions() {
          return versions();
        },
        get trying() {
          return tried();
        },
        get busy() {
          return busy();
        },
        changeVersions: (make) => this.changeVersions(make),
        tryInGame: (on) => this.host({ type: "try", on }),
        show: (id) => this.trying && (id === GamesOwn || this.trying.versions.some((v) => v.id === id)) && this.host({ type: "show", id }),
        backdrop: (before) => this.behind(before),
        fonts: (before) => ownFonts.shown(before ? {} : this.f),
        change: (kind, make, all) => this.changeColors(kind, make, all),
        settled: () => this.settled(),
        fromPicture: () => this.host({ type: "colorsFromPicture" }),
        keep: (screen) => {
          state.screen = screen;
          vscode.setState(state);
        },
      },
      screenOf(state.screen),
    );
    const fontsNow = () => this.f;
    this.fonts = new FontsPart({
      own: ownFonts,
      get fonts() {
        return fontsNow();
      },
      change: (kind, make, all) => this.changeFonts(kind, make, all),
      settled: () => this.settled(),
      choose: (id, style, installed) => this.host({ type: "chooseFonts", id, installed, ...(style ? { style } : {}) }),
    });
    body.append(this.left, this.main, this.side);
    root.replaceChildren(body);
    sideSplitter(body, this.side, {
      view: "theme",
      name: "Settings",
      width: state.side,
      onWidth: (w) => {
        state.side = w;
        vscode.setState(state);
      },
    });
    bar.replaceChildren(el("span", "name", "Theme Editor"), el("span", "meta", this.project), el("span", "spacer"), this.status, this.beforeButton, this.backButton, this.applyButton);
    const hold = (on: boolean) => {
      if (this.before === on) return;
      this.before = this.colors.before = on;
      this.paint();
      this.colors.paint();
    };
    this.beforeButton.addEventListener("pointerdown", () => hold(true));
    for (const e of ["pointerleave", "blur"]) this.beforeButton.addEventListener(e, () => hold(false));
    this.letGo = () => hold(false);
    this.beforeButton.addEventListener("keydown", (e) => (e.key === " " || e.key === "Enter") && hold(true));
    this.beforeButton.addEventListener("keyup", () => hold(false));
    this.dragPicture(screen);
    for (const w of Backdrops) {
      const s = button("", w.name, () => this.change("ready", (b) => ({ ...w.backdrop, lines: b.lines, edges: b.edges, ...(b.picture ? { picture: b.picture } : {}) }), true), "themeswatch"), c = el("canvas");
      c.width = 96;
      c.height = 54;
      draw(c, { ...w.backdrop, lines: 0 });
      s.append(c, el("span", "", w.name));
      this.swatches.append(s);
    }
    document.onkeydown = (e) => this.key(e);
    this.drawAll();
    this.wantFiles();
  }

  private host(m: FromPage): void {
    // What was dragged a moment ago goes first.
    if (m.type === "apply" || m.type === "back" || m.type === "try") this.save(true);
    vscode.postMessage(m);
  }

  told(applied: boolean, made: boolean, updated: boolean, trying: ThemeTrying | undefined): void {
    this.trying = trying;
    this.updated = updated;
    this.applied = applied && !this.waiting;
    this.made = made;
    this.drawBar();
    this.colors.drawVersions();
  }
  setBusy(on: boolean): void {
    this.busy = on;
    this.drawBar();
    this.colors.drawVersions();
  }
  shown(text: string, warn: boolean): void {
    this.colors.told(text, warn);
  }
  /** The host sent a picture or the game's own. */
  fresh(): void {
    this.behindFor = "";
    this.paint();
    this.colors.paint();
  }
  /** The background for the screens that lie over it. */
  private behind(before: boolean): HTMLCanvasElement {
    const b = before ? gameBackdrop() : this.b, key = JSON.stringify(b);
    if (key !== this.behindFor) {
      this.behindFor = key;
      draw(this.behindCanvas, b);
    }
    return this.behindCanvas;
  }
  /** The game's colors and screens have come. */
  arrived(): void {
    this.colors.drawAll();
    this.fonts.drawAll();
  }
  /** One of the theme's own fonts has come. */
  fontCame(): void {
    this.fonts.drawAll();
    this.colors.paint();
  }
  chosenFonts(m: Extract<ToPage, { type: "chosenFonts" }>): void {
    this.fonts.chosen(m.id, m.style, m.fonts);
    this.fontCame();
  }
  palette(p: Pixels): void {
    this.colors.palette(p);
  }
  chosen(picture: { file: string; name: string }): void {
    this.change("picture", (b) => ({ ...b, kind: "picture", picture: { x: 0.5, y: 0.5, scale: 1, darker: 0.5, blur: 0, ...picture } }), true);
  }
  private wantFiles(): void {
    for (const file of ownFonts.missing(this.f)) vscode.postMessage({ type: "wantFont", file });
    const p = this.b.picture;
    if (p && !pictures.has(p.file)) vscode.postMessage({ type: "wantPicture", file: p.file });
  }

  /** One change. A drag, or one slider, is one step of Undo. */
  private change(kind: string, make: (b: Backdrop) => Backdrop, all = false): void {
    const old = this.kept();
    this.b = make(this.b);
    if (!this.remember(kind, old)) return;
    if (all) this.drawAll();
    else {
      this.drawBar();
      this.drawHandles();
      this.paint(kind.startsWith("slide:"));
    }
  }
  private changeColors(kind: string, make: (c: ThemeColors) => ThemeColors, all = false): void {
    const old = this.kept(), alone = Object.keys(this.c.own).length;
    this.c = make(this.c);
    if (!this.remember(kind, old)) return;
    this.drawBar();
    // A whole new set takes the colors set by themselves with it: no surprise, when the way back is told.
    if (alone && (kind === "ready" || kind === "picture")) this.status.textContent = `${this.status.textContent}. Ctrl+Z brings back the ${alone === 1 ? "color" : `${alone} colors`} you had set by ${alone === 1 ? "itself" : "themselves"}`;
    if (all) this.colors.drawAll();
    else this.colors.drawQuick();
  }
  /** The versions are no part of what Apply writes for a player. */
  private changeVersions(make: (v: ThemeVersion[]) => ThemeVersion[]): void {
    const old = this.kept(), { applied } = this;
    this.v = cleanVersions(make(this.v));
    if (this.remember("versions", old)) this.applied = applied;
    this.drawBar();
    this.colors.drawVersions();
  }
  private changeFonts(kind: string, make: (f: ThemeFonts) => ThemeFonts, all = false): void {
    const old = this.kept();
    this.f = make(this.f);
    if (!this.remember(kind, old)) return;
    this.drawBar();
    if (all) this.fonts.drawAll();
    else this.fonts.drawQuick();
    this.colors.paint();
  }
  private kept(): string {
    return JSON.stringify([this.b, this.c, this.f, this.v]);
  }
  /** Puts a change into the one history that the parts share. */
  private remember(kind: string, old: string): boolean {
    if (this.kept() === old) return false;
    if (!kind.startsWith("slide:") || kind !== this.lastKind) this.undo.push(old);
    this.lastKind = kind;
    this.redo = [];
    this.applied = false;
    this.save();
    return true;
  }
  /** A drag ended: the next one is a step of its own. */
  private settled(): void {
    this.lastKind = "";
  }
  private save(now = false): void {
    if (now && !this.waiting) return;
    clearTimeout(this.waiting);
    const send = () => {
      this.waiting = 0;
      vscode.postMessage({ type: "theme", backdrop: this.b, colors: this.c, fonts: this.f, versions: this.v });
    };
    if (now) send();
    else this.waiting = window.setTimeout(send, 200);
  }
  private step(from: string[], to: string[]): void {
    const was = from.pop();
    if (!was) return;
    const [b, c, f, v] = JSON.parse(was) as [Backdrop, ThemeColors, ThemeFonts, ThemeVersion[]], other = JSON.stringify(b) !== JSON.stringify(this.b) ? "background" : JSON.stringify(f) !== JSON.stringify(this.f) ? "fonts" : "colors";
    const onlyVersions = other === "colors" && JSON.stringify(c) === JSON.stringify(this.c);
    to.push(this.kept());
    this.b = b;
    this.c = c;
    this.f = f;
    this.v = v;
    this.lastKind = "";
    if (!onlyVersions) this.applied = false;
    this.save();
    this.drawAll();
    this.wantFiles();
    // What Undo changed must be in sight.
    if (other !== (state.part ?? "colors")) this.open(other);
  }
  private key(e: KeyboardEvent): void {
    const t = e.target;
    if ((t instanceof HTMLInputElement && t.type !== "range" && t.type !== "color") || t instanceof HTMLSelectElement) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === "z" && !e.shiftKey) this.step(this.undo, this.redo);
    else if (mod && (k === "y" || (k === "z" && e.shiftKey))) this.step(this.redo, this.undo);
    else return;
    // Not VS Code's too: it would undo the last typing in another box as well, and put the cursor there.
    e.stopPropagation();
    e.preventDefault();
  }

  // ---- drawing ----

  private open(part: (typeof Parts)[number]["id"]): void {
    state.part = part;
    vscode.setState(state);
    this.settled();
    this.drawAll();
    this.left.scrollTop = this.side.scrollTop = 0;
  }
  private drawAll(): void {
    const part = state.part ?? "colors", screens = part === "colors" ? this.colors : part === "fonts" ? this.fonts : undefined;
    this.tabs.replaceChildren(
      ...Parts.map((p) => {
        const b = button(p.label, p.tip, () => this.open(p.id), p.id === part ? "on" : "");
        b.setAttribute("aria-pressed", String(p.id === part));
        return b;
      }),
    );
    const show = (box: HTMLElement, ...now: HTMLElement[]) => {
      if (now.some((n) => n.parentElement !== box)) box.replaceChildren(...now);
    };
    show(this.left, this.tabs, screens?.left ?? this.backdropLeft);
    show(this.main, screens ? this.colors.stage : this.backdropStage);
    this.colors.onText = part === "fonts" ? (family) => this.fonts.pickText(family) : undefined;
    if (screens) {
      show(this.side, screens.side);
      this.drawBar();
      screens.drawAll();
      return this.colors.paint();
    }
    this.drawBar();
    this.drawKinds();
    this.drawHandles();
    this.drawSide();
    this.paint();
  }
  private drawBar(): void {
    this.status.textContent = this.busy ? "Painting" : this.applied ? (this.trying ? "In the project, with the versions" : this.made ? "In the project" : "The game's own") : this.updated ? "Game updated" : "Not applied yet";
    this.status.title = this.updated && !this.applied ? "The game was updated since the last Apply. Apply makes the theme's files again from the new ones" : "";
    this.applyButton.disabled = this.busy || this.applied;
    this.backButton.disabled = this.busy || !this.made;
  }
  /** While something is dragged it is painted at half the size, and in full a moment later. */
  private paint(quick = false): void {
    clearTimeout(this.full);
    if (quick) this.full = window.setTimeout(() => this.paint(), 150);
    const width = quick ? Width / 2 : Width;
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (this.canvas.width !== width) {
        this.canvas.width = width;
        this.canvas.height = (width * 9) / 16;
      }
      const own = this.before || this.b.kind === "game", p = draw(this.canvas, own ? gameBackdrop() : this.b);
      this.handles.hidden = own;
      const missing = !own && this.b.kind === "picture" && this.b.picture && !pictures.has(this.b.picture.file);
      this.note.textContent = own
        ? game
          ? "The game's own background, behind the inventory, cyberware, character and the other pause screens."
          : "The game's own background shows once REDbridge has read it."
        : missing
          ? "The picture is being read. If it stays away, choose it again."
          : lightness(p) > TooLight
            ? "This is light. The menus' text is light too, and may be hard to read on it."
            : "Behind the inventory, cyberware, character and the other pause screens. The game darkens the edges a little more itself.";
      this.note.classList.toggle("warn", !own && !missing && lightness(p) > TooLight);
    });
  }

  private drawKinds(): void {
    const row = (kind: Backdrop["kind"], label: string, tip: string, click: () => void) => {
      const b = button(label, tip, click, this.b.kind === kind ? "on" : "");
      b.setAttribute("aria-pressed", String(this.b.kind === kind));
      return b;
    };
    this.kinds.replaceChildren(
      row("game", "Game's Own", "Leave the game's background as it is", () => this.change("kind", (b) => ({ ...b, kind: "game" }), true)),
      row("gradient", "Gradient", "Two to five colors that run into each other", () => this.change("kind", (b) => ({ ...b, kind: "gradient" }), true)),
      row("picture", "Picture", "A picture of your own", () => (this.b.picture ? this.change("kind", (b) => ({ ...b, kind: "picture" }), true) : this.host({ type: "choosePicture" }))),
    );
  }

  /** The gradient's line on the preview: its two ends, and its colors between them. */
  private drawHandles(): void {
    if (this.b.kind !== "gradient") return this.handles.replaceChildren();
    const { from, to, stops, shape } = this.b, svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    [from[0], from[1], to[0], to[1]].forEach((n, i) => line.setAttribute(["x1", "y1", "x2", "y2"][i]!, percent(n)));
    svg.append(line);
    const dot = (id: string, cls: string, x: number, y: number, title: string, move: (x: number, y: number) => void) => {
      const d = this.handles.querySelector<HTMLButtonElement>(`[data-id="${id}"]`) ?? el("button");
      if (!d.dataset.id) {
        d.type = "button";
        d.dataset.id = id;
      }
      d.className = `themedot ${cls}`;
      d.title = title;
      d.setAttribute("aria-label", title);
      d.style.left = `${x * 100}%`;
      d.style.top = `${y * 100}%`;
      d.onpointerdown = (e) => {
        d.setPointerCapture(e.pointerId);
        this.settled();
      };
      d.onpointermove = (e) => {
        if (!d.hasPointerCapture(e.pointerId)) return;
        const r = this.canvas.getBoundingClientRect();
        move((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      };
      d.onpointerup = () => this.settled();
      d.onkeydown = (e) => {
        const by = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[e.key];
        if (!by || e.ctrlKey) return;
        e.preventDefault();
        move(x + by[0]!, y + by[1]!);
      };
      return d;
    };
    const end = (which: "from" | "to") => (x: number, y: number) => this.change(`slide:${which}`, (b) => ({ ...b, [which]: [near(x, 0, 1), near(y, 0, 1)] }));
    const dx = to[0] - from[0], dy = to[1] - from[1];
    const along = (i: number) => (x: number, y: number) => {
      // Measured on the 16 by 9 frame, as the gradient is.
      const kx = dx * 16, ky = dy * 9, long = kx * kx + ky * ky;
      if (long) this.setStop(i, { at: ((x - from[0]) * 16 * kx + (y - from[1]) * 9 * ky) / long }, "at");
    };
    const dots = stops.map((s, i) => {
      const d = dot(`stop${i}`, "stop", from[0] + dx * s.at, from[1] + dy * s.at, `Color ${i + 1}. Drag it along the line`, along(i));
      d.style.background = hex(s.color);
      // On an end of the line the end is what a drag moves; the color's own slider moves it off there.
      d.classList.toggle("atend", s.at < 0.02 || s.at > 0.98);
      d.tabIndex = d.classList.contains("atend") ? -1 : 0;
      return d;
    });
    const kept = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.id : undefined;
    const now: Element[] = [svg, ...dots, dot("from", "end", from[0], from[1], shape === "round" ? "The middle. Drag it" : "Where it starts. Drag it", end("from")), dot("to", "end", to[0], to[1], shape === "round" ? "Its edge. Drag it" : "Where it ends. Drag it", end("to"))];
    // The same buttons stay in the page, or a drag would lose the one it holds.
    for (const c of [...this.handles.children]) if (!now.includes(c)) c.remove();
    this.handles.prepend(svg);
    for (const n of now.slice(1)) if (!n.isConnected) this.handles.append(n);
    if (kept && document.activeElement?.getAttribute("data-id") !== kept) this.handles.querySelector<HTMLElement>(`[data-id="${kept}"]`)?.focus();
  }

  private setStop(i: number, to: Partial<Backdrop["stops"][number]>, what: string): void {
    this.change(`slide:stop${i}:${what}`, (b) => {
      const s = b.stops[i]!, below = b.stops[i - 1]?.at ?? 0, above = b.stops[i + 1]?.at ?? 1;
      return { ...b, stops: b.stops.map((x, j) => (j === i ? { ...s, ...to, at: near(to.at ?? s.at, below, above) } : x)) };
    });
  }

  private dragPicture(screen: HTMLElement): void {
    let last: { x: number; y: number } | undefined;
    const on = () => this.b.kind === "picture" && this.b.picture;
    screen.addEventListener("pointerdown", (e) => {
      if (!on() || e.button) return;
      last = { x: e.clientX, y: e.clientY };
      screen.setPointerCapture(e.pointerId);
      this.settled();
    });
    screen.addEventListener("pointermove", (e) => {
      if (!last) return;
      const r = this.canvas.getBoundingClientRect(), x = (e.clientX - last.x) / r.width, y = (e.clientY - last.y) / r.height;
      last = { x: e.clientX, y: e.clientY };
      this.setPicture("place", (p) => ({ x: near(p.x + x, -1, 2), y: near(p.y + y, -1, 2) }));
    });
    const end = () => {
      last = undefined;
      this.settled();
    };
    screen.addEventListener("pointerup", end);
    screen.addEventListener("pointercancel", end);
    screen.addEventListener(
      "wheel",
      (e) => {
        if (!on()) return;
        e.preventDefault();
        this.setPicture("scale", (p) => ({ scale: near(p.scale * 1.0015 ** -e.deltaY, 0.1, 8) }));
        this.drawSide();
      },
      { passive: false },
    );
  }
  private setPicture(what: string, make: (p: NonNullable<Backdrop["picture"]>) => Partial<NonNullable<Backdrop["picture"]>>): void {
    this.change(`slide:picture:${what}`, (b) => (b.picture ? { ...b, picture: { ...b.picture, ...make(b.picture) } } : b));
  }

  private drawSide(): void {
    const box = el("div", "themeform"), b = this.b;
    const slide = (label: string, tip: string, value: number, max: number, take: (n: number) => void, min = 0) => slider(label, tip, value, [min, max], take, () => this.settled());
    if (b.kind === "game") {
      box.append(el("h2", "", "Game's own"), el("p", "", "Nothing changes. Pick Gradient, Picture or one under Start from."));
      return this.side.replaceChildren(box);
    }
    if (b.kind === "gradient") {
      box.append(el("h2", "", "Gradient"));
      const shapes = el("div", "themetools");
      for (const [shape, label, tip] of [["straight", "Straight", "From one end of the line to the other"], ["round", "Round", "From a middle outwards"]] as const) {
        const s = button(label, tip, () => this.change("shape", (x) => ({ ...x, shape }), true), b.shape === shape ? "on" : "");
        s.setAttribute("aria-pressed", String(b.shape === shape));
        shapes.append(s);
      }
      box.append(shapes);
      b.stops.forEach((s, i) => {
        const line = el("div", "themestop"), c = el("input");
        c.type = "color";
        c.value = hex(s.color);
        c.title = `Color ${i + 1}`;
        c.setAttribute("aria-label", `Color ${i + 1}`);
        c.addEventListener("input", () => {
          this.setStop(i, { color: rgb(c.value) }, "color");
          (c.nextElementSibling as HTMLInputElement).value = c.value;
        });
        c.addEventListener("change", () => this.settled());
        const at = el("input");
        at.type = "range";
        at.min = "0";
        at.max = "1";
        at.step = "0.01";
        at.value = String(s.at);
        at.title = "Where on the line it stands";
        at.setAttribute("aria-label", `Where color ${i + 1} stands`);
        at.addEventListener("input", () => {
          this.setStop(i, { at: Number(at.value) }, "at");
          // It stops at its neighbors.
          at.value = String(this.b.stops[i]!.at);
        });
        at.addEventListener("change", () => this.settled());
        const out = button("Remove", "Take this color out", () => this.change("stops", (x) => ({ ...x, stops: x.stops.filter((_, j) => j !== i) }), true));
        out.disabled = b.stops.length <= 2;
        line.append(c, hexField(() => this.b.stops[i]?.color ?? s.color, (color) => (this.setStop(i, { color }, "color"), (c.value = hex(color)), this.settled())), at, out);
        box.append(line);
      });
      const add = button("Add Color", "One more color, in the widest gap of the line", () => this.addStop());
      add.disabled = b.stops.length >= MaxStops;
      const tools = el("div", "themetools");
      tools.append(add, button("Turn Around", "The colors the other way round", () => this.change("stops", (x) => ({ ...x, stops: x.stops.map((s) => ({ ...s, at: 1 - s.at })).reverse() }), true)));
      box.append(tools, el("p", "dim", "Drag the line's ends and its colors on the preview. A color's slider moves it along the line."));
    } else if (b.picture) {
      const p = b.picture, name = el("p", "", p.name);
      box.append(el("h2", "", "Picture"), name);
      const tools = el("div", "themetools");
      tools.append(
        button("Choose...", "Another picture", () => this.host({ type: "choosePicture" })),
        button("Fit", "In the middle, just filling the screen", () => this.change("fit", (x) => ({ ...x, picture: { ...p, x: 0.5, y: 0.5, scale: 1 } }), true)),
      );
      box.append(
        tools,
        slide("Size", "100% just fills the screen. The mouse wheel on the preview does the same", p.scale, 4, (n) => this.setPicture("scale", () => ({ scale: n })), 0.1),
        slide("Darker", "The menus' text is light, so a dark picture reads best", p.darker, 1, (n) => this.setPicture("darker", () => ({ darker: n }))),
        slide("Blur", "Softer, so it does not fight with what lies on it", p.blur, 1, (n) => this.setPicture("blur", () => ({ blur: n }))),
        el("p", "dim", "Drag the picture on the preview to move it. Where it does not reach, or is see-through, the gradient shows."),
      );
    }
    box.append(
      el("h2", "", "Over it"),
      slide("Game's lines", "The faint lines the game's own background has, in your colors. 100% is as in the game", b.lines, 2, (n) => this.change("slide:lines", (x) => ({ ...x, lines: n }))),
      slide("Dark edges", "Darkens the edges, on top of what the game does itself", b.edges, 1, (n) => this.change("slide:edges", (x) => ({ ...x, edges: n }))),
    );
    this.side.replaceChildren(box);
  }

  private addStop(): void {
    this.change(
      "stops",
      (b) => {
        let at = 0;
        for (let i = 1; i < b.stops.length - 1; i++) if (b.stops[i + 1]!.at - b.stops[i]!.at > b.stops[at + 1]!.at - b.stops[at]!.at) at = i;
        const a = b.stops[at]!, z = b.stops[at + 1]!, middle = { at: (a.at + z.at) / 2, color: a.color.map((n, k) => (n + z.color[k]!) / 2) as Rgb };
        return { ...b, stops: [...b.stops.slice(0, at + 1), middle, ...b.stops.slice(at + 1)] };
      },
      true,
    );
  }
}

let page: Page | undefined, shown = "";
// Let go anywhere, or with the window left behind.
for (const e of ["pointerup", "pointercancel"]) window.addEventListener(e, () => page?.letGo(), true);
window.addEventListener("blur", () => page?.letGo());
const say = (words: string, more?: HTMLElement) => {
  page = undefined;
  shown = "";
  bar.replaceChildren(el("span", "name", "Theme Editor"));
  const box = el("div", "themesay", words);
  if (more) box.append(more);
  root.replaceChildren(box);
};
const failed = (what: string) => (e: unknown) => vscode.postMessage({ type: "log", text: `${what}: ${e}` });

window.addEventListener("message", (e: MessageEvent<ToPage>) => {
  const m = e.data;
  if (m.type === "none") say("The Theme Editor keeps its theme in a project. Open the folder of one, or make a new one.", button("New Project...", "Make a WolvenKit project in a folder", () => vscode.postMessage({ type: "newProject" }), "main"));
  else if (m.type === "error") say(m.text);
  else if (m.type === "chosen") page?.chosen(m.picture);
  else if (m.type === "font") void ownFonts.take(m.file, m.bytes, m.text).then(() => page?.fontCame());
  else if (m.type === "chosenFonts") void Promise.all(m.fonts.map((f) => ownFonts.take(f.file, f.bytes))).then(() => page?.chosenFonts(m));
  else if (m.type === "busy") page?.setBusy(m.on);
  else if (m.type === "shown") page?.shown(m.text, !!m.warn);
  else if (m.type === "game")
    void pixelsOf(m.url)
      .then((pixels) => {
        game = { pixels, lines: linesOf(pixels) };
        page?.fresh();
      })
      .catch(failed("the game's own background"));
  else if (m.type === "picture")
    void pixelsOf(m.url)
      .then((p) => {
        pictures.set(m.file, p);
        page?.fresh();
      })
      .catch(failed(m.file));
  else if (m.type === "palette") void pixelsOf(m.url).then((p) => page?.palette(p)).catch(failed(m.name));
  else if (m.type === "art") void art.take(m, (text) => vscode.postMessage({ type: "log", text })).then(() => page?.arrived());
  else if (m.type === "setup") {
    if (page && shown === m.project) return page.told(m.applied, m.made, !!m.updated, m.trying);
    if (shown !== m.project) ownFonts.clear();
    page = new Page(m.project, m.backdrop, m.colors, m.fonts, m.applied, m.made, !!m.updated, m.versions, m.trying);
    shown = m.project;
  }
});
enterLeaves();
vscode.postMessage({ type: "ready" });
