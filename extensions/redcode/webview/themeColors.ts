// The Theme Editor's colors (docs/design/theme-editor.md, TH2): six main ones and the game's whole list on the left, the
// game's menu and HUD in the middle, drawn from its own files (webview/adDraw.ts), and the picked color on the right.

import { contrast, type Rgb } from "../src/oklab";
import { colorName, ColorSets, colorsOfPicture, GroupOrder, groupOf, hardToRead, leaderOf, mainNow, Mains, MaxGlow, GamesOwn, MaxVersions, noColors, paintList, sameColors, split, type MainKey, type Paint, type ThemeColors, type ThemeTrying, type ThemeVersion } from "../src/themeColors";
import { followed, gameMains, markedLead, pixelShift, shiftTable } from "../src/themeRecolor";
import { isMapColor } from "../src/themeMap";
import { fontKey } from "../src/adTypes";
import { BackdropFilm } from "../src/themeScreens";
import type { ThemeArt, ToPage } from "../src/themeTypes";
import type { InkDrawable } from "../src/inkLayout";
import { AdScene, type AdPainter } from "./adDraw";
import { fonts, gamePictures, loadFont } from "./adOwn";
import { button } from "./bbKit";
import { isHeld } from "./held";
import { hexField, hexOf, rgbOf, slider } from "./themeKit";
import { ThemePainter, type ShownFonts } from "./themePainter";
import { el } from "./viewerKit";

const Screens = [
  { id: "menu", label: "Menu", tip: "The menu that Escape opens, with a notice" },
  { id: "hud", label: "HUD", tip: "Health, map, quest and ammo while you play" },
  { id: "inventory", label: "Inventory", tip: "What V wears and carries, over the menu background" },
  { id: "cyberware", label: "Cyberware", tip: "V's implants, the capacity and the armor, over the menu background" },
  { id: "character", label: "Character", tip: "The attributes and the points to give, over the menu background" },
  { id: "map", label: "Map", tip: "The world map with its filters and pins, and a city of ours in the colors of the game's" },
] as const;
type ScreenId = (typeof Screens)[number]["id"];
export const screenOf = (id: string | undefined): ScreenId => Screens.find((s) => s.id === id)?.id ?? "menu";
/** The pause screens lie over the menu background. */
const overBackdrop = (id: ScreenId): boolean => id !== "menu" && id !== "hud" && id !== "map";

/** One of the game's screens in the theme's colors. */
class ThemeScene extends AdScene {
  colors: ReadonlyMap<string, Rgb> = new Map();
  /** The color of a piece that has it from a file of its own. */
  own: (value: Rgb) => Rgb = (v) => v;
  /** What was drawn last, the lowest first. */
  pieces: InkDrawable[] = [];
  protected override readonly layout = { panels: true } as const;
  override at(t: number, painter: AdPainter): InkDrawable[] {
    this.pieces = super.at(t, painter);
    for (const d of this.pieces) {
      if (d.text && painter instanceof ThemePainter) d.text.size *= painter.sizeOf(fontKey(d.text.family ?? "", d.text.weight ?? ""));
      const name = d.bind?.tintColor ?? "", c = this.colors.get(name);
      if (c && isMapColor(name)) d.tint = [...split(c).color, d.tint[3]];
      else if (c) d.tint = [...c, d.tint[3]];
      else if (markedLead(d.bind?.tintColor)) d.tint = [...this.own([d.tint[0], d.tint[1], d.tint[2]]), d.tint[3]];
    }
    return this.pieces;
  }
}

/** What the host read of the game. It outlives the page's project. */
export class GameArt {
  readonly canvas = el("canvas");
  private painter: ThemePainter | undefined;
  /** The main colors the red pictures are shown in. */
  private shifted = "{}";
  private data: ThemeArt | undefined;
  private readonly scenes = new Map<ScreenId, ThemeScene>();
  /** Why there is nothing to show. */
  trouble: string | undefined;

