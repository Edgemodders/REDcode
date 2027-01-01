// The Theme Editor's fonts (docs/design/theme-editor.md, TH3b): the game's fonts on the left, the picked one with its files,
// its size and its languages on the right. The game's screens in the middle are the colors' own (webview/themeColors.ts).

import { fontKey } from "../src/adTypes";
import { readFont, type FontFile } from "../src/fontFile";
import { Families, familyFile, familyOf, fittingSize, languagesMissing, LargestSize, shareOut, SmallestSize, widthBeside, withFont, writesCyrillic, type FamilyFont, type FontId, type FontPick, type GameFamily, type ThemeFonts } from "../src/themeFonts";
import type { FontBytes } from "../src/themeTypes";
import { button } from "./bbKit";
import { percent, slider } from "./themeKit";
import type { ShownFonts } from "./themePainter";
import { el } from "./viewerKit";

/** A font of the modder's, or why there is none. */
type Own = { font: FontFile; face: string } | { failed: string };

/** The modder's fonts, by their file in the project. They outlive a change of project: another one's file of the same name comes again. */
export class OwnFonts {
  private readonly own = new Map<string, Own>();
  private readonly asked = new Set<string>();
  private count = 0;

  get(file: string): Own | undefined {
    return this.own.get(file);
  }
  clear(): void {
    this.own.clear();
    this.asked.clear();
  }
  /** The files of a theme that are not here yet, each once. */
  missing(fonts: ThemeFonts): string[] {
    const all = Object.values(fonts).flatMap((f) => Object.values(f.files).map((p) => p.file)).filter((f) => !this.asked.has(f));
    for (const f of all) this.asked.add(f);
    return [...new Set(all)];
  }
  async take(file: string, bytes: string | undefined, text = ""): Promise<void> {
    this.asked.add(file);
    try {
      if (!bytes) throw new Error(text);
      const raw = Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0)), font = readFont(raw), face = `REDcode own ${++this.count}`;
      document.fonts.add(await new FontFace(face, raw).load());
      this.own.set(file, { font, face });
    } catch (e) {
      // The browser's own words for a file it refuses say nothing to a modder.
      this.own.set(file, { failed: text || (e instanceof DOMException ? `${file} is damaged, or made by a program that left parts of it out. Choose another font.` : e instanceof Error ? e.message : String(e)) });
    }
  }
  /** What the preview's painter needs of a theme's fonts. */
  shown(fonts: ThemeFonts): ShownFonts {
    const out = new Map<string, { face?: string; size: number }>();
    for (const f of Families) {
      const one = fonts[f.id];
      if (!one) continue;
      for (const { style } of f.styles) {
        const p = one.files[style], own = p && this.own.get(p.file);
        // A font that has not come yet leaves the game's there, at the game's size.
        if (p && !(own && "face" in own)) continue;
        out.set(fontKey(familyFile(f), style), { ...(own && "face" in own ? { face: own.face } : {}), size: one.size });
      }
    }
    return out;
  }
}

export interface FontsHost {
  readonly fonts: ThemeFonts;
  readonly own: OwnFonts;
  change(kind: string, make: (f: ThemeFonts) => ThemeFonts, all?: boolean): void;
  settled(): void;
  choose(id: FontId, style: string | undefined, installed: boolean): void;
}

export class FontsPart {
  readonly left = el("div", "themeparts");
  readonly side = el("div", "themeform");
  private readonly rows = el("div", "themefonts");
  private picked: GameFamily = Families[0]!;
  /** Why fonts just chosen were not taken. */
  private trouble: string[] = [];

  constructor(private readonly host: FontsHost) {
    this.left.append(el("h2", "", "The game's fonts"), this.rows);
  }

  /** A text of the preview was clicked. */
  pickText(family: string | undefined): void {
    const f = familyOf(family);
    if (f) this.pick(f);
  }
  private pick(f: GameFamily): void {
    this.picked = f;
    this.trouble = [];
    this.host.settled();
    this.drawAll();
  }