  get colors(): ThemeArt["colors"] {
    return this.data?.colors ?? [];
  }
  async take(m: Extract<ToPage, { type: "art" }>, log: (text: string) => void): Promise<void> {
    if (!m.data) return void (this.trouble = "The game's colors could not be read. REDcode's output says why.");
    const { data } = m, lost = (what: string) => (e: unknown) => log(`${what}: ${String(e)}`);
    try {
      this.painter ??= new ThemePainter(this.canvas);
      this.painter.shift(undefined);
      this.shifted = "{}";
    } catch (e) {
      return void (this.trouble = e instanceof Error ? e.message : String(e));
    }
    for (const f of m.fonts) void loadFont(f.key, f.url, lost(`font ${f.key}`));
    const images = await gamePictures(m.textures, (i, e) => lost(data.textures[i]!)(e));
    await Promise.all(m.fonts.map((f) => fonts.get(f.key)));
    images.forEach((image, i) => {
      if (image) this.painter!.take(data, i, image);
      image?.close();
    });
    this.data = data;
    this.scenes.clear();
    this.trouble = undefined;
  }
  /** `backdrop` paints the menu background, for the screens that lie over it. */
  draw(id: ScreenId, theme: ThemeColors, colors: ReadonlyMap<string, Rgb>, fonts: ShownFonts, width: number, backdrop: () => HTMLCanvasElement): ThemeScene | undefined {
    if (!this.data || !this.painter) return undefined;
    let scene = this.scenes.get(id);
    if (!scene) this.scenes.set(id, (scene = new ThemeScene(this.data, id)));
    const height = Math.round((width * 9) / 16);
    if (this.canvas.width !== width || this.canvas.height !== height) Object.assign(this.canvas, { width, height });
    const mains = gameMains(this.data.colors), key = JSON.stringify(theme.main);
    if (key !== this.shifted) {
      const shift = pixelShift(mains, theme);
      this.painter.shift(shift && shiftTable(shift, 17));
      this.shifted = key;
    }
    this.painter.use(fonts);
    scene.colors = colors;
    scene.own = (v) => followed(v, mains, theme);
    if (overBackdrop(id)) this.painter.film(BackdropFilm, backdrop());
    this.painter.draw(scene, 0);
    return scene;
  }
}

export interface ColorsHost {
  readonly art: GameArt;
  readonly colors: ThemeColors;
  /** The theme's fonts, or none for the game's own. */
  fonts(before: boolean): ShownFonts;
  /** The theme's menu background, or the game's own, painted when it has changed. */
  backdrop(before: boolean): HTMLCanvasElement;
  /** One change; `kind` starting with "slide:" joins the one before it, until `settled`. */
  change(kind: string, make: (c: ThemeColors) => ThemeColors, all?: boolean): void;
  settled(): void;
  fromPicture(): void;
  readonly versions: readonly ThemeVersion[];
  /** What the game has of them, while Try in Game is on. */
  readonly trying: ThemeTrying | undefined;
  readonly busy: boolean;
  changeVersions(make: (v: ThemeVersion[]) => ThemeVersion[]): void;
  tryInGame(on: boolean): void;
  /** Switches the running game, while Try in Game is on. */
  show(id: string): void;
  keep(screen: string): void;
}

/** No piece is harder to click than one this high and wide, of the screen's 3840 by 2160. */
const Thin = 24;

export class ColorsPart {
  readonly left = el("div", "themeparts");
  readonly stage = el("div", "themepreview");
  readonly side = el("div", "themeform");
  readonly note = el("p", "dim themenote");
  private readonly mains = el("div", "thememains");
  private readonly list = el("div", "themelist");
  private readonly screens = el("div", "themescreens");
  private readonly marks = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  private readonly frame = el("div", "themescreen");
  private readonly filter = el("input", "animfilter");
  /** A color of the list, or one of the six. */
  private readonly rows = el("div", "themeversions");
  private readonly keepButton = button("Keep", "", () => this.keepVersion());
  private readonly updateButton = button("Update", "", () => this.updateVersion());
  private readonly tryButton = button("", "", () => this.host.tryInGame(!this.host.trying));
  private readonly toldLine = el("p", "dim themetold");
  /** The version the colors were taken from last, which Update changes. */
  private from: string | undefined;
  private picked: { name?: string; main?: MainKey } = { main: "main" };
  private pieces: InkDrawable[] = [];
  private asked = 0;
  private hiding = 0;
  before = false;
  /** What a click on a text does while the fonts are open, in place of picking a color. */
  onText: ((family: string | undefined) => void) | undefined;