  /** Fonts came for one of the game's. Their size is set so that their text is as wide as the game's. */
  chosen(id: FontId, style: string | undefined, came: readonly FontBytes[]): void {
    const family = Families.find((f) => f.id === id)!, good: { pick: FontPick; font: FontFile }[] = [];
    this.picked = family;
    this.trouble = [];
    for (const { file, name } of came) {
      const own = this.host.own.get(file);
      if (own && "font" in own) good.push({ pick: { file, name }, font: own.font });
      else if (own) this.trouble.push(own.failed);
    }
    if (!good.length) return this.drawAll();
    this.host.change(
      "font",
      (all) =>
        withFont(all, id, (f) => {
          const files = style ? { ...f.files, [style]: good[0]!.pick } : shareOut(family, good), usual = good.find((g) => g.pick.file === files[family.usual]?.file) ?? good[0]!;
          // One whose size cannot be changed keeps all of the family at its own. One weight among others leaves the size: it is theirs too.
          const fixed = Object.values(files).some((p) => {
            const own = this.host.own.get(p.file);
            return own && "font" in own && !own.font.sizes;
          });
          return { size: fixed ? 1 : style && (family.styles.length > 1 || f.files[style]) ? f.size : fittingSize(family, usual.font), files };
        }),
      true,
    );
  }

  drawAll(): void {
    // Drawn again under the keyboard: the same control keeps the focus.
    const all = () => [...this.left.querySelectorAll<HTMLElement>("button, input"), ...this.side.querySelectorAll<HTMLElement>("button, input")], at = all().indexOf(document.activeElement as HTMLElement);
    this.drawRows();
    this.drawSide();
    if (at >= 0) all()[at]?.focus();
  }
  private drawRows(): void {
    this.rows.replaceChildren(
      ...Families.map((f) => {
        const own = this.host.fonts[f.id], pick = own?.files[f.usual], b = button("", f.tip, () => this.pick(f), `themefont${f === this.picked ? " on" : ""}`), top = el("span", "themefontname", f.label);
        b.setAttribute("aria-pressed", String(f === this.picked));
        top.append(el("span", "dim", pick ? pick.name : f.name));
        b.append(top, this.sample("Night City 2077", f, f.usual, 18));
        if (own) b.append(el("i", "themeset", "•"));
        return b;
      }),
    );
  }
  /** After a step of the slider: the side keeps it. */
  drawQuick(): void {
    for (const s of [...this.left.querySelectorAll<HTMLElement>(".themesample"), ...this.side.querySelectorAll<HTMLElement>(".themesample")]) this.dress(s);
    const wide = this.side.querySelector<HTMLElement>(".themewide");
    if (wide) this.drawWide(wide);
  }

  private sample(text: string, f: GameFamily, style: string, px: number): HTMLElement {
    const s = el("span", "themesample", text);
    Object.assign(s.dataset, { family: f.id, style, px: String(px) });
    this.dress(s);
    return s;
  }
  private dress(s: HTMLElement): void {
    const f = Families.find((x) => x.id === s.dataset.family)!, style = s.dataset.style!, own = this.host.fonts[f.id], p = own?.files[style], has = p && this.host.own.get(p.file);
    s.style.fontFamily = `"${has && "face" in has ? has.face : `REDcode ${fontKey(familyFile(f), style)}`}"`;
    s.style.fontSize = `${Math.round(Number(s.dataset.px) * (own?.size ?? 1) * 10) / 10}px`;
  }

  private usualFont(): FontFile | undefined {
    const p = this.host.fonts[this.picked.id]?.files[this.picked.usual], own = p && this.host.own.get(p.file);
    return own && "font" in own ? own.font : undefined;
  }
  private drawWide(line: HTMLElement): void {
    const f = this.picked, size = this.host.fonts[f.id]?.size ?? 1, font = this.usualFont(), k = font ? widthBeside(f, font, size) : size, by = Math.round(Math.abs(k - 1) * 100);
    line.textContent = by < 2 ? "Its text is as wide as the game's." : `Its text is ${by}% ${k > 1 ? "wider" : "narrower"} than the game's.${k > 1.08 ? " Long headings can run over what stands beside them." : ""}`;
    line.classList.toggle("warn", k > 1.08);
  }