  constructor(
    private readonly host: ColorsHost,
    private screen: ScreenId,
  ) {
    const starts = el("div", "themeswatches"), box = el("div", "bonefilterbox"), clear = button("×", "Clear the filter", () => this.refilter(""), "bonefilterclear");
    starts.append(
      ...[{ id: "game", name: "Game's Own", colors: noColors() }, ...ColorSets].map((s) => {
        const b = button("", s.id === "game" ? "The game's own colors, all of them" : `${s.name}: six main colors, and the rest follow`, () => {
          this.from = undefined;
          this.host.change("ready", () => structuredClone(s.colors), true);
          if (s.id === "game") this.host.show(GamesOwn);
        }, "themeswatch"), six = el("span", "themesix");
        six.dataset.set = s.id;
        six.append(...Mains.map(() => el("i")));
        b.append(six, el("span", "", s.name));
        return b;
      }),
    );
    this.filter.type = "text";
    this.filter.placeholder = "Filter";
    this.filter.setAttribute("aria-label", "Filter the colors by name");
    this.filter.addEventListener("input", () => this.refilter(this.filter.value));
    clear.hidden = true;
    const tools = el("div", "themetools");
    tools.append(this.keepButton, this.updateButton, ...(isHeld("tryInGame") && !this.host.trying ? [] : [this.tryButton]));
    this.toldLine.setAttribute("aria-live", "polite");
    box.append(this.filter, clear);
    this.left.append(el("h2", "", "Main colors"), this.mains, el("h2", "", "Start from"), starts, button("From a Picture...", "Takes six colors out of a picture of yours. The picture does not go into the project", () => this.host.fromPicture()), el("h2", "", "Versions"), this.rows, tools, this.toldLine, el("h2", "", "All colors"), box, this.list);
    this.marks.classList.add("thememarks");
    this.frame.append(this.host.art.canvas, this.marks);
    const room = el("div", "themestage");
    room.append(this.frame);
    this.stage.append(this.screens, room, this.note);
    this.frame.addEventListener("click", (e) => this.pickAt(e));
    new ResizeObserver(() => this.paint()).observe(this.frame);
    this.drawScreens();
  }

  private shownScreen(id: ScreenId): void {
    this.screen = id;
    this.host.keep(id);
    this.drawScreens();
    this.paint();
  }
  private drawScreens(): void {
    this.screens.replaceChildren(
      ...Screens.map((s) => {
        const b = button(s.label, s.tip, () => this.shownScreen(s.id), s.id === this.screen ? "on" : "");
        b.setAttribute("aria-pressed", String(s.id === this.screen));
        return b;
      }),
    );
  }

  /** The game's art has come, or the theme has changed as a whole. */
  drawAll(): void {
    for (const six of this.left.querySelectorAll<HTMLElement>(".themesix[data-set]")) {
      this.fillSix(six, ColorSets.find((s) => s.id === six.dataset.set)?.colors ?? noColors());
    }
    this.drawVersions();
    this.drawLists();
    this.drawSide();
    this.paint();
  }
  /** After a step of a drag: the side keeps its boxes. */
  drawQuick(): void {
    this.markVersions();
    this.recolor();
    this.paint();
  }

  private fillSix(six: HTMLElement, c: ThemeColors): void {
    [...six.children].forEach((i, k) => {
      const p = mainNow(this.host.art.colors, c, Mains[k]!.key);
      (i as HTMLElement).style.background = p ? hexOf(p.color) : "none";
    });
  }

  // ---- versions ----

  private keepVersion(): void {
    const all = this.host.versions;
    let n = 1;
    while (all.some((v) => v.id === `v${n}`)) n++;
    this.from = `v${n}`;
    this.host.changeVersions((v) => [...v, { id: `v${n}`, name: `Version ${n}`, colors: structuredClone(this.host.colors) }]);
  }
  private updateVersion(): void {
    this.host.changeVersions((all) => all.map((v) => (v.id === this.from ? { ...v, colors: structuredClone(this.host.colors) } : v)));
  }
  /** What became of the last click, from the host. */
  told(text: string, warn: boolean): void {
    this.toldLine.textContent = text;
    this.toldLine.classList.toggle("warn", warn);
  }
  drawVersions(): void {
    const { versions, trying } = this.host;
    if (!trying) this.told("", false);
    this.rows.replaceChildren(
      ...versions.map((v) => {
        const row = el("div", "themeversion"), six = el("span", "themesix"), name = el("input"), use = button("", "", () => {
          this.from = v.id;
          this.host.change("ready", () => structuredClone(v.colors), true);
          this.host.show(v.id);
          this.markVersions();
        });
        row.dataset.version = v.id;
        six.append(...Mains.map(() => el("i")));
        this.fillSix(six, v.colors);
        use.append(six);
        name.type = "text";
        name.value = v.name;
        name.maxLength = 40;
        name.title = "The version's name";
        name.setAttribute("aria-label", "The version's name");
        name.addEventListener("change", () => this.host.changeVersions((all) => all.map((o) => (o.id === v.id ? { ...o, name: name.value } : o))));
        // Another try, and a start of the game, bring it there.
        const has = trying?.versions.find((t) => t.id === v.id), late = !!trying && !(has && sameColors(has.colors, v.colors));
        use.title = late ? `Use ${v.name} here. The game does not have it like this yet: click Apply, then Pack and Install, and start the game again` : trying ? `Use ${v.name}, here and in the running game` : `Use ${v.name}`;
        use.setAttribute("aria-label", use.title);
        const mark = el("span", "themelate", late ? "!" : "");
        mark.title = late ? use.title : "";
        row.append(use, name, mark, button("×", `Delete ${v.name}`, () => this.host.changeVersions((all) => all.filter((o) => o.id !== v.id)), "themeless"));
        return row;
      }),
    );
    this.tryButton.textContent = trying ? "Stop Trying" : "Try in Game";
    this.markVersions();
  }
  /** Which version the colors are, if any, and what the buttons can do. */
  private markVersions(): void {
    const { versions, colors, trying, busy } = this.host, now = versions.find((v) => sameColors(v.colors, colors)), last = versions.find((v) => v.id === this.from);
    for (const row of this.rows.children) row.classList.toggle("on", (row as HTMLElement).dataset.version === now?.id);
    this.keepButton.disabled = !!now || versions.length >= MaxVersions;
    this.keepButton.title = now ? `These colors are ${now.name} already` : versions.length >= MaxVersions ? `${MaxVersions} versions are the most. Delete one first` : "Keep the colors as they are now, to come back to them and to compare";
    this.updateButton.disabled = !last || !!now;
    this.updateButton.title = last ? `Give ${last.name} the colors as they are now` : "Click a version and change its colors first";
    this.tryButton.disabled = busy || (!trying && !versions.length);
    this.tryButton.title = trying ? "Take the versions out of the project again" : versions.length ? "Put the versions into the game and switch between them while it runs. Needs REDnode" : "Keep a version first";
  }

  paint(): void {
    if (this.asked) return;
    this.asked = requestAnimationFrame(() => {
      this.asked = 0;
      if (!this.stage.isConnected) return;
      const { art } = this.host, theme = this.before ? noColors() : this.host.colors, now = paintList(art.colors, theme);
      const width = Math.round(Math.max(320, this.frame.clientWidth) * Math.min(devicePixelRatio, 2)), scene = art.draw(this.screen, theme, now, this.host.fonts(this.before), width, () => this.host.backdrop(this.before));
      this.pieces = scene?.pieces ?? [];
      const hard = this.before || this.onText ? undefined : hardToRead(now), piece = this.onText ? "text to pick its font" : "piece to pick its color";
      this.frame.title = `Click a ${piece}`;
      this.note.textContent = !scene ? (art.trouble ?? "Reading the game's colors and screens. The first time takes a moment.") : this.before ? "The game's own." : (hard ?? `Click a ${piece}. The game's own screens, with a moment of play put into them.`);
      this.note.classList.toggle("warn", !!scene && !!hard);
    });
  }

  // ---- picking ----