  private drawSide(): void {
    const f = this.picked, { fonts, own } = this.host, now: FamilyFont = fonts[f.id] ?? { size: 1, files: {} }, picks = Object.values(now.files), tools = el("div", "themetools"), out: HTMLElement[] = [];
    out.push(el("h2", "", f.label), el("p", "dim", `${f.tip}. The game's is ${f.name}.`));
    const lines = el("div", "themesamples");
    for (const s of f.styles) if (!s.italic) lines.append(this.sample("Night City 2077 The Long Way Home", f, s.style, 17));
    tools.append(
      button("Choose Font...", "One .ttf or .otf file, or several weights of the same font. It is copied into the project", () => this.host.choose(f.id, undefined, false)),
      button("From This PC...", "One of the fonts that Windows has installed. It is copied into the project", () => this.host.choose(f.id, undefined, true)),
    );
    out.push(lines, tools, ...this.trouble.map((t) => el("p", "warn", t)));
    const files = [...new Map(picks.map((p) => [p.file, own.get(p.file)])).values()], good = files.flatMap((o) => (o && "font" in o ? [o.font] : []));
    if (good.some((x) => !x.sizes)) out.push(el("p", "dim", "This .otf file has a size of its own that cannot be changed. Its .ttf version can."));
    else out.push(slider("Size", "How large all of its text is", now.size, [SmallestSize, LargestSize], (n) => this.host.change(`slide:size:${f.id}`, (all) => withFont(all, f.id, (x) => ({ ...x, size: n }))), () => {
        this.host.settled();
        this.drawAll();
      }));
    const wide = el("p", "dim themewide");
    this.drawWide(wide);
    out.push(wide);

    out.push(el("h2", "", "Weights"));
    const list = el("div", "themeweights");
    for (const s of f.styles) {
      const p = now.files[s.style], b = button(s.style, `Choose a font for ${s.style} alone`, () => this.host.choose(f.id, s.style, false), "themeweight");
      b.append(el("span", "dim", p?.name ?? "The game's"));
      list.append(b);
    }
    out.push(list);

    for (const o of files) if (o && "failed" in o) out.push(el("p", "warn", o.failed));
    if (good.length) {
      const lacks = [...new Set(good.flatMap(languagesMissing))];
      if (lacks.length) out.push(el("p", "warn", `It lacks letters of ${words(lacks)}. A player with that language sees gaps in the text.`));
      if (f.cyrillic) out.push(el("p", "dim", good.every(writesCyrillic) ? "Russian and Ukrainian get it too." : "It has no Russian and Ukrainian letters: those two keep the game's font."), el("p", "dim", "Chinese, Japanese, Korean, Thai and Arabic keep the game's fonts."));
      if (good.some((x) => x.variable)) out.push(el("p", "dim", "This file holds all its weights in one, and the game shows only the first. Choose a file for each weight if the font has them."));
      const license = good.find((x) => x.license)?.license, line = el("p", good.some((x) => x.locked) ? "warn" : "dim", good.some((x) => x.locked) ? "Its maker marked it as not to be passed on. The font goes into your mod, so ask them first, or choose another." : "The font goes into your mod: its license must let you share it.");
      if (license) line.title = license;
      out.push(line);
    }
    if (fonts[f.id]) {
      const undo = el("div", "themetools");
      undo.append(button("Reset", "Back to the game's own font and size", () => this.host.change("reset", (x) => withFont(x, f.id, () => ({ size: 1, files: {} })), true)));
      out.push(undo);
    }
    this.side.replaceChildren(...out);
  }
}
const words = (list: readonly string[]): string => (list.length < 2 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`);