  private uses(d: InkDrawable, what: { name?: string; main?: MainKey }): boolean {
    const n = d.bind?.tintColor;
    return !!n && (what.name ? n === what.name : (markedLead(n) ?? leaderOf(n)) === what.main);
  }
  private pickAt(e: MouseEvent): void {
    const r = this.frame.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 3840, y = ((e.clientY - r.top) / r.height) * 2160;
    let best: { d: InkDrawable; size: number } | undefined;
    for (const d of this.pieces) {
      if ((this.onText ? !d.text : !d.bind?.tintColor) || d.opacity * d.around < 0.03) continue;
      const [a, b, c, e2, tx, ty] = d.m, det = a * e2 - b * c;
      if (!det) continue;
      const px = (e2 * (x - tx) - c * (y - ty)) / det, py = (a * (y - ty) - b * (x - tx)) / det, size = Math.abs(det) * d.w * d.h;
      // A thin line or bar can be hit a little beside it.
      const beside = (long: number, k: number) => Math.max(0, (Thin / k - long) / 2), bx = beside(d.w, Math.hypot(a, b)), by = beside(d.h, Math.hypot(c, e2));
      // The smallest piece there: a menu's shadow lies under all of it.
      if (px >= -bx && py >= -by && px <= d.w + bx && py <= d.h + by && (!best || size <= best.size)) best = { d, size };
    }
    if (this.onText) return void (best && this.onText(best.d.text!.family));
    const name = best?.d.bind?.tintColor, main = markedLead(name);
    if (name) this.pick(main ? { main } : { name });
  }
  private pick(what: { name?: string; main?: MainKey }): void {
    this.picked = what;
    this.host.settled();
    this.drawLists();
    this.drawSide();
    this.left.querySelector(".on[data-pick]")?.scrollIntoView({ block: "nearest" });
    this.mark(what, true);
  }
  /** Shows for a moment which pieces take a color. */
  private mark(what: { name?: string; main?: MainKey } | undefined, brief = false): void {
    clearTimeout(this.hiding);
    this.marks.setAttribute("viewBox", "0 0 3840 2160");
    this.marks.replaceChildren(
      ...(what ? this.pieces.filter((d) => this.uses(d, what) && d.opacity * d.around >= 0.03) : []).map((d) => {
        const p = document.createElementNS("http://www.w3.org/2000/svg", "polygon"), at = (x: number, y: number) => `${d.m[0] * x + d.m[2] * y + d.m[4]},${d.m[1] * x + d.m[3] * y + d.m[5]}`;
        p.setAttribute("points", [at(0, 0), at(d.w, 0), at(d.w, d.h), at(0, d.h)].join(" "));
        return p;
      }),
    );
    if (what && brief) this.hiding = window.setTimeout(() => this.mark(undefined), 1400);
  }

  // ---- the lists ----

  private refilter(words: string): void {
    if (this.filter.value !== words) this.filter.value = words;
    this.left.querySelector<HTMLElement>(".bonefilterclear")!.hidden = !words;
    this.drawLists();
  }
  private row(what: { name?: string; main?: MainKey }, label: string, tip: string, changed: boolean): HTMLElement {
    const on = this.picked.name === what.name && this.picked.main === what.main, b = button("", tip, () => this.pick(what), `themecolor${on ? " on" : ""}`), chip = el("i", "themechip");
    b.dataset.pick = what.name ?? what.main!;
    b.setAttribute("aria-pressed", String(on));
    b.append(chip, el("span", "", label));
    if (changed) b.append(el("b", "themeset", "•"));
    b.addEventListener("pointerenter", () => this.mark(what));
    b.addEventListener("pointerleave", () => this.mark(undefined));
    return b;
  }
  private drawLists(): void {
    const { colors, art } = this.host, words = this.filter.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    this.mains.replaceChildren(...Mains.map((m) => this.row({ main: m.key }, m.label, m.tip, !!colors.main[m.key])));
    const groups = new Map<string, HTMLElement[]>();
    for (const g of art.colors) {
      const label = colorName(g.name), group = groupOf(g.name);
      if (!words.every((w) => `${label} ${g.name} ${group}`.toLowerCase().includes(w))) continue;
      groups.set(group, [...(groups.get(group) ?? []), this.row({ name: g.name }, label, `${g.name}${colors.own[g.name] ? ". Set by itself" : ""}`, !!colors.own[g.name])]);
    }
    this.list.replaceChildren(...GroupOrder.filter((g) => groups.has(g)).flatMap((g) => [el("h3", "", g), ...groups.get(g)!]), ...(art.colors.length && !groups.size ? [el("p", "dim", "The filter leaves no color.")] : []));
    this.recolor();
  }
  private recolor(): void {
    const { colors, art } = this.host, now = paintList(art.colors, colors);
    for (const b of this.left.querySelectorAll<HTMLElement>("[data-pick]")) {
      const id = b.dataset.pick!, p = id.includes(".") ? split(now.get(id) ?? [0, 0, 0]) : mainNow(art.colors, colors, id as MainKey), chip = b.querySelector<HTMLElement>(".themechip")!;
      chip.style.background = p ? hexOf(p.color) : "none";
      chip.style.boxShadow = p && p.glow > 1.02 ? `0 0 ${Math.round(3 + (p.glow - 1) * 12)}px ${hexOf(p.color)}` : "none";
    }
  }

  // ---- the picked color ----

  private drawSide(): void {
    const { colors, art } = this.host;
    if (!art.colors.length) return this.side.replaceChildren();
    const { name } = this.picked, lead = name ? leaderOf(name) : this.picked.main, out: HTMLElement[] = [];
    if (name) {
      const own = colors.own[name], value = split(paintList(art.colors, colors).get(name) ?? [0, 0, 0]);
      const put = (p: Paint) => (c: ThemeColors): ThemeColors => ({ ...c, own: { ...c.own, [name]: p } });
      out.push(el("h2", "", colorName(name)), ...this.paintBoxes(`own:${name}`, value, put));
      out.push(el("p", "dim", own ? "Set by itself." : lead ? `It follows ${Mains.find((m) => m.key === lead)!.label}. Changed here, it no longer does.` : `No main color moves it${groupOf(name) === "Others" ? "." : ", since it means something in play."}`));
      if (own) {
        const tools = el("div", "themetools");
        tools.append(
          button("Reset", lead ? "Let it follow its main color again" : "Back to the game's own color", () =>
            this.host.change("reset", (c) => ({ ...c, own: Object.fromEntries(Object.entries(c.own).filter(([k]) => k !== name)) }), true),
          ),
        );
        out.push(tools);
      }
    }
    if (lead) {
      const m = Mains.find((x) => x.key === lead)!, value = mainNow(art.colors, colors, lead);
      const put = (p: Paint) => (c: ThemeColors): ThemeColors => ({ ...c, main: { ...c.main, [lead]: p } });
      out.push(el("h2", "", name ? `${m.label}, with all that follow` : m.label), el("p", "dim", m.tip));
      if (value) out.push(...this.paintBoxes(`main:${lead}`, value, put));
      const dark = lead === "dark" ? undefined : mainNow(art.colors, colors, "dark");
      if (value && dark) out.push(el("p", "dim", `Contrast on Dark: ${contrast(value.color, dark.color).toFixed(1)} to 1. Texts want 4.5 or more.`));
      if (colors.main[lead]) {
        const tools = el("div", "themetools");
        tools.append(button("Reset", "Back to the game's own color", () => this.host.change("reset", (c) => ({ ...c, main: Object.fromEntries(Object.entries(c.main).filter(([k]) => k !== lead)) }), true)));
        out.push(tools);
      }
    }
    // The box that was in use stays in use: an arrow key on a slider ends each step with a new drawing.
    const boxes = () => [...this.side.querySelectorAll<HTMLElement>("input")], at = boxes().indexOf(document.activeElement as HTMLElement);
    this.side.replaceChildren(...out);
    if (at >= 0) boxes()[at]?.focus();
  }
  private paintBoxes(id: string, value: Paint, put: (p: Paint) => (c: ThemeColors) => ThemeColors): HTMLElement[] {
    // First: the text box reads it as it is made.
    let now = value;
    const line = el("div", "themepaint"), pick = el("input"), text = hexField(() => now.color, (color) => set({ ...now, color }, true));
    const set = (p: Paint, all = false) => {
      now = p;
      pick.value = hexOf(p.color);
      if (document.activeElement !== text) text.value = pick.value;
      this.host.change(all ? "color" : `slide:${id}`, put(p), all);
    };
    pick.type = "color";
    pick.value = hexOf(value.color);
    pick.setAttribute("aria-label", "Color");
    pick.addEventListener("input", () => set({ ...now, color: rgbOf(pick.value) }));
    pick.addEventListener("change", () => {
      this.host.settled();
      this.drawLists();
      this.drawSide();
    });
    line.append(pick, text);
    // What lies behind texts must not shine, and the map's materials cannot.
    if (id === "main:dark" || id.startsWith("own:CityMap.")) return [line];
    const glow = slider("Glow", "How much brighter than the screen's white it gets, as neon does. 100% is no glow", value.glow, [1, MaxGlow], (n) => set({ ...now, glow: n }), () => {
      this.host.settled();
      this.drawLists();
      this.drawSide();
    });
    return [line, glow];
  }

  /** Takes the colors out of a picture the host sent. */
  palette(pixels: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }): void {
    this.host.change("picture", () => colorsOfPicture(pixels), true);
  }
}
